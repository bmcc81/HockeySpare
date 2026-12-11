import { expect, Page, test } from '@playwright/test';
import { apiPath, jsonReply, signInAsOwner } from './support';

const LID = 'l1';

const counts = (over: Record<string, { add: number; skip: number }> = {}) => ({
  arenas: { add: 0, skip: 0 },
  teams: { add: 0, skip: 0 },
  players: { add: 0, skip: 0 },
  games: { add: 0, skip: 0 },
  results: { add: 0, skip: 0 },
  stats: { add: 0, skip: 0 },
  ...over,
});

interface Calls {
  imports: { dryRun: string | null; timeZone: string | null; lang: string | null; sendInvites: string | null }[];
  leagueLoads: number;
}

async function mockApi(page: Page, report: (dryRun: boolean, sendInvites: boolean) => unknown): Promise<Calls> {
  const calls: Calls = { imports: [], leagueLoads: 0 };

  await page.route('**/api/**', async (route) => {
    const req = route.request();
    const path = apiPath(route);
    const json = jsonReply(route);

    if (path === `/leagues/${LID}` && req.method() === 'GET') {
      calls.leagueLoads++;
      return json({ id: LID, name: 'Metro League', season: '2026-2027', teams: [], arenas: [], members: [] });
    }
    if (path === `/leagues/${LID}/standings`) return json([]);

    if (path === `/leagues/${LID}/import/template`) {
      return route.fulfill({
        status: 200,
        contentType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        body: 'xlsx-bytes',
      });
    }

    if (path === `/leagues/${LID}/import` && req.method() === 'POST') {
      const url = new URL(req.url());
      const dryRun = url.searchParams.get('dryRun');
      const sendInvites = url.searchParams.get('sendInvites');
      calls.imports.push({ dryRun, timeZone: url.searchParams.get('timeZone'), lang: url.searchParams.get('lang'), sendInvites });
      return json(report(dryRun === 'true', sendInvites === 'true'), 201);
    }

    return json({ message: 'not mocked' }, 404);
  });

  return calls;
}

const FILE = { name: 'league.xlsx', mimeType: 'application/octet-stream', buffer: Buffer.from('x') };

test.beforeEach(async ({ page }) => {
  await signInAsOwner(page);
});

test('league import: downloads the template', async ({ page }) => {
  await mockApi(page, () => ({}));
  await page.goto(`/leagues/${LID}`);

  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Download template (.xlsx)' }).click();
  expect((await download).suggestedFilename()).toBe('hockeyspare-league-template.xlsx');
});

test('league import: shows the steps, the guide and the help link', async ({ page }) => {
  await mockApi(page, () => ({}));
  await page.goto(`/leagues/${LID}`);

  await expect(page.getByTestId('import-steps').locator('li')).toHaveCount(5);
  await page.getByTestId('import-guide').locator('summary').click();
  await expect(page.getByTestId('import-guide')).toContainText('Player stats');
  await expect(page.getByTestId('import-help-link')).toHaveAttribute('href', /article=import-league-spreadsheet/);
});

test('league import: previews, then imports the same file for real, with invites off by default', async ({ page }) => {
  const calls = await mockApi(page, (dryRun) => ({
    ok: true,
    dryRun,
    applied: !dryRun,
    errors: [],
    warnings: [{ sheet: 'Results', row: 2, message: 'This game already has a result. It was left as it is.' }],
    counts: counts({ teams: { add: 2, skip: 1 }, games: { add: 4, skip: 0 }, results: { add: 3, skip: 1 }, stats: { add: 40, skip: 0 } }),
    invites: 0,
  }));
  await page.goto(`/leagues/${LID}`);
  await expect(page.getByTestId('import-send-invites')).not.toBeChecked();

  await page.locator('app-league-import input[type=file]').setInputFiles(FILE);

  await expect(page.getByTestId('import-row-results')).toContainText('3');
  await expect(page.getByTestId('import-row-stats')).toContainText('40');
  await expect(page.getByText('This game already has a result')).toBeVisible();
  expect(calls.imports).toHaveLength(1);
  expect(calls.imports[0]).toMatchObject({ dryRun: 'true', sendInvites: 'false', lang: 'en' });
  expect(calls.imports[0].timeZone).toBeTruthy();

  const loadsBefore = calls.leagueLoads;
  await page.getByRole('button', { name: 'Import', exact: true }).click();

  await expect(page.getByTestId('import-done')).toContainText('Imported.');
  expect(calls.imports[1]).toMatchObject({ dryRun: 'false', sendInvites: 'false' });
  await expect.poll(() => calls.leagueLoads).toBeGreaterThan(loadsBefore);
});

test('league import: ticking the invite box re-runs the preview and is sent with the import', async ({ page }) => {
  const calls = await mockApi(page, (dryRun, sendInvites) => ({
    ok: true,
    dryRun,
    applied: !dryRun,
    errors: [],
    warnings: [],
    counts: counts({ players: { add: 5, skip: 0 } }),
    invites: sendInvites ? 5 : 0,
  }));
  await page.goto(`/leagues/${LID}`);
  await page.locator('app-league-import input[type=file]').setInputFiles(FILE);
  await expect(page.getByTestId('import-row-players')).toContainText('5');
  await expect(page.getByTestId('import-invites')).toHaveCount(0);

  await page.getByTestId('import-send-invites').check();
  await expect(page.getByTestId('import-invites')).toContainText('5');
  expect(calls.imports.map((c) => c.sendInvites)).toEqual(['false', 'true']);

  await page.getByRole('button', { name: 'Import', exact: true }).click();
  await expect(page.getByTestId('import-done')).toContainText('5 invitations sent');
  expect(calls.imports[2]).toMatchObject({ dryRun: 'false', sendInvites: 'true' });
});

test('league import: lists every problem and offers no Import button', async ({ page }) => {
  await mockApi(page, (dryRun) => ({
    ok: false,
    dryRun,
    applied: false,
    errors: [
      { sheet: 'Player stats', row: 4, message: 'Player stats need a row on the Results sheet for the same game.' },
      { sheet: null, row: null, message: 'Another problem' },
    ],
    warnings: [],
    counts: counts(),
    invites: 0,
  }));
  await page.goto(`/leagues/${LID}`);
  await page.locator('app-league-import input[type=file]').setInputFiles(FILE);

  await expect(page.getByText('Nothing was imported.')).toBeVisible();
  await expect(page.getByText('Player stats · row 4')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Import', exact: true })).toHaveCount(0);
});

test('league import: is in French when the language is French', async ({ page }) => {
  const calls = await mockApi(page, () => ({}));
  await page.addInitScript(() => localStorage.setItem('hs.lang', 'fr'));
  await page.goto(`/leagues/${LID}`);

  await expect(page.getByRole('button', { name: 'Télécharger le modèle (.xlsx)' })).toBeVisible();
  await expect(page.getByLabel("Envoyer une invitation par courriel à chaque joueur ajouté")).toBeVisible();
  expect(calls.imports).toHaveLength(0);
});
