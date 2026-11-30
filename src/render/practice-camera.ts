import { PerspectiveCamera, Vector3 } from 'three';
import type { BroadcastView } from '../game/broadcast-replay';
import { PITCH } from '../sim/units';

const ease = (fraction: number) => {
  const t = Math.min(1, Math.max(0, fraction));
  return t * t * (3 - 2 * t);
};

/** Hold the bowler-end shot through contact, then track the ball above the outfield. */
export function createPracticeCamera() {
  const camera = new PerspectiveCamera(30, 1, 0.1, 180);
  const aim = new Vector3();
  const target = new Vector3();
  const follow = new Vector3();
  const framePoint = new Vector3();
  return {
    camera,
    field(width: number, height: number, ball: Vector3, heading: Vector3, age: number) {
      const aspect = width / height;
      const portrait = Math.min(1, Math.max(0, (1 - aspect) / 0.54));
      const x = heading.x;
      const z = heading.z;
      const middle = PITCH.length / 2;
      const distance = Math.hypot(ball.x, ball.z - middle);
      const view = age >= 0.72 && distance > 29 ? 'outfield' : z < -0.76 ? 'batter' : 'square';
      camera.aspect = aspect;
      if (view === 'batter') {
        camera.position.set(-2.8 * (x < 0 ? -1 : 1), 5.4, PITCH.length + 7);
        camera.fov = 38 + portrait * 16;
      } else if (view === 'square') {
        const side = x < 0 ? 1 : -1;
        camera.position.set(24 * side, 12, middle + (z >= 0 ? 15 : -5));
        camera.fov = 39 + portrait * 17;
      } else {
        // A fixed elevated camera looks out from the field towards the rope and stands.
        const side = x < 0 ? -1 : 1;
        camera.position.set(15 * x - 21 * side * z, 19, middle + 15 * z + 21 * side * x);
        camera.fov = 37 + portrait * 18;
      }
      const groundShare = view === 'outfield' ? 0.06 : 0.15;
      aim.copy(ball).lerp(target.set(0, 0, middle), groundShare);
      aim.y = Math.max(0.6, aim.y - ball.y * 0.2);
      camera.fov += Math.min(12, ball.y * 0.68);
      camera.lookAt(aim);
      camera.updateProjectionMatrix();
      camera.updateMatrixWorld();
      framePoint.copy(ball).project(camera);
      if (Math.abs(framePoint.x) > 0.73 || Math.abs(framePoint.y) > 0.68) {
        camera.lookAt(ball);
        camera.updateMatrixWorld();
      }
      return view;
    },
    cut(
      view: Exclude<BroadcastView, 'follow'>,
      width: number,
      height: number,
      ball: Vector3,
      bowler: Vector3,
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
          camera.position.set(-1.75, 1.08, PITCH.length + 1.65);
          aim.set(Math.min(0.75, Math.max(-0.75, ball.x)), 0.73, PITCH.length - 1.6);
          break;
        case 'aerial':
          camera.fov += 9;
          camera.position.set(ball.x * 0.3, 54, PITCH.length / 2 - 25);
          aim.set(ball.x * 0.35, 0, PITCH.length / 2 + ball.z * 0.16);
          break;
        case 'crowd':
          camera.position.set(-24, 6, 32);
          aim.set(-37, 7.5, 77);
          break;
      }
      camera.lookAt(aim);
      camera.updateProjectionMatrix();
      camera.updateMatrixWorld();
      return camera.position.distanceTo(aim);
    },
    frame(width: number, height: number, ball: Vector3, sinceContact: number, releaseX = -0.45) {
      const aspect = width / height;
      const portrait = Math.min(1, Math.max(0, (1 - aspect) / 0.54));
      const side = releaseX > 0 ? -1 : 1;
      camera.position.set(side * (0.68 - portrait * 0.9), 3.05, -13.7 - portrait * 7);
      camera.aspect = aspect;
      camera.fov = 29 + portrait * 17;
      aim.set(0, 0.42, PITCH.poppingCrease);
      const tracking = sinceContact > 0;
      if (tracking) {
        const move = ease(sinceContact / 0.65);
        const distance = 15 - portrait * 3.6;
        const air = ease((ball.y - 1.8) / 4.2);
        const height = Math.max(ball.y, 0.3) + distance * (0.55 - 0.71 * air);
        follow.set(ball.x + 0.68, Math.max(0.8, height), ball.z - distance);
        camera.position.lerp(follow, move);
        target.copy(ball);
        aim.lerp(target, ease(sinceContact / 0.18));
        camera.fov += move * 8;
      }
      camera.lookAt(aim);
      camera.updateProjectionMatrix();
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
