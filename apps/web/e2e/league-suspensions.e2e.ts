import { expect, Page, test } from '@playwright/test';
import { apiPath, jsonReply, signInAsOwner } from './support';

const LID = 'l1';

type Item = {
  id: string; leagueId: string; memberId: string; playerName: string; teamName: string; reason: string;
  startsOn: string; games: number | null; endsOn: string | null; liftedAt: string | null; createdAt: string;
  state: 'ACTIVE' | 'LIFTED' | 'SERVED' | 'UPCOMING'; gamesLeft: number | null; gamesServed: number;
};

async function mockLeague(page: Page, items: Item[], created: unknown[]) {
  await page.route('**/api/**', async (route) => {
    const req = route.request();
    const path = apiPath(route);
    const json = jsonReply(route);

    if (path === `/leagues/${LID}/suspensions` && req.method() === 'GET') return json(items);
    if (path === `/leagues/${LID}/suspensions` && req.method() === 'POST') {
      const input = req.postDataJSON() as { memberId: string; reason: string; games?: number };
      created.push(input);
      items.unshift({ id: `s${items.length + 1}`, leagueId: LID, memberId: input.memberId, playerName: 'Sam Lee', teamName: 'Hawks', reason: input.reason, startsOn: '2026-12-11T00:00:00Z', games: input.games ?? null, endsOn: null, liftedAt: null, createdAt: '2026-12-11T20:00:00Z', state: 'ACTIVE', gamesLeft: input.games ?? null, gamesServed: 0 });
      return json({ id: 'new' });
    }
    const lift = path.match(/^\/leagues\/l1\/suspensions\/(\w+)\/lift$/);
    if (lift && req.method() === 'PATCH') {
      const it = items.find((i) => i.id === lift[1])!;
      it.state = 'LIFTED';
      it.liftedAt = '2026-12-12T00:00:00Z';
      return json({ id: it.id });
    }
    const del = path.match(/^\/leagues\/l1\/suspensions\/(\w+)$/);
    if (del && req.method() === 'DELETE') {
      items.splice(items.findIndex((i) => i.id === del[1]), 1);
      return json({ deleted: true });
    }
    if (path === `/leagues/${LID}` && req.method() === 'GET') {
      return json({
        id: LID, name: 'Metro League', season: '2026-2027', isPublic: false, arenas: [], members: [],
        teams: [{ id: 't1', name: 'Hawks', leagueId: LID, createdById: null, createdAt: '', updatedAt: '', games: [], members: [{ id: 'm1', teamId: 't1', displayName: 'Sam Lee', memberType: 'REGULAR' }] }],
      });
    }
    if (path === `/leagues/${LID}/standings`) return json([]);
    return json({ message: 'not mocked' }, 404);
  });
}

test('league page: a manager suspends a player for games, lifts it, then deletes it', async ({ page }) => {
  await signInAsOwner(page);
  const items: Item[] = [];
  const created: unknown[] = [];
  await mockLeague(page, items, created);
  await page.goto(`/leagues/${LID}`);

  const box = page.getByTestId('league-suspensions');
  await expect(box).toContainText('No suspensions.');
  await expect(page.getByTestId('suspension-save')).toBeDisabled();

  await page.getByTestId('suspension-player').selectOption('m1');
  await page.getByTestId('suspension-reason').fill('Fighting');
  await page.getByTestId('suspension-games').fill('3');
  await page.getByTestId('suspension-save').click();

  const row = page.getByTestId('suspension-item');
  await expect(row).toHaveCount(1);
  await expect(row).toContainText('Sam Lee');
  await expect(row).toContainText('3 game(s), 3 left');
  await expect(page.getByTestId('suspension-state')).toHaveText('Suspended');
  expect(created).toEqual([{ memberId: 'm1', reason: 'Fighting', games: 3 }]);

  await row.getByRole('button', { name: 'Lift' }).click();
  await expect(page.getByTestId('suspension-state')).toHaveText('Lifted');
  await expect(row.getByRole('button', { name: 'Lift' })).toHaveCount(0);

  page.once('dialog', (d) => d.accept());
  await row.getByRole('button', { name: 'Delete' }).click();
  await expect(row).toHaveCount(0);
});

