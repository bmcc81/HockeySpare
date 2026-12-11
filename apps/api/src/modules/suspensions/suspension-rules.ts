/** What a suspension is doing right now. Pure, so it is easy to test. */
export type SuspensionState = 'LIFTED' | 'UPCOMING' | 'ACTIVE' | 'SERVED';

export interface SuspensionTerms {
  startsOn: Date;
  games: number | null;
  endsOn: Date | null;
  liftedAt: Date | null;
}

const DAY_MS = 24 * 60 * 60 * 1000;

/**
 * - Lifted by a manager: LIFTED.
 * - Not started yet: UPCOMING.
 * - Counted in games: ACTIVE until the team has played `games` finalized games
 *   since it started, then SERVED.
 * - Ending on a day: ACTIVE through that whole day (UTC), then SERVED.
 * - Neither: ACTIVE until a manager lifts it.
 */
export function suspensionState(
  s: SuspensionTerms,
  gamesServed: number,
  now: Date,
): { state: SuspensionState; gamesLeft: number | null } {
  if (s.liftedAt) return { state: 'LIFTED', gamesLeft: null };
  if (s.startsOn.getTime() > now.getTime()) {
    return { state: 'UPCOMING', gamesLeft: s.games };
  }

  if (s.games !== null) {
    const left = Math.max(0, s.games - gamesServed);
    return { state: left > 0 ? 'ACTIVE' : 'SERVED', gamesLeft: left };
  }

  if (s.endsOn) {
    const over = now.getTime() >= s.endsOn.getTime() + DAY_MS;
    return { state: over ? 'SERVED' : 'ACTIVE', gamesLeft: null };
  }

  return { state: 'ACTIVE', gamesLeft: null };
}
