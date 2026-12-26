import { describe, expect, test, vi } from 'vitest';
import {
  bowlingOrder,
  DEFAULT_SETUP,
  defaultRoster,
  homeGround,
  lineupAbilities,
  MATCH_FORMATS,
  MODES,
  parseRoster,
  readMatchSetup,
  readRoster,
  saveMatchSetup,
  saveRoster,
  TEAMS,
  teamsForEdition,
} from './match-setup';
import { createPracticeInnings } from './practice-innings';
import { TEAM_CHAMPANEER, TEAM_NGP, t20Player } from './t20-rosters';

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
        if (team !== 'Team NGP') expect(roster.every(({ name }) => /^\S+$/.test(name))).toBe(true);
        expect(parseRoster(JSON.parse(JSON.stringify(roster)), team, mode)).toEqual(roster);
        expect(new Set(roster.slice(0, 11).map(({ gender }) => gender))).toEqual(
          new Set(
            team === TEAM_NGP || team === TEAM_CHAMPANEER
              ? ['male']
              : mode === 'mixed'
                ? ['male', 'female']
                : [mode],
          ),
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

  test('the 2027 squad snapshot supplies batting power, individual roles and bowling arms', () => {
    expect(TEAMS.filter((team) => team !== TEAM_NGP && team !== TEAM_CHAMPANEER)).toHaveLength(12);
    expect(teamsForEdition('2027')).toContain('Team NGP');
    expect(teamsForEdition('2027')).toContain('Team Champaneer');
    expect(teamsForEdition('1997')).toEqual(['India', 'Australia', 'England']);
    const roster = defaultRoster('India', 'male');
    const players = lineupAbilities('India', roster);
    expect(roster.slice(0, 2).map(({ name }) => name)).toEqual(['Abhishek', 'Vaibhav']);
    roster[0]!.name = 'Abhishek S.';
    roster[1]!.name = 'Custom Name';
    expect(
      parseRoster(roster, 'India', 'male')
        .slice(0, 2)
        .map(({ name }) => name),
    ).toEqual(['Abhishek', 'Custom Name']);
    expect(players[0]).toMatchObject({ hand: 'left', bowling: { kind: 'spin', hand: 'left' } });
    expect(players[9]).toMatchObject({ bowling: { kind: 'pace', hand: 'left' } });
    expect(players[1]?.battingPower).toBeGreaterThan(players[10]?.battingPower ?? 1);
    expect(defaultRoster('India', 'male', '1997')[0]?.name).toBe('Neel Joshi');
  });

  test('both teams can suggest a ground and Champaneer gets priority in either order', () => {
    for (const side of TEAMS) {
      expect(homeGround(TEAM_CHAMPANEER, side)).toBe('lagaan');
      expect(homeGround(side, TEAM_CHAMPANEER)).toBe('lagaan');
      if (side === TEAM_CHAMPANEER) continue;
      expect(homeGround(TEAM_NGP, side)).toBe('vca-sadar');
      expect(homeGround(side, TEAM_NGP)).toBe('vca-sadar');
    }
    expect(homeGround('India', 'Australia')).toBeUndefined();
  });

  test('Champaneer bowls from the tail with skills, keeper and specialist intact after a reorder', () => {
    const xi = defaultRoster(TEAM_CHAMPANEER, 'mixed').reverse();
    expect(new Set(xi.map((p) => p.name)).size).toBe(11);
    const players = lineupAbilities(TEAM_CHAMPANEER, xi);
    const order = bowlingOrder(players);
    expect(order).toHaveLength(6);
    expect(order.map((i) => xi[i]?.name)).toEqual([
      'Madhav',
      'Kartik',
      'Farid',
      'Hari',
      'Suraj',
      'Murli',
    ]);
    expect(bowlingOrder([...players].reverse())).toEqual([10, 8, 7, 4, 1, 0]);
    expect(players[order[1]!]!.bowling).toMatchObject({ kind: 'pace', skill: 0.93 });
    expect(players[order[5]!]!.bowling).toMatchObject({ turn: 'leg', skill: 0.98 });
    expect(players[4]?.keeper).toBe(true);
    expect(players[1]?.fielding.hands).toBe(0.99);
    expect(players[10]?.batting).toBe(0.96);
    const game = createPracticeInnings(20, order);
    for (let i = 0; i < 120; i++) game.finish({});
    expect(game.batting.ended).toBe('overs');
  });

  test('Team NGP keeps its exact right-handed XI and shares saved order across player modes', () => {
    const names = [
      'Rajat J.',
      'Mohit K.',
      'Atul K.',
      'Amit',
      'Abhishek',
      'Shubham S.',
      'Raunak J.',
      'Abhishek B.',
      'Anshul',
      'Amol',
      'Anshu',
    ];
    const team = 'Team NGP';
    const lineup = defaultRoster(team, 'mixed');
    expect(lineup.map(({ name }) => name)).toEqual(names);
    const actual = lineupAbilities(team, lineup);
    const smriti = t20Player('India', 'female', 0)!;
    const vaibhav = t20Player('India', 'male', 1)!;
    expect(smriti.name).toBe('Smriti');
    expect([0, 1, 2].map((id) => t20Player(team, 'male', id)?.power)).toEqual([
      smriti.power,
      vaibhav.power,
      vaibhav.power,
    ]);
    expect(actual.map(({ hand }) => hand)).toEqual(names.map(() => 'right'));
    expect(actual.map(({ bowling }) => bowling?.turn ?? 'pace')).toEqual([
      'off',
      'leg',
      'off',
      'leg',
      'leg',
      'pace',
      'leg',
      'leg',
      'off',
      'pace',
      'off',
    ]);
    expect(actual[1]?.bowling).toMatchObject({ alternateSpin: 'off', paceKmh: expect.any(Number) });
    expect(actual[3]?.bowling).toMatchObject({ paceKmh: expect.any(Number) });
    expect(actual[6]).toMatchObject({ keeper: true, bowling: { kind: 'spin', turn: 'leg' } });
    expect(actual[10]?.bowling?.kmh).toBeLessThan(actual[8]?.bowling?.kmh ?? 0);

    const storage = new Map<string, string>();
    vi.stubGlobal('localStorage', {
      getItem: (key: string) => storage.get(key),
      setItem: (key: string, value: string) => storage.set(key, value),
    });
    try {
      const reordered = saveRoster(team, 'mixed', [...lineup].reverse());
      expect(readRoster(team, 'male')).toEqual(reordered);
      expect(readRoster(team, 'female')).toEqual(reordered);
      expect(lineupAbilities(team, reordered).findIndex(({ keeper }) => keeper)).toBe(4);
      expect(() => parseRoster([...lineup, ...lineup.slice(0, 2)], team, 'mixed')).toThrow(
        '11 distinct',
      );
    } finally {
      vi.unstubAllGlobals();
    }
  });
});
