import { expect, test } from 'vitest';
import { groundEnvironment } from '../sim/ball/ball';
import { ASSIST } from '../sim/contact/strokes';
import { Rng } from '../sim/core/prng';
import { type DeliveryResult, playDelivery } from '../sim/match/delivery';
import { standardTeam } from '../sim/match/players';
import { currentInnings, useReview } from '../sim/rules/match';
import { PITCH } from '../sim/units';
import {
  type BroadcastBall,
  battingAverage,
  battingMilestone,
  boundaryMilestone,
  broadcastBall,
  credibleAppeal,
  economyRate,
  hasHatTrick,
  liveTotals,
  onFieldOutcome,
  strikeRate,
} from './broadcast-stats';
import { DEFAULT_SETUP } from './match-setup';
import { practiceDelivery } from './pace-practice';
import { createPracticeInnings } from './practice-innings';

test('only a personal milestone or the winning boundary gets a batting close-up', () => {
  const session = createPracticeInnings(20);
  const four = { boundary: 4 } as const;
  const ruling = session.preview(four);
  expect(boundaryMilestone(four, ruling, 0)).toBe(false);
  expect(boundaryMilestone({ boundary: 6 }, ruling, 50)).toBe(false);
  for (const start of [46, 99]) expect(boundaryMilestone(four, ruling, start)).toBe(true);
  expect(boundaryMilestone({ ...four, credit: 'leg-byes' }, ruling, 48)).toBe(false);
  expect(boundaryMilestone({ ...four, illegal: 'wide' }, ruling, 48)).toBe(false);
  session.batting.target = 3;
  expect(boundaryMilestone(four, session.preview(four), 0)).toBe(true);
});

test('fifties and hundreds include run singles and reject extras and dismissals', () => {
  const ruling = createPracticeInnings().preview({ runsRun: 1 });
  for (const score of [49, 99]) {
    expect(battingMilestone({ runsRun: 1 }, ruling, score)).toBe(score + 1);
    expect(battingMilestone({ runsRun: 2, credit: 'leg-byes' }, ruling, score)).toBe(0);
    expect(battingMilestone({ runsRun: 1 }, { ...ruling, wicket: 'run-out' }, score)).toBe(0);
    expect(battingMilestone({ runsRun: 1 }, ruling, score + 1)).toBe(0);
  }
});
test('pad chorus requires credible, legal LBW evidence including the no-shot exception', () => {
  const ruling = { legal: true, wasFreeHit: false };
  const at = { x: 0, y: 0.42, z: 18.5 };
  const evidence = {
    at,
    impact: 'in-line',
    pitched: 'outside-off',
    shotOffered: true,
    batFirst: false,
    out: false,
    onFieldOut: false,
    time: 1,
    hitting: true,
    projected: [at],
  } as const;
  const call = (change: Partial<NonNullable<DeliveryResult['lbw']>> = {}, decision = ruling) =>
    credibleAppeal({ ...evidence, projected: [at], ...change }, decision);
  expect(call()).toBe(true);
  for (const change of [
    { pitched: 'outside-leg' },
    { impact: 'outside-off' },
    { impact: 'outside-leg' },
    { batFirst: true },
    { hitting: false },
  ] as const)
    expect(call(change)).toBe(false);
  expect(call({ impact: 'outside-off', shotOffered: false })).toBe(true);
  expect(call({}, { ...ruling, wasFreeHit: true })).toBe(false);
  expect(call({}, { ...ruling, legal: false })).toBe(false);
  for (const [x, y, close] of [
    [0.16, 0.4, true],
    [0.23, 0.4, false],
    [0, 1.2, false],
  ] as const)
    expect(call({ hitting: false, projected: [{ x, y, z: PITCH.length }] })).toBe(close);
});

test('hat-tricks span overs for the same bowler and exclude run-outs', () => {
  const ball = (bowler: number, creditedWicket: boolean, over = 0): BroadcastBall => ({
    innings: 0,
    over,
    runs: 0,
    wicket: true,
    kmh: 140,
    bowler,
    creditedWicket,
  });
  const wickets = [ball(9, true), ball(9, true), ball(7, false, 1), ball(9, true, 2)];
  expect(hasHatTrick(wickets, 0, 9)).toBe(true);
  expect(hasHatTrick([...wickets, ball(9, false, 2)], 0, 9)).toBe(false);
  expect(hasHatTrick(wickets, 1, 9)).toBe(false);
});

