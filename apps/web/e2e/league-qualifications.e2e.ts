import { expect, Page, test } from '@playwright/test';
import { apiPath, jsonReply, signInAsOwner } from './support';

const LID = 'l1';

function overview(over: Record<string, any> = {}) {
  return {
    leagueId: LID,
    qualifications: [
      { id: 'q1', name: 'Concussion course', appliesTo: 'PLAYER', required: true },
      { id: 'q2', name: 'Referee Level 1', appliesTo: 'OFFICIAL', required: false },
    ],
    teams: [
      {
        teamId: 't1',
        teamName: 'Eagles',
        players: [
          { id: 'm1', name: 'Ann Skater', detail: 'C', cells: [{ qualificationId: 'q1', state: 'EXPIRING', recordId: 'r1', grantedOn: '2025-12-20', expiresOn: '2026-12-20', note: 'cert 1' }] },
          { id: 'm2', name: 'Bob Winger', detail: null, cells: [{ qualificationId: 'q1', state: 'MISSING', recordId: null, grantedOn: null, expiresOn: null, note: null }] },
        ],
      },
    ],
    officials: [
      { id: 'o1', name: 'Rick Ref', detail: 'Referee', cells: [{ qualificationId: 'q2', state: 'VALID', recordId: 'r2', grantedOn: null, expiresOn: null, note: null }] },
    ],
    counts: { expiring: 1, expired: 0, missingRequired: 1 },
    ...over,
  };
}

async function mock(page: Page, state: { view: any; calls: { method: string; path: string; body: any }[] }) {
  await page.route('**/api/**', async (route) => {
    const req = route.request();
    const path = apiPath(route);
    const json = jsonReply(route);
    const method = req.method();

    if (path === `/leagues/${LID}/qualifications` && method === 'GET') return json(state.view);
    if (path.startsWith(`/leagues/${LID}/`) && ['POST', 'PUT', 'PATCH', 'DELETE'].includes(method)) {
      state.calls.push({ method, path, body: req.postDataJSON() });
      return json({ id: 'x', state: 'VALID', deleted: true });
    }
    if (path === `/leagues/${LID}` && method === 'GET') {
      return json({ id: LID, name: 'Metro League', season: '2026-2027', isPublic: false, teams: [], arenas: [], members: [] });
    }
    if (path === `/leagues/${LID}/standings`) return json([]);
    return json({ message: 'not mocked' }, 404);
  });
  page.on('dialog', (d) => d.accept());
}

test('league page: a manager sees who holds what, and what is expiring', async ({ page }) => {
  await signInAsOwner(page);
  await mock(page, { view: overview(), calls: [] });
  await page.goto(`/leagues/${LID}`);

  await expect(page.getByTestId('qualification-counts')).toContainText('1 expiring soon');
  await expect(page.getByTestId('qualification-counts')).toContainText('1 missing a required one');
  const ann = page.getByTestId('qualification-player').filter({ hasText: 'Ann Skater' });
  await expect(ann.getByTestId('qualification-state')).toHaveText('Expiring soon');
  const bob = page.getByTestId('qualification-player').filter({ hasText: 'Bob Winger' });
  await expect(bob.getByTestId('qualification-state')).toHaveText('Missing');
  await expect(page.getByTestId('qualification-official')).toContainText('Rick Ref');
});

test('league page: a manager adds a required qualification and an official', async ({ page }) => {
  await signInAsOwner(page);
  const state = { view: overview(), calls: [] as any[] };
  await mock(page, state);
  await page.goto(`/leagues/${LID}`);

  await expect(page.getByTestId('qualification-add')).toBeDisabled();
  await page.getByTestId('qualification-name').fill('Coaching clinic');
  await page.getByTestId('qualification-required').check();
  await page.getByTestId('qualification-add').click();
  await expect.poll(() => state.calls.length).toBe(1);
  expect(state.calls[0]).toMatchObject({ method: 'POST', path: `/leagues/${LID}/qualifications`, body: { name: 'Coaching clinic', appliesTo: 'PLAYER', required: true } });

  await page.getByTestId('official-name').fill('Sam Whistle');
  await page.getByTestId('official-kind').fill('Referee');
  await page.getByTestId('official-email').fill('sam@example.com');
  await page.getByTestId('official-add').click();
  await expect.poll(() => state.calls.length).toBe(2);
  expect(state.calls[1]).toMatchObject({ path: `/leagues/${LID}/officials`, body: { name: 'Sam Whistle', email: 'sam@example.com', kind: 'Referee' } });
});

