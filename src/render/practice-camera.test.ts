import { Vector3 } from 'three';
import { expect, test } from 'vitest';
import { GROUND } from '../sim/agents/field';
import { PITCH, WICKET } from '../sim/units';
import { createPracticeCamera } from './practice-camera';

test.each([
  [960, 540],
  [1000, 450],
  [390, 845],
] as const)('bowler-end framing keeps the pitch and run-up in view at %d × %d', (width, height) => {
  const view = createPracticeCamera();
  const release = new Vector3(-0.45, 2.12, PITCH.poppingCrease);
  const shot = new Vector3(-8, 0.7, 10);
  view.frame(width, height, release, 0);
  const lens = view.camera.fov;
  const origin = view.camera.position.clone();
  const visible = (point: Vector3) => {
    const projected = point.clone().project(view.camera);
    expect(Math.abs(projected.x)).toBeLessThan(0.98);
    expect(Math.abs(projected.y)).toBeLessThan(0.98);
    expect(Math.abs(projected.z)).toBeLessThan(1);
  };
  visible(new Vector3(-0.3, 0.5, -6.3));
  visible(release);
  visible(new Vector3(-0.17, 0.036, PITCH.length - 5));
  visible(new Vector3(-0.15, 0.49, PITCH.length - 1.9));
  visible(new Vector3(0, WICKET.height, PITCH.length));
  visible(new Vector3(1.45, 1.55, PITCH.poppingCrease - 0.24));
  view.frame(width, height, shot, -0.1);
  expect(view.camera.fov).toBe(lens);
  expect(view.camera.position).toEqual(origin);
  view.frame(width, height, shot, 0.65);
  visible(shot);
  expect(view.camera.fov).toBe(lens + 8);
  expect(view.camera.position.z).toBeCloseTo(
    shot.z - (15 - Math.min(1, Math.max(0, (1 - width / height) / 0.54)) * 3.6),
  );

  // Hard shots to either side can pass behind the original camera before the ball is dead.
  const ball = new Vector3();
  for (const side of [-1, 1]) {
    for (let frame = 1; frame <= 240; frame++) {
      const time = frame / 120;
      ball.set(side * 32 * time, Math.min(12, 0.45 + 7 * time), PITCH.length - 1.8 - 25 * time);
      view.frame(width, height, ball, time, side);
      ball.project(view.camera);
      expect(Math.abs(ball.x)).toBeLessThan(0.78);
      expect(Math.abs(ball.y)).toBeLessThan(0.67);
      expect(ball.z).toBeLessThan(1);
    }
  }
});

test.each([16 / 9, 390 / 844])(
  'the live broadcast cuts inside the ground at aspect %f',
  (aspect) => {
    const view = createPracticeCamera();
    for (const heading of [new Vector3(0, 0, -1), new Vector3(-1, 0, 0), new Vector3(1, 0, 0)]) {
      for (const distance of [12, 45, 65]) {
        const ball = heading
          .clone()
          .multiplyScalar(distance)
          .add(new Vector3(0, 8, GROUND.centre.z));
        const angle = distance > 12 ? 'outfield' : heading.z < 0 ? 'batter' : 'square';
        view.field(aspect * 600, 600, ball, heading, angle);
        const { x, z } = view.camera.position;
        expect(Math.hypot(x, z - GROUND.centre.z)).toBeLessThan(GROUND.boundaryRadius);
        if (angle === 'batter') expect(z).toBeGreaterThan(PITCH.length);
        const projected = ball.project(view.camera);
        expect(Math.abs(projected.x)).toBeLessThan(0.8);
        expect(Math.abs(projected.y)).toBeLessThan(0.8);
      }
    }
    const hand = new Vector3(53, 1.4, 22);
    view.field(aspect * 600, 600, hand, new Vector3(1, 0, 0), 'catch', hand);
    const projected = hand.clone().project(view.camera);
    expect(Math.abs(projected.x)).toBeLessThan(0.5);
    expect(Math.abs(projected.y)).toBeLessThan(0.5);
    const { x, z } = view.camera.position;
    expect(Math.hypot(x, z - GROUND.centre.z)).toBeLessThan(GROUND.boundaryRadius);
  },
);
