import { expect, Page, test } from '@playwright/test';
import { apiPath, jsonReply, signInAsOwner } from './support';

const LID = 'l1';

const PUBLIC_LEAGUE = {
  id: LID,
  name: 'Metro League',
  season: '2026-2027',
  standings: [
    { teamId: 't1', teamName: 'Hawks', gamesPlayed: 2, wins: 2, losses: 0, ties: 0, goalsFor: 7, goalsAgainst: 3, goalDifferential: 4, points: 4 },
    { teamId: 't2', teamName: 'Owls', gamesPlayed: 2, wins: 0, losses: 2, ties: 0, goalsFor: 3, goalsAgainst: 7, goalDifferential: -4, points: 0 },
  ],
  upcoming: [{ id: 'g2', startsAt: '2027-01-10T01:00:00Z', title: 'Hawks vs Owls', home: 'Hawks', away: 'Owls', arena: 'Rink 1' }],
  results: [{ id: 'g1', startsAt: '2026-12-01T01:00:00Z', title: 'Hawks vs Owls', home: 'Hawks', away: 'Owls', arena: null, homeScore: 4, awayScore: 2 }],
  leaders: [{ playerName: 'Sam Lee', teamName: 'Hawks', gamesPlayed: 2, goals: 3, assists: 2, points: 5, penaltyMins: 4 }],
};

test('public league page: shows standings, games, results and leaders without signing in', async ({ page }) => {
  await page.route('**/api/**', async (route) => {
    const json = jsonReply(route);
    return apiPath(route) === `/public/leagues/${LID}` ? json(PUBLIC_LEAGUE) : json({ message: 'not mocked' }, 404);
  });

  await page.goto(`/league/${LID}`);

  await expect(page.getByTestId('public-name')).toHaveText('Metro League');
  await expect(page.getByTestId('public-standings').locator('tbody tr')).toHaveCount(2);
  await expect(page.getByTestId('public-standings').locator('tbody tr').first()).toContainText('Hawks');
  await expect(page.getByTestId('public-upcoming')).toContainText('Rink 1');
  await expect(page.getByTestId('public-results')).toContainText('Hawks 4');
  await expect(page.getByTestId('public-leaders')).toContainText('Sam Lee');
});

test('public league page: says so when the league is private or missing', async ({ page }) => {
  await page.route('**/api/**', (route) => jsonReply(route)({ message: 'League not found.' }, 404));
  await page.goto(`/league/${LID}`);
  await expect(page.getByTestId('public-error')).toContainText('not available');
});

test('public league page: is in French when the language is French', async ({ page }) => {
  await page.route('**/api/**', (route) => jsonReply(route)(apiPath(route) === `/public/leagues/${LID}` ? PUBLIC_LEAGUE : {}, 200));
  await page.addInitScript(() => localStorage.setItem('hs.lang', 'fr'));
  await page.goto(`/league/${LID}`);
  await expect(page.getByRole('heading', { name: 'Classement' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Prochains matchs' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Meneurs au pointage' })).toBeVisible();
});

async function mockManager(page: Page, state: { isPublic: boolean; patches: boolean[] }) {
  await page.route('**/api/**', async (route) => {
    const req = route.request();
    const path = apiPath(route);
    const json = jsonReply(route);

    if (path === `/leagues/${LID}/visibility` && req.method() === 'PATCH') {
      state.isPublic = (req.postDataJSON() as { isPublic: boolean }).isPublic;
      state.patches.push(state.isPublic);
      return json({ id: LID, isPublic: state.isPublic });
    }
    if (path === `/leagues/${LID}` && req.method() === 'GET') {
      return json({ id: LID, name: 'Metro League', season: '2026-2027', isPublic: state.isPublic, teams: [], arenas: [], members: [] });
    }
    if (path === `/leagues/${LID}/standings`) return json([]);
    return json({ message: 'not mocked' }, 404);
  });
}

test('league page: a manager turns the public page on and off and gets the link', async ({ page }) => {
  await signInAsOwner(page);
  const state = { isPublic: false, patches: [] as boolean[] };
  await mockManager(page, state);
  await page.goto(`/leagues/${LID}`);

  const toggle = page.getByTestId('league-public-toggle');
  await expect(toggle).not.toBeChecked();
  await expect(page.getByTestId('league-public-link')).toHaveCount(0);

  await toggle.check();
  await expect(page.getByTestId('league-public-link')).toContainText(`/league/${LID}`);
  expect(state.patches).toEqual([true]);

  await toggle.uncheck();
  await expect(page.getByTestId('league-public-link')).toHaveCount(0);
  expect(state.patches).toEqual([true, false]);
});
