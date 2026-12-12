import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Logger } from '@nestjs/common';
import type Stripe from 'stripe';
import { NotificationType } from '../../generated/prisma/client';
import { isAppAdmin } from '../../common/is-app-admin';
import { PrismaService } from '../../prisma/prisma.service';
import { StripeService } from '../../modules/stripe/stripe.service';
import { EmailService } from '../../modules/email/email.service';
import { NotificationsService } from '../../modules/notifications/notifications.service';
import { LeaguesService } from '../leagues.service';
import { CreateLeagueSignupDto } from '../dto/league-signup.dto';
import {
  codeState,
  normalizeCode,
  paymentSchedule,
  quote,
  RegistrationSettingsInput,
  stripeState,
} from './registration-rules';

const MANAGER_ROLES = ['CAPTAIN', 'GENERAL_MANAGER'] as const;
const KIND_LABEL: Record<string, string> = {
  DEPOSIT: 'Deposit',
  INSTALMENT_1: 'Instalment 1',
  INSTALMENT_2: 'Instalment 2',
};

type RegistrationRow = {
  id: string;
  leagueId: string;
  teamId: string | null;
  teamName: string;
  contactName: string;
  contactEmail: string;
  contactPhone: string;
  contactPosition: string | null;
  emergencyName: string;
  emergencyPhone: string;
  waiverAcceptedAt: Date;
  discountCode: string | null;
  seasonFeeCents: number;
  discountCents: number;
  totalCents: number;
  status: string;
  canceledAt: Date | null;
  createdAt: Date;
  payments: Array<{
    id: string;
    kind: string;
    amountCents: number;
    dueAt: Date | null;
    status: string;
    paidAt: Date | null;
    paidMethod: string | null;
  }>;
};

/**
 * A captain signs a team up for a league and pays: a deposit that holds the spot, then two
 * instalments, each by Stripe Checkout on the league's own account. Paying the deposit
 * makes the registration active and puts the team in the league.
 */
@Injectable()
export class LeagueRegistrationsService {
  private readonly logger = new Logger(LeagueRegistrationsService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly leagues: LeaguesService,
    private readonly stripe: StripeService,
    private readonly notifications: NotificationsService,
    private readonly email: EmailService,
  ) {}

  /** What a captain sees at the sign-up link: the terms, their teams, and their registrations. */
  async offer(userId: string, leagueId: string) {
    const league = await this.prisma.league.findUnique({
      where: { id: leagueId },
      select: {
        id: true,
        name: true,
        stripeAccountId: true,
        stripePayoutsEnabled: true,
        registrationSettings: true,
      },
    });
    if (!league) throw new NotFoundException('League not found');

    const settings = league.registrationSettings;
    const open =
      !!settings?.isOpen && stripeState(league.stripeAccountId, league.stripePayoutsEnabled) === 'READY';

    const teamCount = await this.prisma.team.count({ where: { leagueId } });
    const spotsLeft =
      settings?.teamLimit != null ? Math.max(0, settings.teamLimit - teamCount) : null;

    const teams = open
      ? await this.prisma.team.findMany({
          where: {
            leagueId: null,
            members: { some: { userId, isActive: true, role: { in: [...MANAGER_ROLES] } } },
            leagueRegistrations: { none: { leagueId, status: { in: ['PENDING', 'ACTIVE'] } } },
          },
          select: { id: true, name: true },
          orderBy: { name: 'asc' },
        })
      : [];

    const mine = await this.prisma.leagueRegistration.findMany({
      where: {
        leagueId,
        OR: [
          { createdById: userId },
          { team: { members: { some: { userId, isActive: true, role: { in: [...MANAGER_ROLES] } } } } },
        ],
      },
      include: { payments: { orderBy: { createdAt: 'asc' } } },
      orderBy: { createdAt: 'desc' },
    });

    const terms = settings
      ? quote(settings, null)
      : { seasonFeeCents: 0, discountCents: 0, totalCents: 0, plan: { depositCents: 0, instalment1Cents: 0, instalment2Cents: 0 } };

    return {
      leagueId,
      leagueName: league.name,
      open,
      full: spotsLeft === 0,
      spotsLeft,
      seasonFeeCents: terms.seasonFeeCents,
      plan: terms.plan,
      instalment1DueAt: settings?.instalment1DueAt?.toISOString() ?? null,
      instalment2DueAt: settings?.instalment2DueAt?.toISOString() ?? null,
      waiverText: open ? (settings?.waiverText ?? '') : '',
      teams,
      registrations: mine.map((r) => this.view(r)),
    };
  }

