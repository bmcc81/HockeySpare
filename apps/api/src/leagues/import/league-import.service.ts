import { BadRequestException, Injectable, Logger } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { LeaguesService } from '../leagues.service';
import { isValidTimeZone } from '../../common/spreadsheet-import/local-time';
import { MAX_FILE_BYTES } from '../../common/spreadsheet-import/types';
import { readWorkbook } from '../../common/spreadsheet-import/read-workbook';
import { ImportLang, importMessage } from './league-import-messages';
import { GameRef, ImportIssue, ParsedLeagueImport, gameKey, normalize, parseLeagueWorkbook } from './league-import-parser';

export interface ImportCounts {
  add: number;
  skip: number;
}

export interface LeagueImportReport {
  /** False when there are errors; nothing was imported. */
  ok: boolean;
  /** True when this was a preview only. */
  dryRun: boolean;
  /** True when data was written. */
  applied: boolean;
  errors: ImportIssue[];
  warnings: ImportIssue[];
  counts: {
    arenas: ImportCounts;
    teams: ImportCounts;
    players: ImportCounts;
    games: ImportCounts;
    results: ImportCounts;
    stats: ImportCounts;
  };
  /** Invite emails that were (or, in a preview, would be) sent. */
  invites: number;
}

interface KnownGame {
  id: string;
  hasResult: boolean;
}

/**
 * Imports a filled-in template into an existing league. It only adds: arenas,
 * teams, players and games that already exist are skipped, and a game that
 * already has a result is never overwritten. Any error anywhere in the file
 * means nothing is written.
 */
@Injectable()
export class LeagueImportService {
  private readonly logger = new Logger(LeagueImportService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly leagues: LeaguesService,
  ) {}

