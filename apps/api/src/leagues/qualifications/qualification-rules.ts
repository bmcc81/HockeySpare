export type QualificationState = 'VALID' | 'EXPIRING' | 'EXPIRED' | 'MISSING';

/** A qualification is flagged as expiring this many days before its last valid day. */
export const EXPIRING_DAYS = 30;

const DAY_MS = 24 * 60 * 60 * 1000;

function startOfUtcDay(d: Date): number {
  return Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate());
}

/** Whole UTC days from today to the expiry day (0 = expires today, negative = already expired). */
export function daysLeft(expiresOn: Date, now: Date): number {
  return Math.round((startOfUtcDay(expiresOn) - startOfUtcDay(now)) / DAY_MS);
}

/**
 * State of one qualification record. No record is MISSING; no expiry date means it never expires;
 * a qualification is valid through the end of its expiry day (UTC).
 */
export function qualificationState(
  record: { expiresOn: Date | null } | null | undefined,
  now: Date = new Date(),
): QualificationState {
  if (!record) return 'MISSING';
  if (!record.expiresOn) return 'VALID';
  const left = daysLeft(record.expiresOn, now);
  if (left < 0) return 'EXPIRED';
  return left <= EXPIRING_DAYS ? 'EXPIRING' : 'VALID';
}

/** True when the holder may be relied on (valid or only expiring). */
export function isHeld(state: QualificationState): boolean {
  return state === 'VALID' || state === 'EXPIRING';
}

/** Parses a YYYY-MM-DD day to noon UTC (the app's convention for stored days); null for empty. */
export function parseDay(value: string | null | undefined): Date | null {
  if (!value) return null;
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!m) throw new Error('Dates must look like 2027-01-31.');
  const d = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3], 12));
  if (Number.isNaN(d.getTime()) || d.getUTCDate() !== +m[3]) throw new Error('That date does not exist.');
  return d;
}
