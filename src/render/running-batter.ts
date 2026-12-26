import {
  type AnimationClip,
  AnimationMixer,
  MathUtils,
  type Object3D,
  Quaternion,
  Vector3,
} from 'three';
import { solveTwoBone } from '../anim/ik';
import { OVER_CLIPS } from '../anim/over-clips';
import { type RunFrame, runFrameAt } from '../game/field-trace';
import { BAT_REACH, CREASE } from '../sim/agents/running';
import { attach, type Character } from './character';

const TOE = [0, -0.715, 0.004] as const;
const PLANT = OVER_CLIPS.Batter_Ground_Bat?.markers[0]?.time ?? 0.3;
const RUN_TRAVEL = 1.26;
// The runner's two steps have different support times. Use the distance
// travelled over each planted ankle at the first five 30 Hz keys of Batter_Run.
// Spend the rest of a match-speed step in the captured swing and recovery.
const SUPPORT = [
  [0, 0.04, 0.138, 0.256, 0.36],
  [0, 0.094, 0.194, 0.29, 0.373],
] as const;
function runningPhase(distance: number, scale: number) {
  const step = 1.7;
  const cycle = (distance / scale) % (step * 2);
  const foot = cycle >= step ? 1 : 0;
  const within = cycle % step;
  const travel = SUPPORT[foot];
  for (let i = 1; i < travel.length; i++) {
    const prev = travel[i - 1]!,
      next = travel[i]!;
    if (within <= next) return foot / 2 + (i - 1 + (within - prev) / (next - prev)) / 14;
  }
  const swing = (within - travel[4]) / (step - travel[4]);
  return foot / 2 + (4 + 3 * (swing + 0.35 * swing * (1 - swing))) / 14;
}
const clamp = (n: number) => Math.min(1, Math.max(0, n));

