/**
 * Who goes for the ball, and where they meet it.
 *
 * The ball's future is known to the sim (fly a copy forward), so fielders can run to
 * where the ball will be instead of chasing where it is.
 */
import { type BallEnvironment, type BallState, cloneBall, stepBall } from '../ball/ball.ts';
import { SIM_DT } from '../units.ts';
import { insideBoundary } from './field.ts';
import { type Agent, distance, type Point, timeToCover } from './movement.ts';

/** A fielder can take the ball up to this height, jumping. Metres. */
export const CATCH_HEIGHT = 2.5;
/** Arm's reach beyond where the feet are. Metres. */
export const REACH = 0.9;
export const DIVE_REACH = 1.65;
export const DIVE_HEIGHT = 1.15;

/** Replanning should not charge a running player a second reaction or
 * credit speed in the wrong direction. Project momentum onto the chase. */
function arrival(agent: Agent, point: Point, reach: number): number {
  const { speed, limits, pos, heading } = agent;
  const distanceToBall = distance(pos, point);
  const gap = distanceToBall - reach;
  if (agent.target === null && speed === 0) return timeToCover(gap, limits);
  const delay = agent.target === null ? limits.reaction : agent.delay > 0 ? agent.delay : 0;
  if (gap <= 0) return delay;
  const along =
    (speed * ((point.x - pos.x) * heading.x + (point.z - pos.z) * heading.z)) / distanceToBall;
  const { accel, brake, topSpeed } = limits;
  if (along < 0) {
    const stopping = -along / brake;
    return delay + stopping + timeToCover(gap - (along * stopping) / 2, limits) - limits.reaction;
  }
  const toTop = (topSpeed * topSpeed - along * along) / (2 * accel);
  return (
    delay +
    (gap < toTop
      ? (Math.sqrt(along * along + 2 * accel * gap) - along) / accel
      : (topSpeed - along) / accel + (gap - toTop) / topSpeed)
  );
}

/** Pick a player on the commanded side of a low ball. A player on the
 * wrong side, or still recovering at contact, cannot use the dive. */
export function diveCandidate(
  agents: readonly Agent[],
  path: BallPath,
  direction: Point,
  cooldown: ReadonlyMap<number, number>,
  now: number,
): number | undefined {
  for (const point of path.points) {
    if (point.t < 0.05 || point.y > DIVE_HEIGHT) continue;
    if (point.t > 0.42) break;
    let selected: number | undefined;
    let closest = DIVE_REACH * DIVE_REACH;
    for (const agent of agents) {
      if ((cooldown.get(agent.id) ?? 0) > now + point.t) continue;
      const travel = agent.speed * point.t;
      const dx = point.x - agent.pos.x - agent.heading.x * travel;
      const dz = point.z - agent.pos.z - agent.heading.z * travel;
      const gap = dx * dx + dz * dz;
      if (gap > closest || dx * direction.x + dz * direction.z < 0.4) continue;
      selected = agent.id;
      closest = gap;
    }
    if (selected !== undefined) return selected;
  }
  return undefined;
}

export interface PathPoint {
  /** Seconds from now. */
  t: number;
  x: number;
  y: number;
  z: number;
  /** Bounces since now. 0 means the ball is still in the air from the bat. */
  bounces: number;
}

export interface BallPath {
  points: PathPoint[];
  /** How the path ends: over the rope, or the ball has all but stopped. */
  end: 'boundary' | 'stopped' | 'horizon';
  /** True when it crossed the rope without bouncing: six rather than four. */
  onTheFull: boolean;
}

/**
 * The ball's path for the next `seconds`, sampled every `every` steps of `dt`. Does not
 * change the ball. Planning may use a coarser `dt` than the simulation: it only has to
 * be good enough to choose who runs where.
 */
