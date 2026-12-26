import { type AnimationClip, Group, Matrix4, type Object3D, Quaternion, Vector3 } from 'three';
import { Animator } from '../anim/animator';
import { MARKERS, type MarkedClip } from '../anim/clips';
import { lookAt, solveTwoBone } from '../anim/ik';
import { BAT_GUARD_WRISTS, BOTTOM_WRIST_ON_BAT, TOP_WRIST_ON_BAT } from '../anim/skeleton';
import type { BatImpact } from '../sim/contact/contact';
import { STROKES } from '../sim/contact/strokes';
import type { Vec3 } from '../sim/core/vec';
import { type BattingIntent, STRIKER_GUARD } from '../sim/match/delivery';
import { PITCH } from '../sim/units';
import { BAT_FACE_SWEET_SPOT, setBatAtImpact } from './bat-impact';
import type { Character } from './character';
import { CLUB_STROKES, capturedTake, clubBase } from './club-motion';
import { BATTING_TAKES as takes } from './first-ball-assets';

export { STROKE_CLIP_FILES } from './first-ball-assets';

const clipNames = {
  stance: 'Batting_Stance_Loop',
  defence: CLUB_STROKES['forward-defence'],
  drive: CLUB_STROKES['cover-drive'],
  leave: CLUB_STROKES.leave,
};

// During a stroke the unscaled bat's rotation carries no reflection. Mirror
// the guard anchors across X when blending into that frame for a left-hander.
const LEFT_GUARD_WRISTS = {
  top: [-BAT_GUARD_WRISTS.top[0], BAT_GUARD_WRISTS.top[1], BAT_GUARD_WRISTS.top[2]],
  bottom: [-BAT_GUARD_WRISTS.bottom[0], BAT_GUARD_WRISTS.bottom[1], BAT_GUARD_WRISTS.bottom[2]],
} as const;

type GripPoint = readonly [number, number, number];

