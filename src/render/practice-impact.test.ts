import { Vector3 } from 'three';
import { expect, test } from 'vitest';
import { PITCH, WICKET } from '../sim/units';
import { createPracticeCamera } from './practice-camera';
import { wicketPose } from './wicket';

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
