import { Group, PerspectiveCamera, Vector3 } from 'three';
import { expect, test, vi } from 'vitest';
import { apparentBallSize, ballMarkerStrength, createBallView, flightScale } from './ball-view';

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

test('a distant throw stays small and its trail starts at release even on a backwards seek', () => {
  const ball = createBallView(new Group());
  const path = Array.from({ length: 40 }, (_, i) => new Vector3(i, 10, 0));
  expect(flightScale(new PerspectiveCamera(), path[39]!, 240)).toBeLessThanOrEqual(1.15);
  ball.setTrail(path, 39, path[39]!, true, 0, 240);
  const geo = ball.trail.geometry;
  const writes = vi.spyOn(geo.getAttribute('position'), 'setXYZ');
  ball.setTrail(path, 29, path[30]!, true, 25, 240);
  expect(writes).toHaveBeenCalledTimes(12);
  const first = geo.index!.getX(geo.drawRange.start);
  expect(geo.getAttribute('tangentPath').getX(first)).toBe(1);
  expect(geo.getAttribute('tangentPath').getX(first + 2)).toBe(2);
  expect(geo.getAttribute('position').getX(geo.index!.getX(geo.drawRange.start))).toBe(25);
  expect(geo.drawRange.count).toBe(30);
  ball.setTrail(path, 29, path[30]!, false);
  expect(ball.trail.visible).toBe(false);
  ball.dispose();
});
