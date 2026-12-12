import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
} from '@nestjs/common';
// The real classes pull in the generated Prisma client, which Jest cannot load.
jest.mock('../../prisma/prisma.service', () => ({ PrismaService: class {} }));
jest.mock('../leagues.service', () => ({ LeaguesService: class {} }));
jest.mock('../../modules/stripe/stripe.service', () => ({ StripeService: class {} }));
jest.mock('../../modules/email/email.service', () => ({ EmailService: class {} }));
jest.mock('../../modules/notifications/notifications.service', () => ({ NotificationsService: class {} }));
jest.mock('../../generated/prisma/client', () => ({ NotificationType: { LEAGUE_PAYMENT_DUE: 'LEAGUE_PAYMENT_DUE' } }));
jest.mock('../../common/is-app-admin', () => ({ isAppAdmin: jest.fn(async () => false) }));

import { LeagueRegistrationsService } from './league-registrations.service';

const settingsRow = {
  isOpen: true,
  seasonFeeCents: 100000,
  depositCents: 20000,
  instalment1Cents: null,
  instalment1DueAt: new Date('2027-01-15T12:00:00Z'),
  instalment2DueAt: new Date('2027-02-15T12:00:00Z'),
  waiverText: 'I agree.',
  teamLimit: null as number | null,
};

const dto = {
  teamId: 't1',
  contactName: 'Cam Captain',
  contactEmail: 'cam@example.com',
  contactPhone: '514-555-0100',
  contactPosition: 'Defense',
  emergencyName: 'Pat',
  emergencyPhone: '514-555-0101',
  waiverAccepted: true,
};

function setup(
  opts: {
    league?: Record<string, unknown> | null;
    team?: Record<string, unknown> | null;
    isManager?: boolean;
    existing?: unknown;
    teamCount?: number;
    code?: unknown;
    codeUseCount?: number;
    payment?: Record<string, unknown> | null;
  } = {},
) {
  const league =
    opts.league === undefined
      ? {
          id: 'l1',
          name: 'Riverside',
          stripeAccountId: 'acct_1',
          stripePayoutsEnabled: true,
          registrationSettings: settingsRow,
        }
      : opts.league;
  const prisma: any = {
    league: { findUnique: jest.fn(async () => league) },
    team: {
      findUnique: jest.fn(async () =>
        opts.team === undefined ? { id: 't1', name: 'Eagles', leagueId: null } : opts.team,
      ),
      findMany: jest.fn(async () => [{ id: 't1', name: 'Eagles' }]),
      count: jest.fn(async () => opts.teamCount ?? 0),
      updateMany: jest.fn(async () => ({ count: 1 })),
    },
    teamMember: {
      findFirst: jest.fn(async () => (opts.isManager === false ? null : { id: 'm1' })),
      findMany: jest.fn(async () => [{ userId: 'cap2' }]),
    },
    leagueDiscountCode: {
      findUnique: jest.fn(async () => opts.code ?? null),
      updateMany: jest.fn(async () => ({ count: opts.codeUseCount ?? 1 })),
    },
    leagueRegistration: {
      findFirst: jest.fn(async () => opts.existing ?? null),
      findMany: jest.fn(async () => []),
      findUnique: jest.fn(async () => null),
      updateMany: jest.fn(async () => ({ count: 1 })),
      findUniqueOrThrow: jest.fn(async () => registrationRow()),
      create: jest.fn(async ({ data }: any) => ({
        ...registrationRow(),
        ...data,
        payments: data.payments.create.map((p: any, i: number) => ({
          id: `p${i}`,
          status: 'DUE',
          paidAt: null,
          paidMethod: null,
          ...p,
        })),
      })),
      update: jest.fn(async () => ({})),
    },
    leagueRegistrationPayment: {
      findUnique: jest.fn(async () => opts.payment ?? null),
      findMany: jest.fn(async () => []),
      findUniqueOrThrow: jest.fn(async () => ({
        status: 'PAID',
        registrationId: 'r1',
        kind: 'DEPOSIT',
        leagueId: 'l1',
        registrationId2: 'r1',
        registration: { status: 'PENDING', teamId: 't1' },
      })),
      updateMany: jest.fn(async () => ({ count: 1 })),
      update: jest.fn(async () => ({})),
    },
  };
  prisma.$transaction = jest.fn(async (fn: any) => fn(prisma));
  const leagues = {
    assertUserIsLeagueManager: jest.fn(async () => {
      throw new ForbiddenException('not a league manager');
    }),
  };
  const sessions = {
    create: jest.fn(async () => ({ id: 'cs_1', url: 'https://stripe/pay' })),
    retrieve: jest.fn(async () => ({ id: 'cs_1', payment_status: 'paid', payment_intent: 'pi_1' })),
  };
  const refunds = { create: jest.fn(async () => ({ id: 're_1' })) };
  const stripe = { getClient: jest.fn(() => ({ checkout: { sessions }, refunds })) };
  const notifications = { createMany: jest.fn(async (_rows: unknown[]) => []) };
  const email = { sendMail: jest.fn(async (_mail: Record<string, any>) => undefined) };
  const service = new LeagueRegistrationsService(
    prisma,
    leagues as never,
    stripe as never,
    notifications as never,
    email as never,
  );
  return { service, prisma, leagues, sessions, refunds, notifications, email };
}

