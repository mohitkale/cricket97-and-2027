/** Bake an authored bat-grip track onto an existing CC0 body performance using IK. */
import { readFileSync } from 'node:fs';
import { NodeIO } from '@gltf-transform/core';
import { prune } from '@gltf-transform/functions';
import {
  AnimationMixer,
  Euler,
  MathUtils,
  Matrix4,
  type Object3D,
  Quaternion,
  Vector3,
} from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { solveTwoBone } from '../../src/anim/ik.ts';
import { BAT_GUARD_WRISTS, TOP_WRIST_ON_BAT } from '../../src/anim/skeleton.ts';

type V3 = [number, number, number];
const fingers = ['index', 'middle', 'ring', 'pinky'] as const;
interface GripTrack {
  name: string;
  source: string;
  sourceFile?: string;
  duration?: number;
  samplesPerSecond?: number;
  face?: V3;
  handPose?: {
    gripRadius: number;
    bottomFingerRadii: Record<
      (typeof fingers)[number],
      [middleJoint: number, distalJoint: number, tip: number]
    >;
    topHandDirection: V3;
    bottomHandDirection: V3;
    bottomPalmFacing: V3;
    topThumb: [bend: V3, joint: V3, tip: V3];
    bottomThumb: [bend: V3, joint: V3, tip: V3];
  };
  posture?: {
    hipOffset: V3;
    chestYaw: number;
    lean: number;
    gazeYaw: number;
    gazePitch: number;
    elbows: { top: V3; bottom: V3 };
  };
  keys: { phase: number; grip: V3; handle: V3; face?: V3 }[];
}

const clips = 'assets/src/clips';
const body = 'assets/src/characters/base-body.glb';
const take = process.argv[2] ?? 'batting-stance';
if (!/^batting-[a-z-]+$/.test(take)) throw new Error(`Invalid grip track: ${take}`);
const authored: GripTrack = JSON.parse(readFileSync(`${clips}/${take}-grip.json`, 'utf8'));
const source = `${clips}/${authored.sourceFile ?? 'ual1-candidates.glb'}`;
const loader = new GLTFLoader();
const load = (path: string) => {
  const bytes = readFileSync(path);
  return loader.parseAsync(
    bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.length),
    '',
  );
};
const [{ scene: rig }, { animations }, chopping] = await Promise.all([
  load(body),
  load(source),
  load(`${clips}/ual2-candidates.glb`),
]);
const clip = animations.find(({ name }) => name === authored.source);
if (!clip) throw new Error(`Missing source clip ${authored.source}`);
const gripClip = chopping.animations.find(({ name }) => name === 'TreeChopping_Loop');
if (!gripClip) throw new Error('Missing the authored top-hand grip');

function joint(name: string) {
  const node = rig.getObjectByName(name);
  if (!node) throw new Error(`Missing joint ${name}`);
  return node;
}

function setWorldRotation(node: Object3D, rotation: Quaternion) {
  if (!node.parent) throw new Error(`${node.name} must have a parent`);
  node.quaternion
    .copy(node.parent.getWorldQuaternion(new Quaternion()).invert())
    .multiply(rotation);
  node.updateMatrixWorld(true);
}

function aimJoint(node: Object3D, child: Object3D, target: Vector3) {
  const position = node.getWorldPosition(new Vector3());
  const from = child.getWorldPosition(new Vector3()).sub(position).normalize();
  const to = target.clone().sub(position).normalize();
  setWorldRotation(
    node,
    node
      .getWorldQuaternion(new Quaternion())
      .premultiply(new Quaternion().setFromUnitVectors(from, to)),
  );
}

