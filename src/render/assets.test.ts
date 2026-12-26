import { readFile } from 'node:fs/promises';
import { Group, type Mesh, Scene, type WebGLRenderer } from 'three';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { afterEach, expect, test, vi } from 'vitest';
import { assetUrl, betweenBallLoader, loadClips } from './assets';
import { FIRST_BALL_CLIPS, FIRST_BALL_MODELS } from './first-ball-assets';
import { addSliceGround } from './slice';

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

function localAssets() {
  const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
  return vi.spyOn(GLTFLoader.prototype, 'loadAsync').mockImplementation(async (url) => {
    const bytes = await readFile('public/assets/' + url.slice(assetUrl('').length));
    return loader.parseAsync(Uint8Array.from(bytes).buffer, '');
  });
}

test('intro and field share one pending clip decode and can retry failed or finished requests', async () => {
  const requests = localAssets().mockRejectedValueOnce(new Error('offline'));
  const path = FIRST_BALL_CLIPS.idle;
  await expect(loadClips(path)).rejects.toThrow('offline');
  const [intro, field] = await Promise.all([loadClips(path), loadClips(path)]);
  expect(requests).toHaveBeenCalledTimes(2);
  expect(intro[0]?.name).toBe('Idle_Loop');
  expect(field[0]).toBe(intro[0]);
  await loadClips(path);
  expect(requests).toHaveBeenCalledTimes(3);
});

test('startup hands off bytes once and a failed early request uses the ordinary loader', async () => {
  const requests = localAssets();
  const path = FIRST_BALL_CLIPS.locomotion;
  const data = Uint8Array.from(await readFile('public/assets/' + path)).buffer;
  const openingClips = new Map<string, Promise<ArrayBuffer | undefined>>([
    [path, Promise.resolve(data)],
    [FIRST_BALL_CLIPS.running, Promise.resolve(undefined)],
  ]);
  vi.stubGlobal('window', { openingClips });
  const clips = await loadClips(path);
  expect(clips.some((clip) => clip.name === 'Walk_Loop')).toBe(true);
  expect(requests).not.toHaveBeenCalled();
  await loadClips(FIRST_BALL_CLIPS.running);
  expect(requests).toHaveBeenCalledWith(assetUrl(FIRST_BALL_CLIPS.running));
  expect(openingClips.size).toBe(0);
});

test('the two wickets share a single decode but a break moves only the struck end', async () => {
  const requests = localAssets();
  const pitch = new Group();
  const renderer = { shadowMap: {} } as WebGLRenderer;
  const ground = await addSliceGround(
    new Scene(),
    renderer,
    pitch,
    'day',
    undefined,
    undefined,
    true,
  );
  expect(
    requests.mock.calls.filter(([path]) => path === assetUrl(FIRST_BALL_MODELS.stumps)),
  ).toHaveLength(1);
  const bail = (end: number) => pitch.children[end]!.getObjectByName('bail_off') as Mesh;
  const first = bail(0);
  const second = bail(1);
  expect(first.geometry).toBe(second.geometry);
  const rest = first.parent!.position.clone();
  ground.breakWicket({ t: 0, at: { x: 0, y: 0.3, z: 20.12 }, vel: { x: 1, y: 0, z: 30 } }, 0.2);
  expect(first.parent!.position).toEqual(rest);
  expect(second.parent!.position).not.toEqual(rest);
});

