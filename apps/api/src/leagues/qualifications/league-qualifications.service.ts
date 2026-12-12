import {
  BadRequestException,
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { EmailService } from '../../modules/email/email.service';
import { NotificationsService } from '../../modules/notifications/notifications.service';
import { NotificationType } from '../../generated/prisma/client';
import { LeaguesService } from '../leagues.service';
import {
  CreateLeagueOfficialDto,
  CreateLeagueQualificationDto,
  SetQualificationRecordDto,
} from '../dto/league-qualification.dto';
import { EXPIRING_DAYS, parseDay, qualificationState } from './qualification-rules';

type Cell = {
  qualificationId: string;
  state: 'VALID' | 'EXPIRING' | 'EXPIRED' | 'MISSING';
  recordId: string | null;
  grantedOn: string | null;
  expiresOn: string | null;
  note: string | null;
};

const day = (d: Date | null): string | null => (d ? d.toISOString().slice(0, 10) : null);

@Injectable()
export class LeagueQualificationsService {
  private readonly logger = new Logger(LeagueQualificationsService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly leagues: LeaguesService,
    private readonly notifications: NotificationsService,
    private readonly email: EmailService,
  ) {}

  private appUrl(): string {
    return (process.env.APP_URL ?? 'http://localhost:4200').replace(/\/$/, '');
  }

  /** League managers: every qualification, and where each player and official stands. */
  async overview(userId: string, leagueId: string, now: Date = new Date()) {
    await this.leagues.assertUserIsLeagueManager(userId, leagueId);

    const [qualifications, teams, officials, records] = await Promise.all([
      this.prisma.leagueQualification.findMany({
        where: { leagueId },
        orderBy: [{ appliesTo: 'asc' }, { name: 'asc' }],
      }),
      this.prisma.team.findMany({
        where: { leagueId },
        orderBy: { name: 'asc' },
        select: {
          id: true,
          name: true,
          members: {
            where: { isActive: true },
            orderBy: { displayName: 'asc' },
            select: { id: true, displayName: true, position: true },
          },
        },
      }),
      this.prisma.leagueOfficial.findMany({ where: { leagueId }, orderBy: { name: 'asc' } }),
      this.prisma.leagueQualificationRecord.findMany({ where: { leagueId } }),
    ]);

    const byHolder = new Map(
      records.map((r) => [`${r.qualificationId}:${r.memberId ?? r.officialId}`, r]),
    );
    const counts = { expiring: 0, expired: 0, missingRequired: 0 };

    const cellsFor = (holderId: string, kind: 'PLAYER' | 'OFFICIAL'): Cell[] =>
      qualifications
        .filter((q) => q.appliesTo === kind)
        .map((q) => {
          const r = byHolder.get(`${q.id}:${holderId}`);
          const state = qualificationState(r, now);
          if (state === 'EXPIRING') counts.expiring += 1;
          if (state === 'EXPIRED') counts.expired += 1;
          if ((state === 'MISSING' || state === 'EXPIRED') && q.required) counts.missingRequired += 1;
          return {
            qualificationId: q.id,
            state,
            recordId: r?.id ?? null,
            grantedOn: day(r?.grantedOn ?? null),
            expiresOn: day(r?.expiresOn ?? null),
            note: r?.note ?? null,
          };
        });

    return {
      leagueId,
      qualifications: qualifications.map((q) => ({
        id: q.id,
        name: q.name,
        appliesTo: q.appliesTo,
        required: q.required,
      })),
      teams: teams.map((t) => ({
        teamId: t.id,
        teamName: t.name,
        players: t.members.map((m) => ({
          id: m.id,
          name: m.displayName,
          detail: m.position ?? null,
          cells: cellsFor(m.id, 'PLAYER'),
        })),
      })),
      officials: officials.map((o) => ({
        id: o.id,
        name: o.name,
        detail: o.kind ?? null,
        cells: cellsFor(o.id, 'OFFICIAL'),
      })),
      counts,
    };
  }

  async createQualification(userId: string, leagueId: string, dto: CreateLeagueQualificationDto) {
    await this.leagues.assertUserIsLeagueManager(userId, leagueId);

    const name = dto.name.trim();
    if (!name) throw new BadRequestException('Give the qualification a name.');

    const clash = await this.prisma.leagueQualification.findFirst({
      where: { leagueId, name: { equals: name, mode: 'insensitive' } },
      select: { id: true },
    });
    if (clash) throw new ConflictException('This league already tracks a qualification with that name.');

    const q = await this.prisma.leagueQualification.create({
      data: { leagueId, name, appliesTo: dto.appliesTo, required: !!dto.required },
    });
    return { id: q.id, name: q.name, appliesTo: q.appliesTo, required: q.required };
  }

  async setRequired(userId: string, leagueId: string, qualificationId: string, required: boolean) {
    await this.leagues.assertUserIsLeagueManager(userId, leagueId);
    const q = await this.findQualification(leagueId, qualificationId);
    const updated = await this.prisma.leagueQualification.update({
      where: { id: q.id },
      data: { required },
    });
    return { id: updated.id, name: updated.name, appliesTo: updated.appliesTo, required: updated.required };
  }

  async deleteQualification(userId: string, leagueId: string, qualificationId: string) {
    await this.leagues.assertUserIsLeagueManager(userId, leagueId);
    const q = await this.findQualification(leagueId, qualificationId);
    await this.prisma.leagueQualification.delete({ where: { id: q.id } });
    return { deleted: true };
  }

  async createOfficial(userId: string, leagueId: string, dto: CreateLeagueOfficialDto) {
    await this.leagues.assertUserIsLeagueManager(userId, leagueId);
    const name = dto.name.trim();
    if (!name) throw new BadRequestException('Give the official a name.');
    const o = await this.prisma.leagueOfficial.create({
      data: { leagueId, name, email: dto.email?.trim().toLowerCase() || null, kind: dto.kind?.trim() || null },
    });
    return { id: o.id, name: o.name, email: o.email, kind: o.kind };
  }

  async deleteOfficial(userId: string, leagueId: string, officialId: string) {
    await this.leagues.assertUserIsLeagueManager(userId, leagueId);
    const o = await this.prisma.leagueOfficial.findFirst({ where: { id: officialId, leagueId }, select: { id: true } });
    if (!o) throw new NotFoundException('Official not found.');
    await this.prisma.leagueOfficial.delete({ where: { id: o.id } });
    return { deleted: true };
  }

  /** Records (or changes) one person's hold on a qualification. */
  async setRecord(userId: string, leagueId: string, qualificationId: string, dto: SetQualificationRecordDto) {
    await this.leagues.assertUserIsLeagueManager(userId, leagueId);
    const q = await this.findQualification(leagueId, qualificationId);

    if (!!dto.memberId === !!dto.officialId) {
      throw new BadRequestException('Pick one person: a player or an official.');
    }

    let grantedOn: Date | null;
    let expiresOn: Date | null;
    try {
      grantedOn = parseDay(dto.grantedOn);
      expiresOn = parseDay(dto.expiresOn);
    } catch (err) {
      throw new BadRequestException((err as Error).message);
    }
    if (grantedOn && expiresOn && expiresOn < grantedOn) {
      throw new BadRequestException('The expiry date cannot be before the date it was granted.');
    }

    if (dto.memberId) {
      if (q.appliesTo !== 'PLAYER') throw new BadRequestException('This qualification is for officials.');
      const member = await this.prisma.teamMember.findFirst({
        where: { id: dto.memberId, isActive: true, team: { leagueId } },
        select: { id: true },
      });
      if (!member) throw new NotFoundException('That player is not on a team in this league.');
    } else {
      if (q.appliesTo !== 'OFFICIAL') throw new BadRequestException('This qualification is for players.');
      const official = await this.prisma.leagueOfficial.findFirst({
        where: { id: dto.officialId, leagueId },
        select: { id: true },
      });
      if (!official) throw new NotFoundException('Official not found.');
    }

    const holder = dto.memberId ? { memberId: dto.memberId } : { officialId: dto.officialId };
    const existing = await this.prisma.leagueQualificationRecord.findFirst({
      where: { qualificationId, ...holder },
    });
    const note = dto.note?.trim() || null;

    const record = existing
      ? await this.prisma.leagueQualificationRecord.update({
          where: { id: existing.id },
          data: {
            grantedOn,
            expiresOn,
            note,
            recordedById: userId,
            // A new expiry date earns a new reminder.
            reminderSentAt:
              existing.expiresOn?.getTime() === expiresOn?.getTime() ? existing.reminderSentAt : null,
          },
        })
      : await this.prisma.leagueQualificationRecord.create({
          data: { leagueId, qualificationId, ...holder, grantedOn, expiresOn, note, recordedById: userId },
        });

    return { id: record.id, state: qualificationState(record) };
  }

  async deleteRecord(userId: string, leagueId: string, recordId: string) {
    await this.leagues.assertUserIsLeagueManager(userId, leagueId);
    const r = await this.prisma.leagueQualificationRecord.findFirst({
      where: { id: recordId, leagueId },
      select: { id: true },
    });
    if (!r) throw new NotFoundException('Record not found.');
    await this.prisma.leagueQualificationRecord.delete({ where: { id: r.id } });
    return { deleted: true };
  }

  /** A player's own qualifications in this league (every player qualification, held or not). */
  async mine(userId: string, leagueId: string, now: Date = new Date()) {
    const league = await this.prisma.league.findUnique({ where: { id: leagueId }, select: { id: true, name: true } });
    if (!league) throw new NotFoundException('League not found');

    const members = await this.prisma.teamMember.findMany({
      where: { userId, isActive: true, team: { leagueId } },
      select: { id: true },
    });
    if (!members.length) {
      return { leagueId, leagueName: league.name, onRoster: false, items: [] };
    }

    const [qualifications, records] = await Promise.all([
      this.prisma.leagueQualification.findMany({ where: { leagueId, appliesTo: 'PLAYER' }, orderBy: { name: 'asc' } }),
      this.prisma.leagueQualificationRecord.findMany({
        where: { memberId: { in: members.map((m) => m.id) } },
      }),
    ]);

    return {
      leagueId,
      leagueName: league.name,
      onRoster: true,
      items: qualifications.map((q) => {
        // A player on two teams may have two records; the one that expires last counts.
        const mine = records
          .filter((r) => r.qualificationId === q.id)
          .sort((a, b) => (b.expiresOn?.getTime() ?? Infinity) - (a.expiresOn?.getTime() ?? Infinity))[0];
        return {
          qualificationId: q.id,
          name: q.name,
          required: q.required,
          state: qualificationState(mine, now),
          grantedOn: day(mine?.grantedOn ?? null),
          expiresOn: day(mine?.expiresOn ?? null),
          note: mine?.note ?? null,
        };
      }),
    };
  }

  /** Reminds holders whose qualification expires within a month. Each expiry date is reminded once. */
  async sendExpiryReminders(now: Date = new Date()): Promise<number> {
    const startToday = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate());
    const horizon = new Date(startToday + (EXPIRING_DAYS + 1) * 24 * 60 * 60 * 1000);

    const due = await this.prisma.leagueQualificationRecord.findMany({
      where: {
        reminderSentAt: null,
        expiresOn: { not: null, gte: new Date(startToday), lt: horizon },
      },
      include: {
        qualification: { select: { name: true } },
        league: { select: { name: true } },
        member: { select: { userId: true, email: true, notifyByApp: true, notifyByEmail: true, isActive: true } },
        official: { select: { email: true } },
      },
      take: 200,
    });

    let sent = 0;
    for (const r of due) {
      // Claim first, so two runs at once (or a restart) never send twice.
      const claim = await this.prisma.leagueQualificationRecord.updateMany({
        where: { id: r.id, reminderSentAt: null },
        data: { reminderSentAt: now },
      });
      if (claim.count === 0) continue;
      if (r.member && !r.member.isActive) continue;

      try {
        const when = r.expiresOn!.toISOString().slice(0, 10);
        const title = `${r.qualification.name} expires ${when}`;
        const body = `Your ${r.qualification.name} for ${r.league.name} expires on ${when}.`;

        if (r.member?.userId && r.member.notifyByApp) {
          await this.notifications.createMany([
            {
              userId: r.member.userId,
              type: NotificationType.LEAGUE_QUALIFICATION_EXPIRING,
              title,
              body,
              link: `/leagues/${r.leagueId}/qualifications`,
              metadata: { leagueId: r.leagueId, recordId: r.id },
            },
          ]);
        }

        const to = r.member ? (r.member.notifyByEmail ? r.member.email : null) : r.official?.email;
        if (to) {
          await this.email.sendMail({
            to,
            subject: `${r.league.name}: ${title}`,
            text: `Hi,\n\n${body} Please renew it and tell your league manager.\n\n${this.appUrl()}\n`,
          });
        }
        sent += 1;
      } catch (err) {
        this.logger.error(`Qualification reminder ${r.id} failed: ${(err as Error).message}`);
      }
    }
    return sent;
  }

  private async findQualification(leagueId: string, qualificationId: string) {
    const q = await this.prisma.leagueQualification.findFirst({ where: { id: qualificationId, leagueId } });
    if (!q) throw new NotFoundException('Qualification not found.');
    return q;
  }
}