  /** What the team would owe with this code, before anything is saved. */
  async quote(_userId: string, leagueId: string, code: string | null | undefined) {
    const { settings } = await this.requireOpen(leagueId);
    const found = await this.findUsableCode(leagueId, code);
    const q = quote(settings, found);
    return { ...q, code: found?.code ?? null };
  }

  async create(userId: string, leagueId: string, dto: CreateLeagueSignupDto) {
    const { settings } = await this.requireOpen(leagueId);

    const team = await this.prisma.team.findUnique({
      where: { id: dto.teamId },
      select: { id: true, name: true, leagueId: true },
    });
    if (!team) throw new NotFoundException('Team not found.');
    await this.assertManagesTeam(userId, team.id);

    if (team.leagueId === leagueId) {
      throw new ConflictException('This team is already in the league.');
    }
    if (team.leagueId) {
      throw new BadRequestException('This team is already in another league.');
    }

    const existing = await this.prisma.leagueRegistration.findFirst({
      where: { leagueId, teamId: team.id, status: { in: ['PENDING', 'ACTIVE'] } },
      select: { id: true },
    });
    if (existing) {
      throw new ConflictException('This team has already registered for the league.');
    }

    await this.assertHasRoom(leagueId, settings.teamLimit);

    const code = await this.findUsableCode(leagueId, dto.code);
    const q = quote(settings, code);
    const schedule = paymentSchedule(q.plan, settings.instalment1DueAt, settings.instalment2DueAt);
    const hasDeposit = schedule.some((row) => row.kind === 'DEPOSIT');
    const now = new Date();

    const created = await this.prisma.$transaction(async (tx) => {
      if (code) {
        const used = await tx.leagueDiscountCode.updateMany({
          where: {
            id: code.id,
            active: true,
            ...(code.maxUses != null ? { usedCount: { lt: code.maxUses } } : {}),
          },
          data: { usedCount: { increment: 1 } },
        });
        if (used.count === 0) {
          throw new BadRequestException('That code has been used up.');
        }
      }

      const registration = await tx.leagueRegistration.create({
        data: {
          leagueId,
          teamId: team.id,
          createdById: userId,
          teamName: team.name,
          contactName: dto.contactName,
          contactEmail: dto.contactEmail,
          contactPhone: dto.contactPhone,
          contactPosition: dto.contactPosition?.trim() || null,
          emergencyName: dto.emergencyName,
          emergencyPhone: dto.emergencyPhone,
          waiverText: settings.waiverText ?? '',
          waiverAcceptedAt: now,
          discountCodeId: code?.id ?? null,
          discountCode: code?.code ?? null,
          seasonFeeCents: q.seasonFeeCents,
          discountCents: q.discountCents,
          totalCents: q.totalCents,
          // Without a deposit to pay (a full discount) the spot is held straight away.
          status: hasDeposit ? 'PENDING' : 'ACTIVE',
          payments: {
            create: schedule.map((row) => ({
              leagueId,
              kind: row.kind,
              amountCents: row.amountCents,
              dueAt: row.dueAt,
            })),
          },
        },
        include: { payments: { orderBy: { createdAt: 'asc' } } },
      });

      if (!hasDeposit) {
        await tx.team.updateMany({ where: { id: team.id, leagueId: null }, data: { leagueId } });
      }

      return registration;
    });

    return this.view(created);
  }

