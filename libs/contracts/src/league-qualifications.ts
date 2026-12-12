/** Phase 6: qualifications (certifications) for players and officials, tracked per league. */

export type QualificationAppliesTo = 'PLAYER' | 'OFFICIAL';
export type QualificationState = 'VALID' | 'EXPIRING' | 'EXPIRED' | 'MISSING';

export interface LeagueQualificationDto {
  id: string;
  name: string;
  appliesTo: QualificationAppliesTo;
  /** A player without a valid one gets a warning in the lineup picker. */
  required: boolean;
}

export interface CreateLeagueQualificationInput {
  name: string;
  appliesTo: QualificationAppliesTo;
  required?: boolean;
}

/** One person's standing on one qualification. */
export interface QualificationCellDto {
  qualificationId: string;
  state: QualificationState;
  recordId: string | null;
  /** YYYY-MM-DD, or null. */
  grantedOn: string | null;
  expiresOn: string | null;
  note: string | null;
}

export interface QualificationPersonDto {
  /** A team member id (player) or an official id. */
  id: string;
  name: string;
  /** Position for a player, kind (such as Referee) for an official. */
  detail: string | null;
  /** One cell for each qualification that applies to this kind of person. */
  cells: QualificationCellDto[];
}

export interface LeagueQualificationsOverviewDto {
  leagueId: string;
  qualifications: LeagueQualificationDto[];
  teams: { teamId: string; teamName: string; players: QualificationPersonDto[] }[];
  officials: QualificationPersonDto[];
  /** Counted over every person and qualification that applies. */
  counts: { expiring: number; expired: number; missingRequired: number };
}

/** Set (or change) one person's record. Give memberId for a player or officialId for an official. */
export interface SetQualificationRecordInput {
  memberId?: string;
  officialId?: string;
  grantedOn?: string | null;
  expiresOn?: string | null;
  note?: string | null;
}

export interface CreateLeagueOfficialInput {
  name: string;
  email?: string | null;
  kind?: string | null;
}

export interface LeagueOfficialDto {
  id: string;
  name: string;
  email: string | null;
  kind: string | null;
}

/** A player's own view. */
export interface MyQualificationsDto {
  leagueId: string;
  leagueName: string;
  onRoster: boolean;
  items: {
    qualificationId: string;
    name: string;
    required: boolean;
    state: QualificationState;
    grantedOn: string | null;
    expiresOn: string | null;
    note: string | null;
  }[];
}
