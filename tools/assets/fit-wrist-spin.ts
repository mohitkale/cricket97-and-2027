// Retarget measured wrist-spin arm directions to the shared cricket rig.
// All other tracks, including wrist twist and root travel, come from the delivery.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { Document, NodeIO } from '@gltf-transform/core';
import { AnimationMixer, MathUtils, Quaternion, Vector3 } from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import capture from '../../assets/src/capture/wrist-spin.json' with { type: 'json' };
import { OVER_CLIPS } from '../../src/anim/over-clips.ts';

const load = async (path: string) =>
  new GLTFLoader().parseAsync(
    Uint8Array.from(await readFile('assets/src/' + path + '.glb')).buffer,
    '',
  );
const { scene } = await load('characters/base-body');
const { animations } = await load('clips/over-spin');
const clip = animations.find((c) => c.name === 'Bowling_Leg_Spin')!;
const marker = OVER_CLIPS[clip.name]!.markers.find((m) => m.name === 'release')!.time;
const mixer = new AnimationMixer(scene);
mixer.clipAction(clip).play();
const doc = new Document();
const buffer = doc.createBuffer(),
  root = doc.createScene();
const links = ['r', 'l'].flatMap((side) =>
  ['upperarm', 'lowerarm'].map((joint, i) => {
    const name = joint + '_' + side;
    const bone = scene.getObjectByName(name)!;
    const child = scene.getObjectByName((i ? 'hand_' : 'lowerarm_') + side)!;
    const node = doc.createNode(name);
    root.addChild(node);
    const offset = child.position.clone().normalize();
    assert(child.parent === bone);
    return { bone, offset, node };
  }),
);
// Limit the inward swing of a lowered upper arm against the rig's rib cage.
// Project only the excess medial component, preserving the capture's swing plane.
const chest = scene.getObjectByName('spine_03')!;
function clearChest(direction: Vector3, right: boolean) {
  const frame = chest.getWorldQuaternion(new Quaternion());
  const side = right ? -1 : 1;
  direction.applyQuaternion(frame.clone().invert());
  const margin =
    MathUtils.smoothstep(-direction.y, 0.12, 0.88) *
    (1 - MathUtils.smoothstep(Math.abs(direction.z), 0.25, 0.82));
  const limit = 0.09;
  if (direction.x * side < limit && margin > 0) {
    const capped = direction
      .clone()
      .setX(0)
      .normalize()
      .multiplyScalar(Math.sqrt(1 - limit * limit))
      .setX(side * limit);
    direction.lerp(capped, margin).normalize();
  }
  return direction.applyQuaternion(frame);
}
for (const take of capture.trials) {
  const event = take.release - take.first;
  const action = doc.createAnimation('WristSpin_' + take.id);
  const frames = take.frames;
  // Stretch only the beginning of the gather. Leave the final quarter second
  // on the recording clock so both arms turn through the measured delivery.
  const at = (i: number) => {
    const dt = (i - event) / capture.rate;
    return marker + dt - 0.15 * MathUtils.smoothstep(-dt, 0.24, 0.39);
  };
  const before = at(0),
    after = at(frames.length - 1);
  // Use every other sample after a symmetric low-pass filter. Include the exact
  // release frame and preserve the source keys outside the recorded interval.
  const times = Array.from(
    clip.tracks.find((t) => t.name === 'upperarm_r.quaternion')!.times,
  ).filter((t) => t < before || t > after);
  const samples = new Map<number, number>();
  for (let i = 1; i < frames.length - 1; i++) {
    if ((i - event) % 2 && i > 15) continue;
    const time = Math.fround(at(i));
    times.push(time);
    samples.set(time, i);
  }
  const timeline = [...new Set([...times, 0, clip.duration].map(Math.fround))].sort(
    (a, b) => a - b,
  );
  const input = doc
    .createAccessor()
    .setBuffer(buffer)
    .setType('SCALAR')
    .setArray(Float32Array.from(timeline));
  const rotations = links.map(() => [] as number[]);
  for (const t of timeline) {
    mixer.setTime(Math.min(t, clip.duration - 1e-6));
    const sample = samples.get(t);
    for (const [index, { bone, offset }] of links.entries()) {
      const base = bone.quaternion.clone();
      if (sample !== undefined) {
        const axis = (j: number) => {
          const k = index * 3 + j;
          return frames[sample - 1]![k]! + 2 * frames[sample]![k]! + frames[sample + 1]![k]!;
        };
        // Source is Z up, delivery toward -X. Rig is Y up, delivery toward +Z.
        const target = new Vector3(-axis(1), axis(2), -axis(0)).normalize();
        if (index % 2 === 0) clearChest(target, index === 0);
        target.applyQuaternion(bone.parent!.getWorldQuaternion(new Quaternion()).invert());
        const q = new Quaternion().setFromUnitVectors(offset.clone().applyQuaternion(base), target);
        // The support arm tucks beside a differently turned chest after release.
        // Return it to the rig's own follow-through to keep the elbow clear.
        const bowling = index < 2;
        const gather = MathUtils.smoothstep(t, before, bowling ? marker - 0.17 : marker - 0.31);
        const finish = bowling
          ? 1 - MathUtils.smoothstep(t, marker + 0.045, marker + 0.19)
          : Number(t < marker);
        const weight = gather * finish * MathUtils.smoothstep(Math.abs(t - marker), 0, 0.075);
        bone.quaternion.slerp(q.multiply(base), weight).normalize();
      }
      rotations[index]!.push(...bone.quaternion.toArray());
    }
  }
  for (const [index, { node }] of links.entries()) {
    const values = Float32Array.from(rotations[index]!);
    const sampler = doc
      .createAnimationSampler()
      .setInput(input)
      .setOutput(doc.createAccessor().setBuffer(buffer).setType('VEC4').setArray(values));
    action
      .addSampler(sampler)
      .addChannel(
        doc
          .createAnimationChannel()
          .setTargetNode(node)
          .setTargetPath('rotation')
          .setSampler(sampler),
      );
  }
}
await new NodeIO().write('assets/src/clips/2027-wrist-spin.glb', doc);
