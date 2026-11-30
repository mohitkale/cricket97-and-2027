import { type AnimationClip, Group, type Object3D, Quaternion, Vector3 } from 'three';
import { Animator } from '../anim/animator';
import { type MarkedClip, markClip } from '../anim/clips';
import { lookAt } from '../anim/ik';
import { OVER_CLIPS } from '../anim/over-clips';
import { BOTTOM_WRIST_ON_BAT } from '../anim/skeleton';
import type { BatImpact } from '../sim/contact/contact';
import type { Vec3 } from '../sim/core/vec';
import { type BattingIntent, STRIKER_GUARD } from '../sim/match/delivery';
import { PITCH } from '../sim/units';
import { BAT_FACE_SWEET_SPOT, setBatAtImpact } from './bat-impact';
import type { Character } from './character';

const takes = {
  'straight-drive': 'Batting_Straight_Drive',
  'on-drive': 'Batting_On_Drive',
  'back-defence': 'Batting_Back_Foot_Defence',
  cut: 'Batting_Cut',
  pull: 'Batting_Pull',
  hook: 'Batting_Pull',
  sweep: 'Batting_Sweep',
  'reverse-sweep': 'Batting_Reverse_Sweep',
  glance: 'Batting_Glance',
  flick: 'Batting_Glance',
  helicopter: 'Batting_Helicopter',
  'lofted-drive': 'Batting_Straight_Drive',
} as const;
export const STROKE_CLIP_FILES = [
  'clips/batting-stance.glb',
  'clips/batting-leave.glb',
  'clips/batting-front-foot-defence.glb',
  'clips/batting-cover-drive.glb',
  ...new Set(Object.values(takes).flatMap((name) => OVER_CLIPS[name]?.file ?? [])),
];

const clipNames = {
  stance: 'Batting_Stance_Loop',
  defence: 'Batting_Front_Foot_Defence',
  drive: 'Batting_Cover_Drive',
  leave: 'Batting_Leave',
};

const ease = (v: number) => {
  const x = Math.min(1, Math.max(0, v));
  return x * x * (3 - 2 * x);
};

// The authored guard's lead foot sits about 42 degrees forward of the rig's local Z.
export const RIGHT_GUARD_YAW = (138 * Math.PI) / 180;

