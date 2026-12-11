import { ForbiddenException } from '@nestjs/common';
import ExcelJS from 'exceljs';
// The real classes pull in the generated Prisma client, which Jest cannot load.
jest.mock('../../../prisma/prisma.service', () => ({ PrismaService: class {} }));
jest.mock('../tournaments.service', () => ({ TournamentsService: class {} }));

import { TournamentImportService } from './tournament-import.service';

type Rows = unknown[][];

async function workbook(sheets: Record<string, Rows>): Promise<Buffer> {
  const wb = new ExcelJS.Workbook();
  for (const [name, rows] of Object.entries(sheets)) {
    const ws = wb.addWorksheet(name);
    rows.forEach((r) => ws.addRow(r));
  }
  return Buffer.from(await wb.xlsx.writeBuffer());
}

const TEAMS_HEADER = ['Team name', 'Division', 'Coach'];
const PLAYERS_HEADER = ['Team name', 'Player name', 'Position', 'Jersey number'];
const GAMES_HEADER = ['Game number', 'Stage', 'Division', 'Home team', 'Away team', 'Date', 'Start time'];
const VENUES_HEADER = ['Venue name'];

function setup(overrides: { tournament?: Record<string, unknown>; existing?: Record<string, unknown> } = {}) {
  const created = {
    update: [] as unknown[],
    venues: [] as unknown[],
    teams: [] as { id: string; name: string }[],
    players: [] as Record<string, unknown>[],
    games: [] as Record<string, unknown>[],
    audit: [] as unknown[],
  };

  const tournament = { id: 't1', description: null, rules: 'Existing rules', ...overrides.tournament };
  const existing = { venues: [], teams: [], games: [], ...overrides.existing };

  const tx = {
    tournament: { update: async (a: unknown) => void created.update.push(a) },
    tournamentVenue: { createMany: async (a: { data: unknown[] }) => void created.venues.push(...a.data) },
    tournamentTeam: {
      create: async (a: { data: { name: string } }) => {
        const t = { id: `new${created.teams.length + 1}`, name: a.data.name };
        created.teams.push(t);
        return t;
      },
    },
    tournamentTeamPlayer: { createMany: async (a: { data: Record<string, unknown>[] }) => void created.players.push(...a.data) },
    tournamentGame: { createMany: async (a: { data: Record<string, unknown>[] }) => void created.games.push(...a.data) },
    tournamentAuditLogEntry: { create: async (a: unknown) => void created.audit.push(a) },
  };

  const prisma = {
    tournament: { findUniqueOrThrow: async () => existing },
    $transaction: async (fn: (t: typeof tx) => Promise<void>) => fn(tx),
  };
  const tournaments = { assertCanManageTournament: jest.fn(async () => tournament) };

  const service = new TournamentImportService(prisma as never, tournaments as never);
  const run = async (file: Buffer, dryRun = false, lang?: 'en' | 'fr') =>
    service.run({ userId: 'u1', tournamentId: 't1', file, timeZone: 'America/Toronto', dryRun, lang });

  return { run, created, tournaments };
}

const fullFile = () =>
  workbook({
    Tournament: [['Field', 'Value'], ['Description', 'A cup'], ['Rules', 'New rules']],
    Venues: [VENUES_HEADER, ['Rink 1']],
    Teams: [TEAMS_HEADER, ['Hawks', 'A', 'Pat'], ['Owls', 'A']],
    Players: [PLAYERS_HEADER, ['Hawks', 'Sam', 'Goalie', 31], ['owls', 'Lee']],
    Games: [GAMES_HEADER, ['1', 'Round robin', 'A', 'Hawks', 'Owls', '2026-12-20', '14:30'], [null, 'Event', null, 'Opening ceremony', null, '2026-12-20', '09:00']],
  });

describe('TournamentImportService in French', () => {
  it('answers in French when asked, for problems in the file and for a file that cannot be read', async () => {
    const { run } = setup();
    const bad = await workbook({ Teams: [TEAMS_HEADER, ['Hawks'], ['hawks']] });
    const report = await run(bad, true, 'fr');
    expect(report.errors[0].message).toMatch(/apparaît deux fois/);

    const report2 = await run(await fullFile(), true, 'fr');
    expect(report2.details).toEqual({ set: ['Description'], kept: ['Règlements'] });

    await expect(run(Buffer.from('not a spreadsheet'), true, 'fr')).rejects.toThrow(/Impossible de lire ce fichier/);
    await expect(run(Buffer.from('not a spreadsheet'), true)).rejects.toThrow(/could not be read/);
  });
});

