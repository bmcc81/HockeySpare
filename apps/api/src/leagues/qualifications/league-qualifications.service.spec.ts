import { BadRequestException, ConflictException, ForbiddenException, NotFoundException } from '@nestjs/common';
// The real classes pull in the generated Prisma client, which Jest cannot load.
jest.mock('../../prisma/prisma.service', () => ({ PrismaService: class {} }));
jest.mock('../leagues.service', () => ({ LeaguesService: class {} }));
jest.mock('../../modules/email/email.service', () => ({ EmailService: class {} }));
jest.mock('../../modules/notifications/notifications.service', () => ({ NotificationsService: class {} }));
jest.mock('../../generated/prisma/client', () => ({
  NotificationType: { LEAGUE_QUALIFICATION_EXPIRING: 'LEAGUE_QUALIFICATION_EXPIRING' },
}));

import { LeagueQualificationsService } from './league-qualifications.service';

const NOW = new Date('2026-12-11T15:00:00Z');
const at = (s: string) => new Date(`${s}T12:00:00Z`);

function setup(o: { isManager?: boolean; qualification?: any; due?: any[]; claim?: number; memberOk?: boolean; existing?: any } = {}) {
  const qualification = o.qualification === undefined ? { id: 'q1', leagueId: 'l1', name: 'Concussion course', appliesTo: 'PLAYER', required: true } : o.qualification;
  const prisma: any = {
    league: { findUnique: jest.fn(async () => ({ id: 'l1', name: 'Riverside' })) },
    leagueQualification: {
      findMany: jest.fn(async (args: any) =>
        [qualification, { id: 'q2', leagueId: 'l1', name: 'Referee L1', appliesTo: 'OFFICIAL', required: false }]
          .filter(Boolean)
          .filter((q: any) => !args?.where?.appliesTo || q.appliesTo === args.where.appliesTo),
      ),
      findFirst: jest.fn(async () => qualification),
      create: jest.fn(async ({ data }: any) => ({ id: 'qn', ...data })),
      update: jest.fn(async ({ data }: any) => ({ ...qualification, ...data })),
      delete: jest.fn(async () => ({})),
    },
    team: {
      findMany: jest.fn(async () => [{ id: 't1', name: 'Eagles', members: [{ id: 'm1', displayName: 'Ann', position: 'C' }, { id: 'm2', displayName: 'Bob', position: null }] }]),
    },
    leagueOfficial: {
      findMany: jest.fn(async () => [{ id: 'o1', name: 'Ref Rick', email: 'rick@x.com', kind: 'Referee' }]),
      findFirst: jest.fn(async () => ({ id: 'o1' })),
      create: jest.fn(async ({ data }: any) => ({ id: 'on', ...data })),
      delete: jest.fn(async () => ({})),
    },
    teamMember: {
      findFirst: jest.fn(async () => (o.memberOk === false ? null : { id: 'm1' })),
      findMany: jest.fn(async () => [{ id: 'm1' }]),
    },
    leagueQualificationRecord: {
      findMany: jest.fn(async (args: any) => (args?.where?.reminderSentAt === null ? o.due ?? [] : [
        { id: 'r1', qualificationId: 'q1', memberId: 'm1', officialId: null, grantedOn: at('2025-01-01'), expiresOn: at('2026-12-20'), note: 'cert #1' },
        { id: 'r2', qualificationId: 'q2', memberId: null, officialId: 'o1', grantedOn: null, expiresOn: at('2026-11-01'), note: null },
      ])),
      findFirst: jest.fn(async () => o.existing ?? null),
      create: jest.fn(async ({ data }: any) => ({ id: 'rn', ...data })),
      update: jest.fn(async ({ data }: any) => ({ id: 'r1', ...data })),
      updateMany: jest.fn(async () => ({ count: o.claim ?? 1 })),
      delete: jest.fn(async () => ({})),
    },
  };
  const leagues = {
    assertUserIsLeagueManager: jest.fn(async () => {
      if (o.isManager === false) throw new ForbiddenException('no');
    }),
  };
  const notifications = { createMany: jest.fn(async (_rows: any[]) => []) };
  const email = { sendMail: jest.fn(async (_mail: Record<string, any>) => undefined) };
  const service = new LeagueQualificationsService(prisma, leagues as never, notifications as never, email as never);
  return { service, prisma, notifications, email };
}

