import {
  type checkField,
  FIELD_PRESETS,
  type FieldChoice,
  presetField,
} from '../../game/field-presets';
import { GROUND, POSITIONS } from '../../sim/agents/field';
import type { Point } from '../../sim/agents/movement';
import type { GroundConditions } from '../../sim/ball/ball';
import { PITCH } from '../../sim/units';

export function bindFieldEditor(
  dialog: HTMLDialogElement,
  save: (choice: FieldChoice, field: readonly Point[]) => void,
  validate: (field: readonly Point[]) => ReturnType<typeof checkField>,
  ground?: GroundConditions,
) {
  const preset = dialog.querySelector<HTMLSelectElement>('#field-preset');
  const description = dialog.querySelector('#field-description');
  const player = dialog.querySelector<HTMLSelectElement>('#field-player');
  const position = dialog.querySelector<HTMLSelectElement>('#field-position');
  const apply = dialog.querySelector<HTMLButtonElement>('#apply-field');
  const status = dialog.querySelector('#field-status');
  const canvas = dialog.querySelector('canvas');
  const context = canvas?.getContext('2d');
  if (!preset || !description || !player || !position || !apply || !status || !canvas || !context)
    throw new Error('Missing field editor');
  let points: Point[] = [];
  let automatic: readonly Point[] = [];
  let custom: Point[] = [];
  let fixed: readonly (Point & { label: string })[] = [];
  let hand = 1;
  let spin = false;
  const stations = Object.entries(POSITIONS)
    .filter(([name]) => !/^(practice|spin)-/.test(name))
    .map(([name, { x, z }]) => ({ name: name.replaceAll('-', ' '), x: -x, z }));
  stations.push(
    { name: 'slip (spin)', ...POSITIONS['spin-slip'] },
    { name: 'second slip (spin)', ...POSITIONS['spin-second-slip'] },
  );
  const options = stations.map(({ name }, index) => new Option(name, String(index)));
  preset.replaceChildren(
    new Option('Automatic', 'automatic'),
    ...Object.entries(FIELD_PRESETS).map(([id, [name]]) => new Option(name, id)),
    new Option('Custom', 'custom'),
  );
  const scale = (canvas.height / 2 - 12) / GROUND.boundaryRadius;
  const mapPoint = (x: number, z: number) => ({
    x: canvas.width / 2 - x * scale,
    z: canvas.height / 2 - (z - GROUND.centre.z) * scale,
  });
  function draw() {
    if (!canvas || !context || !player || !status || !apply || !preset || !description) return;
    const { width, height } = canvas;
    context.clearRect(0, 0, width, height);
    context.fillStyle = '#244d3b';
    context.beginPath();
    context.ellipse(
      width / 2,
      height / 2,
      scale * (ground?.square ?? GROUND.boundaryRadius),
      scale * (ground?.straight ?? GROUND.boundaryRadius),
      0,
      0,
      2 * Math.PI,
    );
    context.fill();
    const circle = scale * GROUND.circleRadius;
    const circleHeight = 2 * circle + PITCH.length * scale;
    context.strokeStyle = '#9eae8b';
    context.setLineDash([3, 4]);
    context.beginPath();
    context.roundRect(
      width / 2 - circle,
      (height - circleHeight) / 2,
      2 * circle,
      circleHeight,
      circle,
    );
    context.stroke();
    context.setLineDash([]);
    context.fillStyle = '#e6f1dc';
    context.font = '12px sans-serif';
    context.textAlign = 'center';
    context.fillText(hand === 1 ? 'Off side' : 'Leg side', 43, height / 2);
    context.fillText(hand === 1 ? 'Leg side' : 'Off side', width - 43, height / 2);
    context.fillStyle = '#b4a47b';
    context.fillRect(
      width / 2 - 4,
      height / 2 - (PITCH.length * scale) / 2,
      8,
      PITCH.length * scale,
    );
    function marker(x: number, z: number, text: string, selected: boolean) {
      if (!context) return;
      const { x: px, z: py } = mapPoint(x, z);
      context.fillStyle = selected ? '#c9ef68' : '#e6f1dc';
      context.beginPath();
      context.arc(px, py, 6, 0, 2 * Math.PI);
      context.fill();
      context.fillStyle = '#162824';
      context.font = 'bold 9px sans-serif';
      context.textAlign = 'center';
      context.fillText(text, px, py + 3);
    }
    for (const { x, z, label } of fixed) marker(x, z, label, false);
    points.forEach(({ x, z }, index) =>
      marker(x * hand, z, String(index + 1), index === Number(player.value)),
    );
    const choice = preset.value as FieldChoice;
    description.textContent =
      choice === 'automatic'
        ? 'The game adapts the field to the over and bowling style.'
        : choice === 'custom'
          ? 'Choose a fielder and assign their position.'
          : FIELD_PRESETS[choice][1];
    const { error, outside, limit } = validate(points);
    status.textContent = `${outside} outside the circle · limit ${limit}${error ? `. ${error}` : ''}`;
    status.toggleAttribute('data-invalid', Boolean(error));
    apply.disabled = Boolean(error);
  }
  preset.addEventListener('change', () => {
    const choice = preset.value as FieldChoice;
    points = (
      choice === 'automatic' ? automatic : choice === 'custom' ? custom : presetField(choice, spin)
    ).slice();
    showPosition();
    draw();
  });
  player.addEventListener('change', () => {
    showPosition();
    draw();
  });
  position.addEventListener('change', () => {
    const station = position.value === '' ? undefined : stations[Number(position.value)];
    if (!station) return;
    points[Number(player.value)] = { x: station.x, z: station.z };
    custom = points.slice();
    preset.value = 'custom';
    draw();
  });
  canvas.addEventListener('click', (event) => {
    const rect = canvas.getBoundingClientRect();
    const x = ((event.clientX - rect.left) * canvas.width) / rect.width;
    const y = ((event.clientY - rect.top) * canvas.height) / rect.height;
    let closest = 12;
    points.forEach((point, index) => {
      const marker = mapPoint(point.x * hand, point.z);
      const distance = Math.hypot(marker.x - x, marker.z - y);
      if (distance >= closest) return;
      closest = distance;
      player.value = String(index);
    });
    showPosition();
    draw();
  });
  apply.addEventListener('click', () => {
    save(preset.value as FieldChoice, points);
    dialog.close();
  });
  function showPosition() {
    if (!player || !position) return;
    const selected = points[Number(player.value)];
    const index = stations.findIndex(({ x, z }) => x === selected?.x && z === selected?.z);
    position.value = index < 0 ? '' : String(index);
  }
  return (
    fielders: readonly (Point & { name: string })[],
    settings: {
      leftHanded: boolean;
      spin: boolean;
      fixedPositions: readonly (Point & { label: string })[];
      automatic: readonly Point[];
      choice: FieldChoice;
      nextBall: boolean;
    },
  ) => {
    hand = settings.leftHanded ? -1 : 1;
    spin = settings.spin;
    fixed = settings.fixedPositions;
    automatic = settings.automatic;
    points = fielders.map(({ x, z }) => ({ x, z }));
    custom = points.slice();
    preset.value = settings.choice;
    apply.textContent = settings.nextBall ? 'Apply next ball' : 'Apply field';
    player.replaceChildren(
      ...fielders.map(({ name }, index) => new Option(`${index + 1}. ${name}`, String(index))),
    );
    position.replaceChildren(new Option('Choose a position', ''), ...options);
    showPosition();
    draw();
    dialog.showModal();
  };
}
