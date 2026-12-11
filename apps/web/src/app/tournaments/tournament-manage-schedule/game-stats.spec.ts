import { applyExtraction, draftsFromGame, gameRoster } from './game-stats';

const players = (teamId: string, names: string[]) =>
  names.map((n, i) => ({ id: `${teamId}-${i}`, teamId, displayName: n })) as never[];

const teams = [
  { id: 'h', players: players('h', ['Pat Skater', 'Sam Goalie']) },
  { id: 'a', players: players('a', ['Alex Winger']) },
  { id: 'x', players: players('x', ['Not Playing']) },
] as never;

const game = {
  homeTeamId: 'h',
  awayTeamId: 'a',
  playerStats: [{ teamPlayerId: 'h-0', goals: 2, assists: 1, penaltyMins: 4, plusMinus: 3 }],
} as never;

describe('game stats helpers', () => {
  it('gameRoster lists the home and away players only', () => {
    expect(gameRoster(game, teams).map((p) => p.id)).toEqual(['h-0', 'h-1', 'a-0']);
  });

  it('gameRoster is empty for external teams', () => {
    expect(gameRoster({ homeTeamId: null, awayTeamId: null } as never, teams)).toEqual([]);
  });

  it('draftsFromGame uses saved stats and zeros for everyone else', () => {
    const drafts = draftsFromGame(game, gameRoster(game, teams));

    expect(drafts['h-0']).toEqual({ goals: 2, assists: 1, penaltyMins: 4, plusMinus: 3 });
    expect(drafts['a-0']).toEqual({ goals: 0, assists: 0, penaltyMins: 0, plusMinus: 0 });
  });

  it('applyExtraction matches names loosely, keeps plus/minus, and reports the rest', () => {
    const roster = gameRoster(game, teams);
    const base = draftsFromGame(game, roster);

    const { drafts, unmatched } = applyExtraction(base, roster, {
      players: [
        { name: '  pat SKATER ', goals: 5, assists: 0, penaltyMinutes: 2 },
        { name: 'Mystery Man', goals: 1, assists: 1, penaltyMinutes: 0 },
      ],
    } as never);

    expect(drafts['h-0']).toEqual({ goals: 5, assists: 0, penaltyMins: 2, plusMinus: 3 });
    expect(unmatched.map((p) => p.name)).toEqual(['Mystery Man']);
    expect(base['h-0'].goals).toBe(2); // input not mutated
  });
});
