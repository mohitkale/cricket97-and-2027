import {
  CanvasTexture,
  Color,
  DoubleSide,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  type PerspectiveCamera,
  ShaderMaterial,
  SRGBColorSpace,
} from 'three';
import { type LightCondition, VENUES, type VenueKey } from '../../game/venues';
import { loadModel } from '../../render/assets';
import { dressPlayingSurface } from '../../render/playing-surface';
import { GROUND } from '../../sim/agents/field';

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
  if (key === 'lagaan') {
    // Carry the cracked clay beyond the rope and beneath the crowd's feet.
    dressPlayingSurface(root, { venue: key, pitch: 'dry', fineGrass: false });
    const scorer = root.getObjectByName('scorer');
    // The scorer faces into the field, in shade. Lift the bounce from the clay.
    if (scorer instanceof Mesh)
      scorer.material.color.multiplyScalar(condition === 'day' ? 1.82 : 2.25);
    const slate = root.getObjectByName('slate');
    if (!(slate instanceof Mesh)) throw new Error('Missing village score placard');
    const { context: chalk, texture } = graphic(768, 384);
    slate.material = new MeshStandardMaterial({
      map: texture,
      emissiveMap: texture,
      emissive: 0xb6b6b6,
      roughness: 1,
      side: DoubleSide,
    });
    return {
      root,
      waves(_t: number) {},
      // Wait for the confirmed score. The villager never announces predicted results.
      highlight(_event: 'FOUR' | 'SIX' | 'WICKET') {},
      scoreboard(team: string, runs: number, wickets: number, overs: string) {
        chalk.fillStyle = '#203730';
        chalk.fillRect(0, 0, 768, 384);
        chalk.fillStyle = '#e6ce90';
        chalk.textAlign = 'center';
        chalk.font = 'bold 68px Georgia, serif';
        chalk.fillText(team.toUpperCase(), 384, 79, 640);
        chalk.fillRect(56, 97, 656, 4);
        chalk.fillStyle = '#fff6d8';
        chalk.font = 'bold 180px Georgia, serif';
        chalk.fillText(`${runs} / ${wickets}`, 384, 258, 608);
        chalk.font = 'italic bold 66px Georgia, serif';
        chalk.fillText(overs, 384, 345, 552);
        // Flecks of the dark slate show through the chalk.
        chalk.fillStyle = '#18292058';
        for (let i = 1; i < 2800; i++)
          chalk.fillRect((i * 617) % 767, (i * 83 + i * i) % 383, 2 + (i % 4), 2);
        texture.needsUpdate = true;
      },
    };
  }
  const lamps = root.getObjectByName('lamp');
  // The continuous indoor band must stay below the desktop bloom threshold.
  // Otherwise adjacent halos merge into a veil across a high ball.
  if (lamps instanceof Mesh && (condition !== 'day' || key === 'dome')) {
    lamps.material = new MeshBasicMaterial({
      color:
        key === 'dome'
          ? 0xb1d2e5
          : new Color('#dcecff').multiplyScalar(condition === 'night' ? 5.5 : 2.2),
      side: DoubleSide,
    });
  }
  // Under the dome the roof sees light from the bowl, while outdoor
  // floodlights illuminate only its exterior. Preserve the baked interior
  // lighting at every elevation, including the closed crown.
  const canopy = root.getObjectByName('canopy');
  if (canopy instanceof Mesh)
    canopy.material = new MeshBasicMaterial({
      color: condition === 'night' ? 0xcde5ff : condition === 'dusk' ? 0xffe6cf : 0xffffff,
      vertexColors: true,
      side: DoubleSide,
    });
  const sea = root.getObjectByName('sea');
  const clock = { value: 0 };
  if (sea instanceof Mesh)
    sea.material = new ShaderMaterial({
      side: DoubleSide,
      uniforms: {
        clock,
        sun: { value: condition === 'day' ? 1 : condition === 'dusk' ? 0.6 : 0.17 },
      },
      vertexShader: `varying vec2 sea;
      void main(){
        vec4 p=modelMatrix*vec4(position,1.0);
        sea=p.xz;
        gl_Position=projectionMatrix*viewMatrix*p;
        // Keep the distant horizon behind boats, independent of camera clipping.
        gl_Position.z=gl_Position.w*.99999;
      }`,
      fragmentShader: `varying vec2 sea; uniform float clock, sun;
    void main(){
      vec2 p=sea*.64;
      float drift=sin(p.x*.23+p.y*.1+clock*.41)+.45*cos(p.x-p.y*.76+clock);
      float swell=.58*sin(p.y*1.6+clock+drift)+.42*cos(p.x*.56+p.y*2.41+drift-clock);
      swell*=1.0-smoothstep(.0,4.0,fwidth(p.y));
      float glint=smoothstep(.79,1.,swell)*.40;
      float distance=clamp((length(sea)-78.)/85.,0.,1.);
      vec3 seaColour=mix(vec3(.018,.5,.51),vec3(.01,.15,.32),distance);
      gl_FragColor=vec4(sun*(mix(seaColour,vec3(.14,.32,.56),smoothstep(160.,480.,length(sea)))+glint+.07*swell),1.);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`,
    });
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
    waves(t: number) {
      clock.value = t;
    },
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

/** The first part of the skippable team introduction, shared with the lab. */
export function visitGround(camera: PerspectiveCamera, key: VenueKey, aspect: number, t: number) {
  if (key === 'lagaan') {
    const z = GROUND.centre.z - 67.4;
    const distance = 4.35 - 0.54 * Math.min(1, t);
    camera.aspect = aspect;
    camera.fov = Math.max(34, (Math.atan(0.82 / (aspect * 3.5)) * 360) / Math.PI);
    camera.position.set(-0.54 + 0.44 * t, 1.23, z + distance);
    camera.lookAt(0, 0.97, z + 0.25);
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();
    return;
  }
  const high = key === 'offshore' || key === 'rooftop';
  const a = (key === 'rooftop' ? 1.1 : -0.45) + 0.31 * t;
  const dome = key === 'dome';
  const r = dome ? 60 - t * 4 : high ? 55 : 36;
  camera.position.set(
    r * Math.sin(a),
    dome ? 16 - t * 2 : high ? 43 - t * 8 : 22 - t * 4,
    GROUND.centre.z - r * Math.cos(a),
  );
  camera.aspect = aspect;
  camera.fov = aspect < 1 ? 67 : dome ? 60 : 49;
  if (dome) camera.lookAt(0, 19, GROUND.centre.z);
  else camera.lookAt(0, 1, GROUND.centre.z + (high ? 20 : 35));
  camera.updateProjectionMatrix();
}
