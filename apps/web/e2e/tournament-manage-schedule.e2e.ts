import { expect, Page, test } from '@playwright/test';
import { apiPath, emptyTournament, jsonReply, signInAsOwner, TID } from './support';

/** The schedule section: add / edit / remove games, score, player stats, scoresheet scan. */
interface Calls {
  scorePatches: Record<string, unknown>[];
  stats: Record<string, unknown>[];
}

async function mockApi(page: Page): Promise<Calls> {
  const calls: Calls = { scorePatches: [], stats: [] };
  const tournament = emptyTournament();
  tournament['teams'] = [
    { id: 'tmH', name: 'Hawks', players: [{ id: 'p1', teamId: 'tmH', displayName: 'Sam Skater' }] },
    { id: 'tmO', name: 'Owls', players: [{ id: 'p2', teamId: 'tmO', displayName: 'Olly Owl' }] },
  ];
  const games = [
    {
      id: 'g1',
      homeTeamId: 'tmH',
      awayTeamId: 'tmO',
      homeTeamName: 'Hawks',
      awayTeamName: 'Owls',
      stage: 'ROUND_ROBIN',
      startsAt: '2026-12-20T15:00:00Z',
      arenaName: null,
      homeScore: null,
      awayScore: null,
      status: 'SCHEDULED',
      refereeAssignments: [],
      playerStats: [],
    },
  ] as Record<string, unknown>[];
  tournament['games'] = games;
  let seq = 0;

  await page.route('**/api/**', async (route) => {
    const req = route.request();
    const path = apiPath(route);
    const method = req.method();
    const json = jsonReply(route);

    if (path === `/tournaments/${TID}` && method === 'GET') return json(tournament);
    if (path === `/tournaments/${TID}/scoresheet-ocr/status`) return json({ configured: true });

    if (path === `/tournaments/${TID}/games` && method === 'POST') {
      const g = {
        id: `g${++seq + 1}`,
        status: 'SCHEDULED',
        homeScore: null,
        awayScore: null,
        refereeAssignments: [],
        playerStats: [],
        ...req.postDataJSON(),
      };
      games.push(g);
      return json(g, 201);
    }

    const one = path.match(new RegExp(`^/tournaments/${TID}/games/(\\w+)$`));
    if (one && method === 'PATCH') {
      const g = games.find((x) => x['id'] === one[1]) as Record<string, unknown>;
      const body = req.postDataJSON();
      if ('homeScore' in body) calls.scorePatches.push(body);
      Object.assign(g, body);
      return json(g);
    }
    if (one && method === 'DELETE') {
      games.splice(games.findIndex((x) => x['id'] === one[1]), 1);
      return json({ id: one[1], deleted: true });
    }

    if (path === `/tournaments/${TID}/games/g1/stats` && method === 'POST') {
      calls.stats.push(req.postDataJSON());
      return json({ id: 's1', ...req.postDataJSON() }, 201);
    }

    if (path === `/tournaments/${TID}/games/g1/scoresheet-ocr` && method === 'POST') {
      return json({
        game: games[0],
        extraction: {
          homeTeamName: 'Hawks',
          awayTeamName: 'Owls',
          homeScore: 4,
          awayScore: 1,
          players: [
            { name: ' sam skater ', goals: 3, assists: 1, penaltyMinutes: 2 },
            { name: 'Mystery Man', goals: 1, assists: 0, penaltyMinutes: 0 },
          ],
          confidence: 'high',
          notes: null,
        },
      });
    }

    return json({ message: 'not mocked' }, 404);
  });

  return calls;
}

let calls: Calls;

test.beforeEach(async ({ page }) => {
  await signInAsOwner(page);
  calls = await mockApi(page);
  await page.goto(`/tournaments/${TID}/manage`);
  await expect(page.locator('app-tournament-manage-schedule')).toBeVisible();
});

