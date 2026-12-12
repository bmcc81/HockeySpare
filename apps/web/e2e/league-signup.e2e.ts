import { expect, Page, test } from '@playwright/test';
import { apiPath, jsonReply, signInAsOwner } from './support';

const LID = 'l1';

type Registration = Record<string, any>;

function offer(over: Record<string, unknown> = {}, registrations: Registration[] = []) {
  return {
    leagueId: LID,
    leagueName: 'Riverside League',
    open: true,
    full: false,
    spotsLeft: 3,
    seasonFeeCents: 100000,
    plan: { depositCents: 20000, instalment1Cents: 40000, instalment2Cents: 40000 },
    instalment1DueAt: '2027-01-15T12:00:00.000Z',
    instalment2DueAt: '2027-02-15T12:00:00.000Z',
    waiverText: 'I agree to the league rules.',
    teams: [{ id: 't1', name: 'Eagles' }],
    registrations,
    ...over,
  };
}

function registration(depositPaid: boolean): Registration {
  return {
    id: 'r1',
    leagueId: LID,
    teamId: 't1',
    teamName: 'Eagles',
    status: depositPaid ? 'ACTIVE' : 'PENDING',
    contactName: 'Cam',
    contactEmail: 'cam@example.com',
    contactPhone: '1',
    contactPosition: null,
    emergencyName: 'Pat',
    emergencyPhone: '2',
    waiverAcceptedAt: '2026-12-11T00:00:00.000Z',
    discountCode: null,
    seasonFeeCents: 100000,
    discountCents: 0,
    totalCents: 100000,
    paidCents: depositPaid ? 20000 : 0,
    canceledAt: null,
    createdAt: '2026-12-11T00:00:00.000Z',
    payments: [
      { id: 'pd', kind: 'DEPOSIT', amountCents: 20000, dueAt: null, status: depositPaid ? 'PAID' : 'DUE', paidAt: null, paidMethod: null },
      { id: 'p1', kind: 'INSTALMENT_1', amountCents: 40000, dueAt: '2027-01-15T12:00:00.000Z', status: 'DUE', paidAt: null, paidMethod: null },
      { id: 'p2', kind: 'INSTALMENT_2', amountCents: 40000, dueAt: '2027-02-15T12:00:00.000Z', status: 'DUE', paidAt: null, paidMethod: null },
    ],
  };
}

async function mock(page: Page, state: { offer: any; created: unknown[]; paid: string[] }) {
  await page.route('**/api/**', async (route) => {
    const req = route.request();
    const path = apiPath(route);
    const json = jsonReply(route);

    if (path === `/leagues/${LID}/signup` && req.method() === 'GET') return json(state.offer);
    if (path === `/leagues/${LID}/signup/quote`) {
      const code = String((req.postDataJSON() as any).code ?? '').toUpperCase();
      if (code !== 'EARLY10') return json({ message: 'That code is not valid.' }, 400);
      return json({ seasonFeeCents: 100000, discountCents: 10000, totalCents: 90000, plan: { depositCents: 20000, instalment1Cents: 35000, instalment2Cents: 35000 }, code });
    }
    if (path === `/leagues/${LID}/signup` && req.method() === 'POST') {
      state.created.push(req.postDataJSON());
      state.offer = offer({}, [registration(false)]);
      return json(registration(false));
    }
    if (path === '/league-registrations/payments/pd/checkout') {
      state.paid.push('pd');
      return json({ url: `/leagues/${LID}/register?paymentSessionId=cs_1` });
    }
    if (path === '/league-registrations/verify') {
      state.offer = offer({}, [registration(true)]);
      return json({ status: 'PAID', registration: registration(true) });
    }
    return json({ message: 'not mocked' }, 404);
  });
}

test('captain signs a team up, pays the deposit, and the instalments unlock', async ({ page }) => {
  await signInAsOwner(page);
  const state = { offer: offer(), created: [] as unknown[], paid: [] as string[] };
  await mock(page, state);
  await page.goto(`/leagues/${LID}/register`);

  await expect(page.getByTestId('signup-total')).toHaveText('$1000.00');
  await expect(page.getByTestId('signup-submit')).toBeDisabled();

  await page.getByTestId('signup-name').fill('Cam Captain');
  await page.getByTestId('signup-email').fill('cam@example.com');
  await page.getByTestId('signup-phone').fill('514-555-0100');
  await page.getByTestId('signup-emergency-name').fill('Pat');
  await page.getByTestId('signup-emergency-phone').fill('514-555-0101');

  await page.getByTestId('signup-code').fill('nope');
  await page.getByTestId('signup-apply').click();
  await expect(page.getByTestId('signup-form')).toContainText('That code is not valid.');

  await page.getByTestId('signup-code').fill('early10');
  await page.getByTestId('signup-apply').click();
  await expect(page.getByTestId('signup-total')).toHaveText('$900.00');

  await expect(page.getByTestId('signup-submit')).toBeDisabled(); // waiver not accepted yet
  await page.getByTestId('signup-accept').check();
  await page.getByTestId('signup-submit').click();

  await expect(page.getByTestId('signup-notice')).toContainText('Pay the deposit');
  expect(state.created[0]).toMatchObject({ teamId: 't1', contactName: 'Cam Captain', waiverAccepted: true, code: 'early10' });

  // Only the deposit can be paid first.
  await expect(page.getByTestId('signup-pay')).toHaveCount(1);
  await page.getByTestId('signup-pay').click();

  // Back from Stripe: the page confirms the payment and the instalments open up.
  await expect(page.getByTestId('signup-notice')).toContainText('Payment received');
  await expect(page.getByTestId('signup-registration')).toContainText('Spot held');
  await expect(page.getByTestId('signup-pay')).toHaveCount(2);
  expect(state.paid).toEqual(['pd']);
});

test('a closed league shows no form', async ({ page }) => {
  await signInAsOwner(page);
  await mock(page, { offer: offer({ open: false, teams: [] }), created: [], paid: [] });
  await page.goto(`/leagues/${LID}/register`);
  await expect(page.getByTestId('signup-closed')).toBeVisible();
  await expect(page.getByTestId('signup-form')).toHaveCount(0);
});

test('a captain with no free team is told what to do', async ({ page }) => {
  await signInAsOwner(page);
  await mock(page, { offer: offer({ teams: [] }), created: [], paid: [] });
  await page.goto(`/leagues/${LID}/register`);
  await expect(page.getByTestId('signup-no-teams')).toBeVisible();
});
