import { expect, Page, test } from '@playwright/test';
import { apiPath, emptyTournament, jsonReply, signInAsOwner, TID } from './support';

/**
 * Sections that read from the shared TournamentStateService (referees, and the
 * teams / brackets / payments sections after them). They prove that a change
 * in one section shows up in the others without a page reload.
 */
async function mockApi(page: Page): Promise<void> {
  const tournament = emptyTournament();
  tournament['games'] = [
    {
      id: 'g1',
      homeTeamName: 'Hawks',
      awayTeamName: 'Owls',
      stage: 'POOL',
      startsAt: '2026-12-20T15:00:00Z',
      homeScore: null,
      awayScore: null,
      status: 'SCHEDULED',
      refereeAssignments: [],
      playerStats: [],
    },
  ];
  const referees: Record<string, unknown>[] = [];
  let seq = 0;

  await page.route('**/api/**', async (route) => {
    const req = route.request();
    const path = apiPath(route);
    const method = req.method();
    const json = jsonReply(route);
    const games = tournament['games'] as Record<string, unknown>[];

    if (path === `/tournaments/${TID}` && method === 'GET') return json(tournament);

    if (path === `/tournaments/${TID}/referees`) {
      if (method === 'GET') return json(referees);
      const r = { id: `r${++seq}`, ...(req.postDataJSON() ?? {}) };
      referees.push(r);
      return json(r, 201);
    }

    const del = path.match(new RegExp(`^/tournaments/${TID}/referees/(\\w+)$`));
    if (del && method === 'DELETE') {
      referees.splice(referees.findIndex((r) => r['id'] === del[1]), 1);
      return json({ id: del[1], deleted: true });
    }

    const assign = path.match(new RegExp(`^/tournaments/${TID}/games/g1/referees(?:/(\\w+))?$`));
    if (assign) {
      const list = games[0]['refereeAssignments'] as Record<string, unknown>[];
      if (method === 'POST') {
        const referee = referees.find((r) => r['id'] === req.postDataJSON().refereeId);
        const a = { id: `a${++seq}`, referee };
        list.push(a);
        return json(a, 201);
      }
      if (method === 'DELETE') {
        list.splice(0, list.length);
        return json({ id: assign[1], deleted: true });
      }
    }

    return json({ message: 'not mocked' }, 404);
  });
}

test.beforeEach(async ({ page }) => {
  await signInAsOwner(page);
  await mockApi(page);
  await page.goto(`/tournaments/${TID}/manage`);
  await expect(page.locator('app-tournament-manage-referees')).toBeVisible();
});

test('referees: add and remove from the roster', async ({ page }) => {
  const s = page.locator('app-tournament-manage-referees');
  await s.locator('[formControlName="name"]').fill('Pat Whistle');
  await s.getByRole('button', { name: 'Add', exact: true }).click();
  await expect(s.getByText('Pat Whistle')).toBeVisible();
  await expect(s.getByRole('heading', { name: 'Referees (1)' })).toBeVisible();
  await expect(s.locator('[formControlName="name"]')).toHaveValue('');

  await s.getByRole('button', { name: 'Remove' }).click();
  await expect(s.getByText('No referees added yet.')).toBeVisible();
});

test('referees: a roster change reaches the game assignment panel and an assignment sticks', async ({
  page,
}) => {
  // Nobody on the roster yet, so the game's Refs button is disabled.
  const refs = page.getByRole('button', { name: /^Refs/ });
  await expect(refs).toBeDisabled();

  const roster = page.locator('app-tournament-manage-referees');
  await roster.locator('[formControlName="name"]').fill('Pat Whistle');
  await roster.getByRole('button', { name: 'Add', exact: true }).click();
  await expect(refs).toBeEnabled();

  await refs.click();
  const panel = page.locator('app-game-referee-assignment');
  await panel.locator('select').selectOption({ label: 'Pat Whistle' });
  await panel.getByRole('button', { name: 'Assign' }).click();

  // The panel closes and the game row now shows one assigned referee.
  await expect(panel).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Refs (1)' })).toBeVisible();

  await page.getByRole('button', { name: 'Refs (1)' }).click();
  await expect(page.locator('app-game-referee-assignment app-status-badge')).toContainText('Pat Whistle');
});
