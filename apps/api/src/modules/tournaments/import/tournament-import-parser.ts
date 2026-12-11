import { COLUMNS, DETAIL_FIELDS, SHEET } from './import-spec';
import { zonedTimeToUtc } from './local-time';

export type GameStage = 'ROUND_ROBIN' | 'PLAYOFF' | 'EXHIBITION' | 'EVENT';
export type PlayerPosition = 'GOALIE' | 'DEFENSE' | 'FORWARD';

export interface ImportIssue {
  /** Sheet the problem is on, or null for the file as a whole. */
  sheet: string | null;
  /** Spreadsheet row number (the header is row 1), or null for the sheet as a whole. */
  row: number | null;
  message: string;
}

export interface ParsedDetails {
  description?: string;
  rules?: string;
  startDate?: Date;
  endDate?: Date;
  contactName?: string;
  contactEmail?: string;
  contactPhone?: string;
  registrationFeeCents?: number;
}

export interface ParsedImport {
  details: ParsedDetails;
  venues: { row: number; name: string; address: string | null; parkingInfo: string | null; dressingRoomInfo: string | null; concessionsInfo: string | null }[];
  teams: { row: number; name: string; division: string | null; coachName: string | null }[];
  players: { row: number; team: string; displayName: string; position: PlayerPosition | null; jerseyNumber: number | null }[];
  games: {
    row: number;
    gameNumber: string | null;
    stage: GameStage;
    division: string | null;
    home: string;
    away: string;
    startsAt: Date;
    arenaName: string | null;
    notes: string | null;
    livestreamUrl: string | null;
  }[];
  errors: ImportIssue[];
  warnings: ImportIssue[];
}

/** One sheet as read from the file: rows of cells, header row first. */
export interface RawSheet {
  sheet: string;
  data: unknown[][];
}

const MAX_ROWS_PER_SHEET = 2000;

const STAGES: Record<string, GameStage> = {
  roundrobin: 'ROUND_ROBIN',
  pool: 'ROUND_ROBIN',
  ronde: 'ROUND_ROBIN',
  rondepreliminaire: 'ROUND_ROBIN',
  playoff: 'PLAYOFF',
  playoffs: 'PLAYOFF',
  eliminatoire: 'PLAYOFF',
  eliminatoires: 'PLAYOFF',
  series: 'PLAYOFF',
  exhibition: 'EXHIBITION',
  horsconcours: 'EXHIBITION',
  amical: 'EXHIBITION',
  event: 'EVENT',
  evenement: 'EVENT',
};

const POSITIONS: Record<string, PlayerPosition> = {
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

function cellText(value: unknown): string {
  if (value === null || value === undefined) return '';
  if (value instanceof Date) return value.toISOString();
  return String(value).trim();
}

function isBlank(row: unknown[]): boolean {
  return row.every((cell) => cellText(cell) === '');
}

/** Whole calendar date from a cell, or an error message. */
function parseDate(value: unknown): { y: number; m: number; d: number } | string {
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
    if (!match) return 'Use a date like 2026-12-20.';
    y = Number(match[1]);
    m = Number(match[2]);
    d = Number(match[3]);
  }

  const check = new Date(Date.UTC(y, m - 1, d));
  if (y < 2000 || y > 2100 || check.getUTCMonth() !== m - 1 || check.getUTCDate() !== d) {
    return `"${y}-${m}-${d}" is not a real date. Use a date like 2026-12-20.`;
  }

  return { y, m, d };
}

/** Time of day from a cell, or an error message. */
function parseTime(value: unknown): { h: number; mi: number } | string {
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
    if (!match) return 'Use a time like 14:30 or 2:30 PM.';
    h = Number(match[1]);
    mi = match[2] ? Number(match[2]) : 0;
    const meridiem = match[3]?.[0];
    if (meridiem) {
      if (h < 1 || h > 12) return 'Use a time like 14:30 or 2:30 PM.';
      h = (h % 12) + (meridiem === 'p' ? 12 : 0);
    }
  }

  if (h > 23 || mi > 59) return 'Use a time like 14:30 or 2:30 PM.';

  return { h, mi };
}

