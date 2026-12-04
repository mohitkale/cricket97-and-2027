import assert from 'node:assert/strict';
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { prune, simplifyPrimitive, weld } from '@gltf-transform/functions';
import { MeshoptSimplifier } from 'meshoptimizer';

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
for (const gender of femaleOnly ? ['female'] : ['male', 'female']) {
  const filename = `assets/src/characters/2027-${gender}-fit.glb`;
  const body = await io.read(filename);
  for (const mesh of body.getRoot().listMeshes()) {
    const high = mesh.getName() === 'body_lod0';
    const names = [
      ...(gender === 'female' ? ['Ponytail', 'JerseyFit'] : []),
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
          } else if (name === 'JerseyFit' && z > 0.03) {
            const front = Math.min(1, (z - 0.03) / 0.062);
            const contour = hump(y, 1.361, 0.139) * hump(Math.abs(x), 0.076, 0.098);
            const chest = hump(y, 1.389, 0.148) * hump(x, 0, 0.145);
            deltas[j + 2] = front * (0.086 * contour + 0.018 * chest);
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
