import { AnimationClip, AnimationMixer, MathUtils, Quaternion, Vector3 } from 'three';
import { upperBodyOnly } from '../anim/animator';
import { lookAt, solveTwoBone } from '../anim/ik';
import type { Official, UmpireSignal } from '../game/umpire-signals';
import { PITCH } from '../sim/units';
import type { Character } from './character';
import { CLUB_SIGNALS as MOVES } from './club-motion';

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
  let captured = false;
  const knee = root.getObjectByName('calf_l')!;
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
  function remember(arm: (typeof arms)[number]) {
    arm.shoulder.copy(arm.upper.quaternion);
    arm.elbow.copy(arm.lower.quaternion);
    arm.hand.copy(arm.wrist.quaternion);
    arm.corrected = true;
  }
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
    installCalls(takes: ReadonlyMap<string, AnimationClip>) {
      for (const [signal, name] of Object.entries(MOVES)) {
        const take = takes.get(name);
        if (!take) throw new Error('Missing umpire signal ' + name);
        actions.set(signal, scene.clipAction(take));
      }
      captured = true;
    },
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
        // The captured calls supply the hips and feet as well as the raised arm.
        base.setEffectiveWeight(captured || cue?.signal === 'leg-bye' ? 0.52 * (1 - weight) : 0.52);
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
      if (stance && cue?.signal === 'leg-bye') {
        // The source hand travels through the thigh on a fitted kit. Bring the
        // palm to the outside of the raised knee, following its actual lift.
        const arm = arms[1]!;
        root.worldToLocal(knee.getWorldPosition(target));
        const lift = MathUtils.smoothstep(target.y, 0.53, 0.76);
        if (lift) {
          remember(arm);
          target.x += 0.085;
          target.y += 0.145;
          target.z -= 0.046;
          root.worldToLocal(arm.lower.getWorldPosition(pole));
          pole.x = Math.max(0.265, pole.x);
          solveTwoBone(
            arm.upper,
            arm.lower,
            arm.wrist,
            root.localToWorld(target),
            root.localToWorld(pole),
            lift,
          );
        }
      }
      if (stance && cue?.signal === 'four') {
        // Retarget the sweep in the official's horizontal frame. The original
        // elbow pole can fall behind the chest as the hand crosses the body.
        const arm = arms[0]!;
        const { upper, lower, wrist } = arm;
        root.worldToLocal(lower.getWorldPosition(pole));
        root.worldToLocal(wrist.getWorldPosition(target));
        const across = MathUtils.smoothstep(target.x, -0.37, -0.08);
        const blend = MathUtils.smoothstep(target.z, -0.07, 0.17);
        if (blend > 0) {
          remember(arm);
          pole.x = Math.min(pole.x, -0.38);
          pole.z = Math.max(pole.z, 0.08);
          target.y += 0.12 * across;
          target.x = Math.min(target.x, -0.22 + 0.17 * MathUtils.smoothstep(target.y, 0.94, 1.24));
          target.z = Math.max(target.z, 0.27);
          solveTwoBone(
            upper,
            lower,
            wrist,
            root.localToWorld(target),
            root.localToWorld(pole),
            blend,
          );
        }
      }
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
            .setLength(reach * (captured ? 0.998 : 0.99))
            .add(start);
          remember(arm);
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
