import { Group, Vector3 } from 'three';
import { expect, test } from 'vitest';
import { GROUND } from '../sim/agents/field';
import { domeHeight } from '../sim/ball/dome';
import { PITCH, WICKET } from '../sim/units';
import { flightScale } from './ball-view';
import { createPracticeCamera } from './practice-camera';

test.each([16 / 9, 844 / 390, 390 / 844])(
  'reaction close-ups keep both shoulders and the entire head visible at aspect %f',
  (aspect) => {
    const view = createPracticeCamera();
    const player = new Group();
    const socket = new Group();
    socket.name = 'socket_helmet';
    socket.position.set(0.04, 1.57, 0.07);
    player.add(socket);
    player.position.set(5, 0, -2);
    player.rotation.y = 1.63;
    const project = (x: number, y: number, z: number) =>
      socket.localToWorld(new Vector3(x, y, z)).project(view.camera);
    for (const hand of [1, -1]) {
      player.scale.x = hand;
      view.portrait(aspect * 600, 600, player);
      const crown = project(0, 0.28, 0.06);
      const chin = project(0, 0.036, 0.1);
      expect(crown.y).toBeLessThan(0.8);
      expect(chin.y).toBeGreaterThan(-0.15);
      expect((crown.y - chin.y) / 2).toBeGreaterThan(aspect > 1 ? 0.28 : 0.19);
      for (const x of [-0.23, 0.23]) {
        const shoulder = project(x, -0.12, 0);
        expect(Math.abs(shoulder.x)).toBeLessThan(0.95);
        expect(Math.abs(shoulder.y)).toBeLessThan(0.55);
      }
    }
  },
);

test.each([16 / 9, 390 / 844, 360 / 880])(
  'the return shot frames ball, runner, crease and wicket at aspect %f',
  (aspect) => {
    const view = createPracticeCamera();
    for (const end of [0, PITCH.length]) {
      const inward = end === 0 ? 1 : -1;
      const wicket = new Vector3(0, WICKET.height, end);
      for (const side of [-1, 1]) {
        for (const delta of [-7, 0, 7]) {
          const ball = new Vector3(1.2 * side, 1.6, end + delta);
          view.field(aspect * 600, 600, ball, { x: side, z: 0 }, 'return', wicket);
          const runner = new Vector3(1.4 * side, 1, end).project(view.camera);
          const receiver = new Vector3(0, 1, end).project(view.camera);
          expect(runner.distanceTo(receiver)).toBeGreaterThan(0.05);
          for (const point of [
            ball,
            wicket,
            new Vector3(0, 0, end + PITCH.poppingCrease * inward),
            new Vector3(1.4 * side, 1.9, end + 4.8 * inward),
          ]) {
            const projected = point.clone().project(view.camera);
            expect(Math.abs(projected.x)).toBeLessThan(0.8);
            expect(Math.abs(projected.y)).toBeLessThan(0.8);
            expect(Math.abs(projected.z)).toBeLessThan(1);
          }
        }
      }
    }
  },
);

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

test.each([844 / 390, 16 / 9, 390 / 844])(
  'the far stand, scoreboard and striker stay in frame through release at aspect %f',
  (aspect) => {
    const view = createPracticeCamera();
    const release = new Vector3(-0.45, 2.32, PITCH.poppingCrease);
    // Horizon scoreboard and roof, Eden and MCG roofs, Jamtha canopy and Ahmedabad light band.
    const skyline = [
      [11.9, 81.9],
      [13.7, 92],
      [16.7, 94.5],
      [17.8, 100.9],
      [17.3, 87.1],
      [13.9, 86.9],
    ] as const;
    for (const match of [false, true])
      for (const elevatedPitch of [false, true])
        for (const widePavilion of [false, true])
          for (const approach of [2, 0.8, 0]) {
            const mode = { match, elevatedPitch, widePavilion, approach };
            view.frame(600 * aspect, 600, release, 0, release.x, mode);
            for (const [height, z] of skyline) {
              const edge = new Vector3(0, height, z).project(view.camera);
              expect(edge.y, JSON.stringify(mode)).toBeLessThan(0.97);
            }
            for (const point of [release.clone(), new Vector3(0, 0.04, PITCH.length - 2)]) {
              const { x, y, z } = point.project(view.camera);
              expect(Math.abs(x)).toBeLessThan(0.8);
              expect(Math.abs(y)).toBeLessThan(0.8);
              expect(Math.abs(z)).toBeLessThan(1);
            }
          }
  },
);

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

