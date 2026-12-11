import { buildCsv, csvEscape } from './csv';

describe('csv', () => {
  it('leaves plain values alone and quotes commas, quotes and newlines', () => {
    expect(csvEscape('Hawks')).toBe('Hawks');
    expect(csvEscape('Hawks, A')).toBe('"Hawks, A"');
    expect(csvEscape('say "hi"')).toBe('"say ""hi"""');
    expect(csvEscape('a\nb')).toBe('"a\nb"');
  });

  it('builds a header line then one line per row', () => {
    expect(buildCsv(['Team', 'Coach'], [['Hawks', 'Pat, Sr.'], ['Owls', '']])).toBe(
      'Team,Coach\nHawks,"Pat, Sr."\nOwls,',
    );
  });
});
