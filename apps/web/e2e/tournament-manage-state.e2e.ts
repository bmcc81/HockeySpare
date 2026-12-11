import { expect, Page, test } from '@playwright/test';
import { apiPath, emptyTournament, jsonReply, signInAsOwner, TID } from './support';

/**
 * Sections that read from the shared TournamentStateService (referees, and the
 * teams / brackets / payments sections after them). They prove that a change
 * in one section shows up in the others without a page reload.
 */
async function mockApi(page: Page): Promise<void> {
  const tournament = emptyTournament();
  tournament['games'] = [
    {
      id: 'g1',
      homeTeamName: 'Hawks',
      awayTeamName: 'Owls',
      stage: 'POOL',
      startsAt: '2026-12-20T15:00:00Z',
      homeScore: null,
      awayScore: null,
      status: 'SCHEDULED',
      refereeAssignments: [],
      playerStats: [],
    },
  ];
  const referees: Record<string, unknown>[] = [];
  const coOrganizers: Record<string, unknown>[] = [];
  const teams = tournament['teams'] as Record<string, unknown>[];
  const registrations: Record<string, unknown>[] = [
    { id: 'reg1', teamName: 'Wolves', division: 'A', contactName: 'Wendy', contactEmail: 'w@x.com', contactPhone: '', notes: '', status: 'WAITLISTED', paid: false, createdAt: '2026-12-01T10:00:00Z' },
  ];
  let seq = 0;

  await page.route('**/api/**', async (route) => {
    const req = route.request();
    const path = apiPath(route);
    const method = req.method();
    const json = jsonReply(route);
    const games = tournament['games'] as Record<string, unknown>[];

    if (path === `/tournaments/${TID}` && method === 'GET') return json(tournament);

    if (path === `/tournaments/${TID}/referees`) {
      if (method === 'GET') return json(referees);
      const r = { id: `r${++seq}`, ...(req.postDataJSON() ?? {}) };
      referees.push(r);
      return json(r, 201);
    }

    const del = path.match(new RegExp(`^/tournaments/${TID}/referees/(\\w+)$`));
    if (del && method === 'DELETE') {
      referees.splice(referees.findIndex((r) => r['id'] === del[1]), 1);
      return json({ id: del[1], deleted: true });
    }

    const assign = path.match(new RegExp(`^/tournaments/${TID}/games/g1/referees(?:/(\\w+))?$`));
    if (assign) {
      const list = games[0]['refereeAssignments'] as Record<string, unknown>[];
      if (method === 'POST') {
        const referee = referees.find((r) => r['id'] === req.postDataJSON().refereeId);
        const a = { id: `a${++seq}`, referee };
        list.push(a);
        return json(a, 201);
      }
      if (method === 'DELETE') {
        list.splice(0, list.length);
        return json({ id: assign[1], deleted: true });
      }
    }

    // --- registrations ---
    if (path === `/tournaments/${TID}/registrations` && method === 'GET') return json(registrations);
    const regTeam = path.match(new RegExp(`^/tournaments/${TID}/registrations/(\\w+)/team$`));
    if (regTeam && method === 'POST') {
      const team = { id: `tm${++seq}`, name: 'Wolves', registrationId: regTeam[1], players: [] };
      teams.push(team);
      return json(team, 201);
    }
    const reg = path.match(new RegExp(`^/tournaments/${TID}/registrations/(\\w+)$`));
    if (reg && method === 'PATCH') {
      const r = registrations.find((x) => x['id'] === reg[1]) as Record<string, unknown>;
      Object.assign(r, req.postDataJSON());
      return json(r);
    }
    if (reg && method === 'DELETE') {
      registrations.splice(registrations.findIndex((x) => x['id'] === reg[1]), 1);
      return json({ id: reg[1], deleted: true });
    }

    // --- media ---
    if (path === `/tournaments/${TID}/rulebook` && method === 'POST') {
      tournament['rulebookUrl'] = 'https://files.example/rules.pdf';
      return json(tournament);
    }
    if (path === `/tournaments/${TID}/media` && method === 'POST') {
      (tournament['mediaAssets'] as unknown[]).push({ id: `ma${++seq}`, url: 'https://files.example/a.jpg', caption: 'Opening faceoff' });
      return json({}, 201);
    }
    const mediaDel = path.match(new RegExp(`^/tournaments/${TID}/media/(\\w+)$`));
    if (mediaDel && method === 'DELETE') {
      tournament['mediaAssets'] = (tournament['mediaAssets'] as { id: string }[]).filter((a) => a.id !== mediaDel[1]);
      return json({ id: mediaDel[1], deleted: true });
    }

    // --- details ---
    if (path === `/tournaments/${TID}` && (method === 'PATCH' || method === 'PUT')) {
      Object.assign(tournament, req.postDataJSON());
      return json(tournament);
    }

    // --- teams ---
    if (path === `/tournaments/${TID}/teams` && method === 'POST') {
      const team = { id: `tm${++seq}`, players: [], ...(req.postDataJSON() ?? {}) };
      teams.push(team);
      return json(team, 201);
    }
    const teamDel = path.match(new RegExp(`^/tournaments/${TID}/teams/(\\w+)$`));
    if (teamDel && method === 'DELETE') {
      teams.splice(teams.findIndex((t) => t['id'] === teamDel[1]), 1);
      return json({ id: teamDel[1], deleted: true });
    }
    const playerAdd = path.match(new RegExp(`^/tournaments/${TID}/teams/(\\w+)/players$`));
    if (playerAdd && method === 'POST') {
      const team = teams.find((t) => t['id'] === playerAdd[1]) as Record<string, unknown[]>;
      const player = { id: `p${++seq}`, ...(req.postDataJSON() ?? {}) };
      team['players'].push(player);
      return json(player, 201);
    }

    // --- brackets ---
    const brackets = tournament['brackets'] as Record<string, unknown>[];
    if (path === `/tournaments/${TID}/brackets` && method === 'POST') {
      const body = req.postDataJSON() as { name: string; teamIds: string[] };
      const id = `b${++seq}`;
      const bracket = {
        id,
        name: body.name,
        division: null,
        matches: [
          {
            id: 'm1', bracketId: id, round: 1, position: 1,
            team1Id: body.teamIds[0], team2Id: body.teamIds[1],
            team1: teams.find((t) => t['id'] === body.teamIds[0]),
            team2: teams.find((t) => t['id'] === body.teamIds[1]),
            isBye: false, gameId: null, game: null, winnerTeamId: null,
          },
        ],
      };
      brackets.push(bracket);
      return json(bracket, 201);
    }
    const bracketDel = path.match(new RegExp(`^/tournaments/${TID}/brackets/(\\w+)$`));
    if (bracketDel && method === 'DELETE') {
      brackets.splice(brackets.findIndex((b) => b['id'] === bracketDel[1]), 1);
      return json({ id: bracketDel[1], deleted: true });
    }

    // --- co-organizers ---
    if (path === `/tournaments/${TID}/co-organizers`) {
      if (method === 'GET') return json(coOrganizers);
      const email = (req.postDataJSON() as { email: string }).email;
      const co = { id: `c${++seq}`, user: { id: `u${seq}`, email, firstName: 'Casey', lastName: 'Co' } };
      coOrganizers.push(co);
      return json(co, 201);
    }
    const coDel = path.match(new RegExp(`^/tournaments/${TID}/co-organizers/(\\w+)$`));
    if (coDel && method === 'DELETE') {
      coOrganizers.splice(coOrganizers.findIndex((c) => c['id'] === coDel[1]), 1);
      return json({ id: coDel[1], deleted: true });
    }

    // --- payments ---
    if (path === `/tournaments/${TID}/payments/status`) {
      return json({ connected: false, payoutsEnabled: false });
    }

    return json({ message: 'not mocked' }, 404);
  });
}

