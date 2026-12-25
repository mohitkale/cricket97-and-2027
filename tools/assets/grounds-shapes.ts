/** Offline mesh authoring, in metres about the centre of the playing circle. */
import { join } from 'node:path';
import { Document, NodeIO } from '@gltf-transform/core';
import { Color, Vector3 } from 'three';
import { GROUND } from '../../src/sim/agents/field.ts';

export type Point = [number, number, number];
type Paint =
  | number
  | { canopy: number }
  | { scorer: number }
  | 'slate'
  | 'outfield'
  | 'screen'
  | 'led'
  | 'lamp'
  | `rotor-${number}`
  | 'funnel'
  | 'clouds'
  | 'weather'
  | 'sea';
const batches = new Map<
  string,
  { p: number[]; n: number[]; c: number[]; uv: number[]; i: number[] }
>();
export const polar = (r: number, a: number, y: number): Point => [
  r * Math.sin(a),
  y,
  r * Math.cos(a),
];

export function quad(color: Paint, a: Point, b: Point, c: Point, d: Point) {
  const name =
    typeof color === 'number'
      ? 'concrete'
      : typeof color === 'object'
        ? 'scorer' in color
          ? 'scorer'
          : 'canopy'
        : color;
  if (!batches.has(name)) batches.set(name, { p: [], n: [], c: [], uv: [], i: [] });
  const mesh = batches.get(name)!;
  const offset = mesh.p.length / 3;
  const normal = new Vector3(...b)
    .sub(new Vector3(...a))
    .cross(new Vector3(...d).sub(new Vector3(...a)))
    .normalize();
  const rgb = new Color(
    typeof color === 'number'
      ? color
      : typeof color === 'object'
        ? 'scorer' in color
          ? color.scorer
          : color.canopy
        : 0xf0faff,
  );
  for (const [x, y, z] of [a, b, c, d]) {
    mesh.p.push(x, y, z + GROUND.centre.z);
    mesh.c.push(rgb.r, rgb.g, rgb.b);
    mesh.n.push(normal.x, normal.y, normal.z);
  }
  mesh.i.push(offset, offset + 1, offset + 2, offset, offset + 2, offset + 3);
  // A single phase per particle lets all four corners wrap in the same frame.
  if (name === 'weather') for (let i = 0; i < 4; i++) mesh.uv.push((a[1] - 4) / 32, 0);
  else mesh.uv.push(0, 0, 1, 0, 1, 1, 0, 1);
}

export function rim(
  color: Paint,
  a: number,
  b: number,
  r: number,
  y: number,
  s: number,
  h: number,
) {
  quad(color, polar(r, a, y), polar(r, b, y), polar(s, b, h), polar(s, a, h));
}

function prism(color: Paint, a: Vector3, b: Vector3, x: Vector3, z: Vector3) {
  const face = (v: Vector3) =>
    [
      v.clone().add(x).add(z),
      v.clone().sub(x).add(z),
      v.clone().sub(x).sub(z),
      v.clone().add(x).sub(z),
    ].map((p) => p.toArray());
  const lo = face(a),
    hi = face(b);
  quad(color, ...(hi as [Point, Point, Point, Point]));
  for (let i = 0; i < 4; i++) {
    const j = (i + 1) % 4;
    quad(color, lo[i]!, lo[j]!, hi[j]!, hi[i]!);
  }
}

export function box(
  color: Paint,
  x: number,
  y: number,
  z: number,
  w: number,
  h: number,
  d: number,
  a = 0,
) {
  const cos = Math.cos(a),
    sin = Math.sin(a);
  prism(
    color,
    new Vector3(x, y, z),
    new Vector3(x, y + h, z),
    new Vector3(cos, 0, -sin).multiplyScalar(w / 2),
    new Vector3(sin, 0, cos).multiplyScalar(d / 2),
  );
}

export function beam(color: Paint, from: Point, to: Point, width: number) {
  const a = new Vector3(...from),
    b = new Vector3(...to);
  const v = b.clone().sub(a).normalize();
  const u = Math.abs(v.y) > 0.99 ? new Vector3(1, 0, 0) : new Vector3(0, 1, 0);
  const x = u
    .cross(v)
    .normalize()
    .multiplyScalar(width / 2);
  prism(color, a, b, x, v.cross(x));
}

export async function save(key: string) {
  const doc = new Document(),
    scene = doc.createScene(key),
    buffer = doc.createBuffer();
  const attr = (data: number[], type: 'VEC2' | 'VEC3' | 'SCALAR' = 'VEC3') =>
    doc
      .createAccessor()
      .setType(type)
      .setBuffer(buffer)
      .setArray(type === 'SCALAR' ? Uint32Array.from(data) : Float32Array.from(data));
  for (const [name, m] of batches) {
    const material = doc
      .createMaterial(name)
      .setMetallicFactor(0)
      .setRoughnessFactor(0.89)
      .setDoubleSided(true);
    const mesh = doc
      .createPrimitive()
      .setMaterial(material)
      .setAttribute('POSITION', attr(m.p))
      .setAttribute('NORMAL', attr(m.n))
      .setIndices(attr(m.i, 'SCALAR'));
    if (name === 'concrete' || name === 'canopy' || name === 'scorer')
      mesh.setAttribute('COLOR_0', attr(m.c));
    if (name === 'screen' || name === 'led' || name === 'slate' || name === 'weather')
      mesh.setAttribute('TEXCOORD_0', attr(m.uv, 'VEC2'));
    const node = doc.createNode(name).setMesh(doc.createMesh(name).addPrimitive(mesh));
    if (name.startsWith('rotor-')) {
      // The first four beam vertices are the corners of the hub cap.
      node.setExtras({ hub: [0, 1, 2].map((i) => (m.p[i]! + m.p[i + 6]!) / 2) });
    }
    scene.addChild(node);
  }
  await new NodeIO().write(
    join(import.meta.dirname, '../../assets/src/ground/venue-' + key + '.glb'),
    doc,
  );
  batches.clear();
}
