import type { LightCondition } from '../game/venues.ts';

/** The asset build and the older-browser HDR fallback use the same horizon. */
export function mapSkyRows(
  data: Uint16Array,
  width: number,
  height: number,
  condition: LightCondition,
) {
  // Move the HDR's nearby houses and trees below the sightline of elevated
  // cameras. Keep the zenith fixed and let the stadium supply the horizon.
  const stride = width * 4;
  const sky = condition === 'dusk' ? 0.41 : 0.33;
  for (let row = height - 1; row >= 0; row--) {
    const t = row / height;
    const source = t <= 0.56 ? sky * (t / 0.56) : sky + (1 - sky) * ((t - 0.56) / 0.44);
    const offset = Math.floor(source * height) * stride;
    data.copyWithin(row * stride, offset, offset + stride);
  }
}
