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
  'the %s guard wraps the fitted gloves around the bat and clears the jersey',
  async (body) => {
    const [{ scene }, { animations }] = await Promise.all([
      load(`characters/2027-${body}-fit.glb`),
      load('clips/batting-stance.glb'),
    ]);
    const mesh = scene.getObjectByName('body_lod0') as SkinnedMesh | undefined;
    const gloves = scene.getObjectByName('batting_hands') as SkinnedMesh | undefined;
    const socket = scene.getObjectByName('socket_bat');
    const neck = scene.getObjectByName('neck_01');
    const clip = animations.find(({ name }) => name === 'Batting_Stance_Loop');
    const index = mesh?.geometry.getIndex();
    const jersey = mesh?.morphTargetDictionary?.JerseyFit;
    const clearanceMorph = mesh?.morphTargetDictionary?.GloveClearance;
    if (
      !mesh?.morphTargetInfluences ||
      !clip ||
      !index ||
      jersey === undefined ||
      clearanceMorph === undefined ||
      !gloves?.isSkinnedMesh ||
      !socket ||
      !neck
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
          return point && Math.abs(point.x) < 0.207 && point.y > 0.976 && point.y < 1.62;
        })
      )
        torso.push(...tri);
    }
    const arms = rest.flatMap(({ x }, i) => (Math.abs(x) >= 0.48 && Math.abs(x) < 0.65 ? [i] : []));
    const gloveGeometry = gloves.geometry;
    const gloveVertices = gloveGeometry.getAttribute('position').count;
    const joints = gloveGeometry.getAttribute('skinIndex');
    // Read both the visible mesh and its weights: a finger clip on a palm-only skin
    // leaves the glove rigid even when the underlying joints reach every grip target.
    const digitVertices = Array.from({ length: gloveVertices }, (_, i) => i).filter((i) =>
      /^(index|middle|ring|pinky|thumb)_0[23]_/.test(
        gloves.skeleton.bones[joints.getX(i)]?.name ?? '',
      ),
    );
    expect(digitVertices.length).toBeGreaterThan(gloveVertices / 3);
    mesh.morphTargetInfluences[jersey] = 1;
    mesh.morphTargetInfluences[clearanceMorph] = 1;
    const mixer = new AnimationMixer(scene);
    mixer.clipAction(clip).play();
    const jerseySurface = new Mesh(
      new BufferGeometry(),
      new MeshBasicMaterial({ side: DoubleSide }),
    );
    const raycaster = new Raycaster();
    const eye = new Vector3();
    const forward = new Vector3(0, 0, -1);
    const rearDirection = new Vector3(0, 0, 1);
    const nape = new Vector3();
    const vertex = new Vector3();
    const posed = (i: number) => mesh.getVertexPosition(i, vertex).applyMatrix4(mesh.matrixWorld);
    const glovePoint = (i: number) =>
      gloves.getVertexPosition(i, vertex).applyMatrix4(gloves.matrixWorld);

    for (const phase of [0, 0.25, 0.5, 0.75]) {
      mixer.setTime(clip.duration * phase);
      scene.updateMatrixWorld(true);
      // Near-surface vertices from each glove wrap around the shaft, including its far side.
      const gripSectors = { l: new Set<number>(), r: new Set<number>() };
      for (const i of digitVertices) {
        const side = gloves.skeleton.bones[joints.getX(i)]?.name.endsWith('_l') ? 'l' : 'r';
        const point = socket.worldToLocal(glovePoint(i));
        if (point.y < -0.08 || point.y > 0.22) continue;
        const radius = Math.hypot(point.x, point.z);
        if (radius > 0.016 && radius < 0.034)
          gripSectors[side].add(
            Math.floor((Math.atan2(point.z, point.x) + Math.PI) / (Math.PI / 4)),
          );
      }
      expect(gripSectors.l.size).toBeGreaterThanOrEqual(5);
      expect(gripSectors.r.size).toBeGreaterThanOrEqual(5);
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
      for (let i = 0; i < arms.length + gloveVertices; i++) {
        const arm = arms[i];
        const { x, y, z } = arm === undefined ? glovePoint(i - arms.length) : posed(arm);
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

      neck.getWorldPosition(nape);
      const rearDepth = (height: number) => {
        raycaster.set(eye.set(nape.x, nape.y + height, -1), rearDirection);
        const back = raycaster.intersectObject(jerseySurface)[0];
        if (!back) throw new Error('Missing rear collar surface');
        return back.point.z;
      };
      const lower = -0.065;
      const upper = 0.045;
      const back = rearDepth(lower);
      const collar = rearDepth(upper);
      for (const height of [-0.035, -0.015, 0.005, 0.025, 0.035]) {
        // A local inward dip goes in front of the slope from the upper back to the nape.
        const slope = back + ((collar - back) * (height - lower)) / (upper - lower);
        expect(rearDepth(height)).toBeLessThan(slope + 0.005);
      }
    }
  },
);
