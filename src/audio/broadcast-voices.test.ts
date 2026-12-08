import { readFileSync, statSync } from 'node:fs';
import { expect, test } from 'vitest';
import transitions from '../../assets/src/audio/2027-voices-match.json';
import { defaultRoster, MODES, TEAMS, teamsForEdition } from '../game/match-setup';
import {
  broadcastLines,
  broadcastVoice,
  playerVoiceKey,
  transitionVoice,
  type VoiceBank,
} from './broadcast-voices';
import { type CommentaryKind, createCommentary } from './commentary';

const matchVoices = JSON.parse(
  readFileSync(
    new URL('../../public/assets/audio/2027-voices-match.json', import.meta.url),
    'utf8',
  ),
) as VoiceBank;
const lines = broadcastLines(matchVoices);

test('both commentary voices cover the original lines and default rosters', () => {
  const phrases = Object.values(lines ?? {}).flat();
  expect(phrases).toHaveLength(576);
  expect(new Set(phrases.map((line) => line.replace(/^\{\w+\}\. /, ''))).size).toBe(576);
  const files = new Set<string>();
  for (const segment of Object.values(matchVoices)) {
    expect(segment.duration).toBeGreaterThan(0.12);
    files.add(segment.file);
  }
  expect([...files].filter((file) => !file.includes('-match-'))).toHaveLength(36);
  for (const file of files)
    expect(
      statSync(new URL(`../../public/assets/audio/${file}`, import.meta.url)).size,
    ).toBeGreaterThan(1000);
  const names = new Set(
    TEAMS.flatMap((team) =>
      MODES.flatMap((mode) =>
        [
          ...defaultRoster(team, mode),
          ...(teamsForEdition('1997').includes(team) ? defaultRoster(team, mode, '1997') : []),
        ].map(({ name }) => name),
      ),
    ),
  );
  for (const name of names) {
    const first = name.split(' ', 1)[0];
    for (const role of ['lead', 'analyst'] as const) {
      expect(transitionVoice(matchVoices, playerVoiceKey(role, name))).toMatchObject({
        voice: role,
        text: first,
      });
    }
  }
  for (const [id, segment] of Object.entries(matchVoices)) {
    if (id.startsWith('name/')) {
      expect(segment.text).toMatch(/^\S+$/);
      expect(id).toBe(playerVoiceKey(segment.voice, segment.text));
    }
  }
});

test('player callouts use the first name with either a roster initial or a longer display name', () => {
  const line = matchVoices['dot/0'];
  if (!line) throw new Error('Missing dot-ball commentary');
  for (const displayName of ['Abhishek S.', 'Abhishek Custom Name', '  Abhishek   S.  ']) {
    expect(broadcastVoice(matchVoices, 'dot/0', displayName)?.clips).toEqual([
      matchVoices[`name/${line.voice}/Abhishek`],
      line,
    ]);
  }
  expect(broadcastVoice(matchVoices, 'dot/0', 'UnknownNameForFixture T.')?.clips).toEqual([line]);
});

test('match transition speech has a recorded lead segment for every caption', () => {
  for (const [id, text] of Object.entries(transitions)) {
    expect(transitionVoice(matchVoices, id)).toMatchObject({ text, voice: 'lead' });
  }
});

test('commentary does not reuse a line over 60 legal balls and extras', () => {
  const kinds: CommentaryKind[] = ['runs', 'dot', 'dot', 'boundary', 'wicket', 'extra'];
  for (let seed = 1; seed <= 40; seed++) {
    const commentary = createCommentary(seed, lines, 90);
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
        matchVoices,
        line.id,
        line.parts.find(({ kind }) => kind === 'name')?.value?.toString(),
      );
      if (!voice) throw new Error('Missing recorded commentary');
      voices.add(voice.role);
    }
    expect(voices).toEqual(new Set(['lead', 'analyst']));
  }
});
