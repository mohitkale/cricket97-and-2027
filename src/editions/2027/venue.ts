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
  function ribbon(text: string, background: string, ink: string) {
    const draw = led.context;
    draw.fillStyle = background;
    draw.fillRect(0, 0, 512, 80);
    draw.fillStyle = ink;
    draw.textAlign = 'center';
    draw.textBaseline = 'middle';
    draw.font = '900 64px system-ui';
    draw.fillText(text, 256, 37, 472);
    led.texture.needsUpdate = true;
  }
  const sponsor = () => ribbon('CREASEWICK SUPPLY', '#133550', '#e3f9ec');
  sponsor();
  perimeter.material = new MeshBasicMaterial({ map: led.texture, side: DoubleSide });

  const board = graphic(768, 256);
  screen.material = new MeshBasicMaterial({ map: board.texture, side: DoubleSide });
  return {
    root,
    highlight(event: 'FOUR' | 'SIX' | 'WICKET') {
      const accent = event === 'WICKET' ? '#ff8064' : event === 'SIX' ? '#ffe16c' : '#69f2d0';
      const ink = '#081b32';
      const draw = board.context;
      draw.fillStyle = accent;
      draw.fillRect(0, 0, 768, 256);
      draw.save();
      draw.translate(384, 128);
      draw.transform(1, 0, -0.12, 1, 0, 0);
      draw.fillStyle = ink;
      for (const x of [-378, -344, 322, 356]) draw.fillRect(x, -128, 22, 256);
      draw.font = '1000 226px system-ui';
      draw.textAlign = 'center';
      draw.fillText(event, 0, 81, 590);
      draw.restore();
      board.texture.needsUpdate = true;
      ribbon([event, event, event].join('   '), accent, ink);
    },
    scoreboard(team: string, runs: number, wickets: number, overs: string) {
      const draw = board.context;
      sponsor();
      draw.fillStyle = '#081b32';
      draw.fillRect(0, 0, 768, 256);
      draw.fillStyle = '#69f2d0';
      draw.fillRect(0, 0, 14, 256);
      draw.font = 'bold 50px system-ui';
      draw.fillText(team.toUpperCase(), 44, 68, 680);
      draw.fillStyle = '#f3f5ea';
      draw.font = '900 144px system-ui';
      draw.fillText(`${runs}/${wickets}`, 36, 216, 414);
      draw.fillStyle = '#d5ee93';
      draw.font = 'bold 42px system-ui';
      draw.textAlign = 'right';
      draw.fillText(overs, 728, 211, 248);
      draw.textAlign = 'left';
      board.texture.needsUpdate = true;
    },
  };
}
