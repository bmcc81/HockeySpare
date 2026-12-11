import { expect, Page, test } from '@playwright/test';

const TID = 't1';

const USER = {
  id: 'u1',
  email: 'o@x.com',
  firstName: 'Olive',
  lastName: 'Owner',
  createdAt: '2026-01-01T00:00:00Z',
  appRole: 'ADMIN', // admin => treated as tournament owner
};

const TOURNAMENT = {
  id: TID,
  name: 'Test Cup',
  description: 'd',
  rules: 'r',
  startDate: '2026-12-20T00:00:00Z',
  endDate: '2026-12-21T00:00:00Z',
  registrationMode: 'OPEN',
  registrationDeadline: null,
  registrationFeeCents: 0,
  contactName: '',
  contactEmail: '',
  contactPhone: '',
  createdById: 'u1',
  status: 'PUBLISHED',
  logoUrl: null,
  games: [],
  teams: [],
  brackets: [],
  sponsors: [],
  announcements: [],
  venues: [],
  mediaAssets: [],
  volunteerShifts: [],
  infoListings: [],
  lostFoundItems: [],
};

const AUDIT = [
  {
    id: 'a1',
    action: 'GAME_ADDED',
    detail: 'Game A3 added',
    createdAt: '2026-12-10T12:00:00Z',
    user: { id: 'u1', email: 'o@x.com', firstName: 'Olive', lastName: 'Owner' },
  },
  {
    id: 'a2',
    action: 'TEAM_ADDED',
    detail: 'Team Bears',
    createdAt: '2026-12-10T13:00:00Z',
    user: null,
  },
];

type ApiKey = {
  id: string;
  label: string;
  keyPrefix: string;
  revokedAt: string | null;
  lastUsedAt: string | null;
  createdAt: string;
};
type Webhook = { id: string; url: string; secret: string };

/** Stateful fake of the API endpoints the manage page touches; everything else 404s. */
async function mockApi(page: Page): Promise<void> {
  const keys: ApiKey[] = [];
  let hooks: Webhook[] = [];
  let seq = 0;

  await page.route('**/api/**', async (route) => {
    const req = route.request();
    const path = new URL(req.url()).pathname.replace(/^\/api/, '');
    const method = req.method();
    const body = () => (req.postDataJSON() ?? {}) as Record<string, string>;
    const json = (data: unknown, status = 200) =>
      route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(data) });

    if (path === `/tournaments/${TID}` && method === 'GET') return json(TOURNAMENT);
    if (path.endsWith('/audit-log')) return json(AUDIT);

    if (path.endsWith('/api-keys') && method === 'GET') return json(keys);
    if (path.endsWith('/api-keys') && method === 'POST') {
      const key: ApiKey = {
        id: `k${++seq}`,
        label: body()['label'],
        keyPrefix: 'hsk_abcd',
        revokedAt: null,
        lastUsedAt: null,
        createdAt: '2026-12-11T00:00:00Z',
      };
      keys.push(key);
      return json({ ...key, key: 'hsk_abcd_SECRETVALUE123' }, 201);
    }
    const keyId = path.match(/\/api-keys\/(\w+)$/)?.[1];
    if (keyId) {
      const key = keys.find((k) => k.id === keyId);
      if (key) key.revokedAt = '2026-12-11T01:00:00Z';
      return json({});
    }

    if (path.endsWith('/webhooks') && method === 'GET') return json(hooks);
    if (path.endsWith('/webhooks') && method === 'POST') {
      const hook: Webhook = {
        id: `h${++seq}`,
        url: body()['url'],
        secret: body()['secret'] || 'autosecret',
      };
      hooks.push(hook);
      return json(hook, 201);
    }
    const hookId = path.match(/\/webhooks\/(\w+)$/)?.[1];
    if (hookId && method === 'DELETE') {
      hooks = hooks.filter((h) => h.id !== hookId);
      return json({});
    }

    return json({ message: 'not mocked' }, 404);
  });
}

test.beforeEach(async ({ page }) => {
  await page.addInitScript((user) => {
    sessionStorage.setItem('token', 'tok');
    sessionStorage.setItem('auth_user', JSON.stringify(user));
  }, USER);
  await mockApi(page);
  await page.goto(`/tournaments/${TID}/manage`);
  await expect(page.locator('app-tournament-manage-audit-log')).toBeVisible();
});

test.describe('audit log', () => {
  test('is collapsed, then lists translated entries when shown', async ({ page }) => {
    const log = page.locator('app-tournament-manage-audit-log');
    await expect(log.locator('table')).toHaveCount(0);

    await log.getByRole('button', { name: 'Show' }).click();
    await expect(log.locator('tbody tr')).toHaveCount(2);
    await expect(log.getByText('Game added')).toBeVisible();
    await expect(log.getByText('Olive Owner')).toBeVisible();
    await expect(log.getByText('System')).toBeVisible();

    await log.getByRole('button', { name: 'Hide' }).click();
    await expect(log.locator('table')).toHaveCount(0);
  });

  test('filters by game, and says so when nothing matches', async ({ page }) => {
    const log = page.locator('app-tournament-manage-audit-log');
    await log.getByRole('button', { name: 'Show' }).click();

    await log.locator('input').fill('A3');
    await expect(log.locator('tbody tr')).toHaveCount(1);

    await log.locator('input').fill('zzz');
    await expect(log.getByText('Nothing matches that filter.')).toBeVisible();

    await log.locator('input').fill('');
    await expect(log.locator('tbody tr')).toHaveCount(2);
  });
});

test.describe('API access', () => {
  test('generates a key (shown once), then revokes it', async ({ page }) => {
    const panel = page.locator('app-tournament-manage-api-access');
    await expect(panel.getByText('No API keys yet.')).toBeVisible();

    const label = panel.getByPlaceholder('e.g. Scoreboard app');
    await label.fill('Scoreboard');
    await panel.getByRole('button', { name: 'Generate key' }).click();

    await expect(panel.getByText('Copy this key now')).toBeVisible();
    await expect(panel.getByText('hsk_abcd_SECRETVALUE123')).toBeVisible();
    await expect(panel.locator('tbody tr')).toHaveCount(1);
    await expect(panel.getByText('Active')).toBeVisible();
    await expect(label).toHaveValue('');

    await panel.getByRole('button', { name: 'Revoke' }).click();
    await expect(panel.getByText('Revoked')).toBeVisible();
    await expect(panel.getByText('Copy this key now')).toHaveCount(0);
  });

  test('adds a webhook with an auto-generated secret, then removes it', async ({ page }) => {
    const panel = page.locator('app-tournament-manage-api-access');

    await panel.getByPlaceholder('https://your-app.example.com/webhook').fill('https://h.example.com/x');
    await panel.getByRole('button', { name: 'Add', exact: true }).click();
    await expect(panel.getByText('https://h.example.com/x')).toBeVisible();
    await expect(panel.getByText('autosecret')).toBeVisible();

    await panel.getByRole('button', { name: 'Remove' }).click();
    await expect(panel.getByText('No webhooks yet.')).toBeVisible();
  });

  test('keys survive a reload (refetched on init)', async ({ page }) => {
    const panel = page.locator('app-tournament-manage-api-access');
    await panel.getByPlaceholder('e.g. Scoreboard app').fill('Keep me');
    await panel.getByRole('button', { name: 'Generate key' }).click();
    await expect(panel.locator('tbody tr')).toHaveCount(1);

    await page.reload();
    await expect(panel.locator('tbody tr')).toHaveCount(1);
  });
});
