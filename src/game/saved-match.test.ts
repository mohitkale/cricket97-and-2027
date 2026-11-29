import { expect, test, vi } from 'vitest';
import { currentInnings } from '../sim/rules/match';
import { ruleSet } from '../sim/rules/rule-sets';
import { DEFAULT_SETUP } from './match-setup';
import { createPracticeInnings } from './practice-innings';
import { newMatch, progressMatch, readSavedMatch } from './saved-match';

test('toss uses the player’s choice on winning and sends them to bowl on losing', () => {
  expect(newMatch(DEFAULT_SETUP, 'heads', 'bat', 'heads').toss).toEqual({
    coin: 'heads',
    battingFirst: 0,
    playerWon: true,
  });
  expect(newMatch(DEFAULT_SETUP, 'heads', 'bowl', 'heads').toss.battingFirst).toBe(1);
  expect(newMatch(DEFAULT_SETUP, 'heads', 'bat', 'tails').toss.battingFirst).toBe(1);
});

for (const id of ['2027-t20', '1997-odi'] as const) {
  test(`${id} keeps both scorecards and resumes the exact next ball and bowler`, () => {
    const storage = new Map<string, string>();
    vi.stubGlobal('localStorage', {
      getItem: (key: string) => storage.get(key),
      setItem: (key: string, value: string) => storage.set(key, value),
    });
    try {
      const started = newMatch(DEFAULT_SETUP, 'heads', 'bat', 'heads');
      started.match.rules = ruleSet(id, 2);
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
