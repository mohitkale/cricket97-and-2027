import { Group, Object3D, Vector3 } from 'three';
import { expect, test } from 'vitest';
import { ballFocus } from './ball-focus';

test.each([1, -1])('ball gaze respects the authored pose and replay seeks on scale %i', (side) => {
  const body = new Group();
  body.scale.x = side;
  const head = new Object3D();
  head.name = 'Head';
  body.add(head);
  const pose = head.quaternion.clone();
  const focus = ballFocus(body)!;
  const target = new Vector3(4, -2, 3);
  focus.follow(target, 0.2);
  const facing = new Vector3(0, 0, 1).transformDirection(head.matrixWorld);
  expect(facing.x).toBeGreaterThan(0);
  expect(facing.y).toBeLessThan(0);
  expect(head.quaternion.angleTo(pose)).toBeCloseTo(Math.PI / 7, 5);
  const first = head.quaternion.clone();
  focus.restore();
  expect(head.quaternion.equals(pose)).toBe(true);
  focus.follow(new Vector3(1, 0, -6), 0.4);
  expect(head.quaternion.equals(pose)).toBe(true);
  focus.follow(target, 0);
  expect(head.quaternion.equals(pose)).toBe(true);
  focus.follow(target, 0.2);
  expect(head.quaternion.equals(first)).toBe(true);
});
