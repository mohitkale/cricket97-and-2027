// Fit CC0 MakeHuman sculpts, eye proxies and brow cards to the cricket head socket.
// Arguments: directory of hm08 base.obj and targets, unpacked CC0 system asset pack.
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { Document, NodeIO } from '@gltf-transform/core';
import { MeshoptSimplifier } from 'meshoptimizer';
import sharp from 'sharp';
import { BufferGeometry, Float32BufferAttribute, Vector3 } from 'three';

const [, , source, pack] = process.argv;
assert(source && pack, 'Pass the hm08 input directory and unpacked asset pack');
const read = (file: string) => readFileSync(file, 'utf8');
const doc = new Document();
const buffer = doc.createBuffer();
const scene = doc.createScene();
await MeshoptSimplifier.ready;

function readObj(file: string) {
  const points: Vector3[] = [],
    uv: number[][] = [],
    faces: { group: string; corners: number[][] }[] = [];
  let group = '';
  for (const line of read(file).split(/\r?\n/)) {
    const [tag, ...args] = line.trim().split(/\s+/);
    if (tag === 'v') points.push(new Vector3(...args.map(Number)));
    if (tag === 'vt') uv.push(args.map(Number));
    if (tag === 'g') group = args[0]!;
    if (tag === 'f')
      faces.push({ group, corners: args.map((s) => s.split('/').map((n) => Number(n) - 1)) });
  }
  return { points, uv, faces };
}
const base = readObj(join(source, 'base.obj'));
const sculpts = new Map<string, Map<number, Vector3>>();
for (const file of readdirSync(source).filter((f) => f.endsWith('.target'))) {
  const target = new Map<number, Vector3>();
  for (const line of read(join(source, file)).split(/\r?\n/)) {
    if (!/^\d/.test(line)) continue;
    const [i, x, y, z] = line.split(/\s+/).map(Number);
    target.set(i!, new Vector3(x, y, z));
  }
  sculpts.set(file.replace('.target', ''), target);
}
type Shape = [string, number][];
function deformed(shape: Shape) {
  const points = base.points.map((p) => p.clone());
  for (const [name, weight] of shape) {
    const sculpt = sculpts.get(name);
    assert(sculpt, 'Missing ' + name);
    for (const [i, delta] of sculpt) points[i]!.addScaledVector(delta, weight);
  }
  return points;
}

