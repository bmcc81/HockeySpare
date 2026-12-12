import { BadRequestException, ForbiddenException, NotFoundException } from '@nestjs/common';
// The real classes pull in the generated Prisma client, which Jest cannot load.
jest.mock('../../prisma/prisma.service', () => ({ PrismaService: class {} }));
jest.mock('../suspensions/suspension-lookup.service', () => ({ SuspensionLookupService: class {} }));
jest.mock('../notifications/notifications.service', () => ({ NotificationsService: class {} }));
jest.mock('../../common/is-app-admin', () => ({ isAppAdmin: jest.fn(async () => false) }));
jest.mock('../../generated/prisma/client', () => ({
  LeagueRole: { LEAGUE_MANAGER: 'LEAGUE_MANAGER' },
  NotificationType: { GAME_LINEUP: 'GAME_LINEUP' },
  ScoreSheetStatus: { DRAFT: 'DRAFT', FINALIZED: 'FINALIZED' },
  TeamRole: { PLAYER: 'PLAYER', CAPTAIN: 'CAPTAIN', GENERAL_MANAGER: 'GENERAL_MANAGER' },
}));

import { LineupsService } from './lineups.service';

type Opts = {
  role?: 'PLAYER' | 'CAPTAIN' | null; // the caller's role on the team; null = not on the team
  leagueManager?: boolean;
  finalized?: boolean;
  confirmedAt?: Date | null;
  lineupPlayers?: string[] | null; // null = no lineup row yet
  suspended?: string[];
  /** Member ids that lack a required qualification. */
  unqualified?: string[];
  teamMembers?: { id: string; userId: string | null; notifyByApp: boolean }[];
};

const GAME = {
  id: 'g1',
  title: 'Hawks vs Owls',
  startsAt: new Date('2026-12-20T20:00:00Z'),
  leagueId: 'l1',
  teamId: 't1',
  opponentTeamId: 't2',
};

function setup(o: Opts = {}) {
  const role = o.role === undefined ? 'CAPTAIN' : o.role;
  const teamMembers = o.teamMembers ?? [
    { id: 'm1', userId: 'u1', notifyByApp: true },
    { id: 'm2', userId: 'u2', notifyByApp: true },
    { id: 'm3', userId: null, notifyByApp: true },
  ];
  const state = {
    lineup:
      o.lineupPlayers === null || o.lineupPlayers === undefined
        ? null
        : { id: 'lu1', confirmedAt: o.confirmedAt ?? null, players: o.lineupPlayers.map((memberId) => ({ memberId })) },
  };

  const prisma: any = {
    teamGame: {
      findUnique: jest.fn(async ({ where }: any) =>
        where.id === 'g1' ? { ...GAME, gameScoreSheet: o.finalized ? { status: 'FINALIZED' } : null } : null,
      ),
    },
    team: { findUnique: jest.fn(async () => ({ id: 't1', name: 'Hawks' })) },
    teamMember: {
      findFirst: jest.fn(async () => (role ? { role } : null)),
      findMany: jest.fn(async ({ where }: any) => {
        if (where.notifyByApp) {
          return teamMembers.filter((m) => where.id.in.includes(m.id) && m.notifyByApp && m.userId).map((m) => ({ userId: m.userId }));
        }
        if (where.id) return where.id.in.map((id: string) => ({ id, displayName: `P-${id}` }));
        return [
          { id: 'm1', displayName: 'Amy', position: 'F', memberType: 'REGULAR', availabilities: [{ status: 'AVAILABLE', note: null }] },
          { id: 'm2', displayName: 'Bo', position: 'D', memberType: 'SPARE', availabilities: [] },
        ];
      }),
    },
    leagueMember: { findFirst: jest.fn(async () => (o.leagueManager ? { id: 'lm' } : null)) },
    gameLineup: {
      findUnique: jest.fn(async () =>
        state.lineup
          ? {
              ...state.lineup,
              players: state.lineup.players.map((p) => ({
                memberId: p.memberId,
                member: { id: p.memberId, displayName: `P-${p.memberId}`, position: null, memberType: 'REGULAR' },
              })),
            }
          : null,
      ),
      create: jest.fn(async () => {
        state.lineup = { id: 'lu1', confirmedAt: null, players: [] };
        return state.lineup;
      }),
      update: jest.fn(async ({ data }: any) => {
        state.lineup!.confirmedAt = data.confirmedAt;
        return state.lineup;
      }),
      updateMany: jest.fn(async ({ data }: any) => {
        if (state.lineup) state.lineup.confirmedAt = data.confirmedAt;
        return { count: 1 };
      }),
      findMany: jest.fn(async () => [{ teamId: 't1', players: [{ memberId: 'm1' }] }]),
    },
    gameLineupPlayer: {
      deleteMany: jest.fn(async ({ where }: any) => {
        state.lineup!.players = state.lineup!.players.filter((p) => where.memberId.notIn.includes(p.memberId));
      }),
      createMany: jest.fn(async ({ data }: any) => {
        for (const d of data) state.lineup!.players.push({ memberId: d.memberId });
      }),
    },
    $transaction: jest.fn(async (fn: any) => fn(prisma)),
  };
  const suspensions = {
    activeFor: jest.fn(async (ids: string[]) => new Map(ids.filter((i) => (o.suspended ?? []).includes(i)).map((i) => [i, {}]))),
  };
  const qualifications = {
    missingFor: jest.fn(async (ids: string[]) => new Map(ids.filter((i) => (o.unqualified ?? []).includes(i)).map((i) => [i, ['Concussion course']]))),
  };
  const notifications = { createMany: jest.fn(async () => []) };
  const service = new LineupsService(prisma, suspensions as never, qualifications as never, notifications as never);
  return { service, prisma, suspensions, notifications, state };
}