describe('overview', () => {
  it('shows each person against the qualifications that apply to them and counts the problems', async () => {
    const { service } = setup();
    const r = await service.overview('boss', 'l1', NOW);
    const ann = r.teams[0].players[0];
    const bob = r.teams[0].players[1];
    expect(ann.cells).toEqual([expect.objectContaining({ qualificationId: 'q1', state: 'EXPIRING', expiresOn: '2026-12-20', note: 'cert #1' })]);
    expect(bob.cells).toEqual([expect.objectContaining({ state: 'MISSING', recordId: null })]);
    expect(r.officials[0].cells).toEqual([expect.objectContaining({ qualificationId: 'q2', state: 'EXPIRED' })]);
    expect(r.counts).toEqual({ expiring: 1, expired: 1, missingRequired: 1 }); // Bob lacks the required one
  });

  it('is for league managers only', async () => {
    await expect(setup({ isManager: false }).service.overview('x', 'l1')).rejects.toBeInstanceOf(ForbiddenException);
  });
});

describe('qualifications and officials', () => {
  it('refuses a duplicate name', async () => {
    const { service } = setup();
    await expect(service.createQualification('boss', 'l1', { name: 'concussion course', appliesTo: 'PLAYER' })).rejects.toBeInstanceOf(ConflictException);
  });

  it('creates one', async () => {
    const { service, prisma } = setup();
    prisma.leagueQualification.findFirst.mockResolvedValueOnce(null);
    const q = await service.createQualification('boss', 'l1', { name: ' Referee L2 ', appliesTo: 'OFFICIAL', required: true });
    expect(q).toMatchObject({ name: 'Referee L2', appliesTo: 'OFFICIAL', required: true });
  });

  it('adds an official with a lower-cased email', async () => {
    const { service, prisma } = setup();
    await service.createOfficial('boss', 'l1', { name: 'Rick', email: 'Rick@X.com', kind: 'Referee' });
    expect(prisma.leagueOfficial.create).toHaveBeenCalledWith({ data: { leagueId: 'l1', name: 'Rick', email: 'rick@x.com', kind: 'Referee' } });
  });
});

describe('setRecord', () => {
  it('records a player qualification', async () => {
    const { service, prisma } = setup();
    const r = await service.setRecord('boss', 'l1', 'q1', { memberId: 'm1', grantedOn: '2026-12-01', expiresOn: '2027-12-01', note: ' ok ' });
    expect(prisma.leagueQualificationRecord.create).toHaveBeenCalledWith({
      data: expect.objectContaining({ memberId: 'm1', grantedOn: at('2026-12-01'), expiresOn: at('2027-12-01'), note: 'ok', recordedById: 'boss' }),
    });
    expect(r.id).toBe('rn');
  });

  it('a new expiry date earns a new reminder, the same date does not', async () => {
    const existing = { id: 'r1', expiresOn: at('2027-01-01'), reminderSentAt: NOW };
    const a = setup({ existing });
    await a.service.setRecord('boss', 'l1', 'q1', { memberId: 'm1', expiresOn: '2028-01-01' });
    expect(a.prisma.leagueQualificationRecord.update.mock.calls[0][0].data.reminderSentAt).toBeNull();

    const b = setup({ existing });
    await b.service.setRecord('boss', 'l1', 'q1', { memberId: 'm1', expiresOn: '2027-01-01', note: 'x' });
    expect(b.prisma.leagueQualificationRecord.update.mock.calls[0][0].data.reminderSentAt).toEqual(NOW);
  });

  it('checks the input', async () => {
    const { service } = setup();
    await expect(service.setRecord('boss', 'l1', 'q1', {})).rejects.toBeInstanceOf(BadRequestException);
    await expect(service.setRecord('boss', 'l1', 'q1', { memberId: 'm1', officialId: 'o1' })).rejects.toBeInstanceOf(BadRequestException);
    await expect(service.setRecord('boss', 'l1', 'q1', { officialId: 'o1' })).rejects.toThrow(/for players/);
    await expect(service.setRecord('boss', 'l1', 'q1', { memberId: 'm1', expiresOn: 'soon' })).rejects.toBeInstanceOf(BadRequestException);
    await expect(service.setRecord('boss', 'l1', 'q1', { memberId: 'm1', grantedOn: '2027-02-01', expiresOn: '2027-01-01' })).rejects.toThrow(/before/);
    await expect(setup({ memberOk: false }).service.setRecord('boss', 'l1', 'q1', { memberId: 'm9' })).rejects.toBeInstanceOf(NotFoundException);
    await expect(setup({ qualification: null }).service.setRecord('boss', 'l1', 'q9', { memberId: 'm1' })).rejects.toBeInstanceOf(NotFoundException);
  });
});

