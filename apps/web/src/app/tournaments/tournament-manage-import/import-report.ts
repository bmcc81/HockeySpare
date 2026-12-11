/** What the import endpoint reports, for a preview or a finished import. */
export interface ImportIssue {
  sheet: string | null;
  row: number | null;
  message: string;
}

export interface ImportCounts {
  add: number;
  skip: number;
}

export interface ImportReport {
  ok: boolean;
  dryRun: boolean;
  applied: boolean;
  errors: ImportIssue[];
  warnings: ImportIssue[];
  counts: { venues: ImportCounts; teams: ImportCounts; players: ImportCounts; games: ImportCounts };
  details: { set: string[]; kept: string[] };
}

/** True when importing would add or fill in something. */
export function hasChanges(report: ImportReport): boolean {
  const { venues, teams, players, games } = report.counts;

  return venues.add + teams.add + players.add + games.add + report.details.set.length > 0;
}
