import { readFileSync } from 'node:fs';
import { expect, test } from 'vitest';
import sound from '../../assets/src/audio/stadium-sound.json';

test('authored crowd loops join one ordinary sample apart without a fade to silence', () => {
  const wave = readFileSync(
    new URL('../../public/assets/audio/stadium-sound.wav', import.meta.url),
  );
  const rate = wave.readUInt32LE(24);
  const amplitude = (sample: number) => wave.readInt16LE(44 + sample * 2);
  for (const { start, duration } of [sound.bed, sound.swell, sound.chant]) {
    const first = Math.round(start * rate);
    const last = first + Math.round(duration * rate) - 1;
    const seam = Math.abs(amplitude(first) - amplitude(last));
    let adjacent = 0;
    let power = 0;
    for (let frame = first; frame < first + 600; frame++) {
      const value = amplitude(frame);
      adjacent += (amplitude(frame + 1) - value) ** 2;
      power += value ** 2;
    }
    expect(seam).toBeLessThan(Math.sqrt(adjacent / 600) * 4);
    expect(Math.sqrt(power / 600)).toBeGreaterThan(200);
  }
});
