import { expect, test } from 'vitest';
import { instructions, LESSON_BALLS, lessonHint } from './tutorial';

test('each lesson supplies one short hint per ball until the player succeeds', () => {
  for (const lesson of ['batting', 'bowling'] as const) {
    expect(instructions[lesson]).toHaveLength(LESSON_BALLS);
    for (let ball = 0; ball < LESSON_BALLS; ball++) {
      const hint = lessonHint(lesson, ball, false);
      expect(hint.split(' ').length).toBeLessThanOrEqual(8);
      expect(hint).toBeTruthy();
      expect(lessonHint(lesson, ball, true)).toBe('');
    }
    expect(lessonHint(lesson, LESSON_BALLS, false)).toBe('');
  }
});