  async run(args: {
    userId: string;
    leagueId: string;
    file: Buffer;
    timeZone: string;
    dryRun: boolean;
    /** Send invite emails to the players that are added. */
    sendInvites?: boolean;
    lang?: ImportLang;
  }): Promise<LeagueImportReport> {
    const { userId, leagueId, file, dryRun, lang } = args;
    await this.leagues.assertUserIsLeagueManager(userId, leagueId);

    if (file.length > MAX_FILE_BYTES) throw new BadRequestException(importMessage(lang, 'fileTooBig'));
    if (!isValidTimeZone(args.timeZone)) throw new BadRequestException(importMessage(lang, 'unknownTimeZone'));

    let parsed: ParsedLeagueImport;
    try {
      parsed = parseLeagueWorkbook(await readWorkbook(file), args.timeZone, lang);
    } catch {
      throw new BadRequestException(importMessage(lang, 'unreadable'));
    }

    const report: LeagueImportReport = {
      ok: false,
      dryRun,
      applied: false,
      errors: [...parsed.errors],
      warnings: [...parsed.warnings],
      counts: {
        arenas: { add: 0, skip: 0 },
        teams: { add: 0, skip: 0 },
        players: { add: 0, skip: 0 },
        games: { add: 0, skip: 0 },
        results: { add: 0, skip: 0 },
        stats: { add: 0, skip: 0 },
      },
      invites: 0,
    };
    if (report.errors.length) return report;

    const league = await this.prisma.league.findUniqueOrThrow({
      where: { id: leagueId },
      select: { id: true, name: true, season: true },
    });
    const existingTeams = await this.prisma.team.findMany({
      where: { leagueId },
      select: { id: true, name: true, members: { select: { id: true, displayName: true, email: true } } },
    });
    const existingArenas = await this.prisma.leagueArena.findMany({ where: { leagueId }, select: { id: true, name: true } });
    const existingGames = await this.prisma.teamGame.findMany({
      where: { leagueId },
      select: { id: true, startsAt: true, team: { select: { name: true } }, opponentTeam: { select: { name: true } }, gameScoreSheet: { select: { id: true } } },
    });

    const when = (g: GameRef) =>
      new Intl.DateTimeFormat('sv-SE', { timeZone: args.timeZone, dateStyle: 'short', timeStyle: 'short' }).format(g.startsAt);
    const issue = (sheet: string, row: number, key: Parameters<typeof importMessage>[1], params?: Record<string, string | number>) =>
      report.errors.push({ sheet, row, message: importMessage(lang, key, params) });

    // --- Arenas ---
    const arenaKeys = new Set(existingArenas.map((a) => normalize(a.name)));
    const newArenas = parsed.arenas.filter((a) => {
      const key = normalize(a.name);
      if (arenaKeys.has(key)) return false;
      arenaKeys.add(key);
      return true;
    });
    report.counts.arenas = { add: newArenas.length, skip: parsed.arenas.length - newArenas.length };

    // --- Teams: ones already in this league, plus ones the file adds ---
    const teamKeys = new Set(existingTeams.map((t) => normalize(t.name)));
    const newTeams = parsed.teams.filter((t) => {
      const key = normalize(t.name);
      if (teamKeys.has(key)) return false;
      teamKeys.add(key);
      return true;
    });
    report.counts.teams = { add: newTeams.length, skip: parsed.teams.length - newTeams.length };

    const requireTeam = (sheet: string, row: number, name: string): boolean => {
      if (teamKeys.has(normalize(name))) return true;
      issue(sheet, row, 'teamNotInLeague', { name });
      return false;
    };

    // --- Players ---
    const emailKeys = new Set<string>();
    const playerNames = new Map<string, Set<string>>(); // team -> normalized names
    for (const team of existingTeams) {
      const names = new Set<string>();
      for (const m of team.members) {
        names.add(normalize(m.displayName));
        if (m.email) emailKeys.add(`${normalize(team.name)}|${m.email.toLowerCase()}`);
      }
      playerNames.set(normalize(team.name), names);
    }
    const namesFor = (team: string) => {
      const key = normalize(team);
      if (!playerNames.has(key)) playerNames.set(key, new Set());
      return playerNames.get(key)!;
    };

    let badPlayers = 0;
    const newPlayers = parsed.players.filter((p) => {
      if (!requireTeam('Players', p.row, p.team)) {
        badPlayers++;
        return false;
      }
      // Stats may name this player even when the row is skipped as a duplicate.
      namesFor(p.team).add(normalize(p.displayName));
      const key = `${normalize(p.team)}|${p.email}`;
      if (emailKeys.has(key)) return false;
      emailKeys.add(key);
      return true;
    });
    report.counts.players = { add: newPlayers.length, skip: parsed.players.length - newPlayers.length - badPlayers };

    // --- Games ---
    const known = new Map<string, KnownGame>();
    for (const g of existingGames) {
      if (!g.opponentTeam) continue;
      known.set(gameKey({ home: g.team.name, away: g.opponentTeam.name, startsAt: g.startsAt }), { id: g.id, hasResult: !!g.gameScoreSheet });
    }
    const fileGames = new Set<string>();
    const newGames = parsed.games.filter((g) => {
      const okHome = requireTeam('Games', g.row, g.home);
      const okAway = requireTeam('Games', g.row, g.away);
      if (!okHome || !okAway) return false;
      const key = gameKey(g);
      if (known.has(key) || fileGames.has(key)) return false;
      fileGames.add(key);
      if (g.arenaName && !arenaKeys.has(normalize(g.arenaName))) {
        report.warnings.push({ sheet: 'Games', row: g.row, message: importMessage(lang, 'arenaUnknown', { name: g.arenaName }) });
      }
      return true;
    });
    report.counts.games = { add: newGames.length, skip: parsed.games.length - newGames.length };

    // --- Results ---
    const resultKeys = new Set<string>();
    const results = parsed.results.filter((r) => {
      const okHome = requireTeam('Results', r.row, r.home);
      const okAway = requireTeam('Results', r.row, r.away);
      if (!okHome || !okAway) return false;
      const key = gameKey(r);
      const inDb = known.get(key);
      if (!inDb && !fileGames.has(key)) {
        issue('Results', r.row, 'gameNotFound', { when: when(r), home: r.home, away: r.away });
        return false;
      }
      if (inDb?.hasResult) {
        report.counts.results.skip++;
        report.warnings.push({ sheet: 'Results', row: r.row, message: importMessage(lang, 'resultAlreadyThere') });
        return false;
      }
      resultKeys.add(key);
      return true;
    });
    report.counts.results.add = results.length;

    // --- Player stats ---
    const skippedResultGames = new Set(
      parsed.results.filter((r) => known.get(gameKey(r))?.hasResult).map((r) => gameKey(r)),
    );
    const stats = parsed.stats.filter((s) => {
      const okHome = requireTeam('Player stats', s.row, s.home);
      const okAway = requireTeam('Player stats', s.row, s.away);
      if (!okHome || !okAway) return false;
      const key = gameKey(s);
      if (skippedResultGames.has(key)) {
        report.counts.stats.skip++;
        return false;
      }
      if (!resultKeys.has(key)) {
        issue('Player stats', s.row, 'statNeedsResult');
        return false;
      }
      const side = [s.home, s.away].find((n) => normalize(n) === normalize(s.team));
      if (!side) {
        issue('Player stats', s.row, 'statTeamNotInGame', { team: s.team });
        return false;
      }
      if (!namesFor(s.team).has(normalize(s.player))) {
        issue('Player stats', s.row, 'playerNotOnTeam', { player: s.player, team: s.team });
        return false;
      }
      return true;
    });
    report.counts.stats.add = stats.length;

    if (stats.length && !league.season) {
      report.errors.push({ sheet: 'Player stats', row: null, message: importMessage(lang, 'seasonRequired') });
    }

    if (report.errors.length) return report;
    report.ok = true;
    report.invites = args.sendInvites ? newPlayers.length : 0;
    if (dryRun) return report;

    const invitees: { email: string; displayName: string; memberType: string; teamName: string }[] = [];

    await this.prisma.$transaction(
      async (tx) => {
        for (const a of newArenas) {
          await tx.leagueArena.create({ data: { leagueId, name: a.name, address: a.address } });
        }

        const teamByKey = new Map<string, { id: string; name: string }>(existingTeams.map((t) => [normalize(t.name), { id: t.id, name: t.name }]));
        for (const t of newTeams) {
          const created = await tx.team.create({ data: { name: t.name, leagueId, createdById: userId }, select: { id: true, name: true } });
          teamByKey.set(normalize(t.name), created);
        }

        // Link players to accounts that already use the same email.
        const emails = [...new Set(newPlayers.map((p) => p.email))];
        const users = emails.length ? await tx.user.findMany({ where: { email: { in: emails } }, select: { id: true, email: true } }) : [];
        const userByEmail = new Map(users.map((u) => [u.email.toLowerCase(), u.id]));

        const memberIds = new Map<string, string>(); // team|name -> member id
        for (const team of existingTeams) for (const m of team.members) memberIds.set(`${normalize(team.name)}|${normalize(m.displayName)}`, m.id);

        for (const p of newPlayers) {
          const team = teamByKey.get(normalize(p.team))!;
          const member = await tx.teamMember.create({
            data: {
              teamId: team.id,
              userId: userByEmail.get(p.email) ?? null,
              displayName: p.displayName,
              email: p.email,
              phone: p.phone,
              position: p.position,
              memberType: p.memberType,
              role: p.role,
              notifyByApp: true,
              notifyByEmail: !!args.sendInvites,
            },
            select: { id: true },
          });
          memberIds.set(`${normalize(team.name)}|${normalize(p.displayName)}`, member.id);
          invitees.push({ email: p.email, displayName: p.displayName, memberType: p.memberType, teamName: team.name });
        }

        const arenaRows = await tx.leagueArena.findMany({ where: { leagueId }, select: { id: true, name: true } });
        const arenaByKey = new Map(arenaRows.map((a) => [normalize(a.name), a.id]));

        const gameIds = new Map<string, string>();
        for (const [key, g] of known) gameIds.set(key, g.id);
        for (const g of newGames) {
          const home = teamByKey.get(normalize(g.home))!;
          const away = teamByKey.get(normalize(g.away))!;
          const created = await tx.teamGame.create({
            data: {
              leagueId,
              teamId: home.id,
              opponentTeamId: away.id,
              arenaId: g.arenaName ? (arenaByKey.get(normalize(g.arenaName)) ?? null) : null,
              title: g.title ?? `${home.name} vs ${away.name}`,
              startsAt: g.startsAt,
              opponent: away.name,
              notes: g.notes,
            },
            select: { id: true },
          });
          gameIds.set(gameKey(g), created.id);
        }

        const sheetIds = new Map<string, string>();
        const now = new Date();
        for (const r of results) {
          const key = gameKey(r);
          const home = teamByKey.get(normalize(r.home))!;
          const [h1, h2, h3, hOt] = r.periods?.home ?? [0, 0, 0, 0];
          const [a1, a2, a3, aOt] = r.periods?.away ?? [0, 0, 0, 0];
          const sheet = await tx.gameScoreSheet.create({
            data: {
              gameId: gameIds.get(key)!,
              leagueId,
              teamId: home.id,
              teamScore: r.homeScore,
              opponentScore: r.awayScore,
              teamPeriod1Score: h1,
              teamPeriod2Score: h2,
              teamPeriod3Score: h3,
              teamOvertimeScore: hOt,
              opponentPeriod1Score: a1,
              opponentPeriod2Score: a2,
              opponentPeriod3Score: a3,
              opponentOvertimeScore: aOt,
              status: 'FINALIZED',
              finalizedAt: now,
              finalizedById: userId,
            },
            select: { id: true },
          });
          sheetIds.set(key, sheet.id);
        }

        for (const s of stats) {
          const team = teamByKey.get(normalize(s.team))!;
          const memberId = memberIds.get(`${normalize(team.name)}|${normalize(s.player)}`)!;
          await tx.gameScoreSheetPlayer.create({
            data: { scoreSheetId: sheetIds.get(gameKey(s))!, memberId, gamesPlayed: 1, goals: s.goals, assists: s.assists, penaltyMins: s.penaltyMins, plusMinus: s.plusMinus },
          });

          // Same bookkeeping as finalising a score sheet by hand.
          const member = await tx.teamMember.findUniqueOrThrow({ where: { id: memberId }, select: { userId: true } });
          await tx.playerStat.upsert({
            where: { memberId_season: { memberId, season: league.season! } },
            update: {
              gamesPlayed: { increment: 1 },
              goals: { increment: s.goals },
              assists: { increment: s.assists },
              penaltyMins: { increment: s.penaltyMins },
              plusMinus: { increment: s.plusMinus },
              teamId: team.id,
              leagueId,
              ...(member.userId ? { userId: member.userId } : {}),
            },
            create: {
              memberId,
              userId: member.userId,
              teamId: team.id,
              leagueId,
              season: league.season!,
              gamesPlayed: 1,
              goals: s.goals,
              assists: s.assists,
              penaltyMins: s.penaltyMins,
              plusMinus: s.plusMinus,
            },
          });
        }
      },
      { timeout: 30_000, maxWait: 10_000 },
    );

    report.applied = true;

    // Invites go out after the data is saved, and a failed email never undoes the import.
    if (args.sendInvites) {
      for (const invitee of invitees) {
        try {
          await this.leagues.sendMemberInviteEmail({ ...invitee, leagueName: league.name });
        } catch (err) {
          this.logger.warn(`Invite email to ${invitee.email} failed: ${(err as Error).message}`);
        }
      }
    }

    return report;
  }
}
