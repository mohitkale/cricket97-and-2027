import { join } from 'node:path';
import { Document, NodeIO, TextureInfo } from '@gltf-transform/core';
import { KHRMaterialsUnlit } from '@gltf-transform/extensions';
import sharp from 'sharp';
import { Color } from 'three';
import { PITCH } from '../../src/sim/units.ts';

type Point = [number, number, number];
type Share = [number, number];
type Face = [Point, Point, Point, Point];
const doc = new Document();
const buffer = doc.createBuffer();
const scene = doc.createScene('Alder Oval');
const unlit = doc.createExtension(KHRMaterialsUnlit);
const origin = PITCH.length / 2;
const point = (radius: number, angle: number, height: number): Point => [
  radius * Math.sin(angle),
  height,
  origin + radius * Math.cos(angle),
];

function batch() {
  return {
    points: [] as number[],
    colors: [] as number[],
    uv: [] as number[],
    faces: [] as number[],
  };
}

function quad(
  geometry: ReturnType<typeof batch>,
  points: Face,
  shade: string,
  [top, bottom]: Share = [0, 1],
) {
  const start = geometry.points.length / 3;
  geometry.points.push(...points.flat());
  const color = new Color(shade).toArray();
  for (const _point of points) geometry.colors.push(...color);
  geometry.uv.push(1, bottom, 0, bottom, 0, top, 1, top);
  geometry.faces.push(start, start + 1, start + 2, start, start + 2, start + 3);
}

function front(radius: number, left: number, right: number, base: number, top: number): Face {
  return [
    point(radius, left, base),
    point(radius, right, base),
    point(radius, right, top),
    point(radius, left, top),
  ];
}

function pixels(width: number, height: number, background: [number, number, number]) {
  const rgb = Buffer.alloc(width * height * 3);
  function rectangle(x: number, y: number, w: number, h: number, color: [number, number, number]) {
    for (let row = y; row < y + h; row++) {
      for (let col = x; col < x + w; col++) {
        const index = (row * width + col) * 3;
        rgb[index] = color[0];
        rgb[index + 1] = color[1];
        rgb[index + 2] = color[2];
      }
    }
  }
  rectangle(0, 0, width, height, background);
  return {
    rectangle,
    png: () =>
      sharp(rgb, { raw: { width, height, channels: 3 } })
        .png()
        .toBuffer(),
  };
}

const audience = pixels(128, 64, [49, 53, 58]);
const tops: [number, number, number][] = [
  [56, 123, 135],
  [183, 103, 73],
  [211, 157, 84],
  [225, 216, 179],
  [75, 92, 129],
];
const skin: [number, number, number][] = [
  [220, 170, 123],
  [157, 109, 75],
  [97, 66, 51],
];
for (let frame = 0; frame < 2; frame++) {
  for (let row = 0; row < 3; row++) {
    for (let seat = 0; seat < 21; seat++) {
      if ((seat + row * 2) % 9 === 0) continue;
      const x = seat * 6 + 1;
      const y = frame * 32 + row * 10 + 2 + ((seat * 3 + row) % 3);
      const top = tops[(seat * 7 + row) % tops.length] ?? tops[0]!;
      audience.rectangle(x + 1, y, 2, 2, skin[(seat + row) % skin.length] ?? skin[0]!);
      audience.rectangle(x, y + 2, 4, 4, top);
      if ((seat + row) % 5 === 0) audience.rectangle(x + 4, y + (frame ? 0 : 2), 1, 3, top);
    }
  }
}