describe('mine', () => {
  it('lists every player qualification, held or not', async () => {
    const { service } = setup();
    const r = await service.mine('u1', 'l1', NOW);
    expect(r.onRoster).toBe(true);
    expect(r.items).toEqual([expect.objectContaining({ name: 'Concussion course', required: true, state: 'EXPIRING', expiresOn: '2026-12-20' })]);
  });

  it('says so when the user is not on a team in the league', async () => {
    const { service, prisma } = setup();
    prisma.teamMember.findMany.mockResolvedValueOnce([]);
    expect(await service.mine('u1', 'l1', NOW)).toMatchObject({ onRoster: false, items: [] });
  });
});

describe('sendExpiryReminders', () => {
  const dueRecord = (over: Record<string, any> = {}) => ({
    id: 'r1',
    leagueId: 'l1',
    expiresOn: at('2026-12-20'),
    qualification: { name: 'Concussion course' },
    league: { name: 'Riverside' },
    member: { userId: 'u1', email: 'ann@x.com', notifyByApp: true, notifyByEmail: true, isActive: true },
    official: null,
    ...over,
  });

  it('notifies a player in the app and by email when they opted in', async () => {
    const { service, notifications, email } = setup({ due: [dueRecord()] });
    expect(await service.sendExpiryReminders(NOW)).toBe(1);
    expect(notifications.createMany.mock.calls[0][0][0]).toMatchObject({ userId: 'u1', type: 'LEAGUE_QUALIFICATION_EXPIRING' });
    expect(email.sendMail.mock.calls[0][0]).toMatchObject({ to: 'ann@x.com' });
  });

  it('skips email for a player who did not opt in, and emails an official', async () => {
    const a = setup({ due: [dueRecord({ member: { userId: 'u1', email: 'ann@x.com', notifyByApp: true, notifyByEmail: false, isActive: true } })] });
    await a.service.sendExpiryReminders(NOW);
    expect(a.email.sendMail).not.toHaveBeenCalled();

    const b = setup({ due: [dueRecord({ member: null, official: { email: 'rick@x.com' } })] });
    await b.service.sendExpiryReminders(NOW);
    expect(b.notifications.createMany).not.toHaveBeenCalled();
    expect(b.email.sendMail.mock.calls[0][0]).toMatchObject({ to: 'rick@x.com' });
  });

  it('never sends twice: a lost claim sends nothing', async () => {
    const { service, notifications, email } = setup({ due: [dueRecord()], claim: 0 });
    expect(await service.sendExpiryReminders(NOW)).toBe(0);
    expect(notifications.createMany).not.toHaveBeenCalled();
    expect(email.sendMail).not.toHaveBeenCalled();
  });

  it('skips a player who left the roster', async () => {
    const { service, notifications } = setup({ due: [dueRecord({ member: { userId: 'u1', email: null, notifyByApp: true, notifyByEmail: false, isActive: false } })] });
    expect(await service.sendExpiryReminders(NOW)).toBe(0);
    expect(notifications.createMany).not.toHaveBeenCalled();
  });
});
