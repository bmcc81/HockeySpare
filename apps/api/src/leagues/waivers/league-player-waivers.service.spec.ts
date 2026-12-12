import { BadRequestException, ForbiddenException } from '@nestjs/common';
// The real classes pull in the generated Prisma client, which Jest cannot load.
jest.mock('../../prisma/prisma.service', () => ({ PrismaService: class {} }));
jest.mock('../leagues.service', () => ({ LeaguesService: class {} }));
jest.mock('../../modules/email/email.service', () => ({ EmailService: class {} }));
jest.mock('../../modules/notifications/notifications.service', () => ({ NotificationsService: class {} }));
jest.mock('../../generated/prisma/client', () => ({ NotificationType: { LEAGUE_WAIVER_REQUEST: 'LEAGUE_WAIVER_REQUEST' } }));

import { LeaguePlayerWaiversService } from './league-player-waivers.service';

const dto = { waiverAccepted: true, emergencyName: 'Pat', emergencyPhone: '514-555-0101' };

function setup(opts: { waiverText?: string; memberships?: unknown[]; mine?: unknown; isManager?: boolean } = {}) {
  const prisma: any = {
    league: {
      findUnique: jest.fn(async () => ({
        id: 'l1',
        name: 'Riverside',
        registrationSettings: { waiverText: opts.waiverText ?? 'I agree.' },
      })),
    },
    teamMember: {
      findMany: jest.fn(async () => opts.memberships ?? [{ displayName: 'Sam Skater', team: { id: 't1', name: 'Eagles' } }]),
    },
    team: { findMany: jest.fn(async () => []) },
    leaguePlayerWaiver: {
      findUnique: jest.fn(async () => opts.mine ?? null),
      findMany: jest.fn(async () => []),
      upsert: jest.fn(async () => ({})),
    },
  };
  const leagues = {
    assertUserIsLeagueManager: jest.fn(async () => {
      if (opts.isManager === false) throw new ForbiddenException('no');
    }),
  };
  const notifications = { createMany: jest.fn(async (_rows: any[]) => []) };
  const email = { sendMail: jest.fn(async (_mail: Record<string, any>) => undefined) };
  const service = new LeaguePlayerWaiversService(prisma, leagues as never, notifications as never, email as never);
  return { service, prisma, leagues, notifications, email };
}

describe('LeaguePlayerWaiversService.accept', () => {
  it('saves the waiver text, the date and the emergency contact for a player on a league team', async () => {
    const { service, prisma } = setup();
    await service.accept('u1', 'l1', dto);
    const args = prisma.leaguePlayerWaiver.upsert.mock.calls[0][0];
    expect(args.where).toEqual({ leagueId_userId: { leagueId: 'l1', userId: 'u1' } });
    expect(args.create).toMatchObject({
      leagueId: 'l1',
      userId: 'u1',
      displayName: 'Sam Skater',
      waiverText: 'I agree.',
      emergencyName: 'Pat',
      emergencyPhone: '514-555-0101',
    });
    expect(args.create.acceptedAt).toBeInstanceOf(Date);
    expect(args.update.waiverText).toBe('I agree.'); // accepting again replaces the old text
  });

  it('refuses someone who is not on a team in the league', async () => {
    const { service, prisma } = setup({ memberships: [] });
    await expect(service.accept('u1', 'l1', dto)).rejects.toThrow(ForbiddenException);
    expect(prisma.leaguePlayerWaiver.upsert).not.toHaveBeenCalled();
  });

  it('refuses when the league has no waiver text', async () => {
    const { service } = setup({ waiverText: '  ' });
    await expect(service.accept('u1', 'l1', dto)).rejects.toThrow(BadRequestException);
  });
});

describe('LeaguePlayerWaiversService.offer', () => {
  it('says whether the player is on a league team and what they gave', async () => {
    const mine = {
      acceptedAt: new Date('2026-12-11T00:00:00Z'),
      emergencyName: 'Pat',
      emergencyPhone: '1',
      waiverText: 'old text',
    };
    const { service } = setup({ mine });
    const o = await service.offer('u1', 'l1');
    expect(o).toMatchObject({ onRoster: true, teams: ['Eagles'], waiverText: 'I agree.' });
    expect(o.accepted).toMatchObject({ emergencyName: 'Pat', waiverChanged: true });
  });

  it('is not on the roster when there is no membership, and has nothing accepted yet', async () => {
    const { service } = setup({ memberships: [] });
    expect(await service.offer('u1', 'l1')).toMatchObject({ onRoster: false, accepted: null });
  });
});

