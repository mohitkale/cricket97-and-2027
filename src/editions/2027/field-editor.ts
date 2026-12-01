import { GROUND, POSITIONS } from '../../sim/agents/field';
import type { Point } from '../../sim/agents/movement';
import { PITCH } from '../../sim/units';

export function bindFieldEditor(
  dialog: HTMLDialogElement,
  save: (field?: readonly Point[]) => void,
  validate: (field: readonly Point[]) => string,
) {
  const player = dialog.querySelector<HTMLSelectElement>('#field-player');
  const position = dialog.querySelector<HTMLSelectElement>('#field-position');
  const apply = dialog.querySelector<HTMLButtonElement>('#apply-field');
  const status = dialog.querySelector('#field-status');
  const canvas = dialog.querySelector('canvas');
  const context = canvas?.getContext('2d');
  if (!player || !position || !apply || !status || !canvas || !context)
    throw new Error('Missing field editor');
  let points: Point[] = [];
  let fixed: readonly (Point & { label: string })[] = [];
  let hand = 1;
  const stations = Object.entries(POSITIONS)
    .filter(([name]) => !/^(practice|spin)-/.test(name))
    .map(([name, { x, z }]) => ({ name, x: -x, z }));
  const options = stations.map(
    ({ name }, index) => new Option(name.replaceAll('-', ' '), String(index)),
  );
  function draw() {
    if (!canvas || !context || !player || !status || !apply || !position) return;
    const { width, height } = canvas;
    const scale = (height / 2 - 12) / GROUND.boundaryRadius;
    context.clearRect(0, 0, width, height);
    context.fillStyle = '#244d3b';
    context.beginPath();
    context.arc(width / 2, height / 2, scale * GROUND.boundaryRadius, 0, 2 * Math.PI);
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
      const px = width / 2 - x * scale;
      const py = height / 2 - (z - GROUND.centre.z) * scale;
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
    const error = validate(points);
    status.textContent = error;
    apply.disabled = !!error;
  }
  player.addEventListener('change', () => {
    showPosition();
    draw();
  });
  position.addEventListener('change', () => {
    const station = position.value === '' ? undefined : stations[Number(position.value)];
    if (!station) return;
    points[Number(player.value)] = { x: station.x, z: station.z };
    draw();
  });
  apply.addEventListener('click', () => {
    save(points);
    dialog.close();
  });
  dialog.querySelector('#auto-field')?.addEventListener('click', () => {
    save();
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
    leftHanded: boolean,
    fixedPositions: readonly (Point & { label: string })[],
  ) => {
    hand = leftHanded ? -1 : 1;
    fixed = fixedPositions;
    points = fielders.map(({ x, z }) => ({ x: x * hand, z }));
    player.replaceChildren(
      ...fielders.map(({ name }, index) => new Option(`${index + 1}. ${name}`, String(index))),
    );
    position.replaceChildren(new Option('Choose a position', ''), ...options);
    showPosition();
    draw();
    dialog.showModal();
  };
}
