import { expect, Page, test } from '@playwright/test';
import { apiPath, jsonReply, signInAsOwner } from './support';

const LID = 'l1';

type Post = { id: string; leagueId: string; title: string; body: string; pinned: boolean; createdAt: string; authorName: string | null };

async function mockLeague(page: Page, posts: Post[], sent: unknown[]) {
  await page.route('**/api/**', async (route) => {
    const req = route.request();
    const path = apiPath(route);
    const json = jsonReply(route);

    if (path === `/leagues/${LID}/announcements` && req.method() === 'GET') {
      return json([...posts].sort((a, b) => Number(b.pinned) - Number(a.pinned)));
    }
    if (path === `/leagues/${LID}/announcements` && req.method() === 'POST') {
      const input = req.postDataJSON() as { title: string; body: string; pinned?: boolean };
      sent.push(input);
      posts.unshift({ id: `a${posts.length + 1}`, leagueId: LID, title: input.title, body: input.body, pinned: !!input.pinned, createdAt: '2026-12-11T20:00:00Z', authorName: 'Owner' });
      return json({ announcement: { id: 'new' }, sent: { app: 5, email: 3 } });
    }
    const pin = path.match(/^\/leagues\/l1\/announcements\/(\w+)\/pin$/);
    if (pin && req.method() === 'PATCH') {
      const post = posts.find((p) => p.id === pin[1])!;
      post.pinned = (req.postDataJSON() as { pinned: boolean }).pinned;
      return json({ id: post.id, pinned: post.pinned });
    }
    const del = path.match(/^\/leagues\/l1\/announcements\/(\w+)$/);
    if (del && req.method() === 'DELETE') {
      posts.splice(posts.findIndex((p) => p.id === del[1]), 1);
      return json({ deleted: true });
    }
    if (path === `/leagues/${LID}` && req.method() === 'GET') {
      return json({ id: LID, name: 'Metro League', season: '2026-2027', isPublic: false, teams: [], arenas: [], members: [] });
    }
    if (path === `/leagues/${LID}/standings`) return json([]);
    return json({ message: 'not mocked' }, 404);
  });
}

test('league page: a manager posts, pins and deletes an announcement', async ({ page }) => {
  await signInAsOwner(page);
  const posts: Post[] = [{ id: 'a1', leagueId: LID, title: 'Welcome', body: 'Season starts soon', pinned: false, createdAt: '2026-12-01T12:00:00Z', authorName: null }];
  const sent: unknown[] = [];
  await mockLeague(page, posts, sent);
  await page.goto(`/leagues/${LID}`);

  const items = page.getByTestId('announcement-item');
  await expect(items).toHaveCount(1);
  await expect(page.getByTestId('announcement-post')).toBeDisabled(); // nothing written yet

  await page.getByTestId('announcement-title').fill('Playoffs');
  await page.getByTestId('announcement-body').fill('Round one is Friday');
  await expect(page.getByTestId('announcement-app')).toBeChecked(); // the app notice starts on
  await expect(page.getByTestId('announcement-email')).not.toBeChecked(); // email starts off
  await page.getByTestId('announcement-email').check();
  await page.getByTestId('announcement-post').click();

  await expect(page.getByTestId('announcement-result')).toContainText('5');
  await expect(items).toHaveCount(2);
  await expect(items.first()).toContainText('Playoffs');
  expect(sent).toEqual([{ title: 'Playoffs', body: 'Round one is Friday', pinned: false, notifyByApp: true, notifyByEmail: true }]);
  await expect(page.getByTestId('announcement-title')).toHaveValue(''); // the form clears

  await items.nth(1).getByRole('button', { name: 'Pin', exact: true }).click();
  await expect(items.first()).toContainText('Pinned');

  page.once('dialog', (d) => d.accept());
  await items.first().getByRole('button', { name: 'Delete' }).click();
  await expect(items).toHaveCount(1);
});

test('public league page: shows announcements, pinned ones marked', async ({ page }) => {
  await page.route('**/api/**', (route) =>
    jsonReply(route)(
      apiPath(route) === `/public/leagues/${LID}`
        ? {
            id: LID, name: 'Metro League', season: null, standings: [], upcoming: [], results: [], leaders: [],
            announcements: [
              { id: 'a1', title: 'Playoffs', body: 'Round one is Friday', pinned: true, createdAt: '2026-12-11T20:00:00Z' },
              { id: 'a2', title: 'Welcome', body: 'Season starts soon', pinned: false, createdAt: '2026-12-01T12:00:00Z' },
            ],
          }
        : {},
      200,
    ),
  );
  await page.goto(`/league/${LID}`);

  const box = page.getByTestId('public-announcements');
  await expect(box).toContainText('Round one is Friday');
  await expect(box.locator('article')).toHaveCount(2);
  await expect(box.locator('article').first()).toContainText('Pinned');
  await expect(box.locator('article').nth(1)).not.toContainText('Pinned');
});

test('public league page: no announcements box when there are none', async ({ page }) => {
  await page.route('**/api/**', (route) =>
    jsonReply(route)(apiPath(route) === `/public/leagues/${LID}` ? { id: LID, name: 'Metro League', season: null, standings: [], upcoming: [], results: [], leaders: [], announcements: [] } : {}, 200),
  );
  await page.goto(`/league/${LID}`);
  await expect(page.getByTestId('public-name')).toBeVisible();
  await expect(page.getByTestId('public-announcements')).toHaveCount(0);
});

test('league page: the announcements box is in French', async ({ page }) => {
  await signInAsOwner(page);
  await mockLeague(page, [], []);
  await page.addInitScript(() => localStorage.setItem('hs.lang', 'fr'));
  await page.goto(`/leagues/${LID}`);
  await expect(page.getByRole('heading', { name: 'Annonces' })).toBeVisible();
  await expect(page.getByText('Aucune annonce pour le moment.')).toBeVisible();
});