  /** Starts a Stripe Checkout for one payment and returns the address to send the payer to. */
  async checkout(userId: string, paymentId: string) {
    const payment = await this.prisma.leagueRegistrationPayment.findUnique({
      where: { id: paymentId },
      include: {
        registration: { include: { payments: true, league: { select: { name: true } } } },
      },
    });
    if (!payment) throw new NotFoundException('Payment not found.');

    const registration = payment.registration;
    await this.assertCanAct(userId, registration);

    if (registration.status === 'CANCELED') {
      throw new BadRequestException('This registration was canceled.');
    }
    if (payment.status !== 'DUE') {
      throw new BadRequestException('This payment is not due.');
    }
    if (payment.kind !== 'DEPOSIT') {
      const deposit = registration.payments.find((p) => p.kind === 'DEPOSIT');
      if (deposit && deposit.status !== 'PAID') {
        throw new BadRequestException('Pay the deposit first.');
      }
    }

    const league = await this.prisma.league.findUnique({
      where: { id: registration.leagueId },
      select: {
        stripeAccountId: true,
        stripePayoutsEnabled: true,
        registrationSettings: { select: { teamLimit: true } },
      },
    });
    if (!league?.stripeAccountId || !league.stripePayoutsEnabled) {
      throw new BadRequestException('This league is not taking payments right now.');
    }
    if (payment.kind === 'DEPOSIT') {
      await this.assertHasRoom(registration.leagueId, league.registrationSettings?.teamLimit ?? null);
    }

    const returnUrl = `${this.appUrl()}/leagues/${registration.leagueId}/register`;
    const session = await this.stripe.getClient().checkout.sessions.create(
      {
        mode: 'payment',
        payment_method_types: ['card'],
        customer_email: registration.contactEmail,
        line_items: [
          {
            quantity: 1,
            price_data: {
              currency: 'cad',
              unit_amount: payment.amountCents,
              product_data: {
                name: `${registration.league.name}: ${KIND_LABEL[payment.kind] ?? payment.kind}`,
                description: `Registration for ${registration.teamName}`,
              },
            },
          },
        ],
        success_url: `${returnUrl}?paymentSessionId={CHECKOUT_SESSION_ID}`,
        cancel_url: returnUrl,
        metadata: {
          type: 'league_registration',
          paymentId: payment.id,
          registrationId: registration.id,
        },
      },
      { stripeAccount: league.stripeAccountId },
    );

    await this.prisma.leagueRegistrationPayment.update({
      where: { id: payment.id },
      data: { stripeCheckoutSessionId: session.id },
    });

    return { url: session.url! };
  }

  /** Called when the payer comes back from Stripe, in case the webhook has not arrived yet. */
  async verify(userId: string, sessionId: string) {
    const payment = await this.prisma.leagueRegistrationPayment.findUnique({
      where: { stripeCheckoutSessionId: sessionId },
      include: { registration: true },
    });
    if (!payment) throw new NotFoundException('Payment session not found.');
    await this.assertCanAct(userId, payment.registration);

    if (payment.status === 'DUE') {
      const league = await this.prisma.league.findUnique({
        where: { id: payment.leagueId },
        select: { stripeAccountId: true },
      });
      if (!league?.stripeAccountId) {
        throw new BadRequestException('This league is no longer connected.');
      }
      const session = await this.stripe
        .getClient()
        .checkout.sessions.retrieve(sessionId, {}, { stripeAccount: league.stripeAccountId });
      if (session.payment_status === 'paid') {
        await this.claimPaid(payment.id, session);
      }
    }

    const current = await this.prisma.leagueRegistrationPayment.findUniqueOrThrow({
      where: { id: payment.id },
      select: { status: true, registrationId: true },
    });
    const registration = await this.prisma.leagueRegistration.findUniqueOrThrow({
      where: { id: current.registrationId },
      include: { payments: { orderBy: { createdAt: 'asc' } } },
    });
    return { status: current.status, registration: this.view(registration) };
  }

  /** Stripe's webhook for a finished Checkout. */
  async handleCheckoutSessionCompleted(session: Stripe.Checkout.Session): Promise<void> {
    const paymentId = session.metadata?.paymentId;
    if (!paymentId || session.payment_status !== 'paid') return;
    await this.claimPaid(paymentId, session);
  }

  /** League managers see every registration and what each has paid. */
  async list(userId: string, leagueId: string) {
    await this.leagues.assertUserIsLeagueManager(userId, leagueId);

    const rows = await this.prisma.leagueRegistration.findMany({
      where: { leagueId },
      include: { payments: { orderBy: { createdAt: 'asc' } } },
      orderBy: { createdAt: 'desc' },
    });
    return rows.map((r) => this.view(r));
  }

  /**
   * Marks a payment paid exactly once, even if the webhook and the return-from-Stripe check
   * arrive together. Paying the deposit makes the registration active and puts the team in the league.
   */
  private async claimPaid(paymentId: string, session: Stripe.Checkout.Session): Promise<boolean> {
    return this.markPaidOnce(paymentId, 'CARD', {
      stripePaymentIntentId:
        typeof session.payment_intent === 'string'
          ? session.payment_intent
          : (session.payment_intent?.id ?? null),
    });
  }

