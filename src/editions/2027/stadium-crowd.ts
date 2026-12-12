import {
  BufferAttribute,
  Color,
  DoubleSide,
  InstancedBufferAttribute,
  InstancedBufferGeometry,
  Mesh,
  ShaderMaterial,
  SRGBColorSpace,
  TextureLoader,
  Vector3,
} from 'three';
import { type StadiumKey, stadiumSeats } from '../../game/stadium-seating';
import { assetUrl } from '../../render/assets';
import { FIRST_BALL_GROUND } from '../../render/first-ball-assets';

import { GROUND } from '../../sim/agents/field';
import type { Vec3 } from '../../sim/core/vec';

/** Follow the current ball, never the predicted result. Fixed stands and stereo
 * microphones stay in stadium space when the batters change ends. */
export function crowdAttention(ball: Vec3, reverse: boolean) {
  const dz = ball.z - GROUND.centre.z;
  const radius = Math.hypot(ball.x, dz);
  const deep = Math.max(
    0,
    (radius - GROUND.circleRadius) / (GROUND.boundaryRadius - GROUND.circleRadius),
  );
  const high = Math.max(0, (ball.y - 4) / 22);
  const strength = Math.min(1, Math.max(deep, high * 0.62));
  if (strength === 0) return;
  const sign = reverse ? -1 : 1;
  const x = radius ? (sign * ball.x) / radius : 0;
  const z = radius ? (sign * dz) / radius : sign;
  return { x: x * 74, z: GROUND.centre.z + z * 74, strength, pan: -x * Math.min(1, radius / 24) };
}

type Attention = ReturnType<typeof crowdAttention>;

export function crowdExcitement(age: number, peak: number) {
  if (age < 0) return 0;
  return Math.min(age / 0.34, 1) * Math.max(0, 1 - Math.max(0, age - 1.35) / 3.2) * peak;
}

// The first kit belongs to the batting side, even in a chase. The opposition
// stays mostly seated and a smaller neutral section applauds both sides.
export function chasePressure(needed: number, balls: number) {
  if (needed <= 0 || balls <= 0 || balls > 12 || needed > 6 * balls) return 0;
  return Math.min(1, (13 - balls) / 8) * (0.55 + Math.min(0.45, (needed / balls) * 0.3));
}

export function crowdResponse(
  event: 'FOUR' | 'SIX' | 'WICKET' | 'RUN' | 'DOT' | 'WIN',
  pressure = 0,
) {
  if (event === 'WIN') return { peak: 1, batting: 1, fielding: 0.09 };
  if (event === 'RUN') return { peak: 0.32 + pressure * 0.36, batting: 1, fielding: 0.08 };
  if (event === 'DOT') return { peak: 0.22 + pressure * 0.33, batting: 0.08, fielding: 1 };
  const peak = event === 'SIX' ? 1 : event === 'FOUR' ? 0.68 : 0.92;
  return {
    peak: Math.min(1, peak + 0.16 * pressure),
    batting: event === 'WICKET' ? 0.13 : 1,
    fielding: event === 'WICKET' ? 1 : 0.13,
  };
}

/** A second boundary in a row stays with the batters. A change of side
 * can still cut straight to the celebrating team. */
export function squadCamera(
  enabled: boolean,
  reduced: boolean,
  team: string,
  ball: number,
  last?: { team: string; ball: number },
) {
  return enabled && !reduced && (!last || last.team !== team || ball > last.ball + 1);
}

