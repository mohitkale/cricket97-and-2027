import { readFile } from 'node:fs/promises';
import { type KeyframeTrack, Quaternion } from 'three';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { expect, test } from 'vitest';
import { MARKERS } from '../anim/clips';
import { OVER_CLIPS } from '../anim/over-clips';
import {
  FIELD_CLIP_FILES,
  FIRST_BALL_CLIPS,
  firstBallAssets,
  retroFirstBallAssets,
  TECHNIQUE_FILE,
} from './first-ball-assets';

const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
async function load(path: string) {
  const bytes = await readFile(path);
  const { animations } = await loader.parseAsync(Uint8Array.from(bytes).buffer, '');
  return { animations, size: bytes.length };
}

test.each([
  ['Idle_Loop', FIRST_BALL_CLIPS.idle, 'clips/ual1-candidates.glb'],
  ['OverhandThrow', FIRST_BALL_CLIPS.overhand, 'clips/ual2-candidates.glb'],
] as const)(
  '%s keeps every motion key while both editions skip the candidate library',
  async (name, live, lab) => {
    for (const files of [
      FIELD_CLIP_FILES,
      firstBallAssets('stadium', 'day'),
      retroFirstBallAssets(),
    ]) {
      expect(files).toContain(live);
      expect(files).not.toContain(lab);
    }
    for (const root of ['assets/src/', 'public/assets/']) {
      const [source, extracted] = await Promise.all([load(root + lab), load(root + live)]);
      expect(extracted.size).toBeLessThan(source.size);
      expect(extracted.animations.map((clip) => clip.name)).toEqual([name]);
      const clip = extracted.animations[0]!;
      const original = source.animations.find((item) => item.name === name)!;
      expect(clip.duration).toBe(original.duration);
      expect(clip.tracks).toHaveLength(original.tracks.length);
      for (const [index, track] of clip.tracks.entries()) {
        const reference = original.tracks[index]!;
        expect(track.name).toBe(reference.name);
        expect(track.getInterpolation()).toBe(reference.getInterpolation());
        expect(track.times).toEqual(reference.times);
        expect(track.values).toEqual(reference.values);
      }
    }
  },
);

test('2027 variations change both sides of the action without changing impact or footwork', async () => {
  expect(firstBallAssets('stadium', 'day')).toContain(TECHNIQUE_FILE);
  expect(retroFirstBallAssets()).not.toContain(TECHNIQUE_FILE);
  const { animations } = await load('public/assets/' + TECHNIQUE_FILE);
  const originals = {
    Batting_Hook: 'Batting_Pull',
    Batting_Flick: 'Batting_Glance',
    Batting_Loft: 'Batting_Straight_Drive',
    Bowling_Pace_Delivery_Alt: 'Bowling_Pace_Delivery',
    Bowling_Off_Spin_Alt: 'Bowling_Off_Spin',
    Bowling_Leg_Spin_Alt: 'Bowling_Leg_Spin',
  };
  expect(animations).toHaveLength(Object.keys(originals).length);
  const rotation = (track: KeyframeTrack, time: number) =>
    new Quaternion().fromArray(track.InterpolantFactoryMethodLinear().evaluate(time)).normalize();
  for (const [name, base] of Object.entries(originals)) {
    const layer = animations.find((clip) => clip.name === name)!;
    const file = OVER_CLIPS[base]?.file ?? FIRST_BALL_CLIPS.pace;
    const source = (await load('public/assets/' + file)).animations.find(
      (clip) => clip.name === base,
    )!;
    const mark = MARKERS[base]!.find((m) => m.name === 'contact' || m.name === 'release')!.time;
    expect(layer.duration).toBeCloseTo(source.duration, 5);
    expect(layer.tracks).toHaveLength(9);
    const differences = layer.tracks.map((track) => {
      expect(track.name).toMatch(/^(spine_0[13]|Head|(upperarm|lowerarm|hand)_[lr])\.quaternion$/);
      const original = source.tracks.find((t) => t.name === track.name)!;
      return (time: number) => rotation(track, time).angleTo(rotation(original, time));
    });
    const maxAngle = (time: number) =>
      Math.max(...differences.map((difference) => difference(time)));
    expect(maxAngle(mark), name).toBeLessThan(0.003);
    expect(maxAngle(mark - 0.21), name).toBeGreaterThan(0.05);
    expect(maxAngle(mark + 0.27), name).toBeGreaterThan(0.05);
  }
});

test('the shipped field discussion uses the licensed head, neck and arm rotations', async () => {
  const { animations } = await load('public/assets/' + FIRST_BALL_CLIPS.reactions);
  const gesture = animations.find((clip) => clip.name === 'Idle_Talking_Loop')!;
  expect(gesture.duration).toBeCloseTo(88 / 30);
  const bones = [
    'Head',
    'neck_01',
    ...['clavicle', 'upperarm', 'lowerarm', 'hand'].flatMap((name) => [name + '_l', name + '_r']),
  ];
  expect(gesture.tracks.map((t) => t.name).sort()).toEqual(
    bones.map((b) => b + '.quaternion').sort(),
  );
});
