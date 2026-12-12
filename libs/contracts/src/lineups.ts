export type LineupAvailability = 'AVAILABLE' | 'UNAVAILABLE' | 'NEED_SPARE';

export interface LineupPlayerDto {
  id: string;
  displayName: string;
  position: string | null;
  memberType: 'REGULAR' | 'SPARE';
}

/** One person a captain can pick, with how they replied about the game. */
export interface LineupCandidateDto {
  memberId: string;
  displayName: string;
  position: string | null;
  memberType: 'REGULAR' | 'SPARE';
  availability: LineupAvailability | null;
  note: string | null;
  /** Suspended players cannot be picked. */
  suspended: boolean;
  /** Names of required qualifications this player does not hold a valid copy of (a warning, not a block). */
  missingQualifications: string[];
  selected: boolean;
}

export interface GameLineupDto {
  gameId: string;
  teamId: string;
  /** Captains, general managers and league managers can change the lineup. */
  canManage: boolean;
  /** The game is finalized, so the lineup is closed. */
  locked: boolean;
  confirmed: boolean;
  confirmedAt: string | null;
  /** Players see this once confirmed; managers also see the draft. */
  players: LineupPlayerDto[];
  /** Only for managers. */
  candidates: LineupCandidateDto[];
}
