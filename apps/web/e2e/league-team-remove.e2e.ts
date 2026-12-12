import { expect, Page, test } from '@playwright/test';
import { apiPath, jsonReply, signInAsOwner } from './support';

const LID = 'l1';

async function mock(page: Page, teams: any[], calls: string[], failWith?: string) {
  await page.route('**/api/**', async (route) => {
    const req = route.request();
    const path = apiPath(route);
    const json = jsonReply(route);
    const del = path.match(/^\/leagues\/l1\/teams\/(\w+)$/);

    if (del && req.method() === 'DELETE') {
      calls.push(`${del[1]}${req.url().includes('permanent=true') ? ':permanent' : ''}`);
      if (failWith) return json({ message: failWith }, 400);
      const i = teams.findIndex((t) => t.id === del[1]);
      teams.splice(i, 1);
      return json({ teamId: del[1], name: 'x', removed: true, deleted: req.url().includes('permanent=true') });
    }
    if (path === `/leagues/${LID}` && req.method() === 'GET') {
      return json({ id: LID, name: 'Metro League', season: '2026-2027', isPublic: false, teams, arenas: [], members: [] });
    }
    if (path === `/leagues/${LID}/standings`) return json([]);
    return json({ message: 'not mocked' }, 404);
  });
  page.on('dialog', (d) => d.accept());
}

const team = (id: string, name: string) => ({ id, name, leagueId: LID, games: [], members: [] });

test('league page: a manager removes a team from the league', async ({ page }) => {
  await signInAsOwner(page);
  const calls: string[] = [];
  await mock(page, [team('t1', 'Eagles'), team('t2', 'Blades')], calls);
  await page.goto(`/leagues/${LID}`);

  await expect(page.getByTestId('team-remove')).toHaveCount(2);
  await page.getByTestId('team-remove').first().click();

  await expect(page.getByTestId('team-remove')).toHaveCount(1);
  expect(calls).toEqual(['t1']);
});

test('league page: a manager deletes a team for good', async ({ page }) => {
  await signInAsOwner(page);
  const calls: string[] = [];
  await mock(page, [team('t1', 'Eagles')], calls);
  await page.goto(`/leagues/${LID}`);

  await page.getByTestId('team-delete').click();

  await expect(page.getByTestId('team-delete')).toHaveCount(0);
  expect(calls).toEqual(['t1:permanent']);
});

test('league page: the refusal shows and the team stays', async ({ page }) => {
  await signInAsOwner(page);
  const calls: string[] = [];
  await mock(page, [team('t1', 'Eagles')], calls, 'This team has an active registration.');
  await page.goto(`/leagues/${LID}`);

  await page.getByTestId('team-remove').click();

  await expect(page.getByText('This team has an active registration.')).toBeVisible();
  await expect(page.getByTestId('team-remove')).toHaveCount(1);
});
