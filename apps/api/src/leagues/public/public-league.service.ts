import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { LeaguesService } from '../leagues.service';

export interface PublicLeagueGame {
  id: string;
  startsAt: Date;
  title: string;
  home: string;
  away: string;
  arena: string | null;
}

export interface PublicLeagueResult extends PublicLeagueGame {
  homeScore: number;
  awayScore: number;
}

export interface PublicLeagueLeader {
  playerName: string;
  teamName: string;
  gamesPlayed: number;
  goals: number;
  assists: number;
  points: number;
  penaltyMins: number;
}

const UPCOMING_LIMIT = 50;
const RESULTS_LIMIT = 30;
const LEADERS_LIMIT = 20;
const ANNOUNCEMENTS_LIMIT = 10;

/**
 * What anyone with the link may see about a league that has turned its public
 * page on: team names, standings, schedule, scores and player leaders. No
 * emails, phone numbers, rosters or members.
 */
@Injectable()
export class PublicLeagueService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly leagues: LeaguesService,
  ) {}

  async get(leagueId: string, now: Date = new Date()) {
    const league = await this.prisma.league.findUnique({
      where: { id: leagueId },
      select: { id: true, name: true, season: true, isPublic: true },
    });

    // A private league looks exactly like one that does not exist.
    if (!league || !league.isPublic) {
      throw new NotFoundException('League not found.');
    }

    const [standings, upcoming, sheets, stats, announcements] = await Promise.all([
      this.leagues.computeStandings(leagueId),
      this.prisma.teamGame.findMany({
        where: { leagueId, startsAt: { gte: now }, gameScoreSheet: null },
        orderBy: { startsAt: 'asc' },
        take: UPCOMING_LIMIT,
        select: {
          id: true,
          title: true,
          startsAt: true,
          opponent: true,
          team: { select: { name: true } },
          opponentTeam: { select: { name: true } },
          arena: { select: { name: true } },
        },
      }),
      this.prisma.gameScoreSheet.findMany({
        where: { leagueId, status: 'FINALIZED' },
        orderBy: { game: { startsAt: 'desc' } },
        take: RESULTS_LIMIT,
        select: {
          teamScore: true,
          opponentScore: true,
          game: {
            select: {
              id: true,
              title: true,
              startsAt: true,
              opponent: true,
              team: { select: { name: true } },
              opponentTeam: { select: { name: true } },
              arena: { select: { name: true } },
            },
          },
        },
      }),
      this.prisma.playerStat.findMany({
        where: { leagueId, ...(league.season ? { season: league.season } : {}) },
        select: {
          memberId: true,
          gamesPlayed: true,
          goals: true,
          assists: true,
          penaltyMins: true,
          member: { select: { displayName: true } },
          team: { select: { name: true } },
        },
      }),
      // Pinned first, then newest. The author is not shown.
      this.prisma.leagueAnnouncement.findMany({
        where: { leagueId },
        orderBy: [{ pinned: 'desc' }, { createdAt: 'desc' }],
        take: ANNOUNCEMENTS_LIMIT,
        select: { id: true, title: true, body: true, pinned: true, createdAt: true },
      }),
    ]);

    type GameRow = (typeof upcoming)[number];
    const toGame = (g: GameRow): PublicLeagueGame => ({
      id: g.id,
      startsAt: g.startsAt,
      title: g.title,
      home: g.team.name,
      away: g.opponentTeam?.name ?? g.opponent ?? '',
      arena: g.arena?.name ?? null,
    });

    const results: PublicLeagueResult[] = sheets.map((s) => ({
      ...toGame(s.game),
      homeScore: s.teamScore,
      awayScore: s.opponentScore,
    }));

    // A player can have several rows (one per season) when the league has no season set.
    const byMember = new Map<string, PublicLeagueLeader>();
    for (const row of stats) {
      const leader = byMember.get(row.memberId) ?? {
        playerName: row.member.displayName,
        teamName: row.team.name,
        gamesPlayed: 0,
        goals: 0,
        assists: 0,
        points: 0,
        penaltyMins: 0,
      };
      leader.gamesPlayed += row.gamesPlayed;
      leader.goals += row.goals;
      leader.assists += row.assists;
      leader.points = leader.goals + leader.assists;
      leader.penaltyMins += row.penaltyMins;
      byMember.set(row.memberId, leader);
    }

    const leaders = [...byMember.values()]
      .filter((l) => l.points > 0)
      .sort((a, b) => b.points - a.points || b.goals - a.goals || a.playerName.localeCompare(b.playerName))
      .slice(0, LEADERS_LIMIT);

    return {
      id: league.id,
      name: league.name,
      season: league.season,
      standings,
      upcoming: upcoming.map(toGame),
      results,
      leaders,
      announcements,
    };
  }
}
