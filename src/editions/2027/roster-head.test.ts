import {
  BufferGeometry,
  Color,
  Float32BufferAttribute,
  Group,
  Mesh,
  MeshStandardMaterial,
  SkinnedMesh,
} from 'three';
import { expect, test } from 'vitest';
import { playerAppearance } from './player-appearance';
import { bindRosterHead } from './roster-head';

test('redressing a shared actor replaces its face and preserves the reaction bindings', () => {
  const root = new Group();
  const bodyGeometry = new BufferGeometry();
  bodyGeometry.setAttribute(
    'jerseyRest',
    new Float32BufferAttribute([0, 1, 0, 0, 1, 0, 0, 1, 0], 3),
  );
  bodyGeometry.setIndex([0, 1, 2]);
  const headGeometry = new BufferGeometry();
  const original = [0, 0, 0, 1, 0, 0, 0, 1, 0];
  headGeometry.setAttribute('position', new Float32BufferAttribute(original, 3));
  headGeometry.setIndex([0, 1, 2]);
  headGeometry.morphTargetsRelative = true;
  headGeometry.morphAttributes.position = [0.02, -0.04, 0.01, 0.012].map(
    (delta) => new Float32BufferAttribute([delta, 0, 0, 0, 0, 0, 0, 0, 0], 3),
  );
  const parts = ['', 'Mid'].map((suffix, lod) => {
    const body = new SkinnedMesh(bodyGeometry);
    body.name = 'body_lod' + lod;
    const heads = new Group();
    heads.name = 'RosterHeads' + suffix;
    const face = new Mesh(headGeometry, new MeshStandardMaterial());
    face.name = 'maleHead' + suffix;
    face.morphTargetDictionary = { Identity1: 0, Identity2: 1, Smile: 2, IdentityJawline: 3 };
    heads.add(face);
    root.add(body, heads);
    return { face, body };
  });
  const dress = bindRosterHead(root)!;
  const profile = {
    ...playerAppearance({ team: 'India', number: 1, gender: 'male' }),
    head: 1,
    secondaryHead: 2,
    headBlend: 0.1,
  };
  profile.face.Jawline = 0;
  dress(profile, true, new Color(1, 1, 1));
  const previous = parts[0]!.face.geometry;
  const weights = parts[0]!.face.morphTargetInfluences!;
  expect(previous.getAttribute('position').getX(0)).toBeCloseTo(0.014);
  expect(parts[1]!.face.geometry.getAttribute('position').getX(0)).toBeCloseTo(0.014);
  expect(parts[0]!.face.morphTargetDictionary).toEqual({ Smile: 0 });
  dress({ ...profile, face: { ...profile.face, Jawline: 0.25 } }, true, new Color(1, 1, 1));
  for (const { face } of parts) {
    expect(face.geometry.getAttribute('position').getX(0)).toBeCloseTo(0.017, 5);
    expect(face.morphTargetDictionary).toEqual({ Smile: 0 });
  }
  dress(profile, true, new Color(1, 1, 1));
  expect(parts[0]!.face.geometry).toBe(previous);
  dress({ ...profile, head: 2, secondaryHead: 1 }, true, new Color(1, 1, 1));
  expect(parts[0]!.face.geometry.getAttribute('position').getX(0)).toBeCloseTo(-0.034);
  expect(parts[0]!.face.morphTargetInfluences).toBe(weights);
  expect(previous.getAttribute('position').getX(0)).toBeCloseTo(0.014);
  expect(headGeometry.getAttribute('position').getX(0)).toBe(0);
  dress(profile, false, new Color(1, 1, 1));
  for (const { body, face } of parts) {
    expect(face.visible).toBe(false);
    expect(body.geometry).toBe(bodyGeometry);
  }
});
