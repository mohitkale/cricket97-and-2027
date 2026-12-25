// Bake a single-camera cricket performance onto the shared skeleton, offline.
// The pitch coordinates, event contacts and held equipment belong to the base takes.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { Document, type Node, NodeIO } from '@gltf-transform/core';
import { AnimationMixer, MathUtils, type Object3D, Quaternion, Vector3 } from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import actions from '../../assets/src/capture/club-actions.json' with { type: 'json' };
import data from '../../assets/src/capture/club-cricket.json' with { type: 'json' };
import deliveries from '../../assets/src/capture/club-deliveries.json' with { type: 'json' };
import reactions from '../../assets/src/capture/club-reactions.json' with { type: 'json' };
import routines from '../../assets/src/capture/club-routines.json' with { type: 'json' };
import runups from '../../assets/src/capture/club-runups.json' with { type: 'json' };
import support from '../../assets/src/capture/club-support.json' with { type: 'json' };
import { MARKERS } from '../../src/anim/clips.ts';
import { solveTwoBone } from '../../src/anim/ik.ts';
import { OVER_CLIPS } from '../../src/anim/over-clips.ts';
import { LM, retarget, smoothLandmarks } from '../../src/anim/retarget.ts';
import { BAT_GUARD_WRISTS } from '../../src/anim/skeleton.ts';
import { CLUB_ROLES, capturedTake, clubBase } from '../../src/render/club-motion.ts';
import { readRestJoints } from './skeleton.ts';

const loader = new GLTFLoader();
const load = async (path: string) =>
  loader.parseAsync(Uint8Array.from(await readFile('assets/src/' + path + '.glb')).buffer, '');
const joints = await readRestJoints('assets/src/characters/mannequin.glb');
const doc = new Document(),
  buffer = doc.createBuffer(),
  scene = doc.createScene();
