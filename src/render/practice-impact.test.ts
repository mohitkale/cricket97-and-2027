import { Vector3 } from 'three';
import { expect, test } from 'vitest';
import { PITCH, WICKET } from '../sim/units';
import { createPracticeCamera } from './practice-camera';
import { wicketPose } from './wicket';

test.each([844 / 390, 16 / 9, 390 / 844, 360 / 880])(
  'a live run frames both lanes and the ball clear of the controls at aspect %f',
  (aspect) => {
    const view = createPracticeCamera();
    const width = aspect * 600;
    const height = 600;
    const visible = (point: Vector3) => {
      const p = point.project(view.camera);
      expect(Math.abs(p.z)).toBeLessThan(1);
      expect(p.x).toBeGreaterThan(-0.8);
      expect(p.x).toBeLessThan(aspect < 1 ? 0.8 : 0.47);
      expect(p.y).toBeGreaterThan(aspect < 1 ? -0.2 : -0.4);
      expect(p.y).toBeLessThan(aspect < 1 ? 0.68 : 0.47);
    };
    for (const x of [-1, -0.6, 0, 0.6, 1]) {
      for (const side of [-1, 1]) {
        const z = Math.sqrt(1 - x * x) * side;
        for (const distance of [14, 55, 32, 9]) {
          const ball = new Vector3(distance * x, distance === 32 ? 7 : 0.1, 18 + distance * z);
          view.field(width, height, ball, { x, z }, 'running');
          visible(ball);
          const runner = new Vector3(1.45, 1.8, 10).project(view.camera);
          const feet = new Vector3(1.45, 0, 10).project(view.camera);
          const partner = new Vector3(-1.45, 1.8, 10).project(view.camera);
          expect(runner.y - feet.y).toBeGreaterThan(0.035);
          expect(runner.distanceTo(partner)).toBeGreaterThan(0.03);
          for (const lane of [-1.45, 1.45]) {
            for (const at of [-1, 10, PITCH.length + 1]) {
              visible(new Vector3(lane, 0, at));
              visible(new Vector3(lane, 1.95, at));
            }
          }
        }
      }
    }
    // Switching to a replay or the next delivery must clear the offset.
    const ball = new Vector3(0, 0.5, PITCH.length);
    view.cut('stumps', width, height, ball, new Vector3());
    expect(view.camera.view?.enabled).toBeFalsy();
    view.field(width, height, ball, { x: 1, z: 0 }, 'running');
    view.frame(width, height, ball, 0);
    expect(view.camera.view?.enabled).toBeFalsy();
  },
);

test.each([844 / 390, 390 / 844, 360 / 880])(
  'the contact angle shows the striker at impact and follows the ball at aspect %f',
  (aspect) => {
    const view = createPracticeCamera();
    for (const side of [-1, 1]) {
      for (const angle of ['batter', 'square'] as const) {
        const heading = angle === 'batter' ? { x: side * 0.2, z: -0.98 } : { x: side, z: 0 };
        for (const age of [0, 0.08, 0.16, 0.28, 0.48, 0.65]) {
          const ball = new Vector3(
            side * 0.26 + heading.x * 32 * age,
            0.32 + 17 * age,
            PITCH.length - 1.75 + heading.z * 32 * age,
          );
          view.field(aspect * 600, 600, ball, heading, angle, undefined, age);
          const projected = ball.clone().project(view.camera);
          expect(Math.abs(projected.x)).toBeLessThan(0.8);
          expect(Math.abs(projected.y)).toBeLessThan(0.8);
          expect(Math.abs(projected.z)).toBeLessThan(1);
          if (age === 0) {
            const head = new Vector3(0, 1.8, PITCH.length - 1.3).project(view.camera);
            expect(Math.abs(head.x)).toBeLessThan(0.8);
            expect(Math.abs(head.y)).toBeLessThan(0.8);
            expect(head.y - projected.y).toBeGreaterThan(0.45);
            expect(Math.abs(head.x - projected.x)).toBeGreaterThan(0.075);
          }
        }
      }
    }
  },
);

test.each([844 / 390, 390 / 844, 360 / 880])(
  'the bowled cut frames the wicket and the bails lifting at aspect %f',
  (aspect) => {
    const view = createPracticeCamera();
    const impact = new Vector3(0, 0.3, PITCH.length);
    view.cut('stumps', aspect * 600, 600, impact, new Vector3(), false, true);
    const hit = { at: impact, vel: { x: 0, y: 1, z: 30 }, t: 0.6 };
    for (const time of [0, 0.08]) {
      for (const { position } of Object.values(wicketPose(hit, time))) {
        const piece = new Vector3(...position);
        piece.z += PITCH.length;
        piece.project(view.camera);
        expect(Math.abs(piece.x)).toBeLessThan(0.9);
        expect(Math.abs(piece.y)).toBeLessThan(0.8);
        expect(Math.abs(piece.z)).toBeLessThan(1);
      }
    }
    const top = new Vector3(0, WICKET.height, PITCH.length).project(view.camera);
    const base = new Vector3(0, 0, PITCH.length).project(view.camera);
    expect(top.y - base.y).toBeGreaterThan(0.45);
  },
);
