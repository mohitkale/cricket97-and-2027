import {
  BufferGeometry,
  type Camera,
  Color,
  Float32BufferAttribute,
  MathUtils,
  Mesh,
  type MeshStandardMaterial,
  type Object3D,
  type Scene,
  SkinnedMesh,
  type Texture,
  Uint16BufferAttribute,
  Vector3,
  Vector4,
  type WebGLRenderer,
} from 'three';
import { uploadPortrait } from '../../render/assets';
import { prepareExpression } from '../../render/morph-layer';
import type { playerAppearance } from './player-appearance';

// Bind the fitted portrait to the same skeleton as the shirt, in its rest frame.
// The face and jaw follow Head. The lower throat follows neck_01 into the shoulders.
export function skinPortrait(face: Mesh, body: SkinnedMesh) {
  const portrait = new SkinnedMesh(face.geometry, face.material);
  portrait.name = face.name;
  portrait.position.copy(face.position);
  portrait.scale.copy(face.scale);
  portrait.quaternion.copy(face.quaternion);
  portrait.morphTargetDictionary = face.morphTargetDictionary;
  // The GLB packs body vertices in a scaled, centred space. Undo that
  // transform before using the portrait's socket-relative rest coordinates.
  const rig = body.skeleton;
  const joint = rig.bones.findIndex((bone) => bone.name === 'Head');
  const bind = rig.bones[joint]!.matrixWorld.clone().multiply(rig.boneInverses[joint]!).invert();
  portrait.bind(rig, bind.multiply(face.matrixWorld));
  return portrait;
}

const throatWeight = (y: number) => 0.95 * (1 - MathUtils.smoothstep(y, -0.037, 0.021));
const collars = new WeakMap<BufferGeometry, BufferGeometry>();
// The body and the portrait overlap below the jaw. Ease just the last few
// centimetres of cloth onto the same joints as the portrait so a shoulder
// lift or a look over the shoulder can't pull the cut edge into view.
function fitOpening(geometry: BufferGeometry, mesh: SkinnedMesh, male: boolean) {
  const joint = mesh.skeleton?.bones.findIndex((b) => b.name === 'Head');
  if (joint === undefined || joint < 0) return;
  const scale = new Vector3().setFromMatrixScale(mesh.skeleton.boneInverses[joint]!).x;
  const rest = geometry.getAttribute('jerseyRest');
  // Isolate both editable attributes while retaining their interleaved data.
  const buffers = {};
  const positions = geometry.getAttribute('position').clone(buffers);
  const indices = geometry.getAttribute('skinIndex');
  const neck = mesh.skeleton.bones.findIndex((b) => b.name === 'neck_01');
  const weights = geometry.getAttribute('skinWeight').clone(buffers);
  const w = new Vector4();
  const radius = male ? 0.044 : 0.032;
  const centre = male ? -0.009 : -0.003;
  for (let i = 0; i < rest.count; i++) {
    const y = rest.getY(i),
      x = rest.getX(i),
      z = rest.getZ(i) - centre;
    if (y <= 1.49 || y >= 1.606 || Math.abs(x) >= 0.155) continue;
    const blend =
      MathUtils.smoothstep(y, male ? 1.523 : 1.512, male ? 1.546 : 1.54) *
      (1 - MathUtils.smoothstep(Math.abs(x), 0.112, 0.155)) *
      (1 - MathUtils.smoothstep(y, 1.582, 1.606));
    const inset =
      ((1 / Math.max(1, Math.hypot(x / radius, z / (male ? 0.029 : 0.023))) - 1) * blend) / scale;
    const lip =
      MathUtils.smoothstep(y, 1.49, 1.535) *
      (1 - MathUtils.smoothstep(y, 1.54, 1.564)) *
      (1 - MathUtils.smoothstep(Math.abs(x), 0.066, 0.156));
    positions.setY(i, positions.getY(i) + (lip * (male ? 0.01 : 0.016)) / scale);
    positions.setX(i, positions.getX(i) + x * inset);
    positions.setZ(i, positions.getZ(i) + z * inset);
    w.fromBufferAttribute(weights, i);
    for (let j = 0; j < 4; j++) {
      if (indices.getComponent(i, j) !== joint) continue;
      w.multiplyScalar(1 - blend);
      const k = [0, 1, 2, 3].find((k) => k !== j && indices.getComponent(i, k) === neck);
      const share = k === undefined ? 0 : throatWeight(y - 1.569) * blend;
      w.setComponent(j, w.getComponent(j) + blend - share);
      if (k !== undefined) w.setComponent(k, w.getComponent(k) + share);
      weights.setXYZW(i, w.x, w.y, w.z, w.w);
      break;
    }
  }
  geometry.setAttribute('position', positions);
  geometry.setAttribute('skinWeight', weights);
}

