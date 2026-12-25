import {
  type AnimationClip,
  LinearInterpolant,
  type Object3D,
  Quaternion,
  type SkinnedMesh,
} from 'three';
import { blink, reaction } from '../../../assets/src/clips/2027-portrait.json';
import type { playerAppearance } from './player-appearance';

const track = (data: number[], times = reaction.times) => {
  const sampler = new LinearInterpolant(Float32Array.from(times), Float32Array.from(data), 1);
  return (time: number): number => sampler.evaluate(time)[0]!;
};
const mouth = track(reaction.mouth);
const brow = track(reaction.brow);
const shout = track(reaction.shout);
const blinkAt = track(blink.weights, blink.times);
export function portraitBlink(time: number) {
  return blinkAt(time % blink.times.at(-1)!);
}

type Personality = ReturnType<typeof playerAppearance>;
type Role = 'scorer' | 'partner' | 'fielder' | 'dismissed';
const arms = /^(clavicle|upperarm|lowerarm|hand)_[lr]$/;

export function reactionTake(won: boolean, role: Role, manner: number) {
  if (won && (role === 'fielder' || manner === 2)) return 'Player_Celebration';
  if (!won && role === 'fielder' && manner === 0) return 'Idle_Talking_Loop';
  if (!won && role === 'fielder' && manner === 1) return 'Idle_FoldArms_Loop';
  if (won && manner === 1) return 'Yes';
  if (!won && (role === 'dismissed' || role === 'fielder') && manner === 2) return 'Idle_No_Loop';
  return undefined;
}

// Layer upper-body takes over the actual play. The original bone and face poses are
// restored before the next sample, including seeks, actor swaps and delayed resets.
export function createPlayerReactions(clips: AnimationClip[]) {
  const takes = new Map(
    clips.map((clip) => {
      const tracks = clip.tracks.flatMap((track) => {
        const [bone, property] = track.name.split('.');
        if (
          !bone ||
          property !== 'quaternion' ||
          !(arms.test(bone) || bone === 'Head' || bone === 'neck_01')
        )
          return [];
        return [
          {
            bone,
            arm: arms.test(bone),
            sampler: track.InterpolantFactoryMethodLinear(),
          },
        ];
      });
      return [clip.name, { duration: clip.duration, tracks }] as const;
    }),
  );
  function bind(root: Object3D) {
    const joints = new Map<string, { node: Object3D; rest: Quaternion }>();
    const faces: { weights: number[]; index: number; name: string; rest: number }[] = [];
    root.traverse((node) => {
      if (arms.test(node.name) || node.name === 'Head' || node.name === 'neck_01')
        joints.set(node.name, { node, rest: new Quaternion() });
      const mesh = node as SkinnedMesh;
      for (const name of [
        'Smile',
        'HalfSmile',
        'Appeal',
        'Brow',
        'BrowLift',
        'LipPress',
        'Blink',
      ]) {
        const index = mesh.morphTargetDictionary?.[name];
        if (index !== undefined && mesh.morphTargetInfluences)
          faces.push({ weights: mesh.morphTargetInfluences, index, name, rest: 0 });
      }
    });
    return { joints, faces };
  }
  const bindings = new WeakMap<Object3D, ReturnType<typeof bind>>();
  const active = new Set<ReturnType<typeof bind>>();
  const target = new Quaternion();
  return {
    clear() {
      for (const { joints, faces } of active) {
        for (const { node, rest } of joints.values()) node.quaternion.copy(rest);
        for (const face of faces) face.weights[face.index] = face.rest;
      }
      active.clear();
    },
    sample(
      root: Object3D,
      profile: Personality,
      role: Role,
      won: boolean,
      elapsed: number,
      big = false,
    ) {
      const { manner, reactionSpeed } = profile;
      const local = (elapsed - (role === 'partner' ? 0.16 : 0) - 0.07 * manner) * reactionSpeed;
      if (local <= 0 || local >= 1.55 || !root.visible) return;
      const name = reactionTake(won, role, manner);
      const take = name && takes.get(name);
      const weight = Math.min(1, local / 0.22, (1.55 - local) / 0.3);
      const binding = bindings.get(root) ?? bind(root);
      bindings.set(root, binding);
      if (active.has(binding)) return;
      active.add(binding);
      for (const { node, rest } of binding.joints.values()) rest.copy(node.quaternion);
      const amplitude = [0.58, 0.76, 1][manner] ?? 1;
      for (const { bone, arm, sampler } of take?.tracks ?? []) {
        const freeArmSalute =
          role === 'partner' && won && big && manner === 2 && bone.endsWith('_l');
        if (arm && !freeArmSalute && (role !== 'fielder' || name === 'Idle_No_Loop')) continue;
        const joint = binding.joints.get(bone);
        if (!joint) continue;
        // Let the field discussion play in real time within the shorter reaction window.
        const at = name === 'Idle_Talking_Loop' ? local : (local / 1.55) * (take?.duration ?? 0);
        target.fromArray(sampler.evaluate(at));
        joint.node.quaternion.slerp(target, weight * amplitude);
      }
      const warmth = mouth(local);
      const lift = brow(local);
      const expressions: Record<string, number> = won
        ? {
            HalfSmile: manner === 0 ? warmth : 0,
            Smile: manner === 0 ? 0 : amplitude * warmth,
            BrowLift: lift * (manner === 1 ? 0.34 : 0.15),
            Appeal: big && manner === 2 ? 0.44 * shout(local) : 0,
          }
        : {
            Blink: portraitBlink(local + 0.38),
            LipPress: (manner === 0 ? 1 : 0.62) * warmth,
            Brow: (manner === 1 ? 0.94 : 0.3) * warmth,
            BrowLift: (manner === 2 ? 0.92 : 0.48) * lift,
          };
      for (const face of binding.faces) {
        face.rest = face.weights[face.index] ?? 0;
        const goal = expressions[face.name] ?? 0;
        face.weights[face.index] = face.rest + (goal - face.rest) * weight;
      }
      return name;
    },
  };
}
