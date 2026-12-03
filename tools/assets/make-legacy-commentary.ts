import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import commentary from '../../assets/src/audio/legacy-commentary.json' with { type: 'json' };

// Use the same generic offline voice as the 1997 audio sprite.
for (const [line, name] of Object.entries(commentary)) {
  const speech = execFileSync('espeak-ng', [
    '--stdout',
    '-v',
    'en-gb',
    '-s',
    '165',
    '-p',
    '39',
    line,
  ]);
  const output = fileURLToPath(new URL(`../../public/legacy/audio/${name}.mp3`, import.meta.url));
  execFileSync(
    'ffmpeg',
    [
      '-hide_banner',
      '-loglevel',
      'error',
      '-y',
      '-i',
      'pipe:0',
      '-ac',
      '1',
      '-ar',
      '22050',
      '-map_metadata',
      '-1',
      '-c:a',
      'libmp3lame',
      '-b:a',
      '32k',
      output,
    ],
    { input: speech },
  );
}
