import { expect, test, vi } from 'vitest';
import { currentInnings } from '../sim/rules/match';
import { DEFAULT_SETUP, readMatchSetup, readRoster, saveRoster } from './match-setup';
import { createPracticeInnings } from './practice-innings';
import { mittiSixes, newMatch, openingToss, progressMatch, readSavedMatch } from './saved-match';

test('old village XI saves keep the chosen ground, custom lineup and match progress', () => {
  const storage = new Map<string, string>();
  vi.stubGlobal('localStorage', {
    getItem: (key: string) => storage.get(key),
    setItem: (key: string, value: string) => storage.set(key, value),
  });
  try {
    const setup = {
      ...DEFAULT_SETUP,
      batting: 'Team NGP',
      fielding: 'Team Champaneer',
      venue: 'dome',
    } as const;
    const old = { ...setup, fielding: 'Team Lagaan' };
    const game = newMatch(setup, 'heads', 'bat', 'heads');
    const xi = game.lineups[1].reverse();
    xi[0]!.name = 'Custom';
    createPracticeInnings(2, undefined, game.match).finish({ boundary: 6 });
    storage.set('cricket:match-setup', JSON.stringify(old));
    storage.set('cricket:active-match', JSON.stringify({ ...game, setup: old, attempts: 1 }));
    storage.set('cricket:roster:Team Lagaan:xi:2027', JSON.stringify(xi));
    expect(readMatchSetup()).toEqual(setup);
    const resumed = readSavedMatch()!;
    expect(resumed.setup).toEqual(setup);
    expect(resumed.attempts).toBe(1);
    expect(resumed.lineups[1]).toEqual(xi);
    expect(mittiSixes(resumed)).toEqual({ ngp: 1, champaneer: 0 });
    expect(readRoster(setup.fielding, 'mixed')).toEqual(xi);
    xi[0]!.name = 'Edited';
    saveRoster(setup.fielding, 'male', xi);
    expect(readRoster(setup.fielding, 'female')[0]?.name).toBe('Edited');
    storage.set(
      'cricket:match-setup',
      JSON.stringify({ ...old, batting: old.fielding, fielding: old.batting }),
    );
    expect(readMatchSetup().batting).toBe(setup.fielding);
  } finally {
    vi.unstubAllGlobals();
  }
});

test('Mitti Cup sixes follow the batting team through a reversed toss, super over and reload', () => {
  expect(mittiSixes(newMatch(DEFAULT_SETUP, 'heads', 'bat', 'heads'))).toBeUndefined();
  const saved = newMatch(
    { ...DEFAULT_SETUP, batting: 'Team Champaneer', fielding: 'Team NGP' },
    'heads',
    'bowl',
    'heads',
  );
  for (const boundary of [6, 4] as const) {
    const innings = createPracticeInnings(2, undefined, saved.match);
    for (let i = 0; i < 12; i++) innings.finish(i < 12 / boundary ? { boundary } : {});
  }
  expect(saved.match.superOver).toBe(true);
  expect(mittiSixes(saved)).toEqual({ ngp: 2, champaneer: 0 });
  createPracticeInnings(1, undefined, saved.match).finish({ boundary: 6 });
  expect(mittiSixes(JSON.parse(JSON.stringify(saved)))).toEqual({ ngp: 2, champaneer: 1 });
});

test('toss uses the player’s choice on winning and sends them to bowl on losing', () => {
  expect(newMatch(DEFAULT_SETUP, 'heads', 'bat', 'heads').toss).toEqual({
    coin: 'heads',
    battingFirst: 0,
    playerWon: true,
  });
  expect(newMatch(DEFAULT_SETUP, 'heads', 'bowl', 'heads').toss.battingFirst).toBe(1);
  expect(newMatch(DEFAULT_SETUP, 'heads', 'bat', 'tails').toss.battingFirst).toBe(1);
});

