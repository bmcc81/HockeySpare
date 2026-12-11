/**
 * The layout of the league import workbook, in one place. The template
 * builder (scripts/build-league-import-template.ts) writes it and the parser
 * reads it, and a test checks that the committed .xlsx still matches.
 */
import type { ColumnSpec } from '../../common/spreadsheet-import/types';

export const SHEET = {
  instructions: 'Instructions',
  arenas: 'Arenas',
  teams: 'Teams',
  players: 'Players',
  games: 'Games',
  results: 'Results',
  stats: 'Player stats',
} as const;

export const POSITION_OPTIONS = ['Goalie', 'Defense', 'Forward'];
export const MEMBER_TYPE_OPTIONS = ['Regular', 'Spare'];
export const ROLE_OPTIONS = ['Player', 'Captain', 'General manager'];

const GAME_KEY: ColumnSpec[] = [
  { key: 'date', header: 'Date', required: true, width: 14, help: 'The game date, such as 2026-12-20.' },
  { key: 'time', header: 'Start time', required: true, width: 12, help: 'A time, such as 19:30 or 7:30 PM. Local time at the arena.' },
  { key: 'home', header: 'Home team', required: true, width: 26, help: 'The exact team name from the Teams sheet.' },
  { key: 'away', header: 'Away team', required: true, width: 26, help: 'The exact team name from the Teams sheet.' },
];

const periods = (side: 'Home' | 'Away', key: 'home' | 'away'): ColumnSpec[] =>
  ['P1', 'P2', 'P3', 'OT'].map((p) => ({
    key: `${key}${p}`,
    header: `${side} ${p}`,
    width: 9,
    help: 'Optional. Goals in this period. If you fill in any period, fill in all of them: they must add up to the final score.',
  }));

export const COLUMNS: Record<'arenas' | 'teams' | 'players' | 'games' | 'results' | 'stats', ColumnSpec[]> = {
  arenas: [
    { key: 'name', header: 'Arena name', required: true, width: 28, help: 'Arena or rink name.' },
    { key: 'address', header: 'Address', width: 36, help: 'Street address.' },
  ],
  teams: [{ key: 'name', header: 'Team name', required: true, width: 30, help: 'Must be unique in the league.' }],
  players: [
    { key: 'team', header: 'Team name', required: true, width: 28, help: 'Must match a name on the Teams sheet (or a team already in the league).' },
    { key: 'name', header: 'Player name', required: true, width: 28, help: 'First and last name.' },
    { key: 'email', header: 'Email', required: true, width: 32, help: 'Links the player to their HockeySpare account and is used for game notices.' },
    { key: 'phone', header: 'Phone', width: 18, help: 'Optional.' },
    { key: 'position', header: 'Position', width: 14, help: 'Goalie, Defense or Forward. Leave blank if unknown.', options: POSITION_OPTIONS },
    { key: 'type', header: 'Type', width: 12, help: 'Regular or Spare. Blank means Regular.', options: MEMBER_TYPE_OPTIONS },
    { key: 'role', header: 'Role', width: 18, help: 'Player, Captain or General manager. Blank means Player.', options: ROLE_OPTIONS },
  ],
  games: [
    ...GAME_KEY,
    { key: 'arena', header: 'Arena', width: 24, help: 'Rink name. A new name is added to the league arenas.' },
    { key: 'title', header: 'Title', width: 30, help: 'Optional. Blank means "Home team vs Away team".' },
    { key: 'notes', header: 'Notes', width: 30, help: 'Optional.' },
  ],
  results: [
    ...GAME_KEY,
    { key: 'homeScore', header: 'Home score', required: true, width: 12, help: 'Final score of the home team (0 to 99).' },
    { key: 'awayScore', header: 'Away score', required: true, width: 12, help: 'Final score of the away team (0 to 99).' },
    ...periods('Home', 'home'),
    ...periods('Away', 'away'),
  ],
  stats: [
    ...GAME_KEY,
    { key: 'team', header: 'Team name', required: true, width: 26, help: 'The player\'s team: the home or the away team of this game.' },
    { key: 'player', header: 'Player name', required: true, width: 26, help: 'Must be on that team (in the Players sheet or already in the league).' },
    { key: 'goals', header: 'Goals', width: 9, help: 'Blank means 0.' },
    { key: 'assists', header: 'Assists', width: 9, help: 'Blank means 0.' },
    { key: 'pim', header: 'Penalty minutes', width: 12, help: 'Blank means 0.' },
    { key: 'plusMinus', header: 'Plus/minus', width: 11, help: 'Blank means 0. Can be negative.' },
  ],
};
