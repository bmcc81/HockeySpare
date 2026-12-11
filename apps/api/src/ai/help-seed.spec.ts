import { HELP_ARTICLES, HOCKEYSPARE_HELP_ARTICLES, helpArticlesFor, helpRowSlug, isFrenchRow } from './help-seed';

describe('help articles', () => {
  it('has unique slugs', () => {
    const slugs = HELP_ARTICLES.map((a) => a.slug);
    expect(new Set(slugs).size).toBe(slugs.length);
  });

  it('has a real title and body in both languages', () => {
    for (const a of HELP_ARTICLES) {
      for (const lang of ['en', 'fr'] as const) {
        expect(a[lang].title.trim().length).toBeGreaterThan(3);
        expect(a[lang].content.length).toBeGreaterThan(60);
      }
    }
  });

  it('has French text that is not just a copy of the English', () => {
    for (const a of HELP_ARTICLES) {
      expect(a.fr.title).not.toBe(a.en.title);
      expect(a.fr.content).not.toBe(a.en.content);
    }
  });

  it('gives each language the same articles in the same order', () => {
    expect(helpArticlesFor('fr').map((a) => a.slug)).toEqual(helpArticlesFor('en').map((a) => a.slug));
  });

  it('seeds one row per article per language with distinct slugs', () => {
    expect(HOCKEYSPARE_HELP_ARTICLES).toHaveLength(HELP_ARTICLES.length * 2);
    const slugs = HOCKEYSPARE_HELP_ARTICLES.map((r) => r.slug);
    expect(new Set(slugs).size).toBe(slugs.length);
    expect(HOCKEYSPARE_HELP_ARTICLES.filter((r) => isFrenchRow(r.slug))).toHaveLength(HELP_ARTICLES.length);
    expect(helpRowSlug('create-team', 'en')).toBe('create-team');
    expect(helpRowSlug('create-team', 'fr')).toBe('create-team:fr');
  });

  it('keeps the original English slugs so re-seeding updates their rows', () => {
    const slugs = HELP_ARTICLES.map((a) => a.slug);
    for (const old of ['create-team', 'assign-captain', 'add-team-members', 'need-a-spare', 'create-spare-request', 'respond-game-availability', 'finalize-score-sheet', 'manage-league-arenas']) {
      expect(slugs).toContain(old);
    }
  });

  it('does not describe availability with the old wrong statuses', () => {
    const text = JSON.stringify(HELP_ARTICLES.find((a) => a.slug === 'respond-game-availability'));
    expect(text).not.toMatch(/pending/i);
    expect(text).toMatch(/Need spare/);
  });
});