test.beforeEach(async ({ page }) => {
  await signInAsOwner(page);
  await mockApi(page);
  await page.goto(`/tournaments/${TID}/manage`);
  await expect(page.locator('app-tournament-manage-referees')).toBeVisible();
});

test('referees: add and remove from the roster', async ({ page }) => {
  const s = page.locator('app-tournament-manage-referees');
  await s.locator('[formControlName="name"]').fill('Pat Whistle');
  await s.getByRole('button', { name: 'Add', exact: true }).click();
  await expect(s.getByText('Pat Whistle')).toBeVisible();
  await expect(s.getByRole('heading', { name: 'Referees (1)' })).toBeVisible();
  await expect(s.locator('[formControlName="name"]')).toHaveValue('');

  await s.getByRole('button', { name: 'Remove' }).click();
  await expect(s.getByText('No referees added yet.')).toBeVisible();
});

test('referees: a roster change reaches the game assignment panel and an assignment sticks', async ({
  page,
}) => {
  // Nobody on the roster yet, so the game's Refs button is disabled.
  const refs = page.getByRole('button', { name: /^Refs/ });
  await expect(refs).toBeDisabled();

  const roster = page.locator('app-tournament-manage-referees');
  await roster.locator('[formControlName="name"]').fill('Pat Whistle');
  await roster.getByRole('button', { name: 'Add', exact: true }).click();
  await expect(refs).toBeEnabled();

  await refs.click();
  const panel = page.locator('app-game-referee-assignment');
  await panel.locator('select').selectOption({ label: 'Pat Whistle' });
  await panel.getByRole('button', { name: 'Assign' }).click();

  // The panel closes and the game row now shows one assigned referee.
  await expect(panel).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Refs (1)' })).toBeVisible();

  await page.getByRole('button', { name: 'Refs (1)' }).click();
  await expect(page.locator('app-game-referee-assignment app-status-badge')).toContainText('Pat Whistle');
});

