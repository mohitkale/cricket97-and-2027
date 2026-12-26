import { expect, test } from 'vitest';
import { frameScale, liveFrameRate, lowerResolution, minimumScale } from './broadcast-render';

test('the optional FPS readout counts real intervals including hitches but excludes pauses', () => {
  const sample = liveFrameRate();
  for (let i = 0; i < 60; i++) expect(sample((1000 * i) / 60)).toBeUndefined();
  expect(sample(1000)).toBe(60);
  for (let i = 1; i < 26; i++) sample(1000 + 20 * i);
  expect(sample(2000)).toBe(26);
  sample();
  expect(sample(19000)).toBeUndefined();
  for (let i = 1; i < 30; i++) sample(19000 + (1000 * i) / 30);
  expect(sample(20000)).toBe(30);
});

test('resolution responds to sustained slow frames and stays inside the selected tier', () => {
  expect(lowerResolution('desktop', 1, Array(120).fill(16))).toBe(1);
  expect(lowerResolution('desktop', 1, Array(119).fill(42))).toBe(1);
  expect(lowerResolution('desktop', 1, Array(120).fill(42))).toBe(0.89);
  expect(lowerResolution('phone', 0.69, Array(120).fill(46))).toBe(minimumScale('phone'));
  expect(lowerResolution('phone-low', 0.57, Array(120).fill(46))).toBe(minimumScale('phone-low'));
});

test('mobile adapts during the run-up, ignores pauses and recovers detail after sustained headroom', () => {
  for (const tier of ['phone', 'phone-low'] as const) {
    const scale = frameScale(tier);
    let at = 0;
    scale.observe(0);
    const frames = (count: number, ms: number) => {
      for (let i = 0; i < count; i++) scale.observe((at += ms));
    };
    frames(15, 17);
    frames(1, 185);
    frames(1, 2600);
    expect(scale.value).toBe(1);
    frames(16, 48);
    expect(scale.value).toBe(0.92);
    frames(16, 155);
    expect(scale.value).toBe(0.76);
    frames(96, 85);
    expect(scale.value).toBe(minimumScale(tier));
    frames(80, 33.34);
    frames(64, 16.67);
    expect(scale.value).toBe(minimumScale(tier));
    frames(16, 16.67);
    expect(scale.value).toBeCloseTo(minimumScale(tier) + 0.05);
    frames(960, 16.67);
    expect(scale.value).toBe(1);
  }
});

test('Auto desktop reacts within a slow delivery and keeps the manual desktop policy', () => {
  const auto = frameScale('desktop', true);
  const forced = frameScale('desktop');
  let now = 0;
  const frames = (count: number, ms: number) => {
    for (let i = 0; i < count; i++) {
      now += ms;
      auto.observe(now);
      forced.observe(now);
    }
  };
  frames(17, 16.67);
  frames(1, 180);
  frames(15, 16.67);
  frames(1, 3200);
  frames(15, 55);
  expect(auto.value).toBe(1);
  frames(1, 55);
  expect(auto.value).toBe(0.89);
  expect(forced.value).toBe(1);
  frames(64, 145);
  expect(auto.value).toBe(minimumScale('desktop'));
  expect(forced.value).toBe(1);
  frames(120, 16.67);
  expect(auto.value).toBe(minimumScale('desktop'));
  expect(forced.value).toBe(0.89);
});