test('a late pack and subsequent fits wait for separate free frames across replay and manual Next', async () => {
  const frames: (() => void)[] = [];
  vi.stubGlobal('requestAnimationFrame', (frame: () => void) => frames.push(frame));
  const data = readFile('public/assets/clips/2027-club-cricket.glb').then(
    (bytes) => Uint8Array.from(bytes).buffer,
  );
  vi.stubGlobal('fetch', async () => ({ ok: true, arrayBuffer: () => data }));
  let busy = true;
  const loader = betweenBallLoader(() => !busy);
  const pending = loader.load('clips/2027-club-cricket.glb');
  await data;
  await Promise.resolve();
  expect(frames).toHaveLength(0);
  busy = false;
  loader.resume();
  const fit = loader.nextFrame();
  expect(frames).toHaveLength(1);
  busy = true;
  frames.shift()!();
  expect(frames).toHaveLength(0);
  busy = false;
  loader.resume();
  frames.shift()!();
  expect(frames).toHaveLength(1);
  frames.shift()!();
  await fit;
  // Yield the parser's promise jobs without advancing the animation clock.
  const flush = () => new Promise<void>((resolve) => setImmediate(resolve));
  await flush();
  let installed = false;
  void pending.then(() => (installed = true));
  for (let batch = 0; batch < 12; batch++) {
    expect(installed).toBe(false);
    expect(frames).toHaveLength(1);
    if (batch === 2) {
      busy = true;
      frames.shift()!();
      await flush();
      expect(frames).toHaveLength(0);
      busy = false;
      loader.resume();
    }
    frames.shift()!();
    await flush();
  }
  const clips = (await pending).animations;
  expect(clips).toHaveLength(71);
  const reference = await new GLTFLoader()
    .setMeshoptDecoder(MeshoptDecoder)
    .parseAsync(await data, '');
  expect(clips.map((clip) => [clip.name, clip.duration, clip.tracks])).toEqual(
    reference.animations.map((clip) => [clip.name, clip.duration, clip.tracks]),
  );
  expect(frames).toHaveLength(0);
});

test('unavailable optional packs fail before scheduling decode', async () => {
  const frame = vi.fn();
  vi.stubGlobal('requestAnimationFrame', frame);
  vi.stubGlobal(
    'fetch',
    vi
      .fn()
      .mockRejectedValueOnce(new Error('offline'))
      .mockResolvedValueOnce(new Response(null, { status: 404 })),
  );
  const loader = betweenBallLoader(() => true);
  await expect(loader.load('missing.glb')).rejects.toThrow('offline');
  await expect(loader.load('missing.glb')).rejects.toThrow('missing.glb');
  expect(frame).not.toHaveBeenCalled();
});

test('the two portrait atlases decode asynchronously before the fitted cast is available', async () => {
  const data = await readFile('public/assets/characters/2027-portraits.glb');
  vi.stubGlobal('fetch', async () => new Response(Uint8Array.from(data)));
  vi.stubGlobal('self', globalThis);
  const counts: number[] = [];
  const decode = MeshoptDecoder.decodeGltfBufferAsync;
  vi.spyOn(MeshoptDecoder, 'decodeGltfBufferAsync').mockImplementation((...args) => {
    counts[counts.length - 1]!++;
    return decode(...args);
  });
  vi.stubGlobal('requestAnimationFrame', (frame: () => void) =>
    setImmediate(() => {
      counts.push(0);
      frame();
    }),
  );
  const images: string[] = [];
  let release!: () => void;
  const pending = new Promise<void>((resolve) => {
    release = resolve;
  });
  class Atlas {
    decoding = '';
    src = '';
    decode() {
      expect(this.decoding).toBe('async');
      images.push(this.src);
      return pending;
    }
  }
  vi.stubGlobal('Image', Atlas);
  let installed = false;
  const heads = betweenBallLoader(() => true).load('characters/2027-portraits.glb');
  void heads.then(() => (installed = true));
  await vi.waitFor(() => expect(new Set(images).size).toBe(2));
  expect(installed).toBe(false);
  release();
  const { scene } = await heads;
  expect(counts.reduce((sum, n) => sum + n, 0)).toBe(108);
  expect(Math.max(...counts)).toBeLessThanOrEqual(8);
  for (const name of ['maleHead', 'femaleHead']) {
    const head = scene.getObjectByName(name) as Mesh;
    expect(head.geometry.morphAttributes.position).toHaveLength(25);
    expect(head.material).toMatchObject({ map: { flipY: false, colorSpace: 'srgb' } });
  }
});
