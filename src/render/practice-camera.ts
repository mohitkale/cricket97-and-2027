import { type Object3D, PerspectiveCamera, Vector3 } from 'three';
import type { BroadcastView, FieldView } from '../game/broadcast-replay';
import { GROUND } from '../sim/agents/field';
import { domeHeight } from '../sim/ball/dome';
import type { Vec3 } from '../sim/core/vec';
import { PITCH } from '../sim/units';

const ease = (fraction: number) => {
  const t = Math.min(1, Math.max(0, fraction));
  return t * t * (3 - 2 * t);
};

/** Hold the bowler-end shot through contact, then track the ball above the outfield. */
export function createPracticeCamera() {
  // Preserve depth precision between the turf, pitch and creases at the far end.
  const camera = new PerspectiveCamera(30, 1, 0.6, 180);
  const aim = new Vector3();
  const target = new Vector3();
  const follow = new Vector3();
  const framePoint = new Vector3();
  function centreLens() {
    if (camera.view) camera.view.enabled = false;
    camera.updateProjectionMatrix();
  }
  const stayInside = () => {
    const { x, z } = camera.position;
    const dz = z - PITCH.length / 2;
    camera.position.y = Math.min(camera.position.y, domeHeight(x * x + dz * dz) - 4);
  };
  return {
    camera,
    field(
      width: number,
      height: number,
      ball: Vector3,
      heading: Pick<Vec3, 'x' | 'z'>,
      view: FieldView | 'running',
      catchPoint?: Vec3,
      contactAge = Infinity,
    ) {
      const aspect = width / height;
      const portrait = Math.min(1, Math.max(0, (1 - aspect) / 0.54));
      const x = heading.x;
      const z = heading.z;
      const middle = PITCH.length / 2;
      camera.aspect = aspect;
      if (view === 'running') {
        // Stay on the pitch side of the action. A fixed oblique angle keeps
        // the runners separate while a distant ball moves away and back.
        camera.position.set(
          (x < 0 ? 1 : -1) * (12 + 15 * Math.abs(x)),
          8 + 6 * portrait,
          middle + (z < 0 ? 1 : -1) * (8 + 17 * Math.abs(z)),
        );
        camera.lookAt(0, 1, middle);
        camera.updateMatrixWorld();
        let left = Infinity;
        let right = -Infinity;
        let bottom = Infinity;
        let top = -Infinity;
        const include = (point: Vector3) => {
          framePoint.copy(point).applyMatrix4(camera.matrixWorldInverse);
          const u = framePoint.x / (-framePoint.z * aspect);
          const v = framePoint.y / -framePoint.z;
          left = Math.min(left, u);
          right = Math.max(right, u);
          bottom = Math.min(bottom, v);
          top = Math.max(top, v);
        };
        include(ball);
        // Allow for both running lanes, the helmet and running through a crease.
        for (const side of [-2, 2])
          for (const end of [-1.5, PITCH.length + 1.5]) {
            include(target.set(side, 0, end));
            include(target.set(side, 2, end));
          }
        // Shift the optical centre away from the running panel and score strip.
        const narrow = aspect < 1;
        const tangent = Math.max((right - left) / (narrow ? 1.55 : 1.2), (top - bottom) / 0.84);
        camera.fov = (360 * Math.atan(tangent)) / Math.PI;
        camera.setViewOffset(
          width,
          height,
          width * ((left + right) / (4 * tangent) + (narrow ? 0 : 0.07)),
          height * ((narrow ? 0.12 : 0.02) - (top + bottom) / (4 * tangent)),
          width,
          height,
        );
        return;
      }
      if (view === 'return' && catchPoint) {
        // An elevated diagonal separates the runner and receiver even when
        // their feet are level. Keep the near crease and ball together.
        const end = catchPoint.z;
        const inward = end < middle ? 1 : -1;
        const distance = Math.max(10, 6.2 / aspect);
        camera.position.set(
          x < 0 ? distance : -distance,
          2 + 0.32 * distance,
          end - 0.64 * distance * inward,
        );
        aim.set(0, 0.94, end + 1.8 * inward).lerp(ball, 0.25);
        camera.lookAt(aim);
        camera.updateMatrixWorld();
        let tangent = 0.26;
        const fit = (point: Vector3) => {
          framePoint.copy(point).applyMatrix4(camera.matrixWorldInverse);
          tangent = Math.max(
            tangent,
            Math.max(Math.abs(framePoint.x) / aspect, Math.abs(framePoint.y)) /
              (-framePoint.z * 0.73),
          );
        };
        fit(ball);
        for (const side of [-1.5, 1.5]) {
          fit(target.set(side, 0, end - 0.5 * inward));
          fit(target.set(side, 2, end + 5 * inward));
        }
        camera.fov = (360 * Math.atan(tangent)) / Math.PI;
        centreLens();
        return;
      }
      if (view === 'batter') {
        camera.position.set(-2.8 * (x < 0 ? -1 : 1), 5.4, PITCH.length + 7);
        camera.fov = 38 + portrait * 16;
      } else if (view === 'square') {
        const side = x < 0 ? 1 : -1;
        camera.position.set(24 * side, 12, middle + (z >= 0 ? 15 : -5));
        camera.fov = 39 + portrait * 17;
      } else if (view === 'catch' && catchPoint) {
        const depth = Math.hypot(catchPoint.x, catchPoint.z - middle);
        const inward = depth === 0 ? 0 : Math.min(8, depth) / depth;
        camera.position.set(
          catchPoint.x * (1 - inward) - 5 * z,
          3.6,
          middle + (catchPoint.z - middle) * (1 - inward) + 5 * x,
        );
        camera.fov = 42 + portrait * 16;
      } else {
        // A fixed elevated camera looks out from the field towards the rope and stands.
        const side = x < 0 ? -1 : 1;
        camera.position.set(15 * x - 21 * side * z, 19, middle + 15 * z + 21 * side * x);
        camera.fov = 37 + portrait * 18;
      }
      if (view === 'catch' && catchPoint) {
        aim.copy(ball).lerp(target.set(catchPoint.x, 1.1, catchPoint.z), 0.63);
      } else {
        const groundShare = view === 'outfield' ? 0.06 : 0.15;
        aim.copy(ball).lerp(target.set(0, 0, middle), groundShare);
        aim.y = Math.max(0.6, aim.y - ball.y * 0.2);
      }
      if (contactAge < 0.62 && (view === 'batter' || view === 'square')) {
        const close = 1 - ease(contactAge / 0.62);
        // An oblique side angle separates the blade from the striker's back.
        camera.position.lerp(target.set(x < 0 ? 4.5 : -4.5, 1.65, PITCH.length + 0.2), close);
        aim.lerp(target.set(0, 1.04, PITCH.length - 1.55), close);
      }
      camera.fov += Math.min(12, ball.y * 0.68);
      camera.lookAt(aim);
      centreLens();
      camera.updateMatrixWorld();
      framePoint.copy(ball).project(camera);
      // Keep a high ball clear of the shot cue above and running controls on the right.
      const air = ease((ball.y - 2.5) / 4);
      const excess = Math.max(
        Math.abs(framePoint.x) / (0.65 - 0.36 * air),
        Math.abs(framePoint.y) / (0.59 - 0.32 * air),
      );
      if (excess > 1) {
        camera.lookAt(aim.lerp(ball, 1 - 1 / excess));
        camera.updateMatrixWorld();
        framePoint.copy(ball).project(camera);
        if (
          Math.abs(framePoint.y) > 0.68 - 0.33 * air ||
          Math.abs(framePoint.x) > 0.75 - 0.38 * air ||
          framePoint.z > 1
        ) {
          camera.lookAt(ball);
          camera.updateMatrixWorld();
        }
      }
    },
    betweenBalls(width: number, height: number, lane: number) {
      const aspect = width / height;
      camera.aspect = aspect;
      // A high, oblique pitch view separates the walk back from both creases.
      const narrow = aspect < 1;
      camera.position.set(-Math.sign(lane) * (narrow ? 3 : 12), narrow ? 6 : 5, narrow ? -13 : -11);
      camera.fov = narrow ? 46 : Math.max(32, 38 / aspect);
      camera.lookAt(0, -0.55, narrow ? 4 : 5);
      centreLens();
      camera.updateMatrixWorld();
    },
    official(width: number, height: number, umpire: Object3D, players: readonly Object3D[] = []) {
      // Front three-quarter view from outside the stumps, at either station.
      camera.aspect = width / height;
      camera.fov = camera.aspect < 1 ? 28 : 23.5;
      const distance = Math.max(5.38, 4.95 / camera.aspect);
      umpire.getWorldPosition(aim);
      aim.y += 1.45;
      // Check the sight line to the official before committing to an angle.
      // A non-striker backing up can fill the entire foreground on either side.
      const halfWidth = Math.tan((camera.fov * Math.PI) / 360) * camera.aspect;
      let best = -Infinity;
      for (const side of [0.48, -0.48, 0.88, -0.88, 0, 1.2, -1.2]) {
        follow.set(side, 0, 1).transformDirection(umpire.matrixWorld);
        let clearance = 0;
        for (const player of players) {
          if (!player.visible || player === umpire) continue;
          player.getWorldPosition(framePoint).sub(aim).setY(0);
          const depth = framePoint.dot(follow);
          if (depth <= 0 || depth > distance + 0.45) continue;
          clearance = Math.min(
            clearance,
            // Include shoulders and the whole foreground, even at landscape aspect.
            Math.abs(framePoint.x * follow.z - framePoint.z * follow.x) -
              0.62 -
              Math.max(0, distance - depth) * halfWidth,
          );
        }
        if (clearance > best) {
          target.copy(follow);
          best = clearance;
        }
        if (best >= 0) break;
      }
      camera.position.copy(aim).addScaledVector(target, distance);
      camera.position.y += 0.33;
      camera.lookAt(aim);
      centreLens();
      camera.updateMatrixWorld();
    },
    portrait(width: number, height: number, player: Object3D) {
      const socket = player.getObjectByName('socket_helmet') ?? player;
      socket.getWorldPosition(aim);
      // Frame in the player's facing direction, including left-handed rigs.
      player.localToWorld(target.set(0.42, 0, 1));
      player.getWorldPosition(follow);
      target.sub(follow).setY(0).normalize();
      // Crop to the shoulders. On tall screens back off to retain the width of the kit.
      aim.y += 0.035;
      camera.aspect = width / height;
      camera.fov = 23;
      camera.position.copy(aim).addScaledVector(target, Math.max(2, 1.35 / camera.aspect));
      camera.position.y += 0.16;
      camera.lookAt(aim);
      centreLens();
      camera.updateMatrixWorld();
    },
    cut(
      view: Exclude<BroadcastView, 'follow'>,
      width: number,
      height: number,
      ball: Vector3,
      bowler: Vector3,
      indoor = false,
      breaking = false,
    ) {
      const aspect = width / height;
      camera.aspect = aspect;
      camera.fov = 36 + Math.max(0, 1 - aspect) * 26;
      switch (view) {
        case 'bowler':
          camera.position.set(bowler.x + 2.5, 1.74, bowler.z + 4.5);
          aim.copy(bowler);
          aim.y += 1.22;
          break;
        case 'stumps':
          if (breaking) {
            camera.fov = Math.min(camera.fov, 45);
            camera.position.set(-2.35, 1.18, PITCH.length + 2.3);
            aim.set(0, 0.62, PITCH.length + 0.16);
            break;
          }
          camera.position.set(-1.75, 1.08, PITCH.length + 1.65);
          aim.set(Math.min(0.75, Math.max(-0.75, ball.x)), 0.73, PITCH.length - 1.6);
          break;
        case 'aerial':
          camera.fov += 9;
          if (indoor) {
            camera.position.set(
              26 + ball.x * 0.65,
              27,
              (ball.z - PITCH.length / 2) * 0.65 + PITCH.length / 2 - 12,
            );
            stayInside();
            aim.copy(ball);
          } else {
            camera.position.set(ball.x * 0.3, 54, PITCH.length / 2 - 25);
            aim.set(ball.x * 0.35, 0, PITCH.length / 2 + ball.z * 0.16);
          }
          break;
        case 'crowd':
          camera.position.set(-24, 6, 32);
          aim.set(-37, 7.5, 77);
          break;
      }
      if (indoor && view !== 'crowd') aim.lerp(ball, ease((ball.y - 1.8) / 2.2));
      camera.lookAt(aim);
      centreLens();
      camera.updateMatrixWorld();
    },
    frame(
      width: number,
      height: number,
      ball: Vector3,
      sinceContact: number,
      releaseX = -0.45,
      {
        match = false,
        widePavilion = false,
        elevatedPitch = false,
        approach = 0,
        scenic = false,
        indoor = false,
      } = {},
    ) {
      const aspect = width / height;
      const portrait = Math.min(1, Math.max(0, (1 - aspect) / 0.54));
      const side = releaseX > 0 ? -1 : 1;
      widePavilion ||= scenic && match;
      camera.position.set(
        side * (0.68 - portrait * 0.9),
        match ? 3.45 : 3.05,
        (match ? -17.3 : -13.7) - portrait * (match ? 4 : 7),
      );
      camera.aspect = aspect;
      camera.fov = (widePavilion ? 34 : 29) + portrait * 17;
      aim.set(0, widePavilion ? 0.98 : 0.42, PITCH.poppingCrease);
      if (elevatedPitch) {
        // Look over the umpire and bowler to expose more of the pitch on a phone.
        camera.position.y += 2.9 + 1.55 * portrait;
        aim.z += 4.5;
        camera.fov += (widePavilion ? 7.5 : 3) * (1 - portrait);
      }
      if (!indoor) {
        // Reserve the far fascia and a small strip of sky in the release
        // frame. Keep the lower ray on the run-up. Compute this before the
        // dolly so the lens never pumps as the bowler approaches the crease.
        const eye = camera.position;
        const depth = aim.z - eye.z;
        const down = Math.atan2(eye.y - aim.y, depth);
        const roof = Math.atan2(18.2 - eye.y, GROUND.centre.z + 77 - eye.z);
        const extra = Math.max(0, down + roof + 0.024 - (camera.fov * Math.PI) / 360);
        aim.y = eye.y - depth * Math.tan(down - extra / 2);
        camera.fov += (extra * 180) / Math.PI;
      }
      // Dolly back for longer approaches. Return to the exact batting frame
      // before the delivery stride so aim and timing cues remain stable.
      if (approach > 0) {
        const pull = ease(approach / 1.65);
        camera.position.z -= 6.8 * pull;
        aim.z -= 4.6 * pull;
      }
      const tracking = sinceContact > 0;
      if (tracking) {
        const move = ease(sinceContact / 0.65);
        const distance = 15 - portrait * 3.6;
        const air = ease((ball.y - 1.8) / 4.2);
        const height = Math.max(ball.y, 0.3) + distance * (0.55 - 0.71 * air);
        follow.set(ball.x + 0.68, Math.max(0.8, height), ball.z - distance);
        camera.position.lerp(follow, move);
        if (indoor) stayInside();
        target.copy(ball);
        aim.lerp(target, ease(sinceContact / 0.18));
        camera.fov += move * 8;
      }
      camera.lookAt(aim);
      centreLens();
      camera.updateMatrixWorld();
      if (tracking) {
        framePoint.copy(ball).project(camera);
        if (Math.abs(framePoint.x) > 0.77 || Math.abs(framePoint.y) > 0.66 || framePoint.z > 1) {
          camera.lookAt(target);
          camera.updateMatrixWorld();
        }
      }
    },
  };
}
