import { readFile } from 'node:fs/promises';
import { afterEach, expect, test, vi } from 'vitest';
import { betweenBallLoader } from './assets';

afterEach(() => {
  vi.unstubAllGlobals();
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
  expect((await pending).animations).toHaveLength(71);
  expect(frames).toHaveLength(1);
  frames.shift()!();
  await fit;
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
