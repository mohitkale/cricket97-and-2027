import { readFile } from 'node:fs/promises';
import {
  AnimationMixer,
  BufferGeometry,
  DoubleSide,
  Float32BufferAttribute,
  Mesh,
  MeshBasicMaterial,
  Raycaster,
  type SkinnedMesh,
  Vector3,
} from 'three';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { expect, test } from 'vitest';

const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).register((parser) => ({
  name: 'guard-test-materials',
  async beforeRoot() {
    parser.json.materials = parser.json.materials?.map(() => ({})) ?? [];
  },
}));
const load = async (path: string) =>
  loader.parseAsync(Uint8Array.from(await readFile(`public/assets/${path}`)).buffer, '');

test.each(['male', 'female'])(
  'the %s guard clears the front of the fitted jersey',
  async (body) => {
    const [{ scene }, { animations }] = await Promise.all([
      load(`characters/2027-${body}-fit.glb`),
      load('clips/batting-stance.glb'),
    ]);
    const mesh = scene.getObjectByName('body_lod0') as SkinnedMesh | undefined;
    const clip = animations.find(({ name }) => name === 'Batting_Stance_Loop');
    const index = mesh?.geometry.getIndex();
    const jersey = mesh?.morphTargetDictionary?.JerseyFit;
    const gloves = mesh?.morphTargetDictionary?.BattingGloveFit;
    if (
      !mesh?.morphTargetInfluences ||
      !clip ||
      !index ||
      jersey === undefined ||
      gloves === undefined
    )
      throw new Error('Missing fitted guard assets');

    scene.updateMatrixWorld(true);
    const rest = Array.from({ length: mesh.geometry.getAttribute('position').count }, (_, i) =>
      mesh.getVertexPosition(i, new Vector3()).applyMatrix4(mesh.matrixWorld),
    );
    const torso: number[] = [];
    for (let i = 0; i < index.count; i += 3) {
      const tri = [index.getX(i), index.getX(i + 1), index.getX(i + 2)];
      if (
        tri.every((id) => {
          const point = rest[id];
          return point && Math.abs(point.x) < 0.207 && point.y > 0.976 && point.y < 1.51;
        })
      )
        torso.push(...tri);
    }
    const arms = rest.flatMap(({ x }, i) =>
      Math.abs(x) >= 0.48 && Math.abs(x) <= 0.81 ? [i] : [],
    );
    mesh.morphTargetInfluences[jersey] = 1;
    mesh.morphTargetInfluences[gloves] = 1;
    const mixer = new AnimationMixer(scene);
    mixer.clipAction(clip).play();
    const jerseySurface = new Mesh(
      new BufferGeometry(),
      new MeshBasicMaterial({ side: DoubleSide }),
    );
    const raycaster = new Raycaster();
    const eye = new Vector3();
    const forward = new Vector3(0, 0, -1);
    const vertex = new Vector3();
    const posed = (i: number) => mesh.getVertexPosition(i, vertex).applyMatrix4(mesh.matrixWorld);

    for (const phase of [0, 0.25, 0.5, 0.75]) {
      mixer.setTime(clip.duration * phase);
      scene.updateMatrixWorld(true);
      jerseySurface.geometry.setAttribute(
        'position',
        new Float32BufferAttribute(
          torso.flatMap((i) => posed(i).toArray()),
          3,
        ),
      );
      jerseySurface.geometry.computeBoundingSphere();
      jerseySurface.geometry.computeBoundingBox();
      const bounds = jerseySurface.geometry.boundingBox;
      if (!bounds) throw new Error('The posed jersey needs bounds');
      let clearance = Infinity;
      for (const i of arms) {
        const { x, y, z } = posed(i);
        if (x < bounds.min.x || x > bounds.max.x || y < bounds.min.y || y > bounds.max.y) continue;
        if (z > bounds.max.z + 0.002) {
          clearance = Math.min(clearance, z - bounds.max.z);
          continue;
        }
        raycaster.set(eye.set(x, y, 1), forward);
        const front = raycaster.intersectObject(jerseySurface)[0];
        if (front) clearance = Math.min(clearance, z - front.point.z);
      }
      expect(clearance).toBeGreaterThan(0.002);
      expect(clearance).toBeLessThan(0.1);
    }
  },
);
