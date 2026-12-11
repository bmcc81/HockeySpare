import { NotFoundException } from '@nestjs/common';
// The real classes pull in the generated Prisma client, which Jest cannot load.
jest.mock('../../prisma/prisma.service', () => ({ PrismaService: class {} }));
jest.mock('../leagues.service', () => ({ LeaguesService: class {} }));
jest.mock('../../modules/notifications/notifications.service', () => ({ NotificationsService: class {} }));
jest.mock('../../modules/email/email.service', () => ({ EmailService: class {} }));
jest.mock('../../generated/prisma/client', () => ({ NotificationType: { LEAGUE_ANNOUNCEMENT: 'LEAGUE_ANNOUNCEMENT' } }));

import { LeagueAnnouncementsService } from './league-announcements.service';

function setup(opts: { found?: boolean; failEmailTo?: string } = {}) {
  const prisma = {
    league: { findUnique: jest.fn(async () => ({ name: 'Metro' })) },
    leagueAnnouncement: {
      create: jest.fn(async ({ data }: any) => ({ id: 'a1', ...data })),
      findFirst: jest.fn(async () => (opts.found === false ? null : { id: 'a1' })),
      findMany: jest.fn(async () => [
        { id: 'a1', leagueId: 'l1', title: 'T', body: 'B', pinned: true, createdAt: new Date(), author: { firstName: 'Sam', lastName: 'R' } },
        { id: 'a2', leagueId: 'l1', title: 'T2', body: 'B2', pinned: false, createdAt: new Date(), author: null },
      ]),
      update: jest.fn(async ({ data }: any) => ({ id: 'a1', ...data })),
      delete: jest.fn(async () => ({})),
    },
    leagueMember: {
      findMany: jest.fn(async () => [
        { userId: 'boss', user: { email: 'Boss@x.com' } },
        { userId: 'u1', user: { email: 'u1@x.com' } },
      ]),
    },
    teamMember: {
      findMany: jest.fn(async () => [
        { userId: 'u1', email: null, user: { email: 'U1@x.com' } }, // same person as a league member
        { userId: 'u2', email: null, user: { email: 'u2@x.com' } },
        { userId: null, email: 'invited@x.com', user: null }, // invited, no account yet
        { userId: null, email: null, user: null },
      ]),
    },
    user: { findUnique: jest.fn(async () => ({ email: 'boss@x.com' })) },
  };
  const leagues = { getById: jest.fn(async () => ({})), assertUserIsLeagueManager: jest.fn(async () => undefined) };
  const notifications = { createMany: jest.fn(async () => []) };
  const email = {
    sendMail: jest.fn(async ({ to }: { to: string }) => {
      if (to === opts.failEmailTo) throw new Error('bounce');
    }),
  };
  const service = new LeagueAnnouncementsService(prisma as never, leagues as never, notifications as never, email as never);
  return { service, prisma, leagues, notifications, email };
}

const dto = { title: 'Playoffs', body: 'Starts <b>Friday</b>' };

describe('LeagueAnnouncementsService', () => {
  it('finds each person once, and never the author', async () => {
    const { service } = setup();
    const r = await service.recipients('l1', 'boss');

    expect(r.userIds.sort()).toEqual(['u1', 'u2']);
    expect(r.emails.sort()).toEqual(['invited@x.com', 'u1@x.com', 'u2@x.com']);
  });

  it('only a league manager can post', async () => {
    const { service, leagues, prisma } = setup();
    leagues.assertUserIsLeagueManager.mockRejectedValueOnce(new Error('nope'));

    await expect(service.create('u1', 'l1', dto)).rejects.toThrow('nope');
    expect(prisma.leagueAnnouncement.create).not.toHaveBeenCalled();
  });

  it('notifies by app by default and sends no email', async () => {
    const { service, notifications, email } = setup();
    const r = await service.create('boss', 'l1', dto);

    expect(r.sent).toEqual({ app: 2, email: 0 });
    expect(notifications.createMany).toHaveBeenCalledTimes(1);
    const first = (notifications.createMany.mock.calls[0] as any)[0][0];
    expect(first).toMatchObject({ type: 'LEAGUE_ANNOUNCEMENT', title: 'Metro: Playoffs', link: '/leagues/l1' });
    expect(email.sendMail).not.toHaveBeenCalled();
  });

  it('sends email when asked, escapes the html, and keeps going past a bad address', async () => {
    const { service, email } = setup({ failEmailTo: 'u1@x.com' });
    const r = await service.create('boss', 'l1', { ...dto, notifyByApp: false, notifyByEmail: true });

    expect(r.sent).toEqual({ app: 0, email: 2 }); // 3 addresses, 1 bounced
    const html = (email.sendMail.mock.calls[0] as any)[0].html as string;
    expect(html).toContain('&lt;b&gt;Friday&lt;/b&gt;');
    expect(html).not.toContain('<b>Friday');
  });

  it('sends nothing when both channels are off', async () => {
    const { service, notifications, email, prisma } = setup();
    const r = await service.create('boss', 'l1', { ...dto, notifyByApp: false, notifyByEmail: false });

    expect(r.sent).toEqual({ app: 0, email: 0 });
    expect(notifications.createMany).not.toHaveBeenCalled();
    expect(email.sendMail).not.toHaveBeenCalled();
    expect(prisma.leagueAnnouncement.create).toHaveBeenCalled();
  });

  it('lists with the author name, and checks the user can see the league', async () => {
    const { service, leagues } = setup();
    const rows = await service.list('u1', 'l1');

    expect(leagues.getById).toHaveBeenCalledWith('u1', 'l1');
    expect(rows.map((r) => r.authorName)).toEqual(['Sam R', null]);
    expect(JSON.stringify(rows)).not.toContain('author"');
  });

  it('pins and deletes only within the same league', async () => {
    const ok = setup();
    await ok.service.setPinned('boss', 'l1', 'a1', true);
    expect(ok.prisma.leagueAnnouncement.update).toHaveBeenCalledWith({ where: { id: 'a1' }, data: { pinned: true } });
    await ok.service.remove('boss', 'l1', 'a1');
    expect(ok.prisma.leagueAnnouncement.findFirst).toHaveBeenCalledWith(expect.objectContaining({ where: { id: 'a1', leagueId: 'l1' } }));

    const other = setup({ found: false });
    await expect(other.service.remove('boss', 'l1', 'zzz')).rejects.toBeInstanceOf(NotFoundException);
    expect(other.prisma.leagueAnnouncement.delete).not.toHaveBeenCalled();
  });
});
