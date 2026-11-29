/** Author the original practice pavilion and field markings as one glTF source. */
import { join } from 'node:path';
import { Document, NodeIO } from '@gltf-transform/core';
import { Vector3 } from 'three';
import { GROUND } from '../../src/sim/agents/field.ts';
import { PITCH } from '../../src/sim/units.ts';

type Point = [number, number, number];
type Batch = { positions: number[]; normals: number[]; indices: number[] };
const materials = {
  apron: [0.11, 0.29, 0.11],
  concrete: [0.36, 0.39, 0.42],
  shadow: [0.035, 0.072, 0.086],
  teal: [0.028, 0.29, 0.34],
  blue: [0.035, 0.12, 0.32],
  gold: [0.78, 0.35, 0.052],
  roof: [0.78, 0.81, 0.76],
  white: [0.93, 0.94, 0.82],
  rope: [0.77, 0.12, 0.045],
} as const;
type Surface = keyof typeof materials;
const batches = new Map<Surface, Batch>();
const TAU = Math.PI * 2;
const centre = GROUND.centre.z;
const polar = (radius: number, angle: number, y: number): Point => [
  radius * Math.sin(angle),
  y,
  centre + radius * Math.cos(angle),
];

function quad(material: Surface, a: Point, b: Point, c: Point, d: Point) {
  let batch = batches.get(material);
  if (!batch) {
    batch = { positions: [], normals: [], indices: [] };
    batches.set(material, batch);
  }
  const first = batch.positions.length / 3;
  const normal = new Vector3()
    .fromArray(b)
    .sub(new Vector3().fromArray(a))
    .cross(new Vector3().fromArray(c).sub(new Vector3().fromArray(a)))
    .normalize()
    .toArray();
  for (const point of [a, b, c, d]) {
    batch.positions.push(...point);
    batch.normals.push(...normal);
  }
  batch.indices.push(first, first + 1, first + 2, first, first + 2, first + 3);
}

function rim(
  material: Surface,
  a: number,
  b: number,
  r0: number,
  y0: number,
  r1: number,
  y1: number,
) {
  quad(material, polar(r0, a, y0), polar(r0, b, y0), polar(r1, b, y1), polar(r1, a, y1));
}

// The playing surface and scoring boundary meet at the rope. The apron leads to the stands.
for (let segment = 0; segment < 160; segment++) {
  const a = (TAU * segment) / 160;
  const b = (TAU * (segment + 1)) / 160;
  const r = GROUND.boundaryRadius;
  const colour = segment % 8 < 5 ? 'white' : 'rope';
  rim('apron', a, b, r - 1, -0.005, 72, -0.005);
  rim(colour, a, b, r - 0.105, 0.019, r, 0.14);
  rim(colour, a, b, r, 0.14, r + 0.105, 0.019);
}

// The 30-yard line is two semicircles joined by tangents parallel to the pitch.
function dot(x: number, z: number) {
  const y = 0.012;
  quad(
    'white',
    [x - 0.17, y, z - 0.17],
    [x - 0.17, y, z + 0.17],
    [x + 0.17, y, z + 0.17],
    [x + 0.17, y, z - 0.17],
  );
}
const circle = GROUND.circleRadius;
for (const end of [0, PITCH.length]) {
  const outward = end === 0 ? -1 : 1;
  for (let step = 0; step <= 46; step++) {
    const angle = (step * Math.PI) / 46;
    dot(circle * Math.cos(angle), end + outward * circle * Math.sin(angle));
  }
}
for (let step = 1; step < 11; step++)
  for (const side of [-1, 1]) dot(side * circle, (PITCH.length * step) / 11);

// Curved terraces are broken by entrance aisles, with a separate upper gallery and roof.
for (let bay = 0; bay < 16; bay++) {
  const a = (TAU * bay) / 16 + 0.029;
  const b = (TAU * (bay + 1)) / 16 - 0.029;
  for (let section = 0; section < 7; section++) {
    const start = a + ((b - a) * section) / 7;
    const end = a + ((b - a) * (section + 1)) / 7;
    rim('shadow', start, end, 71, 0, 71, 1.08);
    rim('gold', start, end, 70.98, 1.08, 70.98, 1.43);
    for (let row = 0; row < 10; row++) {
      const upper = row >= 6;
      const r = 71 + 1.12 * row + (upper ? 2.5 : 0);
      const rise = 1.42 + row * 0.57 + (upper ? 1.3 : 0);
      rim('concrete', start, end, r, rise, r + 1.12, rise);
      rim('shadow', start, end, r + 1.12, rise, r + 1.12, rise + 0.57);
      for (let seat = 0; seat < 5; seat++) {
        const from = start + ((end - start) * (seat + 0.12)) / 5;
        const to = start + ((end - start) * (seat + 0.84)) / 5;
        const accent = (bay * 5 + row * 7 + seat * 3 + section) % 23;
        const paint = accent < 3 ? 'gold' : accent < 6 ? 'roof' : upper ? 'blue' : 'teal';
        rim(paint, from, to, r + 0.42, rise + 0.055, r + 0.87, rise + 0.055);
        rim(paint, from, to, r + 0.87, rise + 0.055, r + 0.98, rise + 0.37);
      }
    }
    rim('roof', start, end, 77.69, 4.85, 77.69, 5.07);
    rim('blue', start, end, 83.79, 8.3, 83.79, 10.4);
    rim('roof', start, end, 76.8, 12.4, 82.3, 13.7);
    rim('roof', start, end, 82.3, 13.7, 85.2, 12.3);
    rim('shadow', start, end, 76.8, 12.18, 76.8, 12.4);
  }
  for (const column of [a + 0.01, b - 0.024]) {
    rim('roof', column, column + 0.014, 83.9, 4.9, 83.9, 13.1);
    rim('concrete', column, column + 0.014, 71, 0, 71, 4.4);
  }
}

const doc = new Document();
const buffer = doc.createBuffer();
const scene = doc.createScene('practice-arena');
const mesh = doc.createMesh('Practice arena and markings');
for (const [surface, { positions, normals, indices }] of batches) {
  const material = doc
    .createMaterial(surface)
    .setBaseColorFactor([...materials[surface], 1])
    .setRoughnessFactor(0.93)
    .setMetallicFactor(0)
    .setDoubleSided(true);
  mesh.addPrimitive(
    doc
      .createPrimitive()
      .setMaterial(material)
      .setAttribute(
        'POSITION',
        doc
          .createAccessor()
          .setType('VEC3')
          .setArray(Float32Array.from(positions))
          .setBuffer(buffer),
      )
      .setAttribute(
        'NORMAL',
        doc.createAccessor().setType('VEC3').setArray(Float32Array.from(normals)).setBuffer(buffer),
      )
      .setIndices(
        doc
          .createAccessor()
          .setType('SCALAR')
          .setArray(Uint32Array.from(indices))
          .setBuffer(buffer),
      ),
  );
}
scene.addChild(doc.createNode('Practice arena').setMesh(mesh));
await new NodeIO().write(
  join(import.meta.dirname, '../../assets/src/ground/practice-arena.glb'),
  doc,
);