function belowCollar(mesh: SkinnedMesh, male: boolean) {
  const source = mesh.geometry;
  let trimmed = collars.get(source);
  if (trimmed) return trimmed;
  const rest = source.getAttribute('jerseyRest');
  const index = source.getIndex();
  if (!index) throw new Error('Expected an indexed cricket body');
  const kept: number[] = [];
  const head: number[] = [];
  for (let i = 0; i < index.count; i += 3) {
    const triangle = [index.getX(i), index.getX(i + 1), index.getX(i + 2)];
    if (triangle.some((id) => rest.getY(id) <= 1.556 || Math.abs(rest.getX(id)) > 0.115))
      kept.push(...triangle);
    else head.push(...triangle);
  }
  trimmed = new BufferGeometry();
  for (const [name, attr] of Object.entries(source.attributes)) trimmed.setAttribute(name, attr);
  // The head is dressed separately. Keep all garment shapes, but avoid
  // uploading 6–12 unused facial targets per body on a lens change.
  const firstFace = mesh.morphTargetDictionary?.Jawline;
  trimmed.morphAttributes =
    firstFace === 4
      ? Object.fromEntries(
          Object.entries(source.morphAttributes).map(([key, channels]) => [
            key,
            channels?.slice(0, firstFace),
          ]),
        )
      : source.morphAttributes;
  trimmed.morphTargetsRelative = source.morphTargetsRelative;
  trimmed.boundingSphere = source.boundingSphere;
  trimmed.boundingBox = source.boundingBox;
  trimmed.setIndex(kept.concat(head));
  trimmed.setDrawRange(0, kept.length);
  fitOpening(trimmed, mesh, male);
  collars.set(source, trimmed);
  return trimmed;
}

// Median cheek and forearm texels sampled from the respective CC0 albedos.
// Convert through sRGB before taking ratios so the body keeps its painted detail.
const bodySwatches = { male: new Color(0xdba087), female: new Color(0xe7a791) };
const cheekSwatches = {
  male: [0xecb694, 0xdcab8a, 0x593926].map((rgb) => new Color(rgb)),
  female: [0xe5bea3, 0xe6b99c, 0x6c3d2a].map((rgb) => new Color(rgb)),
};

// Both meshes share the same albedo in the overlap below the jaw.
export const THROAT = new Color(0.47, 0.222, 0.15);
// Match the shading normal where the two surfaces overlap above the collar.
export const THROAT_RISE = 0.018;

