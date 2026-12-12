import {
  BufferGeometry,
  Color,
  Float32BufferAttribute,
  Mesh,
  type MeshStandardMaterial,
  type Object3D,
  type SkinnedMesh,
  Vector3,
} from 'three';
import type { playerAppearance } from './player-appearance';

const collars = new WeakMap<BufferGeometry, BufferGeometry>();
function belowCollar(source: BufferGeometry) {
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
  trimmed.morphAttributes = source.morphAttributes;
  trimmed.morphTargetsRelative = source.morphTargetsRelative;
  trimmed.boundingSphere = source.boundingSphere;
  trimmed.boundingBox = source.boundingBox;
  trimmed.setIndex(kept.concat(head));
  trimmed.setDrawRange(0, kept.length);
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

const finishes = new WeakMap<MeshStandardMaterial, Map<string, MeshStandardMaterial>>();
function faceMaterial(original: MeshStandardMaterial, beard: number, tint: Color, tile: number) {
  const key = beard + '/' + tint.toArray().join(',') + '/' + tile;
  let variants = finishes.get(original);
  if (!variants) {
    variants = new Map();
    finishes.set(original, variants);
  }
  let mat = variants.get(key);
  if (mat) return mat;
  mat = original.clone();
  // Put the tile on the map so depth and shadow passes sample the same alpha mask.
  if (mat.map) {
    mat.map = mat.map.clone();
    mat.map.repeat.x /= 3;
    mat.map.offset.x = (mat.map.offset.x + tile) / 3;
  }
  const pigment = tint.clone();
  mat.customProgramCacheKey = () => 'cricket-head';
  mat.onBeforeCompile = (shader) => {
    shader.vertexShader =
      'attribute vec3 scalp; varying float crop; varying vec2 face;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\ncrop = -scalp.y; face = uv * vec2(512.,768.);',
      );
    shader.uniforms.beardStyle = { value: beard };
    shader.uniforms.skinTint = { value: pigment };
    shader.fragmentShader =
      'varying float crop; varying vec2 face; uniform float beardStyle; uniform vec3 skinTint;\n' +
      shader.fragmentShader.replace(
        '#include <color_fragment>',
        `
      if (vColor.b > 0.0) diffuseColor.rgb *= skinTint * vColor.b;
      // The fitted asset already marks the hairline. Keep a tapered short
      // cut where it shows through a cap or there is no separate hairstyle.
      float hair = smoothstep(0.008, 0.046, crop);
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.024,0.015,0.012), hair * 0.96);
      // Texture-space hair grows with the skin as the jaw moves. Use the
      // fitted surface masks to reject the ears, mouth and far UV islands.
      if (beardStyle > 0.5 && vColor.b > 0.0) {
        float side = abs(face.y - 402.);
        float edge = 303. - 86. * smoothstep(14.,126.,side);
        float jaw = smoothstep(edge - 8., edge + 9., face.x) * vColor.r;
        float upperLip = 1. - smoothstep(.46,1.14,length(vec2((face.x - 276. - side*.22)/6.2, side/31.)));
        float mask = beardStyle > 2.5 ? upperLip : max(upperLip, jaw);
        float fibre = fract(52.982 * fract(dot(floor(face*1.7),vec2(.0671,.00584))));
        float detail = 1. - smoothstep(.6,2., length(fwidth(face)));
        diffuseColor.rgb *= 1. - mask * (beardStyle<1.5?.34:.78) * (1. + (fibre-.5)*.36*detail);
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
      reflectedLight.indirectDiffuse += diffuseColor.rgb * vec3(0.54, 0.49, 0.44) * closeFill;`,
    );
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <roughnessmap_fragment>',
      '#include <roughnessmap_fragment>\nroughnessFactor = vColor.b > 0.0 ? roughnessFactor : 0.2;',
    );
  };
  variants.set(key, mat);
  return mat;
}

type Appearance = ReturnType<typeof playerAppearance>;

// Blend once when a shirt is assigned. The GPU only animates expression targets.
// Geometry and materials are shared by the lineup, batters and fielders for that shirt.
const fitted = new WeakMap<BufferGeometry, Map<string, WeakRef<BufferGeometry>>>();
function fitIdentity(source: BufferGeometry, names: Record<string, number>, profile: Appearance) {
  const key = [
    profile.head,
    profile.secondaryHead,
    profile.headBlend,
    ...Object.values(profile.face),
  ].join('/');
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
  for (let i = 0; i < position.count; i++) {
    p.fromBufferAttribute(position, i);
    if (a) p.addScaledVector(offset.fromBufferAttribute(a, i), 1 - profile.headBlend);
    if (b) p.addScaledVector(offset.fromBufferAttribute(b, i), profile.headBlend);
    for (const { shape, weight } of traits)
      p.addScaledVector(offset.fromBufferAttribute(shape, i), weight);
    p.toArray(final, i * 3);
  }
  geometry.setAttribute('position', new Float32BufferAttribute(final, 3));
  const scalp = names.ScalpFit;
  if (scalp !== undefined) geometry.setAttribute('scalp', deltas[scalp]!);
  // Compute the shading from this person's final surface without mutating shared normals.
  geometry.deleteAttribute('normal');
  geometry.computeVertexNormals();
  geometry.morphTargetsRelative = true;
  geometry.morphAttributes.position = Object.entries(names)
    .filter(([name]) => !name.startsWith('Identity'))
    .map(([, index]) => deltas[index]!);
  entries.set(key, new WeakRef(geometry));
  return geometry;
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
      names,
      expressions: Object.keys(names).filter((name) => !name.startsWith('Identity')),
      material: part.material as MeshStandardMaterial,
    };
  });
  const gender = surfaces[0]!.part.name.startsWith('female') ? 'female' : 'male';
  const pigment = new Color();

  const bodies = [0, 1].map((lod) => {
    const mesh = root.getObjectByName('body_lod' + lod) as SkinnedMesh;
    const full = mesh.geometry;
    const cropped = belowCollar(full);
    const count = cropped.drawRange.count;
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
        helmetShadow = enabled && helmet && mesh.castShadow;
      },
    };
  });
  return (
    profile: ReturnType<typeof playerAppearance>,
    enabled: boolean,
    tint: Color,
    helmet = false,
  ) => {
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
      part.material = faceMaterial(material, profile.beard, pigment, profile.portraitSkin);
      part.geometry = fitIdentity(source, names, profile);
      // Keep one influence array per actor so reaction bindings survive lineup changes.
      if (part.morphTargetInfluences?.length !== expressions.length) {
        part.morphTargetInfluences = expressions.map(() => 0);
        part.morphTargetDictionary = Object.fromEntries(expressions.map((name, i) => [name, i]));
      }
    }
  };
}