const nodes = new Map<string, Node>();
const pos = (o: Object3D) => o.getWorldPosition(new Vector3());
const rot = (o: Object3D) => o.getWorldQuaternion(new Quaternion());
const smooth = MathUtils.smoothstep;
const identity = new Quaternion();
// A single tracked dive supplies the two mirrored stops and the keeper's reach.
// The underlying authored clips retain their distinct root paths and grips.
const sources = {
  Walk_In: 'arrive',
  Walk_Loop: 'returnToMark',
  Idle_Loop: 'lookField',
  Batter_Wait: 'waitingBat',
  Batting_Stance_Loop: 'batSet',
  Batting_Stance_Tall: 'strikerSet',
  Batting_Guard: 'markCrease',
  Batting_Reset: 'settleBat',
  Batting_Straight_Drive: 'bat',
  Bowling_Pace_Delivery_Brace: 'braced',
  Bowling_Pace_Delivery_Drive: 'driveThrough',
  Bowling_Off_Spin_Compact: 'compactTurn',
  Bowling_Off_Spin_High: 'highTurn',
  Bowling_Leg_Spin_Late: 'lateTurn',
  Bowling_Leg_Spin_Side: 'sideTurn',
  Bowling_Pace_Delivery: 'pace',
  Bowling_Off_Spin: 'finger',
  Bowling_Leg_Spin: 'wristTurn',
  Approach_Fast: 'quickBound',
  Approach_Seam: 'paceBuild',
  Approach_Finger: 'fingerJog',
  Approach_Wrist: 'wristJog',
  Approach_Pace: 'approach',
  Approach_Spin: 'slow',
  Batter_Run: 'sprintBat',
  Batter_Ground_Bat: 'groundBat',
  Umpire_Out: 'raisedSignal',
  Umpire_Four: 'sweepArm',
  Umpire_Six: 'raisedSignal',
  Umpire_Wide: 'frontCall',
  Umpire_No_Ball: 'noBall',
  Umpire_Bye: 'raisedSignal',
  Umpire_Leg_Bye: 'outward',
  Umpire_Dead_Ball: 'chest',
  Field_Pickup_Static: 'pickup',
  Field_Pickup_Moving: 'pickup',
  Batting_Cover_Drive: 'cover',
  Batting_Square_Drive: 'square',
  Batting_On_Drive: 'on',
  Batting_Front_Foot_Defence: 'block',
  Batting_Back_Foot_Defence: 'back',
  Batting_Cut: 'cut',
  Batting_Pull: 'pull',
  Batting_Hook: 'hook',
  Batting_Glance: 'glance',
  Batting_Flick: 'wrist',
  Batting_Loft: 'loft',
  Batting_Helicopter: 'finish',
  Batting_Sweep: 'cross',
  Batting_Reverse_Sweep: 'cross',
  Batting_Leave: 'leave',
  Field_Catch_Low: 'take',
  Field_Catch_High: 'rise',
  Field_Dive_Right: 'leap',
  Field_Dive_Left: 'leap',
  Field_Throw_Underarm: 'returnBall',
  OverhandThrow: 'sling',
  Keeper_Regulation_Take: 'receive',
  Keeper_Take_Low: 'low',
  Keeper_Take_Wide: 'wide',
  Keeper_Dive: 'leap',
  Keeper_Stumping: 'receive',
  Keeper_Ready_Loop: 'riseSet',
  Keeper_Sidestep: 'shiftWide',
  Bowling_Appeal: 'callOut',
  Keeper_Appeal: 'liftGloves',
  Player_Celebration: 'armsUp',
  Keeper_Celebration: 'liftGloves',
  Batter_Acknowledge: 'watchShot',
  Batter_Partner: 'partnerWait',
  Batter_Beaten: 'pauseBat',
  Batter_Dismissed: 'depart',
} as const;
const files: Record<string, string> = {
  Bowling_Pace_Delivery: 'bowling-pace-delivery',
  Keeper_Ready_Loop: 'keeper-ready',
  Batting_Stance_Loop: 'batting-stance',
  Idle_Loop: 'ual1-idle',
  Sprint_Loop: 'ual1-fielding',
  Jog_Fwd_Loop: 'ual1-fielding',
  Walk_Loop: 'ual1-fielding',
  Batting_Cover_Drive: 'batting-cover-drive',
  Batting_Front_Foot_Defence: 'batting-front-foot-defence',
  Batting_Leave: 'batting-leave',
  Keeper_Regulation_Take: 'keeper-regulation-take',
  OverhandThrow: 'ual2-throw',
};
function reflect(row: number[]) {
  const mirrored = row.slice();
  for (const index of [0, 7, 11, 13, 15, 17, 19, 23, 25, 27, 31]) {
    for (let i = 0; i < (index === 0 ? 1 : 2); i++) {
      const from = (index === 0 ? 0 : index + 1 - i) * 4;
      const to = (index + i) * 4;
      for (let k = 0; k < 4; k++) mirrored[to + k] = row[from + k]! * (k === 0 ? -1 : 1);
    }
  }
  return mirrored;
}

