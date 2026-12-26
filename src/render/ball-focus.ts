import { Mesh, type Object3D, Quaternion, Vector3 } from 'three';
import { lookAt } from '../anim/ik';

const forward = new Vector3(0, 0, 1);
const clampAim = (value: number) => Math.max(-1, Math.min(1, value));
const fade = (t: number) => Math.min(1, Math.max(0, t));

/** Add a restrained look-at to the sampled head track. Restore before the next
 * mixer evaluation, including backwards replay seeks and changes of action. */
export function ballFocus(root: Object3D) {
  const head = root.getObjectByName('Head');
  if (!head) return;
  const source = new Quaternion();
  const direction = new Vector3();
  const face = new Vector3();
  const eyes = ['RosterHeads', 'RosterHeadsMid'].map(
    (name) => root.getObjectByName(name)?.children[0],
  );
  function aim(x: number, y: number) {
    for (const eye of eyes) {
      if (!(eye instanceof Mesh) || !eye.morphTargetInfluences) continue;
      const { AimX, AimY } = eye.morphTargetDictionary ?? {};
      if (AimX === undefined || AimY === undefined) continue;
      eye.morphTargetInfluences[AimX] = x;
      eye.morphTargetInfluences[AimY] = y;
    }
  }
  let adjusted = false;
  return {
    restore() {
      if (adjusted) {
        head.quaternion.copy(source);
        aim(0, 0);
      }
      adjusted = false;
    },
    follow(ball: Vector3, elapsed: number, strength = 1) {
      if (elapsed <= 0) return;
      head.getWorldPosition(direction);
      direction.subVectors(ball, direction);
      const distance = direction.length();
      face.copy(forward).transformDirection(head.matrixWorld);
      // Let the authored follow-through take over once the ball has passed the face.
      const visible = fade((face.dot(direction.normalize()) + 0.12) / 0.58);
      const weight = strength * visible * fade(elapsed / 0.12) * fade((distance - 0.18) / 0.6);
      if (weight <= 0) return;
      source.copy(head.quaternion);
      lookAt(head, forward, ball, Math.PI / 7, weight);
      // The eyes take up the remaining angle after head IK, in the mirrored rig's frame.
      head.worldToLocal(direction.copy(ball)).normalize();
      aim(weight * clampAim(direction.x * 3), weight * clampAim(direction.y * 4));
      adjusted = true;
    },
  };
}
