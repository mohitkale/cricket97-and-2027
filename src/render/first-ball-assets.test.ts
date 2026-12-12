import { readFile } from 'node:fs/promises';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { expect, test } from 'vitest';
import {
  FIELD_CLIP_FILES,
  FIRST_BALL_CLIPS,
  firstBallAssets,
  retroFirstBallAssets,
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
