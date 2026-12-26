import { readFile } from 'node:fs/promises';
import { Bone, DetachedBindMode, Group, Matrix4, type Mesh, SkinnedMesh, Vector3 } from 'three';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { clone } from 'three/addons/utils/SkeletonUtils.js';
import { expect, test, vi } from 'vitest';
import { skinPortrait } from '../editions/2027/roster-head';
import { asCharacter, trackPlayerBounds } from './character';

test('player bounds reuse the rendered inverse only for attached skins', () => {
  const root = new Group();
  const pelvis = new Bone();
  pelvis.name = 'pelvis';
  pelvis.position.set(0.3, 1.1, 0.4);
  const head = new Bone();
  head.name = 'Head';
  const skin = new SkinnedMesh();
  skin.position.set(0.1, 0.2, 0.3);
  skin.scale.setScalar(0.2);
  root.add(pelvis, head, skin);
  root.rotation.y = Math.PI;
  root.position.z = 20;
  const bounds = trackPlayerBounds([root]);
  root.updateMatrixWorld(true);
  const inverse = vi.spyOn(Matrix4.prototype, 'invert');
  try {
    bounds(true);
    expect(inverse).not.toHaveBeenCalled();
  } finally {
    inverse.mockRestore();
  }
  const centre = skin.boundingSphere!.center.clone();
  const at = centre.clone().applyMatrix4(skin.matrixWorld);
  expect(at.distanceTo(pelvis.getWorldPosition(new Vector3()))).toBeLessThan(1e-6);
  skin.bindMode = DetachedBindMode;
  root.updateMatrixWorld(true);
  bounds(true);
  expect(skin.boundingSphere!.center).toEqual(centre);
  skin.position.x += 0.2;
  bounds();
  expect(skin.boundingSphere!.center.x).toBeCloseTo(centre.x - 1);
});

test('phone rigs skip hidden skins and refresh their bind matrices on the first visible frame', () => {
  const pitch = new Group();
  const root = new Group();
  const wrist = new Bone();
  const skins = ['body_lod0', 'body_lod1', 'body_lod2', 'batting_hands'].map((name) => {
    const skin = new SkinnedMesh();
    skin.name = name;
    return skin;
  });
  root.add(wrist, ...skins);
  pitch.add(root);
  const body = asCharacter(root, 3, true);
  const inversions = skins.map((skin) => vi.spyOn(skin.bindMatrixInverse, 'invert'));
  const work = () => inversions.map((spy) => spy.mock.calls.length);
  pitch.updateMatrixWorld();
  expect(work()).toEqual([1, 0, 0, 0]);
  pitch.rotation.y = Math.PI;
  pitch.position.z = 20;
  root.position.z = 3;
  wrist.position.x = 0.2;
  body.setLod(1);
  skins[3]!.visible = true;
  pitch.updateMatrixWorld();
  expect(work()).toEqual([1, 1, 0, 1]);
  expect(wrist.matrixWorld.elements[12]).toBeCloseTo(-0.2 * root.scale.y);
  for (const skin of skins.filter((skin) => skin.visible)) {
    expect(skin.matrixWorld.elements[14]).toBeCloseTo(17);
    expect(skin.bindMatrixInverse).toEqual(skin.matrixWorld.clone().invert());
  }
  pitch.visible = false;
  pitch.updateMatrixWorld();
  expect(work()).toEqual([1, 1, 0, 1]);
});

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