function registrationRow() {
  return {
    id: 'r1',
    leagueId: 'l1',
    teamId: 't1',
    createdById: 'cap',
    teamName: 'Eagles',
    contactName: 'Cam Captain',
    contactEmail: 'cam@example.com',
    contactPhone: '1',
    contactPosition: null,
    emergencyName: 'Pat',
    emergencyPhone: '2',
    waiverAcceptedAt: new Date('2026-12-11T00:00:00Z'),
    discountCode: null,
    seasonFeeCents: 100000,
    discountCents: 0,
    totalCents: 100000,
    status: 'PENDING',
    canceledAt: null,
    createdAt: new Date('2026-12-11T00:00:00Z'),
    payments: [],
  };
}

describe('LeagueRegistrationsService.create', () => {
  it('refuses when sign-up is closed or Stripe cannot take payments', async () => {
    const closed = setup({
      league: { id: 'l1', stripeAccountId: 'a', stripePayoutsEnabled: true, registrationSettings: { ...settingsRow, isOpen: false } },
    });
    await expect(closed.service.create('cap', 'l1', dto)).rejects.toThrow(/closed/);

    const notReady = setup({
      league: { id: 'l1', stripeAccountId: 'a', stripePayoutsEnabled: false, registrationSettings: settingsRow },
    });
    await expect(notReady.service.create('cap', 'l1', dto)).rejects.toThrow(/closed/);
  });

  it('only a captain or general manager of the team can register it', async () => {
    const { service, prisma } = setup({ isManager: false });
    await expect(service.create('someone', 'l1', dto)).rejects.toThrow(ForbiddenException);
    expect(prisma.leagueRegistration.create).not.toHaveBeenCalled();
  });

  it('refuses a team that is in a league already, or already registered', async () => {
    const inThis = setup({ team: { id: 't1', name: 'Eagles', leagueId: 'l1' } });
    await expect(inThis.service.create('cap', 'l1', dto)).rejects.toThrow(/already in the league/);

    const inOther = setup({ team: { id: 't1', name: 'Eagles', leagueId: 'other' } });
    await expect(inOther.service.create('cap', 'l1', dto)).rejects.toThrow(/another league/);

    const again = setup({ existing: { id: 'r0' } });
    await expect(again.service.create('cap', 'l1', dto)).rejects.toThrow(ConflictException);
  });

  it('refuses when the league has reached its team limit', async () => {
    const { service } = setup({
      league: { id: 'l1', stripeAccountId: 'a', stripePayoutsEnabled: true, registrationSettings: { ...settingsRow, teamLimit: 8 } },
      teamCount: 8,
    });
    await expect(service.create('cap', 'l1', dto)).rejects.toThrow(/full/);
  });

  it('saves the registration and the deposit and two instalments, pending until the deposit is paid', async () => {
    const { service, prisma } = setup();
    const view = await service.create('cap', 'l1', dto);

    const data = prisma.leagueRegistration.create.mock.calls[0][0].data;
    expect(data).toMatchObject({
      leagueId: 'l1',
      teamId: 't1',
      createdById: 'cap',
      teamName: 'Eagles',
      waiverText: 'I agree.',
      seasonFeeCents: 100000,
      discountCents: 0,
      totalCents: 100000,
      status: 'PENDING',
    });
    expect(data.waiverAcceptedAt).toBeInstanceOf(Date);
    expect(data.payments.create.map((p: any) => [p.kind, p.amountCents])).toEqual([
      ['DEPOSIT', 20000],
      ['INSTALMENT_1', 40000],
      ['INSTALMENT_2', 40000],
    ]);
    expect(prisma.team.updateMany).not.toHaveBeenCalled(); // not in the league until the deposit is paid
    expect(view.payments).toHaveLength(3);
    expect(view.paidCents).toBe(0);
  });

  it('applies a code before the plan is worked out and counts its use', async () => {
    const { service, prisma } = setup({
      code: { id: 'c1', code: 'EARLY10', percentOff: 10, amountOffCents: null, expiresAt: null, maxUses: 5, usedCount: 0, active: true },
    });
    await service.create('cap', 'l1', { ...dto, code: ' early10 ' });

    const data = prisma.leagueRegistration.create.mock.calls[0][0].data;
    expect(data).toMatchObject({ discountCode: 'EARLY10', discountCents: 10000, totalCents: 90000 });
    expect(data.payments.create.map((p: any) => p.amountCents)).toEqual([20000, 35000, 35000]);
    expect(prisma.leagueDiscountCode.updateMany.mock.calls[0][0].where).toMatchObject({ id: 'c1', usedCount: { lt: 5 } });
  });

  it('refuses a code that does not exist, has expired, or was used up in the meantime', async () => {
    await expect(setup().service.create('cap', 'l1', { ...dto, code: 'NOPE' })).rejects.toThrow(/not valid/);

    const expired = setup({ code: { id: 'c', code: 'OLD', percentOff: 5, amountOffCents: null, expiresAt: new Date('2020-01-01'), maxUses: null, usedCount: 0, active: true } });
    await expect(expired.service.create('cap', 'l1', { ...dto, code: 'OLD' })).rejects.toThrow(/expired/);

    const race = setup({
      code: { id: 'c', code: 'LAST', percentOff: 5, amountOffCents: null, expiresAt: null, maxUses: 1, usedCount: 0, active: true },
      codeUseCount: 0,
    });
    await expect(race.service.create('cap', 'l1', { ...dto, code: 'LAST' })).rejects.toThrow(/used up/);
    expect(race.prisma.leagueRegistration.create).not.toHaveBeenCalled();
  });

  it('holds the spot straight away when a code leaves nothing to pay', async () => {
    const { service, prisma } = setup({
      code: { id: 'c', code: 'FREE', percentOff: 100, amountOffCents: null, expiresAt: null, maxUses: null, usedCount: 0, active: true },
    });
    await service.create('cap', 'l1', { ...dto, code: 'FREE' });
    const data = prisma.leagueRegistration.create.mock.calls[0][0].data;
    expect(data.status).toBe('ACTIVE');
    expect(data.payments.create).toEqual([]);
    expect(prisma.team.updateMany).toHaveBeenCalledWith({ where: { id: 't1', leagueId: null }, data: { leagueId: 'l1' } });
  });
});