describe('TournamentImportService', () => {
  it('a preview reports what would happen and writes nothing', async () => {
    const { run, created } = setup();
    const report = await run(await fullFile(), true);

    expect(report).toMatchObject({
      ok: true,
      dryRun: true,
      applied: false,
      counts: { venues: { add: 1, skip: 0 }, teams: { add: 2, skip: 0 }, players: { add: 2, skip: 0 }, games: { add: 2, skip: 0 } },
      details: { set: ['Description'], kept: ['Rules'] },
    });
    expect(created.teams).toEqual([]);
    expect(created.games).toEqual([]);
  });

  it('imports, links games and players to the new teams, and fills only blank details', async () => {
    const { run, created } = setup();
    const report = await run(await fullFile());

    expect(report.applied).toBe(true);
    expect(created.update).toEqual([{ where: { id: 't1' }, data: { description: 'A cup' } }]);
    expect(created.teams.map((t) => t.name)).toEqual(['Hawks', 'Owls']);
    expect(created.players).toEqual([
      { teamId: 'new1', displayName: 'Sam', position: 'GOALIE', jerseyNumber: 31 },
      { teamId: 'new2', displayName: 'Lee', position: null, jerseyNumber: null },
    ]);
    expect(created.games[0]).toMatchObject({ homeTeamId: 'new1', awayTeamId: 'new2', homeTeamName: 'Hawks', awayTeamName: 'Owls', startsAt: new Date('2026-12-20T19:30:00.000Z') });
    // An event title is never linked to a team.
    expect(created.games[1]).toMatchObject({ stage: 'EVENT', homeTeamName: 'Opening ceremony', homeTeamId: null, awayTeamId: null });
    expect(created.audit).toHaveLength(1);
  });

  it('skips what is already in the tournament and links to existing teams', async () => {
    const { run, created } = setup({
      existing: {
        venues: [{ name: 'rink 1' }],
        teams: [{ id: 'old1', name: 'Hawks', players: [{ displayName: 'sam' }] }],
        games: [],
      },
    });
    const report = await run(await fullFile());

    expect(report.counts).toMatchObject({ venues: { add: 0, skip: 1 }, teams: { add: 1, skip: 1 }, players: { add: 1, skip: 1 } });
    expect(created.teams.map((t) => t.name)).toEqual(['Owls']);
    expect(created.games[0]).toMatchObject({ homeTeamId: 'old1', awayTeamId: 'new1' });
  });

  it('importing the same file twice adds nothing the second time', async () => {
    const first = setup();
    await first.run(await fullFile());
    const second = setup({
      existing: {
        venues: [{ name: 'Rink 1' }],
        teams: [
          { id: 'a', name: 'Hawks', players: [{ displayName: 'Sam' }] },
          { id: 'b', name: 'Owls', players: [{ displayName: 'Lee' }] },
        ],
        games: first.created.games.map((g) => ({ homeTeamName: g['homeTeamName'], awayTeamName: g['awayTeamName'], startsAt: g['startsAt'] })),
      },
    });
    const report = await second.run(await fullFile());

    expect(report.counts).toEqual({
      venues: { add: 0, skip: 1 },
      teams: { add: 0, skip: 2 },
      players: { add: 0, skip: 2 },
      games: { add: 0, skip: 2 },
    });
  });

  it('warns about a game team that is not listed, but still imports it by name', async () => {
    const { run, created } = setup();
    const file = await workbook({ Games: [GAMES_HEADER, [null, null, null, 'Wolves', 'Bears', '2026-12-20', '10:00']] });
    const report = await run(file);

    expect(report.ok).toBe(true);
    expect(report.warnings.map((w) => w.message)).toEqual([expect.stringContaining('"Wolves"'), expect.stringContaining('"Bears"')]);
    expect(created.games[0]).toMatchObject({ homeTeamName: 'Wolves', homeTeamId: null });
  });

  it('writes nothing when a player names an unknown team', async () => {
    const { run, created } = setup();
    const file = await workbook({
      Teams: [TEAMS_HEADER, ['Hawks']],
      Players: [PLAYERS_HEADER, ['Hawkz', 'Sam']],
    });
    const report = await run(file);

    expect(report.ok).toBe(false);
    expect(report.errors).toEqual([{ sheet: 'Players', row: 2, message: expect.stringContaining('"Hawkz"') }]);
    expect(created.teams).toEqual([]);
  });

  it('writes nothing when any row has a problem', async () => {
    const { run, created } = setup();
    const file = await workbook({
      Teams: [TEAMS_HEADER, ['Hawks']],
      Games: [GAMES_HEADER, [null, null, null, 'Hawks', 'Owls', 'tomorrow', '10:00']],
    });
    const report = await run(file);

    expect(report.ok).toBe(false);
    expect(report.errors[0]).toMatchObject({ sheet: 'Games', row: 2 });
    expect(created.teams).toEqual([]);
  });

  it('rejects files that are not spreadsheets, and users who cannot manage the tournament', async () => {
    const { run, tournaments } = setup();
    await expect(run(Buffer.from('not a spreadsheet'))).rejects.toThrow('could not be read');

    tournaments.assertCanManageTournament.mockRejectedValueOnce(new ForbiddenException());
    await expect(run(await fullFile())).rejects.toBeInstanceOf(ForbiddenException);
  });
});
