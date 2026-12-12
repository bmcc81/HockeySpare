/** Phase 5c: a player's own waiver and emergency contact for a league, and the manager's view of who is missing. */

export type LeagueWaiverStatus = 'CONFIRMED' | 'MISSING' | 'NO_ACCOUNT';

export interface LeaguePlayerWaiverOfferDto {
  leagueId: string;
  leagueName: string;
  waiverText: string;
  /** False when the signed-in user is not on any team in this league. */
  onRoster: boolean;
  teams: string[];
  accepted: {
    acceptedAt: string;
    emergencyName: string;
    emergencyPhone: string;
    /** The league changed its waiver after the player accepted. */
    waiverChanged: boolean;
  } | null;
}

export interface AcceptLeaguePlayerWaiverInput {
  waiverAccepted: boolean;
  emergencyName: string;
  emergencyPhone: string;
}

export interface LeagueWaiverPlayerDto {
  memberId: string;
  name: string;
  position: string | null;
  status: LeagueWaiverStatus;
  acceptedAt: string | null;
  waiverChanged: boolean;
  emergencyName: string | null;
  emergencyPhone: string | null;
}

export interface LeagueWaiverOverviewDto {
  leagueId: string;
  hasWaiver: boolean;
  confirmed: number;
  missing: number;
  noAccount: number;
  teams: { teamId: string; teamName: string; players: LeagueWaiverPlayerDto[] }[];
}

export interface LeagueWaiverRemindResultDto {
  notified: number;
  emailed: number;
  noAccount: number;
}
