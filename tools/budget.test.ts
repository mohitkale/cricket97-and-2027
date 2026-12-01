import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { gzipSync } from 'node:zlib';
import type { Manifest } from 'vite';
import { expect, test } from 'vitest';
import { buildFiles, enforceSizeBudget, measureEdition } from './budget';

const manifest = {
  'index.html': { file: 'menu.js', imports: ['shared'] },
  'play/index.html': {
    file: 'play.js',
    imports: ['shared'],
    css: ['game.css'],
    assets: ['field.webp'],
    dynamicImports: ['optional'],
  },
  shared: { file: 'shared.js' },
  optional: { file: 'later.js', imports: ['shared'] },
  bench: { file: 'bench.js' },
} satisfies Manifest;

test('deduplicates shared dependencies and counts deferred edition code only in the JS total', () => {
  const entries = ['index.html', 'play/index.html'];
  expect(buildFiles(manifest, entries)).toEqual(
    new Set(['menu.js', 'play.js', 'shared.js', 'game.css', 'field.webp']),
  );
  expect(buildFiles(manifest, entries, true)).toEqual(
    new Set(['menu.js', 'play.js', 'shared.js', 'game.css', 'field.webp', 'later.js']),
  );
  expect(() => buildFiles(manifest, ['missing.html'])).toThrow('Missing entry');
});

test('checks the largest launch profile and fails independently for JavaScript and first-ball bytes', () => {
  const directory = mkdtempSync(join(tmpdir(), 'cricket-budget-'));
  try {
    const files = [
      'index.html',
      'play.html',
      'menu.js',
      'play.js',
      'shared.js',
      'later.js',
      'game.css',
    ];
    const source = 'const something = "A common bit of JavaScript";';
    const gz = gzipSync(source).byteLength;
    for (const file of files) writeFileSync(join(directory, file), source);
    writeFileSync(join(directory, 'field.webp'), Buffer.alloc(220));
    writeFileSync(join(directory, 'ball.glb'), Buffer.alloc(500));
    const entries = ['index.html', 'play.html'];
    const game = { ...manifest, 'play.html': manifest['play/index.html'] };
    const size = measureEdition(directory, game, entries, [
      { name: 'day', assets: ['field.webp'] },
      { name: 'night', assets: ['ball.glb', 'field.webp'] },
    ]);
    expect(size.javascript).toBe(4 * gz);
    expect(size.firstBall).toBe(6 * gz + 720);
    expect(size.profiles[0]?.bytes).toBe(6 * gz + 220);
    expect(() => enforceSizeBudget('Test', size, size)).not.toThrow();
    expect(() =>
      enforceSizeBudget('Test', size, { ...size, javascript: size.javascript - 1 }),
    ).toThrow('gzipped JavaScript');
    expect(() =>
      enforceSizeBudget('Test', size, { ...size, firstBall: size.firstBall - 1 }),
    ).toThrow('first-ball download');
  } finally {
    rmSync(directory, { recursive: true });
  }
});