describe('LeagueRegistrationsService.checkout', () => {
  const reg = (over: Record<string, unknown> = {}) => ({
    id: 'r1',
    leagueId: 'l1',
    teamId: 't1',
    createdById: 'cap',
    teamName: 'Eagles',
    contactEmail: 'cam@example.com',
    status: 'PENDING',
    league: { name: 'Riverside' },
    payments: [
      { id: 'pd', kind: 'DEPOSIT', status: 'DUE' },
      { id: 'pi', kind: 'INSTALMENT_1', status: 'DUE' },
    ],
    ...over,
  });
  const pay = (kind: string, amount: number, over: Record<string, unknown> = {}, regOver: Record<string, unknown> = {}) => ({
    id: kind === 'DEPOSIT' ? 'pd' : 'pi',
    kind,
    amountCents: amount,
    status: 'DUE',
    registration: reg(regOver),
    ...over,
  });

  it('opens a Stripe checkout on the league account for the deposit', async () => {
    const { service, sessions, prisma } = setup({ payment: pay('DEPOSIT', 20000) });
    await expect(service.checkout('cap', 'pd')).resolves.toEqual({ url: 'https://stripe/pay' });

    const [params, options] = sessions.create.mock.calls[0] as any;
    expect(options).toEqual({ stripeAccount: 'acct_1' });
    expect(params.line_items[0].price_data).toMatchObject({ currency: 'cad', unit_amount: 20000 });
    expect(params.metadata).toEqual({ type: 'league_registration', paymentId: 'pd', registrationId: 'r1' });
    expect(params.customer_email).toBe('cam@example.com');
    expect(params.success_url).toMatch(/\/leagues\/l1\/register\?paymentSessionId=\{CHECKOUT_SESSION_ID\}$/);
    expect(prisma.leagueRegistrationPayment.update).toHaveBeenCalledWith({
      where: { id: 'pd' },
      data: { stripeCheckoutSessionId: 'cs_1' },
    });
  });

  it('makes the deposit come first', async () => {
    const { service, sessions } = setup({ payment: pay('INSTALMENT_1', 40000) });
    await expect(service.checkout('cap', 'pi')).rejects.toThrow(/Pay the deposit first/);
    expect(sessions.create).not.toHaveBeenCalled();
  });

  it('lets an instalment be paid once the deposit is paid', async () => {
    const paid = pay('INSTALMENT_1', 40000, {}, { payments: [{ id: 'pd', kind: 'DEPOSIT', status: 'PAID' }, { id: 'pi', kind: 'INSTALMENT_1', status: 'DUE' }] });
    const { service, sessions } = setup({ payment: paid });
    await service.checkout('cap', 'pi');
    expect(sessions.create).toHaveBeenCalled();
  });

  it('refuses a stranger, a payment that is not due, and a canceled registration', async () => {
    const stranger = setup({ payment: pay('DEPOSIT', 20000), isManager: false });
    await expect(stranger.service.checkout('stranger', 'pd')).rejects.toThrow(ForbiddenException);

    const done = setup({ payment: pay('DEPOSIT', 20000, { status: 'PAID' }) });
    await expect(done.service.checkout('cap', 'pd')).rejects.toThrow(/not due/);

    const canceled = setup({ payment: pay('DEPOSIT', 20000, {}, { status: 'CANCELED' }) });
    await expect(canceled.service.checkout('cap', 'pd')).rejects.toThrow(/canceled/);
  });

  it('refuses a deposit when the league filled up since sign-up', async () => {
    const { service, sessions } = setup({
      payment: pay('DEPOSIT', 20000),
      league: { id: 'l1', stripeAccountId: 'acct_1', stripePayoutsEnabled: true, registrationSettings: { teamLimit: 4 } },
      teamCount: 4,
    });
    await expect(service.checkout('cap', 'pd')).rejects.toThrow(/full/);
    expect(sessions.create).not.toHaveBeenCalled();
  });

  it('lets a league manager pay for a team', async () => {
    const { service, leagues } = setup({ payment: pay('DEPOSIT', 20000), isManager: false });
    leagues.assertUserIsLeagueManager.mockResolvedValue(undefined as never);
    await expect(service.checkout('boss', 'pd')).resolves.toEqual({ url: 'https://stripe/pay' });
  });
});