const finishes = new WeakMap<MeshStandardMaterial, Map<string, MeshStandardMaterial>>();
const tiles = new WeakMap<Texture, Texture[]>();
function faceMaterial(
  original: MeshStandardMaterial,
  beard: number,
  tint: Color,
  tile: number,
  skin: Color,
) {
  const key = beard + '/' + tint.toArray().join(',') + '/' + tile;
  let variants = finishes.get(original);
  if (!variants) {
    variants = new Map();
    finishes.set(original, variants);
  }
  let mat = variants.get(key);
  if (mat) return mat;
  mat = original.clone();
  // Cloning a texture increments its shared source version. Make the three
  // UV windows before the first upload, not each time a new shirt takes guard.
  // The depth and colour passes must sample the same alpha mask.
  if (mat.map) {
    const atlas = mat.map;
    let maps = tiles.get(atlas);
    if (!maps) {
      maps = [0, 1, 2].map((index) => {
        const map = atlas.clone();
        map.repeat.x /= 3;
        map.offset.x = (map.offset.x + index) / 3;
        return map;
      });
      tiles.set(atlas, maps);
    }
    mat.map = maps[tile]!;
  }
  const pigment = tint.clone();
  const throat = THROAT.clone().multiply(skin);
  mat.customProgramCacheKey = () => 'cricket-head';
  mat.onBeforeCompile = (shader) => {
    shader.vertexShader =
      'attribute float neckBlend; varying float nape; attribute vec3 scalp; varying float crop; varying vec2 face;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\nnape = neckBlend; crop = -scalp.y; face = uv * vec2(512.,768.);',
      );
    shader.uniforms.beardStyle = { value: beard };
    shader.uniforms.skinTint = { value: pigment };
    shader.uniforms.throat = { value: throat };
    shader.fragmentShader =
      'varying float nape; uniform vec3 throat; varying float crop; varying vec2 face; uniform float beardStyle; uniform vec3 skinTint;\n' +
      shader.fragmentShader.replace(
        '#include <color_fragment>',
        `
      float footprint = length(fwidth(face));
      float whiskers = 0.;
      if (vColor.b > 0.0) {
        // The diffuse atlas already shadows the eyelids. Feather the extra
        // baked occlusion there without lifting nostrils or the mouth.
        float lateral = abs(face.y - 402.);
        float orbit = 1. - smoothstep(.6, 1.45, length(vec2((face.x - 218.)/19., (lateral - 36.)/23.)));
        float cheek = 1. - smoothstep(.35, 1., length(vec2((face.x-247.)/26., (lateral-45.)/42.)));
        diffuseColor.rgb *= skinTint * mix(vColor.b, 1., .43 * orbit);
        diffuseColor.rgb *= 1. + .16 * orbit + vec3(.038,-.008,-.018) * cheek;
        float lips = 1. - smoothstep(.4,1.,length(vec2((face.x-291.)/14.,lateral/30.)));
        diffuseColor.rgb *= 1. - vec3(.028,.19,.16) * lips;
        float lidCrease = (face.x-213.) + .011 * (lateral-36.)*(lateral-36.);
        float lidShadow = (1.-smoothstep(.4,2.7,abs(lidCrease))) * orbit;
        float nose = 1.-smoothstep(.15,1.,length(vec2((face.x-253.)/17.,lateral/16.)));
        // The skin under the orbital rim and around the nose has a warmer
        // diffuse return than the forehead. Attenuate fine folds at match distance.
        diffuseColor.rgb *= 1. + vec3(.075,-.016,-.022)*(cheek + nose)
          - .17 * lidShadow * (1.-smoothstep(1.,3.,footprint));
        // Keep pigment variation in atlas space as the face turns. Fade out
        // subpixel detail before it can shimmer on the long broadcast lens.
        float detail = 1. - smoothstep(.45,1.75,footprint);
        vec2 cell = floor(face*1.18);
        float pores = fract(52.982*fract(dot(cell,vec2(.0671,.00584))))-.5;
        float temple = smoothstep(48.,98.,lateral);
        float fold = 1.-smoothstep(0.,7.,abs(lateral-17.-.46*(face.x-259.)));
        fold *= smoothstep(249.,269.,face.x)*(1.-smoothstep(280.,305.,face.x));
        diffuseColor.rgb *= (1.+pores*.15*detail)*(1.-.11*temple-.115*fold);
        diffuseColor.rgb = mix(diffuseColor.rgb, throat, smoothstep(.02,.86,nape));
      } else if (face.y < 300.) {
        // Separate eye islands in the atlas. Preserve the pupil, warm the
        // iris and shade the whites under the upper lids.
        vec2 eye = face - (face.y < 232. ? vec2(473.5,207.) : vec2(422.,258.));
        float r = length(eye);
        float iris = smoothstep(4.,7.5,r) * (1. - smoothstep(11.,14.,r));
        float lid = 1. - smoothstep(-9.,3.,eye.y);
        float limbus = (1.-smoothstep(.4,2.,abs(r-12.))) * (1.-smoothstep(1.,4.,footprint));
        diffuseColor.rgb *= 1.-.38*limbus;
        float radial = fract(52.982 * fract(dot(floor(eye/max(1.,r)*18.),vec2(.0671,.00584))));
        diffuseColor.rgb += iris * vec3(.088,.047,.017) * (.55+.45*radial) * (1.-.48*lid);
        diffuseColor.rgb *= 1. - (.13 + .27 * lid) * smoothstep(13.,17.,r);
        diffuseColor.rgb += vec3(.52,.54,.57) * (1. - smoothstep(.55,2.35,length(eye + vec2(3.,4.))));
      }
      else {
        // Teeth sit inside the mouth. Keep enamel out of the direct fill.
        diffuseColor.rgb *= vec3(.58,.51,.45);
      }
      // The fitted asset already marks the hairline. Keep a tapered short
      // cut where it shows through a cap or there is no separate hairstyle.
      float hair = smoothstep(0.008, 0.046, crop);
      float bristle = fract(52.982*fract(dot(floor(face*vec2(1.1,1.9)),vec2(.0671,.00584))))-.5;
      hair = clamp(hair + bristle*hair*(1.-hair)*(1.-smoothstep(1.,3.,footprint)),0.,1.);
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.016,0.012,0.010), hair * 0.98);
      // Texture-space hair grows with the skin as the jaw moves. Use the
      // fitted surface masks to reject the ears, mouth and far UV islands.
      if (beardStyle > 0.5 && vColor.b > 0.0) {
        float side = abs(face.y - 402.);
        float edge = 303. - 86. * smoothstep(14.,126.,side);
        float jaw = smoothstep(edge - 14., edge + 14., face.x) * vColor.r;
        jaw *= 1. - smoothstep(87.,130.,side);
        float upperLip = 1. - smoothstep(.35,1.15,length(vec2((face.x - 274. - side*.22)/6.6, side/34.)));
        upperLip *= .45 + .55 * vColor.g;
        float mask = beardStyle > 2.5 ? upperLip : max(upperLip, jaw);
        float fibre = fract(52.982 * fract(dot(floor(face*1.7),vec2(.0671,.00584))));
        float detail = 1. - smoothstep(.38,1.4,footprint);
        float strand = fract(52.982 * fract(dot(floor(vec2(face.x*.48,side*1.32-face.x*.33)),vec2(.0671,.00584))));
        mask *= 1. - .24*(1. - smoothstep(0.,18.,abs(face.x-edge)));
        // Break up the edge with fine hair, keeping a continuous dark base.
        // A noisy opacity mask opens bright pinholes in a dense beard.
        whiskers = clamp(mask * (beardStyle<1.5?.34:.85) *
          (1. + ((fibre-.5)*.23+(strand-.5)*.30)*detail),0.,.94) * (1.-smoothstep(.16,.82,nape));
        vec3 hairTone = vec3(.018,.012,.009)*(1.+(strand-.5)*detail);
        diffuseColor.rgb = mix(diffuseColor.rgb,hairTone,whiskers);
      }
    `,
      );
    // A soft camera-side bounce lifts faces under the brim in tight shots.
    // Limit it to portrait distances so the pitch keeps its stadium lighting.
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <lights_fragment_end>',
      `#include <lights_fragment_end>
      float closeFill = (1.0 - smoothstep(3.0, 8.0, length(vViewPosition))) *
        max(0.0, dot(normal, vec3(-0.36, 0.26, 0.89)));
      float scatter = (1.-smoothstep(3.,8.,length(vViewPosition))) *
        (1.-abs(dot(normal,normalize(vViewPosition)))) * (1.-nape);
      reflectedLight.indirectDiffuse += diffuseColor.rgb * (vec3(.23,.21,.19)*closeFill*(1.-nape)
        + vec3(.17,.065,.039)*scatter*step(.01,vColor.b));`,
    );
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <roughnessmap_fragment>',
      `#include <roughnessmap_fragment>
      float skinRoughness = mix(.48,.69,smoothstep(9.,58.,abs(face.y-402.)));
      roughnessFactor = vColor.b > 0.0 ? mix(skinRoughness,.84,max(hair,whiskers)) : 0.21;`,
    );
  };
  variants.set(key, mat);
  return mat;
}

