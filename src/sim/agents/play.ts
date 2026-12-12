/**
 * A live ball: from the moment it leaves the bat (or passes it) until it is dead.
 *
 * Fielders run to where the ball will be, try to catch or stop it, gather and throw;
 * batters decide whether to run and can be run out. Every outcome follows from
 * positions and times, with seeded chance only where real cricket has it: whether a
 * hard chance sticks, and how straight a throw is.
 */
import { type BallEnvironment, type BallObserver, type BallState, stepBall } from '../ball/ball.ts';
import type { RandomStream } from '../core/prng.ts';
import type { Vec3 } from '../core/vec.ts';
import type { BallOutcome } from '../rules/match.ts';
import { GRAVITY, PITCH, SIM_DT } from '../units.ts';
import { insideBoundary } from './field.ts';
import {
  type BallPath,
  CATCH_HEIGHT,
  DIVE_HEIGHT,
  DIVE_REACH,
  diveCandidate,
  planFielding,
  predictPath,
  REACH,
} from './intercept.ts';
import { type Agent, distance, halt, type Point, sendTo, stepAgent } from './movement.ts';
import {
  CREASE,
  type End,
  etaHome,
  nextRunTime,
  type RunControl,
  type Runner,
  runTime,
  setOff,
  stepRunner,
} from './running.ts';

const STUMPS: Record<End, Point> = { striker: { x: 0, z: PITCH.length }, bowler: { x: 0, z: 0 } };
/** Extra seconds a batter loses turning for another run, as the batters judge it [tuned]. */
const TURN = 0.4;
/** Fielders plan against a coarser flight of the ball than the one actually simulated: three times cheaper. */
const PLAN_DT = 1 / 40;
/** Seconds from stopping the ball to letting it go, for the cleanest hands [tuned]. */
const GATHER = 0.6;
/**
 * Close in, a fielder may hit the stumps direct, but most shies miss. Batters count
 * this share of the time a taken throw would need: they accept some risk for a single.
 */
const SHY_DOUBT = 0.6;
/** Seconds to break the wicket after taking a throw. */
const TAKE = 0.3;
/** Seconds to transfer the ball before the second leg of a relay. */
const TRANSFER = 0.4;
/** Within this distance a fielder throws straight at the stumps. Metres. */
const SHY_RANGE = 25;
/** A throw this close to the stumps hits them. Metres. */
const HIT_WIDTH = 0.15;

export type PlayEvent =
  | { type: 'roof'; pos: Vec3; t: number }
  | { type: 'catch'; fielder: number; t: number }
  | { type: 'drop'; fielder: number; t: number }
  | { type: 'stop'; fielder: number; t: number }
  | { type: 'misfield'; fielder: number; t: number }
  | { type: 'throw'; fielder: number; to: End | number; t: number }
  | { type: 'direct-hit'; end: End; t: number }
  | { type: 'wicket-broken'; end: End; t: number }
  | { type: 'overthrow'; end: End; t: number }
  | { type: 'run'; total: number; t: number }
  | { type: 'boundary'; runs: 4 | 6; t: number };

export interface PlayResult {
  runs: number;
  boundary: 0 | 4 | 6;
  dismissal: null | {
    kind: 'caught' | 'run-out';
    batter: 'striker' | 'non-striker';
    fielder: number;
    crossed: boolean;
  };
  events: PlayEvent[];
  /** Seconds the ball was live. */
  duration: number;
}

export type DiveCommand = { time: number; direction: Point };

export interface PlaySetup {
  ball: BallState;
  env: BallEnvironment;
  /** All eleven of the fielding side. */
  fielders: Agent[];
  /** Ids of the players who take throws at each end: normally the keeper and the bowler. */
  guards: Record<End, number>;
  runners: [Runner, Runner];
  random: RandomStream;
  /** Seconds of safety the batters want before they will run. Negative is reckless. */
  caution?: number;
  /** The ball has not touched the bat: no catch is possible (byes, wides). */
  noCatch?: boolean;
  /** Highest catch available to a standing fielder, in metres. */
  catchHeight?: number;
  /** Omit for the fielding side's automatic choice. */
  throwEnd?: End;
  running?: RunControl;
  dives?: readonly DiveCommand[];
}

