import { expect, Page, test } from '@playwright/test';
import { apiPath, jsonReply, signInAsOwner } from './support';

const LID = 'l1';

type View = {
  leagueId: string;
  settings: Record<string, unknown>;
  plan: { depositCents: number; instalment1Cents: number; instalment2Cents: number };
  stripe: { connected: boolean; payoutsEnabled: boolean; stripeConfigured: boolean };
  openingProblems: string[];
  codes: Array<Record<string, unknown>>;
};

function emptyView(stripe: View['stripe']): View {
  return {
    leagueId: LID,
    settings: { isOpen: false, seasonFeeCents: 0, depositCents: 0, instalment1Cents: null, instalment1DueAt: null, instalment2DueAt: null, waiverText: null, teamLimit: null },
    plan: { depositCents: 0, instalment1Cents: 0, instalment2Cents: 0 },
    stripe,
    openingProblems: ['Set a season fee.'],
    codes: [],
  };
}

async function mockLeague(page: Page, view: View, saved: unknown[], codesMade: unknown[]) {
  await page.route('**/api/**', async (route) => {
    const req = route.request();
    const path = apiPath(route);
    const json = jsonReply(route);

    if (path === `/leagues/${LID}/registration` && req.method() === 'GET') return json(view);
    if (path === `/leagues/${LID}/registration` && req.method() === 'PUT') {
      const input = req.postDataJSON() as Record<string, unknown>;
      saved.push(input);
      view.settings = { ...input };
      return json(view);
    }
    if (path === `/leagues/${LID}/registration/codes` && req.method() === 'POST') {
      const input = req.postDataJSON() as Record<string, unknown>;
      codesMade.push(input);
      view.codes.unshift({ id: 'c1', code: String(input['code']).replace(/\s+/g, '').toUpperCase(), percentOff: input['percentOff'] ?? null, amountOffCents: input['amountOffCents'] ?? null, expiresAt: null, maxUses: input['maxUses'] ?? null, usedCount: 0, active: true, state: 'OK' });
      return json(view);
    }
    if (path === `/leagues/${LID}/registration/codes/c1` && req.method() === 'PATCH') {
      view.codes[0]['active'] = false;
      view.codes[0]['state'] = 'INACTIVE';
      return json(view);
    }
    if (path === `/leagues/${LID}/registration/codes/c1` && req.method() === 'DELETE') {
      view.codes.length = 0;
      return json(view);
    }
    if (path === `/leagues/${LID}` && req.method() === 'GET') {
      return json({ id: LID, name: 'Metro League', season: '2026-2027', isPublic: false, arenas: [], members: [], teams: [] });
    }
    if (path === `/leagues/${LID}/standings`) return json([]);
    return json({ message: 'not mocked' }, 404);
  });
}

test('league page: a manager sets the fee, sees the payment plan and saves', async ({ page }) => {
  await signInAsOwner(page);
  const saved: unknown[] = [];
  const view = emptyView({ connected: true, payoutsEnabled: true, stripeConfigured: true });
  await mockLeague(page, view, saved, []);
  await page.goto(`/leagues/${LID}`);

  const box = page.getByTestId('league-registration');
  await expect(page.getByTestId('registration-stripe-ready')).toBeVisible();
  await expect(page.getByTestId('registration-problems')).toContainText('Set a season fee.');

  await page.getByTestId('registration-fee').fill('1000');
  await page.getByTestId('registration-deposit').fill('200');
  await page.getByTestId('registration-due1').fill('2027-01-15');
  await page.getByTestId('registration-due2').fill('2027-02-15');
  await page.getByTestId('registration-waiver').fill('I agree.');

  const plan = page.getByTestId('registration-plan');
  await expect(plan).toContainText('Deposit: $200.00');
  await expect(plan).toContainText('Instalment 1: $400.00');
  await expect(plan).toContainText('Instalment 2: $400.00');

  await page.getByTestId('registration-open').check();
  await page.getByTestId('registration-save').click();
  await expect(page.getByTestId('registration-saved')).toBeVisible();
  expect(saved).toEqual([
    {
      isOpen: true,
      seasonFeeCents: 100000,
      depositCents: 20000,
      instalment1Cents: null,
      instalment1DueAt: '2027-01-15T12:00:00.000Z',
      instalment2DueAt: '2027-02-15T12:00:00.000Z',
      waiverText: 'I agree.',
      teamLimit: null,
    },
  ]);
  await expect(box).toContainText('Team registration');
});

test('league page: a first instalment that is set changes the plan', async ({ page }) => {
  await signInAsOwner(page);
  await mockLeague(page, emptyView({ connected: true, payoutsEnabled: true, stripeConfigured: true }), [], []);
  await page.goto(`/leagues/${LID}`);

  await page.getByTestId('registration-fee').fill('1000');
  await page.getByTestId('registration-deposit').fill('200');
  await page.getByTestId('registration-instalment1').fill('600');
  const plan = page.getByTestId('registration-plan');
  await expect(plan).toContainText('Instalment 1: $600.00');
  await expect(plan).toContainText('Instalment 2: $200.00');
});

test('league page: Stripe is not connected yet, so the manager is offered Connect Stripe', async ({ page }) => {
  await signInAsOwner(page);
  await mockLeague(page, emptyView({ connected: false, payoutsEnabled: false, stripeConfigured: true }), [], []);
  await page.goto(`/leagues/${LID}`);

  await expect(page.getByTestId('registration-connect')).toHaveText('Connect Stripe');
  await expect(page.getByTestId('registration-stripe-ready')).toHaveCount(0);
});

test('league page: a manager adds a percent code, turns it off and deletes it', async ({ page }) => {
  await signInAsOwner(page);
  const codesMade: unknown[] = [];
  await mockLeague(page, emptyView({ connected: true, payoutsEnabled: true, stripeConfigured: true }), [], codesMade);
  await page.goto(`/leagues/${LID}`);

  const box = page.getByTestId('league-registration');
  await expect(box).toContainText('No discount codes.');
  await expect(page.getByTestId('code-add')).toBeDisabled();

  await page.getByTestId('code-name').fill('early bird');
  await page.getByTestId('code-value').fill('10');
  await page.getByTestId('code-max').fill('5');
  await page.getByTestId('code-add').click();

  const row = page.getByTestId('code-item');
  await expect(row).toHaveCount(1);
  await expect(row).toContainText('EARLYBIRD');
  await expect(row).toContainText('10% off');
  expect(codesMade).toEqual([{ code: 'early bird', percentOff: 10, expiresAt: null, maxUses: 5 }]);

  await row.getByRole('button', { name: 'Turn off' }).click();
  await expect(row).toContainText('Off');

  page.once('dialog', (d) => d.accept());
  await row.getByRole('button', { name: 'Delete' }).click();
  await expect(row).toHaveCount(0);
});
