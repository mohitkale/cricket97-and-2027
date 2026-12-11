import { readFile } from 'node:fs/promises';
import { Vector3 } from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { expect, test } from 'vitest';
import type { UmpireSignal } from '../game/umpire-signals';
import { asCharacter } from './character';
import { createUmpire } from './umpire';

test('officials breathe, blend both edges of a call and repeat it on a seek', async () => {
  const loader = new GLTFLoader();
  const load = async (file: string) => {
    const bytes = await readFile('assets/src/' + file + '.glb');
    return loader.parseAsync(Uint8Array.from(bytes).buffer, '');
  };
  const [body, ...files] = await Promise.all([
    load('characters/base-body'),
    load('clips/ual1-candidates'),
    load('clips/match-attention'),
    load('clips/over-officials'),
  ] as const);
  const clips = new Map(files.flatMap((file) => file.animations).map((clip) => [clip.name, clip]));
  const umpire = createUmpire(asCharacter(body.scene), clips, 'bowler', 'Umpire_Attention');
  const plan: UmpireSignal[] = [
    { signal: 'out', official: 'bowler', start: 1, end: 2.15, text: 'Out' },
  ];
  const hand = (time: number, side = 'r') => {
    umpire.sample(time, plan);
    return body.scene.getObjectByName('hand_' + side)!.getWorldPosition(new Vector3());
  };
  expect(hand(0).distanceTo(hand(0.6))).toBeGreaterThan(0.002);
  for (const signal of ['out', 'four', 'six', 'wide', 'leg-bye'] as const) {
    plan[0]!.signal = signal;
    expect(hand(0.999).distanceTo(hand(1.001))).toBeLessThan(0.005);
    const peak = hand(1.575);
    const other = hand(1.575, 'l');
    if (signal === 'out' || signal === 'six') {
      expect(
        body.scene.getObjectByName('index_04_leaf_r')!.getWorldPosition(new Vector3()).y,
      ).toBeGreaterThan(2);
      expect(peak.y).toBeGreaterThan(1.82);
    }
    if (signal === 'out') {
      const tip = body.scene.getObjectByName('index_04_leaf_r')!.getWorldPosition(new Vector3());
      const knuckle = body.scene.getObjectByName('index_01_r')!.getWorldPosition(new Vector3());
      expect(tip.sub(knuckle).normalize().y).toBeGreaterThan(0.96);
    }
    if (signal === 'out' || signal === 'four') expect(other.y).toBeLessThan(1.05);
    if (signal === 'six') expect(other.y).toBeGreaterThan(1.7);
    if (signal === 'wide') expect(other.x - peak.x).toBeGreaterThan(1.1);
    expect(hand(2.149).distanceTo(hand(2.151))).toBeLessThan(0.005);
    expect(hand(1.575).distanceTo(peak)).toBeLessThan(0.00001);
  }
});
