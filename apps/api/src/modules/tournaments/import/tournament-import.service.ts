import { BadRequestException, Injectable } from '@nestjs/common';
import { PrismaService } from '../../../prisma/prisma.service';
import { TournamentsService } from '../tournaments.service';
import { isValidTimeZone } from '../../../common/spreadsheet-import/local-time';
import { MAX_FILE_BYTES } from '../../../common/spreadsheet-import/types';
import { readWorkbook } from '../../../common/spreadsheet-import/read-workbook';
import { DETAIL_LABELS_FR, ImportLang, importMessage } from './import-messages';
import { ImportIssue, ParsedImport, normalize, parseTournamentWorkbook } from './tournament-import-parser';

export interface ImportCounts {
  add: number;
  skip: number;
}

export interface ImportReport {
  /** False when there are errors; nothing was imported. */
  ok: boolean;
  /** True when this was a preview only. */
  dryRun: boolean;
  /** True when data was written. */
  applied: boolean;
  errors: ImportIssue[];
  warnings: ImportIssue[];
  counts: { venues: ImportCounts; teams: ImportCounts; players: ImportCounts; games: ImportCounts };
  /** Tournament fields filled from the file, and ones left alone because they already had a value. */
  details: { set: string[]; kept: string[] };
}

const DETAIL_LABELS: Record<string, string> = {
  description: 'Description',
  rules: 'Rules',
  startDate: 'Start date',
  endDate: 'End date',
  contactName: 'Contact name',
  contactEmail: 'Contact email',
  contactPhone: 'Contact phone',
  registrationFeeCents: 'Registration fee',
};


/**
 * Imports a filled-in template into an existing tournament. It only adds:
 * rows that match something already there (same venue or team name, same
 * player on a team, same matchup at the same time) are skipped, and tournament
 * details are filled in only where they are still empty. Any error anywhere in
 * the file means nothing is written.
 */
