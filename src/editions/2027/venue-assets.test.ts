import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { MeshoptDecoder } from 'meshoptimizer';
import { expect, test } from 'vitest';
import { VENUES } from '../../game/venues';

test('each 2027 stadium has a distinct terrace and mapped score and perimeter boards', async () => {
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
    for (const board of ['screen', 'led']) {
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
    for (const name of ['screen', 'led']) {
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
