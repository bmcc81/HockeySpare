import { expect, Page, test } from '@playwright/test';
import { apiPath, jsonReply, signInAsOwner } from './support';

const LID = 'l1';

const offer = (over: Record<string, unknown> = {}) => ({
  leagueId: LID,
  leagueName: 'Riverside League',
  waiverText: 'I agree to the league rules.',
  onRoster: true,
  teams: ['Eagles'],
  accepted: null,
  ...over,
});

async function mockPlayer(page: Page, state: { offer: any; posted: unknown[] }) {
  await page.route('**/api/**', async (route) => {
    const req = route.request();
    const path = apiPath(route);
    const json = jsonReply(route);
    if (path === `/leagues/${LID}/player-waiver` && req.method() === 'GET') return json(state.offer);
    if (path === `/leagues/${LID}/player-waiver` && req.method() === 'POST') {
      const body = req.postDataJSON() as any;
      state.posted.push(body);
      state.offer = offer({
        accepted: { acceptedAt: '2026-12-11T12:00:00.000Z', emergencyName: body.emergencyName, emergencyPhone: body.emergencyPhone, waiverChanged: false },
      });
      return json(state.offer);
    }
    return json({ message: 'not mocked' }, 404);
  });
}

test('a player accepts the waiver and gives an emergency contact', async ({ page }) => {
  await signInAsOwner(page);
  const state = { offer: offer(), posted: [] as unknown[] };
  await mockPlayer(page, state);
  await page.goto(`/leagues/${LID}/player-waiver`);

  await expect(page.getByTestId('waiver-text')).toContainText('league rules');
  await expect(page.getByTestId('waiver-save')).toBeDisabled();
  await page.getByTestId('waiver-emergency-name').fill('Pat');
  await page.getByTestId('waiver-emergency-phone').fill('514-555-0101');
  await expect(page.getByTestId('waiver-save')).toBeDisabled(); // not accepted yet
  await page.getByTestId('waiver-accept').check();
  await page.getByTestId('waiver-save').click();

  await expect(page.getByTestId('waiver-saved')).toBeVisible();
  await expect(page.getByTestId('waiver-done')).toContainText('You accepted the waiver on');
  expect(state.posted).toEqual([{ waiverAccepted: true, emergencyName: 'Pat', emergencyPhone: '514-555-0101' }]);
});

test('a player not on a league team is told so', async ({ page }) => {
  await signInAsOwner(page);
  await mockPlayer(page, { offer: offer({ onRoster: false, teams: [] }), posted: [] });
  await page.goto(`/leagues/${LID}/player-waiver`);
  await expect(page.getByTestId('waiver-not-on-roster')).toBeVisible();
  await expect(page.getByTestId('waiver-form')).toHaveCount(0);
});

test('a changed waiver asks the player to accept again', async ({ page }) => {
  await signInAsOwner(page);
  await mockPlayer(page, {
    offer: offer({ accepted: { acceptedAt: '2026-12-01T12:00:00.000Z', emergencyName: 'Pat', emergencyPhone: '1', waiverChanged: true } }),
    posted: [],
  });
  await page.goto(`/leagues/${LID}/player-waiver`);
  await expect(page.getByTestId('waiver-changed')).toBeVisible();
  await expect(page.getByTestId('waiver-emergency-name')).toHaveValue('Pat');
});

test('a manager sees who is missing and reminds them', async ({ page }) => {
  await signInAsOwner(page);
  const reminded: string[] = [];
  await page.route('**/api/**', async (route) => {
    const path = apiPath(route);
    const json = jsonReply(route);
    if (path === `/leagues/${LID}/player-waivers`) {
      return json({
        leagueId: LID,
        hasWaiver: true,
        confirmed: 1,
        missing: 1,
        noAccount: 1,
        teams: [
          {
            teamId: 't1',
            teamName: 'Eagles',
            players: [
              { memberId: 'm1', name: 'Ann', position: null, status: 'CONFIRMED', acceptedAt: '2026-12-11T00:00:00.000Z', waiverChanged: false, emergencyName: 'Pat', emergencyPhone: '514' },
              { memberId: 'm2', name: 'Bob', position: null, status: 'MISSING', acceptedAt: null, waiverChanged: false, emergencyName: null, emergencyPhone: null },
              { memberId: 'm3', name: 'Cy', position: null, status: 'NO_ACCOUNT', acceptedAt: null, waiverChanged: false, emergencyName: null, emergencyPhone: null },
            ],
          },
        ],
      });
    }
    if (path === `/leagues/${LID}/player-waivers/remind`) {
      reminded.push('x');
      return json({ notified: 1, emailed: 0, noAccount: 1 });
    }
    if (path === `/leagues/${LID}/registration`) {
      return json({
        leagueId: LID,
        settings: { isOpen: true, seasonFeeCents: 100000, depositCents: 20000, instalment1Cents: null, instalment1DueAt: null, instalment2DueAt: null, waiverText: 'w', teamLimit: null },
        plan: { depositCents: 20000, instalment1Cents: 40000, instalment2Cents: 40000 },
        stripe: { connected: true, payoutsEnabled: true, stripeConfigured: true },
        openingProblems: [],
        codes: [],
      });
    }
    if (path === `/leagues/${LID}/registrations`) return json([]);
    if (path === `/leagues/${LID}`) return json({ id: LID, name: 'Metro League', season: '2026-2027', isPublic: false, arenas: [], members: [], teams: [] });
    if (path === `/leagues/${LID}/standings`) return json([]);
    return json({ message: 'not mocked' }, 404);
  });
  await page.goto(`/leagues/${LID}`);

  await expect(page.getByTestId('waivers-summary')).toContainText('1 confirmed');
  await expect(page.getByTestId('waivers-summary')).toContainText('1 missing');
  const players = page.getByTestId('waivers-player');
  await expect(players).toHaveCount(3);
  await expect(players.nth(0)).toContainText('Pat');
  await expect(players.nth(1)).toContainText('Missing');
  await expect(players.nth(2)).toContainText('No account');

  await page.getByTestId('waivers-remind').click();
  await expect(page.getByTestId('waivers-notice')).toContainText('Reminded 1 players');
  expect(reminded).toHaveLength(1);
});
