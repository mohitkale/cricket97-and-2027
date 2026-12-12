/** Original CC0 accessories in millimetres, relative to the fitted helmet socket. */
import { Document, NodeIO } from '@gltf-transform/core';
import { Color, Vector3 } from 'three';

const doc = new Document();
const scene = doc.createScene('RosterAccessories');
const buffer = doc.createBuffer();
type P = [number, number, number];
const pos: number[] = [],
  rgb: number[] = [],
  normals: number[] = [],
  indices: number[] = [];

function panel(paint: number, a: P, b: P, c: P, d?: P) {
  const normal = new Vector3(...b)
    .sub(new Vector3(...a))
    .cross(new Vector3(...c).sub(new Vector3(...a)))
    .normalize();
  const start = pos.length / 3;
  const color = new Color(paint);
  for (const [x, y, z] of d ? [a, b, c, d] : [a, b, c]) {
    pos.push(x / 1000, y / 1000, z / 1000);
    rgb.push(color.r, color.g, color.b);
    normals.push(...normal.toArray());
  }
  indices.push(start, start + 1, start + 2);
  if (d) indices.push(start, start + 2, start + 3);
}

function store(name: string, roughness: number) {
  const attribute = (values: number[]) =>
    doc.createAccessor().setType('VEC3').setBuffer(buffer).setArray(Float32Array.from(values));
  const primitive = doc
    .createPrimitive()
    .setMaterial(
      doc
        .createMaterial(name)
        .setDoubleSided(true)
        .setRoughnessFactor(roughness)
        .setMetallicFactor(0),
    )
    .setAttribute('POSITION', attribute(pos))
    .setAttribute('NORMAL', attribute(normals))
    .setAttribute('COLOR_0', attribute(rgb))
    .setIndices(
      doc.createAccessor().setType('SCALAR').setBuffer(buffer).setArray(Uint16Array.from(indices)),
    );
  scene.addChild(doc.createNode(name).setMesh(doc.createMesh(name).addPrimitive(primitive)));
  pos.length = rgb.length = normals.length = indices.length = 0;
}

// Pagri. Bias each successive turn of cloth in the opposite direction.
type Fold = [height: number, radius: number, slope: number];
function band(color: number, low: Fold, high: Fold) {
  function edge([y, r, tilt]: Fold, i: number): P {
    if (!r) return [0, y, 6];
    const a = (i * Math.PI) / 8;
    const u = Math.sin(a),
      v = Math.cos(a);
    return [r * u, y + tilt * u - 5 * v, 6 + r * v * 1.13];
  }
  for (let i = 0; i < 16; i++)
    panel(
      color,
      edge(low, i),
      edge(low, i + 1),
      edge(high, i + 1),
      high[1] ? edge(high, i) : undefined,
    );
}
band(0x862913, [155, 83, 15], [164, 104, 17]);
band(0xb53b1b, [164, 104, 17], [200, 113, 17]);
band(0xe36724, [200, 113, 17], [209, 104, 14]);
band(0xda5118, [184, 98, -23], [187, 116, -21]);
band(0xf78a27, [187, 116, -21], [215, 118, -21]);
band(0xe35d13, [215, 118, -21], [224, 106, -21]);
band(0xab321b, [205, 104, -9], [213, 115, -8]);
band(0xc83e1e, [213, 115, -8], [237, 103, -12]);
band(0xffb238, [237, 103, -12], [240, 101, -12]);
band(0xd95222, [240, 101, -12], [261, 70, -9]);
band(0xf58126, [261, 70, -9], [273, 0, 0]);
store('Pagri', 0.94);

// Wraparound lenses. Ink rim, a cool mirrored gradient and swept temple arms.
const frame = 0x181727;
for (const s of [-1, 1]) {
  const edge = (t: number, inside = false): P => {
    const u = Math.cos(t),
      v = Math.sin(t);
    const x = 43 + u * (inside ? 32 : 36) + 3 * v;
    return [s * x, 121 + v * (inside ? 18 : 22) + 3 * u, 126 - x * x * 0.007];
  };
  for (let i = 0; i < 12; i++) {
    const a = (i * Math.PI) / 6,
      b = ((i + 1) * Math.PI) / 6;
    panel(frame, edge(a), edge(b), edge(b, true), edge(a, true));
    panel(i < 6 ? 0x266681 : 0x0c3449, edge(a, true), edge(b, true), [s * 43, 121, 114]);
  }
  const x = s * 80;
  panel(frame, edge(-Math.PI / 6), edge(0), [x, 127, 56], [x, 118, 56]);
  panel(frame, [x, 118, 56], [x, 127, 56], [x, 122, 0], [x, 115, 0]);
  panel(frame, [x, 115, 0], [x, 122, 0], [x, 104, -24], [x, 97, -24]);
  panel(0x62c3c8, [x + s, 121, 54], [x + s, 124, 54], [x + s, 122, 30], [x + s, 119, 30]);
}
panel(frame, [-16, 126, 124], [16, 126, 124], [16, 134, 124], [-16, 134, 124]);
store('WrapShades', 0.26);
await new NodeIO().write('assets/src/equipment/2027-local-headwear.glb', doc);
