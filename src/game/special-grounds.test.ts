import { expect, test, vi } from 'vitest';
import { createBall, groundEnvironment, stepBall } from '../sim/ball/ball';
import { SURFACES } from '../sim/ball/coefficients';
import { SIM_DT } from '../sim/units';
import { DEFAULT_SETUP, readMatchSetup, saveMatchSetup } from './match-setup';
import { SPECIAL, specialGround } from './special-grounds';
import { stadiumSeats } from './stadium-seating';
import { VENUES } from './venues';

test('special ground links only select registered locations', () => {
  for (const key of ['stadium', 'oval', 'constructor', '__proto__', ''])
    expect(specialGround(key)).toBeUndefined();
});
test.each(Object.keys(SPECIAL) as (keyof typeof SPECIAL)[])(
  '%s keeps editable conditions, spectator seating and a saved venue',
  (venue) => {
    const { pitch, light, asset } = SPECIAL[venue];
    expect(VENUES[venue].asset).toBe(asset);
    expect(stadiumSeats(venue, true).length).toBeGreaterThan(0);
    const store = new Map<string, string>();
    vi.stubGlobal('localStorage', {
      setItem: store.set.bind(store),
      getItem: store.get.bind(store),
    });
    try {
      const setup = { ...DEFAULT_SETUP, venue, surface: pitch, lighting: light };
      saveMatchSetup(setup);
      expect(readMatchSetup()).toEqual(setup);
      const custom = { ...setup, surface: 'standard', lighting: 'dusk' } as const;
      saveMatchSetup(custom);
      expect(readMatchSetup()).toEqual(custom);
    } finally {
      vi.unstubAllGlobals();
    }
  },
);

test('the same ball slows most in sand and travels farthest on paving, with the same pitch', () => {
  const distance = (venue: keyof typeof SPECIAL) => {
    const env = groundEnvironment('green', SPECIAL[venue].profile);
    expect(env.surfaceAt(0, 10)).toBe(SURFACES.green);
    const ball = createBall({ x: 5, y: 0.036, z: 10 }, { x: 12, y: 0, z: 0 });
    ball.rolling = true;
    for (let i = 0; i < 1200; i++) stepBall(ball, SIM_DT, env);
    return ball.pos.x - 5;
  };
  const ordered = (['beach', 'lagaan', 'dome', 'rooftop', 'gully'] as const).map(distance);
  expect(distance('offshore')).toBe(distance('rooftop'));
  for (let i = 1; i < ordered.length; i++) expect(ordered[i]).toBeGreaterThan(ordered[i - 1]!);
});
