import type { Mesh, MeshStandardMaterial, Object3D } from 'three';
import { specialGround } from '../game/special-grounds';
import { GROUND } from '../sim/agents/field';
import type { PitchType } from '../sim/ball/coefficients';
import { PITCH } from '../sim/units';

export interface SurfaceLook {
  pitch: PitchType;
  fineGrass: boolean;
  venue?: string;
}

const TINTS = {
  hard: [0.64, 0.53, 0.34],
  dry: [0.69, 0.48, 0.27],
  green: [0.51, 0.56, 0.34],
} as const;
const coords = 'varying vec2 grassXZ;';
const surfaceNoise = `
  float turfHash(vec2 point) {
    vec3 mixed = fract(vec3(point.xyx) * 0.1031);
    mixed += dot(mixed, mixed.yzx + 33.33);
    return fract((mixed.x + mixed.y) * mixed.z);
  }
  float turfNoise(vec2 point) {
    vec2 corner = floor(point);
    vec2 w = smoothstep(vec2(0.0), vec2(1.0), fract(point));
    return mix(
      mix(turfHash(corner), turfHash(corner + vec2(1.0, 0.0)), w.x),
      mix(turfHash(corner + vec2(0.0, 1.0)), turfHash(corner + vec2(1.0)), w.x),
      w.y
    ) - 0.5;
  }
`;
const clippings = `
  vec2 sampleSite = grassXZ * vec2(161.0, 216.0);
  vec2 derivative = fwidth(sampleSite);
  float sharpness = 1.0 - smoothstep(0.6, 2.1, max(derivative.x, derivative.y));
  float grassFibres = sin(sampleSite.x) * sin(sampleSite.y + sin(sampleSite.x * 0.27));
  float turfDetail = grassFibres * sharpness;
`;
// Fine shrinkage cracks are confined to exposed clay. Fade them before a
// cell gets smaller than the pixel footprint on the far side of the oval.
const fallow = `
  float rough=turfNoise(grassXZ*3.0);
  float parched=turfNoise(grassXZ*.18)+.37*turfNoise(grassXZ*.55)+rough*.18;
  float grass=smoothstep(.01,.29,parched);
  vec3 straw=mix(vec3(.33,.225,.1),vec3(.118,.128,.041),smoothstep(.04,.31,parched));
  diffuseColor.rgb=mix(diffuseColor.rgb,straw,grass);
  float trace=1.0-smoothstep(.035,.17,length(fwidth(grassXZ)));
  if(trace>0.0 && grass<.98) {
    vec2 p=grassXZ*2.85+rough*.16;
    vec2 low=vec2(5.);
    for(int j=-1;j<=1;j++)for(int i=-1;i<=1;i++){
      vec2 cell=floor(p)+vec2(float(i),float(j));
      vec2 v=cell+vec2(turfHash(cell),turfHash(cell+31.))*.72+.14-p;
      float d=dot(v,v);
      low=vec2(min(d,low.x),min(low.y,max(low.x,d)));
    }
    float fissure=1.-smoothstep(.006,.049,low.y-low.x);
    diffuseColor.rgb*=1.-fissure*trace*(1.-grass)*.53;
  }
  diffuseColor.rgb*=.98+rough*.28+.12*turfDetail+.2*turfNoise(grassXZ*.87);
`;

const footmarks = `
  float endZ = min(grassXZ.y, ${PITCH.length.toFixed(3)} - grassXZ.y);
  float z = endZ - ${PITCH.poppingCrease.toFixed(3)};
  vec2 soleA = vec2((abs(grassXZ.x) - 0.40) / 0.13, (z + 0.20) / 0.32);
  vec2 soleB = vec2((abs(grassXZ.x) - 0.61) / 0.13, (z - 0.31) / 0.35);
  float sole = 1.0 - smoothstep(0.35, 1.08, min(length(soleA), length(soleB)));
  float scuffs = 0.64 + 0.36 * sin(grassXZ.x * 61.0 + grassXZ.y * 28.0);
  float worn = min(1.0, pitchWear * (sole * scuffs + 0.07));
  diffuseColor.rgb = mix(diffuseColor.rgb * (1.0 + 0.18 * turfNoise(grassXZ * 3.2) + 0.12 * turfDetail + .08*turfNoise(grassXZ*vec2(16.,3.))), vec3(0.42, 0.27, 0.13), worn * 0.71);
`;

