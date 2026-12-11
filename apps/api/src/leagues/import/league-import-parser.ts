import { POSITIONS, cellText, normalize, openSheet, parseDate, parseTime, sheetsByName } from '../../common/spreadsheet-import/cells';
import { zonedTimeToUtc } from '../../common/spreadsheet-import/local-time';
import { ImportIssue, PlayerPosition, RawSheet } from '../../common/spreadsheet-import/types';
import { COLUMNS, SHEET } from './league-import-spec';
import { ImportLang, ImportMessageKey, importMessage } from './league-import-messages';

export type { ImportIssue, RawSheet };
export { normalize };

export type MemberType = 'REGULAR' | 'SPARE';
export type TeamRole = 'PLAYER' | 'CAPTAIN' | 'GENERAL_MANAGER';

/** The game a Games, Results or Player stats row points at. */
export interface GameRef {
  home: string;
  away: string;
  startsAt: Date;
}

export interface ParsedLeagueImport {
  arenas: { row: number; name: string; address: string | null }[];
  teams: { row: number; name: string }[];
  players: { row: number; team: string; displayName: string; email: string; phone: string | null; position: PlayerPosition | null; memberType: MemberType; role: TeamRole }[];
  games: ({ row: number; arenaName: string | null; title: string | null; notes: string | null } & GameRef)[];
  results: ({ row: number; homeScore: number; awayScore: number; periods: ScorePeriods | null } & GameRef)[];
  stats: ({ row: number; team: string; player: string; goals: number; assists: number; penaltyMins: number; plusMinus: number } & GameRef)[];
  errors: ImportIssue[];
  warnings: ImportIssue[];
}

export interface ScorePeriods {
  home: [number, number, number, number];
  away: [number, number, number, number];
}

const MEMBER_TYPES: Record<string, MemberType> = {
  regular: 'REGULAR',
  reg: 'REGULAR',
  regulier: 'REGULAR',
  spare: 'SPARE',
  sub: 'SPARE',
  substitut: 'SPARE',
  remplacant: 'SPARE',
};

const ROLES: Record<string, TeamRole> = {
  player: 'PLAYER',
  joueur: 'PLAYER',
  captain: 'CAPTAIN',
  capitaine: 'CAPTAIN',
  c: 'CAPTAIN',
  generalmanager: 'GENERAL_MANAGER',
  gm: 'GENERAL_MANAGER',
  directeurgeneral: 'GENERAL_MANAGER',
  dg: 'GENERAL_MANAGER',
};

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** The key two rows share when they are about the same game. */
export function gameKey(g: GameRef): string {
  return `${normalize(g.home)}|${normalize(g.away)}|${g.startsAt.getTime()}`;
}

type Msg = (key: ImportMessageKey, params?: Record<string, string | number>) => string;

