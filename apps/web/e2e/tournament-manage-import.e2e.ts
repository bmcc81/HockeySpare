import { expect, Page, test } from '@playwright/test';
import { apiPath, emptyTournament, jsonReply, signInAsOwner, TID } from './support';

const counts = (over: Record<string, { add: number; skip: number }> = {}) => ({
  venues: { add: 0, skip: 0 },
  teams: { add: 0, skip: 0 },
  players: { add: 0, skip: 0 },
  games: { add: 0, skip: 0 },
  ...over,
});

interface Calls {
  imports: { dryRun: string | null; timeZone: string | null; lang: string | null }[];
}

async function mockApi(page: Page, report: (dryRun: boolean) => unknown): Promise<Calls> {
  const calls: Calls = { imports: [] };
  const tournament = emptyTournament();

  await page.route('**/api/**', async (route) => {
    const req = route.request();
    const path = apiPath(route);
    const json = jsonReply(route);

    if (path === `/tournaments/${TID}` && req.method() === 'GET') return json(tournament);

    if (path === `/tournaments/${TID}/import/template`) {
      return route.fulfill({
        status: 200,
        contentType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        body: 'xlsx-bytes',
      });
    }

    if (path === `/tournaments/${TID}/import` && req.method() === 'POST') {
      const url = new URL(req.url());
      const dryRun = url.searchParams.get('dryRun');
      calls.imports.push({ dryRun, timeZone: url.searchParams.get('timeZone'), lang: url.searchParams.get('lang') });
      return json(report(dryRun === 'true'), 201);
    }

    return json({ message: 'not mocked' }, 404);
  });

  return calls;
}

const FILE = { name: 'tournament.xlsx', mimeType: 'application/octet-stream', buffer: Buffer.from('x') };

test.beforeEach(async ({ page }) => {
  await signInAsOwner(page);
});

test('import: downloads the template', async ({ page }) => {
  await mockApi(page, () => ({}));
  await page.goto(`/tournaments/${TID}/manage`);

  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Download template (.xlsx)' }).click();
  expect((await download).suggestedFilename()).toBe('hockeyspare-tournament-template.xlsx');
});

test('import: previews, then imports the same file for real', async ({ page }) => {
  const calls = await mockApi(page, (dryRun) => ({
    ok: true,
    dryRun,
    applied: !dryRun,
    errors: [],
    warnings: [{ sheet: 'Games', row: 3, message: '"Wolves" is not on the Teams sheet.' }],
    counts: counts({ teams: { add: 2, skip: 1 }, games: { add: 4, skip: 0 } }),
    details: { set: ['Description'], kept: ['Rules'] },
  }));
  await page.goto(`/tournaments/${TID}/manage`);

  const s = page.locator('app-tournament-manage-import');
  await s.locator('input[type="file"]').setInputFiles(FILE);

  // The preview shows the counts and warnings, and nothing is written yet.
  await expect(s.getByText('Will be added')).toBeVisible();
  await expect(s.getByRole('row', { name: /^Teams 2 1$/ })).toBeVisible();
  await expect(s.getByRole('row', { name: /^Games 4 0$/ })).toBeVisible();
  await expect(s.getByText('Games · row 3: "Wolves" is not on the Teams sheet.')).toBeVisible();
  await expect(s.getByText(/Tournament details to fill in:\s*Description/)).toBeVisible();
  expect(calls.imports).toHaveLength(1);
  expect(calls.imports[0].dryRun).toBe('true');
  expect(calls.imports[0].timeZone).toBeTruthy();
  expect(calls.imports[0].lang).toBe('en');

  await s.getByRole('button', { name: 'Import', exact: true }).click();
  await expect(s.getByText('Imported.', { exact: true })).toBeVisible();
  await expect(s.getByText('0 venues, 2 teams, 0 players, 4 games.')).toBeVisible();
  expect(calls.imports.map((c) => c.dryRun)).toEqual(['true', 'false']);
  await expect(s.getByRole('button', { name: 'Import', exact: true })).toHaveCount(0);
});