export function pitchWear(deliveries: number) {
  return Math.min(1, Math.max(0, deliveries) / 48);
}

export function dressPlayingSurface(root: Object3D, look: SurfaceLook) {
  const wear = { value: 0 };
  for (const name of ['outfield', 'pitch'] as const) {
    const isPitch = name === 'pitch';
    root.getObjectByName(name)?.traverse((node) => {
      const mesh = node as Mesh;
      if (!mesh.isMesh) return;
      const material = (mesh.material as MeshStandardMaterial).clone();
      mesh.material = material;
      // Bias the turf behind the strip at shallow broadcast angles.
      material.polygonOffset = !isPitch;
      material.polygonOffsetFactor = 1;
      const [red, green, blue] = isPitch ? TINTS[look.pitch] : [0.119, 0.255, 0.075];
      material.color.setRGB(red, green, blue);
      if (isPitch && (look.venue === 'beach' || look.venue === 'desert'))
        material.color.multiplyScalar(0.56);
      const special = !isPitch && look.venue && specialGround(look.venue);
      if (special) material.color.setHex(special.colour);
      const village = !isPitch && look.venue === 'lagaan';
      const bare = special && ['gully', 'beach', 'desert'].includes(look.venue!);
      material.customProgramCacheKey = () =>
        `playing-surface-${name}-${look.fineGrass}-${Boolean(bare)}-${village}`;
      material.onBeforeCompile = (shader) => {
        shader.uniforms.pitchWear = wear;
        shader.vertexShader = `${coords}\n${shader.vertexShader}`.replace(
          '#include <begin_vertex>',
          '#include <begin_vertex>\ngrassXZ = (modelMatrix * vec4(transformed, 1.0)).xz;',
        );
        shader.fragmentShader =
          `${coords}\nuniform float pitchWear;\n${surfaceNoise}\n${shader.fragmentShader}`.replace(
            '#include <color_fragment>',
            `#include <color_fragment>
          ${clippings}
          ${
            isPitch
              ? footmarks
              : village
                ? fallow
                : bare
                  ? `
              float grain = turfNoise(grassXZ * 4.0);
              float stains = turfNoise(grassXZ * 0.29);
              diffuseColor.rgb *= 0.94 + grain*.11 + stains*.18;
              `
                  : `
            float mow = sin((grassXZ.x + ${GROUND.boundaryRadius.toFixed(1)}) * 0.6283185);
            float feather = max(0.038, fwidth(mow));
            float stripe = smoothstep(-feather, feather, mow);
            // Overlapping mowing passes, variable moisture and worn approach lanes.
            float crossPass = sin(0.52*grassXZ.y + grassXZ.x*.16);
            float turfPatch = turfNoise(grassXZ*.17);
            float variation = turfNoise(grassXZ * 0.91) * .19 + .18*turfPatch + .035*crossPass;
            float end = min(grassXZ.y, ${PITCH.length.toFixed(3)} - grassXZ.y);
            float runLane = (1.-smoothstep(.5,1.1,abs(abs(grassXZ.x)-.75))) * smoothstep(-13.,-3.,end)*(1.-smoothstep(-1.4,0.,end));
            diffuseColor.rgb *= vec3(1.+.14*turfPatch,.99, .94-.09*turfPatch);
            diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.34,.27,.105), runLane*(.08+.31*pitchWear));
            float nearDetail = ${look.fineGrass ? '(1.0 - smoothstep(6.0, 23.0, length(vViewPosition)))' : '0.0'};
            diffuseColor.rgb *= 0.91 + 0.17 * stripe + variation + 0.13 * turfDetail * nearDetail;`
          }
          `,
          );
      };
    });
  }
  return (completed: number) => {
    wear.value = pitchWear(completed);
  };
}
