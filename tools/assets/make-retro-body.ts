/** Build the 1997 skin from the licensed single shared rig, retaining every bone and socket. */
import { join } from 'node:path';
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { prune, simplifyPrimitive } from '@gltf-transform/functions';
import { MeshoptSimplifier } from 'meshoptimizer';

const folder = join(import.meta.dirname, '../../assets/src/characters');
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS);
await MeshoptSimplifier.ready;
const doc = await io.read(join(folder, 'base-body.glb'));
const root = doc.getRoot();
const body = root.listNodes().find((node) => node.getName() === 'body_lod2');
const mesh = body?.getMesh();
if (!body || !mesh || !body.getSkin()) throw new Error('Missing shared skinned low-poly body');

for (const node of root.listNodes()) {
  if (node !== body && /^body_lod[01]$/.test(node.getName())) node.dispose();
}
body.setName('body_lod0');
mesh.setName('body_lod0');
const material = doc.createMaterial('1997 cloth').setBaseColorFactor([1, 1, 1, 1]);
const primitives = mesh.listPrimitives();
const count = () =>
  primitives.reduce((sum, primitive) => sum + (primitive.getIndices()?.getCount() ?? 0) / 3, 0);
const triangleTarget = 520;
const ratio = triangleTarget / count();
for (const primitive of primitives) {
  simplifyPrimitive(primitive, { simplifier: MeshoptSimplifier, ratio, error: 0.24 });
  primitive.setMaterial(material);
  primitive.setAttribute('TEXCOORD_0', null);
  primitive.setAttribute('TANGENT', null);
}
const triangles = count();
if (triangles < 350 || triangles > 570)
  throw new Error(`Expected about 500 triangles, got ${triangles}`);
await doc.transform(prune({ keepLeaves: true }));
await io.write(join(folder, '1997-shared-body.glb'), doc);
console.log(`1997 shared body: ${triangles} triangles`);
