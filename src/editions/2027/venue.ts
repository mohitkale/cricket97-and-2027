import { CanvasTexture, Color, DoubleSide, Mesh, MeshBasicMaterial, SRGBColorSpace } from 'three';
import { type LightCondition, VENUES, type VenueKey } from '../../game/venues';
import { loadModel } from '../../render/assets';

function graphic(width: number, height: number) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext('2d');
  if (!context) throw new Error('Venue screens require Canvas 2D');
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  return { context, texture };
}

export async function loadVenue(key: VenueKey, condition: LightCondition = 'day') {
  const { asset, name } = VENUES[key];
  if (!asset) return undefined;
  const root = await loadModel(asset);
  const lamps = root.getObjectByName('lamp');
  if (lamps instanceof Mesh && condition !== 'day') {
    lamps.material = new MeshBasicMaterial({
      color: new Color('#dcecff').multiplyScalar(condition === 'night' ? 5.5 : 2.2),
      side: DoubleSide,
    });
  }
  const perimeter = root.getObjectByName('led');
  const screen = root.getObjectByName('screen');
  if (!(screen instanceof Mesh) || !(perimeter instanceof Mesh))
    throw new Error(`${name} must contain the two stadium screens`);

  const led = graphic(512, 80);
  led.context.fillStyle = '#233749';
  led.context.fillRect(0, 0, 512, 80);
  led.context.fillStyle = '#accbc5';
  led.context.font = 'bold 33px system-ui';
  led.context.textAlign = 'center';
  led.context.textBaseline = 'middle';
  led.context.fillText('CREASEWICK SUPPLY', 256, 40);
  perimeter.material = new MeshBasicMaterial({ map: led.texture, side: DoubleSide });

  const board = graphic(768, 256);
  screen.material = new MeshBasicMaterial({ map: board.texture, side: DoubleSide });
  return {
    root,
    scoreboard(team: string, runs: number, wickets: number, overs: string) {
      const draw = board.context;
      draw.fillStyle = '#141f2d';
      draw.fillRect(0, 0, 768, 256);
      draw.fillStyle = '#abc4d3';
      draw.font = 'bold 34px system-ui';
      draw.fillText(team.toUpperCase(), 44, 60, 680);
      draw.fillStyle = '#f3f5ea';
      draw.font = 'bold 98px system-ui';
      draw.fillText(`${runs}/${wickets}`, 42, 187);
      draw.fillStyle = '#d5ee93';
      draw.font = 'bold 42px system-ui';
      draw.textAlign = 'right';
      draw.fillText(overs, 720, 182);
      draw.textAlign = 'left';
      board.texture.needsUpdate = true;
    },
  };
}