// Each recipe mixes whole authored heads, then selects local bone and cartilage sculpts.
// Percentages in each row sum to 100. No axis scaling is applied to anyone's face.
const recipes: [number, number, string, string, string][] = [
  [94, 4, 'head-square', 'nose-curve-convex', 'chin-prominent-incr'],
  [2, 96, 'head-round', 'nose-curve-concave', 'mouth-lowerlip-volume-incr'],
  [3, 2, 'head-diamond', 'nose-nostrils-width-incr', 'mouth-upperlip-volume-incr'],
  [72, 6, 'head-oval', 'nose-curve-concave', 'chin-width-decr'],
  [6, 61, 'head-square', 'nose-nostrils-width-incr', 'eyebrows-angle-up'],
  [33, 10, 'head-round', 'nose-curve-convex', 'chin-prominent-incr'],
  [58, 40, 'head-diamond', 'nose-curve-convex', 'mouth-lowerlip-volume-incr'],
  [4, 80, 'head-oval', 'nose-curve-convex', 'chin-prominent-incr'],
  [14, 4, 'head-square', 'nose-curve-concave', 'chin-width-decr'],
  [86, 12, 'head-round', 'nose-nostrils-width-incr', 'mouth-upperlip-volume-incr'],
  [24, 48, 'head-diamond', 'nose-curve-concave', 'eyebrows-angle-up'],
  [52, 2, 'head-oval', 'nose-curve-convex', 'mouth-lowerlip-volume-incr'],
  [3, 37, 'head-round', 'nose-nostrils-width-incr', 'chin-width-decr'],
];
// Paired orbit and cheek sculpts carry their eye proxies with the lids. These recipes
// deliberately vary the eye aperture, malar prominence and lower face independently.
const features = [
  ['eye-trans-out', 'cheek-volume-decr', 'chin-width-incr', 'nose-scale-depth-incr'],
  ['eye-corner2-up', 'cheek-volume-incr', 'chin-height-decr', 'mouth-scale-horiz-decr'],
  ['eye-height2-incr', 'cheek-bones-incr', 'chin-prognathism-incr', 'mouth-scale-horiz-incr'],
  ['eye-trans-in', 'cheek-volume-decr', 'chin-height-incr', 'nose-point-down'],
  ['eye-eyefold-convex', 'cheek-bones-incr', 'chin-width-incr', 'mouth-scale-horiz-incr'],
  ['eye-height2-decr', 'cheek-volume-incr', 'chin-height-decr', 'nose-point-up'],
  ['eye-height2-incr', 'cheek-volume-decr', 'chin-cleft-incr', 'eyebrows-trans-up'],
  ['eye-trans-out', 'cheek-bones-incr', 'chin-height-incr', 'nose-point-down'],
  ['eye-eyefold-concave', 'cheek-volume-incr', 'chin-width-incr', 'mouth-scale-horiz-decr'],
  ['eye-trans-in', 'cheek-volume-incr', 'chin-height-decr', 'eyebrows-angle-down'],
  ['eye-corner2-up', 'cheek-volume-decr', 'chin-prognathism-incr', 'nose-point-up'],
  ['eye-height2-decr', 'cheek-bones-incr', 'chin-height-incr', 'mouth-scale-horiz-incr'],
  ['eye-trans-out', 'cheek-volume-incr', 'chin-cleft-incr', 'nose-scale-depth-decr'],
] as const;
const expressions: Record<string, Shape> = {
  Smile: [['mouth-angles-up', 1]],
  HalfSmile: [['mouth-angles-up', 1]],
  Appeal: [
    ['mouth-angles-down', 0.75],
    ['eyebrows-trans-up', 0.65],
  ],
  Brow: [['eyebrows-trans-down', 0.85]],
  BrowLift: [['eyebrows-angle-up', 1]],
  LipPress: [
    ['mouth-upperlip-height-decr', 0.85],
    ['mouth-angles-down', 0.35],
  ],
};
const eyeIds = [
  ...new Set(
    base.faces
      .filter((f) => f.group.endsWith('-eye') && f.group.startsWith('joint-'))
      .flatMap((f) => f.corners.map((c) => c[0]!)),
  ),
];
function proxy(path: string) {
  const obj = readObj(join(pack!, path + '.obj'));
  const bindings = read(join(pack!, path + '.mhclo'))
    .split(/\nverts 0\s*\n/)[1]!
    .trim()
    .split(/\r?\n/)
    .slice(0, obj.points.length)
    .map((l) => l.trim().split(/\s+/).map(Number));
  return { obj, bindings };
}
const eye = proxy('eyes/low-poly/low-poly'),
  brow = proxy('eyebrows/eyebrow001/eyebrow001');
const skinFaces = base.faces.filter(
  (f) =>
    f.group === 'body' &&
    f.corners.every(([i]) => base.points[i!]!.y >= 5.3 && Math.abs(base.points[i!]!.x) < 1.05),
);
const vertices: { part: number; id: number }[] = [],
  indices: number[] = [],
  uvs: number[] = [];
