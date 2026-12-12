/** Pure rules for league sign-up: money in cents (CAD), no database. */

export interface RegistrationSettingsInput {
  isOpen: boolean;
  seasonFeeCents: number;
  depositCents: number;
  instalment1Cents: number | null;
  instalment1DueAt: Date | null;
  instalment2DueAt: Date | null;
  waiverText: string | null;
  teamLimit: number | null;
}

export interface PaymentPlan {
  depositCents: number;
  instalment1Cents: number;
  instalment2Cents: number;
}

/** Deposit first, then the balance in two instalments (equal halves unless the first is set). */
export function paymentPlan(
  totalCents: number,
  depositCents: number,
  instalment1Cents: number | null,
): PaymentPlan {
  const deposit = Math.min(Math.max(depositCents, 0), Math.max(totalCents, 0));
  const balance = Math.max(totalCents, 0) - deposit;
  const first =
    instalment1Cents != null && instalment1Cents >= 0 && instalment1Cents <= balance
      ? instalment1Cents
      : Math.ceil(balance / 2);
  return { depositCents: deposit, instalment1Cents: first, instalment2Cents: balance - first };
}

export type StripeState = 'NONE' | 'PENDING' | 'READY';

/** NONE: no account yet. PENDING: account made but Stripe cannot pay out yet. READY: can take payments. */
export function stripeState(accountId: string | null | undefined, payoutsEnabled: boolean): StripeState {
  if (!accountId) return 'NONE';
  return payoutsEnabled ? 'READY' : 'PENDING';
}

/** What stops this league from opening sign-up. An empty list means it can open. */
export function openingProblems(s: RegistrationSettingsInput, stripe: StripeState): string[] {
  const problems: string[] = [];
  if (stripe === 'NONE') problems.push('Connect the league to Stripe first.');
  if (stripe === 'PENDING') problems.push('Finish connecting Stripe: it still needs a few details.');
  if (s.seasonFeeCents <= 0) problems.push('Set a season fee.');
  if (s.depositCents <= 0) problems.push('Set a deposit.');
  if (s.depositCents > s.seasonFeeCents) problems.push('The deposit cannot be more than the season fee.');
  if (!s.waiverText?.trim()) problems.push('Add the waiver text.');

  const plan = paymentPlan(s.seasonFeeCents, s.depositCents, s.instalment1Cents);
  const needsInstalments = plan.instalment1Cents + plan.instalment2Cents > 0;
  if (needsInstalments) {
    if (!s.instalment1DueAt || !s.instalment2DueAt) {
      problems.push('Set both instalment due dates.');
    } else if (s.instalment2DueAt.getTime() <= s.instalment1DueAt.getTime()) {
      problems.push('The second instalment must be due after the first.');
    }
  }
  return problems;
}

/** Settings problems that matter even while sign-up is closed. */
export function settingsProblems(s: RegistrationSettingsInput): string[] {
  const problems: string[] = [];
  if (s.seasonFeeCents < 0) problems.push('The season fee cannot be negative.');
  if (s.depositCents < 0) problems.push('The deposit cannot be negative.');
  if (s.depositCents > s.seasonFeeCents) problems.push('The deposit cannot be more than the season fee.');
  const balance = s.seasonFeeCents - s.depositCents;
  if (s.instalment1Cents != null && (s.instalment1Cents < 0 || s.instalment1Cents > balance)) {
    problems.push('The first instalment cannot be more than the balance after the deposit.');
  }
  if (
    s.instalment1DueAt &&
    s.instalment2DueAt &&
    s.instalment2DueAt.getTime() <= s.instalment1DueAt.getTime()
  ) {
    problems.push('The second instalment must be due after the first.');
  }
  if (s.teamLimit != null && s.teamLimit < 1) problems.push('The team limit must be at least 1.');
  return problems;
}

/** Codes are typed by people: uppercase, no spaces. */
export function normalizeCode(raw: string): string {
  return raw.replace(/\s+/g, '').toUpperCase();
}

export const CODE_PATTERN = /^[A-Z0-9_-]{3,20}$/;

export interface DiscountCodeLike {
  percentOff: number | null;
  amountOffCents: number | null;
  expiresAt: Date | null;
  maxUses: number | null;
  usedCount: number;
  active: boolean;
}

export type CodeState = 'OK' | 'INACTIVE' | 'EXPIRED' | 'USED_UP';

export function codeState(code: DiscountCodeLike, now: Date): CodeState {
  if (!code.active) return 'INACTIVE';
  if (code.expiresAt && code.expiresAt.getTime() <= now.getTime()) return 'EXPIRED';
  if (code.maxUses != null && code.usedCount >= code.maxUses) return 'USED_UP';
  return 'OK';
}

/** How much a code takes off a total. Never more than the total. */
export function discountCents(
  totalCents: number,
  code: Pick<DiscountCodeLike, 'percentOff' | 'amountOffCents'>,
): number {
  const raw =
    code.percentOff != null
      ? Math.round((totalCents * code.percentOff) / 100)
      : (code.amountOffCents ?? 0);
  return Math.min(Math.max(raw, 0), Math.max(totalCents, 0));
}

export interface Quote {
  seasonFeeCents: number;
  discountCents: number;
  totalCents: number;
  plan: PaymentPlan;
}

/** What a team owes: the season fee less any code, then the deposit and two instalments. */
export function quote(
  settings: Pick<RegistrationSettingsInput, 'seasonFeeCents' | 'depositCents' | 'instalment1Cents'>,
  code: Pick<DiscountCodeLike, 'percentOff' | 'amountOffCents'> | null,
): Quote {
  const discount = code ? discountCents(settings.seasonFeeCents, code) : 0;
  const total = settings.seasonFeeCents - discount;
  return {
    seasonFeeCents: settings.seasonFeeCents,
    discountCents: discount,
    totalCents: total,
    plan: paymentPlan(total, settings.depositCents, settings.instalment1Cents),
  };
}

export type PaymentKind = 'DEPOSIT' | 'INSTALMENT_1' | 'INSTALMENT_2';

export interface ScheduleRow {
  kind: PaymentKind;
  amountCents: number;
  /** The deposit is due at sign-up, so it has no date. */
  dueAt: Date | null;
}

/** The payments to create for a registration. An amount of zero is left out. */
export function paymentSchedule(
  plan: PaymentPlan,
  instalment1DueAt: Date | null,
  instalment2DueAt: Date | null,
): ScheduleRow[] {
  const rows: ScheduleRow[] = [
    { kind: 'DEPOSIT', amountCents: plan.depositCents, dueAt: null },
    { kind: 'INSTALMENT_1', amountCents: plan.instalment1Cents, dueAt: instalment1DueAt },
    { kind: 'INSTALMENT_2', amountCents: plan.instalment2Cents, dueAt: instalment2DueAt },
  ];
  return rows.filter((row) => row.amountCents > 0);
}