describe('LeagueRegistrationsService payment success', () => {
  const paidSession = { id: 'cs_1', payment_status: 'paid', payment_intent: 'pi_1', metadata: { paymentId: 'pd' } } as any;

  it('a paid deposit makes the registration active and puts the team in the league', async () => {
    const { service, prisma } = setup();
    await service.handleCheckoutSessionCompleted(paidSession);

    expect(prisma.leagueRegistrationPayment.updateMany.mock.calls[0][0]).toMatchObject({
      where: { id: 'pd', status: 'DUE' },
      data: { status: 'PAID', paidMethod: 'CARD', stripePaymentIntentId: 'pi_1' },
    });
    expect(prisma.leagueRegistration.update).toHaveBeenCalledWith({ where: { id: 'r1' }, data: { status: 'ACTIVE' } });
    expect(prisma.team.updateMany).toHaveBeenCalledWith({ where: { id: 't1', leagueId: null }, data: { leagueId: 'l1' } });
  });

  it('counts a payment once even when the webhook and the return both arrive', async () => {
    const { service, prisma } = setup();
    prisma.leagueRegistrationPayment.updateMany.mockResolvedValue({ count: 0 });
    await service.handleCheckoutSessionCompleted(paidSession);
    expect(prisma.leagueRegistration.update).not.toHaveBeenCalled();
    expect(prisma.team.updateMany).not.toHaveBeenCalled();
  });

  it('an instalment does not change the registration', async () => {
    const { service, prisma } = setup();
    prisma.leagueRegistrationPayment.findUniqueOrThrow.mockResolvedValue({ kind: 'INSTALMENT_1', registrationId: 'r1', leagueId: 'l1', registration: { status: 'ACTIVE', teamId: 't1' } });
    await service.handleCheckoutSessionCompleted(paidSession);
    expect(prisma.leagueRegistration.update).not.toHaveBeenCalled();
  });

  it('ignores a checkout that was not paid, or is not one of ours', async () => {
    const { service, prisma } = setup();
    await service.handleCheckoutSessionCompleted({ ...paidSession, payment_status: 'unpaid' });
    await service.handleCheckoutSessionCompleted({ ...paidSession, metadata: {} });
    expect(prisma.leagueRegistrationPayment.updateMany).not.toHaveBeenCalled();
  });

  it('checks with Stripe when the payer returns, and counts it if paid', async () => {
    const { service, prisma, sessions } = setup({
      payment: { id: 'pd', status: 'DUE', leagueId: 'l1', registration: { createdById: 'cap', teamId: 't1', leagueId: 'l1' } },
    });
    prisma.league.findUnique.mockResolvedValue({ stripeAccountId: 'acct_1' });
    const result = await service.verify('cap', 'cs_1');

    expect(sessions.retrieve).toHaveBeenCalledWith('cs_1', {}, { stripeAccount: 'acct_1' });
    expect(prisma.leagueRegistrationPayment.updateMany).toHaveBeenCalled();
    expect(result.status).toBe('PAID');
    expect(result.registration.id).toBe('r1');
  });
});