export type FieldTouch = 'catch' | 'gather' | 'release' | 'take' | 'stump';
export interface FieldObserver {
  frame(time: number, agents: readonly Agent[]): void;
  touch(time: number, actor: Agent, kind: FieldTouch, ball: Vec3, aim?: Point): void;
  dive?(time: number, actor: Agent, direction: Point): void;
  runners?(time: number, runners: readonly [Runner, Runner], status: RunStatus): void;
  wicket?(time: number, end: End, out: boolean): void;
}

export interface RunStatus {
  active: boolean;
  returning: boolean;
  available: boolean;
  /** Seconds to spare on this crossing, or a fresh run when standing. */
  margin: number;
  /** Seconds to spare after turning for another run, only while it can be queued. */
  nextMargin?: number;
  queued?: boolean;
}

type BallMode =
  | { kind: 'free' }
  | { kind: 'held'; by: number; until: number }
  | {
      kind: 'thrown';
      from: Point;
      height: number;
      to: Point;
      arrive: number;
      start: number;
      rise: number;
      target: End | number;
      shy: boolean;
      miss: number;
      by: number;
    }
  | { kind: 'taken'; end: End; by: number; until: number };

const throwSpeed = (agent: Agent) => 24 + 12 * agent.ratings.arm;
const throwRange = (agent: Agent) => 40 + 30 * agent.ratings.arm;
const clamp01 = (value: number, low: number, high: number) =>
  value < low ? low : value > high ? high : value;