test('teams: add a team, add a player to its roster, remove the team', async ({ page }) => {
  const s = page.locator('app-tournament-manage-teams');
  await s.locator('[formControlName="name"]').first().fill('Hawks');
  await s.getByRole('button', { name: 'Add', exact: true }).click();
  await expect(s.getByRole('heading', { name: 'Teams (1)' })).toBeVisible();
  await expect(s.getByText('0 player(s)')).toBeVisible();

  await s.getByRole('button', { name: 'Roster' }).click();
  await s.locator('[formControlName="displayName"]').fill('Sam Skater');
  await s.getByRole('button', { name: 'Add player' }).click();
  await expect(s.getByText('1 player(s)')).toBeVisible();
  await expect(s.getByRole('cell', { name: 'Sam Skater' })).toBeVisible();

  await s.getByRole('button', { name: 'Remove', exact: true }).first().click();
  await expect(s.getByText('No teams yet.', { exact: false })).toBeVisible();
});

test('brackets: a team added in the teams section can be seeded into a bracket', async ({ page }) => {
  const teams = page.locator('app-tournament-manage-teams');
  for (const name of ['Hawks', 'Owls']) {
    await teams.locator('[formControlName="name"]').first().fill(name);
    await teams.getByRole('button', { name: 'Add', exact: true }).click();
    await expect(teams.getByText(name, { exact: true })).toBeVisible();
  }

  const s = page.locator('app-tournament-manage-brackets');
  await s.getByRole('button', { name: 'New bracket' }).click();
  await s.getByRole('button', { name: 'Hawks' }).click();
  await s.getByRole('button', { name: 'Owls' }).click();
  await s.getByRole('button', { name: 'Create bracket' }).click();

  await expect(s.getByRole('heading', { name: 'Playoff Brackets (1)' })).toBeVisible();
  await expect(s.getByRole('button', { name: 'Schedule game' })).toBeVisible();

  await s.getByRole('button', { name: 'Remove bracket' }).click();
  await expect(s.getByText('No brackets yet.')).toBeVisible();
});

test('brackets: needs at least two seeded teams', async ({ page }) => {
  const s = page.locator('app-tournament-manage-brackets');
  await s.getByRole('button', { name: 'New bracket' }).click();
  await s.getByRole('button', { name: 'Create bracket' }).click();
  await expect(s.getByText('Select at least 2 teams to seed a bracket.')).toBeVisible();
});

test('co-organizers: invite and remove', async ({ page }) => {
  const s = page.locator('app-tournament-manage-co-organizers');
  await s.locator('[formControlName="email"]').fill('casey@x.com');
  await s.getByRole('button', { name: 'Add', exact: true }).click();
  await expect(s.getByText('casey@x.com')).toBeVisible();
  await expect(s.getByRole('heading', { name: 'Co-organizers (1)' })).toBeVisible();

  await s.getByRole('button', { name: 'Remove' }).click();
  await expect(s.getByText('No co-organizers yet.')).toBeVisible();
});

