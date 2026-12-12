import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { NotificationType } from '../../generated/prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { EmailService } from '../../modules/email/email.service';
import { NotificationsService } from '../../modules/notifications/notifications.service';
import { LeaguesService } from '../leagues.service';
import { AcceptPlayerWaiverDto } from '../dto/league-player-waiver.dto';

export type WaiverStatus = 'CONFIRMED' | 'MISSING' | 'NO_ACCOUNT';

/**
 * Phase 5c: after a team is in a league, each player on its roster confirms the league's
 * waiver and gives an emergency contact on their own page. League managers see who is missing.
 */
@Injectable()
export class LeaguePlayerWaiversService {
  private readonly logger = new Logger(LeaguePlayerWaiversService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly leagues: LeaguesService,
    private readonly notifications: NotificationsService,
    private readonly email: EmailService,
  ) {}

  /** What a player sees: the waiver text, whether they are on a league team, and what they gave so far. */
  async offer(userId: string, leagueId: string) {
    const league = await this.requireLeague(leagueId);
    const teams = await this.teamsOf(userId, leagueId);
    const mine = await this.prisma.leaguePlayerWaiver.findUnique({
      where: { leagueId_userId: { leagueId, userId } },
    });
    const waiverText = league.registrationSettings?.waiverText ?? '';

    return {
      leagueId,
      leagueName: league.name,
      waiverText,
      onRoster: teams.length > 0,
      teams: teams.map((t) => t.name),
      accepted: mine
        ? {
            acceptedAt: mine.acceptedAt.toISOString(),
            emergencyName: mine.emergencyName,
            emergencyPhone: mine.emergencyPhone,
            // The league changed its waiver after this player accepted.
            waiverChanged: mine.waiverText !== waiverText,
          }
        : null,
    };
  }

  async accept(userId: string, leagueId: string, dto: AcceptPlayerWaiverDto) {
    const league = await this.requireLeague(leagueId);
    const waiverText = league.registrationSettings?.waiverText?.trim() ?? '';
    if (!waiverText) {
      throw new BadRequestException('This league has no waiver to accept.');
    }

    const memberships = await this.membershipsOf(userId, leagueId);
    if (!memberships.length) {
      throw new ForbiddenException('You are not on a team in this league.');
    }

    const now = new Date();
    await this.prisma.leaguePlayerWaiver.upsert({
      where: { leagueId_userId: { leagueId, userId } },
      create: {
        leagueId,
        userId,
        displayName: memberships[0].displayName,
        waiverText,
        acceptedAt: now,
        emergencyName: dto.emergencyName,
        emergencyPhone: dto.emergencyPhone,
      },
      update: {
        waiverText,
        acceptedAt: now,
        emergencyName: dto.emergencyName,
        emergencyPhone: dto.emergencyPhone,
      },
    });

    return this.offer(userId, leagueId);
  }

  /** League managers: every team's roster, with who has confirmed and who is missing. */
  async list(userId: string, leagueId: string) {
    await this.leagues.assertUserIsLeagueManager(userId, leagueId);
    const league = await this.requireLeague(leagueId);
    const currentText = league.registrationSettings?.waiverText ?? '';

    const [teams, waivers] = await Promise.all([
      this.prisma.team.findMany({
        where: { leagueId },
        orderBy: { name: 'asc' },
        select: {
          id: true,
          name: true,
          members: {
            where: { isActive: true },
            orderBy: { displayName: 'asc' },
            select: { id: true, displayName: true, position: true, role: true, userId: true, email: true },
          },
        },
      }),
      this.prisma.leaguePlayerWaiver.findMany({ where: { leagueId } }),
    ]);
    const byUser = new Map(waivers.map((w) => [w.userId, w]));

    // Count people, not roster rows: a player on two teams in the league is one person.
    const confirmedPeople = new Set<string>();
    const missingPeople = new Set<string>();
    let noAccount = 0;

    const rows = teams.map((team) => ({
      teamId: team.id,
      teamName: team.name,
      players: team.members.map((m) => {
        const w = m.userId ? byUser.get(m.userId) : undefined;
        const status: WaiverStatus = !m.userId ? 'NO_ACCOUNT' : w ? 'CONFIRMED' : 'MISSING';
        if (m.userId && status === 'CONFIRMED') confirmedPeople.add(m.userId);
        else if (m.userId) missingPeople.add(m.userId);
        else noAccount += 1;
        return {
          memberId: m.id,
          name: m.displayName,
          position: m.position ?? null,
          status,
          acceptedAt: w?.acceptedAt.toISOString() ?? null,
          waiverChanged: !!w && w.waiverText !== currentText,
          emergencyName: w?.emergencyName ?? null,
          emergencyPhone: w?.emergencyPhone ?? null,
        };
      }),
    }));

    return {
      leagueId,
      hasWaiver: !!currentText.trim(),
      confirmed: confirmedPeople.size,
      missing: missingPeople.size,
      noAccount,
      teams: rows,
    };
  }

