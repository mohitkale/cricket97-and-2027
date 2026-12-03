import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, statSync } from 'node:fs';

const rosters = JSON.parse(readFileSync(new URL('../src/rosters.json', import.meta.url), 'utf8'));
const profiles = Object.values(rosters).flat();

test('each classic squad member has a full name and handedness', () => {
  assert.equal(new Set(profiles.map(p => p.name)).size, profiles.length);
  for (const player of profiles) {
    assert.match(player.name, /\s/, `${player.name} should have a full name`);
    assert.ok(['left', 'right'].includes(player.bat));
    assert.ok(['left', 'right'].includes(player.bowl));
  }
});

test('every prerecorded commentary line used by the classic edition has a bundled clip', () => {
  const commentary = JSON.parse(
    readFileSync(new URL('../../assets/src/audio/legacy-commentary.json', import.meta.url), 'utf8'),
  );
  assert.ok(Object.hasOwn(commentary, 'Run out! The keeper takes the bails off.'));
  const sources = Object.values(commentary);
  assert.equal(new Set(sources).size, sources.length);
  for (const clip of sources) {
    assert.ok(statSync(new URL(`../../public/legacy/audio/${clip}.mp3`, import.meta.url)).size > 1000);
  }
});