export function predictPath(
  ball: BallState,
  env: BallEnvironment,
  seconds = 12,
  every = 4,
  dt = SIM_DT,
): BallPath {
  const probe = cloneBall(ball);
  const startBounces = probe.bounces;
  const points: PathPoint[] = [];
  const steps = Math.round(seconds / dt);
  for (let step = 1; step <= steps; step++) {
    stepBall(probe, dt, env);
    const bounces = probe.bounces - startBounces;
    if (!insideBoundary(probe.pos, env.boundary)) {
      points.push({ t: step * dt, x: probe.pos.x, y: probe.pos.y, z: probe.pos.z, bounces });
      return { points, end: 'boundary', onTheFull: bounces === 0 };
    }
    if (step % every === 0) {
      points.push({ t: step * dt, x: probe.pos.x, y: probe.pos.y, z: probe.pos.z, bounces });
    }
    if (probe.rolling && probe.vel.x * probe.vel.x + probe.vel.z * probe.vel.z < 0.01) {
      return { points, end: 'stopped', onTheFull: false };
    }
  }
  return { points, end: 'horizon', onTheFull: false };
}

export interface Interception {
  fielder: number;
  /** Where the fielder should run to. */
  point: Point;
  /** Seconds from now at which ball and fielder meet. */
  time: number;
  /** A catch if the ball has not bounced by then. */
  kind: 'catch' | 'ground';
  /** Seconds the fielder has to spare. Small margins make hard chances. */
  margin: number;
}

/** The earliest point on the path that this fielder can reach in time, if any. */
export function interceptionFor(
  agent: Agent,
  path: BallPath,
  catchHeight = CATCH_HEIGHT,
  recovering = 0,
  deadline = Number.POSITIVE_INFINITY,
): Interception | null {
  for (const point of path.points) {
    // The path is chronological. Keep ties for the margin comparison.
    if (point.t > deadline) break;
    if (point.t < recovering) continue;
    if (point.y > (point.bounces === 0 ? catchHeight : CATCH_HEIGHT)) continue;
    const dx = point.x - agent.pos.x;
    const dz = point.z - agent.pos.z;
    const limit = point.t * agent.limits.topSpeed + REACH + 1e-9;
    if (dx * dx + dz * dz > limit * limit) continue;
    const needed = arrival(agent, point, REACH);
    if (needed <= point.t) {
      return {
        fielder: agent.id,
        point: { x: point.x, z: point.z },
        time: point.t,
        kind: point.bounces === 0 ? 'catch' : 'ground',
        margin: point.t - (needed > recovering ? needed : recovering),
      };
    }
  }
  return null;
}

export interface FieldingPlan {
  /** The fielder going for the ball, or null if nobody can reach it before the rope. */
  primary: Interception | null;
  /** A second fielder covering behind the first. */
  backup: { fielder: number; point: Point } | null;
}

/**
 * The fielder who can meet the ball soonest goes for it. The next best runs to a point
 * further along the ball's path, to cover a misfield.
 */
export function planFielding(
  fielders: readonly Agent[],
  path: BallPath,
  catchHeight = CATCH_HEIGHT,
  cooldown?: ReadonlyMap<number, number>,
  now = 0,
): FieldingPlan {
  let primary: Interception | null = null;
  for (const agent of fielders) {
    const option = interceptionFor(
      agent,
      path,
      catchHeight,
      (cooldown?.get(agent.id) ?? 0) - now,
      primary?.time,
    );
    if (
      option &&
      (!primary ||
        option.time < primary.time ||
        (option.time === primary.time && option.margin > primary.margin))
    ) {
      primary = option;
    }
  }

  const last = path.points[path.points.length - 1];
  if (!last) return { primary, backup: null };
  // Cover point: where the ball would be about a second after the first fielder meets it.
  const after = primary ? primary.time + 1 : 0;
  const cover = path.points.find((point) => point.t >= after) ?? last;
  let backup: FieldingPlan['backup'] = null;
  let best = Number.POSITIVE_INFINITY;
  for (const agent of fielders) {
    if (primary && agent.id === primary.fielder) continue;
    const eta = arrival(agent, cover, 0);
    const ready = (cooldown?.get(agent.id) ?? 0) - now;
    const needed = ready > eta ? ready : eta;
    if (needed < best) {
      best = needed;
      backup = { fielder: agent.id, point: { x: cover.x, z: cover.z } };
    }
  }
  return { primary, backup };
}
