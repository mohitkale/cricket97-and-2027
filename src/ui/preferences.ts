import type { PracticeAssist } from '../game/pace-practice';

export const DEFAULT_PREFERENCES = { assist: 'casual' as PracticeAssist, trail: true };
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
    return { assist, trail };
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
