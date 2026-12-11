// Fit CC0 MakeHuman system hairstyles into the helmet socket's rest frame.
// Run with the unpacked pack's hair/ directory as the first argument.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { Document, NodeIO } from '@gltf-transform/core';
import { simplifyPrimitive, weld } from '@gltf-transform/functions';
import { MeshoptSimplifier } from 'meshoptimizer';
import sharp from 'sharp';
import { BufferGeometry, Float32BufferAttribute, MathUtils, Mesh } from 'three';
import { OBJLoader } from 'three/addons/loaders/OBJLoader.js';

const folder = process.argv[2];
assert(folder, 'Pass the MakeHuman system hair directory');
const doc = new Document();
const scene = doc.createScene();
const buffer = doc.createBuffer();
await MeshoptSimplifier.ready;
const fits = [
  { id: 'afro01', name: 'Coils', scale: 0.096, top: 0.258, front: 0.118 },
  { id: 'short04', name: 'Swept', scale: 0.116, top: 0.252, front: 0.11 },
  { id: 'ponytail01', name: 'Ponytail', scale: 0.121, top: 0.249, front: 0.095 },
  { id: 'short02', name: 'Fringe', scale: 0.113, top: 0.26, front: 0.124 },
  { id: 'bob02', name: 'Bob', scale: 0.106, top: 0.257, front: 0.11 },
  { id: 'braid01', name: 'Braid', scale: 0.114, top: 0.25, front: 0.117 },
];
for (const { id, name, scale, top, front } of fits) {
  const base = join(folder, id);
  const parsed = new OBJLoader().parse(await readFile(join(base, id + '.obj'), 'utf8'));
  const materialText = await readFile(join(base, id + '.mhmat'), 'utf8');
  const textureFile = /^diffuseTexture\s+(\S+)/m.exec(materialText)?.[1];
  assert(textureFile);
  const size = name === 'Coils' || name === 'Ponytail' ? 224 : 304;
  const rgba = await sharp(join(base, textureFile))
    .gamma(1, name === 'Coils' ? 1.5 : 1)
    .resize(size, size, { fit: 'inside' })
    .png()
    .toBuffer();
  const texture = doc.createTexture(name).setImage(rgba).setMimeType('image/png');
  const mat = doc
    .createMaterial(name)
    .setBaseColorTexture(texture)
    .setBaseColorFactor(
      name === 'Bob'
        ? [0.1, 0.058, 0.038, 1]
        : name === 'Fringe'
          ? [0.55, 0.47, 0.4, 1]
          : name === 'Ponytail'
            ? [0.37, 0.32, 0.3, 1]
            : [1, 1, 1, 1],
    )
    .setMetallicFactor(0)
    .setRoughnessFactor(0.88)
    .setDoubleSided(true)
    .setAlphaMode('MASK')
    .setAlphaCutoff(0.38);
  const mesh = doc.createMesh(name);
  const pieces = parsed.children.filter((node) => node instanceof Mesh);
  let maxY = -Infinity;
  let maxZ = -Infinity;
  for (const part of pieces) {
    part.geometry.computeBoundingBox();
    maxY = Math.max(maxY, part.geometry.boundingBox.max.y);
    maxZ = Math.max(maxZ, part.geometry.boundingBox.max.z);
  }
  for (const part of pieces) {
    const geom = part.geometry;
    geom.scale(scale, scale, scale);
    geom.translate(0, top - maxY * scale, front - maxZ * scale);
    if (name === 'Bob' || name === 'Braid' || name === 'Ponytail') {
      // Sweep the fringe off the eyes. Keep its side layers and the braid at full length.
      const vertex = geom.getAttribute('position');
      for (let i = 0; i < vertex.count; i++) {
        const x = vertex.getX(i),
          y = vertex.getY(i),
          z = vertex.getZ(i);
        const forehead =
          MathUtils.smoothstep(z, 0.039, 0.085) *
          (1 - MathUtils.smoothstep(Math.abs(x), 0.044, 0.092));
        const lift = Math.max(0, 0.188 - y) * forehead;
        vertex.setY(i, y + 0.94 * lift);
        vertex.setZ(i, z + 0.011 * forehead);
      }
    }
    const uv = geom.getAttribute('uv');
    for (let i = 0; i < uv.count; i++) uv.setY(i, 1 - uv.getY(i));
    const prim = doc.createPrimitive().setMaterial(mat);
    for (const [key, attr, type] of [
      ['POSITION', 'position', 'VEC3'],
      ['TEXCOORD_0', 'uv', 'VEC2'],
    ] as const)
      prim.setAttribute(
        key,
        doc
          .createAccessor()
          .setBuffer(buffer)
          .setType(type)
          .setArray(geom.getAttribute(attr).array),
      );
    mesh.addPrimitive(prim);
  }
  scene.addChild(doc.createNode(name).setMesh(mesh));
}
await doc.transform(weld());
for (const mesh of doc.getRoot().listMeshes()) {
  for (const prim of mesh.listPrimitives()) {
    // Fine overlapping curls need more of the original cards than the long locks.
    simplifyPrimitive(prim, {
      simplifier: MeshoptSimplifier,
      ratio: mesh.getName() === 'Coils' ? 0.74 : mesh.getName() === 'Ponytail' ? 0.24 : 0.44,
      error: 0.015,
    });
    const geom = new BufferGeometry();
    geom.setAttribute(
      'position',
      new Float32BufferAttribute(prim.getAttribute('POSITION')!.getArray()!, 3),
    );
    geom.setIndex(Array.from(prim.getIndices()!.getArray()!));
    geom.computeVertexNormals();
    prim.setAttribute(
      'NORMAL',
      doc
        .createAccessor()
        .setBuffer(buffer)
        .setType('VEC3')
        .setArray(new Float32Array(geom.getAttribute('normal').array)),
    );
  }
}
await new NodeIO().write('assets/src/characters/2027-hairstyles.glb', doc);
