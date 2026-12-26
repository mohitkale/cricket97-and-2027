/**
 * Soft contact shadows under players and officials (issue #149). The sun's shadow map only
 * covers one crease and a map for every player would break the phone's draw-call budget, so
 * every body gets a soft disc on the ground, all in one instanced draw. Presentation only.
 */
import {
  DynamicDrawUsage,
  InstancedBufferAttribute,
  InstancedMesh,
  Matrix4,
  type Object3D,
  PlaneGeometry,
  ShaderMaterial,
  Vector3,
} from 'three';

/** Above the pitch strip and creases; the polygon offset handles distant depth precision. */
const LIFT = 0.012;
/** Hip height of a standing player, metres. Above this the player is in the air. */
const STANDING = 1;
const WIDTH = 0.8;

export interface ShadowCaster {
  /** The character: its `pelvis` is followed, so lunges and dives keep their shadow. */
  root: Object3D;
  /** A distant stand-in drawn instead of the body; it has no joints of its own. */
  standIn?: Object3D | undefined;
}

/** Visible itself and through every ancestor, so a hidden squad hides its shadows. */
function shown(node: Object3D): boolean {
  for (let at: Object3D | null = node; at; at = at.parent) if (!at.visible) return false;
  return true;
}

export function createContactShadows(casters: readonly ShadowCaster[], opacity: number) {
  const strength = new InstancedBufferAttribute(new Float32Array(casters.length), 1);
  strength.setUsage(DynamicDrawUsage);
  const geometry = new PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
  geometry.setAttribute('strength', strength);
  const material = new ShaderMaterial({
    uniforms: { opacity: { value: opacity } },
    transparent: true,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -4,
    polygonOffsetUnits: -4,
    vertexShader: `
      attribute float strength;
      varying float shade;
      varying vec2 spot;
      void main() {
        spot = uv * 2.0 - 1.0;
        shade = strength;
        gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.0);
      }`,
    fragmentShader: `
      uniform float opacity;
      varying float shade;
      varying vec2 spot;
      void main() {
        float falloff = 1.0 - smoothstep(0.15, 1.0, length(spot));
        gl_FragColor = vec4(0.02, 0.035, 0.025, falloff * shade * opacity);
      }`,
  });
  const mesh = new InstancedMesh(geometry, material, casters.length);
  mesh.name = 'contact-shadows';
  mesh.instanceMatrix.setUsage(DynamicDrawUsage);
  mesh.frustumCulled = false;
  mesh.count = 0;
  const hips = casters.map(({ root }) => root.getObjectByName('pelvis'));
  const at = new Vector3();
  const matrix = new Matrix4();

  return {
    mesh,
    /** Call after every character is posed and placed, before rendering. */
    update(worldReady = false) {
      let count = 0;
      for (let i = 0; i < casters.length; i++) {
        const { root, standIn } = casters[i] as ShadowCaster;
        const body = shown(root);
        if (!body && !(standIn && shown(standIn))) continue;
        const hip = body ? hips[i] : undefined;
        const anchor = hip ?? root;
        if (worldReady && hip) at.setFromMatrixPosition(hip.matrixWorld);
        else anchor.getWorldPosition(at);
        const height = hip ? at.y : STANDING;
        // A diving body is long and low; a jumping one casts a fainter shadow.
        const width = WIDTH + Math.max(0, 0.6 - height);
        matrix.makeScale(width, 1, width).setPosition(at.x, LIFT, at.z);
        mesh.setMatrixAt(count, matrix);
        strength.setX(count, 1 / (1 + Math.max(0, height - STANDING) * 4));
        count++;
      }
      mesh.count = count;
      mesh.visible = count > 0;
      mesh.instanceMatrix.needsUpdate = true;
      strength.needsUpdate = true;
    },
    dispose() {
      geometry.dispose();
      material.dispose();
      mesh.dispose();
      mesh.removeFromParent();
    },
  };
}
