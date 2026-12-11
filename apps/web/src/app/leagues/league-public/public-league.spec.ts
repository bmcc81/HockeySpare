import { publicLeagueUrl } from './public-league';

describe('publicLeagueUrl', () => {
  it('builds the shareable address', () => {
    expect(publicLeagueUrl('https://hockeyspare.webinkgraphics.com', 'abc123')).toBe('https://hockeyspare.webinkgraphics.com/league/abc123');
  });

  it('ignores a trailing slash and escapes the id', () => {
    expect(publicLeagueUrl('http://localhost:4200/', 'a b')).toBe('http://localhost:4200/league/a%20b');
  });
});