test('the opening toss names the winner and the player’s role from the saved decision', () => {
  const setup = { ...DEFAULT_SETUP, batting: 'South Africa', fielding: 'Team NGP' } as const;
  expect(openingToss(newMatch(setup, 'heads', 'bat', 'heads'))).toEqual({
    face: 'Heads',
    winner: 'South Africa won the toss',
    action: 'You bat first',
  });
  expect(openingToss(newMatch(setup, 'tails', 'bowl', 'tails'))).toEqual({
    face: 'Tails',
    winner: 'South Africa won the toss',
    action: 'You bowl first',
  });
  expect(openingToss(newMatch(setup, 'heads', 'bat', 'tails'))).toEqual({
    face: 'Tails',
    winner: 'Team NGP won the toss',
    action: 'You bowl first',
  });
});

test('the toss stays off screen after an illegal delivery and at the start of a chase', () => {
  const saved = newMatch(DEFAULT_SETUP, 'heads', 'bat', 'heads');
  const first = createPracticeInnings(2, undefined, saved.match);
  first.finish({ illegal: 'wide' });
  saved.attempts = first.attempts;
  expect(openingToss(saved)).toBeUndefined();
  for (let i = 0; i < 12; i++) first.finish({});
  saved.attempts = 0;
  expect(saved.match.innings).toHaveLength(2);
  expect(openingToss(saved)).toBeUndefined();
});

for (const id of ['2027-t20', '1997-odi'] as const) {
  test(`${id} keeps both scorecards and resumes the exact next ball and bowler`, () => {
    const storage = new Map<string, string>();
    vi.stubGlobal('localStorage', {
      getItem: (key: string) => storage.get(key),
      setItem: (key: string, value: string) => storage.set(key, value),
    });
    try {
      const started = newMatch(DEFAULT_SETUP, 'heads', 'bat', 'heads', id);
      expect(started.match.rules.id).toBe(id);
      const first = createPracticeInnings(2, undefined, started.match);
      first.finish({ boundary: 4 });
      first.finish({ illegal: 'wide' });
      first.finish({ runsRun: 1 });
      expect(progressMatch(started, first.attempts)).toBe(true);
      const resumed = readSavedMatch();
      if (!resumed) throw new Error('Missing saved match');
      const continued = createPracticeInnings(2, undefined, resumed.match, resumed.attempts);
      expect(continued.attempts).toBe(3);
      expect(continued.batting).toMatchObject({ legalBalls: 2, runs: 6, striker: 1, bowler: 9 });
      for (let ball = 0; ball < 10; ball++) continued.finish({});
      progressMatch(resumed, continued.attempts);
      expect(resumed.stage).toBe('break');
      expect(currentInnings(resumed.match).target).toBe(7);
      const chase = createPracticeInnings(2, undefined, resumed.match);
      chase.finish({ boundary: 6 });
      chase.finish({ runsRun: 1 });
      progressMatch(resumed, chase.attempts);
      const final = readSavedMatch();
      expect(final?.stage).toBe('result');
      expect(final?.match.result).toMatchObject({ winner: 1, by: 'wickets', margin: 10 });
      expect(final?.match.innings.map(({ runs, legalBalls }) => [runs, legalBalls])).toEqual([
        [6, 12],
        [7, 2],
      ]);
      expect(final?.match.innings[0]?.batters[0]?.fours).toBe(1);
      expect(final?.match.innings[1]?.batters[0]?.sixes).toBe(1);
    } finally {
      vi.unstubAllGlobals();
    }
  });
}

test('a 2027 tie advances straight to the correct first super-over side', () => {
  const saved = newMatch(DEFAULT_SETUP, 'heads', 'bat', 'heads');
  for (let i = 0; i < 2; i++) {
    const innings = createPracticeInnings(2, undefined, saved.match);
    for (let ball = 0; ball < 12; ball++) innings.finish({});
  }
  expect(saved.match.superOver).toBe(true);
  expect(saved.match.rules.overs).toBe(1);
  expect(currentInnings(saved.match).battingTeam).toBe(1);
});
