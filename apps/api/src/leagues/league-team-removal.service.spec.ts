import { BadRequestException, ForbiddenException, NotFoundException } from '@nestjs/common';
jest.mock('../prisma/prisma.service', () => ({ PrismaService: class {} }));
jest.mock('./leagues.service', () => ({ LeaguesService: class {} }));

import { LeagueTeamRemovalService } from './league-team-removal.service';

function setup(opts: { team?: unknown; activeReg?: boolean; accounts?: number; isManager?: boolean } = {}) {
  const prisma: any = {
    team: {
      findFirst: jest.fn(async () => (opts.team === undefined ? { id: 't1', name: 'Eagles' } : opts.team)),
      update: jest.fn(async () => ({})),
      delete: jest.fn(async () => ({})),
    },
    leagueRegistration: { findFirst: jest.fn(async () => (opts.activeReg ? { id: 'r1' } : null)) },
    teamMember: { count: jest.fn(async () => opts.accounts ?? 0) },
    teamGame: { updateMany: jest.fn(async () => ({})) },
    $transaction: jest.fn(async (ops: unknown[]) => ops),
  };
  const leagues = {
    assertUserIsLeagueManager: jest.fn(async () => {
      if (opts.isManager === false) throw new ForbiddenException('no');
    }),
  };
  return { service: new LeagueTeamRemovalService(prisma, leagues as never), prisma };
}

describe('LeagueTeamRemovalService', () => {
  it('takes a team out of the league and keeps its games with the team', async () => {
    const { service, prisma } = setup();
    expect(await service.remove('boss', 'l1', 't1', false)).toMatchObject({ removed: true, deleted: false });
    expect(prisma.team.update).toHaveBeenCalledWith({ where: { id: 't1' }, data: { leagueId: null } });
    expect(prisma.teamGame.updateMany).toHaveBeenCalledWith({ where: { leagueId: 'l1', teamId: 't1' }, data: { leagueId: null } });
    expect(prisma.teamGame.updateMany).toHaveBeenCalledWith({ where: { leagueId: 'l1', opponentTeamId: 't1' }, data: { opponentTeamId: null } });
    expect(prisma.team.delete).not.toHaveBeenCalled();
  });

  it('deletes a team that has no players with accounts', async () => {
    const { service, prisma } = setup();
    expect(await service.remove('boss', 'l1', 't1', true)).toMatchObject({ deleted: true });
    expect(prisma.team.delete).toHaveBeenCalledWith({ where: { id: 't1' } });
  });

  it('refuses to delete a team with account players', async () => {
    const { service, prisma } = setup({ accounts: 2 });
    await expect(service.remove('boss', 'l1', 't1', true)).rejects.toBeInstanceOf(BadRequestException);
    expect(prisma.team.delete).not.toHaveBeenCalled();
  });

  it('refuses while the registration is active', async () => {
    const { service, prisma } = setup({ activeReg: true });
    await expect(service.remove('boss', 'l1', 't1', false)).rejects.toThrow(/Cancel the registration/);
    expect(prisma.team.update).not.toHaveBeenCalled();
  });

  it('only for league managers and teams in the league', async () => {
    await expect(setup({ isManager: false }).service.remove('x', 'l1', 't1', false)).rejects.toBeInstanceOf(ForbiddenException);
    await expect(setup({ team: null }).service.remove('boss', 'l1', 't9', false)).rejects.toBeInstanceOf(NotFoundException);
  });
});
