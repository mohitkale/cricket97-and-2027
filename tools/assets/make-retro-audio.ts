import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import lines from '../../assets/src/audio/1997.json' with { type: 'json' };
import effects from '../../assets/src/audio/cricket-fx.json' with { type: 'json' };

const rate = 16000;
const theme = { start: 4.6, duration: 2.4, volume: 0.28 };
const notes = [57, 60, 64, 67, 65, 64, 60, 62, 55, 59, 62, 65, 64, 62, 60, 57];
const effectsBytes = readFileSync(
  new URL('../../public/assets/audio/cricket-fx.wav', import.meta.url),
);
const arrangement = Buffer.alloc(Math.round((theme.start + theme.duration) * rate) * 2);
const frames = Math.round((effects.crowd.start + effects.crowd.duration) * rate);
for (let i = 0; i < frames; i += 2) {
  const offset = 44 + i * 4;
  const mono = (effectsBytes.readInt16LE(offset) + effectsBytes.readInt16LE(offset + 2)) / 2;
  const quantized = Math.round(mono / 256) * 256;
  arrangement.writeInt16LE(quantized, i * 2);
  arrangement.writeInt16LE(quantized, (i + 1) * 2);
}

const stepFrames = Math.round((theme.duration * rate) / notes.length);
const themeStart = Math.round(theme.start * rate);
for (const [step, pitch] of notes.entries()) {
  for (let i = 0; i < stepFrames; i++) {
    const beat = i / rate;
    const lead = note(pitch, beat);
    const bass = note(step < 8 ? 45 : 43, beat);
    const envelope = Math.min(1, beat * 115, (stepFrames / rate - beat) * 28);
    const frame = step * stepFrames + i;
    const fade = Math.min(1, (theme.duration - frame / rate) * 6);
    const sample = Math.round((lead * 0.55 + bass * 0.27) * envelope * fade * 32767);
    arrangement.writeInt16LE(sample, (themeStart + frame) * 2);
  }
}

function note(midi: number, time: number) {
  const phase = 440 * 2 ** ((midi - 69) / 12) * time;
  return phase % 1 < 0.33 ? 1 : -1;
}

const segments = [arrangement];
const speech: Record<string, { start: number; duration: number; volume: number }> = {};
const gap = Buffer.alloc(Math.round(rate * 0.16) * 2);
let samples = arrangement.length / 2;
for (const [kind, phrases] of Object.entries(lines)) {
  for (const [index, phrase] of phrases.entries()) {
    const wave = execFileSync('espeak-ng', [
      '--stdout',
      '-v',
      'en-gb',
      '-s',
      '165',
      '-p',
      '39',
      phrase,
    ]);
    const pcm = execFileSync(
      'ffmpeg',
      [
        '-loglevel',
        'error',
        '-i',
        'pipe:0',
        '-ac',
        '1',
        '-ar',
        String(rate),
        '-f',
        's16le',
        'pipe:1',
      ],
      { input: wave },
    );
    segments.push(gap, pcm);
    samples += gap.length / 2;
    speech[`${kind}/${index}`] = {
      start: samples / rate,
      duration: pcm.length / 2 / rate,
      volume: 0.62,
    };
    samples += pcm.length / 2;
  }
}

const directory = mkdtempSync(join(tmpdir(), 'cricket-retro-audio-'));
try {
  const output = join(directory, '1997.mp3');
  // A seekable output lets LAME write the priming and padding information.
  execFileSync(
    'ffmpeg',
    [
      '-loglevel',
      'error',
      '-f',
      's16le',
      '-ac',
      '1',
      '-ar',
      String(rate),
      '-i',
      'pipe:0',
      '-map_metadata',
      '-1',
      '-c:a',
      'libmp3lame',
      '-b:a',
      '16k',
      output,
    ],
    { input: Buffer.concat(segments) },
  );
  writeFileSync(
    new URL('../../public/assets/audio/1997.mp3', import.meta.url),
    readFileSync(output),
  );
  const clips = Object.entries(speech).map(
    ([id, cue]) => `    ${JSON.stringify(id)}: ${JSON.stringify(cue)}`,
  );
  const metadata = JSON.stringify({ ...effects, theme }, null, 2);
  writeFileSync(
    new URL('../../assets/src/audio/1997-cues.json', import.meta.url),
    `${metadata.slice(0, -2)},
  "speech": {
${clips.join(',\n')}
  }
}
`,
  );
} finally {
  rmSync(directory, { recursive: true, force: true });
}
