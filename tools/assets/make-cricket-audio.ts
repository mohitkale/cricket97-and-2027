import { writeFileSync } from 'node:fs';
import sprite from '../../assets/src/audio/cricket-fx.json' with { type: 'json' };

const rate = 16000;
const channels = 2;
const frames = Math.round((sprite.crowd.start + sprite.crowd.duration) * rate);
const wave = Buffer.alloc(44 + frames * channels * 2);
wave.write('RIFF');
wave.writeUInt32LE(wave.length - 8, 4);
wave.write('WAVEfmt ', 8);
wave.writeUInt32LE(16, 16);
wave.writeUInt16LE(1, 20);
wave.writeUInt16LE(channels, 22);
wave.writeUInt32LE(rate, 24);
wave.writeUInt32LE(rate * channels * 2, 28);
wave.writeUInt16LE(channels * 2, 32);
wave.writeUInt16LE(16, 34);
wave.write('data', 36);
wave.writeUInt32LE(wave.length - 44, 40);

let seed = 19;
function noise() {
  seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
  return seed / 0x80000000 - 1;
}
function sample(frame: number, left: number, right = left) {
  const offset = 44 + frame * channels * 2;
  wave.writeInt16LE(Math.round(left * 32767), offset);
  wave.writeInt16LE(Math.round(right * 32767), offset + 2);
}
const tone = (frequency: number, time: number) => Math.sin(2 * Math.PI * frequency * time);

for (const kind of ['bat', 'pitch', 'stumps'] as const) {
  const { start, duration } = sprite[kind];
  const first = Math.round(start * rate);
  for (let i = 0; i < Math.round(duration * rate); i++) {
    const t = i / rate;
    const transient = noise();
    let value: number;
    if (kind === 'bat') {
      value = (0.38 * tone(625, t) + 0.24 * tone(1190, t) + 0.38 * transient) * Math.exp(-t * 78);
    } else if (kind === 'pitch') {
      value = (0.67 * tone(113, t) + 0.33 * transient) * Math.exp(-t * 70);
    } else {
      value = (0.28 * tone(795, t) + 0.24 * tone(1366, t) + 0.18 * transient) * Math.exp(-t * 44);
      if (t >= 0.025) value += 0.26 * tone(458, t - 0.025) * Math.exp(-(t - 0.025) * 38);
    }
    const envelope = Math.min(1, i / 14, (duration - t) * 600);
    sample(first + i, envelope * value);
  }
}

let wind = 0;
let lower = 0;
let upper = 0;
let width = 0;
const bedLength = Math.round(sprite.crowd.duration * rate);
for (let i = 0; i < bedLength; i++) {
  const signal = noise();
  wind += (signal - wind) * 0.012;
  lower += (signal - lower) * 0.14;
  upper += (signal - upper) * 0.36;
  width += (noise() - width) * 0.09;
  const t = i / rate;
  const edge = Math.min(1, i / 240, (bedLength - i - 1) / 240);
  const murmur = 0.24 + 0.05 * tone(1.25, t) + 0.03 * tone(4.25, t);
  const bed = 0.16 * wind + murmur * (1.55 * (lower - wind) + 0.57 * (upper - lower));
  sample(
    Math.round(sprite.crowd.start * rate) + i,
    edge * (bed + 0.06 * width),
    edge * (bed - 0.06 * width),
  );
}
writeFileSync(new URL('../../public/assets/audio/cricket-fx.wav', import.meta.url), wave);
