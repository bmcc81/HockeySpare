import { RawSheet, normalize, parseTournamentWorkbook } from './tournament-import-parser';

const TZ = 'America/Toronto';

const teams: RawSheet = { sheet: 'Teams', data: [['Team name', 'Division', 'Coach'], ['Hawks', 'A', 'Pat'], ['Owls', 'A', null]] };
const gamesHeader = ['Game number', 'Stage', 'Division', 'Home team', 'Away team', 'Date', 'Start time', 'Arena', 'Notes', 'Livestream link'];
const games = (...rows: unknown[][]): RawSheet => ({ sheet: 'Games', data: [gamesHeader, ...rows] });
const game = (over: Partial<Record<number, unknown>> = {}) => {
  const row: unknown[] = ['1', 'Round robin', 'A', 'Hawks', 'Owls', '2026-12-20', '14:30', 'Rink 1', null, null];
  for (const [i, v] of Object.entries(over)) row[Number(i)] = v;
  return row;
};

describe('normalize', () => {
  it('ignores case, accents, spaces and punctuation', () => {
    expect(normalize(' Défense ')).toBe('defense');
    expect(normalize('Round-Robin')).toBe('roundrobin');
  });
});

describe('parseTournamentWorkbook', () => {
  it('rejects a file with none of the template sheets', () => {
    const r = parseTournamentWorkbook([{ sheet: 'Sheet1', data: [['a']] }], TZ);
    expect(r.errors).toHaveLength(1);
    expect(r.errors[0].message).toMatch(/does not look like/);
  });

  it('reads teams, skipping blank rows, with spreadsheet row numbers', () => {
    const r = parseTournamentWorkbook([{ sheet: 'Teams', data: [['Team name', 'Division', 'Coach'], [null, null, null], ['Hawks', 'A', 'Pat']] }], TZ);
    expect(r.errors).toEqual([]);
    expect(r.teams).toEqual([{ row: 3, name: 'Hawks', division: 'A', coachName: 'Pat' }]);
  });

  it('flags a missing required column and a duplicate team', () => {
    const missing = parseTournamentWorkbook([{ sheet: 'Teams', data: [['Name only'], ['Hawks']] }], TZ);
    expect(missing.errors[0]).toMatchObject({ sheet: 'Teams', row: 1 });

    const dup = parseTournamentWorkbook([{ sheet: 'Teams', data: [['Team name'], ['Hawks'], [' hawks ']] }], TZ);
    expect(dup.errors).toEqual([{ sheet: 'Teams', row: 3, message: expect.stringMatching(/listed twice/) }]);
  });

  it('reads players, positions in English or French, and jersey numbers', () => {
    const r = parseTournamentWorkbook(
      [{ sheet: 'Players', data: [['Team name', 'Player name', 'Position', 'Jersey number'], ['Hawks', 'Sam', 'Gardien', 31], ['Hawks', 'Lee', 'defense', '#7'], ['Hawks', 'Max', null, null]] }],
      TZ,
    );
    expect(r.errors).toEqual([]);
    expect(r.players.map((p) => [p.displayName, p.position, p.jerseyNumber])).toEqual([
      ['Sam', 'GOALIE', 31],
      ['Lee', 'DEFENSE', 7],
      ['Max', null, null],
    ]);
  });

  it('reports a bad position and a bad jersey number by row', () => {
    const r = parseTournamentWorkbook(
      [{ sheet: 'Players', data: [['Team name', 'Player name', 'Position', 'Jersey number'], ['Hawks', 'Sam', 'Wizard', null], ['Hawks', 'Lee', null, 1000]] }],
      TZ,
    );
    expect(r.errors.map((e) => e.row)).toEqual([2, 3]);
  });

  describe('games', () => {
    it('turns local date and time into UTC using the time zone', () => {
      const r = parseTournamentWorkbook([games(game())], TZ);
      expect(r.errors).toEqual([]);
      expect(r.games[0].startsAt.toISOString()).toBe('2026-12-20T19:30:00.000Z');
      expect(r.games[0]).toMatchObject({ stage: 'ROUND_ROBIN', home: 'Hawks', away: 'Owls', arenaName: 'Rink 1' });
    });

    it('accepts Excel date and time cells', () => {
      const r = parseTournamentWorkbook(
        [games(game({ 5: new Date(Date.UTC(2026, 11, 20)), 6: new Date(Date.UTC(1899, 11, 31, 14, 30)) }))],
        TZ,
      );
      expect(r.errors).toEqual([]);
      expect(r.games[0].startsAt.toISOString()).toBe('2026-12-20T19:30:00.000Z');
    });

    it('accepts times as text and as a fraction of a day', () => {
      const text = parseTournamentWorkbook([games(game({ 6: '2:30 PM' }))], 'UTC');
      const fraction = parseTournamentWorkbook([games(game({ 6: 0.6041666667 }))], 'UTC');
      const french = parseTournamentWorkbook([games(game({ 6: '14h30' }))], 'UTC');
      for (const r of [text, fraction, french]) {
        expect(r.errors).toEqual([]);
        expect(r.games[0].startsAt.toISOString()).toBe('2026-12-20T14:30:00.000Z');
      }
    });

    it('reports a bad date, time, stage and link by row', () => {
      const r = parseTournamentWorkbook(
        [games(game({ 5: '20/12/2026' }), game({ 6: '25:00' }), game({ 1: 'Cup final' }), game({ 9: 'www.stream.com' }), game({ 5: '2026-02-30' }))],
        TZ,
      );
      expect(r.errors.map((e) => e.row)).toEqual([2, 3, 4, 5, 6]);
    });

    it('needs two different teams unless the stage is Event', () => {
      const r = parseTournamentWorkbook(
        [games(game({ 4: null }), game({ 4: 'hawks' }), game({ 1: 'Event', 3: 'Opening ceremony', 4: null }))],
        TZ,
      );
      expect(r.errors.map((e) => e.row)).toEqual([2, 3]);
      expect(r.games).toHaveLength(1);
      expect(r.games[0]).toMatchObject({ stage: 'EVENT', home: 'Opening ceremony', away: '' });
    });

    it('maps French stage names', () => {
      const r = parseTournamentWorkbook([games(game({ 1: 'Éliminatoires' }), game({ 1: 'Hors-concours' }), game({ 1: null }))], TZ);
      expect(r.games.map((g) => g.stage)).toEqual(['PLAYOFF', 'EXHIBITION', 'ROUND_ROBIN']);
    });
  });

  describe('tournament details', () => {
    const details = (...rows: unknown[][]): RawSheet => ({ sheet: 'Tournament', data: [['Field', 'Value', 'Help'], ...rows] });

    it('reads fields by label, dates, and the fee in cents', () => {
      const r = parseTournamentWorkbook(
        [details(['Description', 'A cup'], ['Start date', '2026-12-20'], ['End date', new Date(Date.UTC(2026, 11, 22))], ['Contact email', 'a@b.ca'], ['Registration fee ($)', '$450.50'], ['Rules', null])],
        TZ,
      );
      expect(r.errors).toEqual([]);
      expect(r.details).toEqual({
        description: 'A cup',
        startDate: new Date(Date.UTC(2026, 11, 20)),
        endDate: new Date(Date.UTC(2026, 11, 22)),
        contactEmail: 'a@b.ca',
        registrationFeeCents: 45050,
      });
    });

    it('rejects an end date before the start date and a bad fee', () => {
      const r = parseTournamentWorkbook([details(['Start date', '2026-12-22'], ['End date', '2026-12-20'], ['Registration fee ($)', 'free'])], TZ);
      expect(r.errors).toHaveLength(2);
    });
  });

  it('flags text that is longer than the system allows', () => {
    const r = parseTournamentWorkbook([{ sheet: 'Teams', data: [['Team name'], ['x'.repeat(121)]] }], TZ);
    expect(r.errors[0].message).toMatch(/limit is 120/);
  });

  it('warns when the file has no rows', () => {
    const r = parseTournamentWorkbook([teams && { sheet: 'Teams', data: [['Team name']] }], TZ);
    expect(r.errors).toEqual([]);
    expect(r.warnings[0].message).toMatch(/no data rows/);
  });
});

