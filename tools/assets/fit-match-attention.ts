/** Bake a stationary attention pose from the shared rest pose and authored umpire take. */
import { readFile } from 'node:fs/promises';
import { NodeIO } from '@gltf-transform/core';
import { prune } from '@gltf-transform/functions';
import { AnimationMixer, Quaternion, Vector3 } from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { solveTwoBone } from '../../src/anim/ik.ts';

const body = 'assets/src/characters/base-body.glb';
const loader = new GLTFLoader();
const load = async (path: string) =>
  loader.parseAsync(Uint8Array.from(await readFile(path)).buffer, '');
const [{ scene: rig }, { animations }] = await Promise.all([
  load(body),
  load('assets/src/clips/over-officials.glb'),
]);
const cue = animations.find(({ name }) => name === 'Umpire_No_Ball');
if (!cue) throw new Error('Missing starting pose');
const joint = (name: string) => {
  const bone = rig.getObjectByName(name);
  if (!bone) throw new Error(`Missing ${name}`);
  return bone;
};
const rest = new Map<string, { p: Vector3; q: Quaternion }>();
rig.traverse((bone) =>
  rest.set(bone.name, { p: bone.position.clone(), q: bone.quaternion.clone() }),
);
const hands = (['l', 'r'] as const).map((side) => {
  const hand = joint(`hand_${side}`);
  const middle = joint(`middle_01_${side}`);
  const palm = new Vector3(0, -1, 0).applyQuaternion(
    hand.getWorldQuaternion(new Quaternion()).invert(),
  );
  return {
    hand,
    middle,
    palm,
    upper: joint(`upperarm_${side}`),
    lower: joint(`lowerarm_${side}`),
    inward: new Vector3(side === 'l' ? -1 : 1, 0, 0),
  };
});
const mixer = new AnimationMixer(rig);
mixer.clipAction(cue).play();
mixer.setTime(0);
const isArm = /^(clavicle|upperarm|lowerarm|hand|index|middle|ring|pinky|thumb)_/;
rig.traverse((bone) => {
  if (isArm.test(bone.name)) return;
  const pose = rest.get(bone.name);
  if (!pose) return;
  bone.position.copy(pose.p);
  bone.quaternion.copy(pose.q);
});
rig.updateMatrixWorld(true);
function turnPalm({ hand, middle, palm, inward }: (typeof hands)[number], vertical = false) {
  const rotation = hand.getWorldQuaternion(new Quaternion());
  const fingers = middle
    .getWorldPosition(new Vector3())
    .sub(hand.getWorldPosition(new Vector3()))
    .normalize();
  const flat = (v: Vector3) => v.addScaledVector(fingers, -v.dot(fingers)).normalize();
  if (vertical) {
    const down = new Vector3(0, -1, 0.04).normalize();
    rotation.premultiply(new Quaternion().setFromUnitVectors(fingers, down));
    fingers.copy(down);
  }
  const normal = flat(palm.clone().applyQuaternion(rotation));
  const target = flat(inward);
  const angle = Math.atan2(fingers.dot(normal.clone().cross(target)), normal.dot(target));
  rotation.premultiply(new Quaternion().setFromAxisAngle(fingers, angle));
  if (!hand.parent) throw new Error('Unparented wrist');
  hand.quaternion
    .copy(hand.parent.getWorldQuaternion(new Quaternion()).invert())
    .multiply(rotation);
}
for (const hand of hands) turnPalm(hand);
const io = new NodeIO();
const doc = await io.read(body);
const root = doc.getRoot();
const buffer = root.listBuffers()[0] ?? doc.createBuffer();
const time = doc
  .createAccessor()
  .setType('SCALAR')
  .setArray(new Float32Array([0, 1]))
  .setBuffer(buffer);
for (const node of root.listNodes()) {
  node.setMesh(null).setSkin(null);
}
function bake(name: string) {
  const clip = doc.createAnimation(name);
  for (const node of root.listNodes()) {
    const bone = rig.getObjectByName(node.getName());
    if (!bone || !isArm.test(bone.name)) continue;
    const q = bone.quaternion.toArray();
    const values = doc
      .createAccessor()
      .setType('VEC4')
      .setArray(new Float32Array([...q, ...q]))
      .setBuffer(buffer);
    const sampler = doc.createAnimationSampler().setInput(time).setOutput(values);
    clip
      .addSampler(sampler)
      .addChannel(
        doc
          .createAnimationChannel()
          .setSampler(sampler)
          .setTargetNode(node)
          .setTargetPath('rotation'),
      );
  }
}
bake('Match_Attention');
for (const arm of hands) {
  const side = -arm.inward.x;
  solveTwoBone(
    arm.upper,
    arm.lower,
    arm.hand,
    new Vector3(side * 0.214, 0.945, 0.015),
    new Vector3(side * 0.218, 1.2, -0.025),
  );
  turnPalm(arm, true);
}
bake('Umpire_Attention');
await doc.transform(prune({ keepLeaves: true }));
await io.write('assets/src/clips/match-attention.glb', doc);