type Appearance = ReturnType<typeof playerAppearance>;

// Blend once when a shirt is assigned. The GPU only animates expression targets.
// Geometry and materials are shared by the lineup, batters and fielders for that shirt.
const fitted = new WeakMap<BufferGeometry, Map<string, WeakRef<BufferGeometry>>>();
// The lab and existing kits need immediate results. Deferred faces can yield
// inside a single actor's fit on slower CPUs, even before reaching the next head.
function complete<T>(work: Generator<void, T>) {
  let step = work.next();
  while (!step.done) step = work.next();
  return step.value;
}

function identityKey(profile: Appearance) {
  return [
    profile.head,
    profile.secondaryHead,
    profile.headBlend,
    ...Object.values(profile.face),
  ].join('/');
}

function* fitIdentity(
  source: BufferGeometry,
  names: Record<string, number>,
  profile: Appearance,
  part: Mesh,
  slice = false,
): Generator<void, BufferGeometry> {
  const key = identityKey(profile);
  let entries = fitted.get(source);
  if (!entries) {
    entries = new Map();
    fitted.set(source, entries);
  }
  const cached = entries.get(key)?.deref();
  if (cached) return cached;
  const geometry = new BufferGeometry();
  geometry.setIndex(source.index);
  for (const [name, attribute] of Object.entries(source.attributes))
    geometry.setAttribute(name, attribute);
  const position = source.getAttribute('position');
  const final = new Float32Array(position.count * 3);
  const neckBlend = new Float32Array(position.count);
  const eyes = [new Float32Array(final.length), new Float32Array(final.length)] as const;
  const color = source.getAttribute('color'),
    uv = source.getAttribute('uv');
  const head =
    part instanceof SkinnedMesh ? part.skeleton.bones.findIndex((b) => b.name === 'Head') : -1;
  const neck =
    part instanceof SkinnedMesh ? part.skeleton.bones.findIndex((b) => b.name === 'neck_01') : -1;
  const ids = new Uint16Array(position.count * 4),
    weights = new Float32Array(ids.length);
  const deltas = source.morphAttributes.position!;
  const endpoint = (id: number) => (id ? deltas[names['Identity' + id]!] : undefined);
  const a = endpoint(profile.head),
    b = endpoint(profile.secondaryHead);
  const traits = Object.entries(profile.face).flatMap(([name, weight]) => {
    const shape = deltas[names['Identity' + name]!];
    return shape ? [{ shape, weight }] : [];
  });
  const p = new Vector3(),
    offset = new Vector3();
  let deadline = slice ? performance.now() + 7 : Infinity;
  for (let i = 0; i < position.count; i++) {
    if (slice && i % 256 === 0 && performance.now() >= deadline) {
      yield;
      deadline = performance.now() + 7;
    }
    p.fromBufferAttribute(position, i);
    if (a) p.addScaledVector(offset.fromBufferAttribute(a, i), 1 - profile.headBlend);
    if (b) p.addScaledVector(offset.fromBufferAttribute(b, i), profile.headBlend);
    for (const { shape, weight } of traits)
      p.addScaledVector(offset.fromBufferAttribute(shape, i), weight);
    const y = p.y * part.scale.y + part.position.y;
    if (head >= 0 && neck >= 0) {
      const share = throatWeight(y);
      ids[i * 4] = head;
      ids[i * 4 + 1] = neck;
      weights[i * 4] = 1 - share;
      weights[i * 4 + 1] = share;
      // Small-angle rotations about each ocular centre. Only the two eye
      // islands move, leaving the authored eyelid and blink shapes intact.
      if (color.getZ(i) === 0 && uv.getY(i) * 768 < 300) {
        const x = p.x * part.scale.x + part.position.x;
        const z = p.z * part.scale.z + part.position.z - 0.081;
        eyes[0][3 * i] = (0.2 * z) / part.scale.x;
        eyes[0][3 * i + 2] = (-0.2 * (x - Math.sign(x) * 0.032)) / part.scale.z;
        eyes[1][3 * i + 1] = (0.14 * z) / part.scale.y;
        eyes[1][3 * i + 2] = (-0.14 * (y - 0.127)) / part.scale.z;
      }
    }
    // Work in the socket's metre coordinates. Round the nape into the
    // shirt and restore depth to the compressed front of the portrait.
    if (y < 0.032) {
      const neck = 1 - MathUtils.smoothstep(y, -0.033, -0.003);
      const tuck = 1 - MathUtils.smoothstep(y, -0.049, -0.021);
      const z = p.z * part.scale.z + part.position.z;
      const front = MathUtils.smoothstep(z, -0.05, -0.01);
      const rear = (1 - front) * (1 - MathUtils.smoothstep(y, -0.027, 0.032));
      // Keep some jaw definition above the collar and flare the base into
      // the trapezius. Ease the back more gradually to avoid a cylindrical rim.
      const base = (1 - MathUtils.smoothstep(y, -0.025, 0)) * (1 - tuck);
      p.x *= 1 + 0.065 * neck + 0.083 * base - 0.46 * tuck - 0.052 * rear;
      p.z +=
        (0.036 * neck * front + 0.007 * rear * (1 - tuck) - (z + 0.036 * front) * 0.82 * tuck) /
        part.scale.z;
    }
    neckBlend[i] = 1 - MathUtils.smoothstep(y, -0.021, 0.022);
    p.toArray(final, i * 3);
  }
  geometry.setAttribute('position', new Float32BufferAttribute(final, 3));
  if (head >= 0 && neck >= 0) {
    geometry.setAttribute('skinIndex', new Uint16BufferAttribute(ids, 4));
    geometry.setAttribute('skinWeight', new Float32BufferAttribute(weights, 4));
  }
  geometry.setAttribute('neckBlend', new Float32BufferAttribute(neckBlend, 1));
  const scalp = names.ScalpFit;
  if (scalp !== undefined) geometry.setAttribute('scalp', deltas[scalp]!);
  // Compute the shading from this person's final surface without mutating shared normals.
  geometry.deleteAttribute('normal');
  const index = geometry.index;
  if (index) {
    // Same area-weighted normals as computeVertexNormals, with time to draw
    // the reset between batches of triangles even on a slow CPU.
    const sum = new Float32BufferAttribute(final.length, 3);
    const edge = new Vector3();
    const indices = index.array;
    const out = sum.array;
    for (let i = 0; i < index.count; i += 3) {
      if (slice && i % 768 === 0 && performance.now() >= deadline) {
        yield;
        deadline = performance.now() + 7;
      }
      p.fromArray(final, indices[i + 1]! * 3);
      edge.fromArray(final, indices[i + 2]! * 3).sub(p);
      edge.cross(offset.fromArray(final, indices[i]! * 3).sub(p));
      for (let j = i; j < i + 3; j++) {
        const v = indices[j]! * 3;
        out[v] = out[v]! + edge.x;
        out[v + 1] = out[v + 1]! + edge.y;
        out[v + 2] = out[v + 2]! + edge.z;
      }
    }
    for (let i = 0; i < sum.count; i++) {
      if (slice && i % 256 === 0 && performance.now() >= deadline) {
        yield;
        deadline = performance.now() + 7;
      }
      offset
        .fromArray(out, i * 3)
        .normalize()
        .toArray(out, i * 3);
    }
    geometry.setAttribute('normal', sum);
  } else geometry.computeVertexNormals();
  const normal = geometry.getAttribute('normal');
  for (let i = 0; i < position.count; i++) {
    if (!neckBlend[i]) continue;
    p.fromArray(final, i * 3)
      .multiply(part.scale)
      .add(part.position);
    p.set(p.x, THROAT_RISE, p.z + 0.009).normalize();
    offset.fromBufferAttribute(normal, i).lerp(p, neckBlend[i]!).normalize();
    normal.setXYZ(i, offset.x, offset.y, offset.z);
  }
  geometry.morphTargetsRelative = true;
  const live = Object.entries(names).filter(([name]) => !name.startsWith('Identity'));
  geometry.morphAttributes.position = live.map(([, index]) => deltas[index]!);
  const lighting = source.morphAttributes.normal;
  if (lighting?.length) {
    const normals = live.map(([, index]) => lighting[index]!);
    if (slice) {
      for (const [, index] of live) {
        if (performance.now() >= deadline) {
          yield;
          deadline = performance.now() + 7;
        }
        prepareExpression(deltas[index]!, lighting[index]!);
      }
    }
    // Eye aim rotates only the two small iris islands. Keep the zero delta
    // from the first static identity for the appended aim channels.
    if (part instanceof SkinnedMesh) normals.push(lighting[0]!, lighting[0]!);
    geometry.morphAttributes.normal = normals;
  }
  if (part instanceof SkinnedMesh)
    for (const delta of eyes)
      geometry.morphAttributes.position.push(new Float32BufferAttribute(delta, 3));
  entries.set(key, new WeakRef(geometry));
  return geometry;
}

