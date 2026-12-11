import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { SuspensionLookupService } from '../../modules/suspensions/suspension-lookup.service';
import { LeaguesService } from '../leagues.service';
import { CreateLeagueSuspensionDto } from '../dto/create-league-suspension.dto';

const LIST_LIMIT = 100;

/** Start of the given day in UTC, so "2026-12-20" means the whole day. */
function dayStart(value: string): Date {
  return new Date(`${value.slice(0, 10)}T00:00:00.000Z`);
}

/**
 * Suspensions are discipline records, so only league managers (and app
 * admins) can see, add, lift or delete them. Other screens only learn that a
 * player is suspended, through the lookup service.
 */
@Injectable()
export class LeagueSuspensionsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly leagues: LeaguesService,
    private readonly lookup: SuspensionLookupService,
  ) {}

  async list(userId: string, leagueId: string) {
    await this.leagues.assertUserIsLeagueManager(userId, leagueId);

    const rows = await this.prisma.leagueSuspension.findMany({
      where: { leagueId },
      orderBy: { createdAt: 'desc' },
      take: LIST_LIMIT,
      select: {
        id: true,
        leagueId: true,
        memberId: true,
        reason: true,
        startsOn: true,
        games: true,
        endsOn: true,
        liftedAt: true,
        createdAt: true,
        member: { select: { displayName: true, teamId: true, team: { select: { name: true } } } },
      },
    });

    const now = new Date();

    return Promise.all(
      rows.map(async ({ member, ...row }) => {
        const { state, gamesLeft, gamesServed } = await this.lookup.describe(
          { ...row, member: { teamId: member.teamId } },
          now,
        );

        return {
          ...row,
          playerName: member.displayName,
          teamName: member.team.name,
          state,
          gamesLeft,
          gamesServed,
        };
      }),
    );
  }

  async create(userId: string, leagueId: string, dto: CreateLeagueSuspensionDto) {
    await this.leagues.assertUserIsLeagueManager(userId, leagueId);

    if (dto.games !== undefined && dto.endsOn !== undefined) {
      throw new BadRequestException('Give a number of games or an end date, not both.');
    }

    const startsOn = dto.startsOn ? dayStart(dto.startsOn) : new Date();
    const endsOn = dto.endsOn ? dayStart(dto.endsOn) : null;

    if (endsOn && endsOn.getTime() < dayStart(startsOn.toISOString()).getTime()) {
      throw new BadRequestException('The end date cannot be before the start date.');
    }

    // The player has to be on a team in this league.
    const member = await this.prisma.teamMember.findFirst({
      where: { id: dto.memberId, team: { leagueId } },
      select: { id: true },
    });

    if (!member) {
      throw new NotFoundException('Player not found in this league.');
    }

    return this.prisma.leagueSuspension.create({
      data: {
        leagueId,
        memberId: member.id,
        reason: dto.reason,
        startsOn,
        games: dto.games ?? null,
        endsOn,
        issuedById: userId,
      },
    });
  }

  /** Ends a suspension now. It stays in the list as history. */
  async lift(userId: string, leagueId: string, id: string) {
    await this.leagues.assertUserIsLeagueManager(userId, leagueId);
    await this.find(leagueId, id);

    return this.prisma.leagueSuspension.update({
      where: { id },
      data: { liftedAt: new Date() },
    });
  }

  /** For a mistake. Lifting keeps the record; this removes it. */
  async remove(userId: string, leagueId: string, id: string) {
    await this.leagues.assertUserIsLeagueManager(userId, leagueId);
    await this.find(leagueId, id);

    await this.prisma.leagueSuspension.delete({ where: { id } });
    return { deleted: true };
  }

  private async find(leagueId: string, id: string) {
    const found = await this.prisma.leagueSuspension.findFirst({
      where: { id, leagueId },
      select: { id: true },
    });

    if (!found) {
      throw new NotFoundException('Suspension not found.');
    }
  }
}
