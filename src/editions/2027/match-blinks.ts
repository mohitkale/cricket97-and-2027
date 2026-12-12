import type { Object3D } from 'three';
import { playerMorph } from './player-appearance';
import { portraitBlink } from './player-reactions';

/** Stagger the portrait clip by actor and delivery. Leave time to reopen before release. */
export function createMatchBlinks(roots: Object3D[]) {
  const active: Object3D[] = [];
  return (elapsed: number | undefined, duration: number, delivery: number, walking = false) => {
    for (const root of active) playerMorph(root, 'Blink', 0);
    active.length = 0;
    if (elapsed === undefined || elapsed < 0 || elapsed >= duration) return;
    for (const [slot, root] of roots.entries()) {
      // Offset the walk so the same player doesn't immediately repeat the blink in the run-up.
      const delay = (slot * 0.47 + delivery * 0.67 + (walking ? 1.64 : 0)) % 3;
      // The first blink occupies 0.64–0.86 s of the authored clip.
      if (!root.visible || delay + 0.4 > duration) continue;
      const weight = portraitBlink(elapsed + 0.48 - delay);
      if (weight > 0) {
        playerMorph(root, 'Blink', weight);
        active.push(root);
      }
    }
  };
}
