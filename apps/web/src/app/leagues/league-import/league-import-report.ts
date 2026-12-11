import { ImportCounts, ImportIssue } from '../../tournaments/tournament-manage-import/import-report';

export type { ImportCounts, ImportIssue };

/** What the league import endpoint reports, for a preview or a finished import. */
export interface LeagueImportReport {
  ok: boolean;
  dryRun: boolean;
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
  /** Invite emails sent (or, in a preview, that would be sent). */
  invites: number;
}

/** The rows of the summary table, in the order they are shown. */
export const LEAGUE_IMPORT_ROWS = ['arenas', 'teams', 'players', 'games', 'results', 'stats'] as const;
export type LeagueImportRow = (typeof LEAGUE_IMPORT_ROWS)[number];

/** True when importing would add something. */
export function hasChanges(report: LeagueImportReport): boolean {
  return LEAGUE_IMPORT_ROWS.some((row) => report.counts[row].add > 0);
}
