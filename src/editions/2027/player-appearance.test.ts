import { expect, test } from 'vitest';
import { defaultRoster, parseRoster, SKIN_TONES } from '../../game/match-setup';
import { playerAppearance } from './player-appearance';
import { rosterKit } from './team-kits';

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
      expect(stature).toBeGreaterThanOrEqual(1.626);
      expect(stature).toBeLessThanOrEqual(1.93);
    }
  }
});

test('each shirt has a reproducible face through renames and kit changes', () => {
  for (const gender of ['male', 'female'] as const) {
    const squad = Array.from({ length: 13 }, (_, slot) => ({
      team: 'India',
      gender,
      number: slot + 1,
    }));
    const faces = squad.map((player) => playerAppearance(player).face);
    expect(new Set(faces.map((face) => JSON.stringify(face))).size).toBe(squad.length);
    for (const [slot, player] of squad.entries()) {
      const edited = { ...player, name: 'Edited surname', wearsHelmet: true };
      expect(playerAppearance(edited).face).toEqual(faces[slot]);
      expect(playerAppearance({ ...player, team: 'England' }).face).not.toEqual(faces[slot]);
    }
  }
});

test('teammates keep uniform head proportions and a range of cuts and expression profiles', () => {
  for (const gender of ['male', 'female'] as const) {
    const people = Array.from({ length: 11 }, (_, i) =>
      playerAppearance({ team: 'India', gender, number: i + 1 }),
    );
    expect(new Set(people.map((p) => p.hairstyle)).size).toBeGreaterThanOrEqual(3);
    expect(new Set(people.map((p) => p.manner)).size).toBe(3);
    for (const player of people) {
      expect(Object.values(player.face).every((w) => Math.abs(w) <= 0.45)).toBe(true);
      expect(player.face).not.toHaveProperty('FaceLength');
    }
  }
});

test('a complexion follows its shirt through roster edits and export without changing the face', () => {
  const roster = defaultRoster('India', 'mixed');
  const first = roster[0]!;
  const original = playerAppearance(rosterKit('India', first));
  const colors = new Set<string>();
  for (const tone of SKIN_TONES) {
    const edited = [{ ...first, name: 'Edited', tone }, ...roster.slice(1)];
    const saved = parseRoster(JSON.parse(JSON.stringify(edited)), 'India', 'mixed');
    const appearance = playerAppearance(rosterKit('India', saved[0]!));
    expect(appearance.face).toEqual(original.face);
    expect(appearance.skin).toEqual(playerAppearance(rosterKit('West Indies', saved[0]!)).skin);
    colors.add(appearance.skin.join(','));
  }
  expect(colors.size).toBe(SKIN_TONES.length);
  expect(() =>
    parseRoster([{ ...first, tone: 'invalid' }, ...roster.slice(1)], 'India', 'mixed'),
  ).toThrow();
});
