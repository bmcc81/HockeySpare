import { ForbiddenException } from '@nestjs/common';
import ExcelJS from 'exceljs';
// The real classes pull in the generated Prisma client, which Jest cannot load.
jest.mock('../../prisma/prisma.service', () => ({ PrismaService: class {} }));
jest.mock('../leagues.service', () => ({ LeaguesService: class {} }));

import { LeagueImportService } from './league-import.service';

type Rows = unknown[][];

async function workbook(sheets: Record<string, Rows>): Promise<Buffer> {
  const wb = new ExcelJS.Workbook();
  for (const [name, rows] of Object.entries(sheets)) {
    const ws = wb.addWorksheet(name);
    rows.forEach((r) => ws.addRow(r));
  }
  return Buffer.from(await wb.xlsx.writeBuffer());
}

const GAME = ['Date', 'Start time', 'Home team', 'Away team'];
const PLAYERS_HEADER = ['Team name', 'Player name', 'Email', 'Position'];
const GAMES_HEADER = [...GAME, 'Arena'];
const RESULTS_HEADER = [...GAME, 'Home score', 'Away score'];
const STATS_HEADER = [...GAME, 'Team name', 'Player name', 'Goals', 'Assists'];

// 19:30 on 2026-12-20 in Toronto.
const STARTS = new Date('2026-12-21T00:30:00.000Z');

function setup(opts: { season?: string | null; games?: unknown[]; manager?: boolean } = {}) {
  const made = {
    arenas: [] as Record<string, unknown>[],
    teams: [] as Record<string, unknown>[],
    members: [] as Record<string, unknown>[],
    games: [] as Record<string, unknown>[],
    sheets: [] as Record<string, unknown>[],
    lines: [] as Record<string, unknown>[],
    stats: [] as Record<string, any>[],
  };
  let n = 0;
  const id = (p: string) => `${p}${++n}`;

  const tx = {
    leagueArena: {
      create: async (a: { data: Record<string, unknown> }) => void made.arenas.push(a.data),
      findMany: async () => [{ id: 'arenaOld', name: 'Rink 1' }, ...made.arenas.map((a, i) => ({ id: `arenaNew${i}`, name: a.name }))],
    },
    team: {
      create: async (a: { data: { name: string } }) => {
        const t = { id: id('team'), name: a.data.name };
        made.teams.push(t);
        return t;
      },
    },
    user: { findMany: async () => [{ id: 'user9', email: 'linked@x.com' }] },
    teamMember: {
      create: async (a: { data: Record<string, unknown> }) => {
        const m = { id: id('member'), ...a.data };
        made.members.push(m);
        return { id: m.id };
      },
      findUniqueOrThrow: async (a: { where: { id: string } }) => ({
        userId: (made.members.find((m) => m.id === a.where.id) as { userId?: string } | undefined)?.userId ?? null,
      }),
    },
    teamGame: {
      create: async (a: { data: Record<string, unknown> }) => {
        const g = { id: id('game'), ...a.data };
        made.games.push(g);
        return { id: g.id };
      },
    },
    gameScoreSheet: {
      create: async (a: { data: Record<string, unknown> }) => {
        const s = { id: id('sheet'), ...a.data };
        made.sheets.push(s);
        return { id: s.id };
      },
    },
    gameScoreSheetPlayer: { create: async (a: { data: Record<string, unknown> }) => void made.lines.push(a.data) },
    playerStat: { upsert: async (a: Record<string, any>) => void made.stats.push(a) },
  };

  const prisma = {
    league: { findUniqueOrThrow: async () => ({ id: 'l1', name: 'Metro', season: opts.season === undefined ? '2026-2027' : opts.season }) },
    team: {
      findMany: async () => [
        { id: 'tHawks', name: 'Hawks', members: [{ id: 'mSam', displayName: 'Sam Lee', email: 'sam@x.com' }] },
        { id: 'tOwls', name: 'Owls', members: [] },
      ],
    },
    leagueArena: { findMany: async () => [{ id: 'arenaOld', name: 'Rink 1' }] },
    teamGame: { findMany: async () => opts.games ?? [] },
    $transaction: async (fn: (t: typeof tx) => Promise<void>) => fn(tx),
  };
  const sendInvite = jest.fn(async () => undefined);
  const leagues = {
    assertUserIsLeagueManager: jest.fn(async () => {
      if (opts.manager === false) throw new ForbiddenException();
    }),
    sendMemberInviteEmail: sendInvite,
  };

  const service = new LeagueImportService(prisma as never, leagues as never);
  const run = async (file: Buffer, extra: { dryRun?: boolean; sendInvites?: boolean; lang?: 'en' | 'fr' } = {}) =>
    service.run({ userId: 'u1', leagueId: 'l1', file, timeZone: 'America/Toronto', dryRun: false, ...extra });
  return { run, made, sendInvite, leagues };
}

