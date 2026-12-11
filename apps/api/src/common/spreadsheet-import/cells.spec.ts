import { SheetReader, cellText, isBlank, normalize, openSheet, parseDate, parseTime, sheetsByName } from './cells';
import { COMMON_MESSAGES, createMessages } from './messages';
import { ColumnSpec, ImportIssue, MAX_ROWS_PER_SHEET } from './types';

const messages = createMessages(COMMON_MESSAGES);
const msg = (key: keyof typeof COMMON_MESSAGES, params?: Record<string, string | number>) => messages.message('en', key, params);

describe('normalize and cellText', () => {
  it('ignores case, accents and punctuation', () => {
    expect(normalize(' Défense ')).toBe('defense');
    expect(normalize('Round-robin')).toBe('roundrobin');
  });

  it('turns any cell into trimmed text', () => {
    expect(cellText(null)).toBe('');
    expect(cellText(undefined)).toBe('');
    expect(cellText('  hi ')).toBe('hi');
    expect(cellText(12)).toBe('12');
    expect(isBlank([null, '  ', ''])).toBe(true);
    expect(isBlank([null, 'x'])).toBe(false);
  });
});

describe('parseDate', () => {
  it('reads text, Date cells and Excel serial numbers', () => {
    expect(parseDate('2026-12-20', msg)).toEqual({ y: 2026, m: 12, d: 20 });
    expect(parseDate('2026/1/5', msg)).toEqual({ y: 2026, m: 1, d: 5 });
    expect(parseDate(new Date(Date.UTC(2026, 11, 20)), msg)).toEqual({ y: 2026, m: 12, d: 20 });
    expect(parseDate(46376, msg)).toEqual({ y: 2026, m: 12, d: 20 });
  });

  it('explains what is wrong', () => {
    expect(parseDate('soon', msg)).toBe('Use a date like 2026-12-20.');
    expect(parseDate('2026-02-31', msg)).toBe('"2026-2-31" is not a real date. Use a date like 2026-12-20.');
  });
});

describe('parseTime', () => {
  it('reads 24 hour, 12 hour and fractional-day cells', () => {
    expect(parseTime('14:30', msg)).toEqual({ h: 14, mi: 30 });
    expect(parseTime('2:30 PM', msg)).toEqual({ h: 14, mi: 30 });
    expect(parseTime('12:00 AM', msg)).toEqual({ h: 0, mi: 0 });
    expect(parseTime(0.5, msg)).toEqual({ h: 12, mi: 0 });
  });

  it('rejects things that are not a time', () => {
    expect(parseTime('25:00', msg)).toBe('Use a time like 14:30 or 2:30 PM.');
    expect(parseTime('lunch', msg)).toBe('Use a time like 14:30 or 2:30 PM.');
  });
});

describe('openSheet', () => {
  const columns: ColumnSpec[] = [
    { key: 'name', header: 'Team name', required: true, width: 10, help: '' },
    { key: 'division', header: 'Division', width: 10, help: '' },
  ];
  const run = (data: unknown[][]) => {
    const errors: ImportIssue[] = [];
    const reader = openSheet(sheetsByName([{ sheet: 'TEAMS', data }]), 'Teams', columns, errors, msg);
    return { reader, errors };
  };

  it('finds columns by heading in any order and skips blank rows', () => {
    const { reader, errors } = run([['division', 'TEAM NAME'], ['A', 'Hawks'], [null, null], ['B', 'Owls']]);
    expect(errors).toEqual([]);
    expect(reader).toBeInstanceOf(SheetReader);
    expect(reader!.rows.map((r) => [r.row, reader!.get(r.cells, 'name'), reader!.get(r.cells, 'division')])).toEqual([
      [2, 'Hawks', 'A'],
      [4, 'Owls', 'B'],
    ]);
  });

  it('reports a missing required column, in row 1', () => {
    const { reader, errors } = run([['Division'], ['A']]);
    expect(reader).toBeNull();
    expect(errors).toEqual([{ sheet: 'Teams', row: 1, message: 'The "Team name" column is missing. Use the columns from the template, in row 1.' }]);
  });

  it('refuses a sheet with too many rows, and ignores an absent or empty sheet', () => {
    const many = [['Team name'], ...Array.from({ length: MAX_ROWS_PER_SHEET + 1 }, (_, i) => [`T${i}`])];
    const { reader, errors } = run(many);
    expect(reader).toBeNull();
    expect(errors[0].message).toMatch(/limit is 2000 per sheet/);
    expect(run([]).reader).toBeNull();
    expect(openSheet(new Map(), 'Teams', columns, [], msg)).toBeNull();
  });
});

describe('common messages', () => {
  it('have a French text, different from the English one, for every key', () => {
    const params = { value: 'X', header: 'H', count: 3, max: 9, label: 'L', length: 5, name: 'N', text: 'T' };
    for (const key of messages.keys) {
      expect(messages.message('fr', key, params)).not.toBe(messages.message('en', key, params));
      expect(messages.message('fr', key, params)).not.toMatch(/undefined|\$\{/);
    }
  });

  it('give English for an unknown language', () => {
    expect(messages.message('de' as never, 'noRows')).toBe('The file has no data rows to import.');
  });
});