describe('LineupsService access', () => {
  it('404s for a game the team is not in', async () => {
    const { service } = setup();
    await expect(service.get('u', 'nope', 't1')).rejects.toThrow(NotFoundException);
    await expect(service.get('u', 'g1', 'other-team')).rejects.toThrow(NotFoundException);
  });

  it('refuses people who are not on the team and are not managers', async () => {
    const { service } = setup({ role: null });
    await expect(service.get('u', 'g1', 't1')).rejects.toThrow(ForbiddenException);
  });

  it('lets a league manager who is not on the team edit', async () => {
    const { service } = setup({ role: null, leagueManager: true, lineupPlayers: [] });
    await expect(service.save('boss', 'g1', 't1', ['m1'])).resolves.toBeDefined();
  });

  it('a plain player cannot change the lineup', async () => {
    const { service, prisma } = setup({ role: 'PLAYER' });
    await expect(service.save('u', 'g1', 't1', ['m1'])).rejects.toThrow(ForbiddenException);
    await expect(service.confirm('u', 'g1', 't1')).rejects.toThrow(ForbiddenException);
    await expect(service.reopen('u', 'g1', 't1')).rejects.toThrow(ForbiddenException);
    expect(prisma.gameLineup.create).not.toHaveBeenCalled();
  });
});

describe('LineupsService.get', () => {
  it('warns about a player missing a required qualification but still lets them be picked', async () => {
    const { service } = setup({ lineupPlayers: [], unqualified: ['m1'] });
    const r = await service.get('u', 'g1', 't1');
    expect(r.candidates).toEqual([
      expect.objectContaining({ memberId: 'm1', missingQualifications: ['Concussion course'], suspended: false }),
      expect.objectContaining({ memberId: 'm2', missingQualifications: [] }),
    ]);
  });

  it('shows a manager the draft and every candidate with their reply', async () => {
    const { service } = setup({ lineupPlayers: ['m1'], suspended: ['m2'] });
    const r = await service.get('u', 'g1', 't1');
    expect(r).toMatchObject({ canManage: true, confirmed: false });
    expect(r.players.map((p: any) => p.id)).toEqual(['m1']);
    expect(r.candidates).toEqual([
      expect.objectContaining({ memberId: 'm1', availability: 'AVAILABLE', selected: true, suspended: false, missingQualifications: [] }),
      expect.objectContaining({ memberId: 'm2', availability: null, selected: false, suspended: true }),
    ]);
  });

  it('hides a draft from players, and shows them a confirmed lineup without candidates', async () => {
    const draft = setup({ role: 'PLAYER', lineupPlayers: ['m1'] });
    expect(await draft.service.get('u', 'g1', 't1')).toMatchObject({ canManage: false, players: [], candidates: [] });

    const done = setup({ role: 'PLAYER', lineupPlayers: ['m1'], confirmedAt: new Date() });
    const r = await done.service.get('u', 'g1', 't1');
    expect(r.confirmed).toBe(true);
    expect(r.players).toHaveLength(1);
    expect(r.candidates).toEqual([]);
  });
});

