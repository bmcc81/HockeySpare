import { Injectable, Logger, NotFoundException } from '@nestjs/common';
import { NotificationType } from '../../generated/prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { EmailService } from '../../modules/email/email.service';
import { NotificationsService } from '../../modules/notifications/notifications.service';
import { LeaguesService } from '../leagues.service';
import { CreateLeagueAnnouncementDto } from '../dto/create-league-announcement.dto';

const LIST_LIMIT = 50;
const MAX_EMAILS = 500;
const PREVIEW_LENGTH = 140;

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function preview(text: string): string {
  const flat = text.replace(/\s+/g, ' ').trim();
  return flat.length > PREVIEW_LENGTH ? `${flat.slice(0, PREVIEW_LENGTH - 1)}…` : flat;
}

/**
 * League announcements. Managers post, pin and delete; anyone in the league can
 * read them. A post can also be sent to the league's people, who are its league
 * members plus every active team member. The author is never notified.
 */
@Injectable()
export class LeagueAnnouncementsService {
  private readonly logger = new Logger(LeagueAnnouncementsService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly leagues: LeaguesService,
    private readonly notifications: NotificationsService,
    private readonly email: EmailService,
  ) {}

  async list(userId: string, leagueId: string) {
    await this.leagues.getById(userId, leagueId); // throws if the user cannot see the league

    const rows = await this.prisma.leagueAnnouncement.findMany({
      where: { leagueId },
      orderBy: [{ pinned: 'desc' }, { createdAt: 'desc' }],
      take: LIST_LIMIT,
      select: {
        id: true,
        leagueId: true,
        title: true,
        body: true,
        pinned: true,
        createdAt: true,
        author: { select: { firstName: true, lastName: true } },
      },
    });

    return rows.map(({ author, ...row }) => ({
      ...row,
      authorName: [author?.firstName, author?.lastName].filter(Boolean).join(' ') || null,
    }));
  }

  async create(userId: string, leagueId: string, dto: CreateLeagueAnnouncementDto) {
    await this.leagues.assertUserIsLeagueManager(userId, leagueId);

    const league = await this.prisma.league.findUnique({
      where: { id: leagueId },
      select: { name: true },
    });

    const announcement = await this.prisma.leagueAnnouncement.create({
      data: {
        leagueId,
        authorId: userId,
        title: dto.title,
        body: dto.body,
        pinned: dto.pinned ?? false,
      },
    });

    const notifyByApp = dto.notifyByApp ?? true;
    const notifyByEmail = dto.notifyByEmail ?? false;
    const sent = { app: 0, email: 0 };

    if (notifyByApp || notifyByEmail) {
      const people = await this.recipients(leagueId, userId);

      if (notifyByApp && people.userIds.length) {
        await this.notifications.createMany(
          people.userIds.map((id) => ({
            userId: id,
            type: NotificationType.LEAGUE_ANNOUNCEMENT,
            title: `${league?.name ?? 'League'}: ${dto.title}`,
            body: preview(dto.body),
            link: `/leagues/${leagueId}`,
            metadata: { leagueId, announcementId: announcement.id },
          })),
        );
        sent.app = people.userIds.length;
      }

      if (notifyByEmail) {
        sent.email = await this.sendEmails(
          people.emails.slice(0, MAX_EMAILS),
          league?.name ?? 'your league',
          leagueId,
          dto,
        );
      }
    }

    return { announcement, sent };
  }

  async setPinned(userId: string, leagueId: string, announcementId: string, pinned: boolean) {
    await this.leagues.assertUserIsLeagueManager(userId, leagueId);
    await this.find(leagueId, announcementId);

    return this.prisma.leagueAnnouncement.update({
      where: { id: announcementId },
      data: { pinned },
    });
  }

  async remove(userId: string, leagueId: string, announcementId: string) {
    await this.leagues.assertUserIsLeagueManager(userId, leagueId);
    await this.find(leagueId, announcementId);

    await this.prisma.leagueAnnouncement.delete({ where: { id: announcementId } });
    return { deleted: true };
  }

  /** An announcement from another league is "not found", never editable here. */
  private async find(leagueId: string, announcementId: string) {
    const found = await this.prisma.leagueAnnouncement.findFirst({
      where: { id: announcementId, leagueId },
      select: { id: true },
    });

    if (!found) {
      throw new NotFoundException('Announcement not found.');
    }
  }

  /** Everyone an announcement can reach, minus the author. */
  async recipients(leagueId: string, authorId: string) {
    const [members, teamMembers] = await Promise.all([
      this.prisma.leagueMember.findMany({
        where: { leagueId },
        select: { userId: true, user: { select: { email: true } } },
      }),
      this.prisma.teamMember.findMany({
        where: { team: { leagueId }, isActive: true },
        select: { userId: true, email: true, user: { select: { email: true } } },
      }),
    ]);

    const userIds = new Set<string>();
    const emails = new Set<string>();

    for (const m of members) {
      userIds.add(m.userId);
      if (m.user?.email) emails.add(m.user.email.toLowerCase());
    }

    for (const m of teamMembers) {
      if (m.userId) userIds.add(m.userId);
      const address = m.user?.email ?? m.email;
      if (address) emails.add(address.toLowerCase());
    }

    userIds.delete(authorId);

    // Drop the author's own address too.
    const author = await this.prisma.user.findUnique({
      where: { id: authorId },
      select: { email: true },
    });
    if (author?.email) emails.delete(author.email.toLowerCase());

    return { userIds: [...userIds], emails: [...emails] };
  }

  private async sendEmails(
    addresses: string[],
    leagueName: string,
    leagueId: string,
    dto: CreateLeagueAnnouncementDto,
  ): Promise<number> {
    const appUrl = (process.env.APP_URL ?? 'http://localhost:4200').replace(/\/$/, '');
    const link = `${appUrl}/leagues/${leagueId}`;
    let sent = 0;

    for (const to of addresses) {
      try {
        await this.email.sendMail({
          to,
          subject: `${leagueName}: ${dto.title}`,
          text: `${dto.title}\n\n${dto.body}\n\nOpen the league: ${link}`,
          html:
            `<h2>${escapeHtml(dto.title)}</h2>` +
            `<p style="white-space:pre-wrap">${escapeHtml(dto.body)}</p>` +
            `<p><a href="${link}">Open ${escapeHtml(leagueName)} on HockeySpare</a></p>`,
        });
        sent += 1;
      } catch (err) {
        // One bad address must not stop the rest, or undo the post.
        this.logger.warn(`Announcement email to ${to} failed: ${(err as Error).message}`);
      }
    }

    return sent;
  }
}
