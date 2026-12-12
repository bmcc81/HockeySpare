import { BadRequestException, ConflictException, NotFoundException } from '@nestjs/common';
// The real classes pull in the generated Prisma client, which Jest cannot load.
jest.mock('../../prisma/prisma.service', () => ({ PrismaService: class {} }));
jest.mock('../leagues.service', () => ({ LeaguesService: class {} }));
jest.mock('../../modules/stripe/stripe.service', () => ({ StripeService: class {} }));

import { LeagueRegistrationService } from './league-registration.service';

function setup(opts: { league?: Record<string, unknown> | null; settings?: unknown } = {}) {
  const league =
    opts.league === undefined
      ? { id: 'l1', name: 'Riverside', stripeAccountId: null, stripePayoutsEnabled: false }
      : opts.league;
  const prisma = {
    league: {
      findUnique: jest.fn(async () => league),
      update: jest.fn(async () => ({})),
    },
    user: { findUnique: jest.fn(async () => ({ email: 'boss@example.com' })) },
    leagueRegistrationSettings: {
      findUnique: jest.fn(async () => opts.settings ?? null),
      upsert: jest.fn(async () => ({})),
    },
    leagueDiscountCode: {
      findMany: jest.fn(async () => []),
      findUnique: jest.fn(async () => null),
      findFirst: jest.fn(async () => ({ id: 'c1' })),
      create: jest.fn(async () => ({})),
      update: jest.fn(async () => ({})),
      delete: jest.fn(async () => ({})),
    },
  };
  const leagues = { assertUserIsLeagueManager: jest.fn(async () => undefined) };
  const stripe = {
    isConfigured: jest.fn(() => true),
    createConnectedAccount: jest.fn(async () => 'acct_1'),
    createOnboardingLink: jest.fn(async (_account: string, _returnUrl: string) => 'https://stripe/onboard'),
    getClient: jest.fn(() => ({
      accounts: { retrieve: jest.fn(async () => ({ payouts_enabled: true })) },
    })),
  };
  const service = new LeagueRegistrationService(prisma as never, leagues as never, stripe as never);
  return { service, prisma, leagues, stripe };
}

const good = {
  isOpen: false,
  seasonFeeCents: 100000,
  depositCents: 20000,
  instalment1DueAt: '2027-01-15T00:00:00.000Z',
  instalment2DueAt: '2027-02-15T00:00:00.000Z',
  waiverText: ' I agree. ',
};

