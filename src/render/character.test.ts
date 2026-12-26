import { readFile } from 'node:fs/promises';
import type { Mesh, SkinnedMesh } from 'three';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { clone } from 'three/addons/utils/SkeletonUtils.js';
import { expect, test } from 'vitest';
import { skinPortrait } from '../editions/2027/roster-head';
import { asCharacter } from './character';

test.each(['male', 'female'])(
  '%s close-up shares one bone upload for the body and face',
  async (gender) => {
    const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).register((parser) => ({
      name: 'geometry-only',
      async beforeRoot() {
        parser.json.materials = parser.json.materials.map(() => ({}));
      },
    }));
    const load = async (name: string) => {
      const bytes = await readFile(`public/assets/characters/2027-${name}.glb`);
      return (await loader.parseAsync(Uint8Array.from(bytes).buffer, '')).scene;
    };
    const [rig, heads] = await Promise.all([load(gender + '-fit'), load('heads')]);
    const socket = rig.getObjectByName('socket_helmet')!;
    const source = heads.getObjectByName(gender + 'Head') as Mesh;
    socket.add(source);
    source.updateWorldMatrix(true, false);
    socket
      .remove(source)
      .add(skinPortrait(source, rig.getObjectByName('body_lod0') as SkinnedMesh));
    const root = clone(rig);
    const mesh = (name: string) => root.getObjectByName(name) as SkinnedMesh;
    const face = mesh(gender + 'Head');
    const body = mesh('body_lod0');
    const bind = face.bindMatrix.clone();
    const separate = face.skeleton;
    const uploads = () => new Set([body.skeleton, face.skeleton]).size;
    expect(uploads()).toBe(2);
    asCharacter(root);
    expect(uploads()).toBe(1);
    expect(face.bindMatrix.equals(bind)).toBe(true);
    expect(face.skeleton === mesh('body_lod1').skeleton).toBe(false);
    expect(face.skeleton === mesh('batting_hands').skeleton).toBe(false);
    root.updateMatrixWorld(true);
    separate.update();
    face.skeleton.update();
    expect(face.skeleton.boneMatrices).toEqual(separate.boneMatrices);
    const other = asCharacter(clone(rig)).root.getObjectByName('body_lod0') as SkinnedMesh;
    expect(other.skeleton === body.skeleton).toBe(false);
  },
);
