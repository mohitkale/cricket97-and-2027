import { expect, test, vi } from 'vitest';
import { GROUND, insideBoundary, POSITIONS } from '../sim/agents/field';
import { predictPath } from '../sim/agents/intercept';
import { createBall, groundEnvironment, stepBall } from '../sim/ball/ball';
import { PITCH, SIM_DT } from '../sim/units';
import { liveCoverage } from './broadcast-replay';
import { broadcastBall } from './broadcast-stats';
import { DEFAULT_SETUP } from './match-setup';
import { practiceDelivery } from './pace-practice';
import { createPracticeInnings } from './practice-innings';
import { newMatch, readSavedMatch } from './saved-match';
import { groundConditions, VENUES, type VenueKey } from './venues';

test('all stations fit inside each configured rope for either end and handedness', () => {
  for (const key of Object.keys(VENUES) as VenueKey[]) {
    const ground = groundConditions(key);
    for (const point of Object.values(POSITIONS)) {
      for (const x of [point.x, -point.x])
        for (const z of [point.z, PITCH.length - point.z])
          expect(insideBoundary({ x, z }, ground), key).toBe(true);
    }
  }
});

test('the toss freezes the playing conditions and old saves retain circular boundaries', () => {
  const setup = { ...DEFAULT_SETUP, venue: 'wankhede' as const };
  const game = newMatch(setup, 'heads', 'bat', 'heads');
  expect(game.ground).toEqual(groundConditions('wankhede'));
  expect(newMatch(setup, 'heads', 'bat', 'heads', '1997-odi').ground).toBeUndefined();
  vi.stubGlobal('localStorage', { getItem: () => JSON.stringify(game) });
  try {
    expect(readSavedMatch()?.ground).toEqual(game.ground);
    if (!game.ground) throw new Error('Expected ground');
    game.ground.square = 0;
    expect(readSavedMatch()?.ground).toBeUndefined();
    delete game.ground;
    expect(readSavedMatch()?.ground).toBeUndefined();
    expect(readSavedMatch()?.setup.venue).toBe('wankhede');
  } finally {
    vi.unstubAllGlobals();
  }
});

test.each(['wind', 'thunderstorm', 'tornado'] as const)(
  '%s drifts on lofts and predicts the same path',
  (key) => {
    const ground = groundConditions(key);
    const env = groundEnvironment('green', 'grass', ground);
    const calm = groundEnvironment('green', 'grass', { ...ground, crosswind: 0 });
    const start = (y: number) => createBall({ x: 0, y: 1, z: 18 }, { x: 0, y, z: -12 });
    expect(predictPath(start(1), env, 0.3)).toEqual(predictPath(start(1), calm, 0.3));
    const ball = start(21);
    const path = predictPath(ball, env, 2, 1);
    for (const p of path.points) {
      stepBall(ball, SIM_DT, env);
      expect(ball.pos.x).toBe(p.x);
    }
    expect(ball.pos.x).toBeGreaterThan(0.4);
    expect(predictPath(start(21), calm, 2).points.at(-1)?.x).toBe(0);
  },
);

test('a saved match restores the wind and rejects invalid conditions', () => {
  const game = newMatch({ ...DEFAULT_SETUP, venue: 'wind' }, 'heads', 'bat', 'heads');
  vi.stubGlobal('localStorage', { getItem: () => JSON.stringify(game) });
  try {
    expect(readSavedMatch()?.ground?.crosswind).toBe(6);
    if (!game.ground) throw new Error('Missing wind');
    game.ground.crosswind = 120;
    expect(readSavedMatch()?.ground).toBeUndefined();
  } finally {
    vi.unstubAllGlobals();
  }
});

test('wagon wheel stops at the actual rope and the broadcast carries on past it', () => {
  const shot = { stroke: 'helicopter', lofted: false } as const;
  const ground = groundConditions('mcg');
  const delivery = practiceDelivery(0, 'casual', shot, 0, { ground });
  const { outcome } = delivery.result;
  expect(outcome.boundary).toBeTruthy();
  const ruling = createPracticeInnings(2).preview(outcome);
  const strike = broadcastBall(delivery, outcome, ruling, 0, 0).strike;
  if (!strike) throw new Error('No plotted strike');
  const extent = (x: number, z: number) =>
    Math.hypot(x / ground.square, (z - GROUND.centre.z) / ground.straight);
  const edge = extent(strike[0], strike[1] + PITCH.length);
  expect(edge).toBeGreaterThanOrEqual(1);
  expect(edge).toBeLessThan(1.01);
  const tail = liveCoverage(delivery).tail.at(-1);
  if (!tail) throw new Error('Missing post-rope flight');
  expect(extent(tail.pos.x, tail.pos.z)).toBeGreaterThan(edge);
  const other = practiceDelivery(0, 'casual', shot, 0, { ground: groundConditions('dharamshala') });
  expect(other.frames.at(-1)?.pos).not.toEqual(delivery.frames.at(-1)?.pos);
  expect(practiceDelivery(0, 'casual', shot, 0, { ground }).frames).toEqual(delivery.frames);
});