test('league page: a manager records and clears a player qualification', async ({ page }) => {
  await signInAsOwner(page);
  const state = { view: overview(), calls: [] as any[] };
  await mock(page, state);
  await page.goto(`/leagues/${LID}`);

  const bob = page.getByTestId('qualification-player').filter({ hasText: 'Bob Winger' });
  await bob.getByTestId('qualification-edit').click();
  await page.getByTestId('qualification-granted').fill('2026-12-01');
  await page.getByTestId('qualification-expires').fill('2027-12-01');
  await page.getByTestId('qualification-note').fill('cert 9');
  await page.getByTestId('qualification-save').click();

  await expect.poll(() => state.calls.length).toBe(1);
  expect(state.calls[0]).toMatchObject({
    method: 'PUT',
    path: `/leagues/${LID}/qualifications/q1/records`,
    body: { memberId: 'm2', grantedOn: '2026-12-01', expiresOn: '2027-12-01', note: 'cert 9' },
  });

  const ann = page.getByTestId('qualification-player').filter({ hasText: 'Ann Skater' });
  await ann.getByTestId('qualification-edit').click();
  await page.getByTestId('qualification-clear').click();
  await expect.poll(() => state.calls.length).toBe(2);
  expect(state.calls[1]).toMatchObject({ method: 'DELETE', path: `/leagues/${LID}/qualification-records/r1` });
});

test('league page: the refusal shows', async ({ page }) => {
  await signInAsOwner(page);
  await page.route('**/api/**', async (route) => {
    const path = apiPath(route);
    const json = jsonReply(route);
    if (path === `/leagues/${LID}/qualifications` && route.request().method() === 'GET') return json(overview());
    if (path === `/leagues/${LID}/qualifications`) return json({ message: 'This league already tracks a qualification with that name.' }, 409);
    if (path === `/leagues/${LID}`) return json({ id: LID, name: 'Metro League', season: 's', isPublic: false, teams: [], arenas: [], members: [] });
    if (path === `/leagues/${LID}/standings`) return json([]);
    return json({ message: 'not mocked' }, 404);
  });
  await page.goto(`/leagues/${LID}`);

  await page.getByTestId('qualification-name').fill('Concussion course');
  await page.getByTestId('qualification-add').click();
  await expect(page.getByText('already tracks a qualification with that name')).toBeVisible();
});

test('player page: a player sees their own qualifications', async ({ page }) => {
  await signInAsOwner(page);
  await page.route('**/api/**', async (route) => {
    const path = apiPath(route);
    const json = jsonReply(route);
    if (path === `/leagues/${LID}/my-qualifications`) {
      return json({
        leagueId: LID,
        leagueName: 'Metro League',
        onRoster: true,
        items: [
          { qualificationId: 'q1', name: 'Concussion course', required: true, state: 'EXPIRING', grantedOn: null, expiresOn: '2026-12-20', note: 'cert 1' },
          { qualificationId: 'q3', name: 'Code of conduct', required: false, state: 'MISSING', grantedOn: null, expiresOn: null, note: null },
        ],
      });
    }
    return json({ message: 'not mocked' }, 404);
  });
  await page.goto(`/leagues/${LID}/qualifications`);

  const items = page.getByTestId('my-qualification');
  await expect(items).toHaveCount(2);
  await expect(items.first().getByTestId('my-qualification-state')).toHaveText('Expiring soon');
  await expect(items.first()).toContainText('Dec 20, 2026');
  await expect(items.nth(1).getByTestId('my-qualification-state')).toHaveText('Missing');
});

test('player page: not on a team in the league', async ({ page }) => {
  await signInAsOwner(page);
  await page.route('**/api/**', async (route) => {
    const json = jsonReply(route);
    if (apiPath(route) === `/leagues/${LID}/my-qualifications`) return json({ leagueId: LID, leagueName: 'Metro League', onRoster: false, items: [] });
    return json({ message: 'not mocked' }, 404);
  });
  await page.goto(`/leagues/${LID}/qualifications`);
  await expect(page.getByTestId('my-qualifications-not-on-roster')).toBeVisible();
});
