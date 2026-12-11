/**
 * Offset, in minutes, of an IANA time zone from UTC at a given instant
 * (positive east of UTC).
 */
function zoneOffsetMinutes(timeZone: string, at: Date): number {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone,
    hourCycle: 'h23',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  }).formatToParts(at);

  const get = (type: string) => Number(parts.find((p) => p.type === type)?.value);
  const asUtc = Date.UTC(get('year'), get('month') - 1, get('day'), get('hour'), get('minute'), get('second'));

  return Math.round((asUtc - at.getTime()) / 60000);
}

/** True if the name is a time zone this runtime knows. */
export function isValidTimeZone(timeZone: string): boolean {
  try {
    new Intl.DateTimeFormat('en-US', { timeZone });
    return true;
  } catch {
    return false;
  }
}

/**
 * The instant at which the wall clock in `timeZone` reads the given date and
 * time. Used because a spreadsheet holds "14:30 at the arena", not a UTC time.
 * A time skipped by a spring-forward change is read as the hour after it.
 */
export function zonedTimeToUtc(
  year: number,
  month: number,
  day: number,
  hour: number,
  minute: number,
  timeZone: string,
): Date {
  const guess = Date.UTC(year, month - 1, day, hour, minute);
  const first = guess - zoneOffsetMinutes(timeZone, new Date(guess)) * 60000;
  const second = guess - zoneOffsetMinutes(timeZone, new Date(first)) * 60000;

  return new Date(second);
}
