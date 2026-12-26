import { type AnimationAction, AnimationClip, AnimationMixer, Quaternion, Vector3 } from 'three';
import { clone } from 'three/addons/utils/SkeletonUtils.js';
import { MARKERS, type MarkedClip, markClip, type Plant, plantAt } from '../anim/clips';
import { solveTwoBone } from '../anim/ik';
import { OVER_CLIPS } from '../anim/over-clips';
import { FIELDER_BALL_ON_PALM, KEEPER_BALL_ON_PALM, KEEPER_PALM_ON_GLOVE } from '../anim/skeleton';
import type { FieldDive, FieldEvent, FieldKey, FieldTrack } from '../game/field-trace';
import { BALL, PITCH } from '../sim/units';
import { loadClips } from './assets';
import type { Character } from './character';
import { FIELD_CLIP_FILES, FIRST_BALL_CLIPS } from './first-ball-assets';

export { FIELD_CLIP_FILES } from './first-ball-assets';

export async function loadFieldingClips(locomotion?: Promise<AnimationClip[]>) {
  return new Map(
    (
      await Promise.all(
        FIELD_CLIP_FILES.map((file) =>
          file === FIRST_BALL_CLIPS.locomotion && locomotion ? locomotion : loadClips(file),
        ),
      )
    )
      .flat()
      .map((clip) => [clip.name, clip]),
  );
}

const clamp01 = (n: number) => Math.max(0, Math.min(1, n));
const ease = (n: number) => {
  const t = clamp01(n);
  return t * t * (3 - 2 * t);
};
const markedFootwork = new WeakMap<AnimationClip, MarkedClip>();

const closeToPitch = (event: FieldEvent) =>
  (event.kind === 'gather' || event.kind === 'take') &&
  Math.abs(event.ball.x) < 2.4 &&
  event.ball.z > -2 &&
  event.ball.z < PITCH.length;

function chooseAction(event: FieldEvent, keeper: boolean, stumping: boolean, bowler: boolean) {
  const reach = Math.hypot(event.ball.x - event.x, event.ball.z - event.z);
  if (stumping) return 'Keeper_Stumping';
  if (event.kind === 'release')
    return event.ball.y < 1.2 ? 'Field_Throw_Underarm' : 'OverhandThrow';
  if (event.kind === 'gather') {
    const cross = event.dz * (event.ball.x - event.x) - event.dx * (event.ball.z - event.z);
    const nearPitch = bowler && closeToPitch(event);
    if (!nearPitch && event.speed > 4.75 && reach > 0.68) {
      return cross >= 0 ? 'Field_Dive_Left' : 'Field_Dive_Right';
    }
    return event.speed > 1.1 ? 'Field_Pickup_Moving' : 'Field_Pickup_Static';
  }
  if (keeper) {
    if (reach > 1.35) return 'Keeper_Dive';
    if (Math.abs(event.ball.x - event.x) > 0.45) return 'Keeper_Take_Wide';
    return event.ball.y < 0.6 ? 'Keeper_Take_Low' : 'Keeper_Regulation_Take';
  }
  if (event.ball.y > 1.12) return 'Field_Catch_High';
  return event.ball.y > 0.86 ? 'Keeper_Regulation_Take' : 'Field_Catch_Low';
}

function divePose(dive: FieldDive) {
  const left = dive.direction.x > 0;
  return {
    animation: left ? 'Field_Dive_Left' : 'Field_Dive_Right',
    yaw: Math.atan2(dive.direction.x, dive.direction.z) + (left ? -0.85 : 0.85),
  };
}

interface PlayAction {
  at: FieldEvent;
  animation: string;
  start: number;
  from: number;
  marker: number;
  duration: number;
  yaw: number;
  position: Vector3;
  contact: Vector3;
  side: 'l' | 'r';
  twoHands: boolean;
}

