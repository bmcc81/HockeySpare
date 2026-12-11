import { NotFoundException } from '@nestjs/common';
// The real classes pull in the generated Prisma client, which Jest cannot load.
jest.mock('../../prisma/prisma.service', () => ({ PrismaService: class {} }));
jest.mock('../leagues.service', () => ({ LeaguesService: class {} }));

import { PublicLeagueService } from './public-league.service';

const NOW = new Date('2026-12-11T12:00:00Z');
const game = (id: string, startsAt: string) => ({
  id,
  title: `Game ${id}`,
  startsAt: new Date(startsAt),
  opponent: null,
  team: { name: 'Hawks' },
  opponentTeam: { name: 'Owls' },
  arena: { name: 'Rink 1' },
});

function setup(opts: { league?: unknown; stats?: unknown[]; announcements?: unknown[] } = {}) {
  const calls: Record<string, any> = {};
  const prisma = {
    league: { findUnique: async () => (opts.league === undefined ? { id: 'l1', name: 'Metro', season: '2026-2027', isPublic: true } : opts.league) },
    teamGame: { findMany: async (a: unknown) => ((calls.upcoming = a), [game('g2', '2026-12-20T00:00:00Z')]) },
    gameScoreSheet: {
      findMany: async (a: unknown) => ((calls.sheets = a), [{ teamScore: 4, opponentScore: 2, game: game('g1', '2026-12-01T00:00:00Z') }]),
    },
    playerStat: { findMany: async (a: unknown) => ((calls.stats = a), opts.stats ?? []) },
    leagueAnnouncement: { findMany: async (a: unknown) => ((calls.announcements = a), opts.announcements ?? []) },
  };
  const leagues = { computeStandings: jest.fn(async () => [{ teamId: 't1', teamName: 'Hawks', points: 2 }]) };
  return { service: new PublicLeagueService(prisma as never, leagues as never), calls, leagues };
}

const stat = (memberId: string, name: string, team: string, goals: number, assists: number, extra: object = {}) => ({
  memberId,
  gamesPlayed: 1,
  goals,
  assists,
  penaltyMins: 0,
  member: { displayName: name },
  team: { name: team },
  ...extra,
});

describe('PublicLeagueService', () => {
  it('shows a public league', async () => {
    const { service, calls } = setup();
    const r = await service.get('l1', NOW);

    expect(r).toMatchObject({ id: 'l1', name: 'Metro', season: '2026-2027' });
    expect(r.standings).toEqual([{ teamId: 't1', teamName: 'Hawks', points: 2 }]);
    expect(r.upcoming[0]).toMatchObject({ id: 'g2', home: 'Hawks', away: 'Owls', arena: 'Rink 1' });
    expect(r.results[0]).toMatchObject({ id: 'g1', homeScore: 4, awayScore: 2 });
    // Only games from now on that have no result yet; only finalized results.
    expect(calls.upcoming.where).toMatchObject({ leagueId: 'l1', startsAt: { gte: NOW }, gameScoreSheet: null });
    expect(calls.sheets.where).toEqual({ leagueId: 'l1', status: 'FINALIZED' });
    expect(calls.stats.where).toEqual({ leagueId: 'l1', season: '2026-2027' });
  });

  it('treats a private league like a missing one', async () => {
    await expect(setup({ league: { id: 'l1', name: 'x', season: null, isPublic: false } }).service.get('l1')).rejects.toBeInstanceOf(NotFoundException);
    await expect(setup({ league: null }).service.get('l1')).rejects.toBeInstanceOf(NotFoundException);
  });

  it('ranks leaders by points, then goals, and leaves out players with no points', async () => {
    const { service } = setup({
      stats: [stat('a', 'Ann', 'Hawks', 1, 4), stat('b', 'Bob', 'Owls', 3, 2), stat('c', 'Cy', 'Owls', 0, 0), stat('d', 'Di', 'Hawks', 5, 0)],
    });
    const { leaders } = await service.get('l1', NOW);
    // All three have 5 points, so goals decide: Di 5, Bob 3, Ann 1. Cy has none and is left out.
    expect(leaders.map((l) => [l.playerName, l.points])).toEqual([['Di', 5], ['Bob', 5], ['Ann', 5]]);
  });

  it('adds up a player across seasons when the league has no season set', async () => {
    const { service, calls } = setup({
      league: { id: 'l1', name: 'Metro', season: null, isPublic: true },
      stats: [stat('a', 'Ann', 'Hawks', 1, 1), stat('a', 'Ann', 'Hawks', 2, 0)],
    });
    const { leaders } = await service.get('l1', NOW);
    expect(calls.stats.where).toEqual({ leagueId: 'l1' });
    expect(leaders).toEqual([{ playerName: 'Ann', teamName: 'Hawks', gamesPlayed: 2, goals: 3, assists: 1, points: 4, penaltyMins: 0 }]);
  });

  it('includes announcements, pinned first, without the author', async () => {
    const posts = [{ id: 'a1', title: 'Playoffs', body: 'Starts Friday', pinned: true, createdAt: NOW }];
    const { service, calls } = setup({ announcements: posts });
    const r = await service.get('l1', NOW);

    expect(r.announcements).toEqual(posts);
    expect(calls.announcements.where).toEqual({ leagueId: 'l1' });
    expect(calls.announcements.orderBy).toEqual([{ pinned: 'desc' }, { createdAt: 'desc' }]);
    expect(Object.keys(calls.announcements.select)).not.toContain('authorId');
  });

  it('exposes no contact details', async () => {
    const { service } = setup({ stats: [stat('a', 'Ann', 'Hawks', 1, 1)] });
    const json = JSON.stringify(await service.get('l1', NOW));
    expect(json).not.toMatch(/email|phone|userId/i);
  });
});
