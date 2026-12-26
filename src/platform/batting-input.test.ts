import { expect, test, vi } from 'vitest';
import {
  choosePlacedStroke,
  PRACTICE_TIMING,
  practiceArrival,
  practiceDelivery,
  practiceSwingError,
  practiceWindow,
} from '../game/pace-practice';
import { practiceFeed } from '../game/practice-feed';
import { ruleSet } from '../sim/rules/rule-sets';
import { PITCH } from '../sim/units';
import { advancingLoft, bindBattingInput, directionalShot } from './batting-input';
import { ringShot } from './shot-ring';

test('keyboard feedback is synchronous, preserves the chord and clears on cancellation', () => {
  vi.useFakeTimers({ toFake: ['performance', 'setTimeout', 'clearTimeout'] });
  vi.stubGlobal('window', globalThis);
  try {
    const play = vi.fn();
    const feedback = vi.fn();
    const controls = bindBattingInput(
      new EventTarget() as HTMLElement,
      play,
      () => 'right',
      () => true,
      true,
      feedback,
    );
    const first = performance.now();
    controls.keyDown('left', false);
    expect(feedback).toHaveBeenLastCalledWith('left');
    expect(play).not.toHaveBeenCalled();
    vi.advanceTimersByTime(28);
    controls.keyDown('up', false);
    expect(feedback).toHaveBeenLastCalledWith('up');
    vi.advanceTimersByTime(6);
    expect(play).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({ stroke: 'cover-drive' }),
      first,
    );
    expect(feedback).toHaveBeenLastCalledWith();
    controls.reset();
    controls.keyDown('hook', false);
    controls.reset();
    expect(feedback).toHaveBeenLastCalledWith();
    vi.advanceTimersByTime(100);
    expect(play).toHaveBeenCalledTimes(1);
  } finally {
    vi.unstubAllGlobals();
    vi.useRealTimers();
  }
});

test.each(['right', 'left'] as const)(
  'an advancing loft contacts earlier for a %s-hander',
  (strikerHand) => {
    const options = { playerPlacement: true, strikerHand };
    const advancing = practiceDelivery(0, 'casual', advancingLoft, 0, options);
    const standing = practiceDelivery(
      0,
      'casual',
      { stroke: 'lofted-drive', lofted: true },
      0,
      options,
    );
    const charged = advancing.result.contact?.impact;
    const normal = standing.result.contact?.impact;
    if (!charged || !normal) throw new Error('Both lofts should connect with the full delivery');
    expect(charged.centre.z).toBeLessThan(normal.centre.z - 0.55);
    expect(advancing.batting).toMatchObject(advancingLoft);
  },
);

test('Shift + Up requests the advancing loft only when enabled', () => {
  vi.useFakeTimers();
  vi.stubGlobal('window', globalThis);
  try {
    for (const enabled of [true, false]) {
      const play = vi.fn();
      const controls = bindBattingInput(
        new EventTarget() as HTMLElement,
        play,
        () => 'right',
        () => true,
        enabled,
      );
      controls.keyDown('up', true);
      vi.advanceTimersByTime(38);
      expect(play.mock.calls[0]?.[0]).toMatchObject(
        enabled ? advancingLoft : { stroke: 'straight-drive', lofted: false },
      );
    }
  } finally {
    vi.unstubAllGlobals();
    vi.useRealTimers();
  }
});

