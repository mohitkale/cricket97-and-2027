import {
  type AnimationClip,
  AnimationMixer,
  Group,
  MathUtils,
  type PerspectiveCamera,
  Vector3,
} from 'three';
import { lookAt } from '../../anim/ik';
import { OVER_CLIPS } from '../../anim/over-clips';
import { FIELDER_BALL_ON_PALM } from '../../anim/skeleton';
import type { PracticeFrame } from '../../game/pace-practice';
import { type Character, trackPlayerBounds } from '../../render/character';
import { PITCH } from '../../sim/units';
import type { LineupPlayer } from './lineup-kit';
import { playerMorph } from './player-appearance';

const centre = PITCH.length / 2;
const reach = 0.5;
export const CATCH_DURATION = 1.35;
export const FAN_CONTACT = 0.55;
const take = 'Field_Catch_High';
const marker = OVER_CLIPS[take]!.markers[0]!.time;

// Work in delivery coordinates. Seats stay fixed in the venue when the innings changes ends.
// Match the descending flight to the outstretched hands, leaving gaps and clearances alone.
export function standCatch(tail: readonly PracticeFrame[], seats: Float32Array, reverse: boolean) {
  const sign = reverse ? -1 : 1;
  let best = 0.63 ** 2;
  let hit = -1;
  let seat = -1;
  for (let i = 12; i < tail.length; i += 3) {
    const { x, y, z } = tail[i]!.pos;
    if (tail[i]!.bounces !== tail[0]!.bounces || y < 2) break;
    if (y >= tail[i - 1]!.pos.y) continue;
    const radius = Math.hypot(x, z - centre);
    if (radius < 70) continue;
    const scale = sign * (1 + reach / radius);
    const sx = x * scale;
    const sz = centre + (z - centre) * scale;
    for (let j = 0; j < seats.length; j += 4) {
      const dx = seats[j]! - sx;
      if (dx * dx >= best) continue;
      const score = dx * dx + (seats[j + 1]! + 1.65 - y) ** 2 + (seats[j + 2]! - sz) ** 2;
      if (score < best) {
        best = score;
        hit = i;
        seat = j;
      }
    }
  }
  if (hit < 0) return;
  const point = new Vector3().fromArray(seats, seat);
  const root = new Vector3(sign * point.x, point.y, centre + sign * (point.z - centre));
  const from = tail[hit - 12]!;
  return { point, root, from };
}

export function createStandFans(
  scene: Group,
  clips: ReadonlyMap<string, AnimationClip>,
  dress: (index: number, gender: LineupPlayer['gender']) => Character,
) {
  const group = new Group();
  scene.add(group);
  const fans = [0, -1, 1].map((side, i) => {
    const character = dress(i, side === -1 ? 'female' : 'male');
    const { root } = character;
    group.add(root);
    root.position.set(side * 0.68, 0, -Math.abs(side) * 0.12);
    root.rotation.y = -side * 0.42;
    character.setLod(side ? 1 : 0);
    const mixer = new AnimationMixer(root);
    const head = root.getObjectByName('Head')!;
    const reach = mixer.clipAction(clips.get(take)!).play();
    const cheer = side && mixer.clipAction(clips.get('Player_Celebration')!).play();
    return { character, head, rest: head.quaternion.clone(), reach, cheer, mixer, side };
  });
  const catcher = fans[0]!.character;
  const trackBounds = trackPlayerBounds(fans.map(({ character }) => character.root));
  const left = catcher.socket('glove_l');
  const right = catcher.socket('glove_r');
  const [x, y, z] = FIELDER_BALL_ON_PALM;
  const scratch = new Vector3();
  const forward = new Vector3(0, 0, 1);
  const cradle = (ball: Vector3) => {
    right.localToWorld(ball.set(x, y, z));
    ball.lerp(left.localToWorld(scratch.set(-x, y, z)), 0.5);
    ball.y += 0.029;
    return ball;
  };
  // Aim at the contact pose, not the moving wrists during the reach.
  fans[0]!.reach.time = marker;
  fans[0]!.mixer.update(0);
  const receive = group.worldToLocal(cradle(new Vector3()));
  group.visible = false;
  return {
    group,
    sample(
      play: NonNullable<ReturnType<typeof standCatch>>,
      age: number,
      lens: PerspectiveCamera,
      ball: Vector3,
    ) {
      group.position.copy(play.root);
      group.rotation.y = Math.atan2(-play.root.x, centre - play.root.z);
      const elapsed = age - FAN_CONTACT;
      for (const { head, rest, reach, cheer, mixer, side, character } of fans) {
        head.quaternion.copy(rest);
        reach.time = marker + elapsed * 0.44 - side * 0.08;
        if (cheer) {
          const start = elapsed + (side > 0 ? 0.35 : 0.04);
          const weight = MathUtils.smoothstep(start, 0, 0.29);
          reach.setEffectiveWeight(1 - weight);
          cheer.setEffectiveWeight(weight);
          cheer.time = Math.min(cheer.getClip().duration - 1e-5, Math.max(0, start * 0.7));
        }
        mixer.update(0);
        rest.copy(head.quaternion);
        playerMorph(character.root, 'Smile', MathUtils.smoothstep(elapsed, -0.1, 0.3));
      }
      if (elapsed < 0)
        group
          .localToWorld(ball.copy(receive))
          .lerp(scratch.copy(play.from.pos), -elapsed / FAN_CONTACT);
      else cradle(ball);
      for (const { head } of fans) lookAt(head, forward, ball, 0.72, 0.78);
      trackBounds();
      const portrait = lens.aspect < 1;
      lens.fov = (portrait ? 53 : 32) - age * 2;
      group.localToWorld(lens.position.set(portrait ? 0.28 : 1.05, 1.91, 3.26));
      lens.lookAt(group.localToWorld(scratch.set(0, portrait ? 1.64 : 1.38, 0.1)));
      lens.updateProjectionMatrix();
      lens.updateMatrixWorld();
    },
  };
}
