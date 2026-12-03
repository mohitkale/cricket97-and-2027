import type { PracticeAssist } from '../../game/pace-practice';
import type { Assist } from '../../sim/contact/strokes';

export const RETRO_ASSIST: Record<PracticeAssist, Assist> = {
  casual: { timingScale: 0.35, aim: 0.65, batWidth: 1.65 },
  classic: { timingScale: 0.62, aim: 0.32, batWidth: 1.3 },
  pro: { timingScale: 1, aim: 0, batWidth: 1 },
};