for (const [part, obj] of [base, eye.obj].entries()) {
  const lookup = new Map<string, number>();
  for (const face of part === 0 ? skinFaces : obj.faces) {
    const corners = face.corners.map(([id, tex]) => {
      const key = id + '/' + tex;
      const cached = lookup.get(key);
      if (cached !== undefined) return cached;
      const index = vertices.length,
        [u, v] = obj.uv[tex!]!;
      vertices.push({ part, id: id! });
      lookup.set(key, index);
      // The left 384 px contain the full-size face island. The right strip contains
      // the small remaining UV islands, eyes and brows, each with its own gutter.
      const x = u!,
        y = 1 - v!;
      const main = part === 0 && x >= 0.625 && y >= 0.125 && y <= 0.875;
      const top = part === 1 ? 192 : 0;
      uvs.push(
        main ? (x - 0.625) * 2 : (386 + x * 124) / 512,
        main ? (y - 0.125) / 0.75 : (top + 2 + y * 124) / 768,
      );
      return index;
    });
    for (let j = 1; j < corners.length - 1; j++)
      indices.push(corners[0]!, corners[j]!, corners[j + 1]!);
  }
}
function project(points: Vector3[]) {
  const centre = eyeIds
    .reduce((v, i) => v.add(points[i]!), new Vector3())
    .multiplyScalar(1 / eyeIds.length);
  return vertices.map(({ part, id }) => {
    let p: Vector3;
    if (part === 0) p = points[id]!.clone();
    else p = points[eye.bindings[id]![0]!]!.clone();
    const fitted = p
      .sub(centre)
      .multiplyScalar(0.1)
      .add(new Vector3(0, 0.127, 0.079));
    // Tuck the lower neck under the kit, even as the head turns above the collar.
    const neck = Math.max(0, Math.min(1, (0.027 - fitted.y) / 0.055));
    fitted.x *= 1 - 0.52 * neck;
    fitted.z = fitted.z * (1 - 0.62 * neck) - 0.022 * neck;
    return fitted;
  });
}
const flatten = (points: Vector3[]) => new Float32Array(points.flatMap((p) => p.toArray()));
function attr(values: Float32Array, type: 'VEC2' | 'VEC3') {
  return doc.createAccessor().setBuffer(buffer).setType(type).setArray(new Float32Array(values));
}
const basePose = project(base.points);
// Preserve planes that move when the neutral head is replaced, especially lids and lips.
const references = ['asian-female-young', 'african-male-young', 'caucasian-male-young'].map(
  (name) => project(deformed([[name, 1]])),
);
const metric = Float32Array.from(
  basePose.flatMap((p, i) =>
    references.flatMap((ref) => ref[i]!.clone().sub(p).multiplyScalar(4).toArray()),
  ),
);
const [reduced] = MeshoptSimplifier.simplifyWithAttributes(
  new Uint32Array(indices),
  flatten(basePose),
  3,
  metric,
  9,
  Array(9).fill(0.7),
  null,
  12300,
  0.08,
  ['Regularize'],
);
const kept = [...new Set(reduced)];
const remap = new Map(kept.map((id, index) => [id, index]));
const idx = doc
  .createAccessor()
  .setBuffer(buffer)
  .setType('SCALAR')
  .setArray(Uint16Array.from(reduced, (i) => remap.get(i)!));
