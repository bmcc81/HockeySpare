import { daysLeft, isHeld, parseDay, qualificationState } from './qualification-rules';

const now = new Date('2026-12-11T15:00:00Z');
const day = (s: string) => new Date(`${s}T12:00:00Z`);

describe('qualificationState', () => {
  it('is MISSING without a record', () => expect(qualificationState(null, now)).toBe('MISSING'));
  it('never expires without an expiry day', () => expect(qualificationState({ expiresOn: null }, now)).toBe('VALID'));
  it('is valid through the end of the expiry day', () => {
    expect(qualificationState({ expiresOn: day('2026-12-11') }, now)).toBe('EXPIRING');
    expect(qualificationState({ expiresOn: day('2026-12-10') }, now)).toBe('EXPIRED');
  });
  it('is expiring within 30 days and valid beyond', () => {
    expect(qualificationState({ expiresOn: day('2027-01-10') }, now)).toBe('EXPIRING'); // 30 days
    expect(qualificationState({ expiresOn: day('2027-01-11') }, now)).toBe('VALID'); // 31 days
  });
  it('counts held states', () => {
    expect(isHeld('VALID')).toBe(true);
    expect(isHeld('EXPIRING')).toBe(true);
    expect(isHeld('EXPIRED')).toBe(false);
    expect(isHeld('MISSING')).toBe(false);
  });
  it('counts days', () => expect(daysLeft(day('2026-12-14'), now)).toBe(3));
});

describe('parseDay', () => {
  it('parses a day to noon UTC', () => expect(parseDay('2027-01-31')?.toISOString()).toBe('2027-01-31T12:00:00.000Z'));
  it('returns null for empty', () => expect(parseDay('')).toBeNull());
  it('rejects bad days', () => {
    expect(() => parseDay('31/01/2027')).toThrow();
    expect(() => parseDay('2027-02-31')).toThrow();
  });
});
