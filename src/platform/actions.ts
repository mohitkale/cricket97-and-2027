export const ACTIONS = {
  primary: { key: 'Enter', label: 'Start or play shot' },
  loft: { key: 'Space', label: 'Loft or release' },
  left: { key: 'ArrowLeft', label: 'Aim left' },
  right: { key: 'ArrowRight', label: 'Aim right' },
  up: { key: 'ArrowUp', label: 'Aim up' },
  down: { key: 'ArrowDown', label: 'Aim down' },
  run: { key: 'KeyR', label: 'Run or cancel' },
  pause: { key: 'Escape', label: 'Pause' },
  hook: { key: 'KeyZ', label: 'Hook' },
  pull: { key: 'KeyX', label: 'Pull' },
  cut: { key: 'KeyC', label: 'Cut' },
  flick: { key: 'KeyV', label: 'Flick' },
  sweep: { key: 'KeyB', label: 'Sweep' },
  'reverse-sweep': { key: 'KeyG', label: 'Reverse sweep' },
  glance: { key: 'KeyN', label: 'Glance' },
  helicopter: { key: 'KeyM', label: 'Helicopter' },
} as const;
export type Action = keyof typeof ACTIONS;
export type KeyMap = Record<Action, string>;
export type PadAction = Action | 'back' | 'previous' | 'next';
const KEY = 'cricket:controls';
const names = Object.keys(ACTIONS) as Action[];
const directions: ReadonlySet<PadAction> = new Set(['left', 'right', 'up', 'down']);

export function defaultKeys(): KeyMap {
  return Object.fromEntries(names.map((name) => [name, ACTIONS[name].key])) as KeyMap;
}
export function shortcutName(code: string) {
  return code.replace(/^(Key|Digit)/, '');
}

export function shortcutHint(code: string) {
  switch (code) {
    case 'ArrowLeft':
      return '←';
    case 'ArrowRight':
      return '→';
    case 'ArrowUp':
      return '↑';
    case 'ArrowDown':
      return '↓';
    default:
      return shortcutName(code);
  }
}

export function validKey(code: string) {
  return /^(Key[A-Z]|Digit[0-9]|Arrow(Up|Down|Left|Right)|Enter|Space|Escape)$/.test(code);
}
export function withKey(keys: KeyMap, action: Action, code: string): KeyMap {
  if (!validKey(code)) return keys;
  const previous = names.find((name) => keys[name] === code);
  return { ...keys, ...(previous && { [previous]: keys[action] }), [action]: code };
}
export function loadKeys() {
  let keys = defaultKeys();
  try {
    const stored: unknown = JSON.parse(localStorage.getItem(KEY) ?? 'null');
    if (!stored || typeof stored !== 'object') return keys;
    for (const name of names) {
      const code: unknown = Reflect.get(stored, name);
      if (typeof code === 'string') keys = withKey(keys, name, code);
    }
  } catch {
    // Storage access is optional.
  }
  return keys;
}
export function saveKeys(keys: KeyMap) {
  try {
    localStorage.setItem(KEY, JSON.stringify(keys));
  } catch {
    // The current session can still use the new mapping.
  }
}
export function bindKeys(
  keys: KeyMap,
  listener: (action: Action, repeat: boolean, fast: boolean, amount: number) => boolean,
  reset?: () => void,
  released?: (action: Action) => void,
) {
  const held = new Map<string, { action: Action; began: number; updated: number }>();
  let frame = 0;
  let fast = false;
  function repeat(now: number) {
    frame = 0;
    for (const key of held.values()) {
      const seconds = Math.min(0.05, (now - Math.max(key.updated, key.began + 110)) / 1000);
      key.updated = now;
      if (seconds > 0) listener(key.action, true, fast, seconds * 12);
    }
    if (held.size) frame = requestAnimationFrame(repeat);
  }
  const handle = (event: KeyboardEvent) => {
    if (event.defaultPrevented || event.altKey || event.metaKey || event.ctrlKey) return;
    if (
      event.target instanceof HTMLElement &&
      event.target.matches('input, textarea, select, [contenteditable]')
    )
      return;
    fast = event.shiftKey;
    const action = names.find((name) => keys[name] === event.code);
    if (!action) return;
    if (event.repeat) {
      if (held.has(event.code)) event.preventDefault();
      return;
    }
    if (!listener(action, false, fast, 1)) return;
    event.preventDefault();
    if (directions.has(action)) {
      const now = performance.now();
      held.set(event.code, { action, began: now, updated: now });
      if (!frame) frame = requestAnimationFrame(repeat);
    }
  };
  const release = (event: KeyboardEvent) => {
    fast = event.shiftKey;
    const key = held.get(event.code);
    if (key) released?.(key.action);
    held.delete(event.code);
  };
  const clear = () => {
    held.clear();
    cancelAnimationFrame(frame);
    frame = 0;
    reset?.();
  };
  window.addEventListener('keydown', handle);
  window.addEventListener('keyup', release);
  window.addEventListener('blur', clear);
  return () => {
    clear();
    window.removeEventListener('keydown', handle);
    window.removeEventListener('keyup', release);
    window.removeEventListener('blur', clear);
  };
}

