import { readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { gzipSync } from 'node:zlib';
import type { Manifest } from 'vite';
import { LIGHT_CONDITIONS, VENUES, type VenueKey } from '../src/game/venues.ts';
import { firstBallAssets, retroFirstBallAssets } from '../src/render/first-ball-assets.ts';
import { OFFLINE_STARTUP } from './offline.ts';

export const BUDGETS = {
  '1997': { javascript: 350_000, firstBall: 3_000_000 },
  '2027': { javascript: 350_000, firstBall: 8_000_000 },
} as const;

type Sizes = { javascript: number; firstBall: number };

export function buildFiles(manifest: Manifest, entries: readonly string[], dynamic = false) {
  const files = new Set<string>();
  const visited = new Set<string>();
  function visit(key: string) {
    if (visited.has(key)) return;
    visited.add(key);
    const chunk = manifest[key];
    if (!chunk) throw new Error(`Missing entry in the Vite manifest: ${key}`);
    for (const file of [chunk.file, ...(chunk.css ?? []), ...(chunk.assets ?? [])]) files.add(file);
    for (const dependency of chunk.imports ?? []) visit(dependency);
    if (dynamic) for (const dependency of chunk.dynamicImports ?? []) visit(dependency);
  }
  for (const entry of entries) visit(entry);
  return files;
}

function transferSizes(directory: string) {
  const cached = new Map<string, number>();
  return (files: Iterable<string>) => {
    let total = 0;
    for (const file of new Set(files)) {
      let bytes = cached.get(file);
      if (bytes === undefined) {
        const path = join(directory, file);
        bytes = /\.(?:js|css|html)$/.test(file)
          ? gzipSync(readFileSync(path)).byteLength
          : statSync(path).size;
        cached.set(file, bytes);
      }
      total += bytes;
    }
    return total;
  };
}

export function measureEdition(
  directory: string,
  manifest: Manifest,
  entries: readonly string[],
  startupProfiles: readonly { name: string; assets: readonly string[] }[],
  bootstrap: readonly string[] = [],
) {
  const size = transferSizes(directory);
  const javascript = size(
    [...buildFiles(manifest, entries, true), ...bootstrap].filter((file) => file.endsWith('.js')),
  );
  const startupFiles = new Set([...entries, ...buildFiles(manifest, entries), ...bootstrap]);
  const profiles = startupProfiles.map(({ name, assets }) => ({
    name,
    bytes: size([...startupFiles, ...assets]),
  }));
  return {
    javascript,
    firstBall: Math.max(0, ...profiles.map(({ bytes }) => bytes)),
    profiles,
  };
}

export function enforceSizeBudget(edition: string, measured: Sizes, budget: Sizes) {
  const failures = (['javascript', 'firstBall'] as const).flatMap((key) =>
    measured[key] > budget[key]
      ? [
          `${key === 'javascript' ? 'gzipped JavaScript' : 'first-ball download'}: ${measured[key]} B exceeds ${budget[key]} B`,
        ]
      : [],
  );
  if (failures.length) throw new Error(`${edition} size budget exceeded: ${failures.join('; ')}`);
}

if (import.meta.main) {
  const directory = process.argv[2] ?? 'dist';
  const manifest = JSON.parse(
    readFileSync(join(directory, '.vite/manifest.json'), 'utf8'),
  ) as Manifest;
  const profiles = (Object.keys(VENUES) as VenueKey[]).flatMap((venue) =>
    LIGHT_CONDITIONS.map((light) => ({
      name: `${venue} / ${light}`,
      assets: firstBallAssets(venue, light).map((file) => `assets/${file}`),
    })),
  );
  const edition = measureEdition(
    directory,
    manifest,
    ['index.html', 'play/index.html'],
    profiles,
    OFFLINE_STARTUP,
  );
  console.log(`2027 gzipped JavaScript: ${edition.javascript} / ${BUDGETS['2027'].javascript} B`);
  console.table(edition.profiles.map(({ name, bytes }) => ({ venue: name, bytes })));
  console.log(`2027 first-ball peak: ${edition.firstBall} / ${BUDGETS['2027'].firstBall} B`);
  const retro = measureEdition(
    directory,
    manifest,
    ['index.html', 'play/index.html'],
    [{ name: '1997', assets: retroFirstBallAssets().map((file) => `assets/${file}`) }],
    OFFLINE_STARTUP,
  );
  console.log(`1997 gzipped JavaScript: ${retro.javascript} / ${BUDGETS['1997'].javascript} B`);
  console.log(`1997 first-ball download: ${retro.firstBall} / ${BUDGETS['1997'].firstBall} B`);
  enforceSizeBudget('1997', retro, BUDGETS['1997']);
  enforceSizeBudget('2027', edition, BUDGETS['2027']);
}
