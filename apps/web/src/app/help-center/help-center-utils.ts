import { HelpArticle } from '../core/services/ai-help.service';

/** Order of the sections on the Help page. Each name is also a translation key. */
export const HELP_CATEGORY_ORDER = [
  'tournaments',
  'teams',
  'availability',
  'requests',
  'leagues',
  'score-sheets',
] as const;

export const HELP_CATEGORY_LABELS: Record<string, string> = {
  tournaments: 'Tournaments',
  teams: 'Teams',
  availability: 'Game availability',
  requests: 'Spare requests',
  leagues: 'Leagues',
  'score-sheets': 'Score sheets',
};

export interface HelpGroup {
  category: string;
  label: string;
  articles: HelpArticle[];
}

const fold = (s: string) =>
  s
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase();

/** Keeps articles whose title or text contains every word typed (accents and case ignored). */
export function filterHelpArticles(articles: HelpArticle[], query: string): HelpArticle[] {
  const words = fold(query).split(/\s+/).filter(Boolean);
  if (!words.length) return articles;
  return articles.filter((a) => {
    const haystack = fold(`${a.title} ${a.content}`);
    return words.every((w) => haystack.includes(w));
  });
}

/** Groups by category in the display order; unknown categories go last. */
export function groupHelpArticles(articles: HelpArticle[]): HelpGroup[] {
  const known = HELP_CATEGORY_ORDER as readonly string[];
  const present = [...new Set(articles.map((a) => a.category))];
  const order = [...known.filter((c) => present.includes(c)), ...present.filter((c) => !known.includes(c))];
  return order.map((category) => ({
    category,
    label: HELP_CATEGORY_LABELS[category] ?? category,
    articles: articles.filter((a) => a.category === category),
  }));
}
