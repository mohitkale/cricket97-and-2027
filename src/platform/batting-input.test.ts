import { expect, test, vi } from 'vitest';
import {
  PRACTICE_TIMING,
  practiceArrival,
  practiceDelivery,
  practiceSwingError,
  practiceWindow,
} from '../game/pace-practice';
import { practiceFeed } from '../game/practice-feed';
import { ruleSet } from '../sim/rules/rule-sets';
import { bindBattingInput, directionalShot } from './batting-input';

test.each(['right', 'left'] as const)(
  'actual mixed-attack deliveries can be placed all around a %s-handed striker',
  (strikerHand) => {
    const sectors = [
      [0, -1],
      [1, -1],
      [1, 0],
      [1, 1],
      [0, 1],
      [-1, 1],
      [-1, 0],
      [-1, -1],
    ] as const;
    for (const [x, z] of sectors) {
      const shot = directionalShot(x, z, strikerHand);
      const options = {
        playerPlacement: true,
        strikerHand,
        feed: practiceFeed(0, 9, 'mixed', 'straight-drive', strikerHand),
      };
      const incoming = practiceDelivery(0, 'casual', undefined, 0, options);
      const arrival = practiceArrival(
        incoming.frames,
        shot.stroke,
        incoming.result.batterHit,
        true,
      );
      const press = practiceWindow(arrival, 'casual').opens + 0.23 * PRACTICE_TIMING.casual.speed;
      const { result, frames } = practiceDelivery(
        0,
        'casual',
        shot,
        practiceSwingError(press, arrival, 'casual'),
        options,
      );
      const contact = result.contact;
      expect(contact?.kind, `sector ${x},${z}`).toBe('middled');
      const after = frames.find(({ time }) => time >= (contact?.time ?? Infinity) + 0.03);
      if (!contact?.impact || !after) throw new Error('Missing shot trajectory');
      const dx = after.pos.x - contact.impact.centre.x;
      const dz = after.pos.z - contact.impact.centre.z;
      const alignment = (dx * x + dz * z) / (Math.hypot(dx, dz) * Math.hypot(x, z));
      expect(alignment).toBeGreaterThan(0.92);
    }
  },
);

test('the right-handed off-side drive gets through on varied match-length balls', () => {
  const shot = directionalShot(1, 0, 'right');
  let throughOffSide = 0;
  for (let ball = 0; ball < 12; ball++) {
    const options = {
      playerPlacement: true,
      strikerHand: 'right',
      rules: ruleSet('2027-t20', 5),
      feed: practiceFeed(ball, 9, 'mixed', 'straight-drive', 'right'),
    } as const;
    const incoming = practiceDelivery(ball, 'casual', undefined, 0, options);
    const arrival = practiceArrival(incoming.frames, shot.stroke, incoming.result.batterHit, true);
    const press = practiceWindow(arrival, 'casual').opens + 0.22 * PRACTICE_TIMING.casual.speed;
    const { result, frames } = practiceDelivery(
      ball,
      'casual',
      shot,
      practiceSwingError(press, arrival, 'casual'),
      options,
    );
    const hit = result.contact?.impact;
    if (!hit || result.contact?.kind === 'edge') continue;
    const after = frames.find(({ time }) => time >= (result.contact?.time ?? Infinity) + 0.03);
    if (after && after.pos.x - hit.centre.x > Math.abs(after.pos.z - hit.centre.z))
      throughOffSide++;
  }
  expect(throughOffSide).toBeGreaterThanOrEqual(9);
});

test('holding left through the batting cue can still steer a lofted off-side stroke', () => {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'performance'] });
  vi.stubGlobal('window', globalThis);
  try {
    const play = vi.fn();
    const controls = bindBattingInput(
      new EventTarget() as HTMLElement,
      play,
      () => 'right',
      () => play.mock.calls.length === 0,
    );
    controls.keyDown('left', false);
    vi.advanceTimersByTime(130);
    controls.keyDown('lofted-drive', false);
    expect(play).toHaveBeenNthCalledWith(
      2,
      { stroke: 'cover-drive', lofted: true, aim: { x: 1, z: 0 } },
      play.mock.calls[0]?.[1],
    );
    controls.keyUp('left');
    controls.keyDown('helicopter', false);
    expect(play).toHaveBeenCalledTimes(2);
  } finally {
    vi.unstubAllGlobals();
    vi.useRealTimers();
  }
});
