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
  yorkerAim,
} from '../../game/bowling-aim';
import type { PracticeAssist } from '../../game/pace-practice';
import type { Bowling } from '../../sim/match/players';

const AIM_STEPS = {
  left: { x: 0.1, z: 0 },
  right: { x: -0.1, z: 0 },
  up: { x: 0, z: 0.36 },
  down: { x: 0, z: -0.36 },
} as const;

export function bindBowlingControls(
  canvas: HTMLCanvasElement,
  camera: PerspectiveCamera,
  pitch: Object3D,
  panel: HTMLElement,
  bowlerHand: () => 'right' | 'left',
  batterHand: () => 'right' | 'left',
  redraw: (configuration?: ReturnType<typeof selectBowling>) => void,
  release: (delivery: ReturnType<typeof selectBowling>) => void,
  modern = true,
) {
  const variation = panel.querySelector<HTMLSelectElement>('#delivery-type');
  const arm = panel.querySelector<HTMLElement>('#bowling-arm');
  const crease = panel.querySelector<HTMLSelectElement>('#bowling-crease');
  const output = panel.querySelector<HTMLElement>('output');
  if (!variation || !arm || !crease || !output) throw new Error('Missing bowling controls');
  const meter = output;
  const selectors = [variation, crease];
  if (modern) variation.add(new Option('Yorker', 'yorker'), 1);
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
  let timingSpeed = 1;
  let assist: PracticeAssist = 'casual';
  let live = false;
  let pointer: number | undefined;
  let frame = 0;
  let profile: Bowling | undefined;

  function queueFrame() {
    if (!frame) frame = requestAnimationFrame(update);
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
  const elapsed = (now: number) => ((now - started) / 1000) * timingSpeed;
  const getMeter = (now: number) => bowlMeter(elapsed(now));
  const delivery = (timing: number, mode: PracticeAssist) => {
    const delivery = selectBowling(
      aim,
      variation.value as Variation,
      timing,
      mode,
      bowlerHand(),
      crease.value === 'around' ? 'around' : 'over',
      batterHand(),
      modern ? profile : undefined,
    );
    if (!modern && profile && variation.value === 'stock') {
      delivery.intent.kmh = Math.max(
        100,
        delivery.intent.kmh * Math.min(1, (profile.kmh + 18) / 160),
      );
    }
    return delivery;
  };
  for (const selector of selectors)
    selector.addEventListener('change', () => {
      if (variation.value === 'yorker') {
        const mark = yorkerAim(bowlerHand(), crease.value === 'around' ? 'around' : 'over');
        setAim(mark.x, mark.z);
      }
      redraw(delivery(BOWL_TARGET, assist));
    });
  function commit() {
    if (!Number.isFinite(started) || live) return;
    const chosen = delivery(getMeter(performance.now()), assist);
    started = Number.NaN;
    meter.hidden = true;
    ring.visible = false;
    live = true;
    for (const selector of selectors) selector.disabled = true;
    release(chosen);
  }
  function update(now: number) {
    frame = 0;
    if (Number.isFinite(started)) {
      const seconds = elapsed(now);
      const progress = getMeter(now);
      meter.style.setProperty('--position', `${progress * 100}%`);
      meter.dataset.ready = String(Math.abs(progress - BOWL_TARGET) <= BOWL_TOLERANCE[assist]);
      const shrink = Math.min(1, Math.max(0, seconds / (BOWL_TARGET * BOWL_SWEEP_SECONDS)));
      const scale = 1 - 0.48 * shrink;
      if (scale !== ring.scale.x) {
        setMarkerScale(scale);
        redraw();
      }
    }
    if (Number.isFinite(started)) queueFrame();
  }

  return {
    setBowler(next: Bowling) {
      profile = next;
      variation.value =
        profile.kind === 'spin' ? (profile.turn === 'leg' ? 'leg-spin' : 'off-spin') : 'stock';
    },
    aim(direction: keyof typeof AIM_STEPS, fast: boolean, delta: number) {
      if (live) return;
      const step = AIM_STEPS[direction];
      const factor = delta * (fast ? 2.8 : 1);
      const previous = aim;
      setAim(aim.x + step.x * factor, aim.z + step.z * factor);
      if (previous.x !== aim.x || previous.z !== aim.z) redraw();
    },
    get markerScale() {
      return ring.scale.x;
    },
    get timing() {
      return Number.isFinite(started);
    },
    pause() {
      cancelAnimationFrame(frame);
      frame = 0;
    },
    resume(elapsed: number) {
      if (!Number.isFinite(started)) return;
      started += elapsed;
      queueFrame();
    },
    preview(mode: PracticeAssist) {
      arm.textContent = bowlerHand() === 'left' ? 'Left' : 'Right';
      return delivery(BOWL_TARGET, mode);
    },
    press(mode: PracticeAssist, speed: number) {
      if (Number.isFinite(started)) {
        commit();
        return false;
      }
      assist = mode;
      timingSpeed = speed;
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