const uv = attr(Float32Array.from(kept.flatMap((i) => uvs.slice(i * 2, i * 2 + 2))), 'VEC2');
function normals(p: Float32Array) {
  const geom = new BufferGeometry();
  geom.setIndex(indices);
  geom.setAttribute('position', new Float32BufferAttribute(p, 3));
  geom.computeVertexNormals();
  const sourceNormals = geom.getAttribute('normal');
  return flatten(kept.map((i) => new Vector3().fromBufferAttribute(sourceNormals, i)));
}
// Bake the authored brow hair onto its skin UVs. This avoids opaque card edges or
// z-fighting as the brow ridge changes shape, and keeps brow movement on the skin.
async function browOverlay() {
  const coords = new Map<number, number[]>();
  for (const { corners } of skinFaces)
    for (const [id, tex] of corners) coords.set(id!, base.uv[tex!]!);
  const corners = brow.bindings.map((binding) =>
    [0, 1].map((axis) =>
      binding.slice(0, 3).reduce((a, id, k) => a + coords.get(id)![axis]! * binding[k + 3]!, 0),
    ),
  );
  const { data, info } = await sharp(join(pack!, 'eyebrows/eyebrow001/eyebrow001.png'))
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });
  const rgba = Buffer.alloc(1024 * 1024 * 4);
  for (const face of brow.obj.faces)
    for (let j = 1; j < face.corners.length - 1; j++) {
      const tri = [face.corners[0]!, face.corners[j]!, face.corners[j + 1]!];
      const pts = tri.map(([id]) => {
        const [u, v] = corners[id!]!;
        return [u! * 1024, (1 - v!) * 1024] as const;
      });
      const [a, b, c] = pts as [(typeof pts)[number], (typeof pts)[number], (typeof pts)[number]];
      const signed = (x: number, y: number, p: typeof a, q: typeof a) =>
        (p[0] - x) * (q[1] - y) - (q[0] - x) * (p[1] - y);
      const area = signed(a[0], a[1], b, c);
      if (Math.abs(area) < 0.0001) continue;
      for (let y = Math.floor(Math.min(a[1], b[1], c[1])); y <= Math.max(a[1], b[1], c[1]); y++)
        for (let x = Math.floor(Math.min(a[0], b[0], c[0])); x <= Math.max(a[0], b[0], c[0]); x++) {
          const w = [
            signed(x + 0.5, y + 0.5, b, c) / area,
            signed(x + 0.5, y + 0.5, c, a) / area,
            signed(x + 0.5, y + 0.5, a, b) / area,
          ];
          if (w.some((n) => n < 0)) continue;
          const uv = [0, 1].map((axis) =>
            tri.reduce((sum, corner, k) => sum + w[k]! * brow.obj.uv[corner[1]!]![axis]!, 0),
          );
          const at =
            4 *
            (Math.min(info.width - 1, Math.max(0, Math.round(uv[0]! * (info.width - 1)))) +
              info.width *
                Math.min(
                  info.height - 1,
                  Math.max(0, Math.round((1 - uv[1]!) * (info.height - 1))),
                ));
          const out = 4 * (x + 1024 * y);
          rgba[out] = data[at]! + 13;
          rgba[out + 1] = data[at + 1]! + 9;
          rgba[out + 2] = data[at + 2]! + 6;
          rgba[out + 3] = Math.round(data[at + 3]! * 0.83);
        }
    }
  return sharp(rgba, { raw: { width: 1024, height: 1024, channels: 4 } })
    .png()
    .toBuffer();
}
const brows = await browOverlay();
const genders = ['male', 'female'] as const;
const families = ['caucasian', 'asian', 'african'] as const;
for (const gender of genders) {
  const fullPoses = recipes.map(([a, b, head, nose, detail], index) => {
    const weights = [a, b, 100 - a - b];
    const shape: Shape = families.map((name, i) => [
      name + '-' + gender + '-young',
      weights[i]! / 100,
    ]);
    shape.push([head, 0.86], [nose, 0.85], [detail, 0.85]);
    const [orbit, cheek, jaw, feature] = features[index]!;
    for (const side of ['l-', 'r-']) shape.push([side + orbit, 0.78], [side + cheek, 0.88]);
    shape.push([jaw, 0.88], [feature, 0.76]);
    return project(deformed(shape));
  });
  const positions = fullPoses.map((pose) => flatten(kept.map((i) => pose[i]!)));

  const p0 = positions[0]!,
    n0 = normals(flatten(fullPoses[0]!));
  const prim = doc
    .createPrimitive()
    .setAttribute('POSITION', attr(p0, 'VEC3'))
    .setAttribute('NORMAL', attr(n0, 'VEC3'))
    .setAttribute('TEXCOORD_0', uv)
    .setIndices(idx);
  // Red and green carry separate cheek and moustache coverage. Blue limits tint to skin.
  const feather = (v: number, a: number, b: number) => Math.max(0, Math.min(1, (v - a) / (b - a)));
  const coverage = kept.flatMap((i) => {
    if (vertices[i]!.part !== 0) return [0, 0, 0];
    const { x, y, z } = basePose[i]!,
      side = Math.abs(x);
    const chin =
      (1 - feather(y, 0.059 + side * 0.45, 0.072 + side * 0.45)) *
      feather(z, 0.01, 0.065) *
      feather(y, -0.005, 0.023);
    const lip = Math.hypot(x / 0.031, (y - 0.065) / 0.009);
    const moustache =
      1 - feather(Math.hypot(x / 0.034, (y - 0.078 + side * 0.11) / 0.007), 0.6, 1.1);
    return [chin * feather(lip, 0.8, 1.28), moustache, 1];
  });
  prim.setAttribute('COLOR_0', attr(Float32Array.from(coverage), 'VEC3'));
  const names: string[] = [];
  function target(name: string, delta: Float32Array) {
    const shape = doc.createPrimitiveTarget(name).setAttribute('POSITION', attr(delta, 'VEC3'));

    names.push(name);
    prim.addTarget(shape);
  }

  for (const [i, pos] of positions.entries())
    if (i > 0)
      target(
        'Identity' + i,
        pos.map((n, j) => n - p0[j]!),
      );
  for (const [name, shape] of Object.entries(expressions)) {
    const expr = project(deformed(shape));
    const offset = kept.map((i) =>
      expr[i]!.sub(basePose[i]!).multiplyScalar(
        name === 'HalfSmile' && basePose[i]!.x < 0 ? 0.12 : 1,
      ),
    );
    target(name, flatten(offset));
  }
  // Tighten only the covered scalp behind the hairline; eyes, brow and jaw stay put.
  const scalp = kept.map((i) => {
    const { x, y, z } = basePose[i]!;
    const hairline = 0.154 + 0.029 * feather(z, 0.0, 0.1) - 0.065 * (1 - feather(z, -0.075, 0.035));
    const t = feather(y, hairline, hairline + 0.043);
    return new Vector3(-x * 0.13 * t, -0.014 * t, -z * 0.14 * t);
  });
  target('ScalpFit', flatten(scalp));
  const tiles = [];
  for (const [index, family] of families.entries()) {
    const folder = join(
      pack!,
      'skins',
      (family === 'asian' ? 'middleage_' : 'young_') + family + '_' + gender,
    );
    const image = join(folder, readdirSync(folder).find((f) => f.endsWith('.png'))!);
    const face = await sharp(image)
      .resize(1024, 1024)
      .composite([{ input: brows }])
      .png()
      .toBuffer();
    const patch = (file: string) => sharp(file).resize(124, 124).png().toBuffer();
    const atlas = await sharp({
      create: {
        width: 512,
        height: 768,
        channels: 4,
        background: { r: 133, g: 95, b: 76, alpha: 0 },
      },
    })
      .composite([
        {
          input: await sharp(face)
            .extract({ left: 640, top: 128, width: 384, height: 768 })
            .toBuffer(),
          left: 0,
          top: 0,
        },
        { input: await patch(image), left: 386, top: 2 },
        {
          input: await patch(
            join(pack!, 'eyes/materials/' + ['brownlight', 'brown', 'brown'][index] + '_eye.png'),
          ),
          left: 386,
          top: 194,
        },
      ])
      .png()
      .toBuffer();
    tiles.push({ input: atlas, left: index * 512, top: 0 });
  }
  const combined = await sharp({
    create: { width: 1536, height: 768, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } },
  })
    .composite(tiles)
    .png()
    .toBuffer();
  const tex = doc.createTexture().setMimeType('image/png').setImage(combined);
  const mat = doc
    .createMaterial()
    .setBaseColorTexture(tex)
    .setMetallicFactor(0)
    .setRoughnessFactor(0.76)
    .setAlphaMode('MASK')
    .setAlphaCutoff(0.18);
  const name = gender + 'Head';
  const mesh = doc
    .createMesh(name)
    .setExtras({ targetNames: names })
    .setWeights(names.map(() => 0))
    .addPrimitive(prim.setMaterial(mat));
  scene.addChild(doc.createNode(name).setMesh(mesh));
  const [midIndices] = MeshoptSimplifier.simplify(
    Uint32Array.from(idx.getArray()!),
    p0,
    3,
    1680,
    0.08,
    ['Permissive'],
  );
  const mid = prim
    .clone()
    .setIndices(
      doc
        .createAccessor()
        .setBuffer(buffer)
        .setType('SCALAR')
        .setArray(Uint16Array.from(midIndices)),
    );
  scene.addChild(
    doc.createNode(name + 'Mid').setMesh(
      doc
        .createMesh(name + 'Mid')
        .setWeights(names.map(() => 0))
        .addPrimitive(mid),
    ),
  );
}
await new NodeIO().write('assets/src/characters/2027-heads.glb', doc);