  /** League managers: ask every player who has not confirmed to do it (in-app, and email when the player wants it). */
  async remind(userId: string, leagueId: string) {
    await this.leagues.assertUserIsLeagueManager(userId, leagueId);
    const league = await this.requireLeague(leagueId);
    if (!league.registrationSettings?.waiverText?.trim()) {
      throw new BadRequestException('Set the waiver text first.');
    }

    const [members, waivers] = await Promise.all([
      this.prisma.teamMember.findMany({
        where: { isActive: true, team: { leagueId } },
        select: { userId: true, email: true, notifyByEmail: true, team: { select: { name: true } } },
      }),
      this.prisma.leaguePlayerWaiver.findMany({ where: { leagueId }, select: { userId: true } }),
    ]);
    const done = new Set(waivers.map((w) => w.userId));

    const targets = new Map<string, { email: string | null; notifyByEmail: boolean; team: string }>();
    let noAccount = 0;
    for (const m of members) {
      if (!m.userId) {
        noAccount += 1;
        continue;
      }
      if (done.has(m.userId) || targets.has(m.userId)) continue;
      targets.set(m.userId, { email: m.email, notifyByEmail: m.notifyByEmail, team: m.team.name });
    }

    const link = `/leagues/${leagueId}/player-waiver`;
    await this.notifications.createMany(
      [...targets.keys()].map((id) => ({
        userId: id,
        type: NotificationType.LEAGUE_WAIVER_REQUEST,
        title: `${league.name}: confirm your waiver`,
        body: 'Please accept the league waiver and give an emergency contact.',
        link,
        metadata: { leagueId },
      })),
    );

    const url = `${(process.env.APP_URL ?? 'http://localhost:4200').replace(/\/$/, '')}${link}`;
    let emailed = 0;
    for (const t of targets.values()) {
      if (!t.notifyByEmail || !t.email) continue;
      try {
        await this.email.sendMail({
          to: t.email,
          subject: `${league.name}: confirm your waiver`,
          text: `Hi,\n\nPlease accept the ${league.name} waiver and give an emergency contact for ${t.team}.\n\n${url}\n`,
        });
        emailed += 1;
      } catch (err) {
        this.logger.error(`Waiver email failed: ${(err as Error).message}`);
      }
    }

    return { notified: targets.size, emailed, noAccount };
  }

  private async requireLeague(leagueId: string) {
    const league = await this.prisma.league.findUnique({
      where: { id: leagueId },
      select: { id: true, name: true, registrationSettings: { select: { waiverText: true } } },
    });
    if (!league) throw new NotFoundException('League not found');
    return league;
  }

  private membershipsOf(userId: string, leagueId: string) {
    return this.prisma.teamMember.findMany({
      where: { userId, isActive: true, team: { leagueId } },
      select: { displayName: true, team: { select: { id: true, name: true } } },
    });
  }

  private async teamsOf(userId: string, leagueId: string) {
    const memberships = await this.membershipsOf(userId, leagueId);
    return memberships.map((m) => m.team);
  }
}
