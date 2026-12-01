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
} from 'three';
import { type StadiumKey, stadiumSeats } from '../../game/stadium-seating';
import { assetUrl } from '../../render/assets';
import { FIRST_BALL_GROUND } from '../../render/first-ball-assets';

export function crowdExcitement(age: number, peak: number) {
  if (age < 0) return 0;
  return Math.min(age / 0.34, 1) * Math.max(0, 1 - Math.max(0, age - 1.35) / 3.2) * peak;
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
  const home = new Color(0x5baaff);
  const away = new Color(0xffdc62);
  const material = new ShaderMaterial({
    side: DoubleSide,
    uniforms: {
      crowdAtlas: { value: atlas },
      clock,
      energy,
      home: { value: home },
      away: { value: away },
      dark: { value: night ? 1 : 0 },
    },
    vertexShader: `
      attribute vec4 seat;
      uniform float clock, energy;
      varying vec2 cardUV;
      varying vec2 atlasUV;
      varying float member;
      varying float rising;
      float hash(vec2 p) { return fract(sin(dot(p, vec2(12.9898,78.233))) * 43758.546); }
      void main() {
        member = hash(seat.xz);
        float individuality = fract(member * 13.31);
        float state = energy * (0.78 + 0.22 * individuality);
        float category = state > 0.73 ? 3.0 : state > 0.50 ? 2.0 : state > 0.18 ? 1.0 : 0.0;
        rising = category >= 2.0 ? 1.0 : 0.0;
        float pose = mod(floor(clock * (2.1 + 2.8 * state) + individuality * 7.0), 2.0);
        float index = category * 2.0 + pose + (member >= 0.49 ? 8.0 : 0.0);
        cardUV = uv;
        vec2 inset = mix(vec2(0.009, 0.006), vec2(0.991, 0.994), uv);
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
      uniform float clock, dark, energy;
      varying vec2 cardUV, atlasUV;
      varying float member, rising;
      void main() {
        vec4 pixel = texture2D(crowdAtlas, atlasUV);
        vec3 tint = member < 0.47 ? home : member < 0.85 ? away : vec3(0.37, 0.43, 0.50);
        float mask = smoothstep(0.025, 0.14, pixel.g - max(pixel.r, pixel.b));
        vec3 colour = mix(pixel.rgb, tint * (0.50 + 0.89 * pixel.g), mask);
        colour *= (0.51 + 0.35 * fract(member * 17.0)) * (1.0 - 0.34 * dark);
        bool waving = member > 0.979 && rising > 0.5 &&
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
  return {
    mesh,
    count: geometry.instanceCount,
    setTeams(first: number, second: number) {
      home.setHex(first);
      away.setHex(second);
    },
    react(at: number, strength: number) {
      event = at;
      peak = strength;
    },
    sample(now: number) {
      clock.value = now;
      energy.value = crowdExcitement(now - event, peak);
      return energy.value;
    },
  };
}
