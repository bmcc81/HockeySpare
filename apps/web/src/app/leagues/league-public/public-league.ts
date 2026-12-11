/** What `GET /api/public/leagues/:id` returns. */
export interface PublicLeagueStanding {
  teamId: string;
  teamName: string;
  gamesPlayed: number;
  wins: number;
  losses: number;
  ties: number;
  goalsFor: number;
  goalsAgainst: number;
  goalDifferential: number;
  points: number;
}

export interface PublicLeagueGame {
  id: string;
  startsAt: string;
  title: string;
  home: string;
  away: string;
  arena: string | null;
}

export interface PublicLeagueResult extends PublicLeagueGame {
  homeScore: number;
  awayScore: number;
}

export interface PublicLeagueLeader {
  playerName: string;
  teamName: string;
  gamesPlayed: number;
  goals: number;
  assists: number;
  points: number;
  penaltyMins: number;
}

export interface PublicLeagueAnnouncement {
  id: string;
  title: string;
  body: string;
  pinned: boolean;
  createdAt: string;
}

export interface PublicLeague {
  id: string;
  name: string;
  season: string | null;
  standings: PublicLeagueStanding[];
  upcoming: PublicLeagueGame[];
  results: PublicLeagueResult[];
  leaders: PublicLeagueLeader[];
  announcements: PublicLeagueAnnouncement[];
}

/** The address anyone can use to open a league's public page. */
export function publicLeagueUrl(origin: string, leagueId: string): string {
  return `${origin.replace(/\/$/, '')}/league/${encodeURIComponent(leagueId)}`;
}
