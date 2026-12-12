import { type AnimationClip, Group, Matrix4, type Object3D, Quaternion, Vector3 } from 'three';
import { Animator } from '../anim/animator';
import { type MarkedClip, markClip } from '../anim/clips';
import { lookAt } from '../anim/ik';
import { OVER_CLIPS } from '../anim/over-clips';
import { BAT_GUARD_WRISTS, BOTTOM_WRIST_ON_BAT, TOP_WRIST_ON_BAT } from '../anim/skeleton';
import type { BatImpact } from '../sim/contact/contact';
import { STROKES } from '../sim/contact/strokes';
import type { Vec3 } from '../sim/core/vec';
import { type BattingIntent, STRIKER_GUARD } from '../sim/match/delivery';
import { PITCH } from '../sim/units';
import { BAT_FACE_SWEET_SPOT, setBatAtImpact } from './bat-impact';
import type { Character } from './character';
import { BATTING_TAKES as takes } from './first-ball-assets';

export { STROKE_CLIP_FILES } from './first-ball-assets';

const clipNames = {
  stance: 'Batting_Stance_Loop',
  defence: 'Batting_Front_Foot_Defence',
  drive: 'Batting_Cover_Drive',
  leave: 'Batting_Leave',
};

// During a stroke the unscaled bat's rotation carries no reflection. Mirror
// the guard anchors across X when blending into that frame for a left-hander.
const LEFT_GUARD_WRISTS = {
  top: [-BAT_GUARD_WRISTS.top[0], BAT_GUARD_WRISTS.top[1], BAT_GUARD_WRISTS.top[2]],
  bottom: [-BAT_GUARD_WRISTS.bottom[0], BAT_GUARD_WRISTS.bottom[1], BAT_GUARD_WRISTS.bottom[2]],
} as const;

type GripPoint = readonly [number, number, number];

