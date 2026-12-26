import {
  type AnimationClip,
  LinearInterpolant,
  Matrix4,
  type Object3D,
  Quaternion,
  type SkinnedMesh,
  Vector3,
} from 'three';
import { blink, reaction } from '../../../assets/src/clips/2027-portrait.json';
import { solveTwoBone } from '../../anim/ik';
import { CLUB_REACTIONS } from '../../render/club-motion';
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
const body = /^(pelvis|spine_0[123]|neck_01|Head|(thigh|calf|foot)_[lr])$/;
const arms = /^(clavicle|upperarm|lowerarm|hand|(thumb|index|middle|ring|pinky)_0[123])_[lr]$/;

export function reactionTake(won: boolean, role: Role, manner: number) {
  if (won && (role === 'fielder' || manner === 2)) return 'Player_Celebration';
  if (!won && role === 'fielder' && manner === 0) return 'Idle_Talking_Loop';
  if (!won && role === 'fielder' && manner === 1) return 'Idle_FoldArms_Loop';
  if (won && manner === 1) return 'Yes';
  if (!won && (role === 'dismissed' || role === 'fielder') && manner === 2) return 'Idle_No_Loop';
  return undefined;
}

// Layer the reaction takes over the actual play. The original bone and face poses are
// restored before the next sample, including seeks, actor swaps and delayed resets.
export function createPlayerReactions(
  clips: AnimationClip[],
  pack?: ReadonlyMap<string, AnimationClip>,
) {
  const full = new Map(
    CLUB_REACTIONS.flatMap((name) => {
      const clip = pack?.get(name);
      if (!clip) return [];
      const tracks = clip.tracks.flatMap((track) => {
        const [bone, property] = track.name.split('.');
        if (
          !bone ||
          !(body.test(bone) || arms.test(bone)) ||
          (property !== 'quaternion' && track.name !== 'pelvis.position')
        )
          return [];
        const sampler = track.InterpolantFactoryMethodLinear();
        const origin =
          property === 'quaternion' ? new Quaternion().fromArray(track.values).invert() : undefined;
        return [{ bone, sampler, origin, start: track.values }];
      });
      return [[name, { duration: clip.duration, tracks }] as const];
    }),
  );
  const takes = new Map(
    clips.map((base) => {
      // Salutes can use the captured arm layer without replacing the batting grip.
      const clip = base.name === 'Player_Celebration' ? (pack?.get(base.name) ?? base) : base;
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
      if (arms.test(node.name) || body.test(node.name))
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
    const feet = ['l', 'r'].flatMap((side) => {
      const ankle = joints.get('foot_' + side)?.node;
      const knee = ankle?.parent,
        thigh = knee?.parent;
      return ankle && knee && thigh
        ? [{ ankle, knee, thigh, plant: new Vector3(), sole: new Matrix4() }]
        : [];
    });
    return { joints, faces, feet, hips: joints.get('pelvis')?.node, position: new Vector3() };
  }
  const bindings = new WeakMap<Object3D, ReturnType<typeof bind>>();
  const active = new Set<ReturnType<typeof bind>>();
  const target = new Quaternion();
  const point = new Vector3(),
    frame = new Matrix4(),
    relative = new Matrix4(),
    originalBat = new Matrix4();
  let blade: Object3D | undefined;
  let auto = false;
  return {
    get tracked() {
      return full.size > 0;
    },
    clear() {
      if (blade) {
        blade.matrix.copy(originalBat);
        blade.matrixAutoUpdate = auto;
        blade.matrixWorldNeedsUpdate = true;
        blade = undefined;
      }
      for (const { joints, faces, hips, position } of active) {
        hips?.position.copy(position);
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
      {
        keeper = false,
        appeal = false,
        acknowledge = false,
        bat,
      }: { keeper?: boolean; appeal?: boolean; acknowledge?: boolean; bat?: Object3D } = {},
    ) {
      const { manner, reactionSpeed } = profile;
      const salute = won && acknowledge && role === 'scorer';
      const local =
        (elapsed - (role === 'partner' ? 0.16 : 0) - 0.07 * manner) *
        reactionSpeed *
        (salute ? 0.76 : 1);
      if (local <= 0 || local >= 1.55 || !root.visible) return;
      const batter = role !== 'fielder';
      const action = appeal
        ? keeper
          ? 'Keeper_Appeal'
          : 'Bowling_Appeal'
        : role === 'scorer'
          ? 'Batter_Acknowledge'
          : role === 'partner'
            ? 'Batter_Partner'
            : role === 'dismissed'
              ? bat
                ? 'Batter_Beaten'
                : 'Batter_Dismissed'
              : won
                ? keeper
                  ? 'Keeper_Celebration'
                  : 'Player_Celebration'
                : undefined;
      const pose = action && full.get(action);
      const name = salute ? 'Player_Celebration' : reactionTake(won, role, manner);
      const take = name && takes.get(name);
      const weight = Math.min(1, local / 0.22, (1.55 - local) / 0.3);
      const binding = bindings.get(root) ?? bind(root);
      bindings.set(root, binding);
      if (active.has(binding)) return;
      active.add(binding);
      for (const { node, rest } of binding.joints.values()) rest.copy(node.quaternion);
      const { hips, position, feet } = binding;
      if (hips) position.copy(hips.position);
      const amplitude = [0.58, 0.76, 1][manner] ?? 1;
      if (pose) {
        const blend = weight * (batter ? 0.5 + amplitude * 0.5 : 0.88 + amplitude * 0.12);
        // Preserve the planted stance, including mirrored rigs and the keeper's wider crouch.
        const wrist = binding.joints.get('hand_r')?.node;
        for (const { ankle, plant, sole } of feet) {
          ankle.getWorldPosition(plant);
          sole.copy(ankle.matrixWorld);
        }
        if (wrist && bat) {
          wrist.updateWorldMatrix(true, false);
          bat.updateWorldMatrix(true, false);
          originalBat.copy(bat.matrix);
          auto = bat.matrixAutoUpdate;
          blade = bat;
          frame.copy(wrist.matrixWorld).invert().multiply(bat.matrixWorld);
        }
        for (const { bone, sampler, origin, start } of pose.tracks) {
          const joint = binding.joints.get(bone);
          if (!joint || (batter && arms.test(bone))) continue;
          const values = sampler.evaluate((local * pose.duration) / 1.55);
          if (!origin) {
            // Preserve the bowler's follow-through. Z is the standing height in this
            // rig, X/Y are measured relative to the start of the reaction.
            if (!batter)
              joint.node.position.lerp(
                point.set(
                  position.x + values[0]! - start[0]!,
                  position.y + values[1]! - start[1]!,
                  values[2]!,
                ),
                blend,
              );
            continue;
          }
          target.fromArray(values);
          // Add only the measured change to the striker's current follow-through.
          if (batter) target.premultiply(origin).premultiply(joint.rest);
          joint.node.quaternion.slerp(target, blend);
        }
        for (const { ankle, knee, thigh, plant, sole } of feet) {
          solveTwoBone(thigh, knee, ankle, plant, knee.getWorldPosition(point));
          relative.copy(knee.matrixWorld).invert().multiply(sole);
          ankle.quaternion.setFromRotationMatrix(sole.extractRotation(relative));
        }
        // The striker's bat lives outside the skeleton. Runners already carry
        // theirs on the hand socket, so only the independent bat needs moving.
        if (wrist && bat) {
          wrist.updateWorldMatrix(true, false);
          bat.matrixAutoUpdate = false;
          bat.matrix.multiplyMatrices(wrist.matrixWorld, frame);
          if (bat.parent) bat.matrix.premultiply(frame.copy(bat.parent.matrixWorld).invert());
          bat.matrixWorldNeedsUpdate = true;
        }
      }
      for (const { bone, arm, sampler } of take?.tracks ?? []) {
        if (pose && (!batter || !arm)) continue;
        const freeArmSalute =
          (salute || (role === 'partner' && won && big && manner === 2)) &&
          bone.endsWith('_l') &&
          !bone.includes('_0');
        if (arm && !freeArmSalute && (role !== 'fielder' || name === 'Idle_No_Loop')) continue;
        const joint = binding.joints.get(bone);
        if (!joint) continue;
        // Let the field discussion play in real time within the shorter reaction window.
        const at = name === 'Idle_Talking_Loop' ? local : (local / 1.55) * (take?.duration ?? 0);
        target.fromArray(sampler.evaluate(at));
        // Even a quiet player needs to clear the shoulder for a visible acknowledgement.
        const fullGesture = (freeArmSalute && salute) || (role === 'fielder' && won && big && arm);
        joint.node.quaternion.slerp(target, fullGesture ? weight : weight * amplitude);
      }
      const warmth = mouth(local);
      const lift = brow(local);
      const expressions: Record<string, number> =
        won && !appeal
          ? {
              Blink: portraitBlink(local + 0.26),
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
      if (appeal) expressions.Appeal = shout(local);
      for (const face of binding.faces) {
        face.rest = face.weights[face.index] ?? 0;
        const goal = expressions[face.name] ?? 0;
        face.weights[face.index] = face.rest + (goal - face.rest) * weight;
      }
      return pose ? action : name;
    },
  };
}
