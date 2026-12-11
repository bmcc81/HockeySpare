import { COLUMNS, SHEET } from './league-import-spec';
import { RawSheet, parseLeagueWorkbook } from './league-import-parser';

const head = (cols: (typeof COLUMNS)[keyof typeof COLUMNS]) => cols.map((c) => c.header);

/** Rows are given by column key; the header comes from the spec, so the tests follow it. */
function sheet(name: string, cols: (typeof COLUMNS)[keyof typeof COLUMNS], rows: Record<string, unknown>[]): RawSheet {
  return { sheet: name, data: [head(cols), ...rows.map((r) => cols.map((c) => r[c.key] ?? null))] };
}

const game = { date: '2026-12-20', time: '19:30', home: 'Hawks', away: 'Owls' };
const parse = (sheets: RawSheet[], lang?: 'en' | 'fr') => parseLeagueWorkbook(sheets, 'America/Toronto', lang);

describe('parseLeagueWorkbook', () => {
  it('rejects a file with none of the template sheets', () => {
    const r = parse([{ sheet: 'Other', data: [['x']] }]);
    expect(r.errors).toEqual([{ sheet: null, row: null, message: expect.stringMatching(/league template/) }]);
  });

  it('reads every sheet', () => {
    const r = parse([
      sheet(SHEET.arenas, COLUMNS.arenas, [{ name: 'Rink 1', address: '1 Main St' }]),
      sheet(SHEET.teams, COLUMNS.teams, [{ name: 'Hawks' }, { name: 'Owls' }]),
      sheet(SHEET.players, COLUMNS.players, [
        { team: 'Hawks', name: 'Sam Lee', email: 'Sam@X.com', position: 'Goalie', type: 'Spare', role: 'Captain' },
        { team: 'Owls', name: 'Pat', email: 'pat@x.com' },
      ]),
      sheet(SHEET.games, COLUMNS.games, [{ ...game, arena: 'Rink 1', title: 'Opener', notes: 'n' }]),
      sheet(SHEET.results, COLUMNS.results, [{ ...game, homeScore: 4, awayScore: 2 }]),
      sheet(SHEET.stats, COLUMNS.stats, [{ ...game, team: 'Hawks', player: 'Sam Lee', goals: 2, plusMinus: -1 }]),
    ]);

    expect(r.errors).toEqual([]);
    expect(r.arenas).toEqual([{ row: 2, name: 'Rink 1', address: '1 Main St' }]);
    expect(r.teams.map((t) => t.name)).toEqual(['Hawks', 'Owls']);
    expect(r.players[0]).toMatchObject({ email: 'sam@x.com', position: 'GOALIE', memberType: 'SPARE', role: 'CAPTAIN' });
    expect(r.players[1]).toMatchObject({ position: null, memberType: 'REGULAR', role: 'PLAYER' });
    // 19:30 in Toronto in December is 00:30 UTC the next day.
    expect(r.games[0].startsAt.toISOString()).toBe('2026-12-21T00:30:00.000Z');
    expect(r.games[0]).toMatchObject({ title: 'Opener', arenaName: 'Rink 1' });
    expect(r.results[0]).toMatchObject({ homeScore: 4, awayScore: 2, periods: null });
    expect(r.stats[0]).toMatchObject({ goals: 2, assists: 0, penaltyMins: 0, plusMinus: -1 });
  });

  it('accepts French position, type and role words', () => {
    const r = parse([
      sheet(SHEET.players, COLUMNS.players, [{ team: 'A', name: 'N', email: 'n@x.com', position: 'Gardien', type: 'Substitut', role: 'Capitaine' }]),
    ]);
    expect(r.errors).toEqual([]);
    expect(r.players[0]).toMatchObject({ position: 'GOALIE', memberType: 'SPARE', role: 'CAPTAIN' });
  });

  it('reports player problems with sheet and row', () => {
    const r = parse([
      sheet(SHEET.players, COLUMNS.players, [
        { team: 'A', name: 'No email', email: '' },
        { team: 'A', name: 'Bad', email: 'not-an-email' },
        { team: 'A', name: 'Pos', email: 'p@x.com', position: 'Wing' },
        { team: 'A', name: 'Type', email: 't@x.com', type: 'Maybe' },
        { team: 'A', name: 'Role', email: 'r@x.com', role: 'Boss' },
      ]),
    ]);
    expect(r.errors.map((e) => [e.sheet, e.row])).toEqual([['Players', 2], ['Players', 3], ['Players', 4], ['Players', 5], ['Players', 6]]);
    expect(r.errors[0].message).toMatch(/Every player needs an email/);
    expect(r.errors[2].message).toMatch(/Position "Wing"/);
  });

  it('checks the game columns of Games, Results and Player stats rows', () => {
    const r = parse([
      sheet(SHEET.games, COLUMNS.games, [
        { ...game, date: 'soon' },
        { ...game, away: 'Hawks' },
        { ...game, home: '' },
        { ...game, time: '25:00' },
      ]),
    ]);
    expect(r.errors.map((e) => e.message)).toEqual([
      'Date: Use a date like 2026-12-20.',
      'Home and away team are the same.',
      'Home team is empty.',
      'Start time: Use a time like 14:30 or 2:30 PM.',
    ]);
  });

  it('checks scores, and period scores that must add up', () => {
    const r = parse([
      sheet(SHEET.results, COLUMNS.results, [
        { ...game, homeScore: 'x', awayScore: 1 },
        { ...game, time: '20:00', homeScore: 100, awayScore: 1 },
        { ...game, time: '21:00', homeScore: 3, awayScore: 1, homeP1: 1, homeP2: 1, homeP3: 0, homeOT: 0, awayP1: 1 },
        { ...game, time: '22:00', homeScore: 3, awayScore: 1, homeP1: 1, homeP2: 1, homeP3: 1, awayP1: 0, awayP2: 1 },
      ]),
    ]);
    expect(r.errors.map((e) => e.message)).toEqual([
      'Home score "x" must be a whole number from 0 to 99.',
      'Home score "100" must be a whole number from 0 to 99.',
      'The home period and overtime scores add up to 2, but the final score is 3.',
    ]);
    expect(r.results).toHaveLength(1);
    expect(r.results[0].periods).toEqual({ home: [1, 1, 1, 0], away: [0, 1, 0, 0] });
  });

  it('flags a game listed twice on Results and a player listed twice for a game', () => {
    const r = parse([
      sheet(SHEET.results, COLUMNS.results, [{ ...game, homeScore: 1, awayScore: 0 }, { ...game, homeScore: 1, awayScore: 0 }]),
      sheet(SHEET.stats, COLUMNS.stats, [{ ...game, team: 'Hawks', player: 'Sam' }, { ...game, team: 'HAWKS', player: 'sam' }]),
    ]);
    expect(r.errors.map((e) => [e.sheet, e.row, e.message])).toEqual([
      ['Results', 3, 'This game is listed twice on the Results sheet.'],
      ['Player stats', 3, '"sam" is listed twice for this game.'],
    ]);
  });

  it('checks the stat numbers', () => {
    const r = parse([sheet(SHEET.stats, COLUMNS.stats, [{ ...game, team: 'Hawks', player: 'Sam', goals: -1, assists: 1.5, pim: 1000, plusMinus: 100 }])]);
    // Every bad number on the row is reported, not just the first.
    expect(r.errors.map((e) => e.message.split(' "')[0])).toEqual(['Goals', 'Assists', 'Penalty minutes', 'Plus/minus']);
  });

  it('reports a missing required column, and warns when there is nothing to import', () => {
    const noCol = parse([{ sheet: SHEET.teams, data: [['Name'], ['Hawks']] }]);
    expect(noCol.errors[0]).toMatchObject({ sheet: 'Teams', row: 1 });
    const empty = parse([sheet(SHEET.teams, COLUMNS.teams, [])]);
    expect(empty.errors).toEqual([]);
    expect(empty.warnings[0].message).toMatch(/no data rows/);
  });

  it('writes problems in French when asked', () => {
    const r = parse([sheet(SHEET.players, COLUMNS.players, [{ team: 'A', name: 'N', email: 'pas-un-courriel' }])], 'fr');
    expect(r.errors[0].message).toBe('« pas-un-courriel » n’est pas une adresse courriel valide.');
    const periods = parse([sheet(SHEET.results, COLUMNS.results, [{ ...game, homeScore: 3, awayScore: 1, homeP1: 1 }])], 'fr');
    expect(periods.errors[0].message).toMatch(/\(locale\) totalisent 1/);
  });
});