/** Deterministic presentation actor. A trace can be scrubbed, replayed or replaced on input. */
export function createFielder(
  character: Character,
  clips: ReadonlyMap<string, AnimationClip>,
  initialKeeper: boolean,
  broadcast = true,
  slot = 0,
) {
  let keeper = initialKeeper;
  const { root } = character;
  const mixer = new AnimationMixer(root);
  const named = (name: string) => {
    const node = root.getObjectByName(name);
    if (!node) throw new Error(`Fielder needs ${name}`);
    return node;
  };
  const arms = {
    l: [named('upperarm_l'), named('lowerarm_l'), named('hand_l')],
    r: [named('upperarm_r'), named('lowerarm_r'), named('hand_r')],
  } as const;
  const pelvis = named('pelvis');
  const legs = [
    [named('thigh_l'), named('calf_l'), named('foot_l')],
    [named('thigh_r'), named('calf_r'), named('foot_r')],
  ] as const;
  const feet = [new Vector3(), new Vector3()] as const;
  const gloves = { l: character.socket('glove_l'), r: character.socket('glove_r') };
  const socket = character.socket('ball');
  const current = new Vector3();
  const wrist = new Vector3();
  const elbow = new Vector3();
  const target = new Vector3();
  const shoulder = new Vector3();
  const wristCentre = new Vector3();
  const world = new Quaternion();
  const parent = new Quaternion();
  const actions = new Map<string, AnimationAction>();
  let playing: AnimationAction[] = [];
  let track: FieldTrack | undefined;
  let stand: FieldKey | undefined;
  let closeFielder = false;
  let index = 0;
  let planned: PlayAction[] = [];
  let missedDives: FieldDive[] = [];
  let holding: PlayAction | undefined;
  let active: PlayAction | undefined;
  let transfer = 0;
  let releaseBlend = 0;
  let heldFor = 0;
  let plantedChase = false;
  let anchorDeflection = false;
  let shortDeflectionStep = false;
  let previousFootTime = -Infinity;
  let gaitName = '';
  let gaitPhase = 0;
  const planted = [0, 1].map(() => ({
    target: new Vector3(),
    orientation: new Quaternion(),
    plant: undefined as Plant | undefined,
  }));

  const handPoint = (side: 'l' | 'r', two: boolean, into: Vector3) => {
    if (!two && side === 'r') return socket.getWorldPosition(into);
    const [x, y, z] = KEEPER_PALM_ON_GLOVE[side];
    return gloves[side].localToWorld(into.set(x, y, z));
  };
  const palmPoint = (side: 'l' | 'r', into: Vector3) => {
    const [x, y, z] = keeper ? KEEPER_BALL_ON_PALM : FIELDER_BALL_ON_PALM;
    return gloves[side].localToWorld(into.set(side === 'l' ? -x : x, y, z));
  };
  const clip = (name: string) => {
    const item = clips.get(name);
    if (!item) throw new Error(`Missing fielding clip ${name}`);
    return item;
  };
  function schedulePose(name: string, time: number, weight: number) {
    const take = clip(name);
    let action = actions.get(name);
    if (action?.getClip() !== take) {
      action?.stop();
      action = mixer.clipAction(take).play();
      actions.set(name, action);
    }
    action.setEffectiveWeight(weight);
    action.time = Math.min(take.duration - 1e-5, Math.max(0, time));
    playing.push(action);
  }
  let pendingTime: number | undefined;
  let pendingSpeed = 0;
  let pendingDistance = 0;
  function clearPose() {
    pendingTime = undefined;
    for (const action of playing) action.setEffectiveWeight(0);
    playing.length = 0;
  }
  function wristTarget(side: 'l' | 'r', { contact, twoHands, yaw }: PlayAction) {
    const [, lower, hand] = arms[side];
    hand.getWorldPosition(wrist);
    lower.getWorldPosition(elbow);
    handPoint(side, twoHands, current);
    target.copy(contact).sub(current).add(wrist);
    if (twoHands) {
      const margin = BALL.radius * (side === 'l' ? 0.8 : -0.8);
      target.x += Math.cos(yaw) * margin;
      target.z -= Math.sin(yaw) * margin;
    }
  }
  function fit(side: 'l' | 'r', action: PlayAction, weight: number) {
    const [upper, lower, hand] = arms[side];
    hand.getWorldQuaternion(world);
    wristTarget(side, action);
    solveTwoBone(upper, lower, hand, target, elbow, weight);
    hand.quaternion.copy(lower.getWorldQuaternion(parent).invert()).multiply(world);
    hand.updateMatrixWorld(true);
  }
  function makeAction(
    event: FieldEvent,
    previous?: FieldEvent,
    next?: FieldEvent,
    dive?: FieldDive,
    bowler = false,
  ): PlayAction {
    const stumping = keeper && (event.kind === 'stump' || next?.kind === 'stump');
    const manual = dive && divePose(dive);
    const animation = manual?.animation ?? chooseAction(event, keeper, stumping, bowler);
    // Mark just the planted take before posing the rig. Dives and throws stay unlocked.
    if (
      plantedChase &&
      (animation.startsWith('Field_Pickup_') ||
        animation.startsWith('Field_Catch_') ||
        animation === 'Keeper_Regulation_Take')
    )
      markFootwork(animation);
    const name = manual
      ? 'gather'
      : event.kind === 'gather' || event.kind === 'release' || event.kind === 'stump'
        ? event.kind
        : 'catch';
    const duration = clip(animation).duration;
    const markers = MARKERS[animation];
    const marker = markers?.find((item) => item.name === name)?.time ?? 0;
    if (marker <= 0) throw new Error(`Missing ${animation} ${name} marker`);
    const side = animation === 'Field_Dive_Left' ? 'l' : 'r';
    const twoHands =
      !manual && (event.kind === 'catch' || event.kind === 'take') && animation !== 'Keeper_Dive';
    const facing =
      event.kind === 'catch'
        ? { x: 0, z: PITCH.length - PITCH.poppingCrease }
        : (event.from ?? event.aim ?? event.ball);
    const x = facing.x - event.x;
    const z = facing.z - event.z;
    const ahead = Math.hypot(x, z) > 0.08 ? Math.atan2(x, z) : Math.atan2(event.dx, event.dz);
    const pickup = broadcast && animation.startsWith('Field_Pickup');
    // Brake facing along the chase rather than rotating side-on toward a
    // fingertip-sized lateral offset at the last instant.
    const bearing = Math.atan2(event.dx, event.dz);
    const turn = Math.atan2(Math.sin(ahead - bearing), Math.cos(ahead - bearing));
    const yaw =
      pickup && event.speed > 1.1
        ? bearing + Math.max(-0.52, Math.min(0.52, turn))
        : (manual?.yaw ??
          (keeper && !event.from && !event.aim && event.kind !== 'catch'
            ? Math.PI - Math.max(-0.65, Math.min(0.65, x * 0.45))
            : ahead + (animation.startsWith('Field_Dive') ? (side === 'l' ? -0.85 : 0.85) : 0)));
    const from = event.kind === 'stump' ? (OVER_CLIPS.Keeper_Stumping?.markers[0]?.time ?? 0) : 0;
    const windup = pickup
      ? marker + 0.12
      : event.kind === 'gather' && !animation.startsWith('Field_Dive')
        ? 0.19
        : marker - from;
    const lead = previous ? Math.min(windup, (event.time - previous.time) * 0.88) : windup;
    const contact = new Vector3(event.ball.x, event.ball.y, event.ball.z);
    root.position.set(event.x, 0, event.z);
    root.rotation.y = yaw;
    clearPose();
    schedulePose(animation, marker, 1);
    mixer.update(0);
    handPoint(side, twoHands, current);
    if (twoHands) current.lerp(handPoint('l', true, wrist), 0.5);
    const standingCatch = broadcast && event.kind === 'catch';
    const lift =
      event.kind === 'gather' || animation === 'Keeper_Take_Low'
        ? Math.max(-0.12, Math.min(0, contact.y - current.y))
        : !standingCatch && (event.kind === 'catch' || event.kind === 'take')
          ? Math.max(0, contact.y - current.y - (animation === 'Field_Catch_High' ? 0.04 : 0.3))
          : 0;
    let offsetX = contact.x - current.x;
    let offsetZ = contact.z - current.z;
    const overheadCatch = standingCatch && animation === 'Field_Catch_High';
    if (overheadCatch) {
      // The authored catch reaches forward. Step underneath a head-high ball so the
      // arms can extend upwards without lifting the whole body to reach forwards.
      arms.l[0].getWorldPosition(shoulder).lerp(arms.r[0].getWorldPosition(target), 0.5);
      arms.l[2].getWorldPosition(wristCentre).lerp(arms.r[2].getWorldPosition(target), 0.5);
      const aboveShoulders = (contact.y - shoulder.y) / root.scale.y;
      const align = ease((aboveShoulders - 0.24) / 0.2);
      offsetX += (wristCentre.x - shoulder.x) * align;
      offsetZ += (wristCentre.z - shoulder.z) * align;
    }
    // Fit the hands within a step of the position reached by the track.
    const limit =
      bowler && closeToPitch(event) ? 0.3 : event.kind === 'catch' && !manual ? 0.5 : Infinity;
    const adjust = Math.min(1, limit / Math.max(0.001, Math.hypot(offsetX, offsetZ)));
    const position = new Vector3(event.x + offsetX * adjust, lift, event.z + offsetZ * adjust);
    return {
      at: event,
      animation,
      start: dive?.time ?? event.time - lead,
      from,
      marker,
      duration,
      yaw,
      position,
      contact,
      side,
      twoHands,
    };
  }

  // Lead with the near foot. Play the same planted sidestep backwards for
  // the opposite side and subtract its end offset before blending the take.
  function prepareKeeper(time: number, weight: number) {
    const first = planned[0],
      step = clips.get('Keeper_Sidestep');
    if (
      !first ||
      !step ||
      first.at.time <= time ||
      first.animation === 'Keeper_Dive' ||
      (first.at.kind !== 'take' && first.at.kind !== 'catch')
    )
      return 0;
    const side = first.at.ball.x - first.at.x;
    const lead = first.at.time - time;
    const amount = weight * ease((Math.abs(side) - 0.09) / 0.34) * ease((0.56 - lead) / 0.14);
    if (amount <= 0) return 0;
    const phase = clamp01((0.51 - lead) / 0.44);
    schedulePose(step.name, (side < 0 ? phase : 1 - phase) * step.duration, amount);
    if (side > 0) stepOffset = 0.5 * amount;
    return amount;
  }

  let stepOffset = 0;
  function gait(speed: number, distance: number, time: number, weight: number) {
    if (keeper) weight -= prepareKeeper(time, weight);
    if (weight <= 0) return;
    const moving = ease((speed - 0.12) / 0.9);
    if (moving < 1) {
      const name = keeper ? 'Keeper_Ready_Loop' : 'Idle_Loop';
      const duration = clip(name).duration;
      // Offset the authored loops so the field does not move in unison during the run-up.
      const phase = time + slot * 0.37;
      const at = ((phase % duration) + duration) % duration;
      const prepare =
        closeFielder && !holding
          ? 0.65 * ease((time + 0.8) / 0.7) * (1 - ease((time - 0.65) / 0.6))
          : 0;
      const waiting = weight * (1 - moving);
      schedulePose(name, at, waiting * (1 - prepare));
      if (prepare > 0) {
        const crouch = 'Crouch_Idle_Loop';
        const length = clip(crouch).duration;
        schedulePose(crouch, ((phase % length) + length) % length, waiting * prepare);
      }
      if (moving === 0) return;
    }
    const walking = shortDeflectionStep || (!plantedChase && speed < 1.65);
    const sprinting = !plantedChase && speed >= 6.5;
    const name = walking ? 'Walk_Loop' : sprinting ? 'Sprint_Loop' : 'Jog_Fwd_Loop';
    const stride = walking ? 1.12 : plantedChase ? 2.25 : sprinting ? 5.5 : 5;
    const phase = ((distance / (stride * Math.abs(root.scale.z))) % 1) * clip(name).duration;
    if (weight >= 0.5) {
      gaitName = name;
      gaitPhase = phase;
    }
    schedulePose(name, phase, weight * moving);
  }

  function markFootwork(name: string) {
    const take = clip(name);
    if (!markedFootwork.has(take)) {
      const rig = clone(root);
      rig.position.set(0, 0, 0);
      rig.rotation.set(0, 0, 0);
      rig.scale.setScalar(1);
      // Only the ankle chains affect a plant. Skip mixing fingers, spine and
      // face at every sample, retaining unfamiliar binding paths as a fallback.
      const chain = new Set([root.name]);
      for (const [, , foot] of legs) {
        chain.add(foot.name);
        foot.traverseAncestors((node) => chain.add(node.name));
      }
      const tracks = take.tracks.filter(({ name }) => {
        const bone = /^(\w+)\.(position|quaternion|scale)$/.exec(name);
        return !bone || chain.has(bone[1]!);
      });
      const gait = new AnimationClip(name, take.duration, tracks, take.blendMode);
      markedFootwork.set(take, markClip(gait, rig));
    }
  }

  function lockFeet(time: number, name = gaitName, phase = gaitPhase) {
    if (!plantedChase) return;
    if (time < previousFootTime || time - previousFootTime > 0.26)
      for (const foot of planted) foot.plant = undefined;
    previousFootTime = time;
    const marked = name ? markedFootwork.get(clip(name)) : undefined;
    for (const [i, [thigh, calf, foot]] of legs.entries()) {
      const lock = planted[i];
      if (!lock) continue;
      const plant = marked && plantAt(marked, i === 0 ? 'l' : 'r', phase);
      if (plant && plant !== lock.plant) {
        foot.getWorldPosition(lock.target);
        foot.getWorldQuaternion(lock.orientation);
      }
      lock.plant = plant;
      if (plant) {
        calf.getWorldPosition(elbow);
        solveTwoBone(thigh, calf, foot, lock.target, elbow);
        foot.quaternion.copy(calf.getWorldQuaternion(parent).invert()).multiply(lock.orientation);
        foot.updateMatrixWorld(true);
      }
    }
  }

  // Reuse the catch clip's cradled wrist and arm after the catch has settled.
  clearPose();
  schedulePose('Field_Catch_High', 0.65, 1);
  mixer.update(0);
  const carryPose = {
    l: arms.l.map((joint) => joint.quaternion.clone()),
    r: arms.r.map((joint) => joint.quaternion.clone()),
  };
  clearPose();
  mixer.update(0);

  function carry(weight: number) {
    if (!holding || holding.at.kind === 'release' || weight <= 0) return;
    const side = holding.side;
    for (const [i, joint] of arms[side].entries()) {
      const pose = carryPose[side][i];
      if (pose) joint.quaternion.slerp(pose, weight);
    }
    arms[side][0].updateMatrixWorld(true);
  }

  return {
    plan(
      next: FieldTrack | undefined,
      { bowler = false, batterDeflection = false, keeping = initialKeeper } = {},
    ) {
      keeper = keeping;
      track = next;
      const first = track?.keys[0];
      closeFielder =
        !!first && broadcast && !keeper && Math.hypot(first.x, first.z - PITCH.length) < 25;
      const last = track?.keys.at(-1);
      stand = last && { ...last, speed: 0 };
      index = 0;
      holding = undefined;
      const events = next?.events ?? [];
      plantedChase = bowler && (batterDeflection || events.some(closeToPitch));
      anchorDeflection = bowler && batterDeflection && events.length === 0;
      shortDeflectionStep = anchorDeflection && (last?.distance ?? 0) < 0.9;
      previousFootTime = -Infinity;
      if (plantedChase && first) markFootwork(shortDeflectionStep ? 'Walk_Loop' : 'Jog_Fwd_Loop');
      missedDives = [...(next?.dives ?? [])];
      planned = events.map((event, i) => {
        const successful = event.kind === 'catch' || event.kind === 'gather';
        const dive = successful
          ? missedDives.find(({ time }) => time <= event.time && event.time <= time + 0.42)
          : undefined;
        if (dive) missedDives = missedDives.filter((attempt) => attempt !== dive);
        return makeAction(event, events[i - 1], events[i + 1], dive, bowler);
      });
      root.visible = !!next;
    },
    // A distant card only needs the root and stride index. The lens can cut
    // after we position the field, so resolve the current clip on demand.
    showPose() {
      if (pendingTime === undefined) return;
      gait(pendingSpeed, pendingDistance, pendingTime, 1);
      mixer.update(0);
      pendingTime = undefined;
    },
    sample(time: number, look: Vector3, follow?: Vector3, followAt = 0, defer = false) {
      pendingTime = undefined;
      const keys = track?.keys;
      if (!keys?.length) return;
      if ((keys[index]?.time ?? 0) > time) index = 0;
      while ((keys[index + 1]?.time ?? Infinity) <= time) index++;
      const key = keys[index];
      const next = keys[index + 1];
      const prev = !next && stand && time > stand.time + 1 / 30 ? stand : key;
      if (!prev) return;
      const f = next ? clamp01((time - prev.time) / (next.time - prev.time)) : 0;
      let x = prev.x + ((next?.x ?? prev.x) - prev.x) * f;
      let z = prev.z + ((next?.z ?? prev.z) - prev.z) * f;
      const span = next ? next.time - prev.time : 0;
      let vx = next && span > 0 ? (next.x - prev.x) / span : prev.dx * prev.speed;
      let vz = next && span > 0 ? (next.z - prev.z) / span : prev.dz * prev.speed;
      let distance = prev.distance + ((next?.distance ?? prev.distance) - prev.distance) * f;
      if (follow) {
        const first = keys.find(({ time }) => time >= followAt) ?? keys.at(-1) ?? prev;
        const dx = first.x - follow.x;
        const dz = first.z - follow.z;
        if (anchorDeflection) {
          // Without a ball contact, keep the bowler's steps relative to their follow-through.
          x -= dx;
          z -= dz;
        } else {
          const gap = Math.hypot(dx, dz);
          const travel = Math.min(1, Math.max(0.18, gap / 2.85));
          const phase = clamp01((time - followAt) / travel);
          const share = ease(phase);
          const speed = (6 * phase * (1 - phase)) / travel;
          x -= dx * (1 - share);
          z -= dz * (1 - share);
          vx += dx * speed;
          vz += dz * speed;
          distance += gap * share;
        }
      }
      const speed = Math.hypot(vx, vz);
      let action: PlayAction | undefined;
      holding = undefined;
      for (const entry of planned) {
        if (time >= entry.start) action = entry;
        if (time >= entry.at.time) holding = entry;
      }
      active = action;
      heldFor = holding ? time - holding.at.time : 0;
      const groundedPickup =
        plantedChase && speed < 0.12 && holding?.at.kind === 'gather' ? holding : undefined;
      if (groundedPickup) {
        // The planted step used to reach the ball remains the standing position.
        x = groundedPickup.position.x;
        z = groundedPickup.position.z;
      }
      const holdYaw =
        groundedPickup?.yaw ??
        (holding?.at.kind === 'catch' || holding?.at.kind === 'take' ? holding.yaw : undefined);
      const yaw =
        speed > 0.12 ? Math.atan2(vx, vz) : (holdYaw ?? Math.atan2(look.x - x, look.z - z));
      root.position.set(x, 0, z);
      root.rotation.y = yaw;
      transfer = 0;
      releaseBlend = 0;
      gaitName = '';
      stepOffset = 0;
      clearPose();
      let missed: FieldDive | undefined;
      for (const dive of missedDives) if (dive.time <= time) missed = dive;
      if (missed && (!action || action.start < missed.time)) {
        const { animation, yaw: diveYaw } = divePose(missed);
        const elapsed = time - missed.time;
        const duration = clip(animation).duration;
        if (elapsed < duration) {
          const weight = ease(elapsed / 0.09) * ease((duration - elapsed) / 0.25);
          const turn = Math.atan2(Math.sin(diveYaw - yaw), Math.cos(diveYaw - yaw));
          root.rotation.y += turn * weight;
          if (weight < 1) gait(speed, distance, time, 1 - weight);
          schedulePose(animation, elapsed, weight);
          mixer.update(0);
          return;
        }
      }
      const delta = action ? time - action.at.time : 0;
      if (!action || delta > action.duration - action.marker + 0.16) {
        if (defer && !action && !keeper && !plantedChase) {
          pendingTime = time;
          pendingSpeed = speed;
          pendingDistance = distance;
        } else {
          gait(speed, distance, time, 1);
          mixer.update(0);
          pelvis.position.x -= stepOffset;
          lockFeet(time);
          carry(ease((heldFor - 0.26) / 0.38));
        }
        return speed > 0.3 ? 1 + (Math.floor(distance / 1.35) % 2) : 0;
      }
      const lead = Math.max(1e-6, action.at.time - action.start);
      const blend =
        delta < 0
          ? ease(1 + delta / lead)
          : 1 - ease((delta - 0.11) / (action.duration - action.marker + 0.05));
      const elapsed =
        delta < 0
          ? action.from + (action.marker - action.from) * (1 + delta / lead)
          : action.marker + delta;
      // A return can start while the player is still on the turf. Continue the
      // outgoing recovery at its current phase and blend the throw over it.
      const recovering =
        action.at.kind === 'release' && delta < 0 && holding?.at.kind === 'gather'
          ? holding
          : undefined;
      const recovery = recovering
        ? 1 - ease((heldFor - 0.11) / (recovering.duration - recovering.marker + 0.05))
        : 0;
      if (recovering && recovery > 0) {
        const turn = Math.atan2(Math.sin(recovering.yaw - yaw), Math.cos(recovering.yaw - yaw));
        root.rotation.y += turn * recovery;
        root.position.lerp(recovering.position, recovery);
        schedulePose(recovering.animation, recovering.marker + heldFor, recovery * (1 - blend));
      }
      const remainingTurn = action.yaw - root.rotation.y;
      const turn = Math.atan2(Math.sin(remainingTurn), Math.cos(remainingTurn));
      const pickup = broadcast && action.animation.startsWith('Field_Pickup');
      // Keep stepping into a ground pickup. Let the arm reach around the planted lead foot.
      root.rotation.y +=
        turn * (pickup && delta < 0 ? ease((lead + delta) / (lead * 0.72)) : blend);
      root.position.x += (action.position.x - root.position.x) * blend;
      root.position.z += (action.position.z - root.position.z) * blend;
      const height = root.position.y * (1 - blend) + action.position.y * blend;
      root.position.y = Math.max(0, height);
      // Sink through the existing two-knee low take on the penultimate step.
      // The pickup owns the entire contact pose so the palm still meets the ball.
      const low =
        pickup && delta < 0
          ? 0.72 * ease((delta + lead) / 0.22) * (1 - ease((delta + 0.24) / 0.21))
          : 0;
      if (blend < 1 && recovery < 1)
        gait(speed, distance, time, (1 - blend) * (1 - recovery) * (1 - low));
      if (low)
        schedulePose(
          'Field_Catch_Low',
          MARKERS.Field_Catch_Low!.find((m) => m.name === 'catch')!.time,
          low,
        );
      schedulePose(action.animation, elapsed, blend * (1 - low));
      mixer.update(0);
      pelvis.position.x -= stepOffset;
      if (height < 0) {
        legs[0][2].getWorldPosition(feet[0]);
        legs[1][2].getWorldPosition(feet[1]);
        root.position.y = height;
        root.updateMatrixWorld(true);
        for (const [i, [upper, lower, foot]] of legs.entries()) {
          lower.getWorldPosition(elbow);
          solveTwoBone(upper, lower, foot, feet[i as 0 | 1], elbow);
        }
      }
      if (blend >= 0.5) lockFeet(time, action.animation, elapsed);
      else lockFeet(time);
      if (recovering && heldFor < 0.13) fit(recovering.side, recovering, ease(1 - heldFor / 0.13));
      if (action.at.kind === 'release' && delta < 0) {
        transfer = ease((time - action.start) / 0.12);
        releaseBlend = ease(1 + delta / 0.09);
      }
      const fitWeight = ease(1 - Math.abs(delta) / 0.13);
      if (fitWeight > 0) {
        fit(action.side, action, fitWeight);
        if (action.twoHands) fit('l', action, fitWeight);
      }
      if (action.at.kind !== 'release' || delta >= 0) carry(ease((heldFor - 0.26) / 0.38));
    },
    /** The held ball follows the presented hand until the sim says it's released. */
    heldBall(into: Vector3) {
      if (!holding || holding.at.kind === 'release') return false;
      handPoint(holding.side, holding.twoHands, into);
      if (holding.twoHands && heldFor < 0.21) {
        handPoint('l', true, current);
        if (into.distanceTo(current) < BALL.radius * 3)
          into.lerp(current, 0.5 * (1 - ease((heldFor - 0.04) / 0.17)));
      }
      if (broadcast) {
        into.lerp(palmPoint(holding.side, current), ease((heldFor - 0.025) / 0.16));
        if (active && transfer > 0) {
          if (holding.side !== active.side) into.lerp(palmPoint(active.side, current), transfer);
          into.lerp(handPoint(active.side, false, current), releaseBlend);
        }
        return true;
      }
      if (active && transfer > 0 && holding.side !== active.side) {
        handPoint(active.side, false, current);
        if (into.distanceTo(current) < BALL.radius * 3) into.lerp(current, transfer);
        else if (transfer >= 0.5) into.copy(current);
      }
      return true;
    },
    react(animation: string, time: number) {
      clearPose();
      schedulePose(animation, time, 1);
      mixer.update(0);
      carry(1);
    },
    contactPoint(into: Vector3) {
      if (!holding) throw new Error('No active contact');
      handPoint(holding.side, holding.twoHands, into);
      if (holding.twoHands) into.lerp(handPoint('l', true, current), 0.5);
      return into;
    },
    contactError(ball: Vector3) {
      if (!holding) throw new Error('No active contact');
      const error = handPoint(holding.side, holding.twoHands, current).distanceTo(ball);
      return holding.twoHands
        ? Math.max(error, handPoint('l', true, current).distanceTo(ball))
        : error;
    },
    get actionName() {
      return holding?.animation;
    },
  };
}
