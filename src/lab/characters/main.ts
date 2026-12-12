import { rosterKit, umpireKit } from '../../editions/2027/team-kits';
import {
  lineupAbilities,
  type RosterMode,
  readMatchSetup,
  readRoster,
  TEAMS,
  type TeamName,
} from '../../game/match-setup';
import { characterModels, type Role } from './models';

function element<T extends HTMLElement>(id: string) {
  const node = document.getElementById(id);
  if (!node) throw new Error(`Missing character viewer control ${id}`);
  return node as T;
}

const canvas = element<HTMLCanvasElement>('model');
const status = element('status');
const roles = [...document.querySelectorAll<HTMLButtonElement>('#roles button')];
const roster = element<HTMLFieldSetElement>('roster');
const team = element<HTMLSelectElement>('team');
const squad = element<HTMLSelectElement>('squad');
const player = element<HTMLSelectElement>('player');
const pose = element<HTMLSelectElement>('pose');
const rotate = element<HTMLButtonElement>('rotate');
const zoom = element<HTMLInputElement>('zoom');

async function start() {
  const models = await characterModels(canvas);
  const setup = readMatchSetup();
  team.replaceChildren(...TEAMS.map((name) => new Option(name, name)));
  team.value = setup.batting;
  squad.value = setup.mode;
  let role: Role = 'batter';
  let players = readRoster(setup.batting, setup.mode);
  let abilities = lineupAbilities(setup.batting, players);
  let yaw = 0.16;
  let tilt = 0.08;
  if (new URLSearchParams(location.search).has('portrait')) pose.value = 'portrait';
  let rotating =
    pose.value !== 'portrait' && !matchMedia('(prefers-reduced-motion: reduce)').matches;
  let redraw = true;

  function setRotating(value: boolean) {
    rotating = value;
    rotate.setAttribute('aria-pressed', String(value));
  }

  function selectModel() {
    const station =
      role === 'bowler-umpire' ? 'bowler' : role === 'square-umpire' ? 'square' : null;
    roster.hidden = Boolean(station);
    element('pose-control').hidden = Boolean(station);
    const roleName = roles.find((button) => button.dataset.role === role)?.textContent ?? '';
    const index = Number(player.value);
    const picked = players[index];
    if (!picked) return;
    const kit = station ? umpireKit(station) : rosterKit(team.value as TeamName, picked);
    const leftHanded = abilities[index]?.hand === 'left';
    const height = models.select(kit, role, pose.value, leftHanded);
    element('model-name').textContent = station ? roleName : kit.name;
    const model = kit.gender === 'female' ? 'Female model' : 'Male model';
    const battingHand =
      role === 'batter' ? (leftHanded ? ' · Left-handed' : ' · Right-handed') : '';
    element('model-detail').textContent = station
      ? `On-field official · ${model}`
      : `${roleName} · ${kit.team} · No. ${kit.number} · ${model} · ${Math.round(height * 100)} cm${battingHand}`;
    canvas.dataset.role = role;
    redraw = true;
  }

  function chooseRepresentative() {
    const index =
      role === 'keeper'
        ? abilities.findIndex(({ keeper }) => keeper)
        : role === 'bowler'
          ? abilities.findIndex(({ bowling }) => bowling?.kind === 'pace')
          : role === 'fielder'
            ? abilities.findIndex(({ keeper, bowling }, i) => i >= 2 && !keeper && !bowling)
            : 0;
    player.value = String(Math.max(0, index));
    selectModel();
  }

  function changeRoster() {
    const country = team.value as TeamName;
    players = readRoster(country, squad.value as RosterMode);
    abilities = lineupAbilities(country, players);
    player.replaceChildren(
      ...players.map(({ id, name }, index) => new Option(`${id + 1} · ${name}`, String(index))),
    );
    chooseRepresentative();
  }

  for (const button of roles) {
    button.addEventListener('click', () => {
      role = button.dataset.role as Role;
      for (const option of roles) option.setAttribute('aria-pressed', String(option === button));
      chooseRepresentative();
    });
  }
  team.addEventListener('change', changeRoster);
  squad.addEventListener('change', changeRoster);
  player.addEventListener('change', selectModel);
  pose.addEventListener('change', () => {
    setRotating(false);
    yaw = 0;
    tilt = 0.04;
    zoom.value = '1';
    selectModel();
  });
  rotate.addEventListener('click', () => setRotating(!rotating));
  zoom.addEventListener('input', () => {
    redraw = true;
  });
  for (const button of document.querySelectorAll<HTMLButtonElement>('[data-angle]')) {
    button.addEventListener('click', () => {
      setRotating(false);
      yaw = (Number(button.dataset.angle) * Math.PI) / 180;
      tilt = 0.08;
      redraw = true;
    });
  }

  function orbit(horizontal: number, vertical: number) {
    setRotating(false);
    yaw += horizontal;
    tilt = Math.max(-0.55, Math.min(0.65, tilt + vertical));
    redraw = true;
  }

  canvas.addEventListener('keydown', (event) => {
    const steps = {
      ArrowLeft: [-0.17, 0],
      ArrowRight: [0.17, 0],
      ArrowUp: [0, 0.12],
      ArrowDown: [0, -0.12],
    };
    if (!(event.key in steps)) return;
    const [x = 0, y = 0] = steps[event.key as keyof typeof steps];
    event.preventDefault();
    orbit(x, y);
  });
  let drag: { id: number; x: number; y: number } | undefined;
  canvas.addEventListener('pointerdown', (event) => {
    if (event.button !== 0 || drag) return;
    canvas.setPointerCapture(event.pointerId);
    setRotating(false);
    drag = { id: event.pointerId, x: event.clientX, y: event.clientY };
  });
  canvas.addEventListener('pointermove', (event) => {
    if (drag?.id !== event.pointerId) return;
    orbit((drag.x - event.clientX) * 0.012, (event.clientY - drag.y) * 0.008);
    drag.x = event.clientX;
    drag.y = event.clientY;
  });
  canvas.addEventListener('lostpointercapture', () => {
    drag = undefined;
  });
  new ResizeObserver(() => {
    redraw = true;
  }).observe(canvas);

  changeRoster();
  setRotating(rotating);
  let last: number | undefined;
  function tick(now: number) {
    if (rotating) {
      yaw = (yaw + (Math.min(80, now - (last ?? now)) / 1000) * 0.6) % (2 * Math.PI);
      redraw = true;
    }
    last = now;
    if (redraw) {
      models.render(yaw, tilt, Number(zoom.value));
      canvas.dataset.angle = String(Math.round((yaw * 180) / Math.PI));
      status.hidden = true;
      redraw = false;
    }
    requestAnimationFrame(tick);
  }
  requestAnimationFrame(tick);
}

void start().catch((error: unknown) => {
  console.error(error);
  status.textContent = 'Could not load the 3D models. Try reloading this page.';
});
