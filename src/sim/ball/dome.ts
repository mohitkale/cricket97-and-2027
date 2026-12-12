import { add, cross, dot, length, lerp, normalize, scale, sub, type Vec3 } from '../core/vec.ts';
import { PITCH } from '../units.ts';
import type { BallState } from './ball.ts';

/** Inner roof of Aurora Dome, in metres relative to the centre of the ground. */
export const DOME = { radius: 90, crown: 40, edge: 16 } as const;
const slope = (DOME.crown - DOME.edge) / (DOME.radius * DOME.radius);

export function domeHeight(radiusSquared: number) {
  return DOME.crown - slope * radiusSquared;
}

// The centre must stay a ball radius below the tangent plane, even near the eaves.
function clearance({ x, y, z }: Vec3, radius: number) {
  const dz = z - PITCH.length / 2;
  const r2 = x * x + dz * dz;
  return domeHeight(r2) - y - radius * Math.sqrt(1 + 4 * slope * slope * r2);
}

/** Sweep the integrator's segment to the first contact. Leave the remainder for stepBall. */
export function strikeDome(ball: BallState, from: Vec3, velocity: Vec3, radius: number) {
  if (clearance(ball.pos, radius) > 0) return;
  let low = 0;
  let high = 1;
  for (let i = 0; i < 22; i++) {
    const f = (low + high) / 2;
    if (clearance(lerp(from, ball.pos, f), radius) > 0) low = f;
    else high = f;
  }
  const at = lerp(from, ball.pos, low);
  const z = at.z - PITCH.length / 2;
  if (at.x * at.x + z * z > DOME.radius * DOME.radius) return;
  const normal = normalize({ x: 2 * slope * at.x, y: 1, z: 2 * slope * z });
  const incoming = lerp(velocity, ball.vel, low);
  const speed = dot(incoming, normal);
  if (speed <= 0) return;
  // Damped roof panel [tuned]. Tangential impulse is limited by friction and
  // by the impulse needed to arrest slip at a solid sphere's contact point.
  const impulse = 1.48 * speed;
  const slip = add(sub(incoming, scale(normal, speed)), scale(cross(ball.spin, normal), radius));
  const magnitude = length(slip);
  const friction = 0.18 * impulse;
  const drag = scale(slip, (magnitude * 2) / 7 > friction ? -friction / magnitude : -2 / 7);
  Object.assign(ball.pos, at);
  Object.assign(ball.vel, add(sub(incoming, scale(normal, impulse)), drag));
  Object.assign(ball.spin, add(ball.spin, scale(cross(normal, drag), 2.5 / radius)));
  return low;
}
