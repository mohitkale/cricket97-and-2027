import { readFile } from 'node:fs/promises';
import {
  AnimationMixer,
  BufferGeometry,
  DoubleSide,
  Float32BufferAttribute,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  Quaternion,
  Raycaster,
  type SkinnedMesh,
  Triangle,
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
    const spine = scene.getObjectByName('spine_01');
    const shoulder = scene.getObjectByName('upperarm_r');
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
      !neck ||
      !spine ||
      !shoulder
    )
      throw new Error('Missing fitted guard assets');

    scene.updateMatrixWorld(true);
    const inverseRestSpine = spine.getWorldQuaternion(new Quaternion()).invert();
    const rest = Array.from({ length: mesh.geometry.getAttribute('position').count }, (_, i) =>
      mesh.getVertexPosition(i, new Vector3()).applyMatrix4(mesh.matrixWorld),
    );
    if (body === 'male') {
      // Lateral padding on an extended arm folds over the triceps at rest.
      const fit = mesh.geometry.morphAttributes.position![jersey]!;
      const sleeve = rest.flatMap(({ x, y }, i) =>
        Math.abs(x) > 0.21 && Math.abs(x) < 0.37 && y > 1.32 && y < 1.5
          ? [Math.abs(fit.getX(i))]
          : [],
      );
      expect(sleeve.length).toBeGreaterThan(0);
      expect(Math.max(...sleeve)).toBeLessThan(0.016);
    }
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
    const cap = rest.flatMap(({ x, y }, i) =>
      x > -0.31 && x < -0.13 && y > 1.412 && y < 1.52 ? [i] : [],
    );
    const gloveGeometry = gloves.geometry;
    const gloveIndex = gloveGeometry.getIndex();
    if (!gloveIndex) throw new Error('The gloves need indexed triangles');
    const gloveVertices = gloveGeometry.getAttribute('position').count;
    const joints = gloveGeometry.getAttribute('skinIndex');
    const jointNames = Array.from(
      { length: gloveVertices },
      (_, i) => gloves.skeleton.bones[joints.getX(i)]?.name ?? '',
    );
    const lowerGlove: number[] = [];
    const lowerPalm: number[] = [];
    const upperPalm: number[] = [];
    const fingersOnTriangle: boolean[] = [];
    for (let i = 0; i < gloveIndex.count; i += 3) {
      const tri = [gloveIndex.getX(i), gloveIndex.getX(i + 1), gloveIndex.getX(i + 2)];
      if (tri.filter((id) => jointNames[id] === 'hand_l').length >= 2) upperPalm.push(...tri);
      if (!tri.every((id) => jointNames[id]?.endsWith('_r'))) continue;
      lowerGlove.push(...tri);
      if (tri.filter((id) => jointNames[id] === 'hand_r').length >= 2) lowerPalm.push(...tri);
      fingersOnTriangle.push(
        tri.filter((id) => /^(index|middle|ring|pinky)_/.test(jointNames[id] ?? '')).length >= 2,
      );
    }
    // Read both the visible mesh and its weights: a finger clip on a palm-only skin
    // leaves the glove rigid even when the underlying joints reach every grip target.
    const digitVertices = Array.from({ length: gloveVertices }, (_, i) => i).filter((i) =>
      /^(index|middle|ring|pinky|thumb)_0[23]_/.test(
        gloves.skeleton.bones[joints.getX(i)]?.name ?? '',
      ),
    );
    expect(digitVertices.length).toBeGreaterThan(gloveVertices / 3);
    const thumbPads = ['l', 'r'].map((side) =>
      digitVertices.filter((i) => jointNames[i] === `thumb_03_${side}`),
    );
    const fingerPads = ['l', 'r'].flatMap((side) =>
      ['index', 'middle', 'ring', 'pinky'].map((digit) => ({
        digit: `${side} ${digit}`,
        vertices: digitVertices.filter((i) => {
          const joint = jointNames[i];
          return joint?.startsWith(`${digit}_`) && joint.endsWith(`_${side}`);
        }),
      })),
    );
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
    const backUp = new Vector3();
    const spineRotation = new Quaternion();
    const nape = new Vector3();
    const shoulderJoint = new Vector3();
    const vertex = new Vector3();
    const posed = (i: number) => mesh.getVertexPosition(i, vertex).applyMatrix4(mesh.matrixWorld);
    const glovePoint = (i: number) =>
      gloves.getVertexPosition(i, vertex).applyMatrix4(gloves.matrixWorld);
    const gloveSurface = new Mesh(new BufferGeometry(), jerseySurface.material);
    const toBat = new Matrix4();
    const batRadius = 0.017;
    const view = new Vector3();
    const screenAcross = new Vector3();
    const towardHandle = new Vector3();
    const palmTriangle = new Triangle();
    const handleAxis = new Vector3();
    const palmSurface = new Vector3();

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

      // Measure separation and blade clearance on the glove surfaces along the handle.
      let bottomEdge = Infinity;
      let bottomTop = -Infinity;
      let topBottom = Infinity;
      for (const [id, joint] of jointNames.entries()) {
        const height = socket.worldToLocal(glovePoint(id)).y;
        if (joint.endsWith('_r')) {
          bottomEdge = Math.min(bottomEdge, height);
          bottomTop = Math.max(bottomTop, height);
        } else if (joint.endsWith('_l')) {
          topBottom = Math.min(topBottom, height);
        }
      }
      expect(topBottom - bottomTop).toBeGreaterThan(0.004);
      expect(topBottom - bottomTop).toBeLessThan(0.024);
      expect(bottomEdge).toBeGreaterThan(-0.1);
      expect(bottomEdge).toBeLessThan(-0.07);

      // Each finger pad needs a contact patch on the shaft, including the little finger.
      for (const { digit, vertices } of fingerPads) {
        const contact = vertices.filter((id) => {
          const { x, y, z } = socket.worldToLocal(glovePoint(id));
          const radius = Math.hypot(x, z);
          return (
            y >= -0.1 && y <= 0.22 && radius >= batRadius - 0.003 && radius <= batRadius + 0.004
          );
        });
        expect(contact.length, `${digit} at phase ${phase}`).toBeGreaterThanOrEqual(3);
      }

      // Verify the rendered thumb pads seat against the rubber surface.
      for (const pad of thumbPads) {
        const radius = Math.min(
          ...pad.map((id) => {
            const { x, y, z } = socket.worldToLocal(glovePoint(id));
            return y >= -0.08 && y <= 0.22 ? Math.hypot(x, z) : Infinity;
          }),
        );
        expect(radius).toBeGreaterThan(batRadius - 0.005);
        expect(radius).toBeLessThan(batRadius + 0.004);
      }

      // Project the palm triangles across the shaft to measure the gap between surfaces.
      for (const palm of [upperPalm, lowerPalm]) {
        let palmRadius = Infinity;
        for (let i = 0; i < palm.length; i += 3) {
          const points = palm
            .slice(i, i + 3)
            .map((id) => socket.worldToLocal(glovePoint(id).clone()));
          if (points.some(({ y }) => y < -0.08 || y > 0.22)) continue;
          const [a, b, c] = points;
          if (!a || !b || !c) continue;
          palmTriangle.set(a.setY(0), b.setY(0), c.setY(0));
          if (palmTriangle.getArea() < 1e-9) continue;
          palmRadius = Math.min(
            palmRadius,
            palmTriangle.closestPointToPoint(handleAxis, palmSurface).length(),
          );
        }
        expect(palmRadius).toBeGreaterThan(batRadius - 0.005);
        expect(palmRadius).toBeLessThan(batRadius + 0.003);
      }

      // Check the padded fingers from the right, then check the full grip from the other
      // side, where a thumb that stops short leaves the red rubber visible.
      toBat.copy(socket.matrixWorld).invert();
      gloveSurface.geometry.setAttribute(
        'position',
        new Float32BufferAttribute(
          lowerGlove.flatMap((i) => glovePoint(i).applyMatrix4(toBat).toArray()),
          3,
        ),
      );
      gloveSurface.geometry.computeBoundingSphere();
      const fingerRows = ['index', 'middle', 'ring', 'pinky'].map((digit) => {
        const knuckle = scene.getObjectByName(`${digit}_02_r`);
        if (!knuckle) throw new Error(`Missing lower ${digit} finger joint`);
        return knuckle.getWorldPosition(new Vector3()).applyMatrix4(toBat).y;
      });
      for (const degrees of [-90, -70, 60, 75, 90]) {
        const yaw = (degrees * Math.PI) / 180;
        view.set(Math.sin(yaw), 0, Math.cos(yaw)).transformDirection(toBat).setY(0).normalize();
        screenAcross.set(view.z, 0, -view.x);
        towardHandle.copy(view).negate();
        let covered = 0;
        for (const height of fingerRows) {
          for (const width of [-0.008, 0, 0.008]) {
            raycaster.set(
              eye.copy(view).multiplyScalar(0.2).addScaledVector(screenAcross, width).setY(height),
              towardHandle,
            );
            const hit = raycaster.intersectObject(gloveSurface)[0];
            const handle = 0.2 - Math.sqrt(batRadius ** 2 - width ** 2);
            if (
              hit &&
              hit.distance < handle &&
              (degrees !== -90 || fingersOnTriangle[hit.faceIndex ?? -1])
            )
              covered++;
          }
        }
        expect(covered, `${degrees}° at phase ${phase}`).toBeGreaterThanOrEqual(11);
      }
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
      expect(clearance, `phase ${phase}`).toBeGreaterThan(0.002);
      expect(clearance).toBeLessThan(0.1);

      neck.getWorldPosition(nape);
      spine.getWorldQuaternion(spineRotation).multiply(inverseRestSpine);
      rearDirection.set(0, 0, 1).applyQuaternion(spineRotation);
      backUp.set(0, 1, 0).applyQuaternion(spineRotation);
      const rearDepth = (height: number) => {
        // Follow the torso so a waist hinge does not shift the back samples.
        raycaster.set(
          eye.copy(nape).addScaledVector(backUp, height).addScaledVector(rearDirection, -1),
          rearDirection,
        );
        const back = raycaster.intersectObject(jerseySurface)[0];
        if (!back) throw new Error('Missing rear collar surface');
        return back.point.dot(rearDirection);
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
      // Find the outer shoulder silhouette in the posed sleeve as the arm rotates.
      shoulder.getWorldPosition(shoulderJoint);
      const capHeight = Math.max(
        ...cap.map((i) => {
          const { x, y, z } = posed(i);
          return x > shoulderJoint.x - 0.11 &&
            x < shoulderJoint.x - 0.008 &&
            Math.abs(z - shoulderJoint.z) < 0.105
            ? y
            : -Infinity;
        }),
      );
      expect(capHeight).toBeGreaterThan(shoulderJoint.y + 0.003);

      const midBack = rearDepth(-0.225);
      const shoulderBlades = rearDepth(-0.085);
      for (const height of [-0.185, -0.165, -0.145, -0.125]) {
        const slope = midBack + ((shoulderBlades - midBack) * (height + 0.225)) / 0.14;
        expect(rearDepth(height)).toBeLessThan(slope + 0.005);
      }
    }
  },
);
