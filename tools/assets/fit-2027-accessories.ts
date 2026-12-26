import assert from 'node:assert/strict';
import { type Document, Mesh, NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import {
  copyToDocument,
  joinPrimitives,
  prune,
  simplifyPrimitive,
  unpartition,
  weld,
} from '@gltf-transform/functions';
import { MeshoptSimplifier } from 'meshoptimizer';
import { MathUtils, Vector3 } from 'three';
import { BATTING_HANDS_NODE } from '../../src/anim/skeleton.ts';

const io = new NodeIO().registerExtensions(ALL_EXTENSIONS);
await MeshoptSimplifier.ready;
const capPath = process.argv[2];
assert(
  capPath,
  'Pass the original Grab3D baseball cap GLB, --bodies-only, --female-only or --male-only',
);
const femaleOnly = capPath === '--female-only';
const maleOnly = capPath === '--male-only';
if (!femaleOnly && !maleOnly && capPath !== '--bodies-only') {
  const cap = await io.read(capPath);
  const crown = cap
    .getRoot()
    .listNodes()
    .find((node) => node.getMesh());
  const mesh = crown?.getMesh();
  assert(crown && mesh, 'The cap has no crown mesh');
  crown.setTranslation([0, 0.166, 0.008]).setScale([1.05, 0.94, 1]);
  const fabric = cap.createMaterial('Team cap cloth').setRoughnessFactor(0.83).setDoubleSided(true);
  await cap.transform(weld());
  for (const primitive of mesh.listPrimitives()) {
    primitive.setMaterial(fabric).setAttribute('TEXCOORD_0', null).setAttribute('TANGENT', null);
    simplifyPrimitive(primitive, { simplifier: MeshoptSimplifier, ratio: 0.087, error: 0.06 });
  }
  await cap.transform(prune());
  await io.write('assets/src/equipment/2027-player-cap.glb', cap);

  const hatFile = 'assets/src/equipment/umpire-hat.glb';
  const hat = await io.read(hatFile);
  for (const material of hat.getRoot().listMaterials()) material.setDoubleSided(true);
  await io.write(hatFile, hat);
}

const hump = (value: number, centre: number, radius: number) => {
  const weight = Math.max(0, 1 - ((value - centre) / radius) ** 2);
  return weight * weight;
};
const ramp = MathUtils.smoothstep;
const sharedBody = await io.read('assets/src/characters/base-body.glb');
const sharedHands = sharedBody
  .getRoot()
  .listMeshes()
  .find((mesh) => mesh.getName() === 'body_lod0');
const sharedSkin = sharedBody.getRoot().listSkins()[0];
assert(sharedHands && sharedSkin, 'The shared body needs an articulated hand mesh');
for (const primitive of sharedHands.listPrimitives()) {
  const positions = primitive.getAttribute('POSITION');
  const normals = primitive.getAttribute('NORMAL');
  const indices = primitive.getIndices();
  assert(positions && normals && indices, 'The shared body needs indexed positions and normals');
  const hands: number[] = [];
  for (let i = 0; i < indices.getCount(); i += 3) {
    const triangle = [indices.getScalar(i), indices.getScalar(i + 1), indices.getScalar(i + 2)];
    if (triangle.every((vertex) => Math.abs(positions.getElement(vertex, [])[0] ?? 0) > 0.6))
      hands.push(...triangle);
  }
  indices.setArray(new Uint16Array(hands));
  primitive.setMaterial(null).setAttribute('TEXCOORD_0', null);
  for (let i = 0; i < positions.getCount(); i++) {
    const [x = 0, y = 0, z = 0] = positions.getElement(i, []);
    const [nx = 0, ny = 0, nz = 0] = normals.getElement(i, []);
    const width = Math.abs(x);
    const cuff = 1 - ramp(width, 0.635, 0.68);
    const padding = 0.004 + 0.004 * Math.max(0, ny) + 0.005 * cuff;
    positions.setElement(i, [
      x + nx * padding - Math.sign(x) * cuff * 0.018,
      y + ny * padding,
      z + nz * padding,
    ]);
  }
}
const handParts = sharedHands.listPrimitives();
const gloveSurface = joinPrimitives(handParts);
for (const primitive of handParts) primitive.dispose();
sharedHands.addPrimitive(gloveSurface);
await sharedBody.transform(weld());
simplifyPrimitive(gloveSurface, { simplifier: MeshoptSimplifier, ratio: 0.24, error: 0.012 });

/** Reuse the same digit-weighted glove surface on both fitted bodies. */
function addBattingHands(body: Document) {
  const root = body.getRoot();
  const skin = root.listSkins()[0];
  assert.deepEqual(
    skin?.listJoints().map((joint) => joint.getName()),
    sharedSkin?.listJoints().map((joint) => joint.getName()),
    'The fitted body must use the shared joint order',
  );
  const previous = root.listNodes().find((node) => node.getName() === BATTING_HANDS_NODE);
  const previousMesh = previous?.getMesh();
  previous?.dispose();
  previousMesh?.dispose();
  assert(sharedHands && skin, 'Missing hands or fitted skin');
  const mesh = copyToDocument(body, sharedBody, [sharedHands]).get(sharedHands);
  assert(mesh instanceof Mesh, 'Could not copy the shared hands');
  const material = body.createMaterial('Batting glove leather').setRoughnessFactor(0.83);
  for (const primitive of mesh.listPrimitives()) primitive.setMaterial(material);
  const scene = root.getDefaultScene();
  assert(scene, 'The fitted body needs a scene');
  scene.addChild(
    body.createNode(BATTING_HANDS_NODE).setMesh(mesh.setName(BATTING_HANDS_NODE)).setSkin(skin),
  );
}

/** Sculpt the uniform over the fitted rest mesh before the kit is skinned. */
function cricketKit(
  x: number,
  y: number,
  z: number,
  nx: number,
  ny: number,
  nz: number,
  male: boolean,
) {
  const width = Math.abs(x);
  const torso =
    ramp(y, 0.986, 1.025) * (1 - ramp(y, 1.497, 1.546)) * (1 - ramp(width, 0.18, 0.242));
  const front = ramp(z, 0.036, 0.087);
  const back = ramp(-z, 0.036, 0.087);
  const waist = hump(y, 1.113, 0.206);
  const hem = hump(y, 1.016, 0.046);
  const sideSlack = (0.009 + 0.018 * waist + 0.008 * hem) * torso;
  // Taper the men's front toward the collar and armholes instead of filling to a flat plane.
  const chestTop = ramp(y, 1.365, 1.515);
  const outerChest = ramp(width, 0.091, 0.205) * ramp(y, 1.26, 1.41);
  const frontDepth = 0.15 - 0.025 * chestTop - 0.031 * outerChest;
  const chestEase =
    torso *
    front *
    (male
      ? 0.007 +
        (0.72 - 0.22 * chestTop) * MathUtils.clamp(frontDepth - z, -0.019, 0.054) -
        0.005 * chestTop
      : 0.008 + 0.02 * hump(y, 1.28, 0.14) * (1 - ramp(width, 0.115, 0.174)));
  // Taper the back panel across the shoulder blades and fade it out above the collar.
  const yoke = ramp(y, 1.22, 1.375) * (1 - ramp(y, 1.541, 1.581));
  const collarDepth = (male ? -0.133 : -0.107) + (male ? 0.56 : 0.41) * (y - 1.411);
  const shoulderPanel = 1 - ramp(width, 0.095, 0.221);
  const upperBack =
    0.015 * waist * torso * back +
    Math.max(0, z - collarDepth) * yoke * shoulderPanel * ramp(-z, 0.01, 0.033);
  // Define the deltoid over the sleeve and carry its rear curve into the shoulder blade.
  // Keep the cap over the shoulder joint. A lateral bulge on the T-pose
  // rotates down the sleeve and folds over the triceps as the arm lowers.
  const shoulder = male
    ? hump(y, 1.47, 0.103) * hump(width, 0.186, 0.123)
    : hump(y, 1.459, 0.098) * hump(width, 0.188, 0.119);
  // Roll the outside of the sleeve around the upper arm rather than pushing
  // it along the arm axis. A lower taper avoids a hard ledge under the cap.
  const cap = hump(width, 0.211, 0.116) * hump(y, 1.455, 0.109);
  const shoulderWidth = shoulder * (male ? 0.004 : 0.006);
  const shoulderBack = shoulder * ramp(-z, 0.005, 0.064) * (male ? 0.012 : 0.016);
  const trapezius = hump(width, 0.076, 0.115) * hump(y, 1.517, 0.096) * ramp(y, 1.41, 1.472);
  const clavicle = front * hump(y, 1.465 - 0.14 * width, 0.027) * hump(width, 0.103, 0.087);
  const scapula = back * hump(y, 1.405, 0.138) * hump(width, 0.105, 0.102);
  // Slope the yoke away from the neck. Let the high sleeve roll over the
  // outer shoulder rather than ending in a flat shelf when the arm drops.
  const slope = ramp(y, 1.404, 1.52) * ramp(width, 0.108, 0.227) * (1 - ramp(width, 0.237, 0.306));
  const shoulderLift = shoulder * (male ? 0.006 : 0.009) + trapezius * 0.024 - slope * 0.029;
  const sleeve = ramp(width, 0.192, 0.31) * (1 - ramp(width, 0.416, 0.45));
  const cuff = hump(width, 0.405, 0.03);
  const sleeveEase = male ? sleeve * 0.006 + cuff * 0.003 : sleeve * 0.008 + cuff * 0.006;

  const trousers = ramp(y, 0.117, 0.16) * (1 - ramp(y, 0.966, 1.029));
  const legCrease = Math.sin(y * 69 + width * 34) * hump(y, 0.492, 0.155);
  const thighFold = Math.sin(y * 47 - width * 24) * hump(y, 0.771, 0.176);
  const trouserEase =
    trousers * (0.012 + 0.007 * hump(y, 0.38, 0.46) + 0.006 * legCrease + 0.004 * thighFold);
  return [
    nx * (sideSlack + trouserEase) + Math.sign(x) * shoulderWidth,
    ny * (sleeveEase + trouserEase + 0.005 * cap) + shoulderLift - torso * hem * 0.008,
    nz * (sleeveEase + trouserEase + shoulder * 0.006 + cap * 0.008) +
      chestEase -
      upperBack -
      shoulderBack +
      0.005 * clavicle -
      0.006 * scapula,
  ];
}

// Landmarks are in each fitted mesh's unposed, metre-scale head coordinates.
const faceShapes = [
  'Jawline',
  'Cheekbones',
  'NoseBridge',
  'EyeSpacing',
  'MouthWidth',
  'HairCrop',
] as const;
type FaceShape = (typeof faceShapes)[number];

function faceOffset(shape: FaceShape, point: Vector3, male: boolean) {
  const { x, y, z } = point;
  const side = Math.abs(x);
  const chin = male ? 1.595 : 1.581;
  const nose = male ? 1.669 : 1.65;
  const eye = male ? 1.702 : 1.688;
  const mouth = male ? 1.629 : 1.61;
  const front = ramp(z, -0.014, 0.06);
  const result = new Vector3();
  if (shape === 'HairCrop') {
    const crown = ramp(y, male ? 1.729 : 1.72, male ? 1.817 : 1.804);
    const rear = ramp(-z, 0.068, 0.144) * ramp(y, 1.64, 1.71);
    // Seat the original volume underneath the accessory, including the bun.
    return result.set(
      -0.18 * x * Math.max(crown, rear),
      -crown * (male ? 0.045 : 0.039),
      -crown * 0.032 * ramp(z, -0.04, 0.07) + rear * 0.066,
    );
  }
  switch (shape) {
    case 'Jawline': {
      const jaw = hump(y, chin + 0.027, 0.074);
      result.set(
        x * 0.29 * jaw * ramp(side, 0.021, 0.051),
        -0.011 * hump(y, chin, 0.047),
        0.011 * jaw * hump(x, 0, 0.052),
      );
      break;
    }
    case 'Cheekbones': {
      const cheek = hump(y, eye - 0.029, 0.049) * hump(side, 0.055, 0.048);
      result.set(Math.sign(x) * 0.012, 0.009, 0.011).multiplyScalar(cheek);
      break;
    }
    case 'NoseBridge': {
      const bridge = hump(x, 0, 0.034) * hump(y, nose + 0.012, 0.05);
      const tip = hump(y, nose, 0.025) * hump(x, 0, 0.029);
      result.set(x * 0.47 * bridge, -0.007 * tip, 0.015 * bridge);
      break;
    }
    case 'EyeSpacing': {
      const orbit = hump(y, eye, 0.039) * hump(side, 0.033, 0.034);
      result.set(Math.sign(x) * 0.008, 0.005, -0.004).multiplyScalar(orbit);
      break;
    }
    case 'MouthWidth': {
      const lips = hump(y, mouth, 0.022) * hump(x, 0, 0.059);
      result.set(x * 0.27, 0.003 * (x / 0.035), 0.005).multiplyScalar(lips);
      break;
    }
  }
  return result.multiplyScalar(front * (1 - ramp(side, 0.088, 0.103)));
}

/** Rotate the rest normal by the local change to the sculpted surface. */
function sculptNormal(
  point: Vector3,
  normal: Vector3,
  displace: (at: Vector3) => Vector3,
): Vector3 {
  const tangent = new Vector3()
    .crossVectors(Math.abs(normal.y) < 0.9 ? new Vector3(0, 1, 0) : new Vector3(1, 0, 0), normal)
    .normalize();
  const bitangent = new Vector3().crossVectors(normal, tangent);
  const step = 0.002;
  const offset = (direction: Vector3, amount: number) => {
    const at = point.clone().addScaledVector(direction, amount);
    return displace(at);
  };
  const bend = (direction: Vector3) =>
    offset(direction, step)
      .sub(offset(direction, -step))
      .multiplyScalar(1 / (2 * step))
      .add(direction);
  return bend(tangent).cross(bend(bitangent)).normalize().sub(normal);
}

for (const gender of femaleOnly ? ['female'] : maleOnly ? ['male'] : ['male', 'female']) {
  const filename = `assets/src/characters/2027-${gender}-fit.glb`;
  const body = await io.read(filename);
  addBattingHands(body);
  for (const mesh of body.getRoot().listMeshes()) {
    if (mesh.getName() === BATTING_HANDS_NODE) continue;
    const high = mesh.getName() === 'body_lod0';
    const names = [
      ...(gender === 'female' ? ['Ponytail'] : ['DhotiFit']),
      'JerseyFit',
      'HeadwearFit',
      'GloveClearance',
      ...faceShapes,
      ...(high ? ['Smile', 'Appeal', 'Brow', 'HalfSmile', 'BrowLift', 'LipPress'] : []),
    ];
    mesh.setExtras({ ...mesh.getExtras(), targetNames: names }).setWeights(names.map(() => 0));
    for (const primitive of mesh.listPrimitives()) {
      for (const target of primitive.listTargets()) {
        primitive.removeTarget(target);
        target.dispose();
      }
      const positions = primitive.getAttribute('POSITION');
      const normals = primitive.getAttribute('NORMAL');
      assert(positions && normals, 'Body mesh needs rest positions and normals');
      const normalOffset = body
        .createAccessor('Unchanged normals')
        .setType('VEC3')
        .setArray(new Float32Array(positions.getCount() * 3))
        .setBuffer(positions.getBuffer());
      for (const name of names) {
        const deltas = new Float32Array(positions.getCount() * 3);
        const face = faceShapes.find((shape) => shape === name);
        const normalDeltas = face || name === 'JerseyFit' ? new Float32Array(deltas.length) : null;
        for (let i = 0; i < positions.getCount(); i++) {
          const [x = 0, y = 0, z = 0] = positions.getElement(i, []);
          const j = i * 3;
          if (name === 'DhotiFit') {
            // Drape over JerseyFit. Release the pleats along the outside of each
            // leg, gathering above the ankle and leaving the front clear for pads.
            if (y < 0.16 || y > 1.06) continue;
            const w = Math.abs(x);
            const fold = Math.cos(8 * Math.atan2(w - 0.089, z + 0.036) + 3 * y);
            const behindPad = ramp(-z, 0.008, 0.075);
            const gather = hump(y, 0.5, 0.34) * (0.038 + 0.011 * fold) * behindPad;
            const hem = hump(y, 0.83, 0.115) * (0.021 + 0.005 * fold);
            const lap = hump(w, 0.05, 0.04) * hump(y, 0.74, 0.19);
            deltas[j] = Math.sign(x) * ramp(w, 0.09, 0.147) * (gather + hem);
            deltas[j + 1] = -0.72 * gather - 0.16 * hem;
            deltas[j + 2] =
              (hem + 0.026 * lap) * ramp(z, 0.01, 0.08) * ramp(y, 0.71, 0.77) -
              (0.8 * gather + hem) * ramp(-z, 0.04, 0.126);
          } else if (name === 'Ponytail') {
            const rear = Math.min(1, Math.max(0, (-z - 0.102) / 0.048));
            const bun = rear * hump(y, 1.779, 0.074) * hump(x, 0, 0.073);
            deltas[j + 1] = -0.48 * bun;
            deltas[j + 2] = -0.16 * bun;
          } else if (face && normalDeltas) {
            if (y < 1.54 || Math.abs(x) > 0.12 || (face !== 'HairCrop' && (y > 1.75 || z < -0.016)))
              continue;
            const point = new Vector3(x, y, z);
            const offset = (at: Vector3) => faceOffset(face, at, gender === 'male');
            const normal = new Vector3().fromArray(normals.getElement(i, [])).normalize();
            deltas.set(offset(point).toArray(), j);
            normalDeltas.set(sculptNormal(point, normal, offset).multiplyScalar(0.5).toArray(), j);
          } else if (normalDeltas) {
            const [nx = 0, ny = 0, nz = 0] = normals.getElement(i, []);
            const male = gender === 'male';
            deltas.set(cricketKit(x, y, z, nx, ny, nz, male), j);
            const upper =
              ramp(y, 1.215, 1.345) *
              (1 - ramp(y, 1.54, 1.59)) *
              (1 - ramp(Math.abs(x), 0.32, 0.37));
            if (upper > 0) {
              const delta = sculptNormal(
                new Vector3(x, y, z),
                new Vector3(nx, ny, nz).normalize(),
                (at) => new Vector3(...cricketKit(at.x, at.y, at.z, nx, ny, nz, male)),
              );
              normalDeltas.set(delta.multiplyScalar(upper).toArray(), j);
            }
          } else if (name === 'HeadwearFit' && y > 1.687) {
            const top = Math.min(1, (y - 1.687) / 0.12);
            deltas[j] = -0.11 * x * top;
            deltas[j + 1] = -0.066 * top * top;
            deltas[j + 2] = z < -0.065 ? (-0.065 - z) * top * 0.64 : 0;
          } else if (name === 'GloveClearance') {
            // Keep the bare-hand surface inside the replacement glove, including in shadow passes.
            const insideCuff = ramp(Math.abs(x), 0.625, 0.655);
            deltas[j] = (Math.sign(x) * 0.64 - x) * insideCuff;
            deltas[j + 1] = (1.435 - y) * insideCuff;
            deltas[j + 2] = (-0.064 - z) * insideCuff;
          } else if (z > 0.047) {
            const mouth = hump(y, gender === 'female' ? 1.61 : 1.629, 0.021);
            const corners = hump(Math.abs(x), 0.033, 0.029);
            if (name === 'HalfSmile') {
              const corner = mouth * corners * ramp(x, -0.004, 0.018);
              deltas[j] = 0.004 * corner;
              deltas[j + 1] = 0.008 * corner;
            } else if (name === 'LipPress') {
              const centre = gender === 'female' ? 1.61 : 1.629;
              deltas[j + 1] = (centre - y) * 0.27 * mouth * hump(x, 0, 0.042);
            } else if (name === 'BrowLift') {
              const brow = hump(y, gender === 'female' ? 1.708 : 1.72, 0.018);
              deltas[j + 1] = 0.006 * brow * hump(x, -0.033, 0.029);
            } else if (name === 'Smile') {
              deltas[j] = Math.sign(x) * 0.005 * mouth * corners;
              deltas[j + 1] = 0.009 * mouth * corners;
            } else if (name === 'Brow') {
              const brow =
                hump(y, gender === 'female' ? 1.707 : 1.719, 0.017) *
                hump(Math.abs(x), 0.029, 0.029);
              deltas[j] = -Math.sign(x) * 0.002 * brow;
              deltas[j + 1] = -0.005 * brow;
            } else if (name === 'Appeal') {
              deltas[j + 1] =
                -0.007 * hump(y, gender === 'female' ? 1.6 : 1.619, 0.022) * hump(x, 0, 0.044);
            }
          }
        }
        const offset = body
          .createAccessor(name)
          .setType('VEC3')
          .setArray(deltas)
          .setBuffer(positions.getBuffer());
        const surfaceNormals = normalDeltas
          ? body
              .createAccessor(`${name} normals`)
              .setType('VEC3')
              .setArray(normalDeltas)
              .setBuffer(positions.getBuffer())
          : normalOffset;
        primitive.addTarget(
          body
            .createPrimitiveTarget(name)
            .setAttribute('POSITION', offset)
            .setAttribute('NORMAL', surfaceNormals),
        );
      }
    }
  }
  await body.transform(prune({ keepExtras: true, keepLeaves: true }), unpartition());
  await io.write(filename, body);
}