const right = [joint('upperarm_r'), joint('lowerarm_r'), joint('hand_r')] as const;
const left = [joint('upperarm_l'), joint('lowerarm_l'), joint('hand_l')] as const;
const head = joint('Head');
const socket = joint('socket_bat');
const socketPositions: number[] = [];
const handPose = authored.handPose;
const upright = new Vector3(0, 1, 0);
const headRest = head.getWorldQuaternion(new Quaternion());
const gazeDownPitch = new Quaternion().setFromAxisAngle(upright, Math.PI * 0.46).multiply(headRest);
const rotations = new Map([...right, ...left, head].map((node) => [node, [] as number[]]));
const hips = joint('pelvis');
const hipPoint = new Vector3();
const hipParent = hips.parent;
if (!hipParent) throw new Error('The pelvis needs a parent');
const hipPositions: number[] = [];
const spine = joint('spine_01');
const neck = joint('neck_01');
const shoulders = ['spine_02', 'spine_03', 'clavicle_l', 'clavicle_r', 'neck_01'].map((name) => {
  const node = joint(name);
  return { node, rotation: node.quaternion.clone() };
});
const facing = (pitch: number, yaw: number) =>
  new Quaternion().setFromEuler(
    new Euler(MathUtils.degToRad(pitch), MathUtils.degToRad(yaw), 0, 'YXZ'),
  );
const posture = authored.posture;
const chest =
  posture &&
  facing(posture.lean, posture.chestYaw).multiply(spine.getWorldQuaternion(new Quaternion()));
const neckTurn = posture && facing(0, (posture.gazeYaw - posture.chestYaw) * 0.32);
const guardGaze = posture && facing(posture.gazePitch, posture.gazeYaw).multiply(headRest);
const bottomElbow = new Vector3(...(posture?.elbows.bottom ?? [-0.44, 0.88, -0.12]));
const topElbow = new Vector3(...(posture?.elbows.top ?? [0.34, 0.94, 0.29]));
const defaultFace = authored.face ?? [1, 0, 0];
const topGrip = handPose ? BAT_GUARD_WRISTS.top : TOP_WRIST_ON_BAT;
if (handPose) rotations.set(socket, []);
const legs = (['l', 'r'] as const).map((side) => {
  const bones = [joint(`thigh_${side}`), joint(`calf_${side}`), joint(`foot_${side}`)] as const;
  return {
    bones,
    knee: new Vector3(),
    plant: new Vector3(),
    footRotation: new Quaternion(),
  };
});
if (posture) {
  rotations.set(spine, []);
  for (const { node } of shoulders) rotations.set(node, []);
  for (const { bones } of legs) for (const bone of bones) rotations.set(bone, []);
}
const gripTracks = gripClip.tracks.filter((track) =>
  /^(index|middle|ring|pinky|thumb)_\d+_l\.quaternion$/.test(track.name),
);
const gripMixer = new AnimationMixer(rig);
gripMixer.clipAction(gripClip).play();
gripMixer.setTime(0.3 * gripClip.duration);
const fingersOnGrip = new Map(
  gripTracks.map(({ name }) => {
    const node = joint(name.slice(0, -'.quaternion'.length));
    return [node, node.quaternion.clone()];
  }),
);
gripMixer.stopAllAction();
gripMixer.uncacheRoot(rig);
for (const node of fingersOnGrip.keys()) rotations.set(node, []);
const fingertips = handPose
  ? (['l', 'r'] as const).flatMap((side) =>
      [...fingers, 'thumb' as const].map((name) => {
        const chain = [
          joint(`${name}_02_${side}`),
          joint(`${name}_03_${side}`),
          joint(`${name}_04_leaf_${side}`),
        ] as const;
        rotations.set(chain[0], []);
        rotations.set(chain[1], []);
        const base = joint(`${name}_01_${side}`);
        rotations.set(base, []);
        return {
          chain,
          name,
          isTopHand: side === 'l',
          thumbTarget:
            name === 'thumb'
              ? side === 'l'
                ? handPose.topThumb
                : handPose.bottomThumb
              : undefined,
          base,
        };
      }),
    )
  : [];
