import { readFile } from 'node:fs/promises';
import { AnimationMixer, Vector3 } from 'three';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { clone } from 'three/addons/utils/SkeletonUtils.js';
import { expect, test, vi } from 'vitest';
import { MARKERS } from '../anim/clips';
import { CLUB_MOTION, CLUB_ROLES, capturedTake, clubBase, deferredMotion } from './club-motion';
import {
  ENTRANCE_FILE,
  FIELD_CLIP_FILES,
  FIRST_BALL_CLIPS,
  firstBallAssets,
  retroFirstBallAssets,
  STROKE_CLIP_FILES,
} from './first-ball-assets';

const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
async function load(path: string) {
  const data = await readFile(path);
  return loader.parseAsync(Uint8Array.from(data).buffer, '');
}
const library = async () =>
  (
    await Promise.all(
      [
        'clips/bowling-pace-delivery.glb',
        FIRST_BALL_CLIPS.spin,
        FIRST_BALL_CLIPS.running,
        FIRST_BALL_CLIPS.officials,
        FIRST_BALL_CLIPS.locomotion,
        ...STROKE_CLIP_FILES,
        ...FIELD_CLIP_FILES,
      ].map((name) => load('public/assets/' + name)),
    )
  ).flatMap((g) => g.animations);

test.each(['ual1-fielding', 'batting-stance', 'batting-leave'])(
  '%s drops only constant unit scales',
  async (name) => {
    const path = 'clips/' + name + '.glb';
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
  },
);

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
  expect(queue.beginBall()?.map((c) => c.name)).toEqual(CLUB_ROLES);
  expect(new Set(pack.map((c) => c.name)).size).toBe(71);
  await queue.afterBall();
  expect(fetch).toHaveBeenCalledTimes(1);
  expect(queue.beginBall()).toBeUndefined();
  const partial = pack.map((clip) => clip.clone());
  partial[0]!.tracks = partial[0]!.tracks.filter((t) => t.name !== 'thigh_l.quaternion');
  const retry = deferredMotion(vi.fn(async () => pack).mockResolvedValueOnce(partial), original);
  await retry.afterBall();
  expect(retry.beginBall()).toBeUndefined();
  await retry.afterBall();
  expect(retry.beginBall()?.map((c) => c.name)).toEqual(CLUB_ROLES);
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
  const entry = (await load('public/assets/' + ENTRANCE_FILE)).animations;
  expect(entry.map((c) => c.name)).toEqual(['Walk_In']);
  expect(firstBallAssets('stadium', 'day')).toContain(ENTRANCE_FILE);
  expect(retroFirstBallAssets()).not.toContain(ENTRANCE_FILE);
  pack.push(...entry);
  // Reuse the decoded asset, with independent skeletons for each performance.
  const rig = await load('assets/src/characters/base-body.glb');
  for (const motion of pack) {
    const base = original.find((clip) => clip.name === clubBase(motion.name))!;
    const events: { time: number }[] = (MARKERS[base.name] ?? []).filter(
      (e) => !base.name.startsWith('Bowling') || e.name === 'release',
    );

    if (base.name.startsWith('Umpire_')) events.push({ time: base.duration / 2 });
    const sample = [base, capturedTake(base, pack, motion.name)].map((clip) => {
      const scene = clone(rig.scene);
      const joints = ['foot_l', 'foot_r', 'calf_l', 'calf_r', 'Head', 'hand_l', 'hand_r'].map(
        (name) => scene.getObjectByName(name)!,
      );
      const mixer = new AnimationMixer(scene);
      mixer.clipAction(clip).play();
      return (t: number) => {
        mixer.setTime(t);
        return joints.map((joint) => joint.getWorldPosition(new Vector3()));
      };
    });
    for (const { time } of events) {
      const pose = sample[0]!(time);
      sample[1]!(time).forEach((joint, i) =>
        expect(joint.distanceTo(pose[i]!), motion.name).toBeLessThan(0.001),
      );
    }
    if (
      ['Idle_Loop', 'Walk_Loop', 'Batting_Stance_Loop'].includes(base.name) ||
      base.name === 'Keeper_Ready_Loop' ||
      base.name === 'Batter_Run' ||
      motion.name.startsWith('Approach_')
    ) {
      // An intermittent transition to the rest pose at the loop seam is visible at sprint speed.
      for (const t of [0, base.duration - 1e-5]) {
        const atSeam = sample[0]!(t);
        sample[1]!(t).forEach((p, i) =>
          expect(p.distanceTo(atSeam[i]!), motion.name).toBeLessThan(0.001),
        );
      }
    }
    const max = Array<number>(7).fill(0);
    for (let tick = 0; tick < base.duration * 120; tick++) {
      const t = tick / 120;
      const a = sample[0]!(t),
        b = sample[1]!(t);
      a.forEach((joint, i) => {
        const error = joint.distanceTo(b[i]!);

        if (i < 2 && joint.y < 0.136) expect(error, motion.name).toBeLessThan(0.01);
        max[i] = Math.max(max[i]!, error);
      });
    }
    for (const distance of max.slice(2)) expect(distance, motion.name).toBeGreaterThan(0.01);
  }
});
