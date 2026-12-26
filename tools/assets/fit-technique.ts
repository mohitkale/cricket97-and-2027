// Bake upper-body takes from the project's licensed performances. Runtime keeps
// the original legs, pelvis, finger curl and contact solver. No joint posing.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { Document, type Node, NodeIO } from '@gltf-transform/core';
import { type AnimationClip, MathUtils, Quaternion } from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { OVER_CLIPS } from '../../src/anim/over-clips.ts';

const doc = new Document(),
  buffer = doc.createBuffer(),
  scene = doc.createScene();
const joints = new Map<string, Node>();
const loader = new GLTFLoader();
const takes = new Map<string, AnimationClip>();
const marks = new Map<string, number>();
// Standalone clips outside the over library. Runtime tests compare the result to MARKERS.
const extra: Record<string, number> = {
  Bowling_Pace_Delivery: 17 / 30,
  Batting_Front_Foot_Defence: 0.527,
  Batting_Backlift: 0.43,
};
for (const file of [
  'batting-pull',
  'batting-backlift',
  'batting-helicopter',
  'batting-glance',
  'batting-front-foot-defence',
  'batting-on-drive',
  'batting-cut',
  'batting-straight-drive',
  'over-spin',
  'bowling-pace-delivery',
]) {
  const data = await readFile('assets/src/clips/' + file + '.glb');
  const { animations } = await loader.parseAsync(Uint8Array.from(data).buffer, '');
  for (const take of animations) {
    const time = OVER_CLIPS[take.name]?.markers[0]?.time ?? extra[take.name];
    assert(time, 'Missing authored event on ' + take.name);
    marks.set(take.name, time);
    takes.set(take.name, take);
  }
}
const q = new Quaternion(),
  other = new Quaternion();
// Synchronise wind-up and finish separately. Leave an untouched interval
// around the event, including both original keys bracketing it.
function cut(
  name: string,
  base: string,
  prep: string,
  finish: string,
  entry: number,
  exit: number,
) {
  const action = doc.createAnimation(name);
  const source = takes.get(base)!;
  const mark = marks.get(base)!;
  const bowling = base.startsWith('Bowling');
  for (const channel of source.tracks) {
    const [joint, property] = channel.name.split('.');
    if (
      !joint ||
      property !== 'quaternion' ||
      !/^(upperarm|lowerarm|hand|spine_01|spine_03|Head)/.test(joint)
    )
      continue;
    const original = channel.InterpolantFactoryMethodLinear();
    const sample = (key: string) => {
      const take = takes.get(key)!;
      const track = take.tracks.find((t) => t.name === channel.name);
      assert(track, 'Missing ' + channel.name + ' on ' + key);
      const sampler = track.InterpolantFactoryMethodLinear();
      const event = marks.get(key)!;
      // The dedicated backlift peaks before contact and holds at the top.
      const peak = key === 'Batting_Backlift' ? mark - 0.17 : mark;
      return (t: number) =>
        sampler.evaluate(
          t < mark
            ? (Math.min(t, peak) * event) / peak
            : event + ((t - mark) * (take.duration - event)) / (source.duration - mark),
        );
    };
    const before = sample(prep),
      after = sample(finish);
    const times = Array.from({ length: Math.ceil(source.duration * 60) }, (_, i) => i / 60);
    times.push(source.duration);
    for (const t of channel.times) if (Math.abs(t - mark) < 0.05) times.push(t);
    const timeline = [...new Set(times.map(Math.fround))].sort((a, b) => a - b);
    const values = timeline.flatMap((t) => {
      const lead = t < mark;
      const delta = Math.abs(t - mark);
      const fade =
        MathUtils.smoothstep(delta, 0.05, lead ? 0.26 : 0.23) *
        MathUtils.smoothstep(Math.min(t, source.duration - t), 0, 0.2);
      // Keep the bowling arm on the original release plane longest.
      const strength = bowling && joint.endsWith('_r') ? 0.62 : joint === 'Head' ? 0.48 : 1;
      q.fromArray(original.evaluate(t));
      other.fromArray((lead ? before : after)(t));
      return q
        .slerp(other, fade * strength * (lead ? entry : exit))
        .normalize()
        .toArray();
    });
    let bone = joints.get(joint);
    if (!bone) {
      bone = doc.createNode(joint);
      joints.set(joint, bone);
      scene.addChild(bone);
    }
    const sampler = doc
      .createAnimationSampler()
      .setInput(
        doc
          .createAccessor()
          .setBuffer(buffer)
          .setType('SCALAR')
          .setArray(Float32Array.from(timeline)),
      )
      .setOutput(
        doc.createAccessor().setBuffer(buffer).setType('VEC4').setArray(Float32Array.from(values)),
      );
    action
      .addSampler(sampler)
      .addChannel(
        doc
          .createAnimationChannel()
          .setTargetNode(bone)
          .setTargetPath('rotation')
          .setSampler(sampler),
      );
  }
}
cut('Batting_Hook', 'Batting_Pull', 'Batting_Cut', 'Batting_Helicopter', 0.36, 0.49);
cut(
  'Batting_Flick',
  'Batting_Glance',
  'Batting_Front_Foot_Defence',
  'Batting_On_Drive',
  0.34,
  0.55,
);
cut('Batting_Loft', 'Batting_Straight_Drive', 'Batting_Backlift', 'Batting_Cut', 0.47, 0.52);
const pace = 'Bowling_Pace_Delivery',
  off = 'Bowling_Off_Spin',
  leg = 'Bowling_Leg_Spin';
cut(pace + '_Alt', pace, leg, off, 0.61, 0.42);
cut(off + '_Alt', off, pace, leg, 0.59, 0.53);
cut(leg + '_Alt', leg, off, pace, 0.65, 0.43);
await new NodeIO().write('assets/src/clips/2027-technique.glb', doc);
