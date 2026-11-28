import {
  DoubleSide,
  Mesh,
  MeshBasicMaterial,
  type Object3D,
  type PerspectiveCamera,
  Plane,
  Raycaster,
  RingGeometry,
  Vector2,
  Vector3,
} from 'three';
import {
  BOWL_SWEEP_SECONDS,
  BOWL_TARGET,
  BOWL_TOLERANCE,
  bowlAim,
  bowlMeter,
  GOOD_LENGTH,
  selectBowling,
  type Variation,
} from '../../game/bowling-aim';
import type { PracticeAssist } from '../../game/pace-practice';

const ARROWS = new Map([
  ['ArrowLeft', { x: 0.1, z: 0 }],
  ['ArrowRight', { x: -0.1, z: 0 }],
  ['ArrowUp', { x: 0, z: 0.36 }],
  ['ArrowDown', { x: 0, z: -0.36 }],
]);
const AIM_REPEAT_DELAY = 0.11;
const AIM_REPEAT_RATE = 12;

export function bindBowlingControls(
  canvas: HTMLCanvasElement,
  camera: PerspectiveCamera,
  pitch: Object3D,
  panel: HTMLElement,
  bowlerHand: () => 'right' | 'left',
  batterHand: () => 'right' | 'left',
  redraw: (configuration?: ReturnType<typeof selectBowling>) => void,
  release: (delivery: ReturnType<typeof selectBowling>) => void,
) {
  const variation = panel.querySelector<HTMLSelectElement>('#delivery-type');
  const arm = panel.querySelector<HTMLElement>('#bowling-arm');
  const crease = panel.querySelector<HTMLSelectElement>('#bowling-crease');
  const output = panel.querySelector<HTMLElement>('output');
  if (!variation || !arm || !crease || !output) throw new Error('Missing bowling controls');
  const meter = output;
  const selectors = [variation, crease];
  panel.hidden = false;
  const ring = new Mesh(
    new RingGeometry(0.25, 0.52, 36),
    new MeshBasicMaterial({
      color: 0xc5ff42,
      side: DoubleSide,
      depthWrite: false,
      toneMapped: false,
    }),
  );
  ring.rotation.x = -Math.PI / 2;
  pitch.add(ring);
  const uv = new Vector2();
  const target = new Vector3();
  const ray = new Raycaster();
  const markerHeight = 0.045;
  const ground = new Plane(new Vector3(0, 1, 0), -markerHeight);
  let aim = { ...GOOD_LENGTH };
  let started = Number.NaN;
  let assist: PracticeAssist = 'casual';
  let live = false;
  let pointer: number | undefined;
  const held = new Set<string>();
  let aimStarted = 0;
  let aimUpdated = 0;
  let fastAim = false;
  let frame = 0;

  function queueFrame() {
    if (!frame) frame = requestAnimationFrame(update);
  }

  function clearArrows() {
    held.clear();
    fastAim = false;
  }

  function setMarkerScale(scale: number) {
    ring.scale.setScalar(scale);
    panel.dataset.aimScale = String(scale);
  }
  setMarkerScale(1);

  function setAim(x: number, z: number) {
    aim = bowlAim(x, z);
    ring.position.set(aim.x, markerHeight, aim.z);
    panel.dataset.aim = `${aim.x},${aim.z}`;
  }
  setAim(aim.x, aim.z);
  const fromPointer = (event: PointerEvent) => {
    const bounds = canvas.getBoundingClientRect();
    uv.set(
      ((event.clientX - bounds.left) / bounds.width) * 2 - 1,
      1 - ((event.clientY - bounds.top) / bounds.height) * 2,
    );
    ray.setFromCamera(uv, camera);
    if (ray.ray.intersectPlane(ground, target)) {
      setAim(target.x, target.z);
      redraw();
    }
  };
  canvas.addEventListener('pointerdown', (event) => {
    if (live || !event.isPrimary) return;
    pointer = event.pointerId;
    canvas.setPointerCapture(pointer);
    fromPointer(event);
  });
  canvas.addEventListener('pointermove', (event) => {
    if (!live && event.pointerId === pointer) fromPointer(event);
  });
  canvas.addEventListener('lostpointercapture', () => {
    pointer = undefined;
  });
  const getMeter = (now: number) => bowlMeter((now - started) / 1000);
  const delivery = (timing: number, mode: PracticeAssist) =>
    selectBowling(
      aim,
      variation.value as Variation,
      timing,
      mode,
      bowlerHand(),
      crease.value === 'around' ? 'around' : 'over',
      batterHand(),
    );
  for (const selector of selectors)
    selector.addEventListener('change', () => redraw(delivery(BOWL_TARGET, assist)));
  function commit() {
    if (!Number.isFinite(started) || live) return;
    const chosen = delivery(getMeter(performance.now()), assist);
    started = Number.NaN;
    clearArrows();
    meter.hidden = true;
    ring.visible = false;
    live = true;
    for (const selector of selectors) selector.disabled = true;
    release(chosen);
  }
  window.addEventListener('keydown', (event) => {
    if (
      live ||
      event.target instanceof HTMLSelectElement ||
      event.target instanceof HTMLButtonElement ||
      event.target instanceof HTMLInputElement ||
      event.altKey ||
      event.ctrlKey ||
      event.metaKey
    )
      return;
    if (event.code === 'Space' && !event.repeat && Number.isFinite(started)) {
      commit();
      event.preventDefault();
      return;
    }
    fastAim = event.shiftKey;
    const step = ARROWS.get(event.code);
    if (!step) return;
    event.preventDefault();
    if (event.repeat || held.has(event.code)) return;
    if (!held.size) {
      aimStarted = performance.now();
      aimUpdated = aimStarted;
    }
    held.add(event.code);
    const factor = fastAim ? 2.8 : 1;
    setAim(aim.x + step.x * factor, aim.z + step.z * factor);
    redraw();
    queueFrame();
  });
  window.addEventListener('keyup', ({ code, shiftKey }) => {
    held.delete(code);
    fastAim = shiftKey;
  });
  window.addEventListener('blur', clearArrows);

  function update(now: number) {
    frame = 0;
    let changed = false;
    if (held.size && !live) {
      const elapsed = Math.min(
        0.05,
        (now - Math.max(aimUpdated, aimStarted + AIM_REPEAT_DELAY * 1000)) / 1000,
      );
      aimUpdated = now;
      if (elapsed > 0) {
        let x = 0;
        let z = 0;
        for (const key of held) {
          const step = ARROWS.get(key);
          x += step?.x ?? 0;
          z += step?.z ?? 0;
        }
        const factor = elapsed * AIM_REPEAT_RATE * (fastAim ? 2.8 : 1);
        const previous = aim;
        setAim(aim.x + x * factor, aim.z + z * factor);
        changed = previous.x !== aim.x || previous.z !== aim.z;
      }
    }
    if (Number.isFinite(started)) {
      const seconds = (now - started) / 1000;
      const progress = getMeter(now);
      meter.style.setProperty('--position', `${progress * 100}%`);
      meter.dataset.ready = String(Math.abs(progress - BOWL_TARGET) <= BOWL_TOLERANCE[assist]);
      const shrink = Math.min(1, Math.max(0, seconds / (BOWL_TARGET * BOWL_SWEEP_SECONDS)));
      const scale = 1 - 0.48 * shrink;
      if (scale !== ring.scale.x) {
        setMarkerScale(scale);
        changed = true;
      }
    }
    if (changed) redraw();
    if (held.size || Number.isFinite(started)) queueFrame();
  }

  return {
    get markerScale() {
      return ring.scale.x;
    },
    get timing() {
      return Number.isFinite(started);
    },
    preview(mode: PracticeAssist) {
      arm.textContent = bowlerHand() === 'left' ? 'Left' : 'Right';
      return delivery(BOWL_TARGET, mode);
    },
    press(mode: PracticeAssist) {
      if (Number.isFinite(started)) {
        commit();
        return false;
      }
      assist = mode;
      started = performance.now();
      meter.style.setProperty('--good-start', `${100 * (BOWL_TARGET - BOWL_TOLERANCE[mode])}%`);
      meter.style.setProperty('--good-width', `${200 * BOWL_TOLERANCE[mode]}%`);
      meter.hidden = false;
      queueFrame();
      return true;
    },
    ready() {
      live = false;
      ring.visible = true;
      setMarkerScale(1);
      for (const selector of selectors) selector.disabled = false;
    },
  };
}