// Only the close mesh changes. Preserve the rig, expression array, shirt and
// lower detail meshes already held by the bowler, fielders and officials.
type Portrait = { sample: SkinnedMesh | undefined; current: () => boolean; install: () => void };
type Fitting = Generator<void, Portrait | undefined>;
const upgrade = new WeakMap<Object3D, (template: Mesh, slice: boolean) => Fitting>();
type NextFrame = () => Promise<void>;
const reserve = new WeakMap<Object3D, (profile: Appearance, frame: NextFrame) => Promise<void>>();

/** Pre-fit the next shirt without changing the visible pair or the replay. */
export function prepareBatter(root: Object3D, profile: Appearance, frame: NextFrame) {
  return reserve.get(root)?.(profile, frame);
}

async function prepare<T>(work: Generator<void, T>, frame: NextFrame, current?: () => boolean) {
  let step;
  do {
    await frame();
    if (current && !current()) return;
    step = work.next();
  } while (!step.done);
  return step.value;
}
export const PORTRAITS = 'characters/2027-portraits.glb';
function portraitFits(actors: Object3D, pack: Object3D) {
  const male = pack.getObjectByName('maleHead');
  const female = pack.getObjectByName('femaleHead');
  if (!(male instanceof Mesh && female instanceof Mesh)) return;
  const fits: ((slice: boolean) => Fitting)[] = [];
  actors.traverse((part) => {
    const apply = upgrade.get(part);
    if (apply) fits.push((slice) => apply(part.name === 'femaleHead' ? female : male, slice));
  });
  return fits;
}

