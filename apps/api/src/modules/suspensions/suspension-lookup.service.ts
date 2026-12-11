import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { SuspensionState, SuspensionTerms, suspensionState } from './suspension-rules';

export interface SuspensionRow extends SuspensionTerms {
  leagueId: string;
  member: { teamId: string };
}

export interface ActiveSuspension {
  id: string;
  reason: string;
  gamesLeft: number | null;
  endsOn: Date | null;
}

/**
 * Who is suspended right now. Shared by the league page, the spare invites and
 * the score sheet, so they all agree.
 */
@Injectable()
export class SuspensionLookupService {
  constructor(private readonly prisma: PrismaService) {}

  /** The active suspension of each member, by member id. Members who may play are left out. */
  async activeFor(
    memberIds: string[],
    now: Date = new Date(),
  ): Promise<Map<string, ActiveSuspension>> {
    const result = new Map<string, ActiveSuspension>();
    if (!memberIds.length) return result;

    const rows = await this.prisma.leagueSuspension.findMany({
      where: { memberId: { in: memberIds }, liftedAt: null, startsOn: { lte: now } },
      select: {
        id: true,
        memberId: true,
        leagueId: true,
        reason: true,
        startsOn: true,
        games: true,
        endsOn: true,
        liftedAt: true,
        member: { select: { teamId: true } },
      },
    });

    for (const row of rows) {
      const { state, gamesLeft } = await this.describe(row, now);
      if (state === 'ACTIVE' && !result.has(row.memberId)) {
        result.set(row.memberId, { id: row.id, reason: row.reason, gamesLeft, endsOn: row.endsOn });
      }
    }

    return result;
  }

  /** State and games left of one suspension. */
  async describe(
    row: SuspensionRow,
    now: Date = new Date(),
  ): Promise<{ state: SuspensionState; gamesLeft: number | null; gamesServed: number }> {
    const gamesServed = row.games === null ? 0 : await this.gamesServed(row);
    return { ...suspensionState(row, gamesServed, now), gamesServed };
  }

  /** Games the player's team has finished in this league since the suspension began. */
  private gamesServed(row: SuspensionRow): Promise<number> {
    return this.prisma.teamGame.count({
      where: {
        leagueId: row.leagueId,
        startsAt: { gte: row.startsOn },
        OR: [{ teamId: row.member.teamId }, { opponentTeamId: row.member.teamId }],
        gameScoreSheet: { is: { status: 'FINALIZED' } },
      },
    });
  }
}
