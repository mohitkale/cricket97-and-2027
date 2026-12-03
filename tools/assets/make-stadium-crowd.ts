import { execFileSync } from 'node:child_process';
import { writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import stadium from '../../assets/src/audio/stadium-sound.json' with { type: 'json' };

const rate = 24000;
const channels = 2;
const gap = 0.24;
const audioPath = (file: string) =>
  fileURLToPath(new URL(`../../assets/src/audio/${file}`, import.meta.url));
const outputPath = (file: string) =>
  fileURLToPath(new URL(`../../public/assets/audio/${file}`, import.meta.url));
const samples = (seconds: number) => Math.round(seconds * rate) * channels;

function decode(file: string, filter: string, bounds: string[] = []) {
  const pcm = execFileSync(
    'ffmpeg',
    [
      '-v',
      'error',
      ...bounds,
      '-i',
      file,
      '-af',
      filter,
      '-ar',
      String(rate),
      '-ac',
      String(channels),
      '-f',
      'f32le',
      'pipe:1',
    ],
    { maxBuffer: 8 * 1024 * 1024 },
  );
  return new Float32Array(pcm.buffer.slice(pcm.byteOffset, pcm.byteOffset + pcm.byteLength));
}

function normalise(pcm: Float32Array, db: number) {
  let energy = 0;
  for (const value of pcm) energy += value * value;
  if (!energy) throw new Error('Empty stadium crowd cue');
  const gain = 10 ** (db / 20) / Math.sqrt(energy / pcm.length);
  for (let i = 0; i < pcm.length; i++) pcm[i] = 0.88 * Math.tanh(((pcm[i] ?? 0) * gain) / 0.88);
  return pcm;
}

const band = 'highpass=f=110,lowpass=f=3900';
const field = (name: string) => decode(audioPath(`stadium-crowd-${name}.flac`), band);

// The tail extends past the loop point. Crossfade it into the beginning so the
// sample just before the wrap and the first sample are neighbours in the recording.
const bedSource = field('bed');
const overlap = samples(0.8);
const bed = bedSource.slice(0, bedSource.length - overlap);
for (let i = 0; i < overlap; i++) {
  const fade = 0.5 - Math.cos((Math.PI * Math.floor(i / channels)) / (overlap / channels - 1)) / 2;
  bed[i] = (bedSource[bed.length + i] ?? 0) * (1 - fade) + (bed[i] ?? 0) * fade;
}

// A tiny taper keeps the decoded MP3 loop quiet at the seam even if the
// encoder changes the precise waveform at either end of the crop.
const seam = samples(0.005);
for (let i = 0; i < seam; i++) {
  const scale = Math.floor(i / channels) / (seam / channels - 1);
  bed[i] = (bed[i] ?? 0) * scale;
  const end = bed.length - seam + i;
  bed[end] = (bed[end] ?? 0) * (1 - scale);
}

function reaction(name: string, db: number) {
  const pcm = field(name);
  const attack = rate * 0.035;
  const release = rate * 0.62;
  for (let i = 0; i < pcm.length; i++) {
    const frame = Math.floor(i / channels);
    const last = pcm.length / channels - 1;
    pcm[i] = (pcm[i] ?? 0) * Math.min(1, frame / attack, (last - frame) / release);
  }
  return normalise(pcm, db);
}

const segments = {
  bed: normalise(bed, -22),
  gasp: reaction('gasp', -20),
  applause: reaction('applause', -18),
  cheer: reaction('cheer', -16),
  sting: decode(outputPath('stadium-sound.wav'), `atrim=duration=${stadium.sting.duration}`, [
    '-ss',
    String(stadium.sting.start),
  ]),
};

const parts: Buffer[] = [];
const cues: Record<string, { start: number; duration: number }> = {};
let offset = 0;
for (const [name, data] of Object.entries(segments)) {
  const duration = data.length / (rate * channels);
  cues[name] = { start: offset / (rate * channels), duration };
  parts.push(
    Buffer.from(data.buffer, data.byteOffset, data.byteLength),
    Buffer.alloc(samples(gap) * 4),
  );
  offset += data.length + samples(gap);
}

execFileSync(
  'ffmpeg',
  [
    '-v',
    'error',
    '-y',
    '-f',
    'f32le',
    '-ar',
    String(rate),
    '-ac',
    String(channels),
    '-i',
    'pipe:0',
    '-map_metadata',
    '-1',
    '-c:a',
    'libmp3lame',
    '-b:a',
    '56k',
    outputPath('stadium-crowd.mp3'),
  ],
  { input: Buffer.concat(parts) },
);
writeFileSync(audioPath('stadium-crowd.json'), `${JSON.stringify(cues, null, 2)}\n`);
