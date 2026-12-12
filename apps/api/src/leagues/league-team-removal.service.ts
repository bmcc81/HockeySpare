import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { LeaguesService } from './leagues.service';

/** A league manager takes a team out of the league, or deletes a team that has no players with accounts. */
@Injectable()
export class LeagueTeamRemovalService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly leagues: LeaguesService,
  ) {}

  async remove(
    userId: string,
    leagueId: string,
    teamId: string,
    permanent: boolean,
  ) {
    await this.leagues.assertUserIsLeagueManager(userId, leagueId);

    const team = await this.prisma.team.findFirst({
      where: { id: teamId, leagueId },
      select: { id: true, name: true },
    });

    if (!team) {
      throw new NotFoundException('Team not found in this league.');
    }

    const activeRegistration = await this.prisma.leagueRegistration.findFirst({
      where: { leagueId, teamId, status: 'ACTIVE' },
      select: { id: true },
    });

    if (activeRegistration) {
      throw new BadRequestException(
        'This team has an active registration. Cancel the registration first (it can refund the deposit), then remove the team.',
      );
    }

    if (permanent) {
      const withAccounts = await this.prisma.teamMember.count({
        where: { teamId, isActive: true, userId: { not: null } },
      });

      if (withAccounts > 0) {
        throw new BadRequestException(
          'This team has players with accounts, so it cannot be deleted here. Remove it from the league instead.',
        );
      }

      await this.prisma.team.delete({ where: { id: teamId } });

      return { teamId, name: team.name, removed: true, deleted: true };
    }

    // The team and its players stay; its games leave the league's schedule with it.
    await this.prisma.$transaction([
      this.prisma.teamGame.updateMany({
        where: { leagueId, teamId },
        data: { leagueId: null },
      }),
      this.prisma.teamGame.updateMany({
        where: { leagueId, opponentTeamId: teamId },
        data: { opponentTeamId: null },
      }),
      this.prisma.team.update({
        where: { id: teamId },
        data: { leagueId: null },
      }),
    ]);

    return { teamId, name: team.name, removed: true, deleted: false };
  }
}