/** Synchronous path for the lab. */
export function installPortraits(actors: Object3D, pack: Object3D) {
  const fits = portraitFits(actors, pack);
  if (!fits) return false;
  for (const fit of fits) complete(fit(false))?.install();
  return true;
}

/** Keep the current cast intact until the next live delivery. Split fitting,
 * shader setup and the first atlas upload across separate reset frames. */
export async function preparePortraits(
  actors: Object3D,
  pack: Object3D,
  nextFrame: () => Promise<void>,
  renderer: Pick<WebGLRenderer, 'compileAsync' | 'initTexture' | 'copyTextureToTexture'>,
  camera: Camera,
  scene: Scene,
  bowler: Object3D,
) {
  // Image decoding can finish after the player has started the next ball.
  await nextFrame();
  const fits = portraitFits(actors, pack);
  if (!fits) return;
  const ready: Portrait[] = [];
  // Warm only atlases assigned to this cast. A mixed XI can otherwise make
  // its first second-atlas upload in the middle of a throw or at the over.
  const maps = new Map<Texture['source'], Texture>();
  const focus = bowler.getObjectByName('RosterHeads')?.children[0]?.name;
  let shader: SkinnedMesh | undefined;
  for (const fit of fits) {
    const portrait = await prepare(fit(true), nextFrame);
    if (!portrait) return;
    ready.push(portrait);
    if (!portrait.sample) continue;
    const atlas = (portrait.sample.material as MeshStandardMaterial).map;
    if (atlas) maps.set(atlas.source, atlas);
    if (!shader || portrait.sample.name === focus) shader = portrait.sample;
  }
  if (!ready.length) return;
  if (shader) {
    await nextFrame();
    await renderer.compileAsync(shader, camera, scene);
    for (const map of maps.values()) await uploadPortrait(map, renderer, nextFrame);
  }
  // A wicket during the transfer can leave an earlier sample one batter
  // behind. Keep the replacement's fit off the next run-up too.
  for (const [index, portrait] of ready.entries()) {
    if (portrait.current()) continue;
    const replacement = await prepare(fits[index]!(true), nextFrame);
    if (!replacement) return;
    ready[index] = replacement;
  }
  return () => {
    for (const portrait of ready) portrait.install();
  };
}

