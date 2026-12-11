import { ScoresheetExtraction, ScoresheetPlayerExtraction, Tournament, TournamentGame, TournamentTeamPlayer } from '@hockeyspare/contracts';

/** One player's editable stat line for a game. */
export interface StatDraft {
  goals: number;
  assists: number;
  penaltyMins: number;
  plusMinus: number;
}

/** Stat lines being edited, keyed by team player id. */
export type StatDrafts = Record<string, StatDraft>;

/** Players of both teams in a game (empty for external teams with no roster). */
export function gameRoster(game: TournamentGame, teams: Tournament['teams']): TournamentTeamPlayer[] {
  const home = teams.find((t) => t.id === game.homeTeamId);
  const away = teams.find((t) => t.id === game.awayTeamId);

  return [...(home?.players ?? []), ...(away?.players ?? [])];
}

/** Starting stat lines for a roster: what is saved for the game, else zeros. */
export function draftsFromGame(game: TournamentGame, roster: TournamentTeamPlayer[]): StatDrafts {
  const drafts: StatDrafts = {};

  for (const player of roster) {
    const saved = game.playerStats?.find((stat) => stat.teamPlayerId === player.id);

    drafts[player.id] = {
      goals: saved?.goals ?? 0,
      assists: saved?.assists ?? 0,
      penaltyMins: saved?.penaltyMins ?? 0,
      plusMinus: saved?.plusMinus ?? 0,
    };
  }

  return drafts;
}

/**
 * Overlays a scoresheet scan on the stat lines. Players are matched to the
 * roster by name (ignoring case and outer spaces); the scan has no plus/minus,
 * so that stays as it was. Names that match nobody come back as `unmatched`.
 */
export function applyExtraction(
  drafts: StatDrafts,
  roster: TournamentTeamPlayer[],
  extraction: ScoresheetExtraction,
): { drafts: StatDrafts; unmatched: ScoresheetPlayerExtraction[] } {
  const next: StatDrafts = { ...drafts };
  const unmatched: ScoresheetPlayerExtraction[] = [];

  for (const extracted of extraction.players) {
    const match = roster.find(
      (player) => player.displayName.trim().toLowerCase() === extracted.name.trim().toLowerCase(),
    );

    if (match) {
      next[match.id] = {
        goals: extracted.goals,
        assists: extracted.assists,
        penaltyMins: extracted.penaltyMinutes,
        plusMinus: drafts[match.id]?.plusMinus ?? 0,
      };
    } else {
      unmatched.push(extracted);
    }
  }

  return { drafts: next, unmatched };
}
