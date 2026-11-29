import { expect, test } from 'vitest';
import { playerAppearance } from './player-appearance';

test('a team roster keeps stable varied appearance inside sensible stature ranges', () => {
  for (const gender of ['male', 'female'] as const) {
    const figures = Array.from({ length: 11 }, (_, i) => ({
      number: i + 1,
      gender,
      team: 'India',
    }));
    const appearance = figures.map(playerAppearance);
    expect(figures.map(playerAppearance)).toEqual(appearance);
    expect(new Set(appearance.map(({ skin }) => skin.join(','))).size).toBe(4);
    expect(new Set(appearance.map(({ stature }) => stature)).size).toBe(4);
    for (const { stature } of appearance) {
      expect(stature).toBeGreaterThan(gender === 'male' ? 1.78 : 1.65);
      expect(stature).toBeLessThan(gender === 'male' ? 1.89 : 1.76);
    }
  }
});
