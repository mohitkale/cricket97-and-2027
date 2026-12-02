import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { expect, test } from 'vitest';
import { SOCKETS, type SocketName, socketNode } from '../../anim/skeleton';
import { retroBuffer, retroPose } from './renderer';

test('1997 buffers match the display aspect at 240 physical lines', () => {
  expect(retroBuffer(640, 480)).toEqual({ width: 320, height: 240 });
  expect(retroBuffer(844, 390)).toEqual({ width: 519, height: 240 });
  expect(retroBuffer(390, 844)).toEqual({ width: 111, height: 240 });
});

test('retro frames hold at 15 Hz while impact retains its precise pose', () => {
  expect(retroPose(0.31)).toBe(4 / 15);
  expect(retroPose(0.34)).toBe(5 / 15);
  expect(retroPose(0.31, 0.29)).toBe(0.29);
  expect(retroPose(0.28, 0.29)).toBe(4 / 15);
});

test('the 1997 body fits about 500 triangles and retains the shared rig and sockets', async () => {
  const io = new NodeIO().registerExtensions(ALL_EXTENSIONS);
  const source = '../../../assets/src/characters/';
  const [standard, retro] = await Promise.all(
    ['base-body.glb', '1997-shared-body.glb'].map((file) =>
      io.read(new URL(source + file, import.meta.url).pathname),
    ),
  );
  const sourceSkin = standard?.getRoot().listSkins()[0];
  const root = retro?.getRoot();
  const skin = root?.listSkins()[0];
  expect(skin?.listJoints().map((bone) => bone.getName())).toEqual(
    sourceSkin?.listJoints().map((bone) => bone.getName()),
  );
  const meshes = root?.listMeshes();
  expect(meshes).toHaveLength(1);
  const triangles = meshes?.[0]
    ?.listPrimitives()
    .reduce((sum, primitive) => sum + (primitive.getIndices()?.getCount() ?? 0) / 3, 0);
  expect(triangles).toBe(513);
  for (const name of Object.keys(SOCKETS) as SocketName[]) {
    expect(root?.listNodes().find((node) => node.getName() === socketNode(name))).toBeTruthy();
  }
});