export function parseLeagueWorkbook(sheets: RawSheet[], timeZone: string, lang: ImportLang = 'en'): ParsedLeagueImport {
  const msg: Msg = (key, params) => importMessage(lang, key, params);
  const result: ParsedLeagueImport = { arenas: [], teams: [], players: [], games: [], results: [], stats: [], errors: [], warnings: [] };
  const byName = sheetsByName(sheets);

  const error = (sheet: string, row: number | null, message: string) => result.errors.push({ sheet, row, message });
  const fail = (sheet: string, row: number, message: string): null => {
    error(sheet, row, message);
    return null;
  };

  const known = [SHEET.arenas, SHEET.teams, SHEET.players, SHEET.games, SHEET.results, SHEET.stats];
  if (!known.some((name) => byName.has(normalize(name)))) {
    result.errors.push({ sheet: null, row: null, message: msg('notTemplate') });
    return result;
  }

  /** A whole number cell inside a range; blank gives `blank` (or an error when there is none). */
  const whole = (sheet: string, row: number, label: string, text: string, min: number, max: number, blank?: number): number | null => {
    if (text === '' && blank !== undefined) return blank;
    const n = Number(text);
    if (text === '' || !Number.isInteger(n) || n < min || n > max) {
      error(sheet, row, msg('numberRange', { label, value: text, min, max }));
      return null;
    }
    return n;
  };

  /** The game a row points at: date, start time and both teams. Reports its own problems. */
  const gameRef = (sheet: string, reader: NonNullable<ReturnType<typeof openSheet>>, row: number, cells: unknown[]): GameRef | null => {
    const home = reader.get(cells, 'home');
    const away = reader.get(cells, 'away');
    if (!home) return fail(sheet, row, msg('homeEmpty'));
    if (!away) return fail(sheet, row, msg('awayEmpty'));
    if (normalize(home) === normalize(away)) return fail(sheet, row, msg('sameTeams'));

    const date = parseDate(reader.raw(cells, 'date'), msg);
    if (typeof date === 'string') return fail(sheet, row, msg('labelled', { label: 'Date', text: date }));
    const time = parseTime(reader.raw(cells, 'time'), msg);
    if (typeof time === 'string') return fail(sheet, row, msg('labelled', { label: 'Start time', text: time }));

    return { home, away, startsAt: zonedTimeToUtc(date.y, date.m, date.d, time.h, time.mi, timeZone) };
  };

  const tooLong = (sheet: string, row: number, label: string, value: string, max: number): boolean => {
    if (value.length > max) {
      error(sheet, row, msg('tooLong', { label, length: value.length, max }));
      return true;
    }
    return false;
  };

  // --- Arenas ---
  const arenas = openSheet(byName, SHEET.arenas, COLUMNS.arenas, result.errors, msg);
  for (const { row, cells } of arenas?.rows ?? []) {
    const name = arenas!.get(cells, 'name');
    const address = arenas!.get(cells, 'address') || null;
    if (!name) { error(SHEET.arenas, row, msg('arenaEmpty')); continue; }
    if (tooLong(SHEET.arenas, row, 'Arena name', name, 160) || tooLong(SHEET.arenas, row, 'Address', address ?? '', 300)) continue;
    result.arenas.push({ row, name, address });
  }

  // --- Teams ---
  const teams = openSheet(byName, SHEET.teams, COLUMNS.teams, result.errors, msg);
  const seenTeams = new Set<string>();
  for (const { row, cells } of teams?.rows ?? []) {
    const name = teams!.get(cells, 'name');
    if (!name) { error(SHEET.teams, row, msg('teamEmpty')); continue; }
    if (tooLong(SHEET.teams, row, 'Team name', name, 120)) continue;
    if (seenTeams.has(normalize(name))) { error(SHEET.teams, row, msg('teamDuplicate', { name })); continue; }
    seenTeams.add(normalize(name));
    result.teams.push({ row, name });
  }

  // --- Players ---
  const players = openSheet(byName, SHEET.players, COLUMNS.players, result.errors, msg);
  for (const { row, cells } of players?.rows ?? []) {
    const team = players!.get(cells, 'team');
    const displayName = players!.get(cells, 'name');
    const email = players!.get(cells, 'email').toLowerCase();
    const phone = players!.get(cells, 'phone') || null;
    if (!team) { error(SHEET.players, row, msg('teamEmpty')); continue; }
    if (!displayName) { error(SHEET.players, row, msg('playerNameEmpty')); continue; }
    if (!email) { error(SHEET.players, row, msg('emailEmpty')); continue; }
    if (!EMAIL.test(email)) { error(SHEET.players, row, msg('emailInvalid', { value: email })); continue; }
    if (tooLong(SHEET.players, row, 'Player name', displayName, 120) || tooLong(SHEET.players, row, 'Email', email, 200) || tooLong(SHEET.players, row, 'Phone', phone ?? '', 40)) continue;

    let position: PlayerPosition | null = null;
    const positionText = players!.get(cells, 'position');
    if (positionText) {
      position = POSITIONS[normalize(positionText)] ?? null;
      if (!position) { error(SHEET.players, row, msg('positionUnknown', { value: positionText })); continue; }
    }

    let memberType: MemberType = 'REGULAR';
    const typeText = players!.get(cells, 'type');
    if (typeText) {
      const found = MEMBER_TYPES[normalize(typeText)];
      if (!found) { error(SHEET.players, row, msg('memberTypeUnknown', { value: typeText })); continue; }
      memberType = found;
    }

    let role: TeamRole = 'PLAYER';
    const roleText = players!.get(cells, 'role');
    if (roleText) {
      const found = ROLES[normalize(roleText)];
      if (!found) { error(SHEET.players, row, msg('roleUnknown', { value: roleText })); continue; }
      role = found;
    }

    result.players.push({ row, team, displayName, email, phone, position, memberType, role });
  }

  // --- Games ---
  const games = openSheet(byName, SHEET.games, COLUMNS.games, result.errors, msg);
  for (const { row, cells } of games?.rows ?? []) {
    const ref = gameRef(SHEET.games, games!, row, cells);
    if (!ref) continue;
    const arenaName = games!.get(cells, 'arena') || null;
    const title = games!.get(cells, 'title') || null;
    const notes = games!.get(cells, 'notes') || null;
    if (tooLong(SHEET.games, row, 'Arena', arenaName ?? '', 160) || tooLong(SHEET.games, row, 'Title', title ?? '', 200) || tooLong(SHEET.games, row, 'Notes', notes ?? '', 500)) continue;
    result.games.push({ row, ...ref, arenaName, title, notes });
  }

  // --- Results ---
  const results = openSheet(byName, SHEET.results, COLUMNS.results, result.errors, msg);
  const seenResults = new Set<string>();
  for (const { row, cells } of results?.rows ?? []) {
    const ref = gameRef(SHEET.results, results!, row, cells);
    if (!ref) continue;

    const homeScore = whole(SHEET.results, row, 'Home score', results!.get(cells, 'homeScore'), 0, 99);
    const awayScore = whole(SHEET.results, row, 'Away score', results!.get(cells, 'awayScore'), 0, 99);
    if (homeScore === null || awayScore === null) continue;

    const key = gameKey(ref);
    if (seenResults.has(key)) { error(SHEET.results, row, msg('resultDuplicate')); continue; }
    seenResults.add(key);

    // Period scores are optional, but when any is given they must add up.
    let periods: ScorePeriods | null = null;
    const periodKeys = (side: 'home' | 'away') => ['P1', 'P2', 'P3', 'OT'].map((p) => `${side}${p}`);
    const given = [...periodKeys('home'), ...periodKeys('away')].some((k) => results!.get(cells, k) !== '');

    if (given) {
      const read = (side: 'home' | 'away') =>
        periodKeys(side).map((k, i) => whole(SHEET.results, row, `${side === 'home' ? 'Home' : 'Away'} ${['P1', 'P2', 'P3', 'OT'][i]}`, results!.get(cells, k), 0, 99, 0));
      const home = read('home');
      const away = read('away');
      if (home.includes(null) || away.includes(null)) continue;

      const sums = { home: (home as number[]).reduce((a, b) => a + b, 0), away: (away as number[]).reduce((a, b) => a + b, 0) };
      const side = lang === 'fr' ? { home: 'locale', away: 'visiteuse' } : { home: 'home', away: 'away' };
      if (sums.home !== homeScore) { error(SHEET.results, row, msg('periodsMismatch', { side: side.home, sum: sums.home, final: homeScore })); continue; }
      if (sums.away !== awayScore) { error(SHEET.results, row, msg('periodsMismatch', { side: side.away, sum: sums.away, final: awayScore })); continue; }
      periods = { home: home as ScorePeriods['home'], away: away as ScorePeriods['away'] };
    }

    result.results.push({ row, ...ref, homeScore, awayScore, periods });
  }

  // --- Player stats ---
  const stats = openSheet(byName, SHEET.stats, COLUMNS.stats, result.errors, msg);
  const seenStats = new Set<string>();
  for (const { row, cells } of stats?.rows ?? []) {
    const ref = gameRef(SHEET.stats, stats!, row, cells);
    if (!ref) continue;

    const team = stats!.get(cells, 'team');
    const player = stats!.get(cells, 'player');
    if (!team) { error(SHEET.stats, row, msg('teamEmpty')); continue; }
    if (!player) { error(SHEET.stats, row, msg('playerNameEmpty')); continue; }

    const goals = whole(SHEET.stats, row, 'Goals', stats!.get(cells, 'goals'), 0, 99, 0);
    const assists = whole(SHEET.stats, row, 'Assists', stats!.get(cells, 'assists'), 0, 99, 0);
    const penaltyMins = whole(SHEET.stats, row, 'Penalty minutes', stats!.get(cells, 'pim'), 0, 999, 0);
    const plusMinus = whole(SHEET.stats, row, 'Plus/minus', stats!.get(cells, 'plusMinus'), -99, 99, 0);
    if (goals === null || assists === null || penaltyMins === null || plusMinus === null) continue;

    const key = `${gameKey(ref)}|${normalize(team)}|${normalize(player)}`;
    if (seenStats.has(key)) { error(SHEET.stats, row, msg('statDuplicate', { name: player })); continue; }
    seenStats.add(key);

    result.stats.push({ row, ...ref, team, player, goals, assists, penaltyMins, plusMinus });
  }

  if (!result.errors.length && ![result.arenas, result.teams, result.players, result.games, result.results, result.stats].some((list) => list.length)) {
    result.warnings.push({ sheet: null, row: null, message: msg('noRows') });
  }

  return result;
}
