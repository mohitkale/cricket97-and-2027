/** Refit the shorts and calf silhouette of the existing 2027 meshes to tapered trousers. */
import { NodeIO } from '@gltf-transform/core';

// Waist and upper thigh stay on the original fit. Sections are y, lateral centre,
// depth centre, half-width and half-depth in the shared rest pose.
const sections = [
  [0.105, 0.089, -0.046, 0.051, 0.063],
  [0.25, 0.095, -0.056, 0.056, 0.067],
  [0.43, 0.092, -0.059, 0.063, 0.077],
  [0.56, 0.089, -0.027, 0.068, 0.081],
  [0.7, 0.098, -0.004, 0.082, 0.105],
  [0.82, 0.105, 0, 0.087, 0.12],
] as const;
const io = new NodeIO();
for (const gender of ['male', 'female']) {
  const path = `assets/src/characters/2027-${gender}-fit.glb`;
  const doc = await io.read(path);
  for (const mesh of doc.getRoot().listMeshes()) {
    for (const primitive of mesh.listPrimitives()) {
      const positions = primitive.getAttribute('POSITION');
      const normals = primitive.getAttribute('NORMAL');
      if (!positions || !normals) continue;
      const point: number[] = [];
      const original: number[] = [];
      for (let i = 0; i < positions.getCount(); i++) {
        const [x = 0, y = 0, z = 0] = positions.getElement(i, point);
        const upper = sections.findIndex(([height]) => height >= y);
        const a = sections[upper - 1];
        const b = sections[upper];
        if (!a || !b) continue;
        const t = (y - a[0]) / (b[0] - a[0]);
        const cx = a[1] + (b[1] - a[1]) * t;
        const cz = a[2] + (b[2] - a[2]) * t;
        const width = a[3] + (b[3] - a[3]) * t;
        const depth = a[4] + (b[4] - a[4]) * t;
        const nx = (Math.abs(x) - cx) / width;
        const nz = (z - cz) / depth;
        const length = Math.hypot(nx, nz);
        if (length < 0.08) continue;
        const blend = Math.min(1, (y - sections[0][0]) / 0.06, (0.82 - y) / 0.12);
        const fit = 1 + (1 / length - 1) * blend;
        positions.setElement(i, [Math.sign(x) * (cx + nx * width * fit), y, cz + nz * depth * fit]);
        const [ox = 0, oy = 0, oz = 0] = normals.getElement(i, original);
        const radial = Math.hypot(nx / width, nz / depth);
        const tx = ox * (1 - blend) + (Math.sign(x) * nx * blend) / (width * radial);
        const ty = oy * (1 - blend);
        const tz = oz * (1 - blend) + (nz * blend) / (depth * radial);
        const size = Math.hypot(tx, ty, tz) || 1;
        normals.setElement(i, [tx / size, ty / size, tz / size]);
      }
    }
  }
  await io.write(path, doc);
}