describe('LeagueRegistrationsService.list and offer', () => {
  it('only league managers see the full list', async () => {
    const { service } = setup();
    await expect(service.list('someone', 'l1')).rejects.toThrow(ForbiddenException);
  });

  it('lists registrations with what each has paid', async () => {
    const { service, prisma, leagues } = setup();
    leagues.assertUserIsLeagueManager.mockResolvedValue(undefined as never);
    prisma.leagueRegistration.findMany.mockResolvedValue([
      { ...registrationRow(), payments: [{ id: 'a', kind: 'DEPOSIT', amountCents: 20000, dueAt: null, status: 'PAID', paidAt: new Date(), paidMethod: 'CARD' }, { id: 'b', kind: 'INSTALMENT_1', amountCents: 40000, dueAt: null, status: 'DUE', paidAt: null, paidMethod: null }] },
    ]);
    const [row] = await service.list('boss', 'l1');
    expect(row).toMatchObject({ teamName: 'Eagles', totalCents: 100000, paidCents: 20000 });
  });

  it('shows a captain the terms and their teams only while sign-up is open', async () => {
    const open = await setup().service.offer('cap', 'l1');
    expect(open).toMatchObject({ open: true, waiverText: 'I agree.', seasonFeeCents: 100000, teams: [{ id: 't1', name: 'Eagles' }] });
    expect(open.plan).toEqual({ depositCents: 20000, instalment1Cents: 40000, instalment2Cents: 40000 });

    const closed = await setup({
      league: { id: 'l1', name: 'R', stripeAccountId: 'a', stripePayoutsEnabled: true, registrationSettings: { ...settingsRow, isOpen: false } },
    }).service.offer('cap', 'l1');
    expect(closed).toMatchObject({ open: false, waiverText: '', teams: [] });
  });

  it('says how many spots are left', async () => {
    const { service } = setup({
      league: { id: 'l1', name: 'R', stripeAccountId: 'a', stripePayoutsEnabled: true, registrationSettings: { ...settingsRow, teamLimit: 8 } },
      teamCount: 8,
    });
    expect(await service.offer('cap', 'l1')).toMatchObject({ full: true, spotsLeft: 0 });
  });
});

