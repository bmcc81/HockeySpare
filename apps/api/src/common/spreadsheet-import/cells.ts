import { Msg } from './messages';
import { ColumnSpec, ImportIssue, MAX_ROWS_PER_SHEET, PlayerPosition, RawSheet } from './types';

export const POSITIONS: Record<string, PlayerPosition> = {
  goalie: 'GOALIE',
  goalies: 'GOALIE',
  goaltender: 'GOALIE',
  g: 'GOALIE',
  gardien: 'GOALIE',
  defense: 'DEFENSE',
  defence: 'DEFENSE',
  defenseman: 'DEFENSE',
  d: 'DEFENSE',
  defenseur: 'DEFENSE',
  forward: 'FORWARD',
  f: 'FORWARD',
  attaquant: 'FORWARD',
  avant: 'FORWARD',
};

/** Lower case, no accents, letters and digits only: "Défense " becomes "defense". */
export function normalize(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '');
}

export function cellText(value: unknown): string {
  if (value === null || value === undefined) return '';
  if (value instanceof Date) return value.toISOString();
  return String(value).trim();
}

export function isBlank(row: unknown[]): boolean {
  return row.every((cell) => cellText(cell) === '');
}

/** Whole calendar date from a cell, or an error message. */
export function parseDate(value: unknown, msg: Msg): { y: number; m: number; d: number } | string {
  let y: number, m: number, d: number;

  if (value instanceof Date) {
    y = value.getUTCFullYear();
    m = value.getUTCMonth() + 1;
    d = value.getUTCDate();
  } else if (typeof value === 'number') {
    // An unformatted Excel serial number (days since 1899-12-30).
    const date = new Date(Date.UTC(1899, 11, 30) + Math.floor(value) * 86400000);
    y = date.getUTCFullYear();
    m = date.getUTCMonth() + 1;
    d = date.getUTCDate();
  } else {
    const match = cellText(value).match(/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})/);
    if (!match) return msg('dateFormat');
    y = Number(match[1]);
    m = Number(match[2]);
    d = Number(match[3]);
  }

  const check = new Date(Date.UTC(y, m - 1, d));
  if (y < 2000 || y > 2100 || check.getUTCMonth() !== m - 1 || check.getUTCDate() !== d) {
    return msg('dateInvalid', { value: `${y}-${m}-${d}` });
  }

  return { y, m, d };
}

/** Time of day from a cell, or an error message. */
export function parseTime(value: unknown, msg: Msg): { h: number; mi: number } | string {
  let h: number, mi: number;

  if (value instanceof Date) {
    h = value.getUTCHours();
    mi = value.getUTCMinutes();
  } else if (typeof value === 'number') {
    const minutes = Math.round((value % 1) * 1440);
    h = Math.floor(minutes / 60) % 24;
    mi = minutes % 60;
  } else {
    const text = cellText(value).toLowerCase();
    const match = text.match(/^(\d{1,2})\s*(?:[:h.]\s*(\d{2})?)?\s*(am|pm|a\.m\.|p\.m\.)?$/);
    if (!match) return msg('timeFormat');
    h = Number(match[1]);
    mi = match[2] ? Number(match[2]) : 0;
    const meridiem = match[3]?.[0];
    if (meridiem) {
      if (h < 1 || h > 12) return msg('timeFormat');
      h = (h % 12) + (meridiem === 'p' ? 12 : 0);
    }
  }

  if (h > 23 || mi > 59) return msg('timeFormat');

  return { h, mi };
}

export class SheetReader {
  /** Header index by column key; rows start after the header. */
  constructor(
    readonly name: string,
    readonly rows: { row: number; cells: unknown[] }[],
    private readonly index: Record<string, number>,
  ) {}

  get(cells: unknown[], key: string): string {
    const i = this.index[key];
    return i === undefined ? '' : cellText(cells[i]);
  }

  raw(cells: unknown[], key: string): unknown {
    const i = this.index[key];
    return i === undefined ? undefined : cells[i];
  }
}

/** Sheets of a workbook by normalized name, for looking a sheet up whatever its capitalisation. */
export function sheetsByName(sheets: RawSheet[]): Map<string, RawSheet> {
  return new Map(sheets.map((s) => [normalize(s.sheet), s]));
}

/**
 * Opens one sheet: finds each column by its heading, reports a missing
 * required column or too many rows, and returns the rows that are not blank.
 * Returns null when the sheet is absent, empty or has a problem (already
 * reported in `errors`).
 */
export function openSheet(
  byName: Map<string, RawSheet>,
  sheetName: string,
  columns: ColumnSpec[],
  errors: ImportIssue[],
  msg: Msg,
): SheetReader | null {
  const sheet = byName.get(normalize(sheetName));
  if (!sheet || sheet.data.length === 0) return null;

  const header = sheet.data[0].map((cell) => normalize(cellText(cell)));
  const index: Record<string, number> = {};
  let missing = false;

  for (const col of columns) {
    const at = header.indexOf(normalize(col.header));
    if (at >= 0) index[col.key] = at;
    else if (col.required) {
      errors.push({ sheet: sheetName, row: 1, message: msg('columnMissing', { header: col.header }) });
      missing = true;
    }
  }
  if (missing) return null;

  const rows = sheet.data
    .slice(1)
    .map((cells, i) => ({ row: i + 2, cells }))
    .filter((r) => !isBlank(r.cells));

  if (rows.length > MAX_ROWS_PER_SHEET) {
    errors.push({ sheet: sheetName, row: null, message: msg('tooManyRows', { count: rows.length, max: MAX_ROWS_PER_SHEET }) });
    return null;
  }

  return new SheetReader(sheetName, rows, index);
}
