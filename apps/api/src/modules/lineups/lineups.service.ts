import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  LeagueRole,
  NotificationType,
  ScoreSheetStatus,
  TeamRole,
} from '../../generated/prisma/client';
import { isAppAdmin } from '../../common/is-app-admin';
import { PrismaService } from '../../prisma/prisma.service';
import { NotificationsService } from '../notifications/notifications.service';
import { SuspensionLookupService } from '../suspensions/suspension-lookup.service';
import { QualificationLookupService } from '../qualifications/qualification-lookup.service';
import { lineupChanges, uniqueIds } from './lineup-rules';

/**
 * Who plays in a game. A captain or general manager (or the league's managers) picks
 * players from the team, mostly from those who said they are available, and confirms the
 * lineup. Confirming tells the players who are in. After that, any change tells the
 * players it touches. The score sheet then shows who was not in the confirmed lineup.
 */
@Injectable()
export class LineupsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly suspensions: SuspensionLookupService,
    private readonly qualifications: QualificationLookupService,
    private readonly notifications: NotificationsService,
  ) {}

  private async loadForUser(userId: string, gameId: string, teamId: string) {
    const game = await this.prisma.teamGame.findUnique({
      where: { id: gameId },
      select: {
        id: true,
        title: true,
        startsAt: true,
        leagueId: true,
        teamId: true,
        opponentTeamId: true,
        gameScoreSheet: { select: { status: true } },
      },
    });

    if (!game || (game.teamId !== teamId && game.opponentTeamId !== teamId)) {
      throw new NotFoundException('Game not found for this team.');
    }

    const team = await this.prisma.team.findUnique({
      where: { id: teamId },
      select: { id: true, name: true },
    });

    if (!team) {
      throw new NotFoundException('Team not found.');
    }

    const membership = await this.prisma.teamMember.findFirst({
      where: { userId, teamId, isActive: true },
      select: { role: true },
    });

    let canManage =
      membership?.role === TeamRole.CAPTAIN ||
      membership?.role === TeamRole.GENERAL_MANAGER;

    if (!canManage && game.leagueId) {
      const leagueManager = await this.prisma.leagueMember.findFirst({
        where: { userId, leagueId: game.leagueId, role: LeagueRole.LEAGUE_MANAGER },
        select: { id: true },
      });
      canManage = !!leagueManager;
    }

    if (!canManage && (await isAppAdmin(this.prisma, userId))) {
      canManage = true;
    }

    if (!membership && !canManage) {
      throw new ForbiddenException('Only people on this team can see its lineup.');
    }

    return {
      game,
      team,
      canManage,
      locked: game.gameScoreSheet?.status === ScoreSheetStatus.FINALIZED,
    };
  }

  private assertCanEdit(ctx: { canManage: boolean; locked: boolean }) {
    if (!ctx.canManage) {
      throw new ForbiddenException(
        'Only a captain, general manager or league manager can change the lineup.',
      );
    }
    if (ctx.locked) {
      throw new BadRequestException(
        'This game is finalized, so its lineup can no longer be changed.',
      );
    }
  }

  async get(userId: string, gameId: string, teamId: string) {
    const ctx = await this.loadForUser(userId, gameId, teamId);

    const lineup = await this.prisma.gameLineup.findUnique({
      where: { gameId_teamId: { gameId, teamId } },
      select: {
        confirmedAt: true,
        players: {
          select: {
            member: {
              select: { id: true, displayName: true, position: true, memberType: true },
            },
          },
        },
      },
    });

    const confirmed = !!lineup?.confirmedAt;
    const picked = (lineup?.players ?? []).map((p) => p.member);
    const pickedIds = new Set(picked.map((m) => m.id));

    const base = {
      gameId,
      teamId,
      canManage: ctx.canManage,
      locked: ctx.locked,
      confirmed,
      confirmedAt: lineup?.confirmedAt ?? null,
      // Players only see a lineup once it is confirmed; managers also see the draft.
      players: confirmed || ctx.canManage ? picked : [],
    };

    if (!ctx.canManage) {
      return { ...base, candidates: [] };
    }

    const members = await this.prisma.teamMember.findMany({
      where: { teamId, isActive: true },
      select: {
        id: true,
        displayName: true,
        position: true,
        memberType: true,
        availabilities: {
          where: { gameId },
          select: { status: true, note: true },
        },
      },
      orderBy: [{ memberType: 'asc' }, { displayName: 'asc' }],
    });

    const suspended = await this.suspensions.activeFor(members.map((m) => m.id));
    const missingQualifications = await this.qualifications.missingFor(members.map((m) => m.id));

    return {
      ...base,
      candidates: members.map((m) => ({
        memberId: m.id,
        displayName: m.displayName,
        position: m.position,
        memberType: m.memberType,
        availability: m.availabilities[0]?.status ?? null,
        note: m.availabilities[0]?.note ?? null,
        suspended: suspended.has(m.id),
        missingQualifications: missingQualifications.get(m.id) ?? [],
        selected: pickedIds.has(m.id),
      })),
    };
  }

  async save(userId: string, gameId: string, teamId: string, memberIds: string[]) {
    const ctx = await this.loadForUser(userId, gameId, teamId);
    this.assertCanEdit(ctx);

    const ids = uniqueIds(memberIds);
    await this.assertPlayable(teamId, ids);

    const existing = await this.prisma.gameLineup.findUnique({
      where: { gameId_teamId: { gameId, teamId } },
      select: { id: true, confirmedAt: true, players: { select: { memberId: true } } },
    });
    const before = existing?.players.map((p) => p.memberId) ?? [];

    await this.prisma.$transaction(async (tx) => {
      const lineup =
        existing ??
        (await tx.gameLineup.create({
          data: { gameId, teamId },
          select: { id: true, confirmedAt: true, players: { select: { memberId: true } } },
        }));

      await tx.gameLineupPlayer.deleteMany({
        where: { lineupId: lineup.id, memberId: { notIn: ids } },
      });
      const have = new Set(before);
      const fresh = ids.filter((id) => !have.has(id));
      if (fresh.length) {
        await tx.gameLineupPlayer.createMany({
          data: fresh.map((memberId) => ({ lineupId: lineup.id, memberId })),
          skipDuplicates: true,
        });
      }
    });

    // A confirmed lineup stays confirmed when it is edited, so the people it touches are told now.
    if (existing?.confirmedAt) {
      const { added, removed } = lineupChanges(before, ids);
      await this.tellPlayers(ctx, added, 'IN');
      await this.tellPlayers(ctx, removed, 'OUT');
    }

    return this.get(userId, gameId, teamId);
  }

  async confirm(userId: string, gameId: string, teamId: string) {
    const ctx = await this.loadForUser(userId, gameId, teamId);
    this.assertCanEdit(ctx);

    const lineup = await this.prisma.gameLineup.findUnique({
      where: { gameId_teamId: { gameId, teamId } },
      select: { id: true, confirmedAt: true, players: { select: { memberId: true } } },
    });

    const ids = lineup?.players.map((p) => p.memberId) ?? [];
    if (!lineup || ids.length === 0) {
      throw new BadRequestException('Pick at least one player before you confirm the lineup.');
    }

    await this.assertPlayable(teamId, ids);

    if (!lineup.confirmedAt) {
      await this.prisma.gameLineup.update({
        where: { id: lineup.id },
        data: { confirmedAt: new Date(), confirmedById: userId },
      });
      await this.tellPlayers(ctx, ids, 'IN');
    }

    return this.get(userId, gameId, teamId);
  }

  /** Back to a draft. Nobody is told; confirming again tells everyone who is in. */
  async reopen(userId: string, gameId: string, teamId: string) {
    const ctx = await this.loadForUser(userId, gameId, teamId);
    this.assertCanEdit(ctx);

    await this.prisma.gameLineup.updateMany({
      where: { gameId, teamId },
      data: { confirmedAt: null, confirmedById: null },
    });

    return this.get(userId, gameId, teamId);
  }

  /** For the score sheet: the confirmed lineup of each team in a game, by team id. */
  async confirmedForGame(gameId: string): Promise<Map<string, Set<string>>> {
    const rows = await this.prisma.gameLineup.findMany({
      where: { gameId, confirmedAt: { not: null } },
      select: { teamId: true, players: { select: { memberId: true } } },
    });
    return new Map(rows.map((r) => [r.teamId, new Set(r.players.map((p) => p.memberId))]));
  }

  private async assertPlayable(teamId: string, ids: string[]) {
    if (ids.length === 0) return;

    const members = await this.prisma.teamMember.findMany({
      where: { id: { in: ids }, teamId, isActive: true },
      select: { id: true, displayName: true },
    });

    if (members.length !== ids.length) {
      throw new BadRequestException('Every player in the lineup must be on this team.');
    }

    const suspended = await this.suspensions.activeFor(ids);
    const names = members.filter((m) => suspended.has(m.id)).map((m) => m.displayName);
    if (names.length) {
      throw new BadRequestException(
        `${names.join(', ')} ${names.length === 1 ? 'is' : 'are'} suspended and cannot be in the lineup.`,
      );
    }
  }

  private async tellPlayers(
    ctx: { game: { id: string; title: string; startsAt: Date }; team: { id: string; name: string } },
    memberIds: string[],
    kind: 'IN' | 'OUT',
  ) {
    if (!memberIds.length) return;

    const members = await this.prisma.teamMember.findMany({
      where: { id: { in: memberIds }, notifyByApp: true, userId: { not: null } },
      select: { userId: true },
    });
    const userIds = uniqueIds(members.map((m) => m.userId!).filter(Boolean));
    if (!userIds.length) return;

    const when = ctx.game.startsAt.toLocaleString();
    await this.notifications.createMany(
      userIds.map((userId) => ({
        userId,
        type: NotificationType.GAME_LINEUP,
        title:
          kind === 'IN'
            ? `You're in the lineup: ${ctx.game.title}`
            : `Lineup change: ${ctx.game.title}`,
        body:
          kind === 'IN'
            ? `${ctx.team.name} confirmed you for the game on ${when}.`
            : `You are no longer in the lineup for the game on ${when}.`,
        link: '/my-team',
        metadata: { gameId: ctx.game.id, teamId: ctx.team.id, kind },
      })),
    );
  }
}
