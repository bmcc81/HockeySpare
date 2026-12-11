import { isValidTimeZone, zonedTimeToUtc } from './local-time';

describe('zonedTimeToUtc', () => {
  it('reads winter time in Toronto as UTC-5', () => {
    expect(zonedTimeToUtc(2026, 12, 20, 14, 30, 'America/Toronto').toISOString()).toBe('2026-12-20T19:30:00.000Z');
  });

  it('reads summer time in Toronto as UTC-4', () => {
    expect(zonedTimeToUtc(2026, 7, 4, 9, 0, 'America/Toronto').toISOString()).toBe('2026-07-04T13:00:00.000Z');
  });

  it('handles zones east of UTC and UTC itself', () => {
    expect(zonedTimeToUtc(2026, 12, 20, 14, 30, 'Europe/Paris').toISOString()).toBe('2026-12-20T13:30:00.000Z');
    expect(zonedTimeToUtc(2026, 12, 20, 14, 30, 'UTC').toISOString()).toBe('2026-12-20T14:30:00.000Z');
  });

  it('uses the right offset on either side of a daylight saving change', () => {
    // Clocks go forward on 2026-03-08 at 02:00 in Toronto.
    expect(zonedTimeToUtc(2026, 3, 8, 1, 30, 'America/Toronto').toISOString()).toBe('2026-03-08T06:30:00.000Z');
    expect(zonedTimeToUtc(2026, 3, 8, 3, 30, 'America/Toronto').toISOString()).toBe('2026-03-08T07:30:00.000Z');
  });
});

describe('isValidTimeZone', () => {
  it('accepts IANA names and rejects junk', () => {
    expect(isValidTimeZone('America/Toronto')).toBe(true);
    expect(isValidTimeZone('Nowhere/Land')).toBe(false);
  });
});
