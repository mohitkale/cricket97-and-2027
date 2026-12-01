import type { StrokeId } from '../sim/contact/strokes';

type BattingCommand = {
  stroke: StrokeId;
  lofted: boolean;
  aim?: { x: number; z: number };
};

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
) {
  let first: { x: number; z: number; held: boolean } | undefined;
  let waiting = 0;
  let chordTimer = 0;
  let keyAt: number | undefined;
  let helicopter = false;
  let glance = false;
  const chord = new Set<keyof typeof arrows>();
  const reset = () => {
    window.clearTimeout(chordTimer);
    window.clearTimeout(waiting);
    chord.clear();
    keyAt = undefined;
    helicopter = false;
    glance = false;
    first = undefined;
  };
  const isDirection = (value: string): value is keyof typeof arrows => Object.hasOwn(arrows, value);
  const playChord = () => {
    window.clearTimeout(chordTimer);
    const x = Number(chord.has('left')) - Number(chord.has('right'));
    const z = Number(chord.has('down')) - Number(chord.has('up'));
    const aimed = directionalShot(x, z, hand());
    const command: BattingCommand = helicopter
      ? { ...aimed, stroke: 'helicopter' }
      : x === 0 && z === 1 && !glance
        ? { stroke: 'forward-defence', lofted: false }
        : aimed;
    play(command, keyAt);
  };
  const keyDown = (key: string, fast: boolean) => {
    const now = performance.now();
    const merging = keyAt !== undefined && now - keyAt <= 95;
    if (!merging) {
      if (!ready()) return;
      reset();
      keyAt = now;
    }
    if (key === 'helicopter') {
      if (helicopter) return;
      helicopter = true;
    } else if (isDirection(key)) {
      if (chord.has(key)) return;
      chord.add(key);
      glance ||= fast;
    }
    if (merging) playChord();
    else chordTimer = window.setTimeout(playChord, 26);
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
    if (
      command.stroke === 'helicopter' &&
      chord.size &&
      keyAt !== undefined &&
      performance.now() - keyAt <= 95
    ) {
      helicopter = true;
      playChord();
    } else {
      reset();
      if (ready()) play(command);
    }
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
  return { aim, keyDown, reset, shot };
}