  private async markPaidOnce(
    paymentId: string,
    method: 'CARD' | 'MANUAL',
    extra: { stripePaymentIntentId?: string | null } = {},
  ): Promise<boolean> {
    return this.prisma.$transaction(async (tx) => {
      const claim = await tx.leagueRegistrationPayment.updateMany({
        where: { id: paymentId, status: 'DUE', registration: { status: { not: 'CANCELED' } } },
        data: { status: 'PAID', paidAt: new Date(), paidMethod: method, ...extra },
      });
      if (claim.count === 0) return false;

      const payment = await tx.leagueRegistrationPayment.findUniqueOrThrow({
        where: { id: paymentId },
        include: { registration: true },
      });

      if (payment.kind === 'DEPOSIT' && payment.registration.status === 'PENDING') {
        await tx.leagueRegistration.update({
          where: { id: payment.registrationId },
          data: { status: 'ACTIVE' },
        });
        if (payment.registration.teamId) {
          await tx.team.updateMany({
            where: { id: payment.registration.teamId, leagueId: null },
            data: { leagueId: payment.leagueId },
          });
        }
      }
      return true;
    });
  }

  /** A league manager records a payment made outside the app (cash, e-transfer, cheque). */
  async markPaid(userId: string, paymentId: string) {
    const payment = await this.prisma.leagueRegistrationPayment.findUnique({
      where: { id: paymentId },
      include: { registration: { include: { payments: true } } },
    });
    if (!payment) throw new NotFoundException('Payment not found.');
    await this.leagues.assertUserIsLeagueManager(userId, payment.leagueId);

    if (payment.registration.status === 'CANCELED') {
      throw new BadRequestException('This registration was canceled.');
    }
    if (payment.status !== 'DUE') {
      throw new BadRequestException('This payment is not due.');
    }
    if (payment.kind !== 'DEPOSIT') {
      const deposit = payment.registration.payments.find((p) => p.kind === 'DEPOSIT');
      if (deposit && deposit.status !== 'PAID') {
        throw new BadRequestException('The deposit has to be paid first.');
      }
    }

    await this.markPaidOnce(payment.id, 'MANUAL');
    return this.viewById(payment.registrationId);
  }

  /**
   * A league manager cancels a registration. The deposit is refunded (when it was paid by card
   * and the manager does not opt out); instalments already paid are not refunded here. Unpaid
   * payments are canceled, the discount code use is given back, and the team leaves the league
   * so the spot is free.
   */
  async cancel(userId: string, registrationId: string, refundDeposit = true) {
    const registration = await this.prisma.leagueRegistration.findUnique({
      where: { id: registrationId },
      include: { payments: true },
    });
    if (!registration) throw new NotFoundException('Registration not found.');
    await this.leagues.assertUserIsLeagueManager(userId, registration.leagueId);

    if (registration.status === 'CANCELED') {
      throw new BadRequestException('This registration is already canceled.');
    }

    const deposit = registration.payments.find((p) => p.kind === 'DEPOSIT');
    let refund: { id: string } | null = null;
    let manualDepositPaid = false;

    if (deposit && deposit.status === 'PAID') {
      if (deposit.paidMethod === 'MANUAL') {
        manualDepositPaid = true; // paid outside the app, so it has to be given back outside the app
      } else if (refundDeposit) {
        if (!deposit.stripePaymentIntentId) {
          throw new BadRequestException('This deposit has no card payment to refund.');
        }
        const league = await this.prisma.league.findUnique({
          where: { id: registration.leagueId },
          select: { stripeAccountId: true },
        });
        if (!league?.stripeAccountId) {
          throw new BadRequestException('This league is not connected to Stripe.');
        }
        refund = await this.stripe.getClient().refunds.create(
          { payment_intent: deposit.stripePaymentIntentId },
          {
            stripeAccount: league.stripeAccountId,
            // Retrying a half-finished cancel never refunds twice.
            idempotencyKey: `league-registration-refund-${deposit.id}`,
          },
        );
      }
    }

    const now = new Date();
    const changed = await this.prisma.$transaction(async (tx) => {
      const claim = await tx.leagueRegistration.updateMany({
        where: { id: registration.id, status: { not: 'CANCELED' } },
        data: { status: 'CANCELED', canceledAt: now },
      });
      if (claim.count === 0) return false;

      await tx.leagueRegistrationPayment.updateMany({
        where: { registrationId: registration.id, status: 'DUE' },
        data: { status: 'CANCELED' },
      });

      if (refund && deposit) {
        await tx.leagueRegistrationPayment.update({
          where: { id: deposit.id },
          data: { status: 'REFUNDED', refundedAt: now, stripeRefundId: refund.id },
        });
      }

      if (registration.discountCodeId) {
        await tx.leagueDiscountCode.updateMany({
          where: { id: registration.discountCodeId, usedCount: { gt: 0 } },
          data: { usedCount: { decrement: 1 } },
        });
      }

      // Only a registration that got the team into the league takes it out again.
      if (registration.teamId && registration.status === 'ACTIVE') {
        await tx.team.updateMany({
          where: { id: registration.teamId, leagueId: registration.leagueId },
          data: { leagueId: null },
        });
      }
      return true;
    });

    if (!changed) throw new BadRequestException('This registration is already canceled.');

    return { registration: await this.viewById(registration.id), refunded: !!refund, manualDepositPaid };
  }