import { newMatch } from './saved-match';

test('broadcast cards and charts use the same legal-ball and score data as the innings', () => {
  const session = createPracticeInnings(2);
  const play = practiceDelivery(0, 'casual', { stroke: 'lofted-drive', lofted: true });
  const outcome = play.result.outcome;
  const ruling = session.finish(outcome);
  const row = broadcastBall(play, outcome, ruling, 0, 0);
  expect(row).toMatchObject({
    innings: 0,
    over: 0,
    runs: session.batting.runs,
    kmh: play.result.kmh,
  });
  const bounce = play.result.pitched;
  expect(row.pitch).toEqual(bounce && [bounce.x, PITCH.length - bounce.z]);
  session.batting.target = 36;
  expect(liveTotals(session.batting, 2)).toEqual({
    partnership: session.batting.runs,
    partnershipBalls: session.batting.legalBalls,
    requiredRate: ((36 - session.batting.runs) * 6) / (12 - session.batting.legalBalls),
  });
});

test('batting rates count dismissals and balls faced, and economy uses legal balls', () => {
  const { batting, finish } = createPracticeInnings(2);
  finish({ boundary: 6 });
  finish({ illegal: 'wide' });
  expect(battingAverage([batting], batting.battingTeam, 0)).toBe('—');
  expect(strikeRate(batting.batters[0])).toBe('600.00');
  expect(economyRate(batting.bowlers[9])).toBe('42.00');
  finish({ dismissal: { kind: 'bowled' } });
  expect(battingAverage([batting], batting.battingTeam, 0)).toBe('6.00');
  expect(strikeRate(batting.batters[0])).toBe('300.00');
  expect(economyRate(batting.bowlers[9])).toBe('21.00');
  expect(strikeRate(batting.batters[2])).toBe('—');
});

test('an overturned on-field LBW leaves the review allowance and awards exactly one wicket', () => {
  const saved = newMatch(DEFAULT_SETUP, 'heads', 'bat', 'heads');
  const [striker, nonStriker] = standardTeam(1);
  const fielding = standardTeam(2);
  const bowler = fielding[9]?.bowling;
  if (!striker || !nonStriker || !bowler) throw new Error('Missing fixture players');
  const state = currentInnings(saved.match);
  const session = createPracticeInnings(2, [9, 10, 6, 7, 8], saved.match);
  let result: DeliveryResult | undefined;
  for (let seed = 0; seed < 120; seed++) {
    const sample = playDelivery({
      striker,
      nonStriker,
      bowler,
      bowlerIndex: 9,
      fieldingTeam: fielding,
      field: 'pace-spread',
      intent: { line: 0, length: 6, swing: 0, turn: 0, kmh: 136 },
      batting: {
        stroke: 'leave',
        lofted: false,
        timingError: 0,
        assist: ASSIST.pro,
        power: 0.7,
        misread: { x: 0, y: 0 },
      },
      env: groundEnvironment('hard'),
      ballAge: 5,
      random: new Rng(seed).stream('delivery'),
      umpireAccuracy: 0.55,
    });
    if (sample.lbw?.out && !sample.lbw.onFieldOut) {
      result = sample;
      break;
    }
  }
  if (!result?.lbw) throw new Error('The fixture needs a replayable LBW');
  const evidence = result.lbw;
  expect(evidence).toMatchObject({ out: true, hitting: true, onFieldOut: false });
  expect(evidence.projected[0]).toEqual(evidence.at);
  expect(evidence.projected.at(-1)?.z).toBeCloseTo(PITCH.length, 10);
  expect(session.preview(onFieldOutcome(result)).wicket).toBeNull();
  expect(useReview(saved.match, 'fielding', evidence.out !== evidence.onFieldOut)).toBe(true);
  expect(session.finish(result.outcome).wicket).toBe('lbw');
  expect(state.reviews[1]).toBe(2);
  expect(state.wickets).toBe(1);
  expect(state.legalBalls).toBe(1);
});