test('league page: an open-ended suspension needs no number or date', async ({ page }) => {
  await signInAsOwner(page);
  const created: unknown[] = [];
  await mockLeague(page, [], created);
  await page.goto(`/leagues/${LID}`);

  await page.getByTestId('suspension-player').selectOption('m1');
  await page.getByTestId('suspension-reason').fill('Abuse of officials');
  await page.getByTestId('suspension-length').selectOption('OPEN');
  await expect(page.getByTestId('suspension-games')).toHaveCount(0);
  await page.getByTestId('suspension-save').click();

  await expect(page.getByTestId('suspension-item')).toContainText('Until lifted');
  expect(created).toEqual([{ memberId: 'm1', reason: 'Abuse of officials' }]);
});

test('score sheet: warns when a suspended player is on a draft sheet', async ({ page }) => {
  await signInAsOwner(page);
  const team = { id: 't1', name: 'Hawks' };
  const member = (id: string, name: string) => ({ id, teamId: 't1', displayName: name, memberType: 'REGULAR', position: null, team });
  const line = (id: string, name: string, suspended: boolean) => ({
    id: `l-${id}`, scoreSheetId: 'ss1', memberId: id, gamesPlayed: 1, goals: 0, assists: 0, penaltyMins: 0, plusMinus: 0, createdAt: '', updatedAt: '', member: member(id, name), suspended,
  });
  const sheet = (suspendedSam: boolean) => ({
    id: 'ss1', gameId: 'g1', leagueId: LID, teamId: 't1', teamScore: 0, opponentScore: 0,
    teamPeriod1Score: 0, teamPeriod2Score: 0, teamPeriod3Score: 0, teamOvertimeScore: 0,
    opponentPeriod1Score: 0, opponentPeriod2Score: 0, opponentPeriod3Score: 0, opponentOvertimeScore: 0,
    status: 'DRAFT', notes: null,
    game: { id: 'g1', leagueId: LID, teamId: 't1', opponentTeamId: null, title: 'Hawks vs Owls', startsAt: '2026-12-20T01:00:00Z', opponent: 'Owls', team, opponentTeam: null, arena: null, league: { id: LID, name: 'Metro League' } },
    league: { id: LID, name: 'Metro League' }, team,
    playerLines: [line('m1', 'Sam Lee', suspendedSam), line('m2', 'Pat Roy', false)],
  });

  let suspended = true;
  await page.route('**/api/**', (route) => {
    const json = jsonReply(route);
    return apiPath(route) === '/score-sheets/game/g1' ? json(sheet(suspended)) : json({ message: 'not mocked' }, 404);
  });

  await page.goto('/score-sheets/games/g1');
  await expect(page.getByTestId('suspended-warning')).toBeVisible();
  await expect(page.getByTestId('line-suspended')).toHaveCount(1);
  await expect(page.getByTestId('line-suspended')).toBeVisible();
  await expect(page.locator('tr', { hasText: 'Sam Lee' }).getByTestId('line-suspended')).toBeVisible();

  suspended = false;
  await page.reload();
  await expect(page.getByText('Pat Roy')).toBeVisible();
  await expect(page.getByTestId('suspended-warning')).toHaveCount(0);
});

test('league page: the suspensions box is in French', async ({ page }) => {
  await signInAsOwner(page);
  await mockLeague(page, [], []);
  await page.addInitScript(() => localStorage.setItem('hs.lang', 'fr'));
  await page.goto(`/leagues/${LID}`);
  await expect(page.getByRole('heading', { name: 'Suspensions' })).toBeVisible();
  await expect(page.getByText('Aucune suspension.')).toBeVisible();
  await expect(page.getByTestId('suspension-save')).toHaveText('Suspendre le joueur');
});
