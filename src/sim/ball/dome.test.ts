import { expect, test } from 'vitest';
import { predictPath } from '../agents/intercept.ts';
import { dot } from '../core/vec.ts';
import { BALL, PITCH, SIM_DT } from '../units.ts';
import { createBall, groundEnvironment, stepBall } from './ball.ts';
import { DOME, domeHeight } from './dome.ts';

const z = PITCH.length / 2;
const indoor = groundEnvironment('hard', 'dome');

test('a swept crown hit reflects the normal speed and spends the remainder of the step descending', () => {
  const env = { ...indoor, gravity: 0, dragK: 0 };
  const limit = DOME.crown - BALL.radius;
  const ball = createBall({ x: 0, y: limit - 0.1, z }, { x: 0, y: 30, z: 0 });
  const times: number[] = [];
  expect(stepBall(ball, SIM_DT, env, undefined, (t) => times.push(t))).toBeUndefined();
  expect(times).toHaveLength(1);
  expect(times[0]).toBeCloseTo(0.1 / 30, 7);
  expect(ball.vel.y).toBeCloseTo(-14.4, 6);
  expect(ball.pos.y).toBeCloseTo(limit - 14.4 * (SIM_DT - 0.1 / 30), 6);
  expect(ball.bounces).toBe(0);
  expect(ball.rolling).toBe(false);
});

test.each([-1, 1])(
  'a glancing strike on side %i loses energy, redirects inward and transfers spin',
  (side) => {
    const x = side * 50;
    const ball = createBall({ x, y: domeHeight(x * x) - 0.09, z }, { x: 0, y: 25, z: 4 });
    const energy = () =>
      dot(ball.vel, ball.vel) + 0.4 * BALL.radius * BALL.radius * dot(ball.spin, ball.spin);
    const before = energy();
    stepBall(ball, SIM_DT, indoor);
    expect(side * ball.vel.x).toBeLessThan(0);
    expect(ball.vel.y).toBeLessThan(0);
    expect(dot(ball.spin, ball.spin)).toBeGreaterThan(0);
    expect(energy()).toBeLessThan(before);
  },
);

test('a descending ball can clip a falling roof slope. Low lofts remain unchanged', () => {
  const ball = createBall({ x: 50, y: domeHeight(2500) - 0.06, z }, { x: 28, y: -1, z: 0 });
  stepBall(ball, SIM_DT, indoor);
  expect(ball.vel.y).toBeLessThan(-5);
  const loft = createBall({ x: 0, y: 0.5, z }, { x: 3, y: 18, z: 5 });
  expect(predictPath(loft, indoor)).toEqual(predictPath(loft, groundEnvironment('hard')));
});

test('the fielding probe anticipates the deflection and never mutates the live ball', () => {
  const ball = createBall({ x: 0, y: 0.6, z: 18 }, { x: 6, y: 36, z: -9 });
  const copy = structuredClone(ball);
  const points = predictPath(ball, indoor, 4, 1).points;
  expect(ball).toEqual(copy);
  expect(Math.max(...points.map((p) => p.y))).toBeLessThan(DOME.crown);
  expect(
    Math.max(...predictPath(ball, groundEnvironment('hard')).points.map((p) => p.y)),
  ).toBeGreaterThan(DOME.crown);
  let hits = 0;
  for (const p of points) {
    stepBall(ball, SIM_DT, indoor, undefined, () => hits++);
    if (p.y > domeHeight(p.x * p.x + (p.z - z) * (p.z - z)) - BALL.radius + 0.00001)
      throw new Error('Roof penetration');
  }
  expect(hits).toBe(1);
  expect(ball.pos).toMatchObject({ x: points.at(-1)?.x, y: points.at(-1)?.y, z: points.at(-1)?.z });
});
