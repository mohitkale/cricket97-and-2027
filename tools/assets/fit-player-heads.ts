// Fit CC0 MakeHuman sculpts, eye proxies and brow cards to the cricket head socket.
// Arguments: directory of hm08 base.obj and targets, unpacked CC0 system asset pack.
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { Document, NodeIO } from '@gltf-transform/core';
import { MeshoptSimplifier } from 'meshoptimizer';
import sharp from 'sharp';
import { BufferGeometry, Float32BufferAttribute, MathUtils, Vector3 } from 'three';

const [, , source, pack] = process.argv;
const close = process.argv.includes('--close');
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
// The same per-shirt landmarks used by the body rig also deform the fitted
// portrait. These are static shapes, baked into the face once on kit change.
const landmarks: Record<string, Shape> = {
  IdentityJawline: [
    ['chin-width-incr', 0.95],
    ['chin-prominent-incr', 0.48],
  ],
  IdentityCheekbones: [
    ['l-cheek-bones-incr', 0.82],
    ['r-cheek-bones-incr', 0.82],
  ],
  IdentityEyeSpacing: [
    ['l-eye-trans-out', 1.05],
    ['r-eye-trans-out', 1.05],
  ],
  IdentityNoseBridge: [
    ['nose-scale-depth-incr', 1.05],
    ['nose-curve-convex', 0.65],
  ],
  IdentityMouthWidth: [['mouth-scale-horiz-incr', 1.35]],
};
// CC0 hm08 expression units, including the lid and cheek motion of a smile.
// Blend the two sides independently for a quieter acknowledgement.
const expressions: Record<string, Shape> = {
  Smile: [
    ['mouth-corner-puller', 0.48],
    ['mouth-upward-retraction', 0.48],
    ['mouth-scale-horiz-incr', 0.55],
    ['mouth-laugh-lines-in', 0.45],
    ['mouth-open', 0.059],
    ['eye-left-slit', 0.41],
    ['eye-right-slit', 0.38],
  ],
  HalfSmile: [
    ['mouth-corner-puller', 0.64],
    ['mouth-upward-retraction', 0.22],
    ['eye-left-slit', 0.2],
    ['eye-right-slit', 0.2],
  ],
  Appeal: [
    ['mouth-open', 0.48],
    ['mouth-scale-horiz-incr', 0.32],
    ['eyebrows-trans-up', 0.55],
  ],
  Brow: [
    ['eyebrows-trans-down', 0.53],
    ['eye-left-slit', 0.26],
    ['eye-right-slit', 0.26],
  ],
  BrowLift: [
    ['eyebrows-left-inner-up', 0.68],
    ['eyebrows-right-inner-up', 0.68],
  ],
  LipPress: [
    ['mouth-compression', 0.29],
    ['mouth-depression', 0.36],
  ],
  Blink: [
    ['eye-left-closure', 1],
    ['eye-right-closure', 1],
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
const eye = proxy('eyes/high-poly/high-poly'),
  teeth = proxy('teeth/teeth_base/teeth_base');
// The high-resolution proxy has a clear corneal shell on its own UV
// island. The opaque skin atlas would turn it black. Keep the curved
// iris and sclera and let the eye material supply the wet reflection.
eye.obj.faces = eye.obj.faces.filter(
  ({ corners }) =>
    !corners.every(([, id]) => {
      const [u, v] = eye.obj.uv[id!]!;
      return u! > 0.87 && v! < 0.13;
    }),
);
const lashes = 'eyelashes/eyelashes01/eyelashes01';
const proxies = [eye, teeth];
if (close) {
  const lid = proxy(lashes);
  // Only the two rows at the upper lash roots survive at match resolution.
  // Each half of the hm08 card has 125 vertices, with roots before tips.
  lid.obj.faces = lid.obj.faces.filter(({ corners }) =>
    corners.every(([id]) => id! % 125 < 67 && lid.obj.points[id!]!.y > 7.27),
  );
  proxies.push(lid);
}
// Only the front teeth can be seen through the lips. Reduce the dental mesh
// separately, otherwise its fine enamel takes triangles away from the eyelids.
const front = teeth.obj.faces.filter((f) =>
  f.corners.every(([id]) => teeth.obj.points[id!]!.z > 1.13),
);
const [enamel] = MeshoptSimplifier.simplify(
  Uint32Array.from(
    front.flatMap(({ corners: c }) =>
      c.slice(2).flatMap((v, i) => [c[0]![0]!, c[i + 1]![0]!, v[0]!]),
    ),
  ),
  Float32Array.from(teeth.obj.points.flatMap((p) => p.toArray())),
  3,
  close ? 960 : 450,
  0.3,
  ['Permissive'],
);
const toothUV = new Map(front.flatMap((f) => f.corners.map(([v, t]) => [v!, t!] as const)));
teeth.obj.faces = Array.from({ length: enamel.length / 3 }, (_, i) => ({
  group: 'teeth',
  corners: Array.from(enamel.slice(3 * i, 3 * i + 3), (id) => [id, toothUV.get(id)!]),
}));
const skinFaces = base.faces.filter(
  (f) =>
    f.group === 'body' &&
    f.corners.every(([i]) => base.points[i!]!.y >= 5.3 && Math.abs(base.points[i!]!.x) < 1.05),
);
const vertices: { part: number; id: number }[] = [],
  indices: number[] = [],
  uvs: number[] = [];
for (const [part, obj] of [base, ...proxies.map((p) => p.obj)].entries()) {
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
      // the small remaining UV islands, eyes and teeth, each with its own gutter.
      const x = u!,
        y = 1 - v!;
      const main = part === 0 && x >= 0.625 && y >= 0.125 && y <= 0.875;
      const top = part * 168;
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
    else {
      const bind = proxies[part - 1]!.bindings[id]!;
      p = points[bind[0]!]!.clone();
      if (bind.length > 1) {
        p.multiplyScalar(bind[3]!);
        for (let i = 1; i < 3; i++) p.addScaledVector(points[bind[i]!]!, bind[i + 3]!);
        p.add(new Vector3().fromArray(bind, 6));
      }
    }
    const fitted = p
      .sub(centre)
      .multiplyScalar(0.1)
      .add(new Vector3(0, 0.127, 0.079));
    // The jaw-opening target moves only the lower dental helpers. Seat
    // those behind and below the incisors rather than through the upper gum.
    if (part === 2) {
      const lower = sculpts.get('mouth-open')!.has(teeth.bindings[id]![0]!);
      fitted.y -= lower ? 0.0055 : 0.0045;
      fitted.z += lower ? -0.003 : 0.001;
    }
    // The rigid portrait meets the moving shirt 13 mm below the head socket.
    // Keep the nape and throat full at the seam, tucking only the hidden skirt
    // into the jersey. Fade the extra width under the jaw before the cheeks.
    const neck = Math.max(0, Math.min(1, (0.027 - fitted.y) / 0.055));
    const collar = MathUtils.smoothstep(fitted.y, -0.031, -0.006);
    const throat = collar * (1 - MathUtils.smoothstep(fitted.y, -0.011, 0.041));
    fitted.x *= (1 - 0.52 * neck) * (1 + 0.32 * throat);
    fitted.z = fitted.z * (1 - 0.62 * neck) - 0.022 * neck;
    const jaw = MathUtils.smoothstep(fitted.z, 0.017, 0.096);
    fitted.z += (fitted.z + 0.046) * 0.76 * neck * collar * (1 - jaw);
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
  // Protect the iris and moving upper and lower lid margins in the close LOD.
  Uint8Array.from(basePose, ({ x, y, z }) =>
    Number(Math.abs(Math.abs(x) - 0.032) < 0.017 && Math.abs(y - 0.127) < 0.005 && z > 0.086),
  ),
  close ? 27000 : 15300,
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
// Approximate short-range ambient occlusion once at export. Each nearby
// triangle subtends a disc. Only mutually facing surfaces reduce skylight.
// The same measurement follows the cheek, nostril and lip through each morph.
function visibility(points: Vector3[], ns: Float32Array) {
  const discs: { center: Vector3; normal: Vector3; area: number }[] = [];
  for (let i = 0; i < indices.length; i += 3) {
    // The lash cards are mostly transparent. Don't bake their solid silhouette onto the lids.
    if (vertices[indices[i]!]!.part === 3) continue;
    const a = points[indices[i]!]!,
      b = points[indices[i + 1]!]!,
      c = points[indices[i + 2]!]!;
    const center = a
      .clone()
      .add(b)
      .add(c)
      .multiplyScalar(1 / 3);
    const normal = b.clone().sub(a).cross(c.clone().sub(a));
    const area = normal.length() / (2 * Math.PI);
    if (area > 1e-10) discs.push({ center, normal: normal.normalize(), area });
  }
  const axis = new Vector3(),
    ray = new Vector3();
  return kept.map((id, i) => {
    const p = points[id]!;
    if (vertices[id]!.part !== 0 || p.y < 0.012 || p.z < 0.004) return 1;
    axis.fromArray(ns, 3 * i);
    let blocked = 0;
    for (const disc of discs) {
      ray.subVectors(disc.center, p);
      const d = ray.lengthSq();
      if (d > 0.0016 || d < 1e-8) continue;
      const incoming = axis.dot(ray),
        outgoing = -disc.normal.dot(ray);
      if (incoming > 0 && outgoing > 0)
        blocked += (incoming * outgoing * disc.area * (1 - d / 0.0016)) / (d * (d + disc.area));
    }
    return Math.max(0.39, Math.exp(-1.35 * blocked));
  });
}

// Bake the authored brow hair onto its skin UVs. This avoids opaque card edges or
// z-fighting as the brow ridge changes shape, and keeps brow movement on the skin.
async function browOverlay(style: string) {
  const brow = proxy('eyebrows/' + style + '/' + style);
  const coords = new Map<number, number[]>();
  for (const { corners } of skinFaces)
    for (const [id, tex] of corners) coords.set(id!, base.uv[tex!]!);
  const corners = brow.bindings.map((binding) =>
    [0, 1].map((axis) =>
      binding.slice(0, 3).reduce((a, id, k) => a + coords.get(id)![axis]! * binding[k + 3]!, 0),
    ),
  );
  const { data, info } = await sharp(join(pack!, 'eyebrows', style, style + '.png'))
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });
  const rgba = Buffer.alloc(2048 * 2048 * 4);
  for (const face of brow.obj.faces)
    for (let j = 1; j < face.corners.length - 1; j++) {
      const tri = [face.corners[0]!, face.corners[j]!, face.corners[j + 1]!];
      const pts = tri.map(([id]) => {
        const [u, v] = corners[id!]!;
        return [u! * 2048, (1 - v!) * 2048] as const;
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
          const out = 4 * (x + 2048 * y);
          rgba[out] = data[at]! + 13;
          rgba[out + 1] = data[at + 1]! + 9;
          rgba[out + 2] = data[at + 2]! + 6;
          rgba[out + 3] = Math.round(data[at + 3]! * 0.96);
        }
    }
  return sharp(rgba, { raw: { width: 2048, height: 2048, channels: 4 } })
    .png()
    .toBuffer();
}
// Tone down the red cast in the eye textures. Keep the sclera in soft
// shadow and a tiny catchlight on the cornea at game resolution.
async function iris(file: string) {
  const size = 248;
  const pixels = await sharp(file)
    .resize(size, size)
    .removeAlpha()
    .modulate({ saturation: 0.44 })
    .raw()
    .toBuffer();
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      const dx = (x - size * (x < size / 2 ? 0.292 : 0.707)) / 2;
      const dy = (y - size * (x < size / 2 ? 0.711 : 0.298)) / 2;
      const r = Math.hypot(dx, dy);
      const glint = Math.max(0, 1 - Math.hypot(dx + 4, dy + 4) / 4.1);
      const light = (r < 14 ? 1.14 : 0.94) * Math.max(0.62, Math.min(1, 0.9 + dy * 0.016));
      for (let k = 0; k < 3; k++) {
        const i = 3 * (x + y * size) + k;
        pixels[i] = Math.min(255, pixels[i]! * light + glint * 254);
      }
    }
  return sharp(pixels, { raw: { width: size, height: size, channels: 3 } })
    .png()
    .toBuffer();
}
const genders = ['male', 'female'] as const;
const families = ['caucasian', 'asian', 'african'] as const;
// The hm08 skin variants share UVs. Transfer only the fine reflectance detail
// from the more textured faces. Preserve each skin's own colour and the
// landmarks around eyes and mouth. No extra texture sample during a match.
function skin(name: string) {
  const folder = join(pack!, 'skins', name);
  return join(folder, readdirSync(folder).find((f) => f.endsWith('.png'))!);
}
async function complexion(image: string, detail: string) {
  const area = { left: 1512, top: 828, width: 512, height: 464 };
  const raw = { width: area.width, height: area.height, channels: 3 as const };
  const crop = (path: string) => sharp(path).resize(2048, 2048).extract(area);
  const pixels = await crop(image).removeAlpha().raw().toBuffer();
  const relief = await crop(detail).greyscale().raw().toBuffer();
  const blur = async (data: Buffer) =>
    sharp(data, { raw: { ...raw, channels: 1 } })
      .blur(7)
      .greyscale()
      .raw()
      .toBuffer();
  const broad = await blur(relief);
  const original = await crop(image).greyscale().raw().toBuffer();
  const soft = await blur(original);
  for (let i = 0; i < relief.length; i++) {
    const x = (i % area.width) - 256,
      y = Math.floor(i / area.width) - 232;
    const weight = 1 - MathUtils.smoothstep(Math.hypot(x / 255, y / 231), 0.64, 1);
    const micro = MathUtils.clamp(relief[i]! - broad[i]!, -20, 20);
    const delta = MathUtils.clamp(original[i]! - soft[i]!, -14, 14);
    const texture = (close ? 0.002 : 0.001) * (0.4 + 0.6 * MathUtils.smoothstep(x, -135, -52));
    const gain = 1 + weight * (micro * texture + delta * 0.0023);
    for (let k = 3 * i; k < 3 * i + 3; k++)
      pixels[k] = Math.min(255, Math.round(pixels[k]! * gain));
  }
  return { input: pixels, raw, left: area.left, top: area.top };
}
for (const gender of genders) {
  const fullPoses = recipes.map(([a, b, head, nose, detail], index) => {
    const weights = [a, b, 100 - a - b];
    const shape: Shape = families.map((name, i) => [
      name + '-' + gender + '-young',
      weights[i]! / 100,
    ]);
    shape.push(
      [head, head === 'head-diamond' ? 0.4 : gender === 'female' ? 0.47 : 0.64],
      [nose, 0.67],
      [detail, detail === 'eyebrows-angle-up' ? 0.18 : 0.49],
    );
    // Relax the neutral mouth, supporting the corners instead of a permanent frown.
    shape.push(
      ['mouth-corner-puller', 0.16],
      ['eyebrows-left-inner-up', 0.025],
      ['eyebrows-right-inner-up', 0.015],
      ['mouth-dimples-in', 0.1],
      ['eyebrows-trans-up', 0.04],
      ['mouth-laugh-lines-in', 0.23],
      ['mouth-cupidsbow-incr', 0.2],
      ['chin-width-decr', 0.16],
      ['head-age-incr', 0.08 + 0.055 * (index % 5)],
      ['head-fat-decr', 0.19 + 0.07 * (index % 4)],
      ['eyebrows-left-up', index % 2 ? 0.19 : -0.11],
      ['eyebrows-right-up', index % 2 ? -0.04 : 0.13],
      ['mouth-open', -0.066],
      ['mouth-scale-horiz-incr', 0.46],
    );
    if (gender === 'female')
      shape.push(
        ['chin-width-decr', 0.36],
        ['head-oval', 0.3],
        ['chin-prognathism-incr', -0.14],
        ['mouth-upperlip-volume-incr', 0.16],
        ['eyebrows-left-inner-up', 0.07],
        ['eyebrows-right-inner-up', 0.065],
        ['eyebrows-angle-up', 0.04],
      );
    const [orbit, cheek, jaw, feature] = features[index]!;
    for (const side of ['l-', 'r-'])
      shape.push(
        [side + orbit, 0.63],
        [side + cheek, 0.57],
        [side + 'eye-bag-incr', 0.27],
        [side + 'eye-scale-incr', 0.23],
      );
    shape.push([jaw, 0.6], [feature, 0.63]);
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
  const light = visibility(fullPoses[0]!, n0);
  const coverage = kept.flatMap((i, v) => {
    if (vertices[i]!.part !== 0) return [0, 0, 0];
    const { x, y, z } = basePose[i]!,
      side = Math.abs(x);
    const chin =
      (1 - feather(y, 0.059 + side * 0.62, 0.074 + side * 0.74)) *
      feather(z, 0.01, 0.065) *
      feather(y, -0.005, 0.023);
    const lip = Math.hypot(x / 0.029, (y - 0.063) / 0.009);
    const moustache =
      1 - feather(Math.hypot(x / 0.036, (y - 0.076 + side * 0.16) / 0.008), 0.53, 1.25);
    // Shade the lid rim, nostrils, oral cavity and under the jaw without a
    // second texture fetch. Blue is zero for eyes and teeth, nonzero for skin.
    const rim = Math.hypot((side - 0.033) / 0.017, (y - 0.126) / 0.007);
    const lid = (1 - feather(rim, 0.67, 1.49)) * feather(z, 0.063, 0.083);
    const inside = (1 - feather(lip, 0.55, 0.95)) * (1 - feather(z, 0.096, 0.106));
    const under = 1 - feather(y, 0.01, 0.037);
    const nostril = 1 - feather(Math.hypot((side - 0.01) / 0.008, (y - 0.084) / 0.004), 0.33, 1.38);
    const shade = Math.max(
      0.32,
      1 - lid * 0.58 - under * 0.3 - inside * 0.34 - nostril * 0.56 * feather(z, 0.08, 0.1),
    );
    return [chin * feather(lip, 0.92, 1.31), moustache, shade * light[v]!];
  });
  prim.setAttribute('COLOR_0', attr(Float32Array.from(coverage), 'VEC3'));
  const names: string[] = [];
  // Moving lips and eyelids need moving normals. Bake lighting deltas only
  // for expressions in the streamed close mesh, sharing the static zero.
  const restNormals = close ? attr(new Float32Array(n0.length), 'VEC3') : undefined;
  function target(name: string, delta: Float32Array, offsets?: Vector3[]) {
    const shape = doc.createPrimitiveTarget(name).setAttribute('POSITION', attr(delta, 'VEC3'));

    if (restNormals) {
      let change = restNormals;
      if (offsets && name in expressions) {
        const surface = normals(flatten(fullPoses[0]!.map((v, i) => v.clone().add(offsets[i]!))));
        change = attr(
          surface.map((n, i) => n - n0[i]!),
          'VEC3',
        );
      }
      shape.setAttribute('NORMAL', change);
    }
    names.push(name);
    prim.addTarget(shape);
  }

  for (const [i, pos] of positions.entries())
    if (i > 0)
      target(
        'Identity' + i,
        pos.map((n, j) => n - p0[j]!),
      );
  for (const [name, shape] of Object.entries({ ...landmarks, ...expressions })) {
    const expr = project(deformed(shape));
    const offset = expr.map((v, i) =>
      v
        .sub(basePose[i]!)
        .multiplyScalar(
          name === 'HalfSmile' ? 0.54 + 0.46 * feather(basePose[i]!.x, -0.014, 0.018) : 1,
        ),
    );
    target(name, flatten(kept.map((i) => offset[i]!)), offset);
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
    const image = skin((family === 'asian' ? 'middleage_' : 'young_') + family + '_' + gender);
    const styles =
      gender === 'female'
        ? ['eyebrow010', 'eyebrow009', 'eyebrow001']
        : ['eyebrow012', 'eyebrow009', 'eyebrow001'];
    const brows = await browOverlay(styles[index]!);
    const colour = sharp(image).resize(2048, 2048);
    const face = await colour
      .composite([await complexion(image, skin('old_' + family + '_' + gender)), { input: brows }])
      .png()
      .toBuffer();
    const atlas = await sharp({
      create: {
        width: 1024,
        height: 1536,
        channels: 4,
        background: { r: 133, g: 95, b: 76, alpha: 0 },
      },
    })
      .composite([
        {
          input: await sharp(face)
            .extract({ left: 1280, top: 256, width: 768, height: 1536 })
            .toBuffer(),
          left: 0,
          top: 0,
        },
        { input: await sharp(image).resize(248, 248).png().toBuffer(), left: 772, top: 4 },
        {
          input: await iris(
            join(pack!, 'eyes/materials/' + ['brownlight', 'brown', 'brown'][index] + '_eye.png'),
          ),
          left: 772,
          top: 340,
        },
        {
          // Extend the enamel into the transparent UV gutter to prevent
          // dark gaps between the front teeth when the atlas is minified.
          input: await sharp(join(pack!, 'teeth/teeth_base/teeth.png'))
            .resize(248, 248)
            .flatten({ background: '#b1a49a' })
            .modulate({ brightness: 1.08, saturation: 0.62 })
            .png()
            .toBuffer(),
          left: 772,
          top: 676,
        },
        ...(close
          ? [
              {
                input: await sharp(join(pack!, lashes + '.png'))
                  .resize(248, 248)
                  .linear([1, 1, 1, 0.78], [95, 68, 47, 0])
                  .png()
                  .toBuffer(),
                left: 772,
                top: 1012,
              },
            ]
          : []),
      ])
      .png()
      .toBuffer();
    tiles.push({ input: atlas, left: index * 1024, top: 0 });
  }
  const combined = await sharp({
    create: { width: 3072, height: 1536, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } },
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
  // Only the close level is streamed. Mid-field players keep the startup mesh.
  if (close) continue;
  // Preserve the sides and nape at the socket through the field-camera
  // simplification. A single collapsed edge here can pinch the neck in profile.
  const atSocket = Uint8Array.from(kept, (_, i) =>
    Number(Math.abs(p0[3 * i + 1]!) < 0.004 && p0[3 * i + 2]! < 0.005),
  );
  const [midIndices] = MeshoptSimplifier.simplifyWithAttributes(
    Uint32Array.from(idx.getArray()!),
    p0,
    3,
    p0,
    3,
    [0, 0, 0],
    atSocket,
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
await new NodeIO().write(
  'assets/src/characters/2027-' + (close ? 'portraits' : 'heads') + '.glb',
  doc,
);