/** Play the ball out. Mutates the ball, fielders and runners; returns what happened. */
export function resolvePlay(
  setup: PlaySetup,
  observe?: BallObserver,
  field?: FieldObserver,
): PlayResult {
  const { ball, env, fielders, runners, random, guards } = setup;
  const caution = setup.caution ?? 0.35;
  const byId = new Map(fielders.map((agent) => [agent.id, agent]));
  const agentOf = (id: number): Agent => {
    const agent = byId.get(id);
    if (!agent) throw new Error(`No fielder ${id}`);
    return agent;
  };
  const events: PlayEvent[] = [];
  let preferredEnd = setup.throwEnd;
  const cooldown = new Map<number, number>();
  const airborneFromBat = ball.bounces;
  const catchHeight = setup.catchHeight ?? CATCH_HEIGHT;
  const [striker, partner] = runners;

  let t = 0;
  let mode: BallMode = { kind: 'free' };
  let runs = 0;
  let boundary: 0 | 4 | 6 = 0;
  let dismissal = null as PlayResult['dismissal'];
  // The first plan runs before the first decision. Predict only once per plan.
  let path: BallPath;
  let diveIndex = 0;
  let dive: (DiveCommand & { fielder: number }) | undefined;
  let primary = -1;
  let primaryTime = Number.POSITIVE_INFINITY;
  let primaryPoint: Point = { x: ball.pos.x, z: ball.pos.z };

  /** Decide who goes for the ball and who covers the stumps. */
  /** `fresh` when the situation has changed (start, fumble, overthrow); otherwise a routine refresh. */
  function plan(fresh = true): void {
    path = predictPath(ball, env, 12, 2, PLAN_DT);
    // A ball that has already stopped has no path: it is simply where it lies.
    if (path.points.length === 0) {
      path.points.push({ t: 0, x: ball.pos.x, y: ball.pos.y, z: ball.pos.z, bounces: 1 });
    }
    const last = path.points[path.points.length - 1];
    if (last && path.end !== 'boundary') {
      // The ball stays where it stops, so someone always gets to it eventually.
      for (let extra = 1; extra <= 40; extra++)
        path.points.push({ ...last, t: last.t + extra * 0.5 });
    }
    const ceiling = !setup.noCatch && ball.bounces === airborneFromBat ? catchHeight : CATCH_HEIGHT;
    const chosen = planFielding(fielders, path, ceiling, cooldown, t);
    const busy = new Set<number>();
    // On a routine refresh the fielder already going keeps the job unless someone else is
    // clearly better. Small differences are not worth switching on the run.
    const keep =
      !fresh && primary >= 0 && (!chosen.primary || t + chosen.primary.time > primaryTime - 0.3);
    if (keep) {
      busy.add(primary);
      if (chosen.backup?.fielder === primary) chosen.backup = null;
    } else {
      primary = chosen.primary?.fielder ?? -1;
      primaryTime = chosen.primary ? t + chosen.primary.time : Number.POSITIVE_INFINITY;
    }
    if (keep) {
      // Nothing to change for the fielder already on the ball.
    } else if (chosen.primary) {
      primaryPoint = chosen.primary.point;
      sendTo(agentOf(primary), primaryPoint);
      busy.add(primary);
    } else if (last) {
      primaryPoint = { x: last.x, z: last.z };
    }
    if (chosen.backup) {
      sendTo(agentOf(chosen.backup.fielder), chosen.backup.point);
      busy.add(chosen.backup.fielder);
    }
    for (const end of ['striker', 'bowler'] as const) {
      // If the usual guard is fielding the ball, the nearest free fielder covers the stumps.
      let guard = guards[end];
      if (guard === primary || guard === chosen.backup?.fielder) {
        let best = Number.POSITIVE_INFINITY;
        for (const agent of fielders) {
          const gap = distance(agent.pos, STUMPS[end]);
          if (
            agent.id !== primary &&
            agent.id !== chosen.backup?.fielder &&
            agent.id !== guards.striker &&
            agent.id !== guards.bowler &&
            gap < best
          ) {
            best = gap;
            guard = agent.id;
          }
        }
      }
      currentGuards[end] = guard;
      if (guard !== primary)
        sendTo(agentOf(guard), { x: 0, z: STUMPS[end].z + (end === 'striker' ? 0.6 : -0.6) });
      busy.add(guard);
    }
    // Everyone else holds position. Players already on a job keep moving, with no new reaction delay.
    for (const agent of fielders) if (!busy.has(agent.id)) halt(agent);
    nextPlan = t + 0.5;
  }
  const currentGuards: Record<End, number> = { ...guards };
  /** While the ball is loose the plan is refreshed at this time. */
  let nextPlan = 0;

  /** Earliest time the wicket could be broken at `end`, as the batters would judge it. */
  function threatAt(end: End): number {
    const stumps = STUMPS[end];
    if (mode.kind === 'free') {
      if (path.end === 'boundary' && primary < 0) return Number.POSITIVE_INFINITY;
      if (primary < 0) return Number.POSITIVE_INFINITY;
      const fielder = agentOf(primary);
      const range = distance(primaryPoint, stumps);
      // From close in the fielder can hit the stumps direct, with nobody needing to take the throw.
      return (
        primaryTime +
        GATHER +
        range / throwSpeed(fielder) +
        (range <= SHY_RANGE ? TAKE * SHY_DOUBT : TAKE)
      );
    }
    if (mode.kind === 'held') {
      const fielder = agentOf(mode.by);
      const range = distance(fielder.pos, stumps);
      return (
        mode.until + range / throwSpeed(fielder) + (range <= SHY_RANGE ? TAKE * SHY_DOUBT : TAKE)
      );
    }
    if (mode.kind === 'thrown') {
      if (mode.target === end) return mode.arrive + (mode.shy ? 0 : TAKE);
      return mode.arrive + 0.5 + distance(mode.to, stumps) / 30 + TAKE;
    }
    return mode.end === end ? mode.until : mode.until + 0.4 + PITCH.length / 30 + TAKE;
  }

  /** Would the batters take another run now? Both must make it with `caution` to spare. */
  function runMargin(active: boolean): number {
    if (mode.kind === 'taken' && !active) return Number.NEGATIVE_INFINITY;
    if (active) {
      return (
        Math.min(
          threatAt(striker.goal) - etaHome(striker),
          threatAt(partner.goal) - etaHome(partner),
        ) - t
      );
    }
    // From where each batter actually is: one who ran on past the crease has further to come.
    return nextRunMargin(false);
  }

  function wantRun(): boolean {
    return runMargin(false) > caution;
  }

  function callRun(): void {
    setOff(striker);
    setOff(partner);
    striker.turning = false;
    partner.turning = false;
  }

  function breakWicket(end: End, fielder: number): void {
    events.push({ type: 'wicket-broken', end, t });
    const victim = runners.find((runner) => runner.goal === end && !runner.home);
    field?.wicket?.(t, end, !!victim);
    if (victim) {
      // Crossed: the batters have passed each other on the run in progress.
      const crossed = striker.goal === 'bowler' ? striker.z < partner.z : striker.z > partner.z;
      dismissal = { kind: 'run-out', batter: victim.role, fielder, crossed };
    }
  }

  function throwAt(thrower: Agent, end: End) {
    const stumps = STUMPS[end];
    const gap = distance(thrower.pos, stumps);
    let target: End | number = end;
    let to: Point = stumps;
    // Compare a slower lob to both legs of a relay, including the transfer.
    let travel = gap / throwSpeed(thrower);
    if (gap > throwRange(thrower)) {
      travel /= 0.7;
      for (const agent of fielders) {
        if (agent.id === thrower.id) continue;
        const first = distance(thrower.pos, agent.pos);
        const second = distance(agent.pos, stumps);
        if (first > throwRange(thrower) || second > throwRange(agent)) continue;
        const relay = first / throwSpeed(thrower) + TRANSFER + second / throwSpeed(agent);
        if (relay < travel) {
          travel = relay;
          target = agent.id;
          to = { ...agent.pos };
        }
      }
    }
    const runner = runners.find((entry) => entry.goal === end && !entry.home);
    const lead = runner ? etaHome(runner) - travel : Number.NEGATIVE_INFINITY;
    // When there is enough time, let the receiver put down the wicket safely.
    const shy = !!runner && gap <= SHY_RANGE && lead < 0.6;
    return { target, to, shy, margin: lead - (shy ? 0 : TAKE) };
  }

  function throwBall(by: number): void {
    const thrower = agentOf(by);
    let choice = throwAt(thrower, preferredEnd ?? 'striker');
    if (!preferredEnd) {
      const other = throwAt(thrower, 'bowler');
      if (other.margin > choice.margin) choice = other;
    }
    const { target, to, shy } = choice;
    // A manual call names the final wicket, even if the throw needs a relay.
    if (typeof target !== 'number') preferredEnd = undefined;
    const length = distance(thrower.pos, to);
    // A throw beyond comfortable range has to be lobbed, which is slower.
    const speed = throwSpeed(thrower) * (length > throwRange(thrower) ? 0.7 : 1);
    const flight = Math.max(SIM_DT, length / speed);
    const releaseHeight = length <= 8 ? 1.05 : 1.6;
    const miss = length * (0.01 + 0.05 * (1 - thrower.ratings.arm)) * random.range(-1, 1);
    if (typeof target === 'number') halt(agentOf(target));
    mode = {
      kind: 'thrown',
      from: { ...thrower.pos },
      height: releaseHeight,
      to,
      start: t,
      arrive: t + flight,
      rise: (1 - releaseHeight + 0.5 * GRAVITY * flight * flight) / flight,
      target,
      shy,
      miss,
      by,
    };
    ball.pos.x = thrower.pos.x;
    ball.pos.y = releaseHeight;
    ball.pos.z = thrower.pos.z;
    events.push({ type: 'throw', fielder: by, to: target, t });
    field?.touch(t, thrower, 'release', ball.pos, to);
  }

  function nextRunMargin(turning: boolean): number {
    // Wait for both batters to turn. Then compare each to the return to
    // their own wicket, not the quickest throw against the slowest batter.
    const start = t + (turning ? Math.max(etaHome(striker), etaHome(partner)) + TURN : 0);
    const strikerEnd: End = striker.goal === 'striker' ? 'bowler' : 'striker';
    const partnerEnd: End = partner.goal === 'striker' ? 'bowler' : 'striker';
    const duration = turning ? runTime : nextRunTime;
    return (
      Math.min(threatAt(strikerEnd) - duration(striker), threatAt(partnerEnd) - duration(partner)) -
      start
    );
  }

  /** While a run is in progress: will the batters want the next one when they get there? */
  function wantRunAfterThis(): boolean {
    return mode.kind !== 'taken' && nextRunMargin(true) > caution;
  }

  // Read through a function: the mode is changed inside helpers, which the type checker cannot follow.
  const currentMode = (): BallMode => mode;
  const out = () => dismissal !== null;
  let running = false;
  let returning = false;
  let queued = false;
  let automatic = setup.running?.automatic ?? true;
  let commandIndex = 0;
  const startRun = () => {
    callRun();
    running = true;
  };
  const canQueueRun = () =>
    setup.running?.queueNext && running && !returning && mode.kind !== 'taken';
  const reportRunners = (available: boolean) =>
    field?.runners?.(t, runners, {
      active: running,
      returning,
      available,
      margin: runMargin(running),
      ...(available && !queued && canQueueRun() && { nextMargin: nextRunMargin(true) }),
      ...(queued && { queued }),
    });

  plan();
  field?.frame(t, fielders);
  if (automatic && wantRun()) startRun();
  reportRunners(true);

  // House rule: an overhead deflection stays live and is still catchable.
  // Only the real flight records impacts. Probes use the same collision model.
  const onRoof = (elapsed: number) => {
    const contact = t - SIM_DT + elapsed;
    events.push({ type: 'roof', pos: { ...ball.pos }, t: contact });
    observe?.(contact, ball);
  };
  for (let step = 0; step < 120 * 40; step++) {
    if (step > 0) observe?.(t, ball);
    t += SIM_DT;
    const command = setup.running?.commands[commandIndex];
    if (command && command.time <= t) {
      commandIndex++;
      if (command.action !== 'run') {
        automatic = false;
        queued = false;
        if (command.action === 'cancel' && running && !returning) {
          callRun();
          returning = true;
        }
      } else if (!running && currentMode().kind === 'free') {
        automatic = setup.running?.automatic ?? true;
        startRun();
      } else if (canQueueRun()) {
        queued = true;
      }
    }
    for (const agent of fielders) stepAgent(agent, SIM_DT);
    field?.frame(t, fielders);
    for (const runner of runners) stepRunner(runner, SIM_DT);

    if (running) {
      if (striker.home && partner.home) {
        // Both batters have made their ground: the run counts. Another?
        if (!returning) {
          runs += 1;
          events.push({ type: 'run', total: runs, t });
        }
        running = false;
        returning = false;
        // Batters who slowed to turn have already judged this run; they go unless it has
        // clearly gone wrong. Batters who ran through have to pull up first, and judge afresh.
        const committed = striker.turning && mode.kind !== 'taken';
        striker.turning = false;
        partner.turning = false;
        const go = committed
          ? t + Math.max(runTime(striker), runTime(partner)) + caution <
            Math.min(threatAt('striker'), threatAt('bowler'))
          : wantRun();
        if ((queued && mode.kind !== 'taken') || (automatic && go)) startRun();
        queued = false;
      } else {
        // Decide on the way whether to turn, so they slow into the crease only if they will.
        // Judged ten times a second, as a batter glancing up would.
        if (step % 12 === 0) {
          const turn = mode.kind !== 'taken' && (queued || (automatic && wantRunAfterThis()));
          striker.turning = turn;
          partner.turning = turn;
        }
      }
    } else if (automatic && mode.kind === 'free' && step % 12 === 0 && wantRun()) {
      // Things change while the ball is loose (a misfield, an overthrow): look again.
      startRun();
    }

    const current = currentMode();
    reportRunners(current.kind === 'free' || running);
    if (current.kind === 'free') {
      const count = events.length;
      stepBall(ball, SIM_DT, env, undefined, env.dome ? onRoof : undefined);
      if (events.length > count) plan();
      else if (t >= nextPlan) plan(false);
      // Close to the ball, or once the planned meeting has passed, go straight at it.
      if (primary >= 0) {
        const chaser = agentOf(primary);
        if (t >= primaryTime - 0.2 || distance(chaser.pos, ball.pos) < 3) sendTo(chaser, ball.pos);
      }
      const command = setup.dives?.[diveIndex];
      if (command && command.time <= t) {
        diveIndex++;
        if (!dive || t - dive.time >= 0.75) {
          const fielder = diveCandidate(
            fielders,
            predictPath(ball, env, 0.42, 2),
            command.direction,
            cooldown,
            t,
          );
          if (fielder !== undefined) {
            dive = { time: t, direction: command.direction, fielder };
            field?.dive?.(t, agentOf(fielder), command.direction);
          }
        }
      }
      if (!insideBoundary(ball.pos, env.boundary)) {
        boundary = ball.bounces === airborneFromBat && !setup.noCatch ? 6 : 4;
        events.push({ type: 'boundary', runs: boundary, t });
        break;
      }
      // An edge can reach an upstanding keeper or slip almost immediately.
      const behindWicket = !setup.noCatch && ball.vel.z > 0 && ball.pos.z >= PITCH.length;
      const catchable = !setup.noCatch && ball.bounces === airborneFromBat;
      if ((t > 0.15 || behindWicket) && ball.pos.y <= (catchable ? catchHeight : CATCH_HEIGHT)) {
        for (const agent of fielders) {
          // Cheap rejection first: nearly every fielder is nowhere near the ball.
          const dx = ball.pos.x - agent.pos.x;
          const dz = ball.pos.z - agent.pos.z;
          const diving =
            dive?.fielder === agent.id &&
            t >= dive.time + 0.05 &&
            t <= dive.time + 0.42 &&
            ball.pos.y <= DIVE_HEIGHT &&
            dx * dive.direction.x + dz * dive.direction.z >= 0.4;
          const reach = diving ? DIVE_REACH : REACH;
          if (dx * dx + dz * dz > reach * reach) continue;
          if ((cooldown.get(agent.id) ?? 0) > t) continue;
          const gap = Math.sqrt(dx * dx + dz * dz);
          const speed = Math.sqrt(
            ball.vel.x * ball.vel.x + ball.vel.y * ball.vel.y + ball.vel.z * ball.vel.z,
          );
          const stretch = clamp01((gap - 0.4) / (reach - 0.4), 0, 1);
          const { hands } = agent.ratings;
          if (catchable) {
            // A regulation catch is held about nine times in ten; pace and a full stretch make it harder [tuned].
            const chance = clamp01(
              0.8 + 0.18 * hands - 0.012 * (speed > 18 ? speed - 18 : 0) - 0.3 * stretch,
              0.05,
              0.99,
            );
            if (random.chance(chance)) {
              events.push({ type: 'catch', fielder: agent.id, t });
              field?.touch(t, agent, 'catch', ball.pos);
              const crossed =
                running &&
                (striker.goal === 'bowler' ? striker.z < partner.z : striker.z > partner.z);
              dismissal = { kind: 'caught', batter: 'striker', fielder: agent.id, crossed };
              break;
            }
            events.push({ type: 'drop', fielder: agent.id, t });
            ball.vel.x *= 0.25;
            ball.vel.z *= 0.25;
            ball.vel.y = 1.5;
            ball.bounces += 1;
          } else {
            // Ground fielding is clean most of the time; hard-hit balls and stretches get through [tuned].
            const chance = clamp01(
              0.93 + 0.065 * hands - 0.006 * (speed > 15 ? speed - 15 : 0) - 0.15 * stretch,
              0.2,
              0.998,
            );
            if (random.chance(chance)) {
              events.push({ type: 'stop', fielder: agent.id, t });
              field?.touch(t, agent, 'gather', ball.pos);
              for (const other of fielders) {
                if (other.id !== currentGuards.striker && other.id !== currentGuards.bowler)
                  halt(other);
              }
              mode = { kind: 'held', by: agent.id, until: t + GATHER + 0.3 * (1 - hands) };
              break;
            }
            events.push({ type: 'misfield', fielder: agent.id, t });
            ball.vel.x *= 0.65;
            ball.vel.z *= 0.65;
          }
          cooldown.set(agent.id, t + 1.2);
          plan();
          break;
        }
        if (out()) break;
      }
    } else if (current.kind === 'held') {
      const holder = agentOf(current.by);
      ball.pos.x = holder.pos.x;
      ball.pos.z = holder.pos.z;
      ball.pos.y = 1.2;
      if (!running) break; // batters are home and the ball is in hand
      if (t >= current.until) throwBall(current.by);
    } else if (current.kind === 'thrown') {
      const flown = t - current.start;
      const share = clamp01(flown / (current.arrive - current.start), 0, 1);
      ball.pos.x = current.from.x + (current.to.x - current.from.x) * share;
      ball.pos.z = current.from.z + (current.to.z - current.from.z) * share;
      ball.pos.y = current.height + current.rise * flown - 0.5 * GRAVITY * flown * flown;
      if (t >= current.arrive) {
        if (typeof current.target === 'number') {
          field?.touch(t, agentOf(current.target), 'take', ball.pos);
          mode = { kind: 'held', by: current.target, until: t + TRANSFER };
        } else {
          const end = current.target;
          const guard = agentOf(currentGuards[end]);
          const offLine = current.miss < 0 ? -current.miss : current.miss;
          const direct = current.shy && offLine <= HIT_WIDTH;
          if (direct) {
            events.push({ type: 'direct-hit', end, t });
            breakWicket(end, current.by);
            if (out()) break;
          }
          if (!direct && distance(guard.pos, STUMPS[end]) <= 1.5 && offLine <= 1.5) {
            field?.touch(t, guard, 'take', ball.pos);
            mode = { kind: 'taken', end, by: guard.id, until: t + TAKE };
          } else {
            // A safe direct hit rebounds from the stumps and needs a fresh pickup.
            if (!direct) events.push({ type: 'overthrow', end, t });
            const speed = direct ? -2.5 : 7;
            const dx = current.to.x - current.from.x;
            const dz = current.to.z - current.from.z;
            const size = Math.sqrt(dx * dx + dz * dz) || 1;
            if (!direct) ball.pos.y = 0.3;
            ball.vel.x = (dx / size) * speed;
            ball.vel.z = (dz / size) * speed;
            ball.vel.y = 0;
            ball.rolling = false;
            mode = { kind: 'free' };
            plan();
            if (automatic && !running && wantRun()) startRun();
          }
        }
        if (out()) break;
      }
    } else {
      // In the hands of the player at the stumps. `until` is 0 once the wicket has been dealt with.
      if (current.until > 0 && t >= current.until) {
        if (runners.some((runner) => runner.goal === current.end && !runner.home))
          breakWicket(current.end, current.by);
        mode = { kind: 'taken', end: current.end, by: current.by, until: 0 };
        if (out()) break;
      }
      if (!running) break;
      // A batter is still short at the far end: throw there.
      if (
        current.until === 0 &&
        runners.some((runner) => !runner.home && runner.goal !== current.end)
      ) {
        mode = { kind: 'held', by: current.by, until: t + 0.3 };
      }
    }
  }
  observe?.(t, ball);
  reportRunners(false);

  // Runs do not count on a catch, and a boundary replaces runs run.
  const final = dismissal as PlayResult['dismissal'];
  const counted = final?.kind === 'caught' ? 0 : runs;
  return { runs: boundary || counted, boundary, dismissal: final, events, duration: t };
}

/** What the rules engine needs to know about the play. */
export function toBallOutcome(
  result: PlayResult,
  credit: BallOutcome['credit'] = 'bat',
): BallOutcome {
  const outcome: BallOutcome = { credit };
  if (result.boundary) outcome.boundary = result.boundary;
  else outcome.runsRun = result.runs;
  if (result.dismissal) {
    outcome.dismissal = {
      kind: result.dismissal.kind,
      batter: result.dismissal.batter,
      fielder: result.dismissal.fielder,
      crossed: result.dismissal.crossed,
    };
  }
  return outcome;
}

export { CREASE };