test.each([
  [367, 820],
  [844, 390],
] as const)('mobile framing shows the pitch and bowling targets at %d × %d', (width, height) => {
  const view = createPracticeCamera();
  const release = new Vector3(-0.45, 2.32, PITCH.poppingCrease);
  const landing = new Vector3(0, 0.025, PITCH.length - 10.2);
  const umpireHead = new Vector3(0, 1.85, -2.15);
  const project = (point: Vector3) => point.clone().project(view.camera);
  const pitchHeight = () =>
    project(new Vector3(0, 0, PITCH.length)).y - project(new Vector3(0, 0, 0)).y;

  view.frame(width, height, release, 0, release.x, { match: true });
  const previousHeight = pitchHeight();
  view.frame(width, height, release, 0, release.x, { match: true, elevatedPitch: true });
  expect(project(landing).y - project(umpireHead).y).toBeGreaterThan(0.06);
  expect(pitchHeight()).toBeGreaterThan(previousHeight * 1.3);
  for (const point of [release, landing, new Vector3(0, WICKET.height, PITCH.length)]) {
    const visible = project(point);
    expect(Math.abs(visible.x)).toBeLessThan(0.9);
    expect(Math.abs(visible.y)).toBeLessThan(0.9);
  }

  for (const widePavilion of [false, true]) {
    view.frame(width, height, release, 0, release.x, {
      match: true,
      elevatedPitch: true,
      widePavilion,
    });
    for (const point of [
      new Vector3(1.6, 0.045, PITCH.length - 11.2),
      new Vector3(0, 0.045, PITCH.length - 5.45),
      new Vector3(-1.6, 0.045, PITCH.length - 0.4),
    ]) {
      const target = project(point);
      expect(Math.abs(target.x)).toBeLessThan(0.9);
      expect(target.y).toBeLessThan(0.9);
      expect(target.y).toBeGreaterThan(project(umpireHead).y + 0.06);
    }
  }
  expect(project(new Vector3(0, 17.6, GROUND.centre.z + 77)).y).toBeLessThan(0.99);
});

test.each([844 / 390, 390 / 844])(
  'both officials face the lens with space for a wide or a six at aspect %f',
  (aspect) => {
    const view = createPracticeCamera();
    for (const square of [false, true]) {
      const umpire = new Group();
      umpire.position.set(square ? 8.5 : 0, 0, square ? 18.9 : -2.15);
      umpire.rotation.y = square ? -Math.PI / 2 : 0;
      view.official(aspect * 600, 600, umpire);
      const eye = umpire.worldToLocal(view.camera.position.clone());
      expect(eye.z).toBeGreaterThan(4);
      for (const x of [-1, 1]) {
        for (const hand of [new Vector3(x, 1.45, 0), new Vector3(x * 0.36, 2.36, 0)]) {
          umpire.localToWorld(hand).project(view.camera);
          expect(Math.abs(hand.x)).toBeLessThan(0.9);
          expect(Math.abs(hand.y)).toBeLessThan(0.9);
        }
      }
    }
  },
);

test('the official shot clears a non-striker who has backed up into the default sight line', () => {
  const view = createPracticeCamera();
  const umpire = new Group();
  const partner = new Group();
  umpire.position.z = -2.15;
  partner.position.set(1.45, 0, 1.8);
  view.official(844, 390, umpire, [umpire, partner]);
  expect(view.camera.position.x).toBeLessThan(0);
  partner.position.x *= -1;
  view.official(844, 390, umpire, [umpire, partner]);
  expect(view.camera.position.x).toBeGreaterThan(0);
});

test.each([844 / 390, 390 / 844, 1, 360 / 880])(
  'reset shows the crease pair and the official on either approach at %f',
  (aspect) => {
    const view = createPracticeCamera();
    for (const side of [1, -1]) {
      view.betweenBalls(aspect * 600, 600, 1.45 * side);
      for (const point of [
        new Vector3(0, 1, -2.15),
        new Vector3(1.45 * side, 1, 0.98),
        new Vector3(0, 1, 19),
        new Vector3(-0.6 * side, 1, 1.6),
      ]) {
        point.project(view.camera);
        expect(Math.abs(point.x)).toBeLessThan(0.92);
        expect(Math.abs(point.y)).toBeLessThan(0.63);
      }
    }
  },
);

test('scenic match view fits the offshore lighthouse and keeps the release in shot', () => {
  const view = createPracticeCamera();
  const ball = new Vector3(-0.45, 2.12, PITCH.poppingCrease);
  view.frame(844, 390, ball, 0, ball.x, { match: true, elevatedPitch: true, scenic: true });
  for (const p of [
    ball,
    new Vector3(-31, 22, 106 + GROUND.centre.z),
    new Vector3(0, 0, PITCH.length),
  ]) {
    const point = p.clone().project(view.camera);
    expect(Math.abs(point.x)).toBeLessThan(1);
    expect(Math.abs(point.y)).toBeLessThan(1);
  }
});

test.each([
  [844, 390],
  [390, 844],
  [1920, 1080],
])('indoor flight remains visible under the roof at %d × %d', (width, height) => {
  const view = createPracticeCamera();
  const spot = new Vector3();
  for (const x of [-59, 0, 59]) {
    const ball = new Vector3(x, domeHeight(x * x) - 0.04, GROUND.centre.z);
    const visible = () => {
      const eye = view.camera.position;
      expect(eye.y).toBeLessThan(domeHeight(eye.x ** 2 + (eye.z - GROUND.centre.z) ** 2) - 1);
      const p = spot.copy(ball).project(view.camera);
      expect(Math.abs(p.x)).toBeLessThan(0.78);
      expect(Math.abs(p.y)).toBeLessThan(0.72);
      expect(Math.abs(p.z)).toBeLessThan(1);
    };
    view.frame(width, height, ball, 1, -0.45, { indoor: true });
    visible();
    view.field(width, height, ball, { x: Math.sign(x), z: x ? 0 : -1 }, x ? 'outfield' : 'batter');
    visible();
    expect(Math.abs(spot.y)).toBeLessThan(0.36);
    for (const cut of ['aerial', 'stumps', 'bowler'] as const) {
      view.cut(cut, width, height, ball, new Vector3(1, 0, 0), true);
      visible();
    }
    expect(flightScale(view.camera, ball, height)).toBeGreaterThanOrEqual(1);
    expect(flightScale(view.camera, new Vector3(x, 1, 5), height)).toBe(1);
  }
});