/** Place an authored batter at the striker's end and fit the bat to the sim collision frame. */
export function createBatterStroke(
  character: Character,
  batAsset: Object3D,
  clips: AnimationClip[],
  hand: 'left' | 'right',
  bowlerEnd: Vec3 = { x: 0, y: 1.65, z: PITCH.poppingCrease },
) {
  const { root } = character;
  const ready = new Vector3(0, 0, STRIKER_GUARD.z);
  const setHand = (selected: typeof hand) => {
    const side = selected === 'right' ? 1 : -1;
    root.rotation.y = side > 0 ? RIGHT_GUARD_YAW : Math.PI - RIGHT_GUARD_YAW;
    root.scale.z = Math.abs(root.scale.z) * side;
    ready.x = -STRIKER_GUARD.x * side;
    root.position.copy(ready);
  };
  setHand(hand);
  const mark = (name: string) => {
    const clip = clips.find((take) => take.name === name);
    if (!clip) throw new Error(`Missing ${name} clip`);
    return markClip(clip, root);
  };
  const stance = mark(clipNames.stance);
  let stancePhase = 0;
  const animator = new Animator(root, stance, []);
  const choices = new Map(
    [...new Set([...Object.values(clipNames), ...Object.values(takes)])]
      .filter((name) => name !== clipNames.stance)
      .map((name) => [name, mark(name)]),
  );
  const mixer = animator.mixer;
  const stanceAction = mixer.clipAction(stance.clip);
  let active = stanceAction;
  active.play();
  const bat = new Group();
  bat.add(batAsset);
  const socket = character.socket('bat');
  const target = new Group();
  const shift = new Vector3();
  const move = new Vector3();
  const turn = new Quaternion();
  const correction = new Quaternion();
  const authoredBat = new Vector3();
  const authoredRotation = new Quaternion();
  const desiredBat = new Vector3();
  const desiredRotation = new Quaternion();
  const sweet = new Vector3(...BAT_FACE_SWEET_SPOT);
  const sweetWorld = new Vector3();
  const head = root.getObjectByName('Head');
  const lowerHand = root.getObjectByName('hand_r');
  if (!head || !lowerHand) throw new Error('Missing batting head or bottom grip');
  const gripDelta = new Vector3();
  const actualGrip = new Vector3();
  const gaze = new Vector3(bowlerEnd.x, bowlerEnd.y, bowlerEnd.z);
  const upright = new Vector3(0, 1, 0);
  const forward = new Vector3(0, 0, 1);
  const face = new Vector3();
  const flatGaze = new Vector3();
  const fittedJoints = ['upperarm_l', 'lowerarm_l', 'upperarm_r', 'lowerarm_r', 'Head'].map(
    (name) => {
      const joint = root.getObjectByName(name);
      if (!joint) throw new Error(`Missing batting joint ${name}`);
      return { joint, source: new Quaternion() };
    },
  );
  let poseFitted = false;
  let plan: {
    clip: MarkedClip;
    marker: number;
    start: number;
    event: number;
    hit: boolean;
  } | null = null;

  const restorePose = () => {
    if (!poseFitted) return;
    poseFitted = false;
    for (const { joint, source } of fittedJoints) joint.quaternion.copy(source);
  };
  const setAction = (marked: MarkedClip) => {
    restorePose();
    active.stop();
    active = mixer.clipAction(marked.clip).reset().play();
  };
  const samplePose = (time: number) => {
    restorePose();
    active.time = Math.max(0, Math.min(active.getClip().duration - 1e-5, time));
    mixer.update(0);
    // Both wrist reach checks must see this sample, including the arm without the socket.
    root.updateWorldMatrix(true, true);
    socket.getWorldPosition(bat.position);
    socket.getWorldQuaternion(bat.quaternion);
  };
  const fitPose = (guardWeight: number, atImpact = false) => {
    for (const { joint, source } of fittedJoints) source.copy(joint.quaternion);
    if (guardWeight > 0) {
      lookAt(head, forward, gaze, Math.PI / 2, guardWeight);
      face.copy(forward).applyQuaternion(bat.quaternion);
      flatGaze.subVectors(gaze, bat.position);
      const cross = face.z * flatGaze.x - face.x * flatGaze.z;
      const dot = face.x * flatGaze.x + face.z * flatGaze.z;
      correction.setFromAxisAngle(upright, guardWeight * Math.atan2(cross, dot));
      bat.quaternion.premultiply(correction);
    }
    animator.fitBat(bat);
    if (animator.readout.bottomHandError > 0.005) {
      lowerHand.getWorldPosition(actualGrip);
      bat.localToWorld(gripDelta.set(...BOTTOM_WRIST_ON_BAT)).sub(actualGrip);
      if (atImpact && gripDelta.lengthSq() <= 0.0121) {
        // Preserve precise contact by letting the character complete its reach.
        root.position.add(gripDelta);
        root.updateWorldMatrix(true, true);
      } else {
        // The bottom hand carries the handle through the recovery even on a stretch.
        bat.position.sub(gripDelta);
      }
      animator.fitBat(bat);
    }
    poseFitted = true;
  };

  function keepFollowThroughInReach() {
    if (animator.canGripBat(bat)) return;
    desiredBat.copy(bat.position);
    desiredRotation.copy(bat.quaternion);
    let low = 0;
    let high = 1;
    // Keep as much of the impact correction as the two arms can still follow.
    for (let pass = 0; pass < 6; pass++) {
      const weight = (low + high) / 2;
      bat.position.lerpVectors(authoredBat, desiredBat, weight);
      bat.quaternion.slerpQuaternions(authoredRotation, desiredRotation, weight);
      if (animator.canGripBat(bat)) low = weight;
      else high = weight;
    }
    bat.position.lerpVectors(authoredBat, desiredBat, low);
    bat.quaternion.slerpQuaternions(authoredRotation, desiredRotation, low);
  }

  return {
    bat,
    readout: animator.readout,
    setHand,
    setGuardPhase(fraction: number) {
      stancePhase = stance.clip.duration * fraction;
    },
    lookDownPitch(from: Vec3) {
      gaze.set(from.x, from.y, from.z);
    },
    reset() {
      plan = null;
      shift.set(0, 0, 0);
      root.position.copy(ready);
      setAction(stance);
    },
    plan(stroke: BattingIntent['stroke'], start: number, event: number, impact: BatImpact | null) {
      const name =
        stroke in takes
          ? takes[stroke as keyof typeof takes]
          : stroke === 'leave'
            ? clipNames.leave
            : stroke === 'forward-defence'
              ? clipNames.defence
              : clipNames.drive;
      const clip = choices.get(name);
      if (!clip) throw new Error(`Missing prepared ${name} clip`);
      const contact = clip.markers.find(({ name }) => name === 'contact' || name === 'leave');
      if (!contact) throw new Error('Missing batting marker');
      plan = {
        clip,
        marker: contact.time,
        start,
        event: Math.max(start + 0.035, event),
        hit: !!impact,
      };
      root.position.copy(ready);
      setAction(clip);
      shift.set(0, 0, 0);
      if (!impact) return;
      samplePose(contact.time);
      bat.localToWorld(sweetWorld.copy(sweet));
      shift.set(impact.sweet.x - sweetWorld.x, 0, impact.sweet.z - sweetWorld.z);
      setBatAtImpact(target, impact);
      move.copy(target.position).sub(bat.position).sub(shift);
      turn.copy(target.quaternion).multiply(correction.copy(bat.quaternion).invert());
    },
    sample(time: number) {
      if (!plan || time < plan.start) {
        if (active !== stanceAction) setAction(stance);
        root.position.copy(ready);
        samplePose((Math.max(0, time) + stancePhase) % stance.clip.duration);
        fitPose(1);
        return;
      }
      if (active.getClip() !== plan.clip.clip) setAction(plan.clip);
      const until = plan.event - plan.start;
      const toEvent = time - plan.event;
      const progress = (time - plan.start) / until;
      // Travel over the lead step, holding the final placement once the blade arrives.
      root.position.copy(ready).addScaledVector(shift, ease((progress - 0.18) / 0.66));
      const clipTime = toEvent < 0 ? plan.marker * progress : plan.marker + toEvent;
      samplePose(clipTime);
      if (plan.hit) {
        const weight = ease(1 - Math.abs(toEvent) / (toEvent < 0 ? 0.12 : 0.17));
        if (weight >= 1 - 1e-9) {
          bat.position.copy(target.position);
          bat.quaternion.copy(target.quaternion);
        } else if (weight > 0) {
          authoredBat.copy(bat.position);
          authoredRotation.copy(bat.quaternion);
          bat.position.addScaledVector(move, weight);
          bat.quaternion.premultiply(correction.identity().slerp(turn, weight));
          keepFollowThroughInReach();
        }
      }
      fitPose(1 - ease(progress / 0.36), Math.abs(toEvent) < 1e-6);
    },
  };
}
