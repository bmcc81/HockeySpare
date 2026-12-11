import { ImportReport, hasChanges } from './import-report';

const report = (over: Partial<ImportReport['counts']> = {}, set: string[] = []): ImportReport => ({
  ok: true,
  dryRun: true,
  applied: false,
  errors: [],
  warnings: [],
  counts: {
    venues: { add: 0, skip: 0 },
    teams: { add: 0, skip: 0 },
    players: { add: 0, skip: 0 },
    games: { add: 0, skip: 0 },
    ...over,
  },
  details: { set, kept: [] },
});

describe('hasChanges', () => {
  it('is false when everything is already there', () => {
    expect(hasChanges(report({ teams: { add: 0, skip: 3 } }))).toBe(false);
  });

  it('is true when anything would be added or filled in', () => {
    expect(hasChanges(report({ games: { add: 1, skip: 0 } }))).toBe(true);
    expect(hasChanges(report({}, ['Description']))).toBe(true);
  });
});
