/**
 * The layout of the tournament import workbook, in one place. The template
 * builder (scripts/build-import-template.ts) writes it and the parser reads
 * it, and a test checks that the committed .xlsx still matches.
 */
export const SHEET = {
  instructions: 'Instructions',
  details: 'Tournament',
  venues: 'Venues',
  teams: 'Teams',
  players: 'Players',
  games: 'Games',
} as const;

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

export const STAGE_OPTIONS = ['Round robin', 'Playoff', 'Exhibition', 'Event'];
export const POSITION_OPTIONS = ['Goalie', 'Defense', 'Forward'];

export const COLUMNS: Record<'venues' | 'teams' | 'players' | 'games', ColumnSpec[]> = {
  venues: [
    { key: 'name', header: 'Venue name', required: true, width: 28, help: 'Arena or rink name. Max 160 characters.' },
    { key: 'address', header: 'Address', width: 36, help: 'Street address. Max 300 characters.' },
    { key: 'parking', header: 'Parking info', width: 32, help: 'Max 1000 characters.' },
    { key: 'dressingRoom', header: 'Dressing room info', width: 32, help: 'Max 1000 characters.' },
    { key: 'concessions', header: 'Concessions info', width: 32, help: 'Max 1000 characters.' },
  ],
  teams: [
    { key: 'name', header: 'Team name', required: true, width: 30, help: 'Must be unique in the tournament. Max 120 characters.' },
    { key: 'division', header: 'Division', width: 16, help: 'For example U13 or A. Max 80 characters.' },
    { key: 'coach', header: 'Coach', width: 26, help: 'Max 120 characters.' },
  ],
  players: [
    { key: 'team', header: 'Team name', required: true, width: 30, help: 'Must match a name on the Teams sheet (or a team already in the tournament).' },
    { key: 'name', header: 'Player name', required: true, width: 28, help: 'Max 120 characters.' },
    { key: 'position', header: 'Position', width: 14, help: 'Goalie, Defense or Forward. Leave blank if unknown.', options: POSITION_OPTIONS },
    { key: 'jersey', header: 'Jersey number', width: 14, help: 'A whole number from 0 to 999.' },
  ],
  games: [
    { key: 'number', header: 'Game number', width: 13, help: 'Optional label such as 12 or A3. Max 20 characters.' },
    { key: 'stage', header: 'Stage', width: 14, help: 'Round robin, Playoff, Exhibition or Event. Blank means Round robin.', options: STAGE_OPTIONS },
    { key: 'division', header: 'Division', width: 14, help: 'Max 60 characters.' },
    { key: 'home', header: 'Home team', required: true, width: 28, help: 'Use the exact team name from the Teams sheet. For an Event (such as a ceremony), put its title here.' },
    { key: 'away', header: 'Away team', width: 28, help: 'Required unless the stage is Event.' },
    { key: 'date', header: 'Date', required: true, width: 14, help: 'A date, such as 2026-12-20.' },
    { key: 'time', header: 'Start time', required: true, width: 12, help: 'A time, such as 14:30 or 2:30 PM. Local time at the arena.' },
    { key: 'arena', header: 'Arena', width: 24, help: 'Rink name. Max 160 characters.' },
    { key: 'notes', header: 'Notes', width: 30, help: 'Max 500 characters.' },
    { key: 'livestream', header: 'Livestream link', width: 30, help: 'Full web address starting with https://' },
  ],
};

/** The Tournament sheet is a list of fields, not a table. */
export const DETAIL_FIELDS = [
  { key: 'description', label: 'Description', help: 'Shown on the public page. Max 2000 characters.' },
  { key: 'rules', label: 'Rules', help: 'Max 20000 characters.' },
  { key: 'startDate', label: 'Start date', help: 'A date, such as 2026-12-20.' },
  { key: 'endDate', label: 'End date', help: 'A date, such as 2026-12-22.' },
  { key: 'contactName', label: 'Contact name', help: 'Max 120 characters.' },
  { key: 'contactEmail', label: 'Contact email', help: 'Max 200 characters.' },
  { key: 'contactPhone', label: 'Contact phone', help: 'Max 40 characters.' },
  { key: 'registrationFee', label: 'Registration fee ($)', help: 'Per team, in dollars, such as 450 or 450.50.' },
] as const;
