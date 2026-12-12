import { spawnSync } from 'node:child_process';
import { mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import transitions from '../../assets/src/audio/2027-voices-match.json' with { type: 'json' };
import names from '../../assets/src/audio/broadcast-names.json' with { type: 'json' };
import script from '../../assets/src/audio/broadcast-script.json' with { type: 'json' };
import { firstNameForVoice, playerVoiceKey } from '../../src/audio/broadcast-voices.ts';
import { T20_SQUADS } from '../../src/game/t20-rosters.ts';

const model = process.argv[2];
const args = process.argv.slice(3);
const piper = args.find((arg) => !arg.startsWith('--')) ?? 'piper';
const appendTransitions = args.includes('--append-transitions');
const onlyTransitions = appendTransitions || args.includes('--transitions');
const source = fileURLToPath(new URL('../../assets/src/audio/', import.meta.url));
const output = fileURLToPath(new URL('../../public/assets/audio/', import.meta.url));

function readIndexes(indexes: readonly string[]) {
  return Object.assign(
    {},
    ...indexes.map((file) => JSON.parse(readFileSync(join(source, file), 'utf8'))),
  );
}

function publishIndex() {
  const indexes = readdirSync(source)
    .filter((file) => /^2027-voices-(?:match-)?\d\d\.json$/.test(file))
    .sort();
  const bank = readIndexes(indexes);
  const rows = Object.entries(bank).map(
    ([id, clip]) => `  ${JSON.stringify(id)}: ${JSON.stringify(clip)}`,
  );
  writeFileSync(join(output, '2027-voices-match.json'), `{\n${rows.join(',\n')}\n}\n`);
}

if (model === '--index-only') {
  publishIndex();
  process.exit(0);
}
if (!model)
  throw new Error(
    'Usage: node tools/assets/make-broadcast-voices.ts <voice.onnx> [piper] [--transitions|--append-transitions]',
  );
const config = JSON.parse(readFileSync(`${model}.json`, 'utf8')) as {
  audio: { sample_rate: number };
  speaker_id_map: Record<string, number>;
};
const rate = config.audio.sample_rate;
const roles = ['lead', 'analyst'] as const;
type Role = (typeof roles)[number];
const profiles: Record<Role, { speaker: string; length: string }> = {
  lead: { speaker: 'p226', length: '0.92' },
  analyst: { speaker: 'p225', length: '0.97' },
};
// Piper phoneme overrides avoid English readings like "hi" for Hari.
// Keep the original spelling in captions and lookup keys.
const pronunciation = new Map([
  ['Dinesh', 'dɪnˈeɪʃ'],
  ['Hari', 'hˈʌɹiː'],
  ['Jigar', 'dʒˈɪɡəɹ'],
  ['Madhav', 'mˈɑːdəv'],
  ['Murli', 'mˈʊəlˌiː'],
  ['Nandu', 'nˈʌnduː'],
  ['Raghu', 'ɹˈʌɡuː'],
  ['Suraj', 'sˈuːɹədʒ'],
  ['Vinay', 'vɪnˈaɪ'],
]);
const items: { id: string; role: Role; spoken: string; text: string }[] = [];
const existingSprites = appendTransitions
  ? readdirSync(source)
      .filter((file) => /^2027-voices-match-\d\d\.json$/.test(file))
      .sort()
  : [];
const existing = readIndexes(existingSprites);
const spriteStart = Number(existingSprites.at(-1)?.match(/(\d\d)\.json$/)?.[1] ?? -1) + 1;
if (onlyTransitions) {
  for (const [id, text] of Object.entries(transitions))
    if (!Object.hasOwn(existing, `transition/${id}`))
      items.push({ id: `transition/${id}`, role: 'lead', spoken: text, text });
  const aliases = new Set(
    [
      ...names,
      ...Object.values(T20_SQUADS).flatMap(({ male, female }) =>
        [...male, ...female].map(([name]) => name),
      ),
    ]
      .map(firstNameForVoice)
      .filter(Boolean),
  );
  for (const role of roles) {
    for (const name of [...aliases].sort()) {
      const id = playerVoiceKey(role, name);
      if (Object.hasOwn(existing, id)) continue;
      items.push({
        id,
        role,
        spoken: pronunciation.has(name) ? `[[${pronunciation.get(name)}.]]` : `${name}.`,
        text: name,
      });
    }
  }
}
if (!onlyTransitions) {
  for (const [kind, voices] of Object.entries(script)) {
    let index = 0;
    for (const role of roles) {
      const [openings = [], continuations = []] = voices[role];
      for (const opening of openings) {
        for (const continuation of continuations) {
          const spoken = `${opening} ${continuation}`;
          const player = kind === 'extra' || kind === 'dot' ? 'bowler' : 'batter';
          const text = index % 11 === 0 ? `{${player}}. ${spoken}` : spoken;
          items.push({ id: `${kind}/${index}`, role, spoken, text });
          index++;
        }
      }
    }
  }
}

const temp = mkdtempSync(join(tmpdir(), 'cricket-voices-'));
const raw = new Map<string, Buffer>();
const command = (program: string, args: string[], input: string | Buffer) => {
  const run = spawnSync(program, args, { input, stdio: ['pipe', 'inherit', 'inherit'] });
  if (run.status !== 0) throw run.error ?? new Error(`${program} failed`);
};
try {
  for (const role of roles) {
    const selected = items.filter((line) => line.role === role);
    if (!selected.length) continue;
    const { speaker, length } = profiles[role];
    const folder = join(temp, role);
    command(
      piper,
      [
        '--model',
        model,
        '--speaker',
        String(config.speaker_id_map[speaker]),
        '--output-dir',
        folder,
        '--length-scale',
        length,
        '--noise-scale',
        '0.28',
        '--noise-w-scale',
        '0.35',
        '--volume',
        '0.82',
      ],
      `${selected.map(({ spoken }) => spoken).join('\n')}\n`,
    );
    const rendered = readdirSync(folder).sort();
    if (rendered.length !== selected.length) throw new Error(`Missing ${role} clips`);
    for (const [index, item] of selected.entries()) {
      const file = rendered[index];
      if (!file) throw new Error(`Missing ${item.id}`);
      const wave = readFileSync(join(folder, file));
      if (wave.readUInt32LE(24) !== rate || wave.toString('ascii', 36, 40) !== 'data')
        throw new Error(`Unexpected audio format for ${item.id}`);
      raw.set(item.id, wave.subarray(44));
    }
  }
  const silence = Buffer.alloc(Math.floor(rate * 0.12) * 2);
  const batch = onlyTransitions ? 56 : 16;
  for (let first = 0; first < items.length; first += batch) {
    const name = `2027-voices-${onlyTransitions ? 'match-' : ''}${String(spriteStart + first / batch).padStart(2, '0')}`;
    const file = `${name}.mp3`;
    const frames: Buffer[] = [];
    const entries: string[] = [];
    let bytes = 0;
    for (const { id, role, text } of items.slice(first, first + batch)) {
      const pcm = raw.get(id);
      if (!pcm?.length) throw new Error(`Missing ${id}`);
      const offset = Number((bytes / (2 * rate)).toFixed(5));
      const duration = Number((pcm.length / (2 * rate)).toFixed(5));
      entries.push(
        `  ${JSON.stringify(id)}: ${JSON.stringify({ file, offset, duration, voice: role, text })}`,
      );
      frames.push(pcm, silence);
      bytes += pcm.length + silence.length;
    }
    command(
      'ffmpeg',
      [
        '-nostdin',
        '-loglevel',
        'error',
        '-y',
        '-f',
        's16le',
        '-ar',
        String(rate),
        '-ac',
        '1',
        '-i',
        'pipe:0',
        '-codec:a',
        'libmp3lame',
        '-b:a',
        '40k',
        join(output, file),
      ],
      Buffer.concat(frames),
    );
    writeFileSync(join(source, `${name}.json`), `{\n${entries.join(',\n')}\n}\n`);
  }
  publishIndex();
} finally {
  rmSync(temp, { recursive: true, force: true });
}