test('payments: shows the Stripe connect call to action when not connected', async ({ page }) => {
  const s = page.locator('app-tournament-manage-payments');
  await expect(s.getByRole('button', { name: 'Connect Stripe' })).toBeVisible();
});

test('registrations: confirm, create a team (appears in Teams), then remove', async ({ page }) => {
  const s = page.locator('app-tournament-manage-registrations');
  await expect(s.getByRole('heading', { name: 'Registrations (1)' })).toBeVisible();
  await expect(s.getByText('Waitlisted')).toBeVisible();

  await s.getByRole('button', { name: 'Confirm' }).click();
  await expect(s.getByText('Confirmed')).toBeVisible();

  await s.getByRole('button', { name: 'Create team' }).click();
  await expect(s.getByText('Team created')).toBeVisible();
  await expect(page.locator('app-tournament-manage-teams').getByText('Wolves')).toBeVisible();

  await s.getByRole('button', { name: 'Remove' }).click();
  await expect(s.getByText('No teams have registered yet.')).toBeVisible();
});

test('reports: exports the registrations as a CSV file', async ({ page }) => {
  const s = page.locator('app-tournament-manage-reports');
  await expect(s.getByRole('button', { name: 'Export teams CSV' })).toBeDisabled();

  await expect(s.getByRole('button', { name: 'Export registrations CSV' })).toBeEnabled();
  const [download] = await Promise.all([
    page.waitForEvent('download'),
    s.getByRole('button', { name: 'Export registrations CSV' }).click(),
  ]);

  expect(download.suggestedFilename()).toBe('registrations-t1.csv');
  const chunks: Buffer[] = [];
  for await (const chunk of (await download.createReadStream()) as AsyncIterable<Buffer>) chunks.push(chunk);
  const lines = Buffer.concat(chunks).toString('utf8').split('\n');
  expect(lines[0]).toBe('Team Name,Division,Contact Name,Contact Email,Contact Phone,Status,Paid,Submitted');
  expect(lines[1]).toContain('Wolves,A,Wendy,w@x.com');
});

test('media: upload a rulebook, then add and remove a gallery photo', async ({ page }) => {
  const s = page.locator('app-tournament-manage-media');
  const file = (name: string, mimeType: string) => ({ name, mimeType, buffer: Buffer.from('x') });

  await s.locator('input[accept="application/pdf"]').setInputFiles(file('rules.pdf', 'application/pdf'));
  await expect(s.getByRole('link', { name: 'Current rulebook PDF' })).toBeVisible();

  await s.getByPlaceholder('Caption (optional)').fill('Opening faceoff');
  await s.locator('input[accept="image/png,image/jpeg,image/webp"]').last().setInputFiles(file('a.jpg', 'image/jpeg'));
  await expect(s.getByText('Media gallery (1)')).toBeVisible();
  await expect(s.getByText('Opening faceoff')).toBeVisible();
  await expect(s.getByPlaceholder('Caption (optional)')).toHaveValue('');

  await s.getByRole('button', { name: 'Remove' }).click();
  await expect(s.getByText('Media gallery (0)')).toBeVisible();
});

test('details: the form is prefilled, saves, and the button becomes Update', async ({ page }) => {
  const s = page.locator('app-tournament-manage-details');
  await expect(s.locator('[formControlName="name"]')).toHaveValue('Test Cup');
  await expect(s.locator('[formControlName="startDate"]')).toHaveValue('2026-12-20');

  await s.locator('[formControlName="name"]').fill('Winter Cup');
  await s.getByRole('button', { name: 'Save', exact: true }).click();

  await expect(s.getByText('Saved.')).toBeVisible();
  await expect(s.getByRole('button', { name: 'Update' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Winter Cup' }).first()).toBeVisible();
});

test('details: unsaved edits survive a logo/rulebook upload', async ({ page }) => {
  const details = page.locator('app-tournament-manage-details');
  await details.locator('[formControlName="description"]').fill('Draft text');

  await page
    .locator('app-tournament-manage-media input[accept="application/pdf"]')
    .setInputFiles({ name: 'r.pdf', mimeType: 'application/pdf', buffer: Buffer.from('x') });
  await expect(page.getByRole('link', { name: 'Current rulebook PDF' })).toBeVisible();

  await expect(details.locator('[formControlName="description"]')).toHaveValue('Draft text');
});
