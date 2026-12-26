import {
  Box3,
  type BufferAttribute,
  type Camera,
  DynamicDrawUsage,
  Frustum,
  type InstancedBufferGeometry,
  Matrix4,
  Mesh,
  type Object3D,
  Vector3,
} from 'three';
import { GROUND } from '../../sim/agents/field';

const sections = 32;
const bins = () =>
  Array.from({ length: sections }, () => ({ box: new Box3(), data: [] as number[] }));
const section = (p: Vector3) =>
  Math.floor(Math.atan2(p.x, p.z - GROUND.centre.z) * (sections / (2 * Math.PI))) & (sections - 1);

// Keep one draw per material. Upload only when a section enters or leaves the
// shot, even when the camera is panning. The source seat list is also used to
// direct fan catches and must keep its original order.
function batch(
  parts: ReturnType<typeof bins>,
  target: BufferAttribute,
  resize: (n: number) => void,
) {
  const rows = parts
    .filter((p) => p.data.length)
    .map(({ box, data }) => {
      const values = target.array.slice(0, data.length);
      values.set(data);
      return { box: box.expandByScalar(0.002), data: values };
    });
  let previous: number | undefined;
  target.setUsage(DynamicDrawUsage);
  return (view: Frustum) => {
    let mask = 0;
    for (let i = 0; i < rows.length; i++) if (view.intersectsBox(rows[i]!.box)) mask |= 1 << i;
    if (mask === previous) return;
    previous = mask;
    let offset = 0;
    for (let i = 0; i < rows.length; i++) {
      if (!(mask & (1 << i))) continue;
      const { data } = rows[i]!;
      target.array.set(data, offset);
      offset += data.length;
    }
    resize(offset);
    if (offset) {
      target.clearUpdateRanges();
      target.addUpdateRange(0, offset);
      target.needsUpdate = true;
    }
  };
}

/** Only the fixed, opaque bowl and seated audience. Movable scenery, shadow
 * casters, gameplay actors and translucent surfaces retain their own passes. */
export function stadiumView(root: Object3D, crowd?: Mesh<InstancedBufferGeometry>) {
  const view = new Frustum(),
    projection = new Matrix4(),
    p = new Vector3();
  const updates: ReturnType<typeof batch>[] = [];
  root.updateWorldMatrix(true, true);
  root.traverse((mesh) => {
    if (
      !(mesh instanceof Mesh) ||
      mesh.castShadow ||
      !/^(stands|concrete|shadow|metal|roof|brick|teal|blue|gold|sky)$/.test(mesh.name)
    )
      return;
    const geometry = mesh.geometry,
      indices = geometry.index;
    if (!indices || indices.count < 4096 || mesh.material.transparent || geometry.groups.length)
      return;
    const parts = bins();
    const position = geometry.getAttribute('position');
    const point = (j: number) =>
      p.fromBufferAttribute(position, indices.getX(j)).applyMatrix4(mesh.matrixWorld);
    for (let j = 0; j < indices.count; j += 3) {
      // Bound all three corners, including long beams that cross several bays.
      const part = parts[section(point(j))]!;
      part.box
        .expandByPoint(p)
        .expandByPoint(point(j + 1))
        .expandByPoint(point(j + 2));
      part.data.push(indices.getX(j), indices.getX(j + 1), indices.getX(j + 2));
    }
    const index = indices.clone();
    geometry.setIndex(index);
    updates.push(batch(parts, index, (n) => geometry.setDrawRange(0, n)));
  });
  if (crowd) {
    const g = crowd.geometry;
    const seat = g.getAttribute('seat') as BufferAttribute;
    const parts = bins();
    for (let j = 0; j < seat.count; j++) {
      p.fromBufferAttribute(seat, j);
      const part = parts[section(p)]!;
      part.data.push(p.x, p.y, p.z, seat.getW(j));
      part.box.expandByPoint(p);
    }
    // Include all four card corners, even for the widest standing cheer.
    for (const { box } of parts) {
      box.max.y += 1.57;
      box.expandByVector(new Vector3(0.46, 0, 0.46));
    }
    const visible = seat.clone();
    g.setAttribute('seat', visible);
    updates.push(
      batch(parts, visible, (n) => {
        g.instanceCount = n / 4;
      }),
    );
  }
  return (camera: Camera) => {
    view.setFromProjectionMatrix(
      projection.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse),
    );
    for (const update of updates) update(view);
  };
}
