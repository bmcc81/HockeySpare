import { suspensionState } from './suspension-rules';

const NOW = new Date('2026-12-15T15:00:00Z');
const base = { startsOn: new Date('2026-12-10T00:00:00Z'), games: null, endsOn: null, liftedAt: null };

describe('suspensionState', () => {
  it('is over once lifted, whatever else is set', () => {
    expect(suspensionState({ ...base, liftedAt: new Date('2026-12-12T00:00:00Z') }, 0, NOW).state).toBe('LIFTED');
  });

  it('has not started when it begins in the future', () => {
    expect(suspensionState({ ...base, startsOn: new Date('2026-12-20T00:00:00Z'), games: 3 }, 0, NOW)).toEqual({ state: 'UPCOMING', gamesLeft: 3 });
  });

  it('counts games: active until the team has played them all', () => {
    const s = { ...base, games: 3 };
    expect(suspensionState(s, 0, NOW)).toEqual({ state: 'ACTIVE', gamesLeft: 3 });
    expect(suspensionState(s, 2, NOW)).toEqual({ state: 'ACTIVE', gamesLeft: 1 });
    expect(suspensionState(s, 3, NOW)).toEqual({ state: 'SERVED', gamesLeft: 0 });
    expect(suspensionState(s, 9, NOW)).toEqual({ state: 'SERVED', gamesLeft: 0 }); // never negative
  });

  it('ending on a day lasts through that whole day, in UTC', () => {
    const s = { ...base, endsOn: new Date('2026-12-15T00:00:00Z') };
    expect(suspensionState(s, 0, new Date('2026-12-15T23:59:00Z')).state).toBe('ACTIVE');
    expect(suspensionState(s, 0, new Date('2026-12-16T00:00:00Z')).state).toBe('SERVED');
  });

  it('with no games and no end day, lasts until a manager lifts it', () => {
    expect(suspensionState(base, 0, new Date('2030-01-01T00:00:00Z')).state).toBe('ACTIVE');
  });
});
