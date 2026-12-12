import { expect, Page, test } from '@playwright/test';
import { apiPath, jsonReply, signInAsOwner } from './support';

const LID = 'l1';

function registration(over: Record<string, any> = {}, payments?: any[]) {
  return {
    id: 'r1',
    leagueId: LID,
    teamId: 't1',
    teamName: 'Eagles',
    status: 'ACTIVE',
    contactName: 'Cam',
    contactEmail: 'cam@example.com',
    contactPhone: '514',
    contactPosition: null,
    emergencyName: 'Pat',
    emergencyPhone: '2',
    waiverAcceptedAt: '2026-12-11T00:00:00.000Z',
    discountCode: null,
    seasonFeeCents: 100000,
    discountCents: 0,
    totalCents: 100000,
    paidCents: 20000,
    canceledAt: null,
    createdAt: '2026-12-11T00:00:00.000Z',
    payments:
      payments ??
      [
        { id: 'pd', kind: 'DEPOSIT', amountCents: 20000, dueAt: null, status: 'PAID', paidAt: '2026-12-11T00:00:00.000Z', paidMethod: 'CARD' },
        { id: 'p1', kind: 'INSTALMENT_1', amountCents: 40000, dueAt: '2027-01-15T12:00:00.000Z', status: 'DUE', paidAt: null, paidMethod: null },
      ],
    ...over,
  };
}

async function mock(page: Page, state: { rows: any[]; markCalls: string[]; cancelCalls: any[] }) {
  await page.route('**/api/**', async (route) => {
    const req = route.request();
    const path = apiPath(route);
    const json = jsonReply(route);

    if (path === `/leagues/${LID}/registrations`) return json(state.rows);
    if (path === '/league-registrations/payments/p1/mark-paid') {
      state.markCalls.push('p1');
      const r = registration({ paidCents: 60000 }, [
        { id: 'pd', kind: 'DEPOSIT', amountCents: 20000, dueAt: null, status: 'PAID', paidAt: null, paidMethod: 'CARD' },
        { id: 'p1', kind: 'INSTALMENT_1', amountCents: 40000, dueAt: '2027-01-15T12:00:00.000Z', status: 'PAID', paidAt: null, paidMethod: 'MANUAL' },
      ]);
      return json(r);
    }
    if (path === '/league-registrations/r1/cancel') {
      state.cancelCalls.push(req.postDataJSON());
      return json({
        registration: registration({ status: 'CANCELED', canceledAt: '2026-12-12T00:00:00.000Z' }, [
          { id: 'pd', kind: 'DEPOSIT', amountCents: 20000, dueAt: null, status: 'REFUNDED', paidAt: null, paidMethod: 'CARD' },
          { id: 'p1', kind: 'INSTALMENT_1', amountCents: 40000, dueAt: null, status: 'CANCELED', paidAt: null, paidMethod: null },
        ]),
        refunded: true,
        manualDepositPaid: false,
      });
    }
    if (path === `/leagues/${LID}/registration` && req.method() === 'GET') {
      return json({
        leagueId: LID,
        settings: { isOpen: true, seasonFeeCents: 100000, depositCents: 20000, instalment1Cents: null, instalment1DueAt: null, instalment2DueAt: null, waiverText: 'w', teamLimit: null },
        plan: { depositCents: 20000, instalment1Cents: 40000, instalment2Cents: 40000 },
        stripe: { connected: true, payoutsEnabled: true, stripeConfigured: true },
        openingProblems: [],
        codes: [],
      });
    }
    if (path === `/leagues/${LID}` && req.method() === 'GET') {
      return json({ id: LID, name: 'Metro League', season: '2026-2027', isPublic: false, arenas: [], members: [], teams: [] });
    }
    if (path === `/leagues/${LID}/standings`) return json([]);
    return json({ message: 'not mocked' }, 404);
  });
}

test('manager marks an instalment paid by hand', async ({ page }) => {
  await signInAsOwner(page);
  const state = { rows: [registration()], markCalls: [] as string[], cancelCalls: [] as any[] };
  await mock(page, state);
  await page.goto(`/leagues/${LID}`);

  const row = page.getByTestId('registration-row');
  await expect(row).toContainText('$200.00 / $1000.00 paid');
  // The deposit is paid, so only the instalment offers Mark paid.
  await expect(row.getByTestId('registration-mark-paid')).toHaveCount(1);
  await row.getByTestId('registration-mark-paid').click();

  await expect(row).toContainText('$600.00 / $1000.00 paid');
  await expect(row).toContainText('Paid by hand');
  expect(state.markCalls).toEqual(['p1']);
});

test('manager cancels a registration and the deposit is refunded', async ({ page }) => {
  await signInAsOwner(page);
  const state = { rows: [registration()], markCalls: [] as string[], cancelCalls: [] as any[] };
  await mock(page, state);
  await page.goto(`/leagues/${LID}`);

  const row = page.getByTestId('registration-row');
  await row.getByTestId('registration-cancel').click();
  await expect(row.getByTestId('registration-cancel-box')).toContainText('takes the team out of the league');
  await expect(row.getByTestId('registration-refund')).toBeChecked();
  await row.getByTestId('registration-cancel-confirm').click();

  await expect(page.getByTestId('registration-notice')).toContainText('deposit refunded');
  await expect(row).toContainText('Canceled');
  await expect(row).toContainText('Refunded');
  await expect(row.getByTestId('registration-cancel')).toHaveCount(0);
  expect(state.cancelCalls).toEqual([{ refundDeposit: true }]);
});

test('declining the refund sends refundDeposit false', async ({ page }) => {
  await signInAsOwner(page);
  const state = { rows: [registration()], markCalls: [] as string[], cancelCalls: [] as any[] };
  await mock(page, state);
  await page.goto(`/leagues/${LID}`);

  const row = page.getByTestId('registration-row');
  await row.getByTestId('registration-cancel').click();
  await row.getByTestId('registration-refund').uncheck();
  await row.getByTestId('registration-cancel-confirm').click();
  await expect(page.getByTestId('registration-notice')).toBeVisible();
  expect(state.cancelCalls).toEqual([{ refundDeposit: false }]);
});
