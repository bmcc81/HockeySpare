import { expect, test } from '@playwright/test';
import { apiPath, jsonReply } from './support';

const articles = (lang: string) =>
  lang === 'fr'
    ? [
        { slug: 'create-team', category: 'teams', title: 'Créer une équipe', content: 'Ouvrez Mon équipe.' },
        { slug: 'import-tournament-spreadsheet', category: 'tournaments', title: 'Importer un tournoi depuis une feuille de calcul', content: 'Téléchargez le modèle.' },
      ]
    : [
        { slug: 'create-team', category: 'teams', title: 'Create a team', content: 'Open My Team.\n\nChoose Create your team.' },
        { slug: 'import-tournament-spreadsheet', category: 'tournaments', title: 'Import a tournament from a spreadsheet', content: 'Download the template.' },
        { slug: 'tournament-referees', category: 'tournaments', title: 'Referees', content: 'Add each referee with a name.' },
      ];

test.beforeEach(async ({ page }) => {
  await page.route('**/api/**', async (route) => {
    const url = new URL(route.request().url());
    if (apiPath(route) === '/ai/help/articles') {
      return jsonReply(route)(articles(url.searchParams.get('lang') ?? 'en'));
    }
    return jsonReply(route)({}, 401);
  });
});

test('lists articles by category and searches them', async ({ page }) => {
  await page.goto('/help');
  await expect(page.getByRole('heading', { name: 'Help center' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Tournaments' })).toBeVisible();
  await expect(page.getByText('Create a team')).toBeVisible();

  await page.getByTestId('help-search').fill('referee');
  await expect(page.getByText('Referees')).toBeVisible();
  await expect(page.getByText('Create a team')).toHaveCount(0);
  // A match opens so the answer is readable straight away.
  await expect(page.getByText('Add each referee with a name.')).toBeVisible();

  await page.getByTestId('help-search').fill('zzzz');
  await expect(page.getByTestId('help-empty')).toBeVisible();
});

test('opens the article named in the link', async ({ page }) => {
  await page.goto('/help?article=import-tournament-spreadsheet');
  await expect(page.getByTestId('help-article-import-tournament-spreadsheet')).toHaveAttribute('open', '');
  await expect(page.getByText('Download the template.')).toBeVisible();
  await expect(page.getByTestId('help-article-create-team')).not.toHaveAttribute('open', '');
});

test('shows French articles when the language is French', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('hs.lang', 'fr'));
  await page.goto('/help');
  await expect(page.getByRole('heading', { name: 'Centre d’aide' })).toBeVisible();
  await expect(page.getByText('Créer une équipe')).toBeVisible();
  await expect(page.getByText('Create a team')).toHaveCount(0);
});