test('import: errors are listed by sheet and row, and there is no Import button', async ({ page }) => {
  await mockApi(page, () => ({
    ok: false,
    dryRun: true,
    applied: false,
    errors: [
      { sheet: 'Games', row: 4, message: 'Date: Use a date like 2026-12-20.' },
      { sheet: 'Players', row: 9, message: 'Team "Hawkz" is not on the Teams sheet.' },
    ],
    warnings: [],
    counts: counts(),
    details: { set: [], kept: [] },
  }));
  await page.goto(`/tournaments/${TID}/manage`);

  const s = page.locator('app-tournament-manage-import');
  await s.locator('input[type="file"]').setInputFiles(FILE);

  await expect(s.getByText('Nothing was imported.')).toBeVisible();
  await expect(s.getByText('Games · row 4: Date: Use a date like 2026-12-20.')).toBeVisible();
  await expect(s.getByText('Players · row 9: Team "Hawkz" is not on the Teams sheet.')).toBeVisible();
  await expect(s.getByRole('button', { name: 'Import', exact: true })).toHaveCount(0);
});

test('import: a file with nothing new cannot be imported', async ({ page }) => {
  await mockApi(page, (dryRun) => ({
    ok: true,
    dryRun,
    applied: false,
    errors: [],
    warnings: [],
    counts: counts({ teams: { add: 0, skip: 2 } }),
    details: { set: [], kept: [] },
  }));
  await page.goto(`/tournaments/${TID}/manage`);

  const s = page.locator('app-tournament-manage-import');
  await s.locator('input[type="file"]').setInputFiles(FILE);

  await expect(s.getByText('There is nothing new in this file.')).toBeVisible();
  await expect(s.getByRole('button', { name: 'Import', exact: true })).toBeDisabled();
});

test('import: the page explains the steps and each sheet, in English', async ({ page }) => {
  await mockApi(page, () => ({}));
  await page.goto(`/tournaments/${TID}/manage`);

  const s = page.locator('app-tournament-manage-import');
  await expect(s.getByTestId('import-steps').locator('li')).toHaveCount(5);
  await expect(s.getByTestId('import-steps')).toContainText('Download the template');
  await expect(s.getByTestId('import-steps')).toContainText('Google Sheets');
  await expect(s.getByTestId('import-help-link')).toHaveAttribute('href', '/help?article=import-tournament-spreadsheet');

  // The sheet-by-sheet guide is collapsed until opened.
  const guide = s.getByTestId('import-guide');
  await expect(guide.getByText('Importing is safe to repeat.', { exact: false })).toBeHidden();
  await guide.getByText('Guide to each sheet, and tips').click();
  await expect(guide.getByText('Importing is safe to repeat.', { exact: false })).toBeVisible();
  await expect(guide.getByText('nothing at all is imported', { exact: false })).toBeVisible();
});

test('import: the instructions are in French when the site is in French', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('hs.lang', 'fr'));
  await mockApi(page, () => ({}));
  await page.goto(`/tournaments/${TID}/manage`);

  const s = page.locator('app-tournament-manage-import');
  await expect(s.getByRole('heading', { name: 'Importer depuis une feuille de calcul' })).toBeVisible();
  await expect(s.getByTestId('import-steps')).toContainText('Téléchargez le modèle');
  await expect(s.getByTestId('import-guide').getByText('Guide de chaque feuille, et conseils')).toBeVisible();
});

test('import: asks the server for French messages when the site is in French', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('hs.lang', 'fr'));
  const calls = await mockApi(page, () => ({}));
  await page.goto(`/tournaments/${TID}/manage`);

  await page.locator('app-tournament-manage-import input[type="file"]').setInputFiles(FILE);
  await expect.poll(() => calls.imports.length).toBe(1);
  expect(calls.imports[0].lang).toBe('fr');
});
