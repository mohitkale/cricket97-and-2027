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
  type BowlingProfile,
  bowlAim,
  bowlMeter,
  GOOD_LENGTH,
  pointerAim,
  selectBowling,
  type Variation,
  yorkerAim,
} from '../../game/bowling-aim';
import type { PracticeAssist } from '../../game/pace-practice';

const AIM_STEPS = {
  left: { x: 0.1, z: 0 },
  right: { x: -0.1, z: 0 },
  up: { x: 0, z: 0.36 },
  down: { x: 0, z: -0.36 },
} as const;
type AimDirection = keyof typeof AIM_STEPS;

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
  touch = false,
  pointerAssist: () => PracticeAssist | undefined = () => 'classic',
) {
  const variation = panel.querySelector<HTMLSelectElement>('#delivery-type');
  const arm = panel.querySelector<HTMLElement>('#bowling-arm');
  const crease = panel.querySelector<HTMLSelectElement>('#bowling-crease');
  const output = panel.querySelector<HTMLElement>('output');
  if (!variation || !arm || !crease || !output) throw new Error('Missing bowling controls');
  const meter = output;
  const selectors = [variation, crease];
  const touchAim = panel.querySelector<HTMLElement>('#touch-bowl-aim');
  if (touch && touchAim) {
    touchAim.hidden = false;
    for (const button of touchAim.querySelectorAll<HTMLButtonElement>('button[data-bowl-aim]')) {
      button.addEventListener('click', () => nudge(button.dataset.bowlAim as AimDirection, 1.6));
    }
  }
  if (modern) variation.add(new Option('Yorker', 'yorker'), 1);
  panel.hidden = false;
  panel.dataset.aiming = '';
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
  let profile: BowlingProfile | undefined;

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
  function nudge(direction: AimDirection, factor: number) {
    if (live) return;
    const step = AIM_STEPS[direction];
    const previous = aim;
    setAim(aim.x + step.x * factor, aim.z + step.z * factor);
    if (previous.x !== aim.x || previous.z !== aim.z) redraw();
  }
  setAim(aim.x, aim.z);
  const fromPointer = (event: PointerEvent, dragging: boolean) => {
    const mode = pointerAssist();
    if (!mode) return;
    const bounds = canvas.getBoundingClientRect();
    uv.set(
      ((event.clientX - bounds.left) / bounds.width) * 2 - 1,
      1 - ((event.clientY - bounds.top) / bounds.height) * 2,
    );
    ray.setFromCamera(uv, camera);
    if (!ray.ray.intersectPlane(ground, target)) return;
    const point = pointerAim(target.x, target.z, modern ? mode : 'classic', dragging);
    if (!point) return;
    setAim(point.x, point.z);
    redraw();
    return true;
  };
  canvas.addEventListener('pointerdown', (event) => {
    if (live || !event.isPrimary || event.button !== 0 || !fromPointer(event, false)) return;
    pointer = event.pointerId;
    canvas.setPointerCapture(pointer);
  });
  canvas.addEventListener('pointermove', (event) => {
    if (!live && event.pointerId === pointer) fromPointer(event, true);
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
  function commit(timing: number, mode: PracticeAssist) {
    if (live) return;
    const chosen = delivery(timing, mode);
    cancelAnimationFrame(frame);
    frame = 0;
    started = Number.NaN;
    meter.hidden = true;
    ring.visible = false;
    live = true;
    pointer = undefined;
    delete panel.dataset.aiming;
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
    setBowler(next: BowlingProfile) {
      profile = next;
      variation.value =
        profile.kind === 'spin' ? (profile.turn === 'leg' ? 'leg-spin' : 'off-spin') : 'stock';
    },
    aim(direction: AimDirection, fast: boolean, delta: number) {
      nudge(direction, delta * (fast ? 2.8 : 1));
    },
    get markerScale() {
      return ring.scale.x;
    },
    get timing() {
      return Number.isFinite(started);
    },
    get aiming() {
      return !live;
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
        commit(getMeter(performance.now()), assist);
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
      panel.dataset.aiming = '';
      ring.visible = true;
      setMarkerScale(1);
      for (const selector of selectors) selector.disabled = false;
    },
    bowlCasual() {
      commit(BOWL_TARGET, 'casual');
    },
  };
}