const boards = pixels(128, 32, [24, 41, 59]);
const letters: Record<string, number[]> = {
  A: [14, 17, 17, 31, 17, 17, 17],
  D: [30, 17, 17, 17, 17, 17, 30],
  E: [31, 16, 16, 30, 16, 16, 31],
  I: [14, 4, 4, 4, 4, 4, 14],
  L: [16, 16, 16, 16, 16, 16, 31],
  O: [14, 17, 17, 17, 17, 17, 14],
  P: [30, 17, 17, 30, 16, 16, 16],
  R: [30, 17, 17, 30, 20, 18, 17],
  S: [15, 16, 16, 14, 1, 1, 30],
  W: [17, 17, 17, 21, 21, 27, 17],
};
for (const [index, name] of ['ALDER RADIO', 'WILLOW PRESS'].entries()) {
  const top = index * 16;
  boards.rectangle(0, top, 128, 16, index ? [132, 68, 50] : [24, 67, 81]);
  boards.rectangle(0, top + 13, 128, 2, [223, 172, 101]);
  const left = Math.floor((128 - name.length * 7) / 2);
  for (const [i, character] of Array.from(name).entries()) {
    for (const [row, bits] of (letters[character] ?? []).entries()) {
      for (let col = 0; col < 5; col++) {
        if (bits & (16 >> col))
          boards.rectangle(left + i * 7 + col, top + 4 + row, 1, 1, [251, 231, 186]);
      }
    }
  }
}

const terraces = batch();
const spectators = batch();
const signs = batch();
const segment = Math.PI / 18;
for (let span = 0; span < 36; span++) {
  const start = span * segment + 0.016;
  const end = (span + 1) * segment - 0.016;
  if (span % 9 !== 4 && span % 18 !== 0 && span % 18 !== 17) {
    for (let level = 0; level < 3; level++) {
      const radius = 68 + level * 2.2;
      const base = level * 0.78;
      const height = base + 0.78;
      quad(terraces, front(radius, start, end, base, height), '#827f73');
      quad(
        terraces,
        [
          point(radius, start, height),
          point(radius, end, height),
          point(radius + 2.2, end, height),
          point(radius + 2.2, start, height),
        ],
        '#b8ad90',
      );
    }
    quad(spectators, front(69, start, end, 0.92, 2.56), '#ffffff', [0.5 / 64, 31.5 / 64]);
  }
  const offset = span % 2 ? 0.5 : 0;
  quad(signs, front(64.7, start, end, 0.04, 0.88), '#ffffff', [offset + 0.02, offset + 0.47]);
}
for (const z of [origin - 67, origin + 67]) {
  quad(
    terraces,
    [
      [-9, 0.4, z],
      [9, 0.4, z],
      [9, 5.05, z],
      [-9, 5.05, z],
    ],
    '#e0d7b7',
  );
  quad(
    terraces,
    [
      [-9.4, 0, z],
      [9.4, 0, z],
      [9.4, 0.4, z],
      [-9.4, 0.4, z],
    ],
    '#36434a',
  );
}

async function add(name: string, geometry: ReturnType<typeof batch>, image?: Promise<Buffer>) {
  const material = doc
    .createMaterial(name)
    .setDoubleSided(true)
    .setExtension('KHR_materials_unlit', unlit.createUnlit());
  const accessor = (
    kind: 'VEC3' | 'VEC2' | 'SCALAR',
    data: Float32Array<ArrayBuffer> | Uint16Array<ArrayBuffer>,
  ) => doc.createAccessor().setType(kind).setArray(data).setBuffer(buffer);
  const mesh = doc
    .createPrimitive()
    .setAttribute('POSITION', accessor('VEC3', new Float32Array(geometry.points)))
    .setIndices(accessor('SCALAR', new Uint16Array(geometry.faces)))
    .setMaterial(material);
  if (image) {
    const texture = doc
      .createTexture(name)
      .setMimeType('image/png')
      .setImage(await image);
    material.setBaseColorTexture(texture);
    material
      .getBaseColorTextureInfo()
      ?.setMinFilter(TextureInfo.MinFilter.NEAREST ?? null)
      .setMagFilter(TextureInfo.MagFilter.NEAREST ?? null);
    mesh.setAttribute('TEXCOORD_0', accessor('VEC2', new Float32Array(geometry.uv)));
  } else {
    mesh.setAttribute('COLOR_0', accessor('VEC3', new Float32Array(geometry.colors)));
  }
  scene.addChild(doc.createNode(name).setMesh(doc.createMesh(name).addPrimitive(mesh)));
}

await add('alder-terraces', terraces);
await add('alder-crowd', spectators, audience.png());
await add('alder-boards', signs, boards.png());
await new NodeIO()
  .registerExtensions([KHRMaterialsUnlit])
  .write(join(import.meta.dirname, '../../assets/src/ground/alder-oval.glb'), doc);
