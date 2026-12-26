import { readFile } from 'node:fs/promises';
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { MeshoptDecoder } from 'meshoptimizer';
import { Matrix4, Mesh, PerspectiveCamera, Vector3 } from 'three';
import { MeshoptDecoder as ThreeDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { expect, test } from 'vitest';
import { groundConditions, VENUES, type VenueKey } from '../../game/venues';
import { GROUND } from '../../sim/agents/field';
import { DOME, domeHeight } from '../../sim/ball/dome';
import { PITCH } from '../../sim/units';
import { batchStands, dressSightScreens, fitBoundary, visitGround } from './venue';

const displays = (asset: string) => (asset === VENUES.lagaan.asset ? ['slate'] : ['screen', 'led']);

test.each(['stadium', 'mcg', 'eden', 'vca-sadar', 'dharamshala', 'ahmedabad'] as const)(
  '%s both sightscreens contrast with the white ball, with other paint unchanged',
  async (key) => {
    const file = await readFile('public/assets/' + VENUES[key].asset);
    const { scene } = await new GLTFLoader()
      .setMeshoptDecoder(ThreeDecoder)
      .parseAsync(Uint8Array.from(file).buffer, '');
    const baked = key === 'ahmedabad' || key === 'dharamshala';
    const panel = scene.getObjectByName(baked ? 'concrete' : 'white') as Mesh;
    const colors = panel.geometry.getAttribute('color');
    const before = Array.from({ length: colors.count }, (_, i) => colors.getX(i));
    dressSightScreens(scene, key);
    const at = new Vector3();
    const ends = [0, 0];
    for (let i = 0; i < colors.count; i++) {
      if (before[i] === colors.getX(i)) continue;
      at.fromBufferAttribute(panel.geometry.getAttribute('position'), i).applyMatrix4(
        panel.matrixWorld,
      );
      expect(Math.abs(at.x)).toBeLessThan(9.1);
      expect(at.y).toBeLessThan(5.3);
      expect(colors.getZ(i)).toBeLessThan(0.07);
      if (at.z > GROUND.centre.z) ends[0]!++;
      else ends[1]!++;
    }
    expect(ends).toEqual(key === 'vca-sadar' ? [12, 12] : [4, 4]);
  },
);

test('compressed rope and cushion vertices follow the sim oval without moving any scenery', async () => {
  const loader = new GLTFLoader().setMeshoptDecoder(ThreeDecoder);
  const original = new Vector3();
  const actual = new Vector3();
  for (const key of Object.keys(VENUES) as VenueKey[]) {
    const venue = VENUES[key];
    if (!venue.asset) continue;
    const data = await readFile(new URL('../../../public/assets/' + venue.asset, import.meta.url));
    const { scene } = await loader.parseAsync(Uint8Array.from(data).buffer, '');
    scene.updateMatrixWorld(true);
    const instance = scene.clone();
    const boundary = groundConditions(key);
    fitBoundary(instance, boundary);
    let count = 0,
      error = 0,
      drift = 0;
    scene.traverse((node) => {
      if (!(node instanceof Mesh)) return;
      const target = instance.getObjectByName(node.name);
      if (!(target instanceof Mesh)) throw new Error(node.name);
      const before = node.geometry.getAttribute('position');
      const after = target.geometry.getAttribute('position');
      for (let i = 0; i < before.count; i++) {
        original.fromBufferAttribute(before, i).applyMatrix4(node.matrixWorld);
        actual.fromBufferAttribute(after, i).applyMatrix4(target.matrixWorld);
        const dz = original.z - GROUND.centre.z;
        const r = Math.hypot(original.x, dz);
        // The special grounds have a 24 cm rope and up to 2 cm of meshopt rounding.
        const rope = Math.abs(r - 65) < 0.14 || (r > 65.4 && r < 65.91);
        if (rope && original.y > 0.006 && original.y < 0.23 && node.name !== 'scorer') {
          count++;
          original.x *= boundary.square / 65;
          original.z = GROUND.centre.z + (dz * boundary.straight) / 65;
          error = Math.max(error, original.distanceTo(actual));
        } else drift = Math.max(drift, original.distanceTo(actual));
      }
    });
    expect(count, key).toBe('profile' in venue ? 1280 : 3200);
    expect(error, key).toBeLessThan(0.01);
    expect(drift, key).toBe(0);
    if (key === 'vca-jamtha') {
      const totals = () => {
        let draws = 0,
          indices = 0;
        instance.traverse((mesh) => {
          if (mesh instanceof Mesh) {
            draws++;
            indices += mesh.geometry.index?.count ?? 0;
          }
        });
        return { draws, indices };
      };
      const before = totals();
      batchStands(instance);
      expect(totals()).toEqual({ draws: before.draws - 6, indices: before.indices });
      expect(instance.getObjectByName('glass')).toBeDefined();
    }
  }
});

test('each 2027 venue has a distinct mesh and its own mapped score surfaces', async () => {
  const triangles = new Set<number>();
  const root = new URL('../../../assets/src/', import.meta.url);
  for (const { asset } of Object.values(VENUES)) {
    if (!asset) continue;
    const doc = await new NodeIO().read(new URL(asset, root).pathname);
    const meshes = doc.getRoot().listMeshes();
    const triangleCount = meshes.reduce(
      (sum, mesh) =>
        sum +
        mesh
          .listPrimitives()
          .reduce((total, primitive) => total + (primitive.getIndices()?.getCount() ?? 0) / 3, 0),
      0,
    );
    triangles.add(triangleCount);
    expect(triangleCount).toBeLessThan(80_000);
    const byName = new Map(meshes.map((mesh) => [mesh.getName(), mesh]));
    if (asset === VENUES.lagaan.asset) {
      expect([...byName.keys()].sort()).toEqual(['concrete', 'outfield', 'scorer', 'slate']);
      expect(byName.get('slate')!.listPrimitives()[0]!.getIndices()!.getCount()).toBe(6);
    }
    for (const board of displays(asset)) {
      expect(byName.get(board)?.listPrimitives()[0]?.getAttribute('TEXCOORD_0')).toBeDefined();
    }
    const colours = byName
      .get('concrete')
      ?.listPrimitives()[0]
      ?.getAttribute('COLOR_0')
      ?.getArray();
    expect(colours?.some((value) => value < 0.95)).toBe(true);
  }
  expect(triangles.size).toBe(Object.values(VENUES).filter(({ asset }) => asset).length);
});

test('the compressed stadium displays retain the full live canvas UV range', async () => {
  await MeshoptDecoder.ready;
  const io = new NodeIO()
    .registerExtensions(ALL_EXTENSIONS)
    .registerDependencies({ 'meshopt.decoder': MeshoptDecoder });
  for (const { asset } of Object.values(VENUES)) {
    if (!asset) continue;
    const doc = await io.read(new URL('../../../public/assets/' + asset, import.meta.url).pathname);
    for (const name of displays(asset)) {
      const mesh = doc
        .getRoot()
        .listMeshes()
        .find((item) => item.getName() === name);
      const uv = mesh?.listPrimitives()[0]?.getAttribute('TEXCOORD_0');
      expect(uv, asset + ' ' + name).toBeDefined();
      const corners = new Set(
        Array.from({ length: uv!.getCount() }, (_, i) => uv!.getElement(i, []).join(',')),
      );
      expect(corners).toEqual(new Set(['0,0', '0,1', '1,0', '1,1']));
    }
  }
});

test('the compressed dome covers the field within 5 cm of its physical contact surface', async () => {
  await MeshoptDecoder.ready;
  const io = new NodeIO()
    .registerExtensions(ALL_EXTENSIONS)
    .registerDependencies({ 'meshopt.decoder': MeshoptDecoder });
  const doc = await io.read(
    new URL('../../../public/assets/' + VENUES.dome.asset, import.meta.url).pathname,
  );
  const canopy = doc
    .getRoot()
    .listNodes()
    .find((node) => node.getName() === 'canopy')!;
  const mesh = canopy.getMesh()!.listPrimitives()[0]!;
  const indices = mesh.getIndices()!;
  const positions = mesh.getAttribute('POSITION')!;
  const transform = new Matrix4().fromArray(canopy.getWorldMatrix());
  const centre = new Vector3(0, 0, GROUND.centre.z);
  const vertex = (i: number) =>
    new Vector3()
      .fromArray(positions.getElement(indices.getScalar(i), []))
      .applyMatrix4(transform)
      .sub(centre);
  const gap = ({ x, y, z }: Vector3) => y - domeHeight(x * x + z * z);
  const edge = (a: Vector3, b: Vector3) => (a.x - b.x) ** 2 + (a.z - b.z) ** 2;
  let area = 0,
    minimum = Infinity,
    maximum = -Infinity;
  for (let i = 0; i < indices.getCount(); i += 3) {
    const a = vertex(i),
      b = vertex(i + 1),
      c = vertex(i + 2);
    if (a.y < DOME.edge) continue; // Exclude the glass suites.
    area += Math.abs((a.x - b.x) * (a.z - c.z) - (a.x - c.x) * (a.z - b.z)) / 2;
    // A paraboloid exceeds its triangle by at most curvature × max edge²/3.
    const sag =
      ((DOME.crown - DOME.edge) * Math.max(edge(a, b), edge(b, c), edge(c, a))) /
      (3 * DOME.radius ** 2);
    minimum = Math.min(minimum, Math.min(gap(a), gap(b), gap(c)) - sag);
    maximum = Math.max(maximum, gap(a), gap(b), gap(c));
  }
  expect(area / (Math.PI * DOME.radius ** 2)).toBeCloseTo(1, 3);
  expect(minimum).toBeGreaterThanOrEqual(0);
  expect(maximum).toBeLessThan(0.05);
});

test('the Aurora opening frames the crown and both ends of the pitch', () => {
  const camera = new PerspectiveCamera(49, 1, 0.6, 300);
  for (const aspect of [390 / 844, 844 / 390, 16 / 9])
    for (const t of [0, 0.56, 1.12]) {
      visitGround(camera, 'dome', aspect, t);
      camera.updateMatrixWorld();
      for (const [y, dz] of [
        [DOME.crown, 0],
        [0, -PITCH.length / 2],
        [0, PITCH.length / 2],
      ] as const) {
        const p = new Vector3(0, y, GROUND.centre.z + dz).project(camera);
        expect(Math.max(Math.abs(p.x), Math.abs(p.y))).toBeLessThan(0.95);
        expect(Math.abs(p.z)).toBeLessThan(1);
      }
    }
});

test('both corners of the board and the scorer stay in frame on wide and tall displays', () => {
  const camera = new PerspectiveCamera(49, 1, 0.6, 180);
  for (const aspect of [360 / 844, 1, 844 / 390])
    for (const t of [0, 0.6, 1.25]) {
      visitGround(camera, 'lagaan', aspect, t);
      for (const [x, y] of [
        [-0.572, 0.86],
        [0.572, 1.45],
        [0, 0],
        [0, 1.91],
      ] as const) {
        const p = new Vector3(x, y, GROUND.centre.z - 67.1).project(camera);
        expect(Math.max(Math.abs(p.x), Math.abs(p.y))).toBeLessThan(0.97);
        expect(Math.abs(p.z)).toBeLessThan(1);
      }
    }
});
