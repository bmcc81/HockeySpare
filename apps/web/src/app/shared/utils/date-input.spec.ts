import { toDateInputValue, toDateTimeInputValue } from './date-input';

describe('date input helpers', () => {
  it('toDateInputValue keeps the date part and tolerates blanks', () => {
    expect(toDateInputValue('2026-12-20T00:00:00Z')).toBe('2026-12-20');
    expect(toDateInputValue(null)).toBe('');
    expect(toDateInputValue(undefined)).toBe('');
  });

  it('toDateTimeInputValue gives local wall-clock time, not the UTC digits', () => {
    const iso = '2026-12-20T15:30:00Z';
    const d = new Date(iso);
    const pad = (n: number) => String(n).padStart(2, '0');

    expect(toDateTimeInputValue(iso)).toBe(
      `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`,
    );
  });

  it('toDateTimeInputValue returns an empty string for blank or invalid input', () => {
    expect(toDateTimeInputValue('')).toBe('');
    expect(toDateTimeInputValue(null)).toBe('');
    expect(toDateTimeInputValue('not a date')).toBe('');
  });
});