describe('LeaguePlayerWaiversService.list', () => {
  it('only league managers see it', async () => {
    const { service } = setup({ isManager: false });
    await expect(service.list('x', 'l1')).rejects.toThrow(ForbiddenException);
  });

  it('counts a player on two teams once', async () => {
    const { service, prisma } = setup();
    const ann = { displayName: 'Ann', position: null, role: 'PLAYER', userId: 'u1', email: null };
    prisma.team.findMany.mockResolvedValue([
      { id: 't1', name: 'Eagles', members: [{ id: 'm1', ...ann }] },
      { id: 't2', name: 'Blades', members: [{ id: 'm2', ...ann }, { id: 'm3', displayName: 'Bob', position: null, role: 'PLAYER', userId: 'u2', email: null }] },
    ]);
    prisma.leaguePlayerWaiver.findMany.mockResolvedValue([
      { userId: 'u1', acceptedAt: new Date('2026-12-11T00:00:00Z'), waiverText: 'I agree.', emergencyName: 'Pat', emergencyPhone: '1' },
    ]);
    const result = await service.list('boss', 'l1');
    expect(result).toMatchObject({ confirmed: 1, missing: 1, noAccount: 0 });
    // Each team's roster still shows the player on its own row.
    expect(result.teams.map((t) => t.players.length)).toEqual([1, 2]);
  });

  it('shows each player as confirmed, missing, or without an account', async () => {
    const { service, prisma } = setup();
    prisma.team.findMany.mockResolvedValue([
      {
        id: 't1',
        name: 'Eagles',
        members: [
          { id: 'm1', displayName: 'Ann', position: 'GOALIE', role: 'PLAYER', userId: 'u1', email: null },
          { id: 'm2', displayName: 'Bob', position: null, role: 'PLAYER', userId: 'u2', email: null },
          { id: 'm3', displayName: 'Cy', position: null, role: 'PLAYER', userId: null, email: null },
        ],
      },
    ]);
    prisma.leaguePlayerWaiver.findMany.mockResolvedValue([
      { userId: 'u1', acceptedAt: new Date('2026-12-11T00:00:00Z'), waiverText: 'I agree.', emergencyName: 'Pat', emergencyPhone: '1' },
    ]);
    const result = await service.list('boss', 'l1');
    expect(result).toMatchObject({ confirmed: 1, missing: 1, noAccount: 1, hasWaiver: true });
    expect(result.teams[0].players.map((p) => p.status)).toEqual(['CONFIRMED', 'MISSING', 'NO_ACCOUNT']);
    expect(result.teams[0].players[0]).toMatchObject({ emergencyName: 'Pat', waiverChanged: false });
    expect(result.teams[0].players[1].emergencyName).toBeNull();
  });
});

describe('LeaguePlayerWaiversService.remind', () => {
  const members = [
    { userId: 'u1', email: 'a@x.com', notifyByEmail: true, team: { name: 'Eagles' } },
    { userId: 'u2', email: 'b@x.com', notifyByEmail: false, team: { name: 'Eagles' } },
    { userId: 'u2', email: 'b@x.com', notifyByEmail: false, team: { name: 'Blades' } },
    { userId: 'u3', email: 'c@x.com', notifyByEmail: true, team: { name: 'Eagles' } },
    { userId: null, email: 'd@x.com', notifyByEmail: true, team: { name: 'Eagles' } },
  ];

  it('asks only players who have not confirmed, once each, and emails the ones who want email', async () => {
    const t = setup({ memberships: members });
    t.prisma.leaguePlayerWaiver.findMany.mockResolvedValue([{ userId: 'u3' }]);
    const result = await t.service.remind('boss', 'l1');

    const rows = t.notifications.createMany.mock.calls[0][0];
    expect(rows.map((r) => r.userId).sort()).toEqual(['u1', 'u2']);
    expect(rows[0]).toMatchObject({ type: 'LEAGUE_WAIVER_REQUEST', link: '/leagues/l1/player-waiver' });
    expect(t.email.sendMail).toHaveBeenCalledTimes(1);
    expect(t.email.sendMail.mock.calls[0][0]).toMatchObject({ to: 'a@x.com' });
    expect(result).toEqual({ notified: 2, emailed: 1, noAccount: 1 });
  });

  it('only league managers, and only once there is a waiver', async () => {
    const stranger = setup({ isManager: false });
    await expect(stranger.service.remind('x', 'l1')).rejects.toThrow(ForbiddenException);
    const empty = setup({ waiverText: '' });
    await expect(empty.service.remind('boss', 'l1')).rejects.toThrow(BadRequestException);
  });
});
