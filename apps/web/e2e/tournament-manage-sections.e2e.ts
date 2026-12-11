import { expect, Page, test } from '@playwright/test';

const TID = 't1';

const USER = {
  id: 'u1',
  email: 'o@x.com',
  firstName: 'Olive',
  lastName: 'Owner',
  createdAt: '2026-01-01T00:00:00Z',
  appRole: 'ADMIN',
};

/** URL segment -> field on the tournament that lists it. */
const COLLECTIONS: Record<string, string> = {
  venues: 'venues',
  sponsors: 'sponsors',
  announcements: 'announcements',
  'info-listings': 'infoListings',
  'lost-found': 'lostFoundItems',
};

/**
 * Fake API for the CRUD sections that were split out of tournament-manage.
 * Each section re-reads the tournament after a change, so a passing test also
 * proves the child -> parent (changed) -> reload wiring works.
 */
async function mockApi(page: Page): Promise<void> {
  const tournament: Record<string, unknown> = {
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
    mediaAssets: [],
    volunteerShifts: [],
    ...Object.fromEntries(Object.values(COLLECTIONS).map((f) => [f, []])),
  };
  let seq = 0;

  await page.route('**/api/**', async (route) => {
    const req = route.request();
    const path = new URL(req.url()).pathname.replace(/^\/api/, '');
    const method = req.method();
    const json = (data: unknown, status = 200) =>
      route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(data) });

    if (path === `/tournaments/${TID}` && method === 'GET') return json(tournament);

    const m = path.match(new RegExp(`^/tournaments/${TID}/([a-z-]+)(?:/(\\w+))?$`));
    const field = m && COLLECTIONS[m[1]];
    if (m && field) {
      const list = tournament[field] as Record<string, unknown>[];
      const id = m[2];
      if (method === 'POST' && !id) {
        const item = {
          id: `i${++seq}`,
          status: 'OPEN',
          createdAt: '2026-12-11T00:00:00Z',
          ...(req.postDataJSON() ?? {}),
        };
        list.push(item);
        return json(item, 201);
      }
      if (id && method === 'DELETE') {
        tournament[field] = list.filter((x) => x['id'] !== id);
        return json({});
      }
      if (id && (method === 'PATCH' || method === 'PUT')) {
        const item = list.find((x) => x['id'] === id);
        Object.assign(item ?? {}, req.postDataJSON() ?? {});
        return json(item ?? {});
      }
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
  await expect(page.locator('app-tournament-manage-venues')).toBeVisible();
});

test('venues: add, edit, remove', async ({ page }) => {
  const s = page.locator('app-tournament-manage-venues');
  await s.getByRole('button', { name: 'Add venue' }).click();
  await s.locator('[formControlName="name"]').fill('Vaudreuil Arena');
  await s.getByRole('button', { name: 'Add venue' }).click();
  await expect(s.getByText('Vaudreuil Arena')).toBeVisible();
  await expect(s.getByRole('heading', { name: 'Venues (1)' })).toBeVisible();

  await s.getByRole('button', { name: 'Edit' }).click();
  await expect(s.locator('[formControlName="name"]')).toHaveValue('Vaudreuil Arena');
  await s.locator('[formControlName="name"]').fill('Arena Vaudreuil');
  await s.getByRole('button', { name: 'Save' }).click();
  await expect(s.getByText('Arena Vaudreuil')).toBeVisible();

  await s.getByRole('button', { name: 'Remove' }).click();
  await expect(s.getByRole('heading', { name: 'Venues (0)' })).toBeVisible();
});

test('sponsors: add and remove', async ({ page }) => {
  const s = page.locator('app-tournament-manage-sponsors');
  await s.locator('[formControlName="name"]').fill('Acme Sports');
  await s.getByRole('button', { name: 'Add', exact: true }).click();
  await expect(s.getByText('Acme Sports')).toBeVisible();
  await expect(s.locator('[formControlName="name"]')).toHaveValue('');

  await s.getByRole('button', { name: 'Remove' }).click();
  await expect(s.getByText('No sponsors added yet.')).toBeVisible();
});

test('announcements: post and remove', async ({ page }) => {
  const s = page.locator('app-tournament-manage-announcements');
  await s.locator('[formControlName="body"]').fill('Doors open at 8am');
  await s.getByRole('button', { name: 'Post' }).click();
  await expect(s.getByText('Doors open at 8am')).toBeVisible();

  await s.getByRole('button', { name: 'Remove' }).click();
  await expect(s.getByText('No announcements yet.')).toBeVisible();
});

test('hotels, merch & vendors: add, edit, remove', async ({ page }) => {
  const s = page.locator('app-tournament-manage-info-listings');
  await s.getByRole('button', { name: 'Add listing' }).click();
  await s.locator('[formControlName="title"]').fill('Hotel Zenith');
  await s.getByRole('button', { name: 'Add listing' }).click();
  await expect(s.getByText('Hotel Zenith')).toBeVisible();

  await s.getByRole('button', { name: 'Edit' }).click();
  await expect(s.locator('[formControlName="title"]')).toHaveValue('Hotel Zenith');
  await s.getByRole('button', { name: 'Cancel' }).click();

  await s.getByRole('button', { name: 'Remove' }).click();
  await expect(s.getByText('Hotel Zenith')).toHaveCount(0);
});

test('lost & found: add, mark claimed, remove', async ({ page }) => {
  const s = page.locator('app-tournament-manage-lost-found');
  await s.locator('[formControlName="description"]').fill('Black CCM gloves');
  await s.getByRole('button', { name: 'Add', exact: true }).click();
  await expect(s.getByText('Black CCM gloves')).toBeVisible();

  await s.getByRole('button', { name: 'Mark claimed' }).click();
  await expect(s.getByRole('button', { name: 'Mark unclaimed' })).toBeVisible();

  await s.getByRole('button', { name: 'Remove' }).click();
  await expect(s.getByText('Black CCM gloves')).toHaveCount(0);
});
