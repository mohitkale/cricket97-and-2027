import { AnimationClip, AnimationMixer, MathUtils, Quaternion, Vector3 } from 'three';
import { upperBodyOnly } from '../anim/animator';
import { lookAt, solveTwoBone } from '../anim/ik';
import type { Official, Signal, UmpireSignal } from '../game/umpire-signals';
import { PITCH } from '../sim/units';
import type { Character } from './character';

const MOVES: Record<Signal, string> = {
  out: 'Umpire_Out',
  four: 'Umpire_Four',
  six: 'Umpire_Six',
  wide: 'Umpire_Wide',
  'no-ball': 'Umpire_No_Ball',
  bye: 'Umpire_Bye',
  'leg-bye': 'Umpire_Leg_Bye',
  'dead-ball': 'Umpire_Dead_Ball',
};

export function createUmpire(
  character: Character,
  motion: ReadonlyMap<string, AnimationClip>,
  official: Official,
  idleName = motion.has('Match_Attention') ? 'Match_Attention' : 'Umpire_No_Ball',
) {
  const { root } = character;
  const scene = new AnimationMixer(root);
  const clip = (name: string, straightLegs = false) => {
    const take = motion.get(name);
    if (!take) throw new Error(`Missing official take ${name}`);
    return scene.clipAction(straightLegs ? upperBodyOnly(take) : take);
  };
  const idle = clip(idleName);
  const actions = new Map(
    Object.entries(MOVES).map(([signal, name]) => [
      signal,
      clip(name, motion.has('Match_Attention') && signal !== 'leg-bye'),
    ]),
  );
  // Attention only keys the arms and fingers. Keep the authored weight shift
  // underneath the calls, with the square-leg official on a separate beat.
  const breathing = idleName === 'Umpire_Attention' ? motion.get('Idle_Loop') : undefined;
  const upper = breathing && upperBodyOnly(breathing);
  const stance = upper && scene.clipAction(upper).play();
  const base =
    breathing &&
    upper &&
    scene
      .clipAction(
        new AnimationClip(
          'Planted',
          breathing.duration,
          breathing.tracks.filter((track) => !upper.tracks.includes(track)),
        ),
      )
      .play();
  // Extend a raised arm along its recorded reach and keep its elbow plane.
  const arms = ['r', 'l'].map((side) => ({
    upper: root.getObjectByName('upperarm_' + side)!,
    lower: root.getObjectByName('lowerarm_' + side)!,
    wrist: root.getObjectByName('hand_' + side)!,
    tip: root.getObjectByName('index_04_leaf_' + side)!,
    knuckle: root.getObjectByName('index_01_' + side)!,
    hand: new Quaternion(),
    shoulder: new Quaternion(),
    elbow: new Quaternion(),
    corrected: false,
  }));
  const start = new Vector3(),
    pole = new Vector3(),
    target = new Vector3();
  let current = idle.play();
  if (official === 'bowler') {
    root.position.set(0, 0, -2.15);
  } else {
    root.position.set(8.5, 0, PITCH.length - PITCH.poppingCrease);
    root.rotation.y = -Math.PI / 2;
  }
  return {
    root,
    sample(time: number, plan: readonly UmpireSignal[]) {
      const cue = plan.find(
        (mark) => mark.official === official && time >= mark.start && time < mark.end,
      );
      const action = (cue && actions.get(cue.signal)) || idle;
      if (action !== current) {
        if (!stance || current !== idle) current.stop();
        current = action.reset().play();
      }
      const duration = current.getClip().duration;
      current.time = cue
        ? Math.min(duration - 1e-5, (duration * (time - cue.start)) / (cue.end - cue.start))
        : 0;
      if (stance && base) {
        stance.time = MathUtils.euclideanModulo(
          time + (official === 'square' ? 0.91 : 0),
          stance.getClip().duration,
        );
        base.time = stance.time;
        const weight = cue
          ? MathUtils.smoothstep(Math.min(time - cue.start, cue.end - time), 0, 0.21)
          : 0;
        // Hold the full signal in the middle, then settle back without a bind-pose frame.
        base.setEffectiveWeight(cue?.signal === 'leg-bye' ? 0.52 * (1 - weight) : 0.52);
        stance.setEffectiveWeight(0.52 * (1 - weight));
        idle.setEffectiveWeight(0.48 * (1 - weight));
        if (current !== idle) current.setEffectiveWeight(weight);
      }
      for (const arm of arms) {
        if (!arm.corrected) continue;
        arm.upper.quaternion.copy(arm.shoulder);
        arm.lower.quaternion.copy(arm.elbow);
        arm.wrist.quaternion.copy(arm.hand);
        arm.corrected = false;
      }
      scene.update(0);
      if (stance && (cue?.signal === 'six' || cue?.signal === 'out' || cue?.signal === 'bye')) {
        for (const arm of arms) {
          const { upper, lower, wrist } = arm;
          upper.getWorldPosition(start);
          wrist.getWorldPosition(target);
          const lift = MathUtils.smoothstep(target.y - start.y, 0.16, 0.39);
          if (!lift) continue;
          lower.getWorldPosition(pole);
          const reach = start.distanceTo(pole) + pole.distanceTo(target);
          target
            .sub(start)
            .setLength(reach * 0.99)
            .add(start);
          arm.shoulder.copy(upper.quaternion);
          arm.elbow.copy(lower.quaternion);
          arm.hand.copy(wrist.quaternion);
          arm.corrected = true;
          solveTwoBone(upper, lower, wrist, target, pole, lift);
          // On a dismissal keep the pointing finger upright as the elbow extends.
          if (cue.signal === 'out') {
            wrist.worldToLocal(arm.tip.getWorldPosition(target));
            wrist.worldToLocal(arm.knuckle.getWorldPosition(pole));
            wrist.getWorldPosition(start);
            start.y += 1;
            lookAt(wrist, target.sub(pole).normalize(), start, 0.78, lift);
          }
        }
      }
      return cue;
    },
  };
}