export function padActions(pad: Pick<Gamepad, 'axes' | 'buttons'>): ReadonlySet<PadAction> {
  const pressed = (i: number) => pad.buttons[i]?.pressed === true;
  const [x = 0, y = 0] = pad.axes;
  const active = new Set<PadAction>();
  if (pressed(0)) active.add('primary');
  if (pressed(1)) active.add('back');
  if (pressed(2)) active.add('loft');
  if (pressed(3)) active.add('run');
  if (pressed(4)) active.add('previous');
  if (pressed(5)) active.add('next');
  if (pressed(9)) active.add('pause');
  if (pressed(12) || y < -0.45) active.add('up');
  if (pressed(13) || y > 0.45) active.add('down');
  if (pressed(14) || x < -0.45) active.add('left');
  if (pressed(15) || x > 0.45) active.add('right');
  return active;
}

function standardGamepad() {
  try {
    return [...(navigator.getGamepads?.() ?? [])].find((device) => device?.mapping === 'standard');
  } catch {
    // The browser can restrict the Gamepad API in embedded contexts.
    return undefined;
  }
}

export function batContactFeedback() {
  const vibrate = () => navigator.vibrate?.(16);
  const actuator = standardGamepad()?.vibrationActuator;
  if (!actuator?.playEffect) {
    vibrate();
    return;
  }
  void actuator
    .playEffect('dual-rumble', { duration: 16, weakMagnitude: 0.35, strongMagnitude: 0 })
    .catch(vibrate);
}

export function bindPad(listener: (action: PadAction, repeat: boolean) => void) {
  if (!navigator.getGamepads) return () => {};
  const repeatedAt = new Map<PadAction, number>();
  let frame = requestAnimationFrame(poll);
  function poll(now: number) {
    const pad = standardGamepad();
    const pressed = pad && !document.hidden ? padActions(pad) : new Set<PadAction>();
    for (const action of repeatedAt.keys()) {
      if (!pressed.has(action)) repeatedAt.delete(action);
    }
    for (const action of pressed) {
      const next = repeatedAt.get(action);
      const repeat = next !== undefined;
      if (!repeat || (directions.has(action) && now >= next)) {
        listener(action, repeat);
        repeatedAt.set(action, now + (repeat ? 78 : 265));
      }
    }
    frame = requestAnimationFrame(poll);
  }
  return () => cancelAnimationFrame(frame);
}

/** Move a focused HTML menu with the pad without overriding native keyboard navigation. */
export function navigatePad(action: PadAction, root: ParentNode) {
  if (action !== 'primary' && action !== 'next' && action !== 'previous' && !directions.has(action))
    return;
  const controls = [
    ...root.querySelectorAll<HTMLElement>(
      'button:not(:disabled), a[href], select:not(:disabled), input:not(:disabled)',
    ),
  ].filter((control) => !control.closest('[hidden]') && control.getClientRects().length > 0);
  if (!controls.length) return;
  const index = controls.findIndex((control) => control === document.activeElement);
  const current = controls[index];
  if (action === 'primary') {
    if (current && !(current instanceof HTMLSelectElement)) current.click();
    else if (!current) controls[0]?.click();
  } else if (current instanceof HTMLSelectElement && (action === 'left' || action === 'right')) {
    const options = [...current.options].filter((option) => !option.disabled);
    if (!options.length) return;
    const delta = action === 'left' ? -1 : 1;
    const index = options.findIndex((option) => option.selected);
    const option = options[(index + delta + options.length) % options.length];
    if (!option) return;
    current.value = option.value;
    current.dispatchEvent(new Event('change', { bubbles: true }));
  } else {
    const direction = action === 'up' || action === 'previous' ? -1 : 1;
    controls[index === -1 ? 0 : (index + direction + controls.length) % controls.length]?.focus();
  }
}