@Injectable()
export class TournamentImportService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly tournaments: TournamentsService,
  ) {}

  async run(args: {
    userId: string;
    tournamentId: string;
    file: Buffer;
    timeZone: string;
    dryRun: boolean;
    /** Language of the messages. English when left out. */
    lang?: ImportLang;
  }): Promise<ImportReport> {
    const { userId, tournamentId, file, dryRun, lang } = args;
    const tournament = await this.tournaments.assertCanManageTournament(userId, tournamentId);

    if (file.length > MAX_FILE_BYTES) {
      throw new BadRequestException(importMessage(lang, 'fileTooBig'));
    }
    if (!isValidTimeZone(args.timeZone)) {
      throw new BadRequestException(importMessage(lang, 'unknownTimeZone'));
    }

    let parsed: ParsedImport;
    try {
      parsed = parseTournamentWorkbook(await readWorkbook(file), args.timeZone, lang);
    } catch {
      throw new BadRequestException(importMessage(lang, 'unreadable'));
    }

    const report: ImportReport = {
      ok: false,
      dryRun,
      applied: false,
      errors: [...parsed.errors],
      warnings: [...parsed.warnings],
      counts: {
        venues: { add: 0, skip: 0 },
        teams: { add: 0, skip: 0 },
        players: { add: 0, skip: 0 },
        games: { add: 0, skip: 0 },
      },
      details: { set: [], kept: [] },
    };

    if (report.errors.length) {
      return report;
    }

    const existing = await this.prisma.tournament.findUniqueOrThrow({
      where: { id: tournamentId },
      include: {
        venues: { select: { name: true } },
        teams: { select: { id: true, name: true, players: { select: { displayName: true } } } },
        games: { select: { homeTeamName: true, awayTeamName: true, startsAt: true } },
      },
    });

    // --- Tournament details: fill blanks only ---
    const detailData: Record<string, unknown> = {};
    for (const [key, value] of Object.entries(parsed.details)) {
      const current = (tournament as unknown as Record<string, unknown>)[key];
      const label = (lang === 'fr' ? DETAIL_LABELS_FR[key] : undefined) ?? DETAIL_LABELS[key];
      if (current === null || current === undefined || current === '') {
        detailData[key] = value;
        report.details.set.push(label);
      } else {
        report.details.kept.push(label);
      }
    }

    // --- Venues ---
    const venueNames = new Set(existing.venues.map((v) => normalize(v.name)));
    const newVenues = parsed.venues.filter((v) => {
      const key = normalize(v.name);
      if (venueNames.has(key)) return false;
      venueNames.add(key);
      return true;
    });
    report.counts.venues = { add: newVenues.length, skip: parsed.venues.length - newVenues.length };

    // --- Teams ---
    const teamKeys = new Set(existing.teams.map((t) => normalize(t.name)));
    const newTeams = parsed.teams.filter((t) => {
      const key = normalize(t.name);
      if (teamKeys.has(key)) return false;
      teamKeys.add(key);
      return true;
    });
    report.counts.teams = { add: newTeams.length, skip: parsed.teams.length - newTeams.length };

    // --- Players: each must belong to an existing or newly listed team ---
    const playerKeys = new Set<string>();
    for (const team of existing.teams) {
      for (const p of team.players) playerKeys.add(`${normalize(team.name)}|${normalize(p.displayName)}`);
    }
    let unlinkedPlayers = 0;
    const newPlayers = parsed.players.filter((p) => {
      if (!teamKeys.has(normalize(p.team))) {
        unlinkedPlayers++;
        report.errors.push({
          sheet: 'Players',
          row: p.row,
          message: importMessage(lang, 'teamNotFound', { name: p.team }),
        });
        return false;
      }
      const key = `${normalize(p.team)}|${normalize(p.displayName)}`;
      if (playerKeys.has(key)) return false;
      playerKeys.add(key);
      return true;
    });
    report.counts.players = { add: newPlayers.length, skip: parsed.players.length - newPlayers.length - unlinkedPlayers };

    // --- Games ---
    const gameKeys = new Set(
      existing.games.map((g) => `${normalize(g.homeTeamName)}|${normalize(g.awayTeamName)}|${g.startsAt.getTime()}`),
    );
    const unknownNames = new Set<string>();
    const newGames = parsed.games.filter((g) => {
      const key = `${normalize(g.home)}|${normalize(g.away)}|${g.startsAt.getTime()}`;
      if (gameKeys.has(key)) return false;
      gameKeys.add(key);

      if (g.stage !== 'EVENT') {
        for (const name of [g.home, g.away]) {
          if (!teamKeys.has(normalize(name)) && !unknownNames.has(normalize(name))) {
            unknownNames.add(normalize(name));
            report.warnings.push({
              sheet: 'Games',
              row: g.row,
              message: importMessage(lang, 'gameTeamUnlinked', { name }),
            });
          }
        }
      }
      return true;
    });
    report.counts.games = { add: newGames.length, skip: parsed.games.length - newGames.length };

    if (report.errors.length) {
      return report;
    }
    report.ok = true;

    if (dryRun) {
      return report;
    }

    await this.prisma.$transaction(async (tx) => {
      if (Object.keys(detailData).length) {
        await tx.tournament.update({ where: { id: tournamentId }, data: detailData });
      }

      if (newVenues.length) {
        await tx.tournamentVenue.createMany({
          data: newVenues.map((v) => ({
            tournamentId,
            name: v.name,
            address: v.address,
            parkingInfo: v.parkingInfo,
            dressingRoomInfo: v.dressingRoomInfo,
            concessionsInfo: v.concessionsInfo,
          })),
        });
      }

      const teamByName = new Map(existing.teams.map((t) => [normalize(t.name), { id: t.id, name: t.name }]));
      for (const t of newTeams) {
        const created = await tx.tournamentTeam.create({
          data: { tournamentId, name: t.name, division: t.division, coachName: t.coachName },
          select: { id: true, name: true },
        });
        teamByName.set(normalize(t.name), created);
      }

      if (newPlayers.length) {
        await tx.tournamentTeamPlayer.createMany({
          data: newPlayers.map((p) => ({
            teamId: teamByName.get(normalize(p.team))!.id,
            displayName: p.displayName,
            position: p.position,
            jerseyNumber: p.jerseyNumber,
          })),
        });
      }

      if (newGames.length) {
        await tx.tournamentGame.createMany({
          data: newGames.map((g) => {
            const isEvent = g.stage === 'EVENT';
            const home = isEvent ? undefined : teamByName.get(normalize(g.home));
            const away = isEvent ? undefined : teamByName.get(normalize(g.away));

            return {
              tournamentId,
              homeTeamName: home?.name ?? g.home,
              awayTeamName: away?.name ?? g.away,
              homeTeamId: home?.id ?? null,
              awayTeamId: away?.id ?? null,
              gameNumber: g.gameNumber,
              division: g.division,
              stage: g.stage,
              startsAt: g.startsAt,
              arenaName: g.arenaName,
              notes: g.notes,
              livestreamUrl: g.livestreamUrl,
            };
          }),
        });
      }

      const c = report.counts;
      await tx.tournamentAuditLogEntry.create({
        data: {
          tournamentId,
          userId,
          action: 'SPREADSHEET_IMPORTED',
          detail: `${c.venues.add} venues, ${c.teams.add} teams, ${c.players.add} players, ${c.games.add} games`,
        },
      });
    });

    report.applied = true;

    return report;
  }
}
