/** Small helpers for the sign-up settings form: dollars on screen, cents on the wire. */

export function centsToDollars(cents: number | null | undefined): string {
  if (cents == null || cents === 0) return '';
  return (cents / 100).toFixed(2);
}

/** "12.5" -> 1250. Empty or not a number -> null. Negative -> null. */
export function dollarsToCents(text: string): number | null {
  const value = Number.parseFloat(text.replace(',', '.').trim());
  if (!Number.isFinite(value) || value < 0) return null;
  return Math.round(value * 100);
}

export function formatMoney(cents: number): string {
  return `$${(cents / 100).toFixed(2)}`;
}

/** A day picked in a date field becomes noon UTC, so it shows as the same day anywhere. */
export function dayToIso(day: string): string | null {
  return day ? `${day}T12:00:00.000Z` : null;
}

export function isoToDay(iso: string | null | undefined): string {
  return iso ? iso.slice(0, 10) : '';
}
