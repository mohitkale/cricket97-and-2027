import { readFile } from 'node:fs/promises';
import {
  Box3,
  Frustum,
  InstancedBufferAttribute,
  InstancedBufferGeometry,
  Matrix4,
  Mesh,
  PerspectiveCamera,
  Vector3,
} from 'three';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { expect, test } from 'vitest';
import { stadiumSeats } from '../../game/stadium-seating';
import { VENUES } from '../../game/venues';
import { stadiumView } from './stadium-view';
import { batchStands } from './venue';

test.each(['stadium', 'mcg', 'dome'] as const)(
  '%s camera cuts keep every potentially visible triangle and standing spectator',
  async (key) => {
    const bytes = await readFile('public/assets/' + VENUES[key].asset);
    const { scene } = await new GLTFLoader()
      .setMeshoptDecoder(MeshoptDecoder)
      .parseAsync(Uint8Array.from(bytes).buffer, '');
    batchStands(scene);
    const stand = scene.getObjectByName(key === 'dome' ? 'concrete' : 'stands') as Mesh;
    const geometry = stand.geometry;
    const source = geometry.getIndex()!;
    const seats = stadiumSeats(key, true);
    const crowd = new Mesh(new InstancedBufferGeometry());
    crowd.geometry.setAttribute('seat', new InstancedBufferAttribute(seats, 4));
    const frame = stadiumView(scene, crowd);
    const camera = new PerspectiveCamera(35, 2, 0.05, 400);
    const p = new Vector3(),
      box = new Box3();
    const positions = geometry.getAttribute('position');
    const index = geometry.getIndex()!;
    const order = (j: number) =>
      source.getX(j) + ',' + source.getX(j + 1) + ',' + source.getX(j + 2);
    const visibleSeats = crowd.geometry.getAttribute('seat');
    expect(index).not.toBe(source);
    expect(visibleSeats.array).not.toBe(seats);
    for (const [x, y, z] of [
      [0, 3, -30],
      [0, 1, 32],
      [67, 3, 12],
      [0, 200, 10],
    ] as const) {
      camera.position.set(x, y, z);
      camera.lookAt(0, 1, 10);
      camera.updateMatrixWorld();
      const view = new Frustum().setFromProjectionMatrix(
        new Matrix4().multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse),
      );
      frame(camera);
      const version = index.version;
      frame(camera);
      expect(index.version).toBe(version);
      const count = geometry.drawRange.count;
      if (x === 0 && y === 3) {
        expect(count).toBeLessThan(source.count * 0.7);
        expect(crowd.geometry.instanceCount).toBeLessThan(seats.length / 8);
      }
      const drawn = new Set<string>();
      for (let i = 0; i < count; i += 3)
        drawn.add(index.getX(i) + ',' + index.getX(i + 1) + ',' + index.getX(i + 2));
      let missed = 0;
      for (let j = 0; j < source.count; j += 3) {
        box.makeEmpty();
        for (let k = j; k < j + 3; k++)
          box.expandByPoint(
            p.fromBufferAttribute(positions, source.getX(k)).applyMatrix4(stand.matrixWorld),
          );
        if (view.intersectsBox(box) && !drawn.has(order(j))) missed++;
      }
      expect(missed).toBe(0);
      const rendered = new Set<string>();
      for (let i = 0; i < crowd.geometry.instanceCount; i++)
        rendered.add([visibleSeats.getX(i), visibleSeats.getY(i), visibleSeats.getZ(i)].join());
      const size = new Vector3(0.9, 1.56, 0.9);
      for (let i = 0; i < seats.length; i += 4) {
        p.fromArray(seats, i).y += 0.78;
        if (
          view.intersectsBox(box.setFromCenterAndSize(p, size)) &&
          !rendered.has([seats[i], seats[i + 1], seats[i + 2]].join())
        )
          missed++;
      }
      expect(missed).toBe(0);
    }
  },
);