test('schedule: add a game, edit it, remove it', async ({ page }) => {
  const s = page.locator('app-tournament-manage-schedule');
  await expect(s.getByRole('heading', { name: 'Schedule (1)' })).toBeVisible();

  const form = s.locator('app-tournament-manage-game-form');
  await form.locator('[formControlName="homeTeamName"]').fill('Wolves');
  await form.locator('[formControlName="awayTeamName"]').fill('Bears');
  await form.locator('[formControlName="startsAt"]').fill('2026-12-21T10:00');
  await form.getByRole('button', { name: 'Add game' }).click();
  await expect(s.getByRole('heading', { name: 'Schedule (2)' })).toBeVisible();
  await expect(s.getByText('Wolves vs Bears')).toBeVisible();

  // Edit the new game: the form switches to edit mode and loads it.
  await s.locator('app-tournament-manage-game-row').nth(1).getByRole('button', { name: 'Edit' }).click();
  await expect(form.getByRole('heading', { name: 'Edit game' })).toBeVisible();
  await expect(form.locator('[formControlName="homeTeamName"]')).toHaveValue('Wolves');
  await form.locator('[formControlName="arenaName"]').fill('Rink B');
  await form.getByRole('button', { name: 'Save changes' }).click();
  await expect(s.getByRole('cell', { name: 'Rink B' })).toBeVisible();
  await expect(form.getByRole('heading', { name: 'Add game to schedule' })).toBeVisible();

  await s.locator('app-tournament-manage-game-row').nth(1).getByRole('button', { name: 'Remove' }).click();
  await expect(s.getByRole('heading', { name: 'Schedule (1)' })).toBeVisible();
  await expect(s.getByText('Wolves vs Bears')).toHaveCount(0);
});

test('schedule: an event needs one name, a game needs two', async ({ page }) => {
  const form = page.locator('app-tournament-manage-game-form');
  await form.locator('[formControlName="homeTeamName"]').fill('Wolves');
  await form.locator('[formControlName="startsAt"]').fill('2026-12-21T10:00');
  await form.getByRole('button', { name: 'Add game' }).click();
  await expect(form.getByText('Enter both team names (or choose the Event stage).')).toBeVisible();

  await form.locator('[formControlName="stage"]').selectOption('EVENT');
  await form.getByRole('button', { name: 'Add game' }).click();
  await expect(page.getByRole('heading', { name: 'Schedule (2)' })).toBeVisible();
});

test('schedule: save a score and mark the game final', async ({ page }) => {
  const row = page.locator('app-tournament-manage-game-row').first();
  await row.getByRole('button', { name: 'Score', exact: true }).click();

  const editor = page.locator('app-game-score-editor');
  await editor.locator('[formControlName="homeScore"]').fill('3');
  await editor.locator('[formControlName="awayScore"]').fill('2');
  await editor.locator('[formControlName="status"]').selectOption('FINAL');
  await editor.locator('button[type="submit"]').click();

  await expect(editor).toHaveCount(0);
  await expect(row.getByText('3 - 2')).toBeVisible();
  expect(calls.scorePatches).toEqual([{ homeScore: 3, awayScore: 2, status: 'FINAL' }]);
});

test('schedule: save one player stat line', async ({ page }) => {
  const row = page.locator('app-tournament-manage-game-row').first();
  await row.getByRole('button', { name: 'Stats' }).click();

  const sam = page.locator('app-game-stat-editor tr', { hasText: 'Sam Skater' });
  await sam.locator('input').nth(0).fill('2');
  await sam.locator('input').nth(1).fill('1');
  await sam.getByRole('button', { name: 'Save' }).click();

  await expect.poll(() => calls.stats.length).toBe(1);
  expect(calls.stats[0]).toEqual({ teamPlayerId: 'p1', goals: 2, assists: 1, penaltyMins: 0, plusMinus: 0 });

  // Saving reloads the tournament but keeps the editor open and the typed values.
  await expect(sam.locator('input').nth(0)).toHaveValue('2');
});

test('schedule: a scoresheet scan pre-fills the editors without saving anything', async ({ page }) => {
  const row = page.locator('app-tournament-manage-game-row').first();
  await row
    .locator('input[type="file"]')
    .setInputFiles({ name: 'sheet.jpg', mimeType: 'image/jpeg', buffer: Buffer.from('x') });

  await expect(page.getByText('Scoresheet scanned')).toBeVisible();
  const score = page.locator('app-game-score-editor');
  await expect(score.locator('[formControlName="homeScore"]')).toHaveValue('4');
  await expect(score.locator('[formControlName="awayScore"]')).toHaveValue('1');

  const sam = page.locator('app-game-stat-editor tr', { hasText: 'Sam Skater' });
  await expect(sam.locator('input').nth(0)).toHaveValue('3');
  await expect(sam.locator('input').nth(2)).toHaveValue('2');
  await expect(page.getByText('Mystery Man (1G 0A 0PIM)')).toBeVisible();

  // Nothing was written: the organizer still has to press Save.
  expect(calls.scorePatches).toEqual([]);
  expect(calls.stats).toEqual([]);

  await score.locator('button[type="submit"]').click();
  await expect.poll(() => calls.scorePatches.length).toBe(1);
  expect(calls.scorePatches[0]).toMatchObject({ homeScore: 4, awayScore: 1 });
});
