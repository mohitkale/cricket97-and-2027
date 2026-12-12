import { expect, test } from 'vitest';
import type { RunStatus } from '../../sim/agents/play';
import { battingResult, contactLabel, runAdvice, shotTiming } from './batting-feedback';

test('timing follows input, including the edges of the on-time window', () => {
  const timing = (seconds: number) => shotTiming(seconds, true, false);
  expect([-0.056, -0.055, 0, 0.055, 0.056].map(timing)).toEqual([
    'Early',
    'On time',
    'On time',
    'On time',
    'Late',
  ]);
  expect(shotTiming(0, false, false)).toBe('No shot');
  expect(shotTiming(0.2, false, true)).toBe('Too late');
});

test('contact describes the blade independently of timing and preserves classic labels', () => {
  const offset = { along: 0.08, across: 0.02 };
  const strike = { kind: 'mistimed', offset } as const;
  expect(contactLabel(strike)).toBe('Off-centre');
  expect(contactLabel(strike, false)).toBe('Mistimed hit');
  expect(contactLabel({ ...strike, offset: { along: 0, across: 0 } })).toBe('Soft contact');
  expect(contactLabel({ ...strike, offset: { ...offset, along: 0.15 } })).toBe('Off the toe');
  expect(contactLabel({ kind: 'middled', offset })).toBe('Clean hit');
  expect(contactLabel({ kind: 'edge', offset })).toBe('Edge');
  expect(contactLabel({ kind: 'miss', offset })).toBe('Miss');
  expect(contactLabel(null)).toBe('Miss');
});

const dot = { runs: 0, wicket: null, noBallForBouncers: false };
test('only actual boundaries are labelled FOUR or SIX, with extras credited separately', () => {
  const four = { ...dot, runs: 4 };
  expect(battingResult({}, dot)).toBe('Dot ball');
  expect(battingResult({ runsRun: 4 }, four)).toBe('4 runs');
  expect(battingResult({ boundary: 4 }, four)).toBe('FOUR');
  expect(battingResult({ boundary: 4, credit: 'byes' }, four)).toBe('4 byes');
  expect(battingResult({ credit: 'leg-byes' }, { ...dot, runs: 1 })).toBe('1 leg bye');
  expect(battingResult({ boundary: 4, illegal: 'wide' }, { ...dot, runs: 5 })).toBe(
    'Wide · 5 runs',
  );
  expect(battingResult({ boundary: 6 }, { ...dot, runs: 7, noBallForBouncers: true })).toBe(
    'No-ball · SIX',
  );
});

test('only dismissals that stood are shown, including a wicket off a wide', () => {
  expect(battingResult({ dismissal: { kind: 'caught' } }, dot)).toBe('Dot ball');
  expect(battingResult({}, { ...dot, wicket: 'lbw' })).toBe('LBW');
  expect(battingResult({}, { ...dot, wicket: 'caught' }, 'Caught behind')).toBe('Caught behind');
  expect(battingResult({ illegal: 'wide' }, { ...dot, runs: 1, wicket: 'stumped' })).toBe(
    'Wide · Stumped · 1 run',
  );
  expect(battingResult({}, { ...dot, runs: 1, wicket: 'run-out' })).toBe('Run out · 1 run');
});

const run: RunStatus = { active: false, available: true, returning: false, margin: 1 };
const crossing = { ...run, active: true, nextMargin: -1 };
test('the next call uses the turnaround margin even when this single is safe', () => {
  expect(runAdvice(run, false).text).toBe('Safe run');
  expect(runAdvice({ ...run, margin: 0.35 }, false).text).toBe('Tight run');
  expect(runAdvice({ ...run, margin: 0 }, false).text).toBe('High risk');
  expect(runAdvice(crossing, false).text).toBe('Next · High risk');
  expect(runAdvice({ ...crossing, nextMargin: 0.2 }, false).text).toBe('Next · Tight');
  expect(runAdvice({ ...crossing, nextMargin: Infinity }, false).text).toBe('Next · Safe');
  expect(runAdvice(crossing, false, true).text).toBe('Safe run');
});

test('current calls supersede risk estimates', () => {
  expect(runAdvice({ ...crossing, queued: true }, false).text).toBe('Next run called');
  expect(runAdvice({ ...crossing, returning: true }, true).text).toBe('Turning back');
  expect(runAdvice(crossing, true).text).toBe('Stopping at the crease');
  expect(runAdvice(run, true).text).toBe('Holding');
});
