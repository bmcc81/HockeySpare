/** League sign-up settings, discount codes and the league's own Stripe account. Money is in cents (CAD). */

export interface LeagueRegistrationSettingsDto {
  isOpen: boolean;
  seasonFeeCents: number;
  depositCents: number;
  /** First instalment amount; null means the balance is split in two equal halves. */
  instalment1Cents: number | null;
  instalment1DueAt: string | null;
  instalment2DueAt: string | null;
  waiverText: string | null;
  /** Most teams the league takes; null means no limit. */
  teamLimit: number | null;
}

export interface LeaguePaymentPlanDto {
  depositCents: number;
  instalment1Cents: number;
  instalment2Cents: number;
}

export type LeagueDiscountCodeState = 'OK' | 'INACTIVE' | 'EXPIRED' | 'USED_UP';

export interface LeagueDiscountCodeDto {
  id: string;
  code: string;
  percentOff: number | null;
  amountOffCents: number | null;
  expiresAt: string | null;
  maxUses: number | null;
  usedCount: number;
  active: boolean;
  state: LeagueDiscountCodeState;
}

export interface LeagueRegistrationDto {
  leagueId: string;
  settings: LeagueRegistrationSettingsDto;
  plan: LeaguePaymentPlanDto;
  stripe: { connected: boolean; payoutsEnabled: boolean; stripeConfigured: boolean };
  /** What still stops the league from opening sign-up. */
  openingProblems: string[];
  codes: LeagueDiscountCodeDto[];
}

export type SaveLeagueRegistrationInput = LeagueRegistrationSettingsDto;

export interface CreateLeagueDiscountCodeInput {
  code: string;
  percentOff?: number | null;
  amountOffCents?: number | null;
  expiresAt?: string | null;
  maxUses?: number | null;
}
