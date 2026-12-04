import assert from 'node:assert/strict';
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { prune, simplifyPrimitive, weld } from '@gltf-transform/functions';
import { MeshoptSimplifier } from 'meshoptimizer';
import { MathUtils } from 'three';

const io = new NodeIO().registerExtensions(ALL_EXTENSIONS);
const capPath = process.argv[2];
assert(capPath, 'Pass the original Grab3D baseball cap GLB, --bodies-only or --female-only');
const femaleOnly = capPath === '--female-only';
if (!femaleOnly && capPath !== '--bodies-only') {
  await MeshoptSimplifier.ready;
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
  // Fabric bridges the chest and waist and fills the shallow dip under the back collar.
  const chestEase = torso * front * (0.007 + 0.72 * MathUtils.clamp(0.151 - z, 0, 0.054));
  const upperBack =
    (0.015 * waist + 0.026 * hump(y, 1.448, 0.113) * hump(width, 0.039, 0.15)) * torso * back;
  const shoulder = hump(y, 1.444, 0.091) * hump(width, 0.186, 0.144);
  const shoulderWidth = shoulder * (male ? 0.025 : 0.011);
  const sleeve = ramp(width, 0.192, 0.31) * (1 - ramp(width, 0.416, 0.45));
  const cuff = hump(width, 0.405, 0.03);
  const sleeveEase = sleeve * 0.011 + cuff * 0.012;

  const trousers = ramp(y, 0.117, 0.16) * (1 - ramp(y, 0.966, 1.029));
  const legCrease = Math.sin(y * 69 + width * 34) * hump(y, 0.492, 0.155);
  const thighFold = Math.sin(y * 47 - width * 24) * hump(y, 0.771, 0.176);
  const trouserEase =
    trousers * (0.012 + 0.007 * hump(y, 0.38, 0.46) + 0.006 * legCrease + 0.004 * thighFold);
  return [
    nx * (sideSlack + trouserEase) + Math.sign(x) * shoulderWidth,
    ny * (sleeveEase + trouserEase) + shoulder * (male ? 0.012 : 0.009) - torso * hem * 0.008,
    nz * (sleeveEase + trouserEase) + chestEase - upperBack,
  ];
}

for (const gender of femaleOnly ? ['female'] : ['male', 'female']) {
  const filename = `assets/src/characters/2027-${gender}-fit.glb`;
  const body = await io.read(filename);
  for (const mesh of body.getRoot().listMeshes()) {
    const high = mesh.getName() === 'body_lod0';
    const names = [
      ...(gender === 'female' ? ['Ponytail'] : []),
      'JerseyFit',
      'HeadwearFit',
      'BattingGloveFit',
      ...(high ? ['Smile', 'Appeal'] : []),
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
      for (const name of names) {
        const deltas = new Float32Array(positions.getCount() * 3);
        for (let i = 0; i < positions.getCount(); i++) {
          const [x = 0, y = 0, z = 0] = positions.getElement(i, []);
          const j = i * 3;
          if (name === 'Ponytail') {
            const rear = Math.min(1, Math.max(0, (-z - 0.102) / 0.048));
            const bun = rear * hump(y, 1.779, 0.074) * hump(x, 0, 0.073);
            deltas[j + 1] = -0.48 * bun;
            deltas[j + 2] = -0.16 * bun;
          } else if (name === 'JerseyFit') {
            const [nx = 0, ny = 0, nz = 0] = normals.getElement(i, []);
            deltas.set(cricketKit(x, y, z, nx, ny, nz, gender === 'male'), j);
          } else if (name === 'HeadwearFit' && y > 1.687) {
            const top = Math.min(1, (y - 1.687) / 0.12);
            deltas[j] = -0.11 * x * top;
            deltas[j + 1] = -0.066 * top * top;
            deltas[j + 2] = z < -0.065 ? (-0.065 - z) * top * 0.64 : 0;
          } else if (name === 'BattingGloveFit') {
            const [nx = 0, ny = 0, nz = 0] = normals.getElement(i, []);
            const hand = Math.min(1, Math.max(0, (Math.abs(x) - 0.609) / 0.046));
            const padding = hand * (0.0035 + 0.0055 * Math.max(0, ny));
            deltas[j] = nx * padding;
            deltas[j + 1] = ny * padding;
            deltas[j + 2] = nz * padding;
          } else if (z > 0.07) {
            const mouth = hump(y, gender === 'female' ? 1.646 : 1.655, 0.025);
            const corners = hump(Math.abs(x), 0.033, 0.029);
            if (name === 'Smile') {
              deltas[j] = Math.sign(x) * 0.005 * mouth * corners;
              deltas[j + 1] = 0.009 * mouth * corners;
            } else if (name === 'Appeal') {
              deltas[j + 1] = -0.018 * hump(y, 1.628, 0.041) * hump(x, 0, 0.044);
            }
          }
        }
        const offset = body
          .createAccessor(name)
          .setType('VEC3')
          .setArray(deltas)
          .setBuffer(positions.getBuffer());
        primitive.addTarget(body.createPrimitiveTarget(name).setAttribute('POSITION', offset));
      }
    }
  }
  await body.transform(prune({ keepExtras: true, keepLeaves: true }));
  await io.write(filename, body);
}
