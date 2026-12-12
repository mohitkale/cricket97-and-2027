import type { StrokeId } from '../sim/contact/strokes';

type BattingCommand = {
  stroke: StrokeId;
  lofted: boolean;
  aim?: { x: number; z: number };
  advance?: boolean;
};

export const advancingLoft = {
  stroke: 'lofted-drive',
  lofted: true,
  advance: true,
} as const satisfies BattingCommand;

const arrows = {
  left: { x: 1, z: 0 },
  right: { x: -1, z: 0 },
  up: { x: 0, z: -1 },
  down: { x: 0, z: 1 },
} as const;

export type BattingArrow = keyof typeof arrows;

export function arrowShot(direction: BattingArrow, hand: 'left' | 'right'): BattingCommand {
  if (direction === 'down') return { stroke: 'forward-defence', lofted: false };
  const { x, z } = arrows[direction];
  return directionalShot(x, z, hand);
}

export function directionalShot(
  x: number,
  z: number,
  hand: 'left' | 'right',
  lofted = false,
): BattingCommand {
  const distance = Math.hypot(x, z);
  if (!distance) return { stroke: 'forward-defence', lofted: false };
  const aim = { x: x / distance, z: z / distance };
  // The bowler-end camera projects positive pitch X to the left.
  const leg = x === 0 || x < 0 === (hand === 'right');
  const stroke =
    aim.z > 0.25
      ? leg
        ? 'glance'
        : 'cut'
      : Math.abs(aim.x) < 0.22
        ? 'straight-drive'
        : leg
          ? 'on-drive'
          : 'cover-drive';
  return { stroke, lofted, aim };
}

export function bindBattingInput(
  stage: HTMLElement,
  play: (command: BattingCommand, keyAt?: number) => void,
  hand: () => 'left' | 'right' = () => 'right',
  ready: () => boolean = () => true,
  modern = false,
  preview?: (key?: BattingArrow | StrokeId) => void,
) {
  let first: { x: number; z: number; held: boolean } | undefined;
  let waiting = 0;
  let chordTimer = 0;
  let keyAt: number | undefined;
  let stroke: StrokeId | undefined;
  let loft = false;
  let glance = false;
  let advance = false;
  const chord = new Set<BattingArrow>();
  const heldKeys = new Set<BattingArrow>();
  const clearChord = () => {
    window.clearTimeout(chordTimer);
    if (chordTimer && modern) preview?.();
    chordTimer = 0;
    window.clearTimeout(waiting);
    chord.clear();
    keyAt = undefined;
    stroke = undefined;
    loft = false;
    glance = false;
    advance = false;
    first = undefined;
  };
  const reset = () => {
    clearChord();
    heldKeys.clear();
  };
  const isDirection = (value: string): value is BattingArrow => Object.hasOwn(arrows, value);
  const keyUp = (key: string) => {
    if (isDirection(key)) heldKeys.delete(key);
  };
  const playChord = () => {
    window.clearTimeout(chordTimer);
    if (chordTimer && modern) preview?.();
    chordTimer = 0;
    if (advance) {
      play(advancingLoft, keyAt);
      return;
    }
    const x = Number(chord.has('left')) - Number(chord.has('right'));
    const z = Number(chord.has('down')) - Number(chord.has('up'));
    const lofted = modern ? loft : stroke === 'lofted-drive';
    const selected =
      modern && lofted && (!stroke || stroke === 'straight-drive') ? 'lofted-drive' : stroke;
    const generic = selected === 'straight-drive' || selected === 'lofted-drive';
    const aimed = directionalShot(x, z, hand(), lofted);
    const command: BattingCommand =
      selected && (!generic || !aimed.aim)
        ? { ...aimed, stroke: selected, lofted }
        : x === 0 && z === 1 && !glance && !generic && !lofted
          ? { stroke: 'forward-defence', lofted: false }
          : aimed;
    play(command, keyAt);
  };
  const keyDown = (key: BattingArrow | StrokeId, fast: boolean) => {
    const now = performance.now();
    const direction = isDirection(key);
    // A held aim can still steer the swing until the match locks contact.
    const merging =
      keyAt !== undefined && (now - keyAt <= 95 || (!direction && heldKeys.size > 0 && !ready()));
    if (direction) heldKeys.add(key);
    if (!merging) {
      if (!ready()) return;
      clearChord();
      keyAt = now;
      for (const direction of heldKeys) chord.add(direction);
    }
    if (direction) {
      if (merging && chord.has(key)) return;
      chord.add(key);
      glance ||= fast;
      advance ||= modern && fast && key === 'up';
    } else if (modern && key === 'lofted-drive') {
      if (loft) return;
      loft = true;
    } else {
      if (stroke === key) return;
      stroke = key;
    }
    // Acknowledge the input immediately while preserving the entire chord
    // window and the original press time for the simulated stroke.
    if (!merging) {
      chordTimer = window.setTimeout(playChord, modern ? 34 : 26);
      if (modern) preview?.(key);
    } else if (!modern || !chordTimer) playChord();
    else preview?.(key);
  };
  const release = () => {
    window.clearTimeout(waiting);
    const aim = first;
    first = undefined;
    if (!aim || !ready()) return;
    play(
      aim.x === 0 && aim.z === 1 && !aim.held
        ? { stroke: 'forward-defence', lofted: false }
        : directionalShot(aim.x, aim.z, hand()),
    );
  };
  const aim = (direction: keyof typeof arrows, held: boolean) => {
    if (!ready()) return;
    const arrow = arrows[direction];
    if (first) {
      first = { x: first.x + arrow.x, z: first.z + arrow.z, held: false };
      release();
    } else {
      first = { ...arrow, held };
      if (held) release();
      else waiting = window.setTimeout(release, 26);
    }
  };
  const shot = (command: BattingCommand) => {
    reset();
    if (ready()) play(command);
  };
  let press: { id: number; x: number; y: number } | null = null;
  const down = (event: PointerEvent) => {
    if (!event.isPrimary || event.target !== stage) return;
    press = { id: event.pointerId, x: event.clientX, y: event.clientY };
    stage.setPointerCapture(event.pointerId);
  };
  const up = (event: PointerEvent) => {
    if (!press || press.id !== event.pointerId) return;
    const dx = event.clientX - press.x;
    const dy = event.clientY - press.y;
    const distance = Math.hypot(dx, dy);
    press = null;
    if (!ready()) return;
    if (modern && dy < -Math.min(152, stage.clientHeight * 0.32) && Math.abs(dx) < -dy * 0.23) {
      shot(advancingLoft);
      return;
    }
    shot(
      distance < 16
        ? { stroke: 'forward-defence', lofted: false }
        : directionalShot(-dx, dy, hand(), distance >= Math.min(105, stage.clientWidth * 0.25)),
    );
  };
  const cancel = () => {
    press = null;
  };
  stage.addEventListener('pointerdown', down);
  stage.addEventListener('pointerup', up);
  stage.addEventListener('pointercancel', cancel);
  return { aim, keyDown, keyUp, reset, shot };
}
