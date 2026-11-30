import { statSync } from 'node:fs';
import { expect, test } from 'vitest';
import { defaultRoster, MODES, TEAMS } from '../game/match-setup';
import { broadcastLines, broadcastVoice, voiceSegments } from './broadcast-voices';
import { type CommentaryKind, createCommentary } from './commentary';

test('both commentary voices cover the original lines and default rosters', () => {
  const lines = Object.values(broadcastLines).flat();
  expect(lines).toHaveLength(576);
  expect(new Set(lines.map((line) => line.replace(/^\{\w+\}\. /, ''))).size).toBe(576);
  const files = new Set<string>();
  for (const segment of Object.values(voiceSegments)) {
    expect(segment.duration).toBeGreaterThan(0.12);
    files.add(segment.file);
  }
  expect(files.size).toBe(46);
  for (const file of files)
    expect(
      statSync(new URL(`../../public/assets/audio/${file}`, import.meta.url)).size,
    ).toBeGreaterThan(1000);
  const names = new Set(
    TEAMS.flatMap((team) =>
      MODES.flatMap((mode) => defaultRoster(team, mode).map(({ name }) => name)),
    ),
  );
  for (const name of names) {
    expect(voiceSegments[`name/lead/${name}`]?.voice).toBe('lead');
    expect(voiceSegments[`name/analyst/${name}`]?.voice).toBe('analyst');
  }
});

test('commentary does not reuse a line over 60 legal balls and extras', () => {
  const kinds: CommentaryKind[] = ['runs', 'dot', 'dot', 'boundary', 'wicket', 'extra'];
  for (let seed = 1; seed <= 40; seed++) {
    const commentary = createCommentary(seed, broadcastLines, 90);
    const spoken = new Set<string>();
    const voices = new Set<string>();
    for (let ball = 1; ball <= 69; ball++) {
      const kind = kinds[(ball * seed + Math.floor(ball / 4)) % kinds.length] ?? 'dot';
      const at = ball * 5;
      commentary.enqueue({
        kind,
        at,
        ball,
        batter: 'Avani Joshi',
        bowler: 'Alex Brannigan',
        runs: 0,
        score: [0, 0],
        result: 'a dot ball',
      });
      const line = commentary.advance(at);
      if (!line) throw new Error('Missing commentary line');
      expect(spoken.has(line.id)).toBe(false);
      spoken.add(line.id);
      const voice = broadcastVoice(
        line.id,
        line.parts.find(({ kind }) => kind === 'name')?.value?.toString(),
      );
      if (!voice) throw new Error('Missing recorded commentary');
      voices.add(voice.role);
    }
    expect(voices).toEqual(new Set(['lead', 'analyst']));
  }
});
