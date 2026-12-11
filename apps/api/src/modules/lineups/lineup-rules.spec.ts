import { lineupChanges, uniqueIds } from './lineup-rules';

describe('lineupChanges', () => {
  it('says who joined and who left', () => {
    expect(lineupChanges(['a', 'b', 'c'], ['b', 'c', 'd'])).toEqual({ added: ['d'], removed: ['a'] });
  });

  it('is empty when nothing changed, whatever the order', () => {
    expect(lineupChanges(['a', 'b'], ['b', 'a'])).toEqual({ added: [], removed: [] });
  });

  it('handles an empty side', () => {
    expect(lineupChanges([], ['a'])).toEqual({ added: ['a'], removed: [] });
    expect(lineupChanges(['a'], [])).toEqual({ added: [], removed: ['a'] });
  });
});

describe('uniqueIds', () => {
  it('keeps each id once, in order', () => {
    expect(uniqueIds(['b', 'a', 'b', 'c', 'a'])).toEqual(['b', 'a', 'c']);
  });
});