function blendGrip(out: number[], stroke: GripPoint, guard: GripPoint, weight: number) {
  out[0] = stroke[0] + (guard[0] - stroke[0]) * weight;
  out[1] = stroke[1] + (guard[1] - stroke[1]) * weight;
  out[2] = stroke[2] + (guard[2] - stroke[2]) * weight;
}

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
  modern = true,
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
    // Stroke playback samples the mixer directly. Only the authored contact
    // or leave cue is used here. Gait analysis belongs to running and fielding.
    return { clip, markers: MARKERS[name] ?? [], plants: [], stride: 0 } satisfies MarkedClip;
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
  let stanceAction = mixer.clipAction(stance.clip);
  const routines = new Map<string, AnimationClip>();
  // All four takes share the same planted first and last frame. Resolve from
  // delivery time on every seek, including the frame blended into the swing.
  function guardAt(time: number, between?: number) {
    const duration = stance.clip.duration;
    const marking = time < -0.25;
    const name =
      between !== undefined
        ? 'Batting_Reset'
        : marking
          ? 'Batting_Guard'
          : stancePhase < duration / 2
            ? clipNames.stance
            : 'Batting_Stance_Tall';
    const take = routines.get(name);
    const next = mixer.clipAction(take ?? stance.clip);
    if (next !== stanceAction) {
      stanceAction.stop();
      if (active === stanceAction) active = next;
      stanceAction = next.play();
    }
    if (!take) return ((between ?? Math.max(0, time)) + stancePhase) % duration;
    if (between !== undefined) return between;
    if (marking) return Math.max(0, (time + 1.35) / 1.1) * duration;
    return (time + 0.25) % duration;
  }
  if (modern) {
    for (const name of [CLUB_STROKES.hook, CLUB_STROKES.flick, CLUB_STROKES['lofted-drive']]) {
      const base = choices.get(clubBase(name))!;
      choices.set(name, { ...base, clip: capturedTake(base.clip, clips, name) });
    }
  }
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
  const socketScale = new Vector3();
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
  const limbs = (['l', 'r'] as const).map((side) => {
    const bone = (name: string) => {
      const joint = root.getObjectByName(`${name}_${side}`);
      if (!joint) throw new Error(`Missing ${name}_${side}`);
      return joint;
    };
    return {
      upper: bone('upperarm'),
      lower: bone('lowerarm'),
      wrist: bone('hand'),
      thigh: bone('thigh'),
      knee: bone('calf'),
      foot: bone('foot'),
      toe: bone('ball'),
      anchor: new Vector3(),
      orientation: new Quaternion(),
      palm: new Quaternion(),
      roll: new Quaternion(),
      impactRoll: new Quaternion(),
      elbowYaw: 0,
      pole: new Vector3(),
      grip: [0, 0, 0] as [number, number, number],
      center: new Vector3(),
      reach: 0,
      folded: 0,
      leading: side === 'l',
    };
  });
  const grips = { top: limbs[0]!.grip, bottom: limbs[1]!.grip };
  const guardJoints = [head, ...limbs.flatMap(({ upper, lower }) => [upper, lower])];
  const fittedJoints = [
    ...guardJoints,
    ...limbs.flatMap(({ wrist, thigh, knee, foot }) => [wrist, thigh, knee, foot]),
  ].map((joint) => ({ joint, source: new Quaternion() }));
  const guardPose = fittedJoints.slice(0, guardJoints.length);
  // Work inside the rig to cancel handedness and roster build scales.
  const rigInverse = new Matrix4();
  const localFrame = new Matrix4();
  const footFrame = new Quaternion();
  const ankleTarget = new Vector3();
  const kneePole = new Vector3();
  // Derive both palms and the finger curl from the authored guard. A wrist
  // position alone still lets an open hand dangle below the shaft.
  const fingers: { joint: Object3D; curl: Quaternion }[] = [];
  const mirror = new Vector3(-1, 1, 1);
  if (modern) {
    mixer.update(0);
    root.updateWorldMatrix(true, true);
    rigInverse.copy(socket.matrixWorld).invert();
    for (const limb of limbs) {
      const { wrist, palm, lower } = limb;
      elbow.setFromMatrixPosition(lower.matrixWorld).applyMatrix4(rigInverse);
      limb.pole.copy(elbow);
      limb.elbowYaw = Math.atan2(elbow.x, elbow.z);
      palm.setFromRotationMatrix(localFrame.multiplyMatrices(rigInverse, wrist.matrixWorld));
      wrist.traverse((joint) => {
        if (/^(index|middle|ring|pinky|thumb)_/.test(joint.name)) {
          fingers.push({ joint, curl: joint.quaternion.clone() });
          fittedJoints.push({ joint, source: new Quaternion() });
        }
      });
    }
  }
  function gripOn(pivot: Object3D, weight: number, planning = false) {
    const sign = battingHand === 'left' ? -1 : 1;
    correction.copy(pivot.quaternion).invert();
    for (const limb of limbs) {
      elbow.setFromMatrixPosition(limb.lower.matrixWorld);
      if (planning) elbow.add(shift);
      elbow.sub(pivot.position).applyQuaternion(correction);
      limb.roll.setFromAxisAngle(upright, Math.atan2(elbow.x * sign, elbow.z) - limb.elbowYaw);
      if (planning) limb.impactRoll.copy(limb.roll);
      else if (weight > 0) limb.roll.slerp(limb.impactRoll, weight);
      gripDelta
        .fromArray(limb.leading ? BAT_GUARD_WRISTS.top : BAT_GUARD_WRISTS.bottom)
        .applyQuaternion(limb.roll);
      gripDelta.x *= sign;
      gripDelta.toArray(limb.grip);
    }
    return grips;
  }
  const rigRotation = (bone: Object3D, out: Quaternion) =>
    out.setFromRotationMatrix(localFrame.multiplyMatrices(rigInverse, bone.matrixWorld));
  const soleLift = (toe: Object3D, sink: number) =>
    Math.max(0, 0.012 * root.scale.y - ankleTarget.setFromMatrixPosition(toe.matrixWorld).y + sink);
  // At impact fit the stance to a fixed collision frame. Elsewhere fit the
  // handle to the authored shoulders. Both grips constrain the same translation.
  function fitReach(
    pivot: Object3D,
    atContact: boolean,
    top: GripPoint = TOP_WRIST_ON_BAT,
    bottom: GripPoint = BOTTOM_WRIST_ON_BAT,
  ) {
    const offset = atContact ? shift : pivot.position;
    for (const limb of limbs) {
      actualGrip.setFromMatrixPosition(limb.upper.matrixWorld);
      elbow.setFromMatrixPosition(limb.lower.matrixWorld);
      const upper = actualGrip.distanceTo(elbow);
      const lower = elbow.distanceTo(gripDelta.setFromMatrixPosition(limb.wrist.matrixWorld));
      limb.reach = upper + lower - 0.012;
      limb.folded = Math.abs(upper - lower) + 0.012;
      limb.center
        .fromArray(limb.leading ? top : bottom)
        .applyQuaternion(pivot.quaternion)
        .sub(actualGrip);
      if (atContact) {
        limb.center.add(pivot.position);
        // A low ball needs knee flexion to leave room for elbow bend.
        offset.y = Math.min(offset.y, limb.center.y + 0.87 * limb.reach);
      } else limb.center.negate();
    }
    for (let pass = 0; pass < 8; pass++) {
      let changed = false;
      for (const { center, reach, folded } of limbs) {
        gripDelta.subVectors(offset, center);
        const tooClose = gripDelta.lengthSq() < folded * folded - 1e-9;
        if (!tooClose && gripDelta.lengthSq() <= reach * reach + 1e-9) continue;
        const limit = tooClose ? folded : reach;
        const radius = atContact ? Math.sqrt(Math.max(0, limit * limit - gripDelta.y ** 2)) : limit;
        if (atContact) gripDelta.y = 0;
        const length = gripDelta.length();
        if (length > 0) offset.addScaledVector(gripDelta, radius / length - 1);
        changed = true;
      }
      if (!changed) break;
    }
  }
  let poseFitted: typeof fittedJoints | undefined;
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
    for (const { joint, source } of poseFitted) {
      if (!joint.quaternion.equals(source)) joint.quaternion.copy(source);
    }
    poseFitted = undefined;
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
      const at = guardAt(plan?.start ?? 0);
      stanceAction.time = at;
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
    // Guard needs only the two arm chains. Strokes also use the feet for planting.
    if (active === stanceAction) {
      socket.updateWorldMatrix(true, false);
      leadingWrist!.updateWorldMatrix(true, false);
    } else root.updateWorldMatrix(true, true);
    socket.matrixWorld.decompose(bat.position, bat.quaternion, socketScale);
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
  const fitPose = (gazeWeight: number, atImpact = false, guardWeight = 0, contactWeight = 0) => {
    // In guard only the head and arms receive IK. Leave the fingers and
    // legs in the mixer's care until a stroke actually modifies them.
    poseFitted = modern && active !== stanceAction ? fittedJoints : guardPose;
    for (const { joint, source } of poseFitted) source.copy(joint.quaternion);
    if (gazeWeight > 0) lookAt(head, forward, gaze, Math.PI / 2, gazeWeight);
    if (!bat.matrixAutoUpdate) {
      animator.fitBat(bat, BAT_GUARD_WRISTS);
      return;
    }
    const faceWeight = gazeWeight * (1 - guardWeight);
    // Keep the modern backlift on its authored arc. Re-aiming a nearly
    // vertical face can flip the blade when the yaw wraps at 180 degrees.
    if (!modern && faceWeight > 0) {
      face.copy(forward).applyQuaternion(bat.quaternion);
      flatGaze.subVectors(gaze, bat.position);
      const cross = face.z * flatGaze.x - face.x * flatGaze.z;
      const dot = face.x * flatGaze.x + face.z * flatGaze.z;
      correction.setFromAxisAngle(upright, faceWeight * Math.atan2(cross, dot));
      bat.quaternion.premultiply(correction);
    }
    if (modern) {
      const wrists = gripOn(bat, contactWeight);
      if (!atImpact) fitReach(bat, false, wrists.top, wrists.bottom);
      bat.updateWorldMatrix(true, false);
      for (const { joint, curl } of fingers) {
        if (!joint.quaternion.equals(curl)) joint.quaternion.copy(curl);
      }
      for (const { upper, lower, wrist, palm, roll, pole, grip } of limbs) {
        elbow.copy(pole).applyQuaternion(roll);
        if (battingHand === 'left') elbow.x *= -1;
        elbow.applyMatrix4(bat.matrixWorld);
        gripDelta.fromArray(grip).applyMatrix4(bat.matrixWorld);
        solveTwoBone(upper, lower, wrist, gripDelta, elbow);
        localFrame.copy(lower.matrixWorld).invert().multiply(bat.matrixWorld);
        if (battingHand === 'left') localFrame.scale(mirror);
        wrist.quaternion
          .setFromRotationMatrix(rigInverse.extractRotation(localFrame))
          .multiply(roll)
          .multiply(palm);
        wrist.updateMatrixWorld(true);
      }
      animator.fitBat(bat, wrists);
      return;
    }
    const wrists = guardWeight > 0 ? grips : undefined;
    if (wrists) {
      const guard = battingHand === 'left' ? LEFT_GUARD_WRISTS : BAT_GUARD_WRISTS;
      blendGrip(wrists.top, TOP_WRIST_ON_BAT, guard.top, guardWeight);
      blendGrip(wrists.bottom, BOTTOM_WRIST_ON_BAT, guard.bottom, guardWeight);
    }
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
      bat.localToWorld(gripDelta.fromArray(wrists?.top ?? TOP_WRIST_ON_BAT)).sub(actualGrip);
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
    installStroke(clip: AnimationClip) {
      if (clubBase(clip.name) === clipNames.stance) {
        routines.set(clip.name, clip);
        return;
      }
      // Keep the authored contact timing, including on the new square drive.
      const base = choices.get(clubBase(clip.name));
      if (!base) throw new Error('Missing stroke base for ' + clip.name);
      choices.set(clip.name, { ...base, clip });
    },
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
      restorePose();
      if (active !== stanceAction) active.stop();
      active = stanceAction;
    },
    plan(
      stroke: BattingIntent['stroke'],
      start: number,
      event: number,
      impact: BatImpact | null,
      placement?: Pick<BattingIntent, 'aim' | 'advance'>,
    ) {
      const name = CLUB_STROKES[stroke];
      const clip = choices.get(name) ?? choices.get(clubBase(name));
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
      if (modern) {
        // Split the adjustment between footwork and reach, unless charging.
        if (!plan.advance) shift.multiplyScalar(0.5);
        for (let pass = 0; pass < 3; pass++) {
          const wrists = gripOn(target, 1, true);
          fitReach(target, true, wrists.top, wrists.bottom);
        }
        rigInverse.copy(root.matrixWorld).invert();
        for (const { foot, toe, anchor, orientation } of limbs) {
          anchor.setFromMatrixPosition(foot.matrixWorld).add(shift);
          anchor.y = Math.max(0.1 * root.scale.y, anchor.y - shift.y + soleLift(toe, 0));
          rigRotation(foot, orientation);
        }
      }
      move.copy(target.position).sub(bat.position).sub(shift);
      turn.copy(target.quaternion).multiply(correction.copy(bat.quaternion).invert());
    },
    sample(time: number, resetTime?: number) {
      if (resetTime !== undefined || !plan || time < plan.start) {
        const at = guardAt(time, resetTime);
        if (active !== stanceAction) {
          restorePose();
          active.stop();
          active = stanceAction;
        }
        root.position.copy(ready);
        root.rotation.y = readyYaw;
        // Settle behind the line while play is dead. Keep the delivery plan for replay.
        if (resetTime !== undefined) root.position.z += 0.26;
        samplePose(at);
        fitPose(
          stanceAction.getClip().name === 'Batting_Guard'
            ? 1 - ease(at / 0.42) * ease((stance.clip.duration - at) / 0.42)
            : 1,
        );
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
      const guardWeight =
        1 -
        ease(
          modern
            ? Math.max(progress / 0.46, (time - plan.start) / 0.145)
            : Math.max(progress / 0.22, (time - plan.start) / 0.06),
        );
      samplePose(clipTime, runWeight, progress, guardWeight);
      if (runWeight && leftFoot && rightFoot) {
        // The drive has a lower pelvis than the running take. Restore sole
        // clearance when the blended support foot would sink into the pitch.
        const ankle = Math.min(
          elbow.setFromMatrixPosition(leftFoot.matrixWorld).y,
          elbow.setFromMatrixPosition(rightFoot.matrixWorld).y,
        );
        const lift = Math.max(0, 0.1 * root.scale.y - ankle);
        if (lift > 0) {
          root.position.y += lift;
          bat.position.y += lift;
          root.updateWorldMatrix(true, true);
        }
      }
      const weight = plan.hit
        ? ease(1 - Math.abs(toEvent) / (toEvent < 0 ? 0.12 : plan.yaw ? 0.25 : 0.17))
        : 0;
      if (plan.hit && bat.matrixAutoUpdate) {
        if (weight >= 1 - 1e-9) {
          bat.position.copy(target.position);
          bat.quaternion.copy(target.quaternion);
        } else if (weight > 0) {
          authoredBat.copy(bat.position);
          authoredRotation.copy(bat.quaternion);
          bat.position.addScaledVector(move, weight);
          bat.quaternion.premultiply(correction.identity().slerp(turn, weight));
          if (!modern) keepFollowThroughInReach();
        }
      }
      fitPose(1 - ease(progress / 0.36), Math.abs(toEvent) < 1e-6, guardWeight, weight);
      if (modern && plan.hit) {
        // Anchor to the marker, never the previous frame, so scrubbing or
        // replaying a shot produces the same plant. Preserve authored lifts.
        const plant = ease((progress - 0.68) / 0.16) * (1 - ease((toEvent - 0.055) / 0.15));
        const sink = shift.y * travel;
        rigInverse.copy(root.matrixWorld).invert();
        for (const { thigh, knee, foot, toe, anchor, orientation } of limbs) {
          const lift = soleLift(toe, sink);
          if (!plant && !sink && !lift) continue;
          rigRotation(foot, footFrame).slerp(orientation, plant);
          ankleTarget.setFromMatrixPosition(foot.matrixWorld);
          ankleTarget.y += lift - sink;
          ankleTarget.lerp(anchor, plant);
          kneePole.setFromMatrixPosition(knee.matrixWorld);
          solveTwoBone(thigh, knee, foot, ankleTarget, kneePole);
          rigRotation(knee, foot.quaternion).invert().multiply(footFrame);
          foot.updateMatrixWorld(true);
        }
      }
    },
  };
}