const fingerPole = new Vector3();
const fingerTarget = new Vector3();
const batFrame = new Matrix4();
const inverseBatFrame = new Matrix4();
const socketRestRotation = socket.quaternion.clone();
const socketRestPosition = socket.position.clone();
const rightPalmNormal = new Vector3(0, 0, 1).applyQuaternion(socketRestRotation);
const palmInForearm = rightPalmNormal.clone().applyQuaternion(right[2].quaternion);
const bottomHandRotation = new Quaternion();
if (handPose) {
  // In the socket's rest frame +X follows the fingers and +Z faces out of the palm.
  const fingers = new Vector3(...handPose.bottomHandDirection).normalize();
  const across = new Vector3(...handPose.bottomPalmFacing).cross(fingers).normalize();
  const palm = new Vector3().crossVectors(fingers, across);
  bottomHandRotation.setFromRotationMatrix(new Matrix4().makeBasis(fingers, across, palm));
}
const mixer = new AnimationMixer(rig);
const action = mixer.clipAction(clip).play();
const duration = authored.duration ?? clip.duration;
const steps = Math.round(duration * (authored.samplesPerSecond ?? 60));
const times: number[] = [];
for (let frame = 0; frame <= steps; frame++) {
  const phase = frame / steps;
  const time = phase * duration;
  // The body performance loops, while a one-shot can end on a different grip key.
  mixer.setTime(frame === steps ? 0 : phase * clip.duration);
  rig.updateMatrixWorld(true);

  // Keep the planted footwork from the clip and fit the upper body to the authored guard.
  if (posture && chest && neckTurn) {
    for (const {
      bones: [, knee, foot],
      knee: pole,
      plant,
      footRotation,
    } of legs) {
      knee.getWorldPosition(pole);
      foot.getWorldPosition(plant);
      foot.getWorldQuaternion(footRotation);
    }
    hips.getWorldPosition(hipPoint);
    hipPoint.add(new Vector3(...posture.hipOffset));
    hips.position.copy(hipParent.worldToLocal(hipPoint));
    hipPositions.push(hips.position.x, hips.position.y, hips.position.z);
    for (const { node, rotation } of shoulders) node.quaternion.copy(rotation);
    rig.updateMatrixWorld(true);
    setWorldRotation(spine, chest);
    setWorldRotation(neck, neck.getWorldQuaternion(new Quaternion()).premultiply(neckTurn));
    for (const { bones, knee, plant, footRotation } of legs) {
      solveTwoBone(...bones, plant, knee);
      setWorldRotation(bones[2], footRotation);
    }
  }

  const next = authored.keys.findIndex((key) => key.phase >= phase && key.phase > 0);
  const a = authored.keys[next - 1];
  const b = authored.keys[next];
  if (!a || !b) throw new Error(`Missing grip keys at ${phase}`);
  const span = (phase - a.phase) / (b.phase - a.phase);
  const weight = span * span * (3 - 2 * span);
  const grip = new Vector3(...a.grip).lerp(new Vector3(...b.grip), weight);
  const up = new Vector3(...a.handle).lerp(new Vector3(...b.handle), weight).normalize();
  const faceTarget = new Vector3(...(a.face ?? defaultFace)).lerp(
    new Vector3(...(b.face ?? defaultFace)),
    weight,
  );
  const across = new Vector3().crossVectors(up, faceTarget).normalize();
  const face = new Vector3().crossVectors(across, up);
  const batRotation = new Quaternion().setFromRotationMatrix(
    new Matrix4().makeBasis(across, up, face),
  );
  const rightRotation = batRotation
    .clone()
    .multiply(bottomHandRotation)
    .multiply(socketRestRotation.clone().invert());
  const bottomWrist = handPose
    ? new Vector3(...BAT_GUARD_WRISTS.bottom).applyQuaternion(batRotation).add(grip)
    : grip.clone().sub(socketRestPosition.clone().applyQuaternion(rightRotation));
  const topWrist = new Vector3(...topGrip).applyQuaternion(batRotation).add(grip);

  solveTwoBone(...right, bottomWrist, bottomElbow);
  if (handPose) {
    // Carry the grip's roll through the forearm while preserving the solved elbow and wrist.
    const forearm = right[1].getWorldQuaternion(new Quaternion());
    const axis = bottomWrist.clone().sub(right[1].getWorldPosition(new Vector3())).normalize();
    const current = palmInForearm.clone().applyQuaternion(forearm).projectOnPlane(axis);
    const desired = rightPalmNormal.clone().applyQuaternion(rightRotation).projectOnPlane(axis);
    const roll = Math.atan2(
      axis.dot(new Vector3().crossVectors(current, desired)),
      current.dot(desired),
    );
    // The source pose starts with the hand turned away from the bat.
    const rollLimit = MathUtils.degToRad(97);
    const twist = new Quaternion().setFromAxisAngle(
      axis,
      MathUtils.clamp(roll, -rollLimit, rollLimit),
    );
    setWorldRotation(right[1], forearm.premultiply(twist));
  }
  setWorldRotation(right[2], rightRotation);
  solveTwoBone(...left, topWrist, topElbow);
  if (
    right[2].getWorldPosition(new Vector3()).distanceTo(bottomWrist) > 0.005 ||
    left[2].getWorldPosition(new Vector3()).distanceTo(topWrist) > 0.005
  )
    throw new Error(
      `Grip for ${take} is outside the rig's reach at phase ${phase.toFixed(3)} (${right[2].getWorldPosition(new Vector3()).distanceTo(bottomWrist).toFixed(3)} m right, ${left[2].getWorldPosition(new Vector3()).distanceTo(topWrist).toFixed(3)} m left)`,
    );
  // Put the upper little finger toward the knob and the thumb toward the blade.
  const gripDirection = new Vector3(
    ...(handPose?.topHandDirection ?? [-TOP_WRIST_ON_BAT[0], 0, -TOP_WRIST_ON_BAT[2]]),
  )
    .applyQuaternion(batRotation)
    .normalize();
  const handAcross = new Vector3().crossVectors(up, gripDirection).normalize();
  const palm = new Vector3().crossVectors(handAcross, gripDirection);
  setWorldRotation(
    left[2],
    new Quaternion().setFromRotationMatrix(
      new Matrix4().makeBasis(handAcross, gripDirection, palm),
    ),
  );
  for (const [node, pose] of fingersOnGrip) node.quaternion.copy(pose);
  if (handPose) {
    const { gripRadius, bottomFingerRadii } = handPose;
    rig.updateMatrixWorld(true);
    batFrame.makeRotationFromQuaternion(batRotation).setPosition(grip);
    inverseBatFrame.copy(batFrame).invert();
    for (const {
      chain: [middle, distal, tip],
      thumbTarget,
      isTopHand,
      base,
      name,
    } of fingertips) {
      if (thumbTarget) {
        // Keep the proximal joint on the outside as the pad closes against the handle.
        const [bendTarget, jointTarget, tipTarget] = thumbTarget;
        fingerPole.set(...bendTarget).applyMatrix4(batFrame);
        fingerTarget.set(...jointTarget).applyMatrix4(batFrame);
        solveTwoBone(base, middle, distal, fingerTarget, fingerPole);
        aimJoint(distal, tip, fingerTarget.set(...tipTarget).applyMatrix4(batFrame));
        continue;
      }
      const lowerRadii = !isTopHand && name !== 'thumb' ? bottomFingerRadii[name] : undefined;
      const wrapRadius = gripRadius + 0.004;
      const curl = isTopHand ? -1 : 1;
      const segments = [
        [base, middle],
        [middle, distal],
        [distal, tip],
      ] as const;
      for (const [i, [node, next]] of segments.entries()) {
        const start = node.getWorldPosition(new Vector3()).applyMatrix4(inverseBatFrame);
        const radius = Math.hypot(start.x, start.z);
        const azimuth = Math.atan2(start.z, start.x);
        const fitRadius = lowerRadii?.[i] ?? (node === distal ? gripRadius + 0.005 : undefined);
        if (fitRadius !== undefined) {
          // Use each segment's length to place the next joint around the handle.
          const length = next.position.length();
          const cosine = (radius ** 2 + fitRadius ** 2 - length ** 2) / (2 * radius * fitRadius);
          const angle = azimuth + curl * Math.acos(MathUtils.clamp(cosine, -1, 1));
          fingerTarget.set(Math.cos(angle) * fitRadius, start.y, Math.sin(angle) * fitRadius);
        } else {
          const turn = Math.acos(wrapRadius / Math.max(wrapRadius + 0.001, radius));
          const angle = azimuth + curl * turn;
          fingerTarget.set(Math.cos(angle) * wrapRadius, start.y, Math.sin(angle) * wrapRadius);
        }
        aimJoint(node, next, fingerTarget.applyMatrix4(batFrame));
      }
    }
    socket.position.copy(right[2].worldToLocal(grip.clone()));
    socket.quaternion.copy(rightRotation.clone().invert().multiply(batRotation));
    socketPositions.push(...socket.position.toArray());
  }
  setWorldRotation(
    head,
    guardGaze ?? head.getWorldQuaternion(new Quaternion()).slerp(gazeDownPitch, 0.96),
  );

  times.push(time);
  for (const [node, values] of rotations) {
    const q = node.quaternion;
    const last = values.length - 4;
    if (last >= 0 && q.dot(new Quaternion().fromArray(values, last)) < 0)
      values.push(-q.x, -q.y, -q.z, -q.w);
    else values.push(q.x, q.y, q.z, q.w);
  }
}
action.stop();