test('2027 resolves a diagonal or a specialist loft as one chord regardless of key order', () => {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'performance'] });
  vi.stubGlobal('window', globalThis);
  try {
    const play = vi.fn();
    const controls = bindBattingInput(
      new EventTarget() as HTMLElement,
      play,
      () => 'right',
      () => true,
      true,
    );
    const sequences = [
      [['left', 'up'], 'cover-drive', false, Math.SQRT1_2, -Math.SQRT1_2],
      [['up', 'right'], 'on-drive', false, -Math.SQRT1_2, -Math.SQRT1_2],
      [['left', 'hook', 'lofted-drive'], 'hook', true, 1, 0],
      [['lofted-drive', 'helicopter', 'left'], 'helicopter', true, 1, 0],
    ] as const;
    for (const [keys, stroke, lofted, x, z] of sequences) {
      controls.reset();
      play.mockClear();
      for (const key of keys) {
        controls.keyDown(key, false);
        vi.advanceTimersByTime(10);
      }
      vi.advanceTimersByTime(15);
      expect(play).toHaveBeenCalledTimes(1);
      const [shot, keyAt] = play.mock.calls[0] ?? [];
      expect(shot).toMatchObject({ stroke, lofted });
      expect(shot.aim.x).toBeCloseTo(x, 10);
      expect(shot.aim.z).toBeCloseTo(z, 10);
      expect(keyAt).toBeLessThan(performance.now());
    }
  } finally {
    vi.unstubAllGlobals();
    vi.useRealTimers();
  }
});

test.each(['right', 'left'] as const)(
  'directed specialist lofts adapt to playable deliveries for a %s-hander',
  (hand) => {
    for (const stroke of ['hook', 'helicopter'] as const) {
      let playable = 0;
      for (let ball = 0; ball < 12; ball++) {
        const options = {
          playerPlacement: true,
          strikerHand: hand,
          rules: ruleSet('2027-t20', 5),
          feed: practiceFeed(ball, 9, 'mixed', 'straight-drive', hand),
        };
        const incoming = practiceDelivery(ball, 'casual', undefined, 0, options);
        if (incoming.result.outcome.illegal) continue;
        playable++;
        const aim = { x: hand === 'right' ? 1 : -1, z: 0 };
        const shot = choosePlacedStroke({ stroke, aim, lofted: true }, incoming.frames, hand);
        expect(
          practiceDelivery(ball, 'casual', shot, 0, options).result.contact?.impact,
          `${stroke} on delivery ${ball}`,
        ).toBeTruthy();
      }
      expect(playable).toBeGreaterThanOrEqual(9);
    }
  },
);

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

test.each(['right', 'left'] as const)(
  'a %s-hander can reach a wider off-side ball while a genuine wide stays out of reach',
  (strikerHand) => {
    const off = strikerHand === 'right' ? 1 : -1;
    const aimed = directionalShot(off, -0.24, strikerHand);
    const feed = practiceFeed(0, 9, 'stock', 'cover-drive', strikerHand);
    function play(x: number) {
      const options = {
        strikerHand,
        playerPlacement: true,
        rules: ruleSet('2027-t20', 5),
        feed: {
          ...feed,
          intent: { ...feed.intent, pitchTarget: { x: x * off, z: PITCH.length - 4.2 } },
        },
      };
      const preview = practiceDelivery(0, 'casual', undefined, 0, options);
      const shot = choosePlacedStroke(aimed, preview.frames, strikerHand);
      return practiceDelivery(0, 'casual', shot, 0, options);
    }
    const wideLine = play(0.84);
    const impact = wideLine.result.contact?.impact;
    if (!impact) throw new Error('The reaching off-side stroke missed a playable ball');
    const after = wideLine.frames.find(
      ({ time }) => time >= (wideLine.result.contact?.time ?? Infinity) + 0.025,
    );
    expect((after?.pos.x ?? 0) * off).toBeGreaterThan(impact.centre.x * off + 0.12);
    expect(play(1.42).result.contact?.impact ?? null).toBeNull();
  },
);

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

test('the phone ring maps continuous screen bearings to the pitch and clears at its centre', () => {
  for (const hand of ['right', 'left'] as const) {
    expect(ringShot(6, 8, 64, hand)).toBeUndefined();
    for (const [dx, dy] of [
      [0, -50],
      [-24, -46],
      [48, -19],
      [-40, 0],
      [0, 65],
      [43, 50],
      [-32, 52],
      [60, 0],
    ] as const) {
      const shot = ringShot(dx, dy, 64, hand)!;
      expect(shot).toEqual(directionalShot(-dx, dy, hand));
      expect(shot.aim?.x).toBeCloseTo(-dx / Math.hypot(dx, dy));
      expect(shot.aim?.z).toBeCloseTo(dy / Math.hypot(dx, dy));
    }
  }
});