/** Retimes the authored running and grounding takes to the sim's position and crease crossing. */
export function createRunningBatter(
  character: Character,
  bat: Object3D,
  clips: readonly AnimationClip[],
  slot: 0 | 1,
  idleClip?: AnimationClip,
  carryLow = false,
) {
  const { root } = character;
  const joint = (name: string) => {
    const node = root.getObjectByName(name);
    if (!node) throw new Error(`Missing running joint ${name}`);
    return node;
  };
  const hips = joint('pelvis');
  const [upper, lower, wrist] = [
    joint('upperarm_r'),
    joint('lowerarm_r'),
    joint('hand_r'),
  ] as const;
  const socket = character.socket('bat');
  const socketRest = socket.quaternion.clone();
  attach(character, 'bat', bat);
  const mixer = new AnimationMixer(root);
  const take = (name: string) => {
    const clip = clips.find((candidate) => candidate.name === name);
    if (!clip) throw new Error(`Missing running clip ${name}`);
    return mixer.clipAction(clip);
  };
  const ready = take('Batter_Dismissal_Walk');
  let tracked = false;
  let sprint = take('Batter_Run');
  let ground = take('Batter_Ground_Bat');
  let idle = idleClip && mixer.clipAction(idleClip).play();
  ready.play();
  sprint.play();
  ground.play();
  const pos = new Vector3();
  const strike = new Vector3();
  const pole = new Vector3();
  const toe = new Vector3();
  const shoulder = new Vector3();
  const blade = new Vector3();
  const reach = new Vector3();
  const hold = new Quaternion();
  const arm = new Quaternion();
  const turn = new Quaternion();

  return {
    root,
    installRunning(takes: ReadonlyMap<string, AnimationClip>) {
      tracked = true;
      const waiting = takes.get('Batter_Wait');
      if (idle && waiting) {
        idle.stop();
        idle = mixer.clipAction(waiting).play();
      }
      sprint.stop();
      ground.stop();
      sprint = mixer.clipAction(takes.get('Batter_Run')!).play();
      ground = mixer.clipAction(takes.get('Batter_Ground_Bat')!).play();
    },
    setHand(hand: 'right' | 'left') {
      root.scale.x = Math.abs(root.scale.x) * (hand === 'right' ? 1 : -1);
    },
    sample(
      time: number,
      frames: readonly RunFrame[],
      mark?: { x: number; z: number },
      settled = false,
    ) {
      const { current, next } = runFrameAt(frames, time);
      const state = current?.batters[slot];
      const following = next?.batters[slot];
      const f = current && next ? clamp((time - current.time) / (next.time - current.time)) : 0;
      const start = mark?.z ?? (slot === 0 ? CREASE.striker : CREASE.bowler + 1.8);
      const z = state ? state.z + ((following?.z ?? state.z) - state.z) * f : start;
      const travelled = state
        ? state.travelled + ((following?.travelled ?? state.travelled) - state.travelled) * f
        : 0;
      const visible = slot === 1 || travelled > 0.085;
      root.visible = visible;
      if (!visible) return false;
      const direction = state?.goal === 'striker' ? 1 : -1;
      const velocity = state && !settled ? state.v + ((following?.v ?? state.v) - state.v) * f : 0;
      const strideWeight = MathUtils.smoothstep(Math.abs(velocity), 0, 1.8);
      const facing = Math.abs(velocity) > 0.35 ? Math.sign(velocity) : direction;
      const crease = CREASE[state?.goal ?? 'bowler'];
      const gap = (crease - z) * direction - BAT_REACH;
      const reaching =
        !settled && !!state && travelled > 1.2 && gap < 1.6 && gap > -0.85 && direction === facing;
      const lane = mark?.x ?? (slot === 0 ? -0.68 : 0.72);
      const waitingYaw = mark ? -Math.sign(lane) * 0.2 : (-Math.sign(lane) * Math.PI) / 2;
      const runYaw = facing > 0 ? 0 : Math.PI;
      const pivot = Math.atan2(Math.sin(runYaw - waitingYaw), Math.cos(runYaw - waitingYaw));
      const reachWeight = reaching
        ? MathUtils.smoothstep(1.6 - gap, 0, 0.75) * MathUtils.smoothstep(gap, -0.85, -0.5)
        : 0;
      root.rotation.y = waitingYaw + pivot * Math.max(strideWeight, reachWeight);
      root.position.set(lane, 0, z);
      const waiting = (1 - strideWeight) * (1 - reachWeight);
      const idleWeight = idle ? waiting * 0.35 : 0;
      if (idle) {
        idle.time = MathUtils.euclideanModulo(time, idle.getClip().duration);
        idle.setEffectiveWeight(idleWeight);
      }
      ready.time = 0;
      ready.setEffectiveWeight(waiting - idleWeight);
      const phase = tracked
        ? runningPhase(travelled, Math.abs(root.scale.z))
        : (travelled / RUN_TRAVEL) % 1;
      sprint.time = phase * sprint.getClip().duration;
      sprint.setEffectiveWeight(strideWeight * (1 - reachWeight));
      ground.time = PLANT * clamp(1 - gap / 1.6) + 0.15 * clamp(-gap / 0.85);
      ground.setEffectiveWeight(reachWeight);
      mixer.update(0);
      // Both takes include authored travel in pelvis space. The sim owns world travel.
      hips.getWorldPosition(pos);
      root.position.z += z - pos.z;
      if (mark) root.position.x += lane - pos.x;
      if (carryLow) {
        // The walking take has a free hand. Constrain the prop around its grip
        // while waiting, so the blade hangs outside the pads instead of across them.
        socket.quaternion.copy(socketRest);
        if (waiting > 0) {
          socket.getWorldPosition(pos);
          strike.set(pos.x - Math.sign(root.scale.x) * 0.12, 0, pos.z + 0.18);
          socket.worldToLocal(strike);
          turn.setFromUnitVectors(blade.set(...TOE).normalize(), strike.normalize());
          socket.quaternion.multiply(arm.identity().slerp(turn, waiting));
        }
      }
      if (reaching && gap < 0.43) {
        socket.localToWorld(toe.set(...TOE));
        wrist.getWorldPosition(pos);
        lower.getWorldPosition(pole);
        upper.getWorldPosition(shoulder);
        wrist.getWorldQuaternion(hold);
        strike.set(toe.x, 0.014, z + direction * BAT_REACH);
        blade.copy(toe).sub(pos);
        reach.copy(strike).sub(shoulder);
        const weight = 1 - clamp((gap - 0.22) / 0.21);
        const armLength = shoulder.distanceTo(pole) + pole.distanceTo(pos) - 0.014;
        const bladeLength = blade.length();
        const maximum = armLength + bladeLength - 0.01;
        const forward = Math.sqrt(
          Math.max(0, maximum * maximum - reach.x * reach.x - reach.y * reach.y),
        );
        const lunge =
          Math.min(0.25, Math.max(0, Math.abs(reach.z) - forward)) * Math.sign(reach.z) * weight;
        if (lunge) {
          root.position.z += lunge;
          root.updateMatrixWorld(true);
          reach.z -= lunge;
          pole.z += lunge;
        }
        const distance = reach.length();
        const dotNeeded =
          (distance * distance + bladeLength * bladeLength - armLength * armLength) /
          (2 * distance * bladeLength);
        const alignment = blade.dot(reach) / (bladeLength * distance);
        if (dotNeeded > alignment) {
          // Tilt the bat forward only as far as needed to keep the wrist in reach.
          const initial = Math.acos(Math.max(-1, Math.min(1, alignment)));
          const allowed = Math.acos(Math.max(-1, Math.min(1, dotNeeded)));
          turn.setFromUnitVectors(blade.normalize(), reach.normalize());
          arm.identity().slerp(turn, (weight * (initial - allowed)) / Math.max(1e-6, initial));
          hold.premultiply(arm);
          blade.applyQuaternion(arm).multiplyScalar(bladeLength);
        }
        strike.sub(blade);
        solveTwoBone(upper, lower, wrist, strike, pole, weight);
        wrist.quaternion.copy(lower.getWorldQuaternion(arm).invert()).multiply(hold);
        wrist.updateMatrixWorld(true);
      }
      return true;
    },
    toe(into: Vector3) {
      return socket.localToWorld(into.set(...TOE));
    },
  };
}