export async function loadStadiumCrowd(key: StadiumKey, phone: boolean, night: boolean) {
  const atlas = await new TextureLoader().loadAsync(assetUrl(FIRST_BALL_GROUND.crowdCards));
  atlas.colorSpace = SRGBColorSpace;
  // Each mask owns its tile. The half texel inset supplies enough padding at this scale.
  atlas.generateMipmaps = false;
  atlas.minFilter = atlas.magFilter;
  const positions = stadiumSeats(key, phone);
  const geometry = new InstancedBufferGeometry();
  geometry.setAttribute(
    'position',
    new BufferAttribute(new Float32Array([-0.5, 0, 0, 0.5, 0, 0, 0.5, 1, 0, -0.5, 1, 0]), 3),
  );
  geometry.setAttribute('uv', new BufferAttribute(new Float32Array([0, 0, 1, 0, 1, 1, 0, 1]), 2));
  geometry.setAttribute('seat', new InstancedBufferAttribute(positions, 4));
  geometry.setIndex([0, 1, 2, 0, 2, 3]);
  geometry.instanceCount = positions.length / 4;
  const clock = { value: 0 };
  const energy = { value: 0 };
  const age = { value: 0 };
  const batting = { value: 1 };
  const fielding = { value: 1 };
  const home = new Color(0x5baaff);
  const away = new Color(0xffdc62);
  const focus = new Vector3();
  const sector = new Vector3();
  const watching = { value: 0 };
  const material = new ShaderMaterial({
    side: DoubleSide,
    uniforms: {
      crowdAtlas: { value: atlas },
      clock,
      energy,
      age,
      batting,
      fielding,
      home: { value: home },
      away: { value: away },
      focusSeat: { value: focus },
      sector: { value: sector },
      watching,
      dark: { value: night ? 1 : 0 },
    },
    vertexShader: `
      attribute vec4 seat;
      uniform vec3 focusSeat, sector;
      uniform float watching;
      uniform float clock, energy, age, batting, fielding;
      varying vec2 cardUV;
      varying vec2 atlasUV;
      varying float member, allegiance;
      varying float rising;
      float hash(vec2 p) { return fract(sin(dot(p, vec2(12.9898,78.233))) * 43758.546); }
      void main() {
        if (distance(seat.xyz, focusSeat) < 1.52) {
          gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
          return;
        }
        member = hash(seat.xz);
        float individuality = fract(member * 13.31);
        // Sections share a favourite, with scattered visiting fans in each bay.
        float section = floor(seat.w * 10.1859);
        float localFan = mod(floor(section * 0.25) + floor(section * 0.5), 2.0);
        allegiance = member < 0.14 ? 0.5 : member < 0.36 ? 1.0 - localFan : localFan;
        float support = allegiance == 0.5 ? 0.59 : mix(batting, fielding, allegiance);
        // A clap spreads from the nearest seats. A wicket starts across the bowl.
        float metres = distance(seat.xyz, sector);
        float lag = sector.y > 0.0 ? metres / 343.0 : 0.3 * fract(section * 0.618);
        float delay = lag + 0.19 * individuality;
        float state = energy * smoothstep(delay, delay + 0.19, age)
          * support * (0.84 + 0.26 * individuality);
        // Both sides can stand to see an incoming ball, but no one celebrates early.
        float nearBall = 1.0 - smoothstep(6.0, 32.0, metres);
        state = max(state, watching * nearBall * (0.53 + 0.17 * individuality));
        float category = state > 0.73 ? 3.0 : state > 0.50 ? 2.0 : state > 0.18 ? 1.0 : 0.0;
        rising = max(0.0, category - 1.0);
        float pose = mod(floor(clock * (category > 0.0 ? 4.1 : 1.2) + individuality * 7.0), 2.0);
        float index = category * 2.0 + pose + (member >= 0.49 ? 8.0 : 0.0);
        cardUV = uv;
        vec2 tile = vec2(fract(member * 5.73) > .5 ? uv.x : 1. - uv.x, uv.y);
        vec2 inset = mix(vec2(0.009, 0.006), vec2(0.991, 0.994), tile);
        atlasUV = (vec2(mod(index, 4.0), 3.0 - floor(index / 4.0)) + inset) / 4.0;
        float width = 0.68 + 0.22 * individuality;
        float height = (rising > 0.5 ? 1.45 : 1.02) + 0.11 * individuality;
        vec3 horizontal = vec3(cos(seat.w), 0.0, -sin(seat.w)) * position.x * width;
        gl_Position = projectionMatrix * modelViewMatrix *
          vec4(seat.xyz + horizontal + vec3(0.0, position.y * height, 0.0), 1.0);
      }
    `,
    fragmentShader: `
      uniform sampler2D crowdAtlas;
      uniform vec3 home, away;
      uniform float clock, dark;
      varying vec2 cardUV, atlasUV;
      varying float member, rising, allegiance;
      void main() {
        vec4 pixel = texture2D(crowdAtlas, atlasUV);
        float shade = fract(member * 23.7);
        vec3 neutral = mix(vec3(.12, .14, .18), vec3(.87, .83, .72), shade);
        vec3 tint = allegiance == 0.5 ? neutral : mix(home, away, allegiance);
        tint = mix(tint, neutral, shade * shade * .52);
        float mask = smoothstep(0.025, 0.14, pixel.g - max(pixel.r, pixel.b));
        vec3 colour = mix(pixel.rgb, tint * (0.50 + 0.89 * pixel.g), mask);
        colour *= (0.51 + 0.35 * fract(member * 17.0)) * (1.0 - 0.34 * dark);
        bool waving = member > 0.979 && rising > 1.5 &&
          abs(cardUV.x - 0.70) < 0.19 && abs(cardUV.y - 0.81 - sin(clock * 6.0 + member * 30.0) * 0.055) < 0.075;
        bool phone = dark > 0.5 && member < 0.035 && sin(clock * 2.0 + member * 900.0) > 0.19 &&
          distance(cardUV, vec2(0.58, 0.61)) < 0.037;
        if (waving) colour = tint * 1.15;
        else if (phone) colour = vec3(0.79, 0.91, 1.17);
        else if (pixel.a < 0.4) discard;
        gl_FragColor = vec4(colour, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `,
  });
  const mesh = new Mesh(geometry, material);
  mesh.frustumCulled = false;
  let event = -Infinity;
  let peak = 0;
  let arrival: Attention;
  let incoming: Attention;
  return {
    mesh,
    positions,
    focus,
    count: geometry.instanceCount,
    setTeams(first: number, second: number) {
      home.setHex(first);
      away.setHex(second);
    },
    follow(ball?: Attention) {
      incoming = ball;
    },
    react(at: number, call: Parameters<typeof crowdResponse>[0], pressure = 0) {
      arrival = call === 'FOUR' || call === 'SIX' ? incoming : undefined;
      event = at;
      const response = crowdResponse(call, pressure);
      peak = response.peak;
      batting.value = response.batting;
      fielding.value = response.fielding;
    },
    sample(now: number) {
      const elapsed = now - event;
      const target = incoming ?? (elapsed >= 0 ? arrival : undefined);
      if (target) sector.set(target.x, 4, target.z);
      else sector.setScalar(0);
      watching.value =
        incoming?.strength ?? (target?.strength ?? 0) * Math.max(0, 1 - elapsed / 0.62);
      clock.value = now;
      age.value = Math.min(5, elapsed);
      energy.value = crowdExcitement(elapsed, peak);
      return energy.value;
    },
  };
}
