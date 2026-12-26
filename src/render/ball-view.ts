import {
  BufferAttribute,
  DoubleSide,
  DynamicDrawUsage,
  Group,
  Mesh,
  type Object3D,
  type PerspectiveCamera,
  PlaneGeometry,
  type Quaternion,
  ShaderMaterial,
  type Vector3,
} from 'three';
import type { Vec3 } from '../sim/ball/ball';
import { BALL } from '../sim/units';

const TRAIL_POINTS = 19;

/** Gentle aid only on distant lofts. The contrast marker carries the rest. */
export function flightScale(camera: PerspectiveCamera, ball: Vector3, height: number) {
  const span = camera.position.distanceTo(ball) * Math.tan((camera.fov * Math.PI) / 360);
  const scale = Math.min(1.15, Math.max(1, (4 * span) / (height * BALL.radius)));
  const t = Math.min(1, Math.max(0, (ball.y - 2.5) / 4));
  return 1 + (scale - 1) * t * t * (3 - 2 * t);
}

/** The ball's diameter on screen in CSS pixels, at its physical size. */
export function apparentBallSize(camera: PerspectiveCamera, ball: Vector3, height: number) {
  const span = camera.position.distanceTo(ball) * Math.tan((camera.fov * Math.PI) / 360);
  return (height * BALL.radius) / Math.max(span, BALL.radius);
}

/**
 * How strongly the screen marker picks out the ball, 0 to 1: high in the air, where it can
 * merge with sky or roof, or struck and only a few pixels across. `height` is in metres,
 * `size` in CSS pixels.
 */
export function ballMarkerStrength(height: number, size: number, struck: boolean): number {
  const clamp = (value: number) => Math.min(1, Math.max(0, value));
  return Math.max(clamp((height - 4) / 3), struck ? clamp(4.5 - size) : 0);
}

/** Present the sim's ball position and a seam orientation integrated by the caller. */
export function createBallView(model: Object3D) {
  const root = new Group();
  const ball = new Group();
  ball.add(model);
  root.add(ball);

  const opacity = { value: 0 };
  const shadow = new Mesh(
    new PlaneGeometry(1, 1),
    new ShaderMaterial({
      uniforms: { opacity },
      transparent: true,
      depthWrite: false,
      vertexShader: `
        varying vec2 spot;
        void main() {
          spot = uv * 2.0 - 1.0;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }`,
      fragmentShader: `
        uniform float opacity;
        varying vec2 spot;
        void main() {
          float falloff = 1.0 - smoothstep(0.08, 1.0, length(spot));
          gl_FragColor = vec4(0.025, 0.045, 0.035, falloff * opacity);
        }`,
    }),
  );
  shadow.rotation.x = -Math.PI / 2;
  root.add(shadow);

  // Paired vertices form a tapered screen-space strip, even on low resolution phones.
  const strip = new PlaneGeometry(1, 1, 1, TRAIL_POINTS - 1);
  const positions = strip.getAttribute('position') as BufferAttribute;
  const tangent = new BufferAttribute(new Float32Array(positions.count * 3), 3);
  strip.setAttribute('tangentPath', tangent.setUsage(DynamicDrawUsage));
  positions.setUsage(DynamicDrawUsage);
  const pixels = { value: 1 / 720 };
  const trail = new Mesh(
    strip,
    new ShaderMaterial({
      side: DoubleSide,
      transparent: true,
      depthWrite: false,
      uniforms: { pixels },
      vertexShader: `attribute vec3 tangentPath; uniform float pixels; varying vec2 ribbon;
      void main(){
        vec4 p=modelViewMatrix*vec4(position,1.);
        vec3 d=mat3(modelViewMatrix)*tangentPath;
        vec2 axis=d.xy*p.z-p.xy*d.z;
        vec2 normal=vec2(-axis.y,axis.x)/max(.00001,length(axis));
        gl_Position=projectionMatrix*p;
        normal.x*=projectionMatrix[0][0]/projectionMatrix[1][1];
        ribbon=vec2(uv.x*2.-1.,1.-uv.y);
        gl_Position.xy+=normal*gl_Position.w*pixels*ribbon.x*(.55+2.3*ribbon.y);
      }`,
      fragmentShader: `varying vec2 ribbon;
      void main(){
        float edge=abs(ribbon.x);
        gl_FragColor=vec4(mix(vec3(1.,.96,.72),vec3(.06,.15,.19),smoothstep(.45,.82,edge)),
          ribbon.y*(1.-smoothstep(.77,1.,edge))*.91);
      }`,
    }),
  );
  trail.frustumCulled = false;
  trail.visible = false;
  root.add(trail);

  return {
    root,
    trail,
    setPose(position: Vec3, orientation: Quaternion, surfaceHeight: number) {
      ball.position.set(position.x, position.y, position.z);
      ball.quaternion.copy(orientation);
      const clearance = Math.max(0, position.y - surfaceHeight - BALL.radius);
      shadow.position.set(position.x, surfaceHeight + 0.003, position.z);
      shadow.scale.setScalar(BALL.radius * 3.6 + Math.min(0.12, clearance * 0.065));
      opacity.value = 0.65 / (1 + clearance * 5);
    },
    setTrail(
      samples: readonly Vec3[],
      through: number,
      head: Vec3,
      enabled: boolean,
      first = 0,
      height = 720,
    ) {
      const start = Math.max(first, through - TRAIL_POINTS + 2);
      trail.visible = enabled && through >= start && through > 0;
      if (!trail.visible) return;
      pixels.value = 1 / Math.max(1, height);
      let previous = samples[start]!;
      const skip = TRAIL_POINTS - 2 - through + start;
      // Only the drawn suffix belongs to this delivery or throw.
      for (let i = skip; i < TRAIL_POINTS; i++) {
        const index = start + i - skip;
        const point = i === TRAIL_POINTS - 1 ? head : samples[index]!;
        const next = i >= TRAIL_POINTS - 2 ? head : samples[index + 1]!;
        for (let id = 2 * i; id <= 2 * i + 1; id++) {
          positions.setXYZ(id, point.x, point.y, point.z);
          tangent.setXYZ(id, next.x - previous.x, next.y - previous.y, next.z - previous.z);
        }
        previous = point;
      }
      strip.setDrawRange(skip * 6, (TRAIL_POINTS - 1 - skip) * 6);
      positions.needsUpdate = tangent.needsUpdate = true;
    },
    dispose() {
      shadow.geometry.dispose();
      shadow.material.dispose();
      trail.geometry.dispose();
      trail.material.dispose();
      root.removeFromParent();
    },
  };
}
