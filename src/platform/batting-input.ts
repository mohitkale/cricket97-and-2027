import type { StrokeId } from '../sim/contact/strokes';

type BattingCommand = {
  stroke: StrokeId;
  lofted: boolean;
  aim?: { x: number; z: number };
};

const keys: Record<string, BattingCommand['stroke']> = {
  KeyZ: 'hook',
  KeyX: 'pull',
  KeyC: 'cut',
  KeyV: 'flick',
  KeyB: 'sweep',
  KeyG: 'reverse-sweep',
  KeyN: 'glance',
  KeyM: 'helicopter',
};

const arrows: Record<string, { x: number; z: number }> = {
  ArrowLeft: { x: 1, z: 0 },
  ArrowRight: { x: -1, z: 0 },
  ArrowUp: { x: 0, z: -1 },
  ArrowDown: { x: 0, z: 1 },
};

export function directionalShot(
  x: number,
  z: number,
  hand: 'left' | 'right',
  lofted = false,
): BattingCommand {
  const distance = Math.hypot(x, z);
  if (!distance) return { stroke: 'forward-defence', lofted: false };
  const aim = { x: x / distance, z: z / distance };
  const leg = x === 0 || x > 0 === (hand === 'right');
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

export function editingBattingControl(target: EventTarget | null) {
  return (
    target instanceof HTMLElement && target.matches('input, select, textarea, [contenteditable]')
  );
}

export function bindBattingInput(
  stage: HTMLElement,
  play: (command: BattingCommand) => void,
  hand: () => 'left' | 'right' = () => 'right',
  ready: () => boolean = () => true,
) {
  let first: { x: number; z: number; held: boolean } | undefined;
  let waiting = 0;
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
  const keydown = (event: KeyboardEvent) => {
    if (
      event.repeat ||
      event.metaKey ||
      event.ctrlKey ||
      event.altKey ||
      editingBattingControl(event.target) ||
      !ready()
    )
      return;
    const arrow = arrows[event.code];
    if (arrow) {
      event.preventDefault();
      if (first) {
        first = { x: first.x + arrow.x, z: first.z + arrow.z, held: false };
        release();
      } else {
        first = { ...arrow, held: event.shiftKey };
        if (event.shiftKey) release();
        else waiting = window.setTimeout(release, 26);
      }
      return;
    }
    const lofted = event.code === 'Space';
    if ((lofted || event.code === 'Enter') && event.target instanceof HTMLButtonElement) return;
    const stroke = lofted
      ? 'lofted-drive'
      : event.code === 'Enter'
        ? 'straight-drive'
        : keys[event.code];
    if (!stroke) return;
    event.preventDefault();
    window.clearTimeout(waiting);
    first = undefined;
    play({ stroke, lofted });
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
    play(
      distance < 16
        ? { stroke: 'forward-defence', lofted: false }
        : directionalShot(-dx, dy, hand(), distance >= Math.min(105, stage.clientWidth * 0.25)),
    );
  };
  const cancel = () => {
    press = null;
  };
  window.addEventListener('keydown', keydown);
  stage.addEventListener('pointerdown', down);
  stage.addEventListener('pointerup', up);
  stage.addEventListener('pointercancel', cancel);
  return () => {
    window.clearTimeout(waiting);
    window.removeEventListener('keydown', keydown);
    stage.removeEventListener('pointerdown', down);
    stage.removeEventListener('pointerup', up);
    stage.removeEventListener('pointercancel', cancel);
  };
}
