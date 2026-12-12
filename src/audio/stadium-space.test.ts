import { expect, test } from 'vitest';
import { acoustics, reflectionChannel } from './stadium-space';

test('open sides sound quieter and reflect less of the field than a closed roof', () => {
  const open = acoustics('dharamshala');
  const bowl = acoustics('ahmedabad');
  const dome = acoustics('dome');
  expect(open.crowd).toBeLessThan(bowl.crowd);
  expect(bowl.crowd).toBeLessThanOrEqual(dome.crowd);
  expect(open.returnGain).toBeLessThan(bowl.returnGain);
  expect(bowl.returnGain).toBeLessThan(dome.returnGain);
  expect(dome.paths[0]!).toBeLessThan(bowl.paths[0]!);
  for (const scene of [open, bowl, dome, acoustics('gully')]) {
    expect(scene.paths.length).toBeGreaterThanOrEqual(2);
    for (const metres of scene.paths) {
      expect(metres / 343).toBeGreaterThan(0);
      expect(metres / 343).toBeLessThan(0.5);
    }
  }
  for (const field of ['beach', 'offshore', 'rooftop', 'lagaan']) {
    expect(acoustics(field).paths).toHaveLength(0);
    expect(acoustics(field).crowd).toBeLessThan(open.crowd);
  }
});

test('room responses have a silent lead-in, diffuse stereo returns and repeatable decay', () => {
  for (const rate of [24000, 48000]) {
    const response = reflectionChannel('dome', rate, 0);
    const right = reflectionChannel('dome', rate, 1);
    const start = Math.round((56 / 343) * rate);
    expect(response.findIndex((x) => x !== 0)).toBe(start);
    expect(response[start]!).toBeGreaterThan(right[start]!);
    expect(response[start + 100]).not.toEqual(right[start + 100]);
    expect(response[start + 100]).toEqual(reflectionChannel('dome', rate, 0)[start + 100]);
    expect(response.slice(Math.ceil(0.66 * rate)).every((value) => value === 0)).toBe(true);
    const power = response.reduce((sum, value) => sum + value ** 2, 0);
    expect(power).toBeGreaterThan(0.02);
    expect(power).toBeLessThan(0.1);
  }
});
