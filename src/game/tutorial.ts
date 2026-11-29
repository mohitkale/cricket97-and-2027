export const LESSON_BALLS = 3;
export const instructions = {
  batting: [
    'Loft when Play now appears.',
    'Aim a shot into the gap.',
    'Watch the ball before you swing.',
  ],
  bowling: [
    'Aim the circle at a good length.',
    'Release while the meter is green.',
    'Try aiming just outside off stump.',
  ],
} as const;
export type Lesson = keyof typeof instructions;

export function lessonHint(lesson: Lesson, balls: number, succeeded: boolean) {
  return succeeded ? '' : (instructions[lesson][balls] ?? '');
}
