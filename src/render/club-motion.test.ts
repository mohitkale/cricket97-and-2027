import { readFile } from 'node:fs/promises';
import { AnimationMixer, Vector3 } from 'three';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { expect, test, vi } from 'vitest';
import { MARKERS } from '../anim/clips';
import { CLUB_MOTION, capturedTake, deferredMotion } from './club-motion';
import { firstBallAssets, retroFirstBallAssets } from './first-ball-assets';

const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
async function load(path: string) {
  const data = await readFile(path);
  return loader.parseAsync(Uint8Array.from(data).buffer, '');
}
const library = async () =>
  (
    await Promise.all(
      ['batting-straight-drive', 'bowling-pace-delivery', 'over-field-actions'].map((name) =>
        load('public/assets/clips/' + name + '.glb'),
      ),
    )
  ).flatMap((g) => g.animations);

test('the shared movement file drops only constant unit scales', async () => {
  const path = 'clips/ual1-fielding.glb';
  const source = await load('assets/src/' + path);
  const shipped = await load('public/assets/' + path);
  for (const clip of source.animations) {
    const keep = clip.tracks.filter((track) => !track.name.endsWith('.scale'));
    const live = shipped.animations.find((other) => other.name === clip.name)!;
    expect(live.tracks.map((t) => t.name).sort()).toEqual(keep.map((t) => t.name).sort());
    for (const track of clip.tracks) {
      if (track.name.endsWith('.scale'))
        expect(track.values.every((value) => Math.abs(value - 1) < 1e-6)).toBe(true);
    }
  }
});

test('club motion stays off both first-ball paths and only activates on a new ball', async () => {
  for (const assets of [firstBallAssets('stadium', 'day'), retroFirstBallAssets()])
    expect(assets).not.toContain(CLUB_MOTION);
  const original = await library();
  const pack = (await load('public/assets/' + CLUB_MOTION)).animations;
  const fetch = vi.fn(async () => pack);
  const queue = deferredMotion(fetch, original);
  expect(queue.beginBall()).toBeUndefined();
  expect(fetch).not.toHaveBeenCalled();
  const work = queue.afterBall();
  expect(queue.beginBall()).toBeUndefined();
  await Promise.all([work, queue.afterBall()]);
  expect(queue.beginBall()?.length).toBe(4);
  await queue.afterBall();
  expect(fetch).toHaveBeenCalledTimes(1);
  expect(queue.beginBall()).toBeUndefined();
  const broken = vi.fn(async () => pack.slice(0, 3)).mockRejectedValueOnce(new Error('offline'));
  const fallback = deferredMotion(broken, original);
  for (let n = 0; n < 4; n++) {
    await fallback.afterBall();
    expect(fallback.beginBall()).toBeUndefined();
  }
  expect(broken).toHaveBeenCalledTimes(2);
});

test('baked full-body clips change the spine, legs and arms but keep plant and contact positions', async () => {
  const original = await library();
  const pack = (await load('public/assets/' + CLUB_MOTION)).animations;
  for (const motion of pack) {
    const base = original.find((clip) => clip.name === motion.name)!;
    const event = base.name.startsWith('Bowling')
      ? 'release'
      : base.name.startsWith('Batting')
        ? 'contact'
        : 'gather';
    const mark = MARKERS[base.name]!.find((m) => m.name === event)!.time;
    const sample = await Promise.all(
      [base, capturedTake(base, pack)].map(async (clip) => {
        const { scene } = await load('assets/src/characters/base-body.glb');
        const mixer = new AnimationMixer(scene);
        mixer.clipAction(clip).play();
        return (t: number) => {
          mixer.setTime(t);
          return ['foot_l', 'foot_r', 'calf_l', 'calf_r', 'Head', 'hand_l', 'hand_r'].map((name) =>
            scene.getObjectByName(name)!.getWorldPosition(new Vector3()),
          );
        };
      }),
    );
    const max = Array<number>(7).fill(0);
    for (let tick = 0; tick < base.duration * 120; tick++) {
      const t = tick === 0 ? mark : tick / 120;
      const a = sample[0]!(t),
        b = sample[1]!(t);
      a.forEach((joint, i) => {
        const error = joint.distanceTo(b[i]!);
        if (t === mark) expect(error, motion.name).toBeLessThan(0.001);
        if (i < 2 && joint.y < 0.136) expect(error, motion.name).toBeLessThan(0.01);
        max[i] = Math.max(max[i]!, error);
      });
    }
    for (const distance of max.slice(2)) expect(distance, motion.name).toBeGreaterThan(0.01);
  }
});