const date = '2026-12-20';
const time = '19:30';

describe('LeagueImportService', () => {
  it('needs a league manager', async () => {
    const { run } = setup({ manager: false });
    await expect(run(await workbook({ Teams: [['Team name'], ['A']] }))).rejects.toBeInstanceOf(ForbiddenException);
  });

  it('adds everything from a full file and finalizes results with their stats', async () => {
    const { run, made, sendInvite } = setup();
    const file = await workbook({
      Arenas: [['Arena name'], ['Rink 1'], ['Rink 2']],
      Teams: [['Team name'], ['Hawks'], ['Eagles']],
      Players: [PLAYERS_HEADER, ['Hawks', 'Pat Roy', 'Linked@X.com', 'Goalie'], ['Eagles', 'Kim', 'kim@x.com']],
      Games: [GAMES_HEADER, [date, time, 'Hawks', 'Owls', 'Rink 2']],
      Results: [RESULTS_HEADER, [date, time, 'Hawks', 'Owls', 4, 2]],
      'Player stats': [STATS_HEADER, [date, time, 'Hawks', 'Owls', 'Hawks', 'Sam Lee', 2, 1], [date, time, 'Hawks', 'Owls', 'Hawks', 'Pat Roy', 0, 3]],
    });

    const r = await run(file);

    expect(r.errors).toEqual([]);
    expect(r).toMatchObject({ ok: true, applied: true });
    expect(r.counts).toEqual({
      arenas: { add: 1, skip: 1 },
      teams: { add: 1, skip: 1 },
      players: { add: 2, skip: 0 },
      games: { add: 1, skip: 0 },
      results: { add: 1, skip: 0 },
      stats: { add: 2, skip: 0 },
    });
    expect(made.members[0]).toMatchObject({ displayName: 'Pat Roy', email: 'linked@x.com', userId: 'user9', position: 'GOALIE', notifyByEmail: false });
    expect(made.members[1]).toMatchObject({ userId: null });
    expect(made.games[0]).toMatchObject({ leagueId: 'l1', teamId: 'tHawks', opponentTeamId: 'tOwls', title: 'Hawks vs Owls', startsAt: STARTS });
    expect(made.games[0].arenaId).toMatch(/^arenaNew/);
    expect(made.sheets[0]).toMatchObject({ teamId: 'tHawks', teamScore: 4, opponentScore: 2, status: 'FINALIZED', finalizedById: 'u1' });
    expect(made.lines).toHaveLength(2);
    expect(made.stats[0].where.memberId_season).toEqual({ memberId: 'mSam', season: '2026-2027' });
    expect(made.stats[0].update).toMatchObject({ goals: { increment: 2 }, assists: { increment: 1 }, gamesPlayed: { increment: 1 } });
    // Invites are off unless asked for.
    expect(sendInvite).not.toHaveBeenCalled();
    expect(r.invites).toBe(0);
  });

  it('writes nothing on a dry run', async () => {
    const { run, made } = setup();
    const r = await run(await workbook({ Teams: [['Team name'], ['Eagles']] }), { dryRun: true });
    expect(r).toMatchObject({ ok: true, dryRun: true, applied: false });
    expect(r.counts.teams.add).toBe(1);
    expect(made.teams).toEqual([]);
  });

  it('skips what is already there and never overwrites a result', async () => {
    const { run, made } = setup({
      games: [{ id: 'g1', startsAt: STARTS, team: { name: 'Hawks' }, opponentTeam: { name: 'Owls' }, gameScoreSheet: { id: 's1' } }],
    });
    const file = await workbook({
      Teams: [['Team name'], ['hawks']],
      Players: [PLAYERS_HEADER, ['Hawks', 'Sam Lee', 'SAM@x.com']],
      Games: [GAMES_HEADER, [date, time, 'Hawks', 'Owls']],
      Results: [RESULTS_HEADER, [date, time, 'Hawks', 'Owls', 9, 9]],
      'Player stats': [STATS_HEADER, [date, time, 'Hawks', 'Owls', 'Hawks', 'Sam Lee', 5]],
    });

    const r = await run(file);

    expect(r.errors).toEqual([]);
    expect(r.counts).toMatchObject({ teams: { add: 0, skip: 1 }, players: { add: 0, skip: 1 }, games: { add: 0, skip: 1 }, results: { add: 0, skip: 1 }, stats: { add: 0, skip: 1 } });
    expect(r.warnings.map((w) => w.message)).toEqual([expect.stringMatching(/already has a result/)]);
    expect(made.sheets).toEqual([]);
    expect(made.stats).toEqual([]);
  });

  it('adds a result to an existing game that has none', async () => {
    const { run, made } = setup({ games: [{ id: 'g1', startsAt: STARTS, team: { name: 'Hawks' }, opponentTeam: { name: 'Owls' }, gameScoreSheet: null }] });
    const r = await run(await workbook({ Results: [RESULTS_HEADER, [date, time, 'Hawks', 'Owls', 1, 0]] }));
    expect(r.errors).toEqual([]);
    expect(made.games).toEqual([]);
    expect(made.sheets[0]).toMatchObject({ gameId: 'g1', teamScore: 1 });
  });

  it('reports teams, games, stats and players that do not line up, and writes nothing', async () => {
    const { run, made } = setup();
    const file = await workbook({
      Players: [PLAYERS_HEADER, ['Nobody FC', 'Pat', 'p@x.com']],
      Games: [GAMES_HEADER, [date, time, 'Hawks', 'Ghosts']],
      Results: [RESULTS_HEADER, [date, '21:00', 'Hawks', 'Owls', 1, 0]],
      'Player stats': [
        STATS_HEADER,
        [date, '20:00', 'Hawks', 'Owls', 'Hawks', 'Sam Lee', 1],
      ],
    });
    const r = await run(file);
    expect(r.ok).toBe(false);
    expect(r.applied).toBe(false);
    expect(r.errors.map((e) => [e.sheet, e.row])).toEqual([['Players', 2], ['Games', 2], ['Results', 2], ['Player stats', 2]]);
    expect(r.errors[0].message).toMatch(/Team "Nobody FC"/);
    expect(r.errors[2].message).toMatch(/No game on 2026-12-20 21:00/);
    expect(r.errors[3].message).toMatch(/need a row on the Results sheet/);
    expect(made.games).toEqual([]);
  });

  it('checks the stat team and player', async () => {
    const { run } = setup();
    const file = await workbook({
      Games: [GAMES_HEADER, [date, time, 'Hawks', 'Owls']],
      Results: [RESULTS_HEADER, [date, time, 'Hawks', 'Owls', 1, 0]],
      'Player stats': [
        STATS_HEADER,
        [date, time, 'Hawks', 'Owls', 'Eagles', 'Sam Lee'],
        [date, time, 'Hawks', 'Owls', 'Hawks', 'Stranger'],
      ],
    });
    const r = await run(file);
    expect(r.errors.map((e) => e.message)).toEqual([expect.stringMatching(/"Eagles" is not one of the two teams/), expect.stringMatching(/"Stranger" is not on Hawks/)]);
  });

  it('refuses stats when the league has no season', async () => {
    const { run } = setup({ season: null });
    const file = await workbook({
      Games: [GAMES_HEADER, [date, time, 'Hawks', 'Owls']],
      Results: [RESULTS_HEADER, [date, time, 'Hawks', 'Owls', 1, 0]],
      'Player stats': [STATS_HEADER, [date, time, 'Hawks', 'Owls', 'Hawks', 'Sam Lee', 1]],
    });
    const r = await run(file);
    expect(r.errors).toEqual([{ sheet: 'Player stats', row: null, message: expect.stringMatching(/no season/) }]);
  });

  it('sends invites after saving only when asked, and a failed email does not fail the import', async () => {
    const { run, sendInvite } = setup();
    sendInvite.mockRejectedValueOnce(new Error('smtp down'));
    const file = await workbook({ Players: [PLAYERS_HEADER, ['Hawks', 'A', 'a@x.com'], ['Hawks', 'B', 'b@x.com']] });

    const preview = await run(file, { dryRun: true, sendInvites: true });
    expect(preview.invites).toBe(2);
    expect(sendInvite).not.toHaveBeenCalled();

    const r = await run(file, { sendInvites: true });
    expect(r.applied).toBe(true);
    expect(sendInvite).toHaveBeenCalledTimes(2);
    expect(sendInvite).toHaveBeenCalledWith(expect.objectContaining({ email: 'b@x.com', teamName: 'Hawks', leagueName: 'Metro' }));
  });

  it('answers in French', async () => {
    const { run } = setup();
    const r = await run(await workbook({ Players: [PLAYERS_HEADER, ['Nobody FC', 'Pat', 'p@x.com']] }), { lang: 'fr' });
    expect(r.errors[0].message).toMatch(/ne figure ni dans la feuille Teams/);
  });

  it('rejects an unreadable file and a bad time zone', async () => {
    const { run, leagues } = setup();
    await expect(run(Buffer.from('not a workbook'))).rejects.toThrow(/could not be read|read/i);
    expect(leagues.assertUserIsLeagueManager).toHaveBeenCalled();
    const service = new LeagueImportService({} as never, leagues as never);
    await expect(service.run({ userId: 'u', leagueId: 'l', file: Buffer.from('x'), timeZone: 'Nope/Zone', dryRun: true })).rejects.toThrow(/time zone/i);
  });
});
