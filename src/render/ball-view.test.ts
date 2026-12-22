import { PerspectiveCamera, Vector3 } from 'three';
import { expect, test } from 'vitest';
import { apparentBallSize, ballMarkerStrength } from './ball-view';

test('a skied ball is marked, fading out on the way down', () => {
  expect(ballMarkerStrength(3.9, 12, false)).toBe(0);
  expect(ballMarkerStrength(5.5, 12, false)).toBeCloseTo(0.5);
  expect(ballMarkerStrength(12, 12, false)).toBe(1);
});

test('a struck ball only a few pixels across is marked even when it is rolling', () => {
  expect(ballMarkerStrength(0.04, 5, true)).toBe(0);
  expect(ballMarkerStrength(0.04, 4, true)).toBeCloseTo(0.5);
  expect(ballMarkerStrength(0.04, 2, true)).toBe(1);
});

test('a delivery that has not been struck is never marked for size', () => {
  expect(ballMarkerStrength(0.5, 1, false)).toBe(0);
});

test('the outfield view shows the ball small enough to mark, a close view does not', () => {
  const camera = new PerspectiveCamera(39);
  const ball = new Vector3(0, 0, -30);
  expect(ballMarkerStrength(0.04, apparentBallSize(camera, ball, 844), true)).toBe(1);
  ball.z = -8;
  expect(ballMarkerStrength(0.04, apparentBallSize(camera, ball, 844), true)).toBe(0);
});
