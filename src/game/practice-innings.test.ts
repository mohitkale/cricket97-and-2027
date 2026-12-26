import { expect, test } from 'vitest';
import {
  createPracticeInnings,
  QUICK_PLAY_OVERS,
  RESET_WALK,
  RESULT_BEAT,
  resetTiming,
} from './practice-innings';

test('over flow follows legal deliveries, exchanges strike and sets the next bowler', () => {
  const session = createPracticeInnings();
  for (const outcome of [{ runsRun: 1 }, { illegal: 'wide' }, {}, {}, {}, {}] as const)
    session.finish(outcome);
  expect(session.batting.legalBalls).toBe(5);
  expect(session.batting.runs).toBe(2);
  expect(session.batting.striker).toBe(1);
  expect(session.end).toBe(0);
  expect(session.finish({}).overComplete).toBe(true);
  expect(session.batting.legalBalls).toBe(6);
  expect(session.batting.striker).toBe(0);
  expect(session.batting.bowler).toBe(10);
  expect(session.end).toBe(1);
});

test('a preview preserves the live score and a free hit invalidates a claimed wicket', () => {
  const session = createPracticeInnings();
  session.finish({ illegal: 'no-ball' });
  const outcome = { dismissal: { kind: 'bowled' } } as const;
  expect(session.preview(outcome).wicket).toBeNull();
  expect(session.batting.legalBalls).toBe(0);
  const score = session.finish(outcome);
  expect(score.dismissalDisallowed).toBe(true);
  expect(score.freeHitNext).toBe(false);
});

test('Quick Play ends after two legal overs and counts extras separately', () => {
  const session = createPracticeInnings(QUICK_PLAY_OVERS);
  session.finish({ illegal: 'wide' });
  for (let ball = 0; ball < 11; ball++) {
    expect(session.finish({ runsRun: 1 }).inningsEnded).toBeNull();
  }
  expect(session.finish({}).inningsEnded).toBe('overs');
  expect(session.batting.legalBalls).toBe(12);
  expect(session.batting.runs).toBe(12);
});

test('an over card covers the reset once and never cuts the announcement or speeds up the walk', () => {
  const walk = RESULT_BEAT + RESET_WALK;
  for (const seconds of [0, 1, 2.2, 3.2]) {
    const { delay, rate } = resetTiming(seconds, false);
    expect(rate).toBeLessThanOrEqual(1);
    expect(delay).toBe(0);
    expect(delay + walk / rate).toBeCloseTo(Math.max(seconds, walk));
    expect(resetTiming(seconds, true)).toEqual({ delay: seconds, rate: 1 });
  }
});
