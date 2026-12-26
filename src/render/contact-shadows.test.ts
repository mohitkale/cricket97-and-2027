import { Group, Matrix4, Object3D, Vector3 } from 'three';
import { expect, test } from 'vitest';
import { createContactShadows } from './contact-shadows';

function player(x: number, hipHeight = 0.95) {
  const root = new Group();
  root.position.x = x;
  const pelvis = new Object3D();
  pelvis.name = 'pelvis';
  pelvis.position.y = hipHeight;
  root.add(pelvis);
  return { root, pelvis };
}

function read(shadows: ReturnType<typeof createContactShadows>) {
  const matrix = new Matrix4();
  const strength = shadows.mesh.geometry.getAttribute('strength');
  return Array.from({ length: shadows.mesh.count }, (_, i) => {
    shadows.mesh.getMatrixAt(i, matrix);
    const position = new Vector3().setFromMatrixPosition(matrix);
    return { position, width: matrix.elements[0] ?? 0, strength: strength.getX(i) };
  });
}

test('one batch puts a shadow on the ground under each visible player', () => {
  const stage = new Group();
  const a = player(1);
  const b = player(-2);
  stage.add(a.root, b.root);
  const shadows = createContactShadows([a, b], 0.4);
  shadows.update();
  expect(read(shadows).map(({ position }) => position.x)).toEqual([1, -2]);
  stage.rotation.y = Math.PI;
  stage.updateMatrixWorld(true);
  shadows.update(true);
  expect(read(shadows).map(({ position }) => position.x)).toEqual([-1, 2]);
  for (const { position, strength } of read(shadows)) {
    expect(position.y).toBeLessThan(0.02);
    expect(strength).toBe(1);
  }
});

test('the shadow follows the hips through a lunge, fades in a jump and spreads in a dive', () => {
  const lunge = player(0);
  lunge.pelvis.position.z = 0.6;
  const jump = player(3, 1.6);
  const dive = player(6, 0.25);
  const shadows = createContactShadows([lunge, jump, dive], 0.4);
  shadows.update();
  const [first, second, third] = read(shadows);
  expect(first?.position.z).toBeCloseTo(0.6);
  expect(second?.strength).toBeLessThan(0.4);
  expect(third?.width).toBeGreaterThan(first?.width ?? 1);
});

test('hidden players cast nothing, including under a hidden parent; a stand-in still does', () => {
  const stage = new Group();
  const gone = player(1);
  gone.root.visible = false;
  const distant = player(2);
  distant.root.visible = false;
  const card = new Object3D();
  stage.add(gone.root, distant.root, card);
  const shadows = createContactShadows([gone, { root: distant.root, standIn: card }], 0.4);
  shadows.update();
  expect(read(shadows).map(({ position }) => position.x)).toEqual([2]);
  stage.visible = false;
  shadows.update();
  expect(shadows.mesh.count).toBe(0);
  expect(shadows.mesh.visible).toBe(false);
});
