import { type Object3D, Quaternion, Vector3 } from 'three';
import { lookAt } from '../anim/ik';

const forward = new Vector3(0, 0, 1);
const fade = (t: number) => Math.min(1, Math.max(0, t));

/** Add a restrained look-at to the sampled head track. Restore before the next
 * mixer evaluation, including backwards replay seeks and changes of action. */
export function ballFocus(root: Object3D) {
  const head = root.getObjectByName('Head');
  if (!head) return;
  const source = new Quaternion();
  const direction = new Vector3();
  const face = new Vector3();
  let adjusted = false;
  return {
    restore() {
      if (adjusted) head.quaternion.copy(source);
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
      adjusted = true;
    },
  };
}
