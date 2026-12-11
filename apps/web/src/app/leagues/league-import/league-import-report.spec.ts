import { LeagueImportReport, hasChanges } from './league-import-report';

const report = (over: Partial<LeagueImportReport['counts']> = {}): LeagueImportReport => ({
  ok: true,
  dryRun: true,
  applied: false,
  errors: [],
  warnings: [],
  counts: {
    arenas: { add: 0, skip: 0 },
    teams: { add: 0, skip: 0 },
    players: { add: 0, skip: 0 },
    games: { add: 0, skip: 0 },
    results: { add: 0, skip: 0 },
    stats: { add: 0, skip: 0 },
    ...over,
  },
  invites: 0,
});

describe('hasChanges', () => {
  it('is false when everything is already there', () => {
    expect(hasChanges(report({ teams: { add: 0, skip: 3 } }))).toBe(false);
  });

  it('is true when any sheet would add something, including results and stats', () => {
    expect(hasChanges(report({ arenas: { add: 1, skip: 0 } }))).toBe(true);
    expect(hasChanges(report({ results: { add: 1, skip: 0 } }))).toBe(true);
    expect(hasChanges(report({ stats: { add: 2, skip: 0 } }))).toBe(true);
  });
});