describe('LeagueRegistrationService', () => {
  it('is for league managers only', async () => {
    const { service, leagues, prisma } = setup();
    leagues.assertUserIsLeagueManager.mockRejectedValue(new Error('nope'));

    await expect(service.get('u', 'l1')).rejects.toThrow('nope');
    await expect(service.save('u', 'l1', good)).rejects.toThrow('nope');
    await expect(service.createCode('u', 'l1', { code: 'ABC' })).rejects.toThrow('nope');
    await expect(service.connectStripe('u', 'l1')).rejects.toThrow('nope');
    expect(prisma.leagueRegistrationSettings.upsert).not.toHaveBeenCalled();
  });

  it('shows empty settings and what is missing for a new league', async () => {
    const { service } = setup();
    const view = await service.get('boss', 'l1');
    expect(view.settings.isOpen).toBe(false);
    expect(view.stripe).toEqual({ connected: false, payoutsEnabled: false, stripeConfigured: true });
    expect(view.openingProblems).toContain('Connect the league to Stripe first.');
  });

  it('saves a closed league even before Stripe is connected', async () => {
    const { service, prisma } = setup();
    await service.save('boss', 'l1', good);
    const args = (prisma.leagueRegistrationSettings.upsert.mock.calls[0] as any)[0];
    expect(args.where).toEqual({ leagueId: 'l1' });
    expect(args.update).toMatchObject({
      seasonFeeCents: 100000,
      depositCents: 20000,
      waiverText: 'I agree.',
      isOpen: false,
    });
    expect(args.update.instalment1DueAt).toEqual(new Date('2027-01-15T00:00:00.000Z'));
  });

  it('refuses to open sign-up until Stripe can pay out', async () => {
    const { service, prisma } = setup();
    await expect(service.save('boss', 'l1', { ...good, isOpen: true })).rejects.toThrow(
      /Connect the league to Stripe/,
    );
    expect(prisma.leagueRegistrationSettings.upsert).not.toHaveBeenCalled();
  });

  it('opens sign-up when everything is in place', async () => {
    const { service, prisma } = setup({
      league: { id: 'l1', name: 'R', stripeAccountId: 'acct_1', stripePayoutsEnabled: true },
    });
    await service.save('boss', 'l1', { ...good, isOpen: true });
    expect(prisma.leagueRegistrationSettings.upsert).toHaveBeenCalled();
  });

  it('refuses a deposit bigger than the fee', async () => {
    const { service } = setup();
    await expect(service.save('boss', 'l1', { ...good, depositCents: 200000 })).rejects.toThrow(
      BadRequestException,
    );
  });

  describe('discount codes', () => {
    it('stores a code in capitals with a percent off', async () => {
      const { service, prisma } = setup();
      await service.createCode('boss', 'l1', { code: ' early bird ', percentOff: 10, maxUses: 5 });
      expect((prisma.leagueDiscountCode.create.mock.calls[0] as any)[0].data).toMatchObject({
        leagueId: 'l1',
        code: 'EARLYBIRD',
        percentOff: 10,
        amountOffCents: null,
        maxUses: 5,
      });
    });

    it('needs exactly one of percent or amount', async () => {
      const { service } = setup();
      await expect(service.createCode('boss', 'l1', { code: 'ABC' })).rejects.toThrow(
        /either a percent off or an amount off/,
      );
      await expect(
        service.createCode('boss', 'l1', { code: 'ABC', percentOff: 10, amountOffCents: 500 }),
      ).rejects.toThrow(BadRequestException);
    });

    it('refuses a bad name and a name already used', async () => {
      const { service, prisma } = setup();
      await expect(service.createCode('boss', 'l1', { code: 'a!', percentOff: 5 })).rejects.toThrow(
        /3 to 20/,
      );
      prisma.leagueDiscountCode.findUnique.mockResolvedValue({ id: 'x' } as never);
      await expect(
        service.createCode('boss', 'l1', { code: 'ABC', percentOff: 5 }),
      ).rejects.toThrow(ConflictException);
    });

    it('turns a code off and deletes it only inside its own league', async () => {
      const { service, prisma } = setup();
      await service.setCodeActive('boss', 'l1', 'c1', false);
      expect(prisma.leagueDiscountCode.update).toHaveBeenCalledWith({
        where: { id: 'c1' },
        data: { active: false },
      });

      prisma.leagueDiscountCode.findFirst.mockResolvedValue(null as never);
      await expect(service.removeCode('boss', 'l1', 'other')).rejects.toThrow(NotFoundException);
      expect(prisma.leagueDiscountCode.delete).not.toHaveBeenCalled();
    });
  });

  describe('Stripe', () => {
    it('creates the league account once and returns the onboarding link', async () => {
      const { service, prisma, stripe } = setup();
      await expect(service.connectStripe('boss', 'l1')).resolves.toEqual({
        url: 'https://stripe/onboard',
      });
      expect(stripe.createConnectedAccount).toHaveBeenCalledWith('Riverside', 'boss@example.com');
      expect(prisma.league.update).toHaveBeenCalledWith({
        where: { id: 'l1' },
        data: { stripeAccountId: 'acct_1' },
      });
      expect(stripe.createOnboardingLink.mock.calls[0][1]).toMatch(/\/leagues\/l1\?stripeReturn=1$/);
    });

    it('reuses an account the league already has', async () => {
      const { service, stripe } = setup({
        league: { id: 'l1', name: 'R', stripeAccountId: 'acct_old', stripePayoutsEnabled: false },
      });
      await service.connectStripe('boss', 'l1');
      expect(stripe.createConnectedAccount).not.toHaveBeenCalled();
      expect(stripe.createOnboardingLink.mock.calls[0][0]).toBe('acct_old');
    });

    it('saves whether payouts are on when refreshed', async () => {
      const { service, prisma } = setup({
        league: { id: 'l1', name: 'R', stripeAccountId: 'acct_old', stripePayoutsEnabled: false },
      });
      await service.refreshStripe('boss', 'l1');
      expect(prisma.league.update).toHaveBeenCalledWith({
        where: { id: 'l1' },
        data: { stripePayoutsEnabled: true },
      });
    });
  });
});