class SheetReader {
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

export function parseTournamentWorkbook(sheets: RawSheet[], timeZone: string): ParsedImport {
  const result: ParsedImport = { details: {}, venues: [], teams: [], players: [], games: [], errors: [], warnings: [] };
  const byName = new Map(sheets.map((s) => [normalize(s.sheet), s]));

  const error = (sheet: string | null, row: number | null, message: string) => result.errors.push({ sheet, row, message });
  const warn = (sheet: string | null, row: number | null, message: string) => result.warnings.push({ sheet, row, message });

  const known = [SHEET.details, SHEET.venues, SHEET.teams, SHEET.players, SHEET.games];
  if (!known.some((name) => byName.has(normalize(name)))) {
    error(null, null, 'This does not look like the HockeySpare template: none of its sheets (Tournament, Venues, Teams, Players, Games) were found. Download the template and fill that in.');
    return result;
  }

  const open = (sheetName: string, columns: (typeof COLUMNS)[keyof typeof COLUMNS]): SheetReader | null => {
    const sheet = byName.get(normalize(sheetName));
    if (!sheet || sheet.data.length === 0) return null;

    const header = sheet.data[0].map((cell) => normalize(cellText(cell)));
    const index: Record<string, number> = {};
    let missing = false;

    for (const col of columns) {
      const at = header.indexOf(normalize(col.header));
      if (at >= 0) index[col.key] = at;
      else if (col.required) {
        error(sheetName, 1, `The "${col.header}" column is missing. Use the columns from the template, in row 1.`);
        missing = true;
      }
    }
    if (missing) return null;

    const rows = sheet.data
      .slice(1)
      .map((cells, i) => ({ row: i + 2, cells }))
      .filter((r) => !isBlank(r.cells));

    if (rows.length > MAX_ROWS_PER_SHEET) {
      error(sheetName, null, `This sheet has ${rows.length} rows. The limit is ${MAX_ROWS_PER_SHEET} per sheet.`);
      return null;
    }

    return new SheetReader(sheetName, rows, index);
  };

  const tooLong = (sheet: string, row: number, label: string, value: string, max: number): boolean => {
    if (value.length > max) {
      error(sheet, row, `${label} is ${value.length} characters long. The limit is ${max}.`);
      return true;
    }
    return false;
  };

  // --- Tournament details: label in column A, value in column B ---
  const detailSheet = byName.get(normalize(SHEET.details));
  if (detailSheet) {
    const limits: Record<string, number> = { description: 2000, rules: 20000, contactName: 120, contactEmail: 200, contactPhone: 40 };

    detailSheet.data.forEach((cells, i) => {
      const row = i + 1;
      const field = DETAIL_FIELDS.find((f) => normalize(f.label) === normalize(cellText(cells[0])));
      const raw = cells[1];
      const text = cellText(raw);
      if (!field || text === '') return;

      if (field.key === 'startDate' || field.key === 'endDate') {
        const d = parseDate(raw);
        if (typeof d === 'string') return error(SHEET.details, row, `${field.label}: ${d}`);
        result.details[field.key] = new Date(Date.UTC(d.y, d.m - 1, d.d));
      } else if (field.key === 'registrationFee') {
        const dollars = typeof raw === 'number' ? raw : Number(text.replace(/[$\s,]/g, '').replace(',', '.'));
        if (!Number.isFinite(dollars) || dollars < 0) return error(SHEET.details, row, `${field.label}: use a number like 450 or 450.50.`);
        result.details.registrationFeeCents = Math.round(dollars * 100);
      } else {
        if (tooLong(SHEET.details, row, field.label, text, limits[field.key])) return;
        result.details[field.key] = text;
      }
    });

    const { startDate, endDate } = result.details;
    if (startDate && endDate && endDate < startDate) error(SHEET.details, null, 'End date is before the start date.');
  }

  // --- Venues ---
  const venues = open(SHEET.venues, COLUMNS.venues);
  for (const { row, cells } of venues?.rows ?? []) {
    const v = venues!;
    const name = v.get(cells, 'name');
    if (!name) { error(SHEET.venues, row, 'Venue name is empty.'); continue; }
    const parsed = {
      row,
      name,
      address: v.get(cells, 'address') || null,
      parkingInfo: v.get(cells, 'parking') || null,
      dressingRoomInfo: v.get(cells, 'dressingRoom') || null,
      concessionsInfo: v.get(cells, 'concessions') || null,
    };
    const bad =
      tooLong(SHEET.venues, row, 'Venue name', name, 160) ||
      tooLong(SHEET.venues, row, 'Address', parsed.address ?? '', 300) ||
      tooLong(SHEET.venues, row, 'Parking info', parsed.parkingInfo ?? '', 1000) ||
      tooLong(SHEET.venues, row, 'Dressing room info', parsed.dressingRoomInfo ?? '', 1000) ||
      tooLong(SHEET.venues, row, 'Concessions info', parsed.concessionsInfo ?? '', 1000);
    if (!bad) result.venues.push(parsed);
  }

  // --- Teams ---
  const teams = open(SHEET.teams, COLUMNS.teams);
  const seenTeams = new Set<string>();
  for (const { row, cells } of teams?.rows ?? []) {
    const t = teams!;
    const name = t.get(cells, 'name');
    if (!name) { error(SHEET.teams, row, 'Team name is empty.'); continue; }
    const division = t.get(cells, 'division') || null;
    const coachName = t.get(cells, 'coach') || null;
    if (tooLong(SHEET.teams, row, 'Team name', name, 120) || tooLong(SHEET.teams, row, 'Division', division ?? '', 80) || tooLong(SHEET.teams, row, 'Coach', coachName ?? '', 120)) continue;
    if (seenTeams.has(normalize(name))) { error(SHEET.teams, row, `"${name}" is listed twice. Each team must be unique.`); continue; }
    seenTeams.add(normalize(name));
    result.teams.push({ row, name, division, coachName });
  }

  // --- Players ---
  const players = open(SHEET.players, COLUMNS.players);
  for (const { row, cells } of players?.rows ?? []) {
    const p = players!;
    const team = p.get(cells, 'team');
    const displayName = p.get(cells, 'name');
    if (!team) { error(SHEET.players, row, 'Team name is empty.'); continue; }
    if (!displayName) { error(SHEET.players, row, 'Player name is empty.'); continue; }
    if (tooLong(SHEET.players, row, 'Player name', displayName, 120)) continue;

    let position: PlayerPosition | null = null;
    const positionText = p.get(cells, 'position');
    if (positionText) {
      position = POSITIONS[normalize(positionText)] ?? null;
      if (!position) { error(SHEET.players, row, `Position "${positionText}" is not recognised. Use Goalie, Defense or Forward.`); continue; }
    }

    let jerseyNumber: number | null = null;
    const jerseyRaw = p.raw(cells, 'jersey');
    if (cellText(jerseyRaw) !== '') {
      const n = typeof jerseyRaw === 'number' ? jerseyRaw : Number(cellText(jerseyRaw).replace(/^#/, ''));
      if (!Number.isInteger(n) || n < 0 || n > 999) { error(SHEET.players, row, `Jersey number "${cellText(jerseyRaw)}" must be a whole number from 0 to 999.`); continue; }
      jerseyNumber = n;
    }

    result.players.push({ row, team, displayName, position, jerseyNumber });
  }

  // --- Games ---
  const games = open(SHEET.games, COLUMNS.games);
  for (const { row, cells } of games?.rows ?? []) {
    const g = games!;
    const home = g.get(cells, 'home');
    const away = g.get(cells, 'away');

    const stageText = g.get(cells, 'stage');
    let stage: GameStage = 'ROUND_ROBIN';
    if (stageText) {
      const found = STAGES[normalize(stageText)];
      if (!found) { error(SHEET.games, row, `Stage "${stageText}" is not recognised. Use Round robin, Playoff, Exhibition or Event.`); continue; }
      stage = found;
    }

    if (!home) { error(SHEET.games, row, stage === 'EVENT' ? 'Home team (the event title) is empty.' : 'Home team is empty.'); continue; }
    if (stage !== 'EVENT') {
      if (!away) { error(SHEET.games, row, 'Away team is empty. (Only an Event stage can have just one name.)'); continue; }
      if (normalize(home) === normalize(away)) { error(SHEET.games, row, 'Home and away team are the same.'); continue; }
    }

    const date = parseDate(g.raw(cells, 'date'));
    if (typeof date === 'string') { error(SHEET.games, row, `Date: ${date}`); continue; }
    const time = parseTime(g.raw(cells, 'time'));
    if (typeof time === 'string') { error(SHEET.games, row, `Start time: ${time}`); continue; }

    const livestreamUrl = g.get(cells, 'livestream') || null;
    if (livestreamUrl && !/^https?:\/\//i.test(livestreamUrl)) { error(SHEET.games, row, 'Livestream link must start with http:// or https://'); continue; }

    const parsed = {
      row,
      gameNumber: g.get(cells, 'number') || null,
      stage,
      division: g.get(cells, 'division') || null,
      home,
      away,
      startsAt: zonedTimeToUtc(date.y, date.m, date.d, time.h, time.mi, timeZone),
      arenaName: g.get(cells, 'arena') || null,
      notes: g.get(cells, 'notes') || null,
      livestreamUrl,
    };

    const bad =
      tooLong(SHEET.games, row, 'Game number', parsed.gameNumber ?? '', 20) ||
      tooLong(SHEET.games, row, 'Division', parsed.division ?? '', 60) ||
      tooLong(SHEET.games, row, 'Home team', home, 120) ||
      tooLong(SHEET.games, row, 'Away team', away, 120) ||
      tooLong(SHEET.games, row, 'Arena', parsed.arenaName ?? '', 160) ||
      tooLong(SHEET.games, row, 'Notes', parsed.notes ?? '', 500) ||
      tooLong(SHEET.games, row, 'Livestream link', livestreamUrl ?? '', 500);
    if (!bad) result.games.push(parsed);
  }

  if (!result.errors.length && !result.venues.length && !result.teams.length && !result.players.length && !result.games.length && !Object.keys(result.details).length) {
    warn(null, null, 'The file has no data rows to import.');
  }

  return result;
}