const blendGrip = (stroke: GripPoint, guard: GripPoint, weight: number): GripPoint => [
  stroke[0] + (guard[0] - stroke[0]) * weight,
  stroke[1] + (guard[1] - stroke[1]) * weight,
  stroke[2] + (guard[2] - stroke[2]) * weight,
];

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
  let readyYaw = RIGHT_GUARD_YAW;
  let battingHand = hand;
  const setHand = (selected: typeof hand) => {
    battingHand = selected;
    const side = selected === 'right' ? 1 : -1;
    readyYaw = side > 0 ? RIGHT_GUARD_YAW : Math.PI - RIGHT_GUARD_YAW;
    root.rotation.y = readyYaw;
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
  // The delivery already supplies the displacement. Blend one stride of the
  // authored run below the hips without doubling its root travel or losing
  // the drive's two-handed backlift. Never change the runners' shared clip.
  const advanceClip = clips.find(({ name }) => name === 'Batter_Run')?.clone();
  if (advanceClip)
    advanceClip.tracks = advanceClip.tracks.filter(({ name }) => /^(thigh|calf|foot)_/.test(name));
  const advanceAction = advanceClip && mixer.clipAction(advanceClip).play().setEffectiveWeight(0);
  let active = stanceAction;
  active.play();
  const bat = new Group();
  bat.add(batAsset);
  const socket = character.socket('bat');
  const batParentInverse = new Matrix4();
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
  const leadingShoulder = root.getObjectByName('upperarm_l');
  const leadingElbow = root.getObjectByName('lowerarm_l');
  const leadingWrist = root.getObjectByName('hand_l');
  const leftFoot = root.getObjectByName('foot_l');
  const rightFoot = root.getObjectByName('foot_r');
  const elbow = new Vector3();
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
    yaw: number;
    advance: boolean;
  } | null = null;

  const restorePose = () => {
    if (!poseFitted) return;
    poseFitted = false;
    for (const { joint, source } of fittedJoints) joint.quaternion.copy(source);
  };
  const setAction = (marked: MarkedClip) => {
    restorePose();
    if (active !== stanceAction) active.stop();
    active = mixer.clipAction(marked.clip).reset().play();
  };
  const samplePose = (time: number, advanceWeight = 0, progress = 0, guardWeight = 0) => {
    restorePose();
    active.time = Math.max(0, Math.min(active.getClip().duration - 1e-5, time));
    active.setEffectiveWeight(1 - guardWeight);
    if (active !== stanceAction) {
      stanceAction.time = ((plan?.start ?? 0) + stancePhase) % stance.clip.duration;
      stanceAction.setEffectiveWeight(guardWeight);
    }
    if (advanceAction && advanceClip) {
      // Mixer weights on the six shared leg tracks are normalised against
      // the guard and drive, which always sum to one.
      const step = advanceWeight * (1 - guardWeight) * 0.9;
      advanceAction.setEffectiveWeight(step / (1 - step));
      advanceAction.time = Math.min(0.5, progress * 0.78) * advanceClip.duration;
    }
    mixer.update(0);
    // Both wrist reach checks must see this sample, including the arm without the socket.
    root.updateWorldMatrix(true, true);
    socket.getWorldPosition(bat.position);
    socket.getWorldQuaternion(bat.quaternion);
    // Match the viewer's socket attachment during guard, including the player's build
    // and handedness. The separate bat object uses the sim frame through the stroke.
    bat.matrixAutoUpdate = active !== stanceAction && guardWeight < 1;
    if (!bat.matrixAutoUpdate) {
      bat.matrix.copy(socket.matrixWorld);
      if (bat.parent) {
        bat.parent.updateWorldMatrix(true, false);
        bat.matrix.premultiply(batParentInverse.copy(bat.parent.matrixWorld).invert());
      }
      bat.matrixWorldNeedsUpdate = true;
    }
  };
  const fitPose = (gazeWeight: number, atImpact = false, guardWeight = 0) => {
    for (const { joint, source } of fittedJoints) source.copy(joint.quaternion);
    if (gazeWeight > 0) lookAt(head, forward, gaze, Math.PI / 2, gazeWeight);
    poseFitted = true;
    if (!bat.matrixAutoUpdate) {
      animator.fitBat(bat, BAT_GUARD_WRISTS);
      return;
    }
    const faceWeight = gazeWeight * (1 - guardWeight);
    if (faceWeight > 0) {
      face.copy(forward).applyQuaternion(bat.quaternion);
      flatGaze.subVectors(gaze, bat.position);
      const cross = face.z * flatGaze.x - face.x * flatGaze.z;
      const dot = face.x * flatGaze.x + face.z * flatGaze.z;
      correction.setFromAxisAngle(upright, faceWeight * Math.atan2(cross, dot));
      bat.quaternion.premultiply(correction);
    }
    const guardWrists = battingHand === 'left' ? LEFT_GUARD_WRISTS : BAT_GUARD_WRISTS;
    const wrists =
      guardWeight > 0
        ? {
            top: blendGrip(TOP_WRIST_ON_BAT, guardWrists.top, guardWeight),
            bottom: blendGrip(BOTTOM_WRIST_ON_BAT, guardWrists.bottom, guardWeight),
          }
        : undefined;
    animator.fitBat(bat, wrists);
    if (animator.readout.bottomHandError > 0.005) {
      lowerHand.getWorldPosition(actualGrip);
      const [x, y, z] = wrists?.bottom ?? BOTTOM_WRIST_ON_BAT;
      bat.localToWorld(gripDelta.set(x, y, z)).sub(actualGrip);
      if (atImpact && gripDelta.lengthSq() <= 0.0121) {
        // Preserve precise contact by letting the character complete its reach.
        root.position.add(gripDelta);
        root.updateWorldMatrix(true, true);
      } else {
        // The bottom hand carries the handle through the recovery even on a stretch.
        bat.position.sub(gripDelta);
      }
      animator.fitBat(bat, wrists);
    }
    if (
      plan?.advance &&
      guardWeight > 0 &&
      animator.readout.handError > 0.01 &&
      leadingShoulder &&
      leadingElbow &&
      leadingWrist
    ) {
      // The interpolated guard socket may briefly place the top wrist beyond
      // extension. Bring the handle back inside arm reach before both IK solves.
      leadingShoulder.getWorldPosition(actualGrip);
      leadingElbow.getWorldPosition(elbow);
      const reach =
        elbow.distanceTo(actualGrip) +
        elbow.distanceTo(leadingWrist.getWorldPosition(gripDelta)) -
        0.01;
      bat.localToWorld(gripDelta.set(...(wrists?.top ?? TOP_WRIST_ON_BAT))).sub(actualGrip);
      const d = gripDelta.length();
      if (d > reach) bat.position.addScaledVector(gripDelta, reach / d - 1);
      animator.fitBat(bat, wrists);
    }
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
      root.rotation.y = readyYaw;
      setAction(stance);
    },
    plan(
      stroke: BattingIntent['stroke'],
      start: number,
      event: number,
      impact: BatImpact | null,
      placement?: Pick<BattingIntent, 'aim' | 'advance'>,
    ) {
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
      let yaw = 0;
      const aim = placement?.aim;
      if (aim && stroke !== 'leave') {
        const natural = STROKES[stroke === 'square-drive' ? 'cover-drive' : stroke].aim;
        const naturalAngle = Math.atan2(natural.x * (battingHand === 'right' ? -1 : 1), -natural.z);
        const wantedAngle = Math.atan2(aim.x, -aim.z);
        const change = Math.atan2(
          Math.sin(naturalAngle - wantedAngle),
          Math.cos(naturalAngle - wantedAngle),
        );
        yaw = Math.min(0.48, Math.max(-0.48, change * 0.68));
      }
      plan = {
        clip,
        marker: contact.time,
        start,
        event: Math.max(start + 0.035, event),
        hit: !!impact,
        yaw,
        advance: placement?.advance === true,
      };
      root.position.copy(ready);
      root.rotation.y = readyYaw + yaw;
      setAction(clip);
      shift.set(0, 0, plan.advance ? -0.74 : 0);
      if (!impact) return;
      samplePose(contact.time);
      bat.localToWorld(sweetWorld.copy(sweet));
      shift.set(impact.sweet.x - sweetWorld.x, 0, impact.sweet.z - sweetWorld.z);
      setBatAtImpact(target, impact);
      move.copy(target.position).sub(bat.position).sub(shift);
      turn.copy(target.quaternion).multiply(correction.copy(bat.quaternion).invert());
    },
    sample(time: number, resetTime?: number) {
      if (resetTime !== undefined || !plan || time < plan.start) {
        if (active !== stanceAction) setAction(stance);
        root.position.copy(ready);
        root.rotation.y = readyYaw;
        // Settle behind the line while play is dead. Keep the delivery plan for replay.
        if (resetTime !== undefined) root.position.z += 0.26;
        samplePose(((resetTime ?? Math.max(0, time)) + stancePhase) % stance.clip.duration);
        fitPose(1);
        return;
      }
      if (active.getClip() !== plan.clip.clip) setAction(plan.clip);
      const until = plan.event - plan.start;
      const toEvent = time - plan.event;
      const progress = (time - plan.start) / until;
      // Travel over the lead step, holding the final placement once the blade arrives.
      const travel = plan.advance ? ease(progress / 0.74) : ease((progress - 0.18) / 0.66);
      root.position.copy(ready).addScaledVector(shift, travel);
      root.rotation.y = readyYaw + plan.yaw * ease(progress / 0.78);
      const clipTime = toEvent < 0 ? plan.marker * progress : plan.marker + toEvent;
      const advancing = plan.advance && advanceAction && progress < 0.67;
      const runWeight = advancing ? ease(progress / 0.12) * ease((0.67 - progress) / 0.31) : 0;
      const guardWeight = 1 - ease(Math.max(progress / 0.22, (time - plan.start) / 0.06));
      samplePose(clipTime, runWeight, progress, guardWeight);
      if (runWeight && leftFoot && rightFoot) {
        // The drive has a lower pelvis than the running take. Restore sole
        // clearance when the blended support foot would sink into the pitch.
        const ankle = Math.min(
          leftFoot.getWorldPosition(elbow).y,
          rightFoot.getWorldPosition(elbow).y,
        );
        const lift = Math.max(0, 0.1 * root.scale.y - ankle);
        root.position.y += lift;
        bat.position.y += lift;
        root.updateWorldMatrix(true, true);
      }
      if (plan.hit && bat.matrixAutoUpdate) {
        const weight = ease(1 - Math.abs(toEvent) / (toEvent < 0 ? 0.12 : plan.yaw ? 0.25 : 0.17));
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
      fitPose(1 - ease(progress / 0.36), Math.abs(toEvent) < 1e-6, guardWeight);
    },
  };
}
