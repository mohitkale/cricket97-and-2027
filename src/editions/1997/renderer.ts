import {
  type Camera,
  Color,
  Float32BufferAttribute,
  MeshLambertMaterial,
  type Object3D,
  type Scene,
  type SkinnedMesh,
  type WebGLRenderer,
} from 'three';
import { loadModel } from '../../render/assets';
import { FIRST_BALL_MODELS } from '../../render/first-ball-assets';
import { BALL } from '../../sim/units';
import { type LineupPlayer, prepareJerseyProjection } from '../2027/lineup-kit';

export const RETRO_HEIGHT = 240;
const CLIP_RATE = 15;

export function retroBuffer(width: number, height: number) {
  return {
    width: Math.max(1, Math.round((RETRO_HEIGHT * width) / Math.max(1, height))),
    height: RETRO_HEIGHT,
  };
}

/** Quantize presentation poses while preserving contact at the release and impact frames. */
export function retroPose(time: number, impact?: number) {
  const sampled = Math.floor(time * CLIP_RATE) / CLIP_RATE;
  if (impact !== undefined && sampled < impact && time >= impact) return impact;
  return sampled;
}

/** Keep the ball readable against the sky in the 240-line viewport. */
export function retroBallScale(distance: number, fieldOfView: number) {
  const worldSpan = 2 * distance * Math.tan((fieldOfView * Math.PI) / 360);
  return Math.min(3, Math.max(1, (2.4 * worldSpan) / (RETRO_HEIGHT * 2 * BALL.radius)));
}

export function createRetroRender(renderer: WebGLRenderer, scene: Scene, camera: Camera) {
  const size = { width: 0, height: 0 };
  return {
    scale: 1,
    bloom: false,
    observe() {},
    resize(width: number, height: number) {
      if (size.width === width && size.height === height) return;
      size.width = width;
      size.height = height;
      const buffer = retroBuffer(width, height);
      renderer.setSize(buffer.width, buffer.height, false);
    },
    render() {
      renderer.render(scene, camera);
    },
    dispose() {},
  };
}

export async function loadRetroBodies() {
  const model = await loadModel(FIRST_BALL_MODELS.retroBody);
  prepareJerseyProjection(model);
  return { male: model, female: model };
}

const cream = new Color('#eeddb3');
const hair = new Color('#362c2a');
const shades = ['#dc9d6e', '#a86a45', '#89563d', '#b98154'].map((colour) => new Color(colour));

export function makeRetroJersey(root: Object3D) {
  const layers: {
    rest: ReturnType<SkinnedMesh['geometry']['getAttribute']>;
    colours: Float32BufferAttribute;
  }[] = [];
  root.traverse((node) => {
    const part = node as SkinnedMesh;
    if (!part.isSkinnedMesh) return;
    part.geometry = part.geometry.clone();
    const rest = part.geometry.getAttribute('jerseyRest');
    const colours = new Float32BufferAttribute(new Float32Array(rest.count * 3), 3);
    part.geometry.setAttribute('color', colours);
    part.material = new MeshLambertMaterial({ vertexColors: true, flatShading: true });
    layers.push({ rest, colours });
  });
  return ({ team, name, number }: LineupPlayer) => {
    const official = team === 'Official';
    const batter = team === 'India';
    const shirt = new Color(official ? '#ece1bd' : batter ? '#3685a6' : '#d8754b');
    const trousers = new Color(official ? '#415160' : batter ? '#286787' : '#b65b36');
    const tone = name.length ? [...name].reduce((n, c) => n + c.charCodeAt(0), 0) : number;
    const skin = shades[tone % shades.length] ?? cream;
    for (const { rest, colours } of layers) {
      for (let i = 0; i < rest.count; i++) {
        const y = rest.getY(i);
        const hand = !official && Math.abs(rest.getX(i)) > 0.31;
        const footwear = y < 0.115;
        const pad = batter && y < 0.58 && rest.getZ(i) > 0.045;
        const swatch =
          y > 1.71
            ? hair
            : y > 1.52 || hand
              ? skin
              : footwear || pad
                ? cream
                : y > 0.99
                  ? shirt
                  : trousers;
        colours.setXYZ(i, swatch.r, swatch.g, swatch.b);
      }
      colours.needsUpdate = true;
    }
  };
}
