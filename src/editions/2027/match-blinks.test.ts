import { Mesh } from 'three';
import { expect, test } from 'vitest';
import { createMatchBlinks } from './match-blinks';

test('quiet blinks stagger, seek cleanly and finish before the action', () => {
  const players = [new Mesh(), new Mesh()];
  for (const player of players) {
    player.morphTargetDictionary = { Blink: 0 };
    player.morphTargetInfluences = [0];
  }
  const sample = createMatchBlinks(players);
  const lids = () => players.map((player) => player.morphTargetInfluences![0]);
  const closed = expect.closeTo(1, 6);
  sample(0.24, 1, 0);
  expect(lids()).toEqual([closed, 0]);
  sample(0.71, 1, 0);
  expect(lids()).toEqual([0, closed]);
  sample(undefined, 1, 0);
  expect(lids()).toEqual([0, 0]);
  sample(0.24, 1, 0);
  expect(lids()).toEqual([closed, 0]);
  sample(0.71, 0.8, 0);
  expect(lids()).toEqual([0, 0]);
  sample(0.69, 1.92, 2, true);
  expect(lids()).toEqual([0, closed]);
});
