import { readFileSync } from 'node:fs';
import { afterEach, expect, test, vi } from 'vitest';
import sprite from '../../assets/src/audio/cricket-fx.json';
import { createGameAudio } from './mixer';

function fakeNode() {
  return {
    connect: vi.fn((target: ReturnType<typeof fakeNode>) => target),
    disconnect: vi.fn(),
    gain: { value: 1, cancelScheduledValues: vi.fn(), setTargetAtTime: vi.fn() },
    pan: { value: 0 },
    start: vi.fn(),
    stop: vi.fn(),
    onended: null as (() => void) | null,
  };
}

afterEach(() => vi.unstubAllGlobals());

test('the original PCM sprite has an audible bat transient inside 20 ms', () => {
  const bytes = readFileSync(new URL('../../public/assets/audio/cricket-fx.wav', import.meta.url));
  const rate = bytes.readUInt32LE(24);
  const channels = bytes.readUInt16LE(22);
  const first = 44 + sprite.bat.start * rate * channels * 2;
  const samples = bytes.subarray(first, first + Math.round(0.02 * rate) * channels * 2);
  expect(channels).toBe(2);
  expect(samples.some((sample) => sample !== 0)).toBe(true);
});

test('a gesture unlocks mixing, position is applied immediately and game transitions release sources', async () => {
  const gains: ReturnType<typeof fakeNode>[] = [];
  const sources: ReturnType<typeof fakeNode>[] = [];
  const panners: ReturnType<typeof fakeNode>[] = [];
  const clip = { duration: 1 } as AudioBuffer;
  let contexts = 0;
  class Context {
    state = 'suspended';
    currentTime = 2;
    destination = fakeNode();
    constructor() {
      contexts++;
    }
    createGain() {
      const node = fakeNode();
      gains.push(node);
      return node;
    }
    createBufferSource() {
      const node = fakeNode();
      sources.push(node);
      return node;
    }
    createStereoPanner() {
      const node = fakeNode();
      panners.push(node);
      return node;
    }
    async resume() {
      this.state = 'running';
    }
    async suspend() {
      this.state = 'suspended';
    }
    async decodeAudioData() {
      return clip;
    }
    getOutputTimestamp() {
      return { contextTime: 1.98, performanceTime: 1000 };
    }
  }
  vi.stubGlobal('AudioContext', Context);
  vi.stubGlobal('fetch', async () => new Response(new ArrayBuffer(1)));
  const audio = createGameAudio('/assets/audio/cricket-fx.wav');
  audio.startMatch();
  expect(contexts).toBe(0);
  expect(audio.effect('bat', 0)).toBe(false);
  await audio.unlock();
  expect(contexts).toBe(1);
  expect(sources).toHaveLength(1);
  expect(sources[0]?.start).toHaveBeenCalledWith(2, sprite.crowd.start);
  expect(audio.effect('bat', -0.52)).toBe(true);
  expect(sources[1]?.start).toHaveBeenCalledWith(2, sprite.bat.start, sprite.bat.duration);
  expect(panners[0]?.pan.value).toBe(-0.52);
  expect(audio.playClip(clip, 'commentary')).toBe(true);
  expect(gains[2]?.gain.setTargetAtTime).toHaveBeenLastCalledWith(0.32, 2, 0.028);
  expect(gains[4]?.gain.setTargetAtTime).toHaveBeenLastCalledWith(0.32, 2, 0.028);
  sources[2]?.onended?.();
  expect(gains[2]?.gain.setTargetAtTime).toHaveBeenLastCalledWith(1, 2, 0.17);
  audio.setHidden(true);
  expect(audio.effect('stumps', 0)).toBe(false);
  audio.setHidden(false);
  audio.setPaused(true);
  expect(audio.effect('stumps', 0)).toBe(false);
  audio.setPaused(false);
  audio.setMuted(true);
  expect(audio.effect('pitch', 0)).toBe(false);
  audio.setMuted(false);
  audio.endMatch();
  expect(sources[0]?.stop).toHaveBeenCalledTimes(1);
  expect(sources[1]?.stop).toHaveBeenCalledTimes(1);
  expect(audio.effect('pitch', 0)).toBe(false);
  audio.startMatch();
  expect(contexts).toBe(1);
  expect(sources).toHaveLength(4);
  const cancel = audio.scheduleEffect('bat', 0, 1060);
  expect(sources[4]?.start).toHaveBeenCalledWith(2.04, sprite.bat.start, sprite.bat.duration);
  cancel?.();
  expect(sources[4]?.stop).toHaveBeenCalledTimes(1);
});
