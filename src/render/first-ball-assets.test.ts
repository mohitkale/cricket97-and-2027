import { readFile } from 'node:fs/promises';
import { AnimationMixer, type KeyframeTrack, Quaternion, Vector3 } from 'three';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { expect, test } from 'vitest';
import wristSpin from '../../assets/src/capture/wrist-spin.json';
import { MARKERS } from '../anim/clips';
import { OVER_CLIPS } from '../anim/over-clips';
import {
  FIELD_CLIP_FILES,
  FIRST_BALL_CLIPS,
  firstBallAssets,
  retroFirstBallAssets,
  TECHNIQUE_FILE,
  WRIST_SPIN_FILE,
} from './first-ball-assets';

test('the play bootstrap requests only clips needed by both editions', async () => {
  const html = await readFile('play/index.html', 'utf8');
  const names = html.match(/data-clips="([^"]+)"/)?.[1]?.split(' ') ?? [];
  const clips = names.map((name) => `clips/${name}.glb`);
  expect(clips).toContain(FIRST_BALL_CLIPS.locomotion);
  expect(new Set(clips).size).toBe(clips.length);
  for (const assets of [firstBallAssets('stadium', 'day'), retroFirstBallAssets()])
    expect(assets).toEqual(expect.arrayContaining(clips));
});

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

test('shipped wrist-spin arms follow the measured swing and meet the same release frame', async () => {
  expect(firstBallAssets('stadium', 'day')).toContain(WRIST_SPIN_FILE);
  expect(retroFirstBallAssets()).not.toContain(WRIST_SPIN_FILE);
  const base = (await load('public/assets/' + FIRST_BALL_CLIPS.spin)).animations.find(
    (c) => c.name === 'Bowling_Leg_Spin',
  )!;
  const { animations } = await load('public/assets/' + WRIST_SPIN_FILE);
  const { scene } = await loader.parseAsync(
    Uint8Array.from(await readFile('assets/src/characters/base-body.glb')).buffer,
    '',
  );
  const event = MARKERS[base.name]!.find((m) => m.name === 'release')!.time;
  const pos = (joint: string) => scene.getObjectByName(joint)!.getWorldPosition(new Vector3());
  expect(animations).toHaveLength(wristSpin.trials.length);
  for (const trial of wristSpin.trials) {
    const layer = animations.find((c) => c.name === 'WristSpin_' + trial.id)!;
    expect(layer.tracks.map((t) => t.name).sort()).toEqual(
      ['lowerarm_l', 'lowerarm_r', 'upperarm_l', 'upperarm_r'].map((name) => name + '.quaternion'),
    );
    const motion = base.clone();
    for (const track of layer.tracks) {
      const i = motion.tracks.findIndex((t) => t.name === track.name);
      const atRelease = (t: KeyframeTrack) =>
        new Quaternion().fromArray(t.InterpolantFactoryMethodLinear().evaluate(event)).normalize();
      expect(atRelease(track).angleTo(atRelease(motion.tracks[i]!))).toBeLessThan(0.003);
      motion.tracks[i] = track;
    }
    const mixer = new AnimationMixer(scene);
    mixer.clipAction(motion).play();
    for (const offset of [-16, -14, -12, -10]) {
      mixer.setTime(event + offset / wristSpin.rate);
      const frame = trial.frames[trial.release - trial.first + offset]!;
      for (const [i, joint, child] of [
        [0, 'upperarm_r', 'lowerarm_r'],
        [3, 'lowerarm_r', 'hand_r'],
      ] as const) {
        const measured = new Vector3(-frame[i + 1]!, frame[i + 2]!, -frame[i]!);
        expect(
          pos(child).sub(pos(joint)).angleTo(measured),
          trial.id + ' at ' + offset,
        ).toBeLessThan(0.08);
      }
    }
    mixer.stopAllAction();
  }
});