  /**
   * Sends one reminder per payment, a few days before it is due (or once it is overdue), to the
   * person who signed up and the team's captains. Only active registrations are reminded.
   */
  async sendDueReminders(now = new Date(), daysAhead = 3): Promise<number> {
    const horizon = new Date(now.getTime() + daysAhead * 24 * 60 * 60 * 1000);
    const due = await this.prisma.leagueRegistrationPayment.findMany({
      where: {
        status: 'DUE',
        reminderSentAt: null,
        dueAt: { not: null, lte: horizon },
        registration: { status: 'ACTIVE' },
      },
      include: { registration: { include: { league: { select: { name: true } } } } },
      take: 100,
    });

    let sent = 0;
    for (const payment of due) {
      // Claim first, so two runs at once (or a restart) never send twice.
      const claim = await this.prisma.leagueRegistrationPayment.updateMany({
        where: { id: payment.id, reminderSentAt: null, status: 'DUE' },
        data: { reminderSentAt: now },
      });
      if (claim.count === 0) continue;

      try {
        await this.remind(payment);
        sent += 1;
      } catch (err) {
        this.logger.error(`Reminder for payment ${payment.id} failed: ${(err as Error).message}`);
      }
    }
    return sent;
  }

  private async remind(payment: {
    id: string;
    kind: string;
    amountCents: number;
    dueAt: Date | null;
    leagueId: string;
    registration: {
      id: string;
      teamId: string | null;
      createdById: string | null;
      teamName: string;
      contactEmail: string;
      league: { name: string };
    };
  }): Promise<void> {
    const r = payment.registration;
    const amount = `$${(payment.amountCents / 100).toFixed(2)}`;
    const day = payment.dueAt ? payment.dueAt.toISOString().slice(0, 10) : '';
    const what = KIND_LABEL[payment.kind] ?? 'Payment';
    const link = `/leagues/${payment.leagueId}/register`;

    const userIds = new Set<string>();
    if (r.createdById) userIds.add(r.createdById);
    if (r.teamId) {
      const managers = await this.prisma.teamMember.findMany({
        where: { teamId: r.teamId, isActive: true, userId: { not: null }, role: { in: [...MANAGER_ROLES] } },
        select: { userId: true },
      });
      for (const m of managers) if (m.userId) userIds.add(m.userId);
    }

    await this.notifications.createMany(
      [...userIds].map((userId) => ({
        userId,
        type: NotificationType.LEAGUE_PAYMENT_DUE,
        title: `${r.league.name}: ${what.toLowerCase()} due ${day}`,
        body: `${r.teamName} owes ${amount} for ${r.league.name}, due ${day}.`,
        link,
        metadata: { leagueId: payment.leagueId, registrationId: r.id, paymentId: payment.id },
      })),
    );

    const url = `${this.appUrl()}${link}`;
    await this.email.sendMail({
      to: r.contactEmail,
      subject: `${r.league.name}: ${what.toLowerCase()} due ${day}`,
      text: `Hi,\n\n${r.teamName} owes ${amount} for ${r.league.name} (${what.toLowerCase()}), due ${day}.\n\nPay online: ${url}\n`,
    });
  }

  private async viewById(registrationId: string) {
    const row = await this.prisma.leagueRegistration.findUniqueOrThrow({
      where: { id: registrationId },
      include: { payments: { orderBy: { createdAt: 'asc' } } },
    });
    return this.view(row);
  }