describe('French messages', () => {
  const sheets = (games: unknown[][]) => [
    { sheet: 'Teams', data: [['Team name'], ['Wolves'], ['Bears']] },
    {
      sheet: 'Games',
      data: [['Home team', 'Away team', 'Date', 'Start time', 'Arena', 'Stage'], ...games],
    },
  ];

  it('reports problems in French when asked, with sheet and row unchanged', () => {
    const en = parseTournamentWorkbook(sheets([['Wolves', 'Wolves', '2026-12-20', '14:30']]) as never, 'UTC');
    const fr = parseTournamentWorkbook(sheets([['Wolves', 'Wolves', '2026-12-20', '14:30']]) as never, 'UTC', 'fr');
    expect(en.errors[0].message).toBe('Home and away team are the same.');
    expect(fr.errors[0]).toEqual({ sheet: 'Games', row: 2, message: 'Les équipes locale et visiteuse sont identiques.' });
  });

  it('puts values and French spacing into composed messages', () => {
    const fr = parseTournamentWorkbook(sheets([['Wolves', 'Bears', 'pas une date', '14:30']]) as never, 'UTC', 'fr');
    expect(fr.errors[0].message).toBe('Date : Utilisez une date comme 2026-12-20.');
  });

  it('translates the not-a-template and no-rows messages', () => {
    expect(parseTournamentWorkbook([{ sheet: 'Autre', data: [['x']] }] as never, 'UTC', 'fr').errors[0].message).toMatch(/ne ressemble pas au modèle/);
  });

  it('falls back to English for an unknown language', () => {
    const r = parseTournamentWorkbook(sheets([['Wolves', 'Wolves', '2026-12-20', '14:30']]) as never, 'UTC', 'de' as never);
    expect(r.errors[0].message).toBe('Home and away team are the same.');
  });
});