export function bindRosterHead(root: Object3D) {
  const heads = root.getObjectByName('RosterHeads');
  if (!heads) return;
  const surfaces = [heads, root.getObjectByName('RosterHeadsMid')].map((group) => {
    const part = group?.children[0];
    if (!(part instanceof Mesh)) throw new Error('Expected a fitted head mesh');
    const names = part.morphTargetDictionary!;
    return {
      part,
      source: part.geometry,
      spare: undefined as BufferGeometry | undefined,
      names,
      expressions: Object.keys(names)
        .filter((name) => !name.startsWith('Identity'))
        .concat(part instanceof SkinnedMesh ? ['AimX', 'AimY'] : []),
      material: part.material as MeshStandardMaterial,
    };
  });
  const gender = surfaces[0]!.part.name.startsWith('female') ? 'female' : 'male';
  const pigment = new Color();
  // The identity cache uses weak references. Retain just one replacement
  // per detail level on the striker's rig until the batting order advances.
  let pending: Appearance;
  reserve.set(root, async (profile, frame) => {
    pending = profile;
    for (const surface of surfaces) {
      const { source, names, part } = surface;
      const current = () => pending === profile && source === surface.source;
      const spare = await prepare(fitIdentity(source, names, profile, part, true), frame, current);
      if (!spare) return;
      surface.spare = spare;
    }
  });

  const bodies = [0, 1].map((lod) => {
    const mesh = root.getObjectByName('body_lod' + lod) as SkinnedMesh;
    const full = mesh.geometry;
    const cropped = belowCollar(mesh, gender === 'male');
    const count = cropped.drawRange.count;
    const allNames = mesh.morphTargetDictionary,
      allWeights = mesh.morphTargetInfluences;
    const limit = cropped.morphAttributes.position?.length;
    const garmentNames =
      limit && allNames
        ? Object.fromEntries(Object.entries(allNames).filter(([, index]) => index < limit))
        : allNames;
    const garmentWeights = allWeights?.slice(0, limit);
    let helmetShadow = false;
    // Under a helmet the original skinned silhouette can share the body's shadow draw.
    // Keep only the dressed torso in the colour pass.
    mesh.onBeforeShadow = () => {
      if (helmetShadow) cropped.setDrawRange(0, Infinity);
    };
    mesh.onAfterShadow = () => {
      if (helmetShadow) cropped.setDrawRange(0, count);
    };
    return {
      mesh,
      full,
      dress(enabled: boolean, helmet: boolean) {
        mesh.geometry = enabled ? cropped : full;
        if (garmentNames && allNames && garmentWeights && allWeights) {
          mesh.morphTargetDictionary = enabled ? garmentNames : allNames;
          mesh.morphTargetInfluences = enabled ? garmentWeights : allWeights;
        }
        helmetShadow = enabled && helmet && mesh.castShadow;
      },
    };
  });
  const close = surfaces[0]!;
  let assigned: { profile: Appearance; tint: Color } | undefined;
  upgrade.set(close.part, function* (template, slice) {
    const { part } = close;
    if (!(part instanceof SkinnedMesh) || close.source === template.geometry) return;
    const names = template.morphTargetDictionary;
    if (!names || Object.keys(close.names).some((key) => names[key] !== close.names[key])) return;
    const material = template.material as MeshStandardMaterial;
    function* fit(target: SkinnedMesh, split = false) {
      if (!assigned) return;
      const { profile, tint } = assigned;
      target.material = faceMaterial(material, profile.beard, pigment, profile.portraitSkin, tint);
      target.geometry = yield* fitIdentity(template.geometry, names!, profile, target, split);
    }
    const key = assigned && identityKey(assigned.profile);
    const sample = assigned ? part.clone(false) : undefined;
    if (sample) {
      sample.position.copy(template.position);
      sample.scale.copy(template.scale);
      yield* fit(sample, slice);
    }
    return {
      sample,
      current: () => !assigned || key === identityKey(assigned.profile),
      install() {
        // Meshopt centres each export independently. Replace only that local
        // transform in the bind pose, even if the player is looking sideways.
        part.updateMatrix();
        template.updateMatrix();
        part.bindMatrix.multiply(part.matrix.clone().invert()).multiply(template.matrix);
        part.position.copy(template.position);
        part.scale.copy(template.scale);
        part.quaternion.copy(template.quaternion);
        close.material = material;
        close.source = template.geometry;
        // Look up the current shirt again. Replay or a wicket may have
        // changed the assignment since its cached geometry was prepared.
        complete(fit(part));
        upgrade.delete(part);
      },
    };
  });
  return (
    profile: ReturnType<typeof playerAppearance>,
    enabled: boolean,
    tint: Color,
    helmet = false,
  ) => {
    assigned = enabled ? { profile, tint: tint.clone() } : undefined;
    // Remove the tile's own complexion before applying the player's single skin tint.
    const base = bodySwatches[gender];
    const cheek = cheekSwatches[gender][profile.portraitSkin]!;
    pigment.setRGB(base.r / cheek.r, base.g / cheek.g, base.b / cheek.b).multiply(tint);
    for (const body of bodies) body.dress(enabled, helmet);
    for (const [level, { part, source, names, expressions, material }] of surfaces.entries()) {
      part.visible = enabled;
      // Match the body at this detail level, including the fielders omitted from shadow maps.
      part.castShadow = bodies[level]!.mesh.castShadow && !helmet;
      if (!enabled) continue;
      part.material = faceMaterial(material, profile.beard, pigment, profile.portraitSkin, tint);
      part.geometry = complete(fitIdentity(source, names, profile, part));
      // Keep one influence array per actor so reaction bindings survive lineup changes.
      if (part.morphTargetInfluences?.length !== expressions.length) {
        part.morphTargetInfluences = expressions.map(() => 0);
        part.morphTargetDictionary = Object.fromEntries(expressions.map((name, i) => [name, i]));
      }
    }
  };
}
