import { Color, DirectionalLight, EquirectangularReflectionMapping, type Scene } from 'three';
import { HDRLoader } from 'three/addons/loaders/HDRLoader.js';
import type { LightCondition } from '../game/venues';
import { PITCH } from '../sim/units';
import { assetUrl } from './assets';
import { FIRST_BALL_GROUND } from './first-ball-assets';

const skies = {
  day: { brightness: 0.66, tint: '#94bcd5' },
  dusk: { brightness: 1.08, tint: '#8b6c6b' },
  night: { brightness: 0.45, tint: '#172437' },
} as const;

export async function setBroadcastSky(scene: Scene, condition: LightCondition, phone: boolean) {
  const { brightness, tint } = skies[condition];
  scene.background = new Color(tint);
  const panorama = await new HDRLoader()
    .loadAsync(assetUrl(FIRST_BALL_GROUND.skies[condition]))
    .catch(() => undefined);
  if (!panorama) return false;
  // Move the HDR's nearby houses and trees below the sightline of elevated
  // cameras. Keep the zenith fixed and let the stadium supply the horizon.
  const { width, height, data } = panorama.image;
  if (data instanceof Uint16Array || data instanceof Float32Array) {
    const stride = width * 4;
    const sky = condition === 'dusk' ? 0.41 : 0.33;
    for (let row = height - 1; row >= 0; row--) {
      const t = row / height;
      const source = t <= 0.56 ? sky * (t / 0.56) : sky + (1 - sky) * ((t - 0.56) / 0.44);
      const offset = Math.floor(source * height) * stride;
      data.copyWithin(row * stride, offset, offset + stride);
    }
  }
  panorama.mapping = EquirectangularReflectionMapping;
  scene.background = panorama;
  scene.backgroundIntensity = brightness;
  if (!phone) {
    scene.environment = panorama;
    scene.environmentIntensity = condition === 'night' ? 0.22 : 0.32;
  }
  return true;
}

const CORNERS = [
  [-1, -1],
  [1, -1],
  [-1, 1],
  [1, 1],
] as const;

export function stadiumFloodlights(
  scene: Scene,
  condition: 'dusk' | 'night',
  phone: boolean,
  shadowCount = 4,
) {
  const night = condition === 'night';
  const lights = CORNERS.map(([x, z], index) => {
    const strength = night ? (index === 0 ? 0.88 : 0.63) : 0.27;
    const light = new DirectionalLight(index < 2 ? '#e5ecff' : '#fff2dc', strength);
    // Keep all four light sources. Reserve phone draw calls for the animated scenery.
    light.castShadow = night && index < shadowCount;
    const edge = 6;
    Object.assign(light.shadow.camera, {
      left: -edge,
      right: edge,
      top: edge,
      bottom: -edge,
      near: 1,
      far: 36,
    });
    const size = phone ? 256 : 512;
    light.shadow.mapSize.set(size, size);
    light.shadow.radius = 3;
    light.shadow.bias = -0.0018;
    light.shadow.normalBias = 0.018;
    scene.add(light, light.target);
    return { light, x, z };
  });
  function setEnd(end: number) {
    for (const { light, x, z } of lights) {
      light.position.set(x * 9, 12, end + z * 10);
      light.target.position.set(0, 0.15, end - (end === 0 ? -1 : 1) * 1.75);
    }
  }
  setEnd(PITCH.length);
  return setEnd;
}
