import { centsToDollars, dayToIso, dollarsToCents, formatMoney, isoToDay } from './registration-form';

describe('registration form helpers', () => {
  it('turns dollars typed by a person into cents', () => {
    expect(dollarsToCents('1200')).toBe(120000);
    expect(dollarsToCents('12.5')).toBe(1250);
    expect(dollarsToCents('12,50')).toBe(1250);
    expect(dollarsToCents(' 0.29 ')).toBe(29);
  });

  it('gives null for empty, negative or not a number', () => {
    expect(dollarsToCents('')).toBeNull();
    expect(dollarsToCents('abc')).toBeNull();
    expect(dollarsToCents('-5')).toBeNull();
  });

  it('shows cents as dollars, empty for none', () => {
    expect(centsToDollars(120000)).toBe('1200.00');
    expect(centsToDollars(0)).toBe('');
    expect(centsToDollars(null)).toBe('');
    expect(formatMoney(4000)).toBe('$40.00');
  });

  it('keeps a picked day the same day', () => {
    expect(dayToIso('2027-01-15')).toBe('2027-01-15T12:00:00.000Z');
    expect(dayToIso('')).toBeNull();
    expect(isoToDay('2027-01-15T12:00:00.000Z')).toBe('2027-01-15');
    expect(isoToDay(null)).toBe('');
  });
});
