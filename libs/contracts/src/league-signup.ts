/** Team sign-up for a league: what a captain sees, what they send, and each registration with its payments. Money is cents (CAD). */

import type { LeaguePaymentPlanDto } from './league-registration';

export type LeagueRegistrationStatus = 'PENDING' | 'ACTIVE' | 'CANCELED';
export type LeagueRegistrationPaymentKind = 'DEPOSIT' | 'INSTALMENT_1' | 'INSTALMENT_2';
export type LeagueRegistrationPaymentStatus = 'DUE' | 'PAID' | 'REFUNDED' | 'CANCELED';

export interface LeagueRegistrationPaymentDto {
  id: string;
  kind: LeagueRegistrationPaymentKind;
  amountCents: number;
  dueAt: string | null;
  status: LeagueRegistrationPaymentStatus;
  paidAt: string | null;
  paidMethod: string | null;
}

export interface LeagueTeamRegistrationDto {
  id: string;
  leagueId: string;
  teamId: string | null;
  teamName: string;
  status: LeagueRegistrationStatus;
  contactName: string;
  contactEmail: string;
  contactPhone: string;
  contactPosition: string | null;
  emergencyName: string;
  emergencyPhone: string;
  waiverAcceptedAt: string;
  discountCode: string | null;
  seasonFeeCents: number;
  discountCents: number;
  totalCents: number;
  paidCents: number;
  canceledAt: string | null;
  createdAt: string;
  payments: LeagueRegistrationPaymentDto[];
}

export interface LeagueSignupOfferDto {
  leagueId: string;
  leagueName: string;
  open: boolean;
  full: boolean;
  /** Spots left, or null when the league has no team limit. */
  spotsLeft: number | null;
  seasonFeeCents: number;
  plan: LeaguePaymentPlanDto;
  instalment1DueAt: string | null;
  instalment2DueAt: string | null;
  waiverText: string;
  /** Teams the signed-in user can register (they captain or manage them, and they are in no league). */
  teams: { id: string; name: string }[];
  registrations: LeagueTeamRegistrationDto[];
}

export interface LeagueSignupQuoteDto {
  seasonFeeCents: number;
  discountCents: number;
  totalCents: number;
  plan: LeaguePaymentPlanDto;
  code: string | null;
}

export interface CreateLeagueSignupInput {
  teamId: string;
  contactName: string;
  contactEmail: string;
  contactPhone: string;
  contactPosition?: string;
  emergencyName: string;
  emergencyPhone: string;
  waiverAccepted: boolean;
  code?: string;
}

export interface LeagueSignupVerifyDto {
  status: LeagueRegistrationPaymentStatus;
  registration: LeagueTeamRegistrationDto;
}
