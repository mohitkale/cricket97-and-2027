import type { PracticeAssist } from '../game/pace-practice';
import { isTier, type Tier } from '../platform/tier';

export type MotionPreference = 'system' | 'reduce' | 'full';
export type CasualSpeed = 0.7 | 0.85 | 1;

export const DEFAULT_PREFERENCES = {
  assist: 'casual' as PracticeAssist,
  trail: true,
  sound: true,
  cheerCamera: true,
  scorerCamera: true,
  quality: 'auto' as Tier | 'auto',
  highContrast: false,
  motion: 'system' as MotionPreference,
  casualSpeed: 1 as CasualSpeed,
};
const KEY = 'cricket:preferences';

export function readPreferences() {
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(KEY) ?? 'null');
    if (!saved || typeof saved !== 'object') return DEFAULT_PREFERENCES;
    const assist =
      'assist' in saved && (saved.assist === 'classic' || saved.assist === 'pro')
        ? saved.assist
        : DEFAULT_PREFERENCES.assist;
    const trail = 'trail' in saved && typeof saved.trail === 'boolean' ? saved.trail : true;
    const quality =
      'quality' in saved && isTier(saved.quality) ? saved.quality : DEFAULT_PREFERENCES.quality;
    const sound = 'sound' in saved && typeof saved.sound === 'boolean' ? saved.sound : true;
    const highContrast = 'highContrast' in saved && saved.highContrast === true;
    const motion =
      'motion' in saved && (saved.motion === 'reduce' || saved.motion === 'full')
        ? saved.motion
        : DEFAULT_PREFERENCES.motion;
    const casualSpeed =
      'casualSpeed' in saved && (saved.casualSpeed === 0.7 || saved.casualSpeed === 0.85)
        ? saved.casualSpeed
        : DEFAULT_PREFERENCES.casualSpeed;
    const cheerCamera = !('cheerCamera' in saved && saved.cheerCamera === false);
    const scorerCamera = !('scorerCamera' in saved && saved.scorerCamera === false);
    return {
      assist,
      trail,
      quality,
      sound,
      highContrast,
      motion,
      casualSpeed,
      cheerCamera,
      scorerCamera,
    };
  } catch {
    return DEFAULT_PREFERENCES;
  }
}

export function writePreferences(preferences: typeof DEFAULT_PREFERENCES) {
  try {
    localStorage.setItem(KEY, JSON.stringify(preferences));
  } catch {
    // The game remains playable when storage is unavailable.
  }
}