describe('LineupsService.save', () => {
  it('refuses someone who is not on the team', async () => {
    const { service, prisma } = setup({ lineupPlayers: [] });
    prisma.teamMember.findMany.mockImplementationOnce(async () => []); // none found on this team
    await expect(service.save('u', 'g1', 't1', ['stranger'])).rejects.toThrow('on this team');
  });

  it('refuses a suspended player and names them', async () => {
    const { service } = setup({ lineupPlayers: [], suspended: ['m1'] });
    await expect(service.save('u', 'g1', 't1', ['m1'])).rejects.toThrow(/P-m1 is suspended/);
  });

  it('refuses changes once the game is finalized', async () => {
    const { service } = setup({ finalized: true, lineupPlayers: [] });
    await expect(service.save('u', 'g1', 't1', ['m1'])).rejects.toThrow(BadRequestException);
  });

  it('saves a draft quietly and ignores repeated ids', async () => {
    const { service, notifications, state } = setup({ lineupPlayers: ['m1'] });
    await service.save('u', 'g1', 't1', ['m2', 'm2', 'm1']);
    expect(state.lineup!.players.map((p) => p.memberId).sort()).toEqual(['m1', 'm2']);
    expect(notifications.createMany).not.toHaveBeenCalled();
  });

  it('tells players who were added or removed when a confirmed lineup changes', async () => {
    const { service, notifications } = setup({ lineupPlayers: ['m1'], confirmedAt: new Date() });
    await service.save('u', 'g1', 't1', ['m2']);

    const calls = (notifications.createMany as jest.Mock).mock.calls.map((c) => c[0]);
    expect(calls).toHaveLength(2);
    expect(calls[0][0]).toMatchObject({ userId: 'u2', type: 'GAME_LINEUP', metadata: expect.objectContaining({ kind: 'IN' }) });
    expect(calls[1][0]).toMatchObject({ userId: 'u1', metadata: expect.objectContaining({ kind: 'OUT' }) });
  });
});

describe('LineupsService.confirm', () => {
  it('needs at least one player', async () => {
    const none = setup();
    await expect(none.service.confirm('u', 'g1', 't1')).rejects.toThrow('at least one player');
    const empty = setup({ lineupPlayers: [] });
    await expect(empty.service.confirm('u', 'g1', 't1')).rejects.toThrow('at least one player');
  });

  it('refuses if someone in the draft has since been suspended', async () => {
    const { service, state } = setup({ lineupPlayers: ['m1'], suspended: ['m1'] });
    await expect(service.confirm('u', 'g1', 't1')).rejects.toThrow(/suspended/);
    expect(state.lineup!.confirmedAt).toBeNull();
  });

  it('confirms and tells only players with an app account and notices on', async () => {
    const { service, notifications, state } = setup({
      lineupPlayers: ['m1', 'm2', 'm3'],
      teamMembers: [
        { id: 'm1', userId: 'u1', notifyByApp: true },
        { id: 'm2', userId: 'u2', notifyByApp: false },
        { id: 'm3', userId: null, notifyByApp: true },
      ],
    });
    const r = await service.confirm('u', 'g1', 't1');
    expect(state.lineup!.confirmedAt).toBeInstanceOf(Date);
    expect(r.confirmed).toBe(true);
    const sent = (notifications.createMany as jest.Mock).mock.calls[0][0];
    expect(sent).toHaveLength(1);
    expect(sent[0]).toMatchObject({ userId: 'u1', title: "You're in the lineup: Hawks vs Owls", link: '/my-team' });
  });

  it('does not tell everyone again when it is already confirmed', async () => {
    const { service, notifications } = setup({ lineupPlayers: ['m1'], confirmedAt: new Date() });
    await service.confirm('u', 'g1', 't1');
    expect(notifications.createMany).not.toHaveBeenCalled();
  });
});

describe('LineupsService.reopen and confirmedForGame', () => {
  it('reopens quietly', async () => {
    const { service, notifications, state } = setup({ lineupPlayers: ['m1'], confirmedAt: new Date() });
    const r = await service.reopen('u', 'g1', 't1');
    expect(state.lineup!.confirmedAt).toBeNull();
    expect(r.confirmed).toBe(false);
    expect(notifications.createMany).not.toHaveBeenCalled();
  });

  it('gives the score sheet each team confirmed lineup by team id', async () => {
    const { service } = setup();
    const map = await service.confirmedForGame('g1');
    expect([...map.get('t1')!]).toEqual(['m1']);
    expect(map.has('t2')).toBe(false);
  });
});
