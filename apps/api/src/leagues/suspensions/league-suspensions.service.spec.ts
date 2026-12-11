import { BadRequestException, NotFoundException } from '@nestjs/common';
// The real classes pull in the generated Prisma client, which Jest cannot load.
jest.mock('../../prisma/prisma.service', () => ({ PrismaService: class {} }));
jest.mock('../leagues.service', () => ({ LeaguesService: class {} }));
jest.mock('../../modules/suspensions/suspension-lookup.service', () => ({ SuspensionLookupService: class {} }));

import { LeagueSuspensionsService } from './league-suspensions.service';

function setup(opts: { member?: unknown; found?: boolean } = {}) {
  const prisma = {
    teamMember: { findFirst: jest.fn(async () => (opts.member === undefined ? { id: 'm1' } : opts.member)) },
    leagueSuspension: {
      create: jest.fn(async ({ data }: any) => ({ id: 's1', ...data })),
      findFirst: jest.fn(async () => (opts.found === false ? null : { id: 's1' })),
      findMany: jest.fn(async () => [
        {
          id: 's1', leagueId: 'l1', memberId: 'm1', reason: 'Fighting', startsOn: new Date(), games: 3, endsOn: null, liftedAt: null, createdAt: new Date(),
          member: { displayName: 'Sam Lee', teamId: 't1', team: { name: 'Hawks' } },
        },
      ]),
      update: jest.fn(async ({ data }: any) => ({ id: 's1', ...data })),
      delete: jest.fn(async () => ({})),
    },
  };
  const leagues = { assertUserIsLeagueManager: jest.fn(async () => undefined) };
  const lookup = { describe: jest.fn(async () => ({ state: 'ACTIVE', gamesLeft: 2, gamesServed: 1 })) };
  return { service: new LeagueSuspensionsService(prisma as never, leagues as never, lookup as never), prisma, leagues, lookup };
}

const dto = { memberId: 'm1', reason: 'Fighting' };

describe('LeagueSuspensionsService', () => {
  it('only a league manager can list, add, lift or delete', async () => {
    const { service, leagues, prisma } = setup();
    leagues.assertUserIsLeagueManager.mockRejectedValue(new Error('nope'));

    await expect(service.list('u', 'l1')).rejects.toThrow('nope');
    await expect(service.create('u', 'l1', dto)).rejects.toThrow('nope');
    await expect(service.lift('u', 'l1', 's1')).rejects.toThrow('nope');
    await expect(service.remove('u', 'l1', 's1')).rejects.toThrow('nope');
    expect(prisma.leagueSuspension.create).not.toHaveBeenCalled();
  });

  it('lists with player, team and how many games are left', async () => {
    const { service } = setup();
    const [row] = await service.list('boss', 'l1');
    expect(row).toMatchObject({ playerName: 'Sam Lee', teamName: 'Hawks', state: 'ACTIVE', gamesLeft: 2, gamesServed: 1 });
    expect(row).not.toHaveProperty('member');
  });

  it('adds a suspension counted in games, started by the manager', async () => {
    const { service, prisma } = setup();
    await service.create('boss', 'l1', { ...dto, games: 3 });
    expect(prisma.leagueSuspension.create.mock.calls[0]).toEqual([{ data: expect.objectContaining({ leagueId: 'l1', memberId: 'm1', games: 3, endsOn: null, issuedById: 'boss' }) }]);
  });

  it('reads an end date as that whole day in UTC', async () => {
    const { service, prisma } = setup();
    await service.create('boss', 'l1', { ...dto, endsOn: '2026-12-20' });
    expect((prisma.leagueSuspension.create.mock.calls[0] as any)[0].data.endsOn).toEqual(new Date('2026-12-20T00:00:00.000Z'));
  });

  it('refuses games and an end date together, and an end before the start', async () => {
    const { service, prisma } = setup();
    await expect(service.create('boss', 'l1', { ...dto, games: 2, endsOn: '2026-12-20' })).rejects.toBeInstanceOf(BadRequestException);
    await expect(service.create('boss', 'l1', { ...dto, startsOn: '2026-12-20', endsOn: '2026-12-10' })).rejects.toBeInstanceOf(BadRequestException);
    expect(prisma.leagueSuspension.create).not.toHaveBeenCalled();
  });

  it('only suspends a player who is on a team in this league', async () => {
    const { service, prisma } = setup({ member: null });
    await expect(service.create('boss', 'l1', dto)).rejects.toBeInstanceOf(NotFoundException);
    expect(prisma.teamMember.findFirst).toHaveBeenCalledWith(expect.objectContaining({ where: { id: 'm1', team: { leagueId: 'l1' } } }));
  });

  it('lifting keeps the record; deleting removes it; both stay inside the league', async () => {
    const ok = setup();
    await ok.service.lift('boss', 'l1', 's1');
    expect((ok.prisma.leagueSuspension.update.mock.calls[0] as any)[0].data.liftedAt).toBeInstanceOf(Date);
    await ok.service.remove('boss', 'l1', 's1');
    expect(ok.prisma.leagueSuspension.findFirst).toHaveBeenCalledWith(expect.objectContaining({ where: { id: 's1', leagueId: 'l1' } }));

    const other = setup({ found: false });
    await expect(other.service.remove('boss', 'l1', 'zzz')).rejects.toBeInstanceOf(NotFoundException);
    expect(other.prisma.leagueSuspension.delete).not.toHaveBeenCalled();
  });
});