  private async requireOpen(leagueId: string) {
    const league = await this.prisma.league.findUnique({
      where: { id: leagueId },
      select: {
        id: true,
        stripeAccountId: true,
        stripePayoutsEnabled: true,
        registrationSettings: true,
      },
    });
    if (!league) throw new NotFoundException('League not found');

    const s = league.registrationSettings;
    if (
      !s ||
      !s.isOpen ||
      stripeState(league.stripeAccountId, league.stripePayoutsEnabled) !== 'READY'
    ) {
      throw new BadRequestException('Sign-up for this league is closed.');
    }

    const settings: RegistrationSettingsInput = {
      isOpen: s.isOpen,
      seasonFeeCents: s.seasonFeeCents,
      depositCents: s.depositCents,
      instalment1Cents: s.instalment1Cents,
      instalment1DueAt: s.instalment1DueAt,
      instalment2DueAt: s.instalment2DueAt,
      waiverText: s.waiverText,
      teamLimit: s.teamLimit,
    };
    return { league, settings };
  }

  private async assertHasRoom(leagueId: string, teamLimit: number | null): Promise<void> {
    if (teamLimit == null) return;
    const teams = await this.prisma.team.count({ where: { leagueId } });
    if (teams >= teamLimit) {
      throw new ConflictException('This league is full.');
    }
  }

  private async findUsableCode(leagueId: string, raw: string | null | undefined) {
    const code = raw ? normalizeCode(raw) : '';
    if (!code) return null;

    const found = await this.prisma.leagueDiscountCode.findUnique({
      where: { leagueId_code: { leagueId, code } },
    });
    if (!found) throw new BadRequestException('That code is not valid.');

    const state = codeState(found, new Date());
    if (state === 'EXPIRED') throw new BadRequestException('That code has expired.');
    if (state === 'USED_UP') throw new BadRequestException('That code has been used up.');
    if (state === 'INACTIVE') throw new BadRequestException('That code is not valid.');
    return found;
  }

  private async assertManagesTeam(userId: string, teamId: string): Promise<void> {
    if (await isAppAdmin(this.prisma, userId)) return;
    const membership = await this.prisma.teamMember.findFirst({
      where: { teamId, userId, isActive: true, role: { in: [...MANAGER_ROLES] } },
      select: { id: true },
    });
    if (!membership) {
      throw new ForbiddenException('Only a captain or general manager can register a team.');
    }
  }

  /** The person who signed up, the team's captains and the league's managers may act on a registration. */
  private async assertCanAct(
    userId: string,
    registration: { createdById: string | null; teamId: string | null; leagueId: string },
  ): Promise<void> {
    if (registration.createdById === userId) return;
    if (registration.teamId) {
      try {
        await this.assertManagesTeam(userId, registration.teamId);
        return;
      } catch {
        // fall through to the league manager check
      }
    }
    try {
      await this.leagues.assertUserIsLeagueManager(userId, registration.leagueId);
    } catch {
      throw new ForbiddenException('You cannot act on this registration.');
    }
  }

  private appUrl(): string {
    return (process.env.APP_URL ?? 'http://localhost:4200').replace(/\/$/, '');
  }

  private view(r: RegistrationRow) {
    const paidCents = r.payments
      .filter((p) => p.status === 'PAID')
      .reduce((sum, p) => sum + p.amountCents, 0);
    return {
      id: r.id,
      leagueId: r.leagueId,
      teamId: r.teamId,
      teamName: r.teamName,
      status: r.status,
      contactName: r.contactName,
      contactEmail: r.contactEmail,
      contactPhone: r.contactPhone,
      contactPosition: r.contactPosition,
      emergencyName: r.emergencyName,
      emergencyPhone: r.emergencyPhone,
      waiverAcceptedAt: r.waiverAcceptedAt.toISOString(),
      discountCode: r.discountCode,
      seasonFeeCents: r.seasonFeeCents,
      discountCents: r.discountCents,
      totalCents: r.totalCents,
      paidCents,
      canceledAt: r.canceledAt?.toISOString() ?? null,
      createdAt: r.createdAt.toISOString(),
      payments: r.payments.map((p) => ({
        id: p.id,
        kind: p.kind,
        amountCents: p.amountCents,
        dueAt: p.dueAt?.toISOString() ?? null,
        status: p.status,
        paidAt: p.paidAt?.toISOString() ?? null,
        paidMethod: p.paidMethod,
      })),
    };
  }
}