describe('quote', () => {
  it('shows what a code would take off', async () => {
    const { service } = setup({
      code: { id: 'c1', code: 'EARLY10', percentOff: 10, amountOffCents: null, expiresAt: null, maxUses: null, usedCount: 0, active: true },
    });
    const q = await service.quote('cap', 'l1', 'early10');
    expect(q).toMatchObject({ discountCents: 10000, totalCents: 90000, code: 'EARLY10' });
  });

  it('is closed when sign-up is closed', async () => {
    const { service } = setup({ league: { id: 'l1', stripeAccountId: 'a', stripePayoutsEnabled: true, registrationSettings: { ...settingsRow, isOpen: false } } });
    await expect(service.quote('cap', 'l1', null)).rejects.toThrow(BadRequestException);
  });
});

describe('LeagueRegistrationsService manager actions', () => {
  const managerOk = (t: ReturnType<typeof setup>) =>
    t.leagues.assertUserIsLeagueManager.mockResolvedValue(undefined as never);

  const payment = (kind: string, status = 'DUE', regOver: Record<string, unknown> = {}, paidMethod: string | null = null) => ({
    id: kind === 'DEPOSIT' ? 'pd' : 'pi',
    kind,
    status,
    leagueId: 'l1',
    registrationId: 'r1',
    paidMethod,
    registration: {
      id: 'r1',
      status: 'PENDING',
      payments: [{ id: 'pd', kind: 'DEPOSIT', status: 'DUE' }],
      ...regOver,
    },
  });

  it('only a league manager can record a payment made by hand', async () => {
    const t = setup({ payment: payment('DEPOSIT') });
    await expect(t.service.markPaid('x', 'pd')).rejects.toThrow(ForbiddenException);
  });

  it('a manual deposit makes the registration active and puts the team in the league', async () => {
    const t = setup({ payment: payment('DEPOSIT') });
    managerOk(t);
    await t.service.markPaid('boss', 'pd');
    expect(t.prisma.leagueRegistrationPayment.updateMany.mock.calls[0][0].data).toMatchObject({ status: 'PAID', paidMethod: 'MANUAL' });
    expect(t.prisma.leagueRegistration.update).toHaveBeenCalledWith({ where: { id: 'r1' }, data: { status: 'ACTIVE' } });
    expect(t.prisma.team.updateMany).toHaveBeenCalled();
  });

  it('refuses an instalment before the deposit, a payment already paid, and a canceled registration', async () => {
    const early = setup({ payment: payment('INSTALMENT_1') });
    managerOk(early);
    await expect(early.service.markPaid('boss', 'pi')).rejects.toThrow(/deposit/);

    const paid = setup({ payment: payment('DEPOSIT', 'PAID') });
    managerOk(paid);
    await expect(paid.service.markPaid('boss', 'pd')).rejects.toThrow(/not due/);

    const canceled = setup({ payment: payment('DEPOSIT', 'DUE', { status: 'CANCELED' }) });
    managerOk(canceled);
    await expect(canceled.service.markPaid('boss', 'pd')).rejects.toThrow(/canceled/);
  });

  const registrationWith = (status: string, deposit: Record<string, unknown>, over: Record<string, unknown> = {}) => ({
    id: 'r1',
    leagueId: 'l1',
    teamId: 't1',
    status,
    discountCodeId: 'c1',
    payments: [
      { id: 'pd', kind: 'DEPOSIT', status: 'PAID', paidMethod: 'CARD', stripePaymentIntentId: 'pi_9', ...deposit },
      { id: 'pi', kind: 'INSTALMENT_1', status: 'DUE' },
    ],
    ...over,
  });

  it('cancels, refunds the deposit on the league account, frees the spot and gives the code back', async () => {
    const t = setup();
    managerOk(t);
    t.prisma.leagueRegistration.findUnique.mockResolvedValue(registrationWith('ACTIVE', {}));
    t.prisma.league.findUnique.mockResolvedValue({ stripeAccountId: 'acct_1' });

    const result = await t.service.cancel('boss', 'r1');

    expect(t.refunds.create).toHaveBeenCalledWith(
      { payment_intent: 'pi_9' },
      { stripeAccount: 'acct_1', idempotencyKey: 'league-registration-refund-pd' },
    );
    expect(t.prisma.leagueRegistration.updateMany.mock.calls[0][0].data).toMatchObject({ status: 'CANCELED' });
    expect(t.prisma.leagueRegistrationPayment.updateMany).toHaveBeenCalledWith({
      where: { registrationId: 'r1', status: 'DUE' },
      data: { status: 'CANCELED' },
    });
    expect(t.prisma.leagueRegistrationPayment.update.mock.calls[0][0].data).toMatchObject({ status: 'REFUNDED', stripeRefundId: 're_1' });
    expect(t.prisma.leagueDiscountCode.updateMany.mock.calls[0][0].data).toEqual({ usedCount: { decrement: 1 } });
    expect(t.prisma.team.updateMany).toHaveBeenCalledWith({ where: { id: 't1', leagueId: 'l1' }, data: { leagueId: null } });
    expect(result).toMatchObject({ refunded: true, manualDepositPaid: false });
  });

  it('can cancel without a refund', async () => {
    const t = setup();
    managerOk(t);
    t.prisma.leagueRegistration.findUnique.mockResolvedValue(registrationWith('ACTIVE', {}));
    const result = await t.service.cancel('boss', 'r1', false);
    expect(t.refunds.create).not.toHaveBeenCalled();
    expect(t.prisma.leagueRegistrationPayment.update).not.toHaveBeenCalled();
    expect(result.refunded).toBe(false);
  });

  it('leaves a deposit paid by hand alone and says it has to be returned outside the app', async () => {
    const t = setup();
    managerOk(t);
    t.prisma.leagueRegistration.findUnique.mockResolvedValue(registrationWith('ACTIVE', { paidMethod: 'MANUAL', stripePaymentIntentId: null }));
    const result = await t.service.cancel('boss', 'r1');
    expect(t.refunds.create).not.toHaveBeenCalled();
    expect(result).toMatchObject({ refunded: false, manualDepositPaid: true });
  });

  it('a registration that never got the deposit paid does not touch the team', async () => {
    const t = setup();
    managerOk(t);
    t.prisma.leagueRegistration.findUnique.mockResolvedValue(registrationWith('PENDING', { status: 'DUE', paidMethod: null, stripePaymentIntentId: null }));
    await t.service.cancel('boss', 'r1');
    expect(t.prisma.team.updateMany).not.toHaveBeenCalled();
  });

  it('changes nothing when the Stripe refund fails', async () => {
    const t = setup();
    managerOk(t);
    t.prisma.leagueRegistration.findUnique.mockResolvedValue(registrationWith('ACTIVE', {}));
    t.prisma.league.findUnique.mockResolvedValue({ stripeAccountId: 'acct_1' });
    t.refunds.create.mockRejectedValue(new Error('stripe down'));
    await expect(t.service.cancel('boss', 'r1')).rejects.toThrow('stripe down');
    expect(t.prisma.leagueRegistration.updateMany).not.toHaveBeenCalled();
  });

  it('refuses a second cancel, and a stranger', async () => {
    const t = setup();
    managerOk(t);
    t.prisma.leagueRegistration.findUnique.mockResolvedValue(registrationWith('CANCELED', {}));
    await expect(t.service.cancel('boss', 'r1')).rejects.toThrow(/already canceled/);

    const s = setup();
    s.prisma.leagueRegistration.findUnique.mockResolvedValue(registrationWith('ACTIVE', {}));
    await expect(s.service.cancel('x', 'r1')).rejects.toThrow(ForbiddenException);
  });
});

