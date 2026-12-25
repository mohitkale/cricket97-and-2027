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
const bedSource = normalise(field('bed'), -26);
const spectators = normalise(
  decode(audioPath('grandstand.flac'), 'highpass=f=110,lowpass=f=9200'),
  -22,
);
for (let i = 0; i < bedSource.length; i++) bedSource[i]! += spectators[i % spectators.length]!;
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

function terrace(start: number, duration: number, db: number) {
  const filter = `atrim=start=${start}:duration=${duration},asetpts=PTS-STARTPTS,highpass=f=135,lowpass=f=7600,afade=t=in:d=0.035,afade=t=out:st=${duration - 0.4}:d=0.4`;
  return normalise(decode(audioPath('terrace.flac'), filter), db);
}

// Separate keeper and close-field takes. Offset the entries and shorten
// the calls so the end of the appeal leaves room for the umpire's decision.
const appeal = new Float32Array(samples(2.28));
for (const [file, start, lag, tempo, pan] of [
  ['keeper', 0.12, 0, 1.24, -0.12],
  ['close-field', 3.06, 0.044, 1.31, 0.28],
  ['keeper', 9.17, 0.094, 1.29, 0.69],
  ['close-field', 0.12, 0.13, 1.35, -0.62],
  ['keeper', 15.12, 0.19, 1.23, -0.41],
] as const) {
  const take = normalise(
    decode(
      audioPath(file + '.flac'),
      `atrim=start=${start}:duration=2.58,asetpts=PTS-STARTPTS,highpass=f=155,atempo=${tempo},afade=t=out:st=1.87:d=0.17`,
    ),
    -16,
  );
  const offset = samples(lag);
  for (let i = 0; i < take.length && i + offset < appeal.length; i++)
    appeal[i + offset]! += take[i]! * (1 + (i % 2 ? pan : -pan)) * (lag ? 0.65 : 1);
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
  roar: terrace(0.36, 5.56, -18),
  whistle: terrace(6.39, 3.12, -19),
  ropeClaps: terrace(12.07, 2.47, -17),
  ropeCheer: terrace(15.19, 3.81, -17),
  appeal: normalise(appeal, -13.5),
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
// Small standalone fallback for matches where the crowd bed hasn't decoded.
execFileSync('ffmpeg', [
  '-v',
  'error',
  '-y',
  '-ss',
  String(cues.appeal!.start),
  '-i',
  outputPath('stadium-crowd.mp3'),
  '-t',
  String(cues.appeal!.duration),
  '-c:a',
  'copy',
  outputPath('team-appeal.mp3'),
]);
writeFileSync(audioPath('stadium-crowd.json'), `${JSON.stringify(cues, null, 2)}\n`);

// Each three-second slot has a silent guard interval. Balance quiet calls
// in that interval without moving the delivery markers in match-calls.ts.
const trim = [1, 3, 3, 5, 5, 3, 4, 5, 7, 5, 6, 6, 5, 7, 3, 6]
  .map((gain, i) => `volume=${gain}dB:enable='gte(t,${3 * i})*lt(t,${3 * i + 3})'`)
  .join(',');
execFileSync('ffmpeg', [
  '-v',
  'error',
  '-y',
  '-i',
  audioPath('match-calls.flac'),
  '-af',
  `highpass=f=80,acompressor=threshold=0.18:ratio=2.5:attack=6:release=120:makeup=1.5,${trim},alimiter=limit=0.83:level=false:latency=true`,
  '-map_metadata',
  '-1',
  '-c:a',
  'libmp3lame',
  '-b:a',
  '48k',
  outputPath('match-calls.mp3'),
]);

execFileSync('ffmpeg', [
  '-v',
  'error',
  '-y',
  '-i',
  audioPath('lead-calls.flac'),
  '-af',
  'highpass=f=80,acompressor=threshold=0.16:ratio=2.5:attack=6:release=120:makeup=2.4,alimiter=limit=0.83:level=false:latency=true',
  '-map_metadata',
  '-1',
  '-b:a',
  '48k',
  outputPath('lead-calls.mp3'),
]);
