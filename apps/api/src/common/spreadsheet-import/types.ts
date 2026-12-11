import type { ImportLang } from './messages';

export type { ImportLang };

export interface ImportIssue {
  /** Sheet the problem is on, or null for the file as a whole. */
  sheet: string | null;
  /** Spreadsheet row number (the header is row 1), or null for the sheet as a whole. */
  row: number | null;
  message: string;
}

/** One sheet as read from the file: rows of cells, header row first. */
export interface RawSheet {
  sheet: string;
  data: unknown[][];
}

export interface ColumnSpec {
  key: string;
  header: string;
  required?: boolean;
  width: number;
  /** Shown as a cell note on the header. */
  help: string;
  /** Allowed values, offered as a dropdown. */
  options?: string[];
}

export const MAX_ROWS_PER_SHEET = 2000;
export const MAX_FILE_BYTES = 2 * 1024 * 1024;

export type PlayerPosition = 'GOALIE' | 'DEFENSE' | 'FORWARD';