const fullRate = { ...runups.takes, ...deliveries.takes };
const matchTakes = {
  ...fullRate,
  ...actions.takes,
  ...support.takes,
  ...reactions.takes,
  ...routines.takes,
};
const layers = (await load('clips/2027-technique')).animations;
// Only the arrival is needed by the opening broadcast before ball one.
const opening = process.argv.includes('--opening');
for (const name of opening ? (['Walk_In'] as const) : CLUB_ROLES) {
  const source = sources[name];
  const batting = name.startsWith('Batting_');
  const original = clubBase(name);
  const routine = source in routines.takes;
  const stance = original === 'Batting_Stance_Loop';
  const response = source in reactions.takes || routine;
  const loop =
    routine ||
    original === 'Keeper_Ready_Loop' ||
    name.startsWith('Approach_') ||
    original === 'Batter_Run';
  const official = name.startsWith('Umpire_');
  const events = (MARKERS[original] ?? []).filter(
    (e) => original !== 'Bowling_Pace_Delivery' || e.name === 'release',
  );
  const { animations } = await load(
    OVER_CLIPS[original]?.file.replace(/\.glb$/, '') ?? 'clips/' + files[original],
  );
  const base = animations.find((c) => c.name === original)!;
  const clip = layers.some((c) => c.name === name) ? capturedTake(base, layers, name) : base;
  const marker = events[0]?.time ?? clip.duration / 2;
  const { scene: rig } = await load('characters/base-body');
  const bone = (key: string) => rig.getObjectByName(key)!;
  const mixer = new AnimationMixer(rig);
  mixer.clipAction(clip).play();
  mixer.setTime(0);
  const alternate = source in deliveries.takes;
  const [take, fps] =
    source === 'pace' || source === 'bat' || source === 'pickup'
      ? ([data[source], data.source.fps] as const)
      : ([
          matchTakes[source],
          source in fullRate ? runups.source.fps : actions.source.fps,
        ] as const);
  const mirror = name === 'Field_Dive_Left' || name === 'Batting_Reverse_Sweep';
  const filtered = smoothLandmarks(
    take.frames.map((row, i) => ({
      t: i / fps,
      points: (mirror ? reflect(row) : row).map((n) => n / 1000),
    })),
    fps === 50 ? 1.65 : 1.05,
  );
  // Preserve sharp changes of direction in the kneeling sweep and throw pivot.
  // Sample the filtered capture at the base keys, including both stumping events.
  const contact = take.event - take.first;
  const frameTimes = filtered.map((_, i) =>
    i < contact
      ? (marker * i) / contact
      : marker + ((clip.duration - marker) * (i - contact)) / (filtered.length - 1 - contact),
  );
  const times =
    loop ||
    response ||
    official ||
    name === 'Batter_Ground_Bat' ||
    (original.endsWith('_Spin') && !alternate) ||
    name.endsWith('Sweep') ||
    name === 'OverhandThrow' ||
    events.length > 1
      ? [
          ...new Set([
            ...clip.tracks.find((t) => t.name === 'thigh_l.quaternion')!.times,
            ...events.map((e) => Math.fround(e.time)),
          ]),
        ].sort((a, b) => a - b)
      : frameTimes;
  const samples =
    times === frameTimes
      ? filtered
      : times.map((t) => {
          const i = Math.min(
            filtered.length - 1,
            Math.max(
              0,
              t < marker
                ? (t * contact) / marker
                : contact +
                    ((t - marker) * (filtered.length - 1 - contact)) / (clip.duration - marker),
            ),
          );
          const prev = filtered[Math.floor(i)]!.points;
          const next = filtered[Math.ceil(i)]!.points;
          return { t, points: prev.map((v, k) => MathUtils.lerp(v, next[k]!, i % 1)) };
        });
  const at = (row: number[], i: number) => new Vector3().fromArray(row, i * 4);
  // Remove camera heading once, keeping the player's turn through the action.
  const across = pos(bone('thigh_l')).sub(pos(bone('thigh_r')));
  const hips = at(samples[0]!.points, LM.hipL).sub(at(samples[0]!.points, LM.hipR));
  const heading = Math.atan2(across.x, across.z) - Math.atan2(hips.x, hips.z);
  for (const { points } of samples)
    for (let i = 0; i < 33; i++)
      at(points, i)
        .applyAxisAngle(new Vector3(0, 1, 0), heading)
        .toArray(points, i * 4);
  // The far arm is obscured by the striker or the gloves during these raises.
  // Reflect the visible shoulder-to-wrist reach across the actor. Keep the
  // authored elbow bend and time the reach with the lift of the source clip.
  const peak =
    source === 'armsUp'
      ? [21, 1]
      : source === 'liftGloves'
        ? [19, 1]
        : source === 'callOut'
          ? [6, 0]
          : undefined;
  const raise = peak && take.frames[peak[0]!]!;
  const reach =
    raise &&
    peak &&
    at(raise, LM.wristL + peak[1]!)
      .sub(at(raise, LM.shoulderL + peak[1]!))
      .normalize();
  const motion = retarget(joints, samples, { smoothing: 0 });
  const action = doc.createAnimation(name);
  const input = doc
    .createAccessor()
    .setType('SCALAR')
    .setBuffer(buffer)
    .setArray(Float32Array.from(times));
  const tracks = new Map(
    clip.tracks
      .filter((t) => t.name.endsWith('.quaternion') && motion.rotations[t.name.split('.')[0]!])
      .map((t) => [bone(t.name.split('.')[0]!), [] as number[]]),
  );
  for (const [i, time] of times.entries()) {
    mixer.setTime(Math.min(time, clip.duration - 1e-6));
    // The mixer skips constant tracks. Restore each input pose after IK so
    // the previous correction cannot accumulate onto the next sample.
    const base = new Map([...tracks.keys()].map((j) => [j, j.quaternion.clone()]));
    const points = samples[i]!.points;
    const socket = stance ? bone('socket_bat') : undefined;
    const handle = socket && pos(socket);
    const orientation = socket && rot(socket);
    const envelope =
      smooth(time, 0, loop ? 0.085 : 0.13) *
      smooth(clip.duration - time, 0, loop ? 0.085 : 0.17) *
      // Keep the official's readable hold and the sim's instant of contact.
      (official
        ? smooth(Math.abs(time - marker), 0.08, 0.29)
        : loop
          ? 1
          : smooth(Math.min(...events.map((e) => Math.abs(time - e.time))), 0.035, 0.155));
    const sides = ['l', 'r'] as const;
    const limbs = sides.map((s) => {
      const foot = bone('foot_' + s),
        hand = bone('hand_' + s);
      return {
        s,
        foot,
        hand,
        height: pos(hand).y,
        ankle: pos(foot),
        shoe: rot(foot),
        grip: rot(hand),
      };
    });
    if (envelope > 0) {
      // A fully extended jog leg has no stable bend plane for the IK solver.
      // Keep the base pelvis and supporting leg at that key.
      const support = (s: string) =>
        smooth(bone('calf_' + s).quaternion.angleTo(identity), 0.045, 0.45);
      const hipWeight =
        original === 'Jog_Fwd_Loop' || original === 'Sprint_Loop' || response
          ? Math.min(support('l'), support('r'))
          : 1;
      for (const key of ['pelvis', 'spine_01', 'spine_02', 'spine_03', 'neck_01', 'Head']) {
        const node = bone(key);
        if (!tracks.has(node)) continue;
        const target = new Quaternion().fromArray(motion.rotations[key]!, i * 4);
        const q = node.quaternion;
        const limit = key === 'pelvis' ? 0.068 : key.startsWith('spine') ? 0.058 : 0.105;
        const emphasis =
          original === 'Idle_Loop' && key !== 'pelvis'
            ? 2.3
            : alternate && key.startsWith('spine')
              ? 1.75
              : 1;
        q.rotateTowards(
          target,
          Math.min(limit * emphasis, 0.46 * emphasis * q.angleTo(target)) *
            envelope *
            (key === 'pelvis' ? hipWeight : 1),
        );
      }
      for (const { s, foot, hand, height, ankle, shoe, grip } of limbs) {
        const k = s === 'l' ? 0 : 1;
        const mark = (id: number) => at(points, id + k);
        const confidence = (id: number) => points[(id + k) * 4 + 3]!;
        // Keep the original plant. Transfer knee flexion and airborne swing from the
        // tracked leg, limiting drift from depth estimates on the far leg.
        const thigh = bone('thigh_' + s),
          calf = bone('calf_' + s);
        const leg = mark(LM.kneeL).sub(mark(LM.hipL));
        const swing = mark(LM.ankleL).sub(mark(LM.hipL));
        // A straight supporting leg has no reliable pole. Fade the knee
        // correction there to prevent a twist between adjacent foot plants.
        const hip = pos(thigh);
        const bend = pos(calf).sub(hip).projectOnPlane(ankle.clone().sub(hip)).length();
        const weight = loop || response ? smooth(bend, 0.05, 0.18) : 1;
        const pole = pos(calf).lerp(hip.add(leg), 0.2 * weight * envelope * confidence(LM.kneeL));
        const lift = smooth(ankle.y, loop ? 0.19 : 0.135, 0.36);
        ankle.lerp(pos(thigh).add(swing), lift * 0.16 * envelope * confidence(LM.ankleL));
        if (hipWeight || support(s)) solveTwoBone(thigh, calf, foot, ankle, pole);
        foot.quaternion.copy(rot(calf).invert().multiply(shoe));
        const upper = bone('upperarm_' + s),
          lower = bone('lowerarm_' + s);
        // Transfer the swing but retain axial roll. A pole solve near a straight
        // bowling arm can flip 180 degrees when the elbow crosses the wrist line.
        for (const [link, tip, from, to] of [
          [upper, lower, LM.shoulderL, LM.elbowL],
          [lower, hand, LM.elbowL, LM.wristL],
        ] as const) {
          // Repeat one observed reach on the opposite side for the two-arm
          // signals. Keep the hands, fingers and exact signal from the call.
          const paired = s === 'l' && (name === 'Umpire_Six' || name === 'Umpire_Wide');
          const measured = paired
            ? at(points, to + 1)
                .sub(at(points, from + 1))
                .normalize()
            : mark(to).sub(mark(from)).normalize();
          if (paired) measured.x *= -1;
          const direction = tip.position.clone().normalize().applyQuaternion(link.quaternion);
          measured.applyQuaternion(rot(link.parent!).invert());
          const turn = new Quaternion().setFromUnitVectors(direction, measured);
          const amount =
            confidence(to + (paired ? 1 : 0)) *
            (batting ? 0.18 : official ? 0.29 : alternate ? 0.65 : 0.48);
          // Ambiguous end-on views must not flip the swing direction.
          const bound =
            (batting ? 0.105 : official ? 0.17 : alternate ? 0.46 : 0.285) *
            smooth(direction.dot(measured), -0.98, -0.45);
          link.quaternion.rotateTowards(
            turn.multiply(link.quaternion),
            Math.min(bound, measured.angleTo(direction) * amount) * envelope,
          );
        }
        hand.quaternion.copy(rot(lower).invert().multiply(grip));
        if (reach) {
          const guide = new Vector3(
            (s === 'l' ? 1 : -1) * Math.abs(reach.x),
            reach.y,
            Math.abs(reach.z),
          );
          const parent = rot(upper.parent!).invert();
          const arm = pos(hand).sub(pos(upper)).normalize().applyQuaternion(parent);
          const lift = new Quaternion().setFromUnitVectors(arm, guide.applyQuaternion(parent));
          upper.quaternion.slerp(
            lift.multiply(upper.quaternion),
            smooth(height, 0.98, 1.34) * envelope,
          );
        }
      }
    }
    // Fit the two palms as a pair. During the guard the recorded wrist drop
    // brings the toe down to the crease. Keep fingers in the original V grip.
    if (handle && orientation && envelope > 0) {
      const hands = at(points, LM.wristL).lerp(at(points, LM.wristL + 1), 0.5);
      // The walk back to guard carries the blade low. The taller stance
      // keeps the backlift, while the compact one follows the dip of the hands.
      const drop =
        name === 'Batting_Guard'
          ? 1 - smooth(hands.y, -0.025, 0.1)
          : name === 'Batting_Reset'
            ? 0.82 * (1 - smooth(hands.y, 0, 0.27))
            : name === 'Batting_Stance_Loop'
              ? 0.26 * (1 - smooth(hands.y, -0.06, 0.17))
              : 0;
      const press =
        drop *
        smooth(time, 0, clip.duration * 0.38) *
        smooth(clip.duration - time, 0, clip.duration * 0.38);
      const centre = (n: number) => at(points, n).lerp(at(points, n + 1), 0.5);
      const measured = centre(LM.shoulderL).sub(centre(LM.hipL));
      const chest = pos(bone('neck_01')).sub(pos(bone('pelvis')));
      const vertical = new Vector3(0, 1, 0);
      const lean = measured.angleTo(vertical) - chest.angleTo(vertical);
      const axis = vertical.cross(chest).normalize();
      const hinge = new Quaternion().setFromAxisAngle(axis, (lean * press) / 3);
      for (const key of ['spine_01', 'spine_02', 'spine_03']) {
        const joint = bone(key);
        joint.quaternion.copy(rot(joint.parent!).invert().multiply(hinge).multiply(rot(joint)));
      }
      const turn = new Quaternion().setFromUnitVectors(
        new Vector3(0, -1, 0).applyQuaternion(orientation),
        new Vector3(0, -1, 0),
      );
      const change = new Quaternion().slerp(turn, press);
      const ready = pos(socket!);
      handle.lerp(ready, 0.62 * envelope);
      handle.lerp(new Vector3(-0.09, 0.724, 0.37), press);
      // Match the rig's reach to the measured hinge without pulling the feet
      // off the crease. Project the chest until both wrists can reach the handle.
      const arms = limbs.map(({ s, hand, grip }) => {
        const shoulder = bone('upperarm_' + s),
          elbow = pos(bone('lowerarm_' + s));
        const reach = pos(shoulder).distanceTo(elbow) + elbow.distanceTo(pos(hand)) - 0.018;
        const target = new Vector3(...(s === 'l' ? BAT_GUARD_WRISTS.top : BAT_GUARD_WRISTS.bottom))
          .applyQuaternion(orientation)
          .applyQuaternion(change)
          .add(handle);
        return { shoulder, reach, target, lower: bone('lowerarm_' + s), hand, grip };
      });
      if (press > 0) {
        const spine = bone('spine_01');
        for (let j = 0; j < 8; j++) {
          const gap = Math.max(
            ...arms.map(({ shoulder, target, reach }) => pos(shoulder).distanceTo(target) - reach),
          );
          if (gap <= 0) break;
          const hinge = new Quaternion().setFromAxisAngle(axis, Math.min(0.08, gap * 2));
          spine.quaternion.copy(rot(spine.parent!).invert().multiply(hinge).multiply(rot(spine)));
        }
      }
      for (const { shoulder, lower, hand, target, grip } of arms) {
        solveTwoBone(shoulder, lower, hand, target, pos(lower));
        hand.quaternion.copy(rot(lower).invert().multiply(change).multiply(grip));
      }
    }
    for (const [joint, values] of tracks) {
      const q = joint.quaternion.clone().normalize();
      if (values.length && q.dot(new Quaternion().fromArray(values, values.length - 4)) < 0)
        q.set(-q.x, -q.y, -q.z, -q.w);
      values.push(...q.toArray());
      joint.quaternion.copy(base.get(joint)!);
    }
  }
  for (const [joint, rotations] of tracks) {
    // A fast wrist lift may span only two keys on the reference rig. Filter
    // the fitted arm in quaternion space, preserving its entry and exit pose.
    if (reach && /^(upperarm|lowerarm|hand)_/.test(joint.name)) {
      const keys = rotations.slice();
      for (let i = 1; i < times.length - 1; i++) {
        const radius = Math.min(9, i, times.length - 1 - i);
        const sum = new Quaternion(0, 0, 0, 0);
        for (let j = i - radius; j <= i + radius; j++) {
          const weight = Math.exp(-((j - i) ** 2) / 28);
          sum.x += keys[j * 4]! * weight;
          sum.y += keys[j * 4 + 1]! * weight;
          sum.z += keys[j * 4 + 2]! * weight;
          sum.w += keys[j * 4 + 3]! * weight;
        }
        sum.normalize().toArray(rotations, i * 4);
      }
    }
    assert(rotations.every(Number.isFinite));
    if (!nodes.has(joint.name)) {
      const node = doc.createNode(joint.name);
      scene.addChild(node);
      nodes.set(joint.name, node);
    }
    const output = doc
      .createAccessor()
      .setType('VEC4')
      .setBuffer(buffer)
      .setArray(Float32Array.from(rotations));
    const sampler = doc.createAnimationSampler().setInput(input).setOutput(output);
    action
      .addSampler(sampler)
      .addChannel(
        doc
          .createAnimationChannel()
          .setTargetNode(nodes.get(joint.name)!)
          .setTargetPath('rotation')
          .setSampler(sampler),
      );
  }
}
await new NodeIO().write(
  'assets/src/clips/' + (opening ? '2027-entrance' : '2027-club-cricket') + '.glb',
  doc,
);
