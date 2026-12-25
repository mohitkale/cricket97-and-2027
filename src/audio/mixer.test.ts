import { readFileSync } from 'node:fs';
import { afterEach, expect, test, vi } from 'vitest';
import lines from '../../assets/src/audio/1997.json';
import retro from '../../assets/src/audio/1997-cues.json';
import sprite from '../../assets/src/audio/cricket-fx.json';
import recorded from '../../assets/src/audio/stadium-crowd.json';
import { type CommentaryKind, createCommentary } from './commentary';
import { createGameAudio } from './mixer';

function fakeNode() {
  return {
    connect: vi.fn((target: ReturnType<typeof fakeNode>) => target),
    disconnect: vi.fn(),
    gain: { value: 1, cancelScheduledValues: vi.fn(), setTargetAtTime: vi.fn() },
    pan: { value: 0, cancelScheduledValues: vi.fn(), setTargetAtTime: vi.fn() },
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
  let clock = 2;
  let contexts = 0;
  class Context {
    state = 'suspended';
    get currentTime() {
      return clock;
    }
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
  await audio.appeal('team-appeal.mp3', -0.6);
  expect(sources.at(-1)?.start).toHaveBeenCalledWith(2, 0, clip.duration);
  expect(panners.at(-1)?.pan.value).toBeCloseTo(-0.21);

  const retroAudio = createGameAudio('/assets/audio/1997.mp3', undefined, retro);
  await retroAudio.unlock();
  expect(sources.at(-1)?.start).toHaveBeenCalledWith(2, retro.theme.start, retro.theme.duration);
  const retroCrowd = sources.at(-2);
  expect(retroAudio.speakCue('boundary/0')).toBe(true);
  const line = retro.speech['boundary/0'];
  const speech = sources.at(-1);
  expect(speech?.start).toHaveBeenCalledWith(2, line.start, line.duration);
  retroAudio.finishMatch();
  expect(speech?.stop).not.toHaveBeenCalled();
  expect(retroCrowd?.stop).not.toHaveBeenCalled();
  speech?.onended?.();
  expect(retroCrowd?.stop).toHaveBeenCalledOnce();

  const stadiumAudio = createGameAudio(
    '/assets/audio/cricket-fx.wav',
    '/assets/audio/stadium-crowd.mp3',
  );
  await stadiumAudio.unlock();
  await vi.waitFor(() => {
    expect(sources.at(-1)).toMatchObject({
      loop: true,
      loopStart: recorded.bed.start,
      loopEnd: recorded.bed.duration,
    });
  });
  const stadiumLoop = sources.at(-1);
  const bed = panners.at(-1)!;
  stadiumAudio.anticipate(0.9, -1);
  expect(bed.pan.setTargetAtTime).toHaveBeenLastCalledWith(-0.9 * 0.38, 2, 0.14);
  expect(sources.at(-1)).toBe(stadiumLoop);
  stadiumAudio.anticipate(0, 0);
  expect(bed.pan.setTargetAtTime).toHaveBeenLastCalledWith(0, 2, 0.14);
  stadiumAudio.setMuted(true);
  stadiumAudio.anticipate(0.8, 1);
  expect(bed.pan.setTargetAtTime).toHaveBeenCalledTimes(2);
  stadiumAudio.setMuted(false);
  stadiumAudio.reaction(0.7);
  expect(bed.pan.setTargetAtTime).toHaveBeenLastCalledWith(0, 3.25, 0.6);
  expect(sources.at(-1)?.start).toHaveBeenCalledWith(
    2,
    recorded.applause.start,
    recorded.applause.duration,
  );
  stadiumAudio.reaction(0.95);
  expect(sources.at(-2)?.start).toHaveBeenCalledWith(
    2,
    recorded.cheer.start,
    recorded.cheer.duration,
  );
  expect(sources.at(-1)?.start).toHaveBeenCalledWith(
    2,
    recorded.sting.start,
    recorded.sting.duration,
  );
  stadiumAudio.gasp(0.3);
  expect(sources.at(-1)?.start).toHaveBeenCalledWith(
    2,
    recorded.gasp.start,
    recorded.gasp.duration,
  );
  await stadiumAudio.appeal('appeal', 0.5);
  expect(sources.at(-1)?.start).toHaveBeenCalledWith(
    2,
    recorded.appeal.start,
    recorded.appeal.duration,
  );
  const before = sources.length;
  stadiumAudio.reaction(1);
  expect(sources).toHaveLength(before + 1);
  expect(sources.at(-1)?.start).toHaveBeenCalledWith(
    2,
    recorded.cheer.start,
    recorded.cheer.duration,
  );
  clock += 24;
  stadiumAudio.setPaused(true);
  stadiumAudio.reaction(1);
  expect(sources).toHaveLength(before + 1);
  stadiumAudio.setPaused(false);
  stadiumAudio.reaction(1);
  expect(sources.at(-1)?.start).toHaveBeenCalledWith(
    clock,
    recorded.sting.start,
    recorded.sting.duration,
  );
  stadiumAudio.endMatch();
  expect(stadiumLoop?.stop).toHaveBeenCalledOnce();
  const village = createGameAudio('fx.wav', 'crowd.mp3', sprite, 'lagaan');
  await village.unlock();
  await vi.waitFor(() =>
    expect(sources.at(-1)).toMatchObject({ loop: true, loopEnd: recorded.bed.duration }),
  );
  const start = sources.length;
  village.reaction(1, 1, 'SIX');
  village.reaction(1, -1, 'WICKET');
  expect(sources).toHaveLength(start + 2);
  expect(sources[start]?.start).toHaveBeenCalledWith(
    clock,
    recorded.ropeCheer.start,
    recorded.ropeCheer.duration,
  );
  expect(sources[start + 1]?.start).toHaveBeenCalledWith(
    clock,
    recorded.ropeClaps.start,
    recorded.ropeClaps.duration,
  );
  village.endMatch();
});

test('all 81 original lines have a cue and every result type retains a 30-ball repeat window', () => {
  const speech: Readonly<Record<string, { start: number; duration: number }>> = retro.speech;
  const ids = Object.entries(lines).flatMap(([kind, phrases]) =>
    phrases.map((_, index) => `${kind}/${index}`),
  );
  expect(ids).toHaveLength(81);
  expect(Object.keys(speech)).toEqual(ids);
  let end = retro.theme.start + retro.theme.duration;
  for (const cue of Object.values(speech)) {
    expect(cue.start).toBeGreaterThan(end);
    expect(cue.duration).toBeGreaterThan(0.65);
    end = cue.start + cue.duration;
  }
  const kinds: CommentaryKind[] = ['boundary', 'wicket', 'extra', 'runs', 'dot'];
  for (const kind of kinds) {
    const commentary = createCommentary(1, lines);
    const heard: string[] = [];
    for (let ball = 1; ball <= 60; ball++) {
      commentary.enqueue({
        kind,
        ball,
        at: ball * 5,
        batter: 'Shah',
        bowler: 'Brannigan',
        runs: 0,
        score: [0, 0],
        result: '',
      });
      const line = commentary.advance(ball * 5);
      if (!line) throw new Error(`Missing commentary for ${kind}`);
      expect(speech[line.id]).toBeDefined();
      expect(heard.slice(-30)).not.toContain(line.id);
      heard.push(line.id);
    }
  }
});
