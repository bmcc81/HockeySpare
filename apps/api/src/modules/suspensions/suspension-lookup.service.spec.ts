// The real PrismaService pulls in the generated client, which Jest cannot load.
jest.mock('../../prisma/prisma.service', () => ({ PrismaService: class {} }));

import { SuspensionLookupService } from './suspension-lookup.service';

const NOW = new Date('2026-12-15T15:00:00Z');
const row = (id: string, memberId: string, extra: object = {}) => ({
  id,
  memberId,
  leagueId: 'l1',
  reason: 'Fighting',
  startsOn: new Date('2026-12-10T00:00:00Z'),
  games: null,
  endsOn: null,
  liftedAt: null,
  member: { teamId: 't1' },
  ...extra,
});

function setup(rows: unknown[], served = 0) {
  const prisma = {
    leagueSuspension: { findMany: jest.fn(async () => rows) },
    teamGame: { count: jest.fn(async () => served) },
  };
  return { service: new SuspensionLookupService(prisma as never), prisma };
}

describe('SuspensionLookupService', () => {
  it('does not query for nobody', async () => {
    const { service, prisma } = setup([]);
    expect((await service.activeFor([], NOW)).size).toBe(0);
    expect(prisma.leagueSuspension.findMany).not.toHaveBeenCalled();
  });

  it('only asks for suspensions that are not lifted and have started', async () => {
    const { service, prisma } = setup([]);
    await service.activeFor(['m1'], NOW);
    expect(prisma.leagueSuspension.findMany.mock.calls[0]).toEqual([expect.objectContaining({ where: { memberId: { in: ['m1'] }, liftedAt: null, startsOn: { lte: NOW } } })]);
  });

  it('returns the suspended members and leaves out the ones who have served their games', async () => {
    const { service } = setup([row('s1', 'm1'), row('s2', 'm2', { games: 2 })], 2); // m2 served 2 of 2
    const active = await service.activeFor(['m1', 'm2'], NOW);
    expect([...active.keys()]).toEqual(['m1']);
    expect(active.get('m1')).toMatchObject({ id: 's1', reason: 'Fighting' });
  });

  it('counts only the team\'s finalized games in this league since the start', async () => {
    const { service, prisma } = setup([row('s1', 'm1', { games: 3 })], 1);
    const active = await service.activeFor(['m1'], NOW);

    expect(active.get('m1')?.gamesLeft).toBe(2);
    expect(prisma.teamGame.count).toHaveBeenCalledWith({
      where: {
        leagueId: 'l1',
        startsAt: { gte: new Date('2026-12-10T00:00:00Z') },
        OR: [{ teamId: 't1' }, { opponentTeamId: 't1' }],
        gameScoreSheet: { is: { status: 'FINALIZED' } },
      },
    });
  });

  it('does not count games for a suspension that is not counted in games', async () => {
    const { service, prisma } = setup([row('s1', 'm1')]);
    await service.activeFor(['m1'], NOW);
    expect(prisma.teamGame.count).not.toHaveBeenCalled();
  });
});
