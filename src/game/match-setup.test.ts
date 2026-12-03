import { describe, expect, test, vi } from 'vitest';
import {
  DEFAULT_SETUP,
  defaultRoster,
  lineupAbilities,
  MATCH_FORMATS,
  MODES,
  parseRoster,
  readMatchSetup,
  saveMatchSetup,
  TEAMS,
} from './match-setup';
import { createPracticeInnings } from './practice-innings';

describe('match setup', () => {
  test('1997 stores its own lengths and picture mode without changing existing 2027 saves', () => {
    const storage = new Map<string, string>();
    vi.stubGlobal('localStorage', {
      getItem: (key: string) => storage.get(key),
      setItem: (key: string, value: string) => storage.set(key, value),
    });
    try {
      expect(readMatchSetup('1997')).toMatchObject({ overs: 5, venue: 'oval' });
      expect(MATCH_FORMATS['1997'].overs).toEqual([5, 10, 20, 50]);
      const modern = { ...DEFAULT_SETUP, overs: 20 as const };
      saveMatchSetup(modern);
      const classic = { ...DEFAULT_SETUP, overs: 50 as const, aspect: '4:3' as const };
      saveMatchSetup(classic, '1997');
      expect(readMatchSetup()).toEqual(modern);
      expect(readMatchSetup('1997')).toEqual(classic);
    } finally {
      vi.unstubAllGlobals();
    }
  });
  test('every default XI has the required players and an exact JSON round trip', () => {
    for (const team of TEAMS) {
      for (const mode of MODES) {
        const roster = defaultRoster(team, mode);
        expect(parseRoster(JSON.parse(JSON.stringify(roster)), team, mode)).toEqual(roster);
        expect(new Set(roster.slice(0, 11).map(({ gender }) => gender)).size).toBe(
          mode === 'mixed' ? 2 : 1,
        );
      }
    }
  });

  test('rejects illegal XIs and retains the real abilities after changing batting order', () => {
    const roster = defaultRoster('India', 'mixed');
    const keeper = roster[4];
    if (!keeper) throw new Error('Missing fixture keeper');
    const reordered = [keeper, ...roster.filter(({ id }) => id !== keeper.id)];
    expect(lineupAbilities('India', parseRoster(reordered, 'India', 'mixed'))[0]?.keeper).toBe(
      true,
    );
    expect(() => parseRoster([...reordered.slice(1), keeper], 'India', 'mixed')).toThrow(
      'wicketkeeper',
    );
    expect(() =>
      parseRoster(
        roster.map((player) => ({ ...player, gender: 'male' })),
        'India',
        'mixed',
      ),
    ).toThrow('Mixed XI');
    expect(() =>
      parseRoster(
        roster.map((player) => ({ ...player, batting: 110 })),
        'India',
        'mixed',
      ),
    ).toThrow('ratings');
  });

  test('a custom rotation can bowl the full twenty overs', () => {
    const innings = createPracticeInnings(20, [0, 1, 2, 3, 4]);
    for (let ball = 0; ball < 120; ball++) innings.finish({});
    expect(innings.batting.legalBalls).toBe(120);
    expect(innings.batting.ended).toBe('overs');
    expect(Object.values(innings.batting.bowlers).map(({ balls }) => balls)).toEqual([
      24, 24, 24, 24, 24,
    ]);
  });
});
