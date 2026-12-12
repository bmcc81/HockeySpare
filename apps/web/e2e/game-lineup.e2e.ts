import { expect, Page, test } from '@playwright/test';
import { apiPath, jsonReply, signInAsOwner } from './support';

type Candidate = {
  memberId: string; displayName: string; position: string | null; memberType: 'REGULAR' | 'SPARE';
  availability: 'AVAILABLE' | 'UNAVAILABLE' | 'NEED_SPARE' | null; note: string | null; suspended: boolean; missingQualifications: string[]; selected: boolean;
};

function lineupFor(state: { confirmed: boolean; picked: Set<string> }, canManage: boolean, candidates: Candidate[]) {
  const withSel = candidates.map((c) => ({ ...c, selected: state.picked.has(c.memberId) }));
  return {
    gameId: 'g1', teamId: 't1', canManage, locked: false, confirmed: state.confirmed,
    confirmedAt: state.confirmed ? '2026-12-12T00:00:00Z' : null,
    players: canManage || state.confirmed ? withSel.filter((c) => c.selected).map((c) => ({ id: c.memberId, displayName: c.displayName, position: c.position, memberType: c.memberType })) : [],
    candidates: canManage ? withSel : [],
  };
}

async function mock(page: Page, canManage: boolean, state: { confirmed: boolean; picked: Set<string> }, calls: string[]) {
  const candidates: Candidate[] = [
    { memberId: 'm1', displayName: 'Amy Chen', position: 'FORWARD', memberType: 'REGULAR', availability: 'AVAILABLE', note: null, suspended: false, missingQualifications: [], selected: false },
    { memberId: 'm2', displayName: 'Bo Diaz', position: 'DEFENSE', memberType: 'REGULAR', availability: 'UNAVAILABLE', note: null, suspended: false, missingQualifications: ['Concussion course'], selected: false },
    { memberId: 'm3', displayName: 'Cy Evans', position: 'GOALIE', memberType: 'SPARE', availability: 'AVAILABLE', note: null, suspended: true, missingQualifications: [], selected: false },
  ];

  await page.route('**/api/**', async (route) => {
    const req = route.request();
    const path = apiPath(route);
    const json = jsonReply(route);

    if (path === '/lineups/games/g1/teams/t1') {
      if (req.method() === 'PUT') {
        const body = req.postDataJSON() as { memberIds: string[] };
        calls.push(`PUT ${body.memberIds.join(',')}`);
        state.picked = new Set(body.memberIds);
      }
      return json(lineupFor(state, canManage, candidates));
    }
    if (path === '/lineups/games/g1/teams/t1/confirm') {
      calls.push(req.method() === 'POST' ? 'CONFIRM' : 'REOPEN');
      state.confirmed = req.method() === 'POST';
      return json(lineupFor(state, canManage, candidates));
    }
    if (path === '/my-team' && req.method() === 'GET') {
      return json({
        id: 't1', name: 'Hawks', canManageTeam: canManage, myMembership: { id: 'm1', role: canManage ? 'CAPTAIN' : 'PLAYER' },
        members: [], league: null,
        games: [{ id: 'g1', teamId: 't1', title: 'Hawks vs Owls', startsAt: '2030-01-15T20:00:00Z', opponent: 'Owls', invites: [], availabilities: [] }],
      });
    }
    return json([]);
  });
}

test('my team: a captain picks the available players, confirms, then reopens', async ({ page }) => {
  await signInAsOwner(page);
  const state = { confirmed: false, picked: new Set<string>() };
  const calls: string[] = [];
  await mock(page, true, state, calls);
  await page.goto('/my-team');

  const box = page.getByTestId('game-lineup');
  await expect(box).toContainText('Not confirmed');
  await expect(page.getByTestId('lineup-candidate')).toHaveCount(3);
  await expect(page.getByTestId('lineup-confirm')).toBeDisabled();

  // The suspended spare cannot be ticked, even though she said she was available.
  await expect(page.getByTestId('lineup-suspended')).toHaveCount(1);
  await expect(page.getByTestId('lineup-candidate').nth(2).locator('input')).toBeDisabled();

  // Bo is missing a required qualification: a warning, but he can still be picked.
  await expect(page.getByTestId('lineup-unqualified')).toHaveCount(1);
  await expect(page.getByTestId('lineup-unqualified')).toContainText('Concussion course');
  await expect(page.getByTestId('lineup-candidate').nth(1).locator('input')).toBeEnabled();

  await page.getByTestId('lineup-pick-available').click();
  await expect(page.getByTestId('lineup-count')).toContainText('1 selected');
  await expect(page.getByTestId('lineup-candidate').nth(0).locator('input')).toBeChecked();
  await expect(page.getByTestId('lineup-candidate').nth(1).locator('input')).not.toBeChecked();

  await page.getByTestId('lineup-confirm').click();
  await expect(page.getByTestId('lineup-state')).toHaveText('Lineup confirmed');
  expect(calls).toEqual(['PUT m1', 'CONFIRM']);

  await page.getByTestId('lineup-reopen').click();
  await expect(page.getByTestId('lineup-state')).toHaveText('Not confirmed');
  expect(calls.at(-1)).toBe('REOPEN');
});

test('my team: a player sees the lineup only once it is confirmed', async ({ page }) => {
  await signInAsOwner(page);
  const state = { confirmed: false, picked: new Set(['m1']) };
  await mock(page, false, state, []);
  await page.goto('/my-team');

  const box = page.getByTestId('game-lineup');
  await expect(box).toContainText('The captain has not confirmed the lineup yet.');
  await expect(page.getByTestId('lineup-candidate')).toHaveCount(0);
  await expect(page.getByTestId('lineup-confirm')).toHaveCount(0);

  state.confirmed = true;
  await page.reload();
  await expect(page.getByTestId('lineup-players')).toContainText('Amy Chen');
});