describe('LeagueRegistrationsService reminders', () => {
  const due = (over: Record<string, unknown> = {}) => ({
    id: 'p1',
    kind: 'INSTALMENT_1',
    amountCents: 40000,
    dueAt: new Date('2027-01-15T12:00:00Z'),
    leagueId: 'l1',
    registration: {
      id: 'r1',
      teamId: 't1',
      createdById: 'cap',
      teamName: 'Eagles',
      contactEmail: 'cam@example.com',
      league: { name: 'Riverside' },
    },
    ...over,
  });

  it('looks only for unreminded, unpaid payments of active registrations due within the window', async () => {
    const t = setup();
    await t.service.sendDueReminders(new Date('2027-01-12T00:00:00Z'));
    const where = t.prisma.leagueRegistrationPayment.findMany.mock.calls[0][0].where;
    expect(where).toMatchObject({ status: 'DUE', reminderSentAt: null, registration: { status: 'ACTIVE' } });
    expect(where.dueAt.lte).toEqual(new Date('2027-01-15T00:00:00Z'));
  });

  it('notifies the signer and the team captains and emails the contact, once', async () => {
    const t = setup();
    t.prisma.leagueRegistrationPayment.findMany.mockResolvedValue([due()]);
    const sent = await t.service.sendDueReminders(new Date('2027-01-13T00:00:00Z'));

    expect(sent).toBe(1);
    const notes = t.notifications.createMany.mock.calls[0][0] as any[];
    expect(notes.map((n) => n.userId).sort()).toEqual(['cap', 'cap2']);
    expect(notes[0]).toMatchObject({ type: 'LEAGUE_PAYMENT_DUE', link: '/leagues/l1/register' });
    expect(t.email.sendMail.mock.calls[0][0]).toMatchObject({ to: 'cam@example.com' });
    expect(t.email.sendMail.mock.calls[0][0].text).toContain('$400.00');
  });

  it('skips a payment another run already claimed', async () => {
    const t = setup();
    t.prisma.leagueRegistrationPayment.findMany.mockResolvedValue([due()]);
    t.prisma.leagueRegistrationPayment.updateMany.mockResolvedValue({ count: 0 });
    expect(await t.service.sendDueReminders()).toBe(0);
    expect(t.email.sendMail).not.toHaveBeenCalled();
  });

  it('keeps going when one reminder fails', async () => {
    const t = setup();
    t.prisma.leagueRegistrationPayment.findMany.mockResolvedValue([due(), due({ id: 'p2' })]);
    t.email.sendMail.mockRejectedValueOnce(new Error('smtp'));
    expect(await t.service.sendDueReminders()).toBe(1);
  });
});
