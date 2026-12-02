import { execFileSync } from 'node:child_process';
import { writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import menu from '../../assets/src/audio/menu-music.json' with { type: 'json' };
import sound from '../../assets/src/audio/stadium-sound.json' with { type: 'json' };

const rate = 12000;
const tau = Math.PI * 2;
const sampleAt = (seconds: number) => Math.round(seconds * rate);
const tone = (hz: number, time: number) => Math.sin(tau * hz * time);
const smooth = (x: number) => x * x * (3 - 2 * x);
let seed = 7919;
function noise() {
  seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
  return seed / 0x80000000 - 1;
}

function wave(samples: Float32Array) {
  const buffer = Buffer.alloc(44 + 2 * samples.length);
  buffer.write('RIFF');
  buffer.writeUInt32LE(buffer.length - 8, 4);
  buffer.write('WAVEfmt ', 8);
  buffer.writeUInt32LE(16, 16);
  buffer.writeUInt16LE(1, 20);
  buffer.writeUInt16LE(1, 22);
  buffer.writeUInt32LE(rate, 24);
  buffer.writeUInt32LE(rate * 2, 28);
  buffer.writeUInt16LE(2, 32);
  buffer.writeUInt16LE(16, 34);
  buffer.write('data', 36);
  buffer.writeUInt32LE(buffer.length - 44, 40);
  for (const [i, sample] of samples.entries())
    buffer.writeInt16LE(Math.round(Math.max(-1, Math.min(1, sample)) * 32767), 44 + 2 * i);
  return buffer;
}

type CrowdSound = 'bed' | 'swell' | 'chant' | 'gasp' | 'cheer';
function crowd(kind: CrowdSound, seconds: number) {
  const loop = kind === 'bed' || kind === 'swell' || kind === 'chant';
  const length = sampleAt(seconds);
  const overlap = loop ? sampleAt(0.65) : 0;
  const samples = new Float32Array(length + overlap);
  let low = 0;
  let mid = 0;
  let high = 0;
  for (let i = 0; i < samples.length; i++) {
    const t = i / rate;
    const n = noise();
    low += (n - low) * 0.045;
    mid += (n - mid) * 0.19;
    high += (n - high) * 0.52;
    const people = 0.6 + 0.12 * tone(1.17, t) + 0.08 * tone(1.79, t + 0.13);
    const murmur = 0.58 * low + people * (0.75 * (mid - low) + 0.21 * (high - mid));
    let voices = 0;
    for (const base of [138, 179, 217, 243]) {
      const pulse = 0.1 + 0.9 * ((1 + tone(1.58 + base / 2500, t + base / 1900)) / 2) ** 4;
      voices += pulse * (0.36 * tone(base, t) + 0.14 * tone(base * 2.014, t));
    }
    const chant = 0.27 * voices + 0.32 * murmur;
    const swell = 0.57 * murmur + 0.65 * (high - mid) + 0.23 * chant;
    const event = Math.min(1, t * 20) * (1 - Math.min(1, t / seconds)) ** 2;
    samples[i] =
      kind === 'bed'
        ? murmur
        : kind === 'swell'
          ? swell
          : kind === 'chant'
            ? chant
            : kind === 'cheer'
              ? event * (swell * 1.6 + chant)
              : event * (1.4 * (high - low) + 0.28 * chant);
  }
  for (let i = 0; i < overlap; i++) {
    const ratio = smooth(i / (overlap - 1));
    samples[i] = (samples[length + i] ?? 0) * (1 - ratio) + (samples[i] ?? 0) * ratio;
  }
  return samples.subarray(0, length);
}

const pitch = (midi: number) => 440 * 2 ** ((midi - 69) / 12);
function note(midi: number, t: number, length: number) {
  const edge = Math.min(1, t * 48, Math.max(0, length - t) * 15);
  const hz = pitch(midi);
  return edge * (0.75 * tone(hz, t) + 0.18 * tone(hz * 2, t) + 0.07 * tone(hz * 3, t));
}
function music(seconds: number, stinger = false) {
  const samples = new Float32Array(sampleAt(seconds));
  const beat = stinger ? 0.27 : menu.beat;
  const chords = stinger
    ? [
        [55, 59, 62, 67],
        [57, 62, 66, 69],
      ]
    : menu.chords;
  const melody = stinger ? [74, 79, 81, 86, 81, 79] : menu.melody;
  for (let i = 0; i < samples.length; i++) {
    const t = i / rate;
    const pulse = Math.floor(t / beat);
    const chord = chords[Math.floor(pulse / (stinger ? 3 : 8)) % chords.length] ?? chords[0];
    const lead = melody[pulse % melody.length] ?? 67;
    const padAt = t % (beat * (stinger ? 3 : 8));
    const padding =
      chord?.reduce((sum, midi) => sum + note(midi, padAt, beat * (stinger ? 3 : 8)), 0) ?? 0;
    const local = t - pulse * beat;
    const envelope = Math.min(1, t * 4, Math.max(0, seconds - t) * 4);
    samples[i] = envelope * (0.045 * padding + 0.115 * note(lead, local, beat * 0.92));
  }
  return samples;
}

const stadium = new Float32Array(sampleAt(sound.sting.start + sound.sting.duration));
for (const kind of ['bed', 'swell', 'chant', 'gasp', 'cheer'] as const) {
  const { start, duration } = sound[kind];
  stadium.set(crowd(kind, duration), sampleAt(start));
}
stadium.set(music(sound.sting.duration, true), sampleAt(sound.sting.start));
const audio = new URL('../../public/assets/audio/', import.meta.url);
writeFileSync(new URL('stadium-sound.wav', audio), wave(stadium));
execFileSync(
  'ffmpeg',
  [
    '-loglevel',
    'error',
    '-y',
    '-f',
    'wav',
    '-i',
    'pipe:0',
    '-ar',
    '24000',
    '-c:a',
    'libmp3lame',
    '-b:a',
    '40k',
    fileURLToPath(new URL('menu-music.mp3', audio)),
  ],
  { input: wave(music(menu.melody.length * menu.beat)) },
);
