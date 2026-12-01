import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import appeal from '../../assets/src/audio/player-appeal.json' with { type: 'json' };

const [model, piper = 'piper'] = process.argv.slice(2);
if (!model) throw new Error('Pass the VCTK medium ONNX model');
const config = JSON.parse(readFileSync(`${model}.json`, 'utf8'));
const voice = spawnSync(
  piper,
  [
    '--model',
    model,
    '--speaker',
    String(config.speaker_id_map[appeal.speaker]),
    '--length-scale',
    String(appeal.lengthScale),
    '--volume',
    String(appeal.volume),
    '--output-raw',
  ],
  { input: `${appeal.text}\n`, maxBuffer: 1024 * 1024 },
);
if (voice.status !== 0) throw new Error(voice.stderr.toString());
const encoded = spawnSync(
  'ffmpeg',
  [
    '-hide_banner',
    '-loglevel',
    'error',
    '-y',
    '-f',
    's16le',
    '-ar',
    String(config.audio.sample_rate),
    '-ac',
    '1',
    '-i',
    'pipe:0',
    '-af',
    'highpass=f=100,acompressor=threshold=0.10:ratio=2',
    '-b:a',
    '56k',
    'public/assets/audio/player-appeal.mp3',
  ],
  { input: voice.stdout },
);
if (encoded.status !== 0) throw new Error(encoded.stderr.toString());
