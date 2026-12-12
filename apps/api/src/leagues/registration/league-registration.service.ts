import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { StripeService } from '../../modules/stripe/stripe.service';
import { LeaguesService } from '../leagues.service';
import {
  CreateDiscountCodeDto,
  SaveRegistrationSettingsDto,
} from '../dto/league-registration.dto';
import {
  CODE_PATTERN,
  codeState,
  normalizeCode,
  openingProblems,
  paymentPlan,
  RegistrationSettingsInput,
  settingsProblems,
  stripeState,
} from './registration-rules';

const EMPTY: RegistrationSettingsInput = {
  isOpen: false,
  seasonFeeCents: 0,
  depositCents: 0,
  instalment1Cents: null,
  instalment1DueAt: null,
  instalment2DueAt: null,
  waiverText: null,
  teamLimit: null,
};

function toDate(value: string | null | undefined): Date | null {
  return value ? new Date(value) : null;
}

/**
 * League sign-up settings, discount codes and the league's own Stripe account.
 * Everything here is for league managers. Team sign-up itself comes in the next piece.
 */
@Injectable()
export class LeagueRegistrationService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly leagues: LeaguesService,
    private readonly stripe: StripeService,
  ) {}

  async get(userId: string, leagueId: string) {
    await this.leagues.assertUserIsLeagueManager(userId, leagueId);
    return this.snapshot(leagueId);
  }

  async save(userId: string, leagueId: string, dto: SaveRegistrationSettingsDto) {
    await this.leagues.assertUserIsLeagueManager(userId, leagueId);

    const next: RegistrationSettingsInput = {
      isOpen: dto.isOpen,
      seasonFeeCents: dto.seasonFeeCents,
      depositCents: dto.depositCents,
      instalment1Cents: dto.instalment1Cents ?? null,
      instalment1DueAt: toDate(dto.instalment1DueAt),
      instalment2DueAt: toDate(dto.instalment2DueAt),
      waiverText: dto.waiverText?.trim() || null,
      teamLimit: dto.teamLimit ?? null,
    };

    const problems = settingsProblems(next);
    if (next.isOpen) {
      const league = await this.prisma.league.findUnique({
        where: { id: leagueId },
        select: { stripeAccountId: true, stripePayoutsEnabled: true },
      });
      problems.push(
        ...openingProblems(next, stripeState(league?.stripeAccountId, !!league?.stripePayoutsEnabled)),
      );
    }
    if (problems.length) {
      throw new BadRequestException([...new Set(problems)].join(' '));
    }

    await this.prisma.leagueRegistrationSettings.upsert({
      where: { leagueId },
      create: { leagueId, ...next },
      update: next,
    });

    return this.snapshot(leagueId);
  }

  async createCode(userId: string, leagueId: string, dto: CreateDiscountCodeDto) {
    await this.leagues.assertUserIsLeagueManager(userId, leagueId);

    const code = normalizeCode(dto.code);
    if (!CODE_PATTERN.test(code)) {
      throw new BadRequestException(
        'A code is 3 to 20 letters, numbers, dashes or underscores, with no spaces.',
      );
    }
    const percentOff = dto.percentOff ?? null;
    const amountOffCents = dto.amountOffCents ?? null;
    if ((percentOff == null) === (amountOffCents == null)) {
      throw new BadRequestException('Give either a percent off or an amount off, not both.');
    }

    const clash = await this.prisma.leagueDiscountCode.findUnique({
      where: { leagueId_code: { leagueId, code } },
      select: { id: true },
    });
    if (clash) {
      throw new ConflictException('This league already has a code with that name.');
    }

    await this.prisma.leagueDiscountCode.create({
      data: {
        leagueId,
        code,
        percentOff,
        amountOffCents,
        expiresAt: toDate(dto.expiresAt),
        maxUses: dto.maxUses ?? null,
      },
    });

    return this.snapshot(leagueId);
  }

  async setCodeActive(userId: string, leagueId: string, id: string, active: boolean) {
    await this.leagues.assertUserIsLeagueManager(userId, leagueId);
    await this.requireCode(leagueId, id);
    await this.prisma.leagueDiscountCode.update({ where: { id }, data: { active } });
    return this.snapshot(leagueId);
  }

  async removeCode(userId: string, leagueId: string, id: string) {
    await this.leagues.assertUserIsLeagueManager(userId, leagueId);
    await this.requireCode(leagueId, id);
    await this.prisma.leagueDiscountCode.delete({ where: { id } });
    return this.snapshot(leagueId);
  }

  async connectStripe(userId: string, leagueId: string) {
    await this.leagues.assertUserIsLeagueManager(userId, leagueId);

    const league = await this.prisma.league.findUnique({
      where: { id: leagueId },
      select: { id: true, name: true, stripeAccountId: true },
    });
    if (!league) throw new NotFoundException('League not found');

    let accountId = league.stripeAccountId;
    if (!accountId) {
      const manager = await this.prisma.user.findUnique({
        where: { id: userId },
        select: { email: true },
      });
      accountId = await this.stripe.createConnectedAccount(league.name, manager?.email ?? '');
      await this.prisma.league.update({
        where: { id: leagueId },
        data: { stripeAccountId: accountId },
      });
    }

    const returnUrl = `${this.appUrl()}/leagues/${leagueId}?stripeReturn=1`;
    return { url: await this.stripe.createOnboardingLink(accountId, returnUrl) };
  }

  async refreshStripe(userId: string, leagueId: string) {
    await this.leagues.assertUserIsLeagueManager(userId, leagueId);

    const league = await this.prisma.league.findUnique({
      where: { id: leagueId },
      select: { stripeAccountId: true },
    });
    if (!league) throw new NotFoundException('League not found');

    if (league.stripeAccountId) {
      const account = await this.stripe.getClient().accounts.retrieve(league.stripeAccountId);
      await this.prisma.league.update({
        where: { id: leagueId },
        data: { stripePayoutsEnabled: !!account.payouts_enabled },
      });
    }

    return this.snapshot(leagueId);
  }

  private async requireCode(leagueId: string, id: string) {
    const row = await this.prisma.leagueDiscountCode.findFirst({
      where: { id, leagueId },
      select: { id: true },
    });
    if (!row) throw new NotFoundException('Code not found.');
  }

  private appUrl(): string {
    return (process.env.APP_URL ?? 'http://localhost:4200').replace(/\/$/, '');
  }

  /** Everything the settings screen shows, in one read. */
  private async snapshot(leagueId: string) {
    const [league, settings, codes] = await Promise.all([
      this.prisma.league.findUnique({
        where: { id: leagueId },
        select: { stripeAccountId: true, stripePayoutsEnabled: true },
      }),
      this.prisma.leagueRegistrationSettings.findUnique({ where: { leagueId } }),
      this.prisma.leagueDiscountCode.findMany({
        where: { leagueId },
        orderBy: { createdAt: 'desc' },
      }),
    ]);
    if (!league) throw new NotFoundException('League not found');

    const current: RegistrationSettingsInput = settings
      ? {
          isOpen: settings.isOpen,
          seasonFeeCents: settings.seasonFeeCents,
          depositCents: settings.depositCents,
          instalment1Cents: settings.instalment1Cents,
          instalment1DueAt: settings.instalment1DueAt,
          instalment2DueAt: settings.instalment2DueAt,
          waiverText: settings.waiverText,
          teamLimit: settings.teamLimit,
        }
      : EMPTY;
    const stripe = stripeState(league.stripeAccountId, league.stripePayoutsEnabled);
    const now = new Date();

    return {
      leagueId,
      settings: {
        ...current,
        instalment1DueAt: current.instalment1DueAt?.toISOString() ?? null,
        instalment2DueAt: current.instalment2DueAt?.toISOString() ?? null,
      },
      plan: paymentPlan(current.seasonFeeCents, current.depositCents, current.instalment1Cents),
      stripe: {
        connected: !!league.stripeAccountId,
        payoutsEnabled: league.stripePayoutsEnabled,
        stripeConfigured: this.stripe.isConfigured(),
      },
      // What still stops the league from opening sign-up.
      openingProblems: openingProblems(current, stripe),
      codes: codes.map((c) => ({
        id: c.id,
        code: c.code,
        percentOff: c.percentOff,
        amountOffCents: c.amountOffCents,
        expiresAt: c.expiresAt?.toISOString() ?? null,
        maxUses: c.maxUses,
        usedCount: c.usedCount,
        active: c.active,
        state: codeState(c, now),
      })),
    };
  }
}
