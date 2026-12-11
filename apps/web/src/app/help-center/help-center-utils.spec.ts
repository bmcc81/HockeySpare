import { HelpArticle } from '../core/services/ai-help.service';
import { filterHelpArticles, groupHelpArticles } from './help-center-utils';

const a = (slug: string, category: string, title: string, content = 'text'): HelpArticle => ({
  slug,
  category,
  title,
  content,
});

describe('filterHelpArticles', () => {
  const list = [
    a('1', 'teams', 'Créer une équipe', 'Ouvrez Mon équipe'),
    a('2', 'tournaments', 'Referees', 'Add each referee with a name'),
  ];

  it('returns everything for an empty search', () => {
    expect(filterHelpArticles(list, '   ')).toEqual(list);
  });

  it('ignores case and accents', () => {
    expect(filterHelpArticles(list, 'EQUIPE').map((x) => x.slug)).toEqual(['1']);
  });

  it('needs every word to match, in the title or the text', () => {
    expect(filterHelpArticles(list, 'referee name').map((x) => x.slug)).toEqual(['2']);
    expect(filterHelpArticles(list, 'referee equipe')).toEqual([]);
  });
});

describe('groupHelpArticles', () => {
  it('orders known categories first and labels them', () => {
    const groups = groupHelpArticles([
      a('1', 'teams', 'T'),
      a('2', 'tournaments', 'U'),
      a('3', 'other', 'V'),
    ]);
    expect(groups.map((g) => g.category)).toEqual(['tournaments', 'teams', 'other']);
    expect(groups[0].label).toBe('Tournaments');
    expect(groups[2].label).toBe('other');
  });

  it('drops categories with no articles', () => {
    expect(groupHelpArticles([a('1', 'leagues', 'L')]).map((g) => g.category)).toEqual(['leagues']);
  });
});
