import { directionalShot } from './batting-input';

type Hand = 'left' | 'right';
type Shot = ReturnType<typeof directionalShot>;

// The camera looks from the bowler's end. Up is straight back past the bowler.
// Keep the continuous bearing, even between the eight accessible presets.
export function ringShot(dx: number, dy: number, radius: number, hand: Hand) {
  if (Math.hypot(dx, dy) <= radius * 0.34) return;
  return directionalShot(-dx, dy, hand);
}

export function bindShotRing(host: HTMLElement, hand: () => Hand, play: (shot?: Shot) => void) {
  const ring = document.createElement('div');
  ring.id = 'shot-ring';
  ring.setAttribute('role', 'group');
  ring.setAttribute('aria-label', 'Aim a shot. Tap or drag. Up is straight past the bowler.');
  host.before(ring);
  let pointer: number | undefined;
  let aimed: Shot | undefined;
  function select(shot?: Shot) {
    aimed = shot;
    const aim = shot?.aim;
    ring.toggleAttribute('data-aimed', !!aim);
    centre.textContent = aim ? 'Undo' : 'Aim';
    if (aim) ring.style.setProperty('--angle', Math.atan2(-aim.x, -aim.z) + 'rad');
    play(shot);
  }
  function button(label: string, activate: () => void) {
    const key = document.createElement('button');
    key.type = 'button';
    key.setAttribute('aria-label', label);
    // Pointer selection already happened on press. Keep keyboard and AT activation.
    key.onclick = (event) => {
      if (!event.detail) activate();
    };
    ring.append(key);
    return key;
  }
  const centre = button('Clear queued shot', () => select());
  [
    'Straight',
    'Forward right',
    'Right',
    'Behind right',
    'Behind',
    'Behind left',
    'Left',
    'Forward left',
  ].forEach((label, i) => {
    const angle = (i * Math.PI) / 4;
    const key = button('Play ' + label.toLowerCase(), () =>
      select(ringShot(Math.round(Math.sin(angle)), -Math.round(Math.cos(angle)), 1, hand())),
    );
    key.style.setProperty('--bearing', angle + 'rad');
  });
  const move = (e: PointerEvent) => {
    if (e.pointerId !== pointer) return;
    const { left, top, width } = ring.getBoundingClientRect();
    if (!width) return;
    const r = width / 2;
    select(ringShot(e.clientX - left - r, e.clientY - top - r, r, hand()));
  };
  ring.onpointerdown = (e) => {
    if (pointer !== undefined || e.button !== 0) return;
    pointer = e.pointerId;
    ring.setPointerCapture(pointer);
    move(e);
  };
  ring.onpointermove = move;
  const end = (e: PointerEvent) => {
    if (e.pointerId === pointer) pointer = undefined;
  };
  ring.onpointerup = ring.onpointercancel = ring.onlostpointercapture = end;
  // A second finger may not produce a click while the first steers.
  host.addEventListener('pointerdown', (e) => {
    if (pointer === undefined || e.isPrimary || !(e.target instanceof Element)) return;
    const target = e.target.closest('button');
    if (target) {
      e.preventDefault();
      target.click();
    }
  });
  return {
    get shot() {
      return aimed;
    },
    reset() {
      pointer = undefined;
      aimed = undefined;
      centre.textContent = 'Aim';
      ring.removeAttribute('data-aimed');
    },
  };
}
