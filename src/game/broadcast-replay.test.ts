import { expect, test } from 'vitest';
import { GROUND, insideBoundary } from '../sim/agents/field';
import { BOWL_TARGET, GOOD_LENGTH, selectBowling } from './bowling-aim';
import {
  deliveryHash,
  liveCoverage,
  postBallView,
  recordReplay,
  replayTime,
} from './broadcast-replay';
import { defaultRoster, lineupAbilities } from './match-setup';
import { practiceDelivery } from './pace-practice';

test('the director holds the live shot until dead ball', () => {
  expect(postBallView(0.5, 3, { boundary: 6 }, 0)).toBeUndefined();
  expect(postBallView(3, 3, { boundary: 6 }, 0)).toBeUndefined();
  expect(postBallView(3.25, 3, { boundary: 6 }, 0)).toBe('crowd');
  expect(postBallView(3.25, 3, { dismissal: { kind: 'bowled' } }, 0)).toBe('stumps');
  expect(postBallView(3.25, 3, { dismissal: { kind: 'caught' } }, 0)).toBe('follow');
  expect(postBallView(3.25, 3, { runsRun: 2 }, 2)).toBe('aerial');
  expect(postBallView(3.25, 3, { runsRun: 2 }, 0)).toBe('bowler');
});

test('boundary coverage holds the outfield cut and lets the ball carry beyond the rope', () => {
  const delivery = practiceDelivery(0, 'casual', { stroke: 'helicopter', lofted: false });
  const coverage = liveCoverage(delivery);
  const { rope } = coverage;
  if (rope === undefined) throw new Error('Expected a boundary');
  const last = delivery.frames.at(-1);
  const end = coverage.tail.at(-1);
  if (!last || !end) throw new Error('Expected ball flight past the rope');
  expect(rope).toBe(last.time);
  expect(insideBoundary(end.pos)).toBe(false);
  expect(end.pos).not.toEqual(last.pos);
  expect(coverage.view(rope - 0.25)).toBe('outfield');
  expect(coverage.view(rope + 0.85)).toBe('outfield');
  expect(
    postBallView(rope + 0.8, rope + coverage.hold, delivery.result.outcome, 0),
  ).toBeUndefined();
  expect(recordReplay(delivery, 1, rope).end).toBeGreaterThan(rope + 0.85);
});

test('a top-ranked power hitter can clear even the tall stands on a clean loft', () => {
  const batting = lineupAbilities('India', defaultRoster('India', 'male'));
  const fielding = lineupAbilities('Australia', defaultRoster('Australia', 'male'));
  const flight = (battingSide: typeof batting) => {
    const delivery = practiceDelivery(0, 'casual', { stroke: 'lofted-drive', lofted: true }, 0, {
      teams: { batting: battingSide, fielding },
      broadcastField: true,
      playerPlacement: true,
    });
    const coverage = liveCoverage(delivery);
    const far = coverage.tail.find(({ pos }) => Math.hypot(pos.x, pos.z - GROUND.centre.z) > 96);
    return { delivery, far };
  };
  const elite = flight(batting);
  expect(elite.delivery.result.outcome.boundary).toBe(6);
  expect(elite.far?.pos.y).toBeGreaterThan(17);
  expect(elite.far?.bounces).toBe(elite.delivery.frames.at(-1)?.bounces);
  const ordinary = batting.map((player, i) =>
    i === 0 ? { ...player, battingPower: 0.75 } : player,
  );
  expect(flight(ordinary).far).toBeUndefined();
});

test.each([
  ['slip', 2, 'around', 0.6, 2.16],
  ['deep field', 3, 'over', -0.8, 0],
] as const)(
  'the camera is on the %s catch before it lands and through the gather',
  (_, attempt, crease, x, z) => {
    const bowl = selectBowling(
      { x: GOOD_LENGTH.x + x, z: GOOD_LENGTH.z + z },
      'off-spin',
      BOWL_TARGET,
      'casual',
      'right',
      crease,
      'right',
    );
    const delivery = practiceDelivery(attempt, 'casual', undefined, 0, {
      bowl,
      strikerHand: 'right',
    });
    const coverage = liveCoverage(delivery);
    const { take } = coverage;
    if (!take) throw new Error('Expected a recorded catch');
    expect(coverage.view(take.time - 0.04)).toBe('catch');
    expect(coverage.view(take.time + 0.8)).toBe('catch');
    expect(coverage.hold).toBeGreaterThanOrEqual(0.8);
  },
);

test('replay runs from a separate snapshot of the exact recorded ball and fielder tracks', () => {
  const delivery = practiceDelivery(0, 'casual', { stroke: 'lofted-drive', lofted: true });
  const replay = recordReplay(delivery, 1.2, delivery.frames.at(-1)?.time ?? 0);
  const expected = deliveryHash(delivery);
  expect(deliveryHash(replay.source)).toBe(expected);
  expect(replay.source.field.track).not.toBe(delivery.field.track);
  expect(replayTime(replay, -1)).toBe(replay.start);
  expect(replayTime(replay, 0.4)).toBeCloseTo(replay.start + 0.4);
  expect(replayTime(replay, 90)).toBe(replay.end);
  replay.source.field.track.clear();
  expect(deliveryHash(replay.source)).not.toBe(expected);
  expect(deliveryHash(delivery)).toBe(expected);
});

test('the same elite loft in Aurora Dome rebounds before the rope and survives replay', () => {
  const teams = {
    batting: lineupAbilities('India', defaultRoster('India', 'male')),
    fielding: lineupAbilities('Australia', defaultRoster('Australia', 'male')),
  };
  const indoor = practiceDelivery(0, 'casual', { stroke: 'lofted-drive', lofted: true }, 0, {
    teams,
    playerPlacement: true,
    broadcastField: true,
    pitchType: 'green',
    profile: 'dome',
  });
  const coverage = liveCoverage(indoor);
  expect(coverage.roofs).toHaveLength(1);
  const hit = coverage.roofs[0]!;
  expect(insideBoundary(hit.pos)).toBe(true);
  const frame = indoor.frames.findIndex((f) => f.time === hit.time);
  expect(indoor.frames[frame]?.pos).toEqual(hit.pos);
  expect(indoor.frames[frame - 1]!.pos.y).toBeLessThan(hit.pos.y);
  expect(indoor.frames[frame + 1]!.pos.y).toBeLessThan(hit.pos.y);
  expect(coverage.rope).toBeGreaterThan(hit.time);
  const saved = recordReplay(indoor, 2, coverage.rope!).source;
  expect(liveCoverage(saved).roofs).toEqual(coverage.roofs);
  expect(deliveryHash(saved)).toEqual(deliveryHash(indoor));
});