const io = new NodeIO();
const doc = await io.read(source);
const root = doc.getRoot();
const sourceAnimation = root.listAnimations().find((item) => item.getName() === clip.name);
if (!sourceAnimation) throw new Error(`Missing animation ${clip.name}`);
const animation = sourceAnimation;
animation.setName(authored.name);
for (const other of root.listAnimations()) if (other !== animation) other.dispose();
if (duration !== clip.duration) {
  const scale = duration / clip.duration;
  const sourceTimes = new Set(animation.listSamplers().map((sampler) => sampler.getInput()));
  for (const accessor of sourceTimes) {
    const samples = accessor?.getArray();
    if (accessor && samples) accessor.setArray(Float32Array.from(samples, (time) => time * scale));
  }
}
const buffer = root.listBuffers()[0] ?? doc.createBuffer();
if (handPose) {
  const hand = root.listNodes().find((node) => node.getName() === right[2].name);
  if (!hand) throw new Error('Missing bottom hand for the guard bat socket');
  hand.addChild(doc.createNode(socket.name));
}
const timeAccessor = doc.createAccessor().setArray(new Float32Array(times)).setBuffer(buffer);
function writeTrack(node: Object3D, path: 'rotation' | 'translation', values: number[]) {
  const target = root.listNodes().find((item) => item.getName() === node.name);
  if (!target) throw new Error(`Missing source bone ${node.name}`);
  const channel = animation
    .listChannels()
    .find((item) => item.getTargetPath() === path && item.getTargetNode() === target);
  const sampler = channel?.getSampler() ?? doc.createAnimationSampler();
  if (!channel) {
    animation
      .addSampler(sampler)
      .addChannel(
        doc.createAnimationChannel().setTargetNode(target).setTargetPath(path).setSampler(sampler),
      );
  }
  sampler.setInput(timeAccessor).setOutput(
    doc
      .createAccessor()
      .setType(path === 'rotation' ? 'VEC4' : 'VEC3')
      .setArray(new Float32Array(values))
      .setBuffer(buffer),
  );
}
for (const [node, values] of rotations) writeTrack(node, 'rotation', values);
if (authored.posture) writeTrack(hips, 'translation', hipPositions);
if (handPose) writeTrack(socket, 'translation', socketPositions);
await doc.transform(prune());
await io.write(`${clips}/${take}.glb`, doc);
