/**
 * Builds every glTF under assets/src/ into a compressed .glb under public/assets/,
 * keeping the folder layout. Node only: no Blender, no external command-line tools.
 *
 *   npm run assets            build everything
 *   npm run assets -- ball    build sources whose path contains "ball"
 */
import { mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join, relative, sep } from 'node:path';
import { gzipSync } from 'node:zlib';
import { Logger, NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { dedup, meshopt, prune, resample, textureCompress, weld } from '@gltf-transform/functions';
import { MeshoptDecoder, MeshoptEncoder } from 'meshoptimizer';
import sharp from 'sharp';
import { HDRLoader } from 'three/addons/loaders/HDRLoader.js';
import { FIRST_BALL_GROUND } from '../../src/render/first-ball-assets.ts';
import { mapSkyRows } from '../../src/render/sky-rows.ts';
import { finishArms, finishHair, transferRelease } from './finish-players.ts';

const ROOT = join(import.meta.dirname, '../..');
const SRC = join(ROOT, 'assets/src');
const OUT = join(ROOT, 'public/assets');
/** Longest texture edge shipped. Phone tier budget; raise per asset only with a reason. */
const MAX_TEXTURE = 1024;

function sources(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true })
    .flatMap((entry) => {
      const path = join(dir, entry.name);
      if (entry.isDirectory()) return sources(path);
      return /\.(glb|gltf)$/.test(entry.name) ? [path] : [];
    })
    .sort();
}

await MeshoptEncoder.ready;
await MeshoptDecoder.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({
  'meshopt.encoder': MeshoptEncoder,
  'meshopt.decoder': MeshoptDecoder,
});

const filter = process.argv[2];
const kB = (bytes: number) => `${(bytes / 1024).toFixed(1)} kB`;
let built = 0;

for (const source of sources(SRC)) {
  const name = relative(SRC, source).split(sep).join('/');
  if (filter && !name.includes(filter)) continue;
  const target = join(OUT, name.replace(/\.(glb|gltf)$/, '.glb'));

  const doc = await io.read(source);
  doc.setLogger(new Logger(Logger.Verbosity.WARN));
  const portrait = /^characters\/2027-(male|female)-fit\.glb$/.test(name);
  if (portrait) finishArms(doc, name.endsWith('/2027-male-fit.glb'));
  if (name === 'clips/over-officials.glb')
    transferRelease(doc, await io.read(join(SRC, 'clips/ual2-throw.glb')));
  if (name === 'characters/2027-hairstyles.glb') finishHair(doc);
  // These takes key unit scale on every bone. The shared rig already has
  // unit scale. Keep any authored variation above export noise.
  const library = /^clips\/ual[12]-candidates\.glb$/.test(name);
  if (
    library ||
    /^clips\/(ual1-fielding|ual1-idle|ual2-throw|batting-stance|batting-leave)\.glb$/.test(name)
  ) {
    for (const clip of doc.getRoot().listAnimations()) {
      // Keep the two extracted clips identical to their lab counterparts.
      if (library && !['Idle_Loop', 'OverhandThrow'].includes(clip.getName())) continue;
      for (const channel of clip.listChannels()) {
        if (channel.getTargetPath() !== 'scale') continue;
        const sampler = channel.getSampler()!;
        const keys = sampler.getOutput()!.getArray()!;
        if (!keys.every((v) => Math.abs(v - 1) < 1e-6)) continue;
        channel.dispose();
        if (!clip.listChannels().some((item) => item.getSampler() === sampler)) sampler.dispose();
      }
    }
  }
  await doc.transform(
    dedup(),
    // Keep nodes marked with extras: sockets (docs/skeleton.md) are empty nodes under bones.
    // Venue screens have no baked maps. The scoreboard and LED textures arrive at runtime.
    prune({ keepExtras: true, keepAttributes: name.startsWith('ground/venue-') }),
    weld(),
    resample(),
    textureCompress({
      encoder: sharp,
      targetFormat: 'webp',
      resize:
        name === 'characters/2027-portraits.glb'
          ? [3072, 1536]
          : portrait
            ? [768, 768]
            : name === 'characters/2027-heads.glb'
              ? [2304, 1152]
              : [MAX_TEXTURE, MAX_TEXTURE],
      quality: name === 'characters/2027-portraits.glb' ? 92 : portrait ? 73 : 80,
    }),
    meshopt({
      encoder: MeshoptEncoder,
      level: name.startsWith('ground/venue-') ? 'high' : 'medium',
      ...(name === 'characters/2027-heads.glb' ? { quantizePosition: 11 } : {}),
    }),
  );
  mkdirSync(dirname(target), { recursive: true });
  await io.write(target, doc);

  const triangles = doc
    .getRoot()
    .listMeshes()
    .flatMap((mesh) => mesh.listPrimitives())
    .reduce((sum, primitive) => sum + (primitive.getIndices()?.getCount() ?? 0) / 3, 0);
  console.log(
    `${name}: ${kB(statSync(source).size)} -> ${kB(statSync(target).size)}, ${triangles} triangles`,
  );
  built++;
}

// Pre-decode the existing 1K panoramas without reducing precision or exposure.
for (const light of ['day', 'dusk', 'night'] as const) {
  const name = FIRST_BALL_GROUND.skies[light];
  if (filter && !name.includes(filter)) continue;
  const bytes = readFileSync(join(SRC, name));
  const { data, width, height } = new HDRLoader().parse(Uint8Array.from(bytes).buffer);
  if (!(data instanceof Uint16Array) || width !== 1024 || height !== 512)
    throw new Error('Expected a 1K half-float sky');
  mapSkyRows(data, width, height, light);
  const packed = gzipSync(data, { level: 9 });
  if (packed.length >= bytes.length) throw new Error('Sky exceeds the fallback budget');
  mkdirSync(dirname(join(OUT, name)), { recursive: true });
  writeFileSync(join(OUT, name.replace(/\.hdr$/, '.bin')), packed);
  console.log(name, bytes.length, '->', packed.length);
  built++;
}

if (built === 0) {
  console.error(filter ? `no source matches "${filter}"` : 'no sources under assets/src/');
  process.exit(1);
}
