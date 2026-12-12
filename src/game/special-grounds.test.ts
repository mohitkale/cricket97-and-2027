import { expect, test, vi } from 'vitest';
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
