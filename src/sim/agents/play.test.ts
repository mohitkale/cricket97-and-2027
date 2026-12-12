import { describe, expect, test } from 'vitest';
import { createBall, groundEnvironment } from '../ball/ball.ts';
import { Rng } from '../core/prng.ts';
import { PITCH } from '../units.ts';
import {
  type FieldName,
  fieldPositions,
  keeperPosition,
  POSITIONS,
  type PositionName,
} from './field.ts';
import { planFielding, predictPath } from './intercept.ts';
import { AVERAGE, createAgent, type Ratings } from './movement.ts';
import { type PlayResult, type PlaySetup, resolvePlay, toBallOutcome } from './play.ts';
import {
  BAT_REACH,
  CREASE,
  createRunner,
  etaHome,
  grounded,
  nextRunTime,
  runTime,
  setOff,
  stepRunner,
} from './running.ts';

const L = PITCH.length;
const env = groundEnvironment('hard');
const BAT_AT = { x: 0, y: 0.5, z: L - 2 };
const KEEPER = 9;
const BOWLER = 10;

interface Options {
  seed?: number;
  fielders?: Ratings;
  batters?: Ratings;
  caution?: number;
  noCatch?: boolean;
}

function setup(
  field: FieldName,
  velocity: { x: number; y: number; z: number },
  options: Options = {},
): PlaySetup {
  const ratings = options.fielders ?? AVERAGE;
  const fielders = fieldPositions(field).map((point, id) =>
    createAgent(id, point.x, point.z, ratings),
  );
  const keeper = keeperPosition(false);
  fielders.push(createAgent(KEEPER, keeper.x, keeper.z, ratings));
  fielders.push(createAgent(BOWLER, 0.8, 3, ratings)); // in the follow-through
  const batters = options.batters ?? AVERAGE;
  const play: PlaySetup = {
    ball: createBall(BAT_AT, velocity),
    env,
    fielders,
    guards: { striker: KEEPER, bowler: BOWLER },
    runners: [createRunner('striker', batters), createRunner('non-striker', batters)],
    random: new Rng(options.seed ?? 1).stream('fielding'),
  };
  if (options.caution !== undefined) play.caution = options.caution;
  if (options.noCatch) play.noCatch = true;
  return play;
}
const play = (field: FieldName, velocity: { x: number; y: number; z: number }, options?: Options) =>
  resolvePlay(setup(field, velocity, options));

/** Velocity from the bat towards a named position at the given ground speed. */
function towards(position: PositionName, speed: number, up = 0.5) {
  const dx = POSITIONS[position].x - BAT_AT.x;
  const dz = POSITIONS[position].z - BAT_AT.z;
  const size = Math.hypot(dx, dz);
  return { x: (dx / size) * speed, y: up, z: (dz / size) * speed };
}
/** Velocity at a compass angle: 0 is straight back past the bowler, 90 is square on the leg side. */
function atAngle(degrees: number, speed: number, up = 1) {
  const radians = (degrees * Math.PI) / 180;
  return { x: Math.sin(radians) * speed, y: up, z: -Math.cos(radians) * speed };
}
const types = (result: PlayResult) => result.events.map((event) => event.type);
const timeOf = (result: PlayResult, type: string) =>
  result.events.find((event) => event.type === type)?.t ?? Number.NaN;
const SAFE_HANDS: Ratings = { pace: 0.5, agility: 0.5, hands: 1, arm: 1 };

describe('running between the wickets', () => {
  test('a run takes about three seconds and the bat is grounded past the line', () => {
    const runner = createRunner('striker', AVERAGE);
    runner.delay = 0;
    setOff(runner);
    let time = 0;
    while (!runner.home && time < 10) {
      stepRunner(runner, 1 / 120);
      time += 1 / 120;
    }
    expect(time).toBeGreaterThan(2.6);
    expect(time).toBeLessThan(3.6);
    expect(runner.z - BAT_REACH).toBeLessThanOrEqual(CREASE.bowler);
    expect(Math.abs(time - runTime(runner))).toBeLessThan(0.45);
  });

  test('turning for a second costs more than running through', () => {
    const finish = (turning: boolean) => {
      const runner = createRunner('striker', AVERAGE);
      runner.delay = 0;
      runner.turning = turning;
      setOff(runner);
      let time = 0;
      while (!runner.home) {
        stepRunner(runner, 1 / 120);
        time += 1 / 120;
      }
      return { time, speed: Math.abs(runner.v) };
    };
    expect(finish(true).time).toBeGreaterThan(finish(false).time);
    expect(finish(true).speed).toBeLessThan(finish(false).speed);
  });

  test('the time-to-safety estimate counts down to zero as the batter gets home', () => {
    const runner = createRunner('non-striker', AVERAGE);
    setOff(runner);
    const estimate = etaHome(runner);
    let time = 0;
    while (!grounded(runner)) {
      stepRunner(runner, 1 / 120);
      time += 1 / 120;
    }
    expect(Math.abs(estimate - time)).toBeLessThan(0.35);
    expect(etaHome(runner)).toBe(0);
  });

  test('quicker batters run quicker', () => {
    const slow = createRunner('striker', { pace: 0, agility: 0, hands: 0.5, arm: 0.5 });
    const quick = createRunner('striker', { pace: 1, agility: 1, hands: 0.5, arm: 0.5 });
    expect(runTime(quick)).toBeLessThan(runTime(slow) - 0.4);
  });
});

describe('scripted plays', () => {
  test('comfortable single: the run is home before the ball is even gathered', () => {
    const result = play('pace-spread', towards('deep-square-leg', 18));
    expect(result.runs).toBe(1);
    expect(result.dismissal).toBeNull();
    expect(timeOf(result, 'run')).toBeLessThan(timeOf(result, 'stop'));
  });

  test('a safe single can leave too little time for the slower batter to turn and run again', () => {
    const fixture = () => {
      const input = setup('pace-spread', towards('deep-square-leg', 18));
      input.runners[1] = createRunner('non-striker', { ...AVERAGE, pace: 0, agility: 0 });
      input.running = { automatic: false, queueNext: true, commands: [{ time: 0, action: 'run' }] };
      return input;
    };
    const input = fixture();
    const pickup = planFielding(
      input.fielders,
      predictPath(input.ball, input.env, 12, 2, 1 / 40),
    ).primary;
    if (!pickup) throw new Error('Expected a deep pickup');
    // Deep return with an average arm (30 m/s), gather and receiver take.
    const threat = (z: number) =>
      pickup.time + 0.6 + Math.hypot(pickup.point.x, pickup.point.z - z) / 30 + 0.3;
    let checked = false;
    const result = resolvePlay(input, undefined, {
      frame() {},
      touch() {},
      runners(time, batters, status) {
        if (!status.active || !status.available) expect(status.nextMargin).toBeUndefined();
        // The fielding plan stays the same between the initial call and the first step.
        if (time === 0) {
          expect(status.margin).toBeCloseTo(
            Math.min(threat(0) - nextRunTime(batters[0]), threat(L) - nextRunTime(batters[1])),
            8,
          );
        } else if (status.active && !checked) {
          const first = Math.max(...batters.map(etaHome));
          const second = Math.min(threat(L) - runTime(batters[0]), threat(0) - runTime(batters[1]));
          expect(status.margin).toBeGreaterThan(0);
          expect(status.nextMargin).toBeLessThan(0);
          expect(status.nextMargin).toBeCloseTo(second - time - first - 0.4, 8);
          expect(second).toBeGreaterThan(
            Math.min(threat(0), threat(L)) - Math.max(...batters.map(runTime)),
          );
          checked = true;
        }
      },
    });
    expect(checked).toBe(true);
    expect(result.runs).toBe(1);
    expect(result).toEqual(resolvePlay(fixture()));
  });

  test('batters automatically set off for a single and turn back when called', () => {
    const velocity = towards('deep-square-leg', 18);
    const original = play('pace-spread', velocity);
    const input = setup('pace-spread', velocity);
    input.running = {
      automatic: true,
      queueNext: true,
      commands: [{ time: 0.4, action: 'cancel' }],
    };
    let returned = false;
    const cancelled = resolvePlay(input, undefined, {
      frame() {},
      touch() {},
      runners(_time, _batters, status) {
        returned ||= status.returning;
        if (status.returning) expect(status.nextMargin).toBeUndefined();
      },
    });
    expect(original.runs).toBe(1);
    expect(returned).toBe(true);
    expect(cancelled.runs).toBe(0);
    expect(input.runners.map(({ goal }) => goal)).toEqual(['striker', 'bowler']);
  });

  test('holding at the next crease lets the current run count', () => {
    const input = setup('pace-spread', towards('deep-square-leg', 18));
    input.running = { automatic: true, commands: [{ time: 0.4, action: 'hold' }] };
    expect(resolvePlay(input).runs).toBe(1);
    expect(input.runners.map(({ goal }) => goal)).toEqual(['bowler', 'striker']);
  });

  test('an explicit next-run call queues during a run and is cleared by holding', () => {
    const run = { time: 0.4, action: 'run' } as const;
    const hold = { time: 0.6, action: 'hold' } as const;
    const input = setup('pace-spread', towards('deep-square-leg', 18));
    input.running = { automatic: true, queueNext: true, commands: [run, hold] };
    let queuedAt = Infinity;
    let cleared = false;
    const result = resolvePlay(input, undefined, {
      frame() {},
      touch() {},
      runners(time, _batters, status) {
        if (status.queued) {
          queuedAt = Math.min(queuedAt, time);
          expect(status.nextMargin).toBeUndefined();
        }
        if (time > hold.time && Number.isFinite(queuedAt) && status.active && !status.queued) {
          expect(status.nextMargin).toBeDefined();
          cleared = true;
        }
      },
    });
    expect(queuedAt).toBeLessThan(hold.time);
    expect(cleared).toBe(true);
    expect(result.runs).toBe(1);
  });

  test('tight two: some shots are worth two to average batters and fewer to slow ones', () => {
    const slow: Ratings = { pace: 0, agility: 0, hands: 0.5, arm: 0.5 };
    const shots = Array.from({ length: 24 }, (_, i) => atAngle(i * 15, 20));
    const twos = shots.filter((shot) => {
      const result = play('new-ball', shot, { fielders: SAFE_HANDS });
      return result.runs === 2 && !result.dismissal;
    });
    expect(twos.length).toBeGreaterThan(0);
    const total = (batters?: Ratings) =>
      twos.reduce(
        (sum, shot) =>
          sum +
          play(
            'new-ball',
            shot,
            batters ? { fielders: SAFE_HANDS, batters } : { fielders: SAFE_HANDS },
          ).runs,
        0,
      );
    expect(total(slow)).toBeLessThan(total());
  });

  test('direct-hit run-out: reckless calls to sharp fielders end at the stumps, sensible ones do not', () => {
    const shots = Array.from({ length: 24 }, (_, i) => atAngle(i * 15, 9, 0.3));
    const reckless = shots.map((shot) =>
      play('new-ball', shot, { caution: -2.5, fielders: SAFE_HANDS }),
    );
    const runOuts = reckless.filter((result) => result.dismissal?.kind === 'run-out');
    expect(runOuts.length).toBeGreaterThan(2);
    expect(runOuts.some((result) => types(result).includes('direct-hit'))).toBe(true);
    const sensible = shots.map((shot) =>
      play('new-ball', shot, { caution: 0.6, fielders: SAFE_HANDS }),
    );
    expect(sensible.filter((result) => result.dismissal?.kind === 'run-out').length).toBe(0);
  });

  test('the throw attacks the wicket where it can beat the incoming batter', () => {
    const call = { automatic: false, commands: [{ time: 0, action: 'run' }] } as const;
    const straight = setup('new-ball', atAngle(20, 7, 0.3), { fielders: SAFE_HANDS });
    straight.running = call;
    const first = resolvePlay(straight);
    expect(first.events).toContainEqual(expect.objectContaining({ type: 'throw', to: 'bowler' }));
    expect(first.dismissal).toMatchObject({ kind: 'run-out', batter: 'striker' });

    const fine = setup('new-ball', atAngle(130, 7, 0.3), { fielders: SAFE_HANDS });
    fine.runners[1] = createRunner('non-striker', { ...AVERAGE, pace: 0, agility: 0 });
    fine.running = call;
    const second = resolvePlay(fine);
    expect(second.events).toContainEqual(expect.objectContaining({ type: 'throw', to: 'striker' }));
    expect(second.dismissal).toMatchObject({ kind: 'run-out', batter: 'non-striker' });
  });

  test('a manual shy at the safe end needs a fresh pickup before throwing back', () => {
    const input = setup('new-ball', atAngle(20, 7, 0.3), { fielders: SAFE_HANDS });
    input.runners[0] = createRunner('striker', { ...AVERAGE, pace: 0, agility: 0 });
    input.running = { automatic: false, commands: [{ time: 0, action: 'run' }] };
    input.throwEnd = 'striker';
    const result = resolvePlay(input);
    expect(result.events.slice(1, 6)).toMatchObject([
      { type: 'throw', fielder: BOWLER, to: 'striker' },
      { type: 'direct-hit', end: 'striker' },
      { type: 'wicket-broken', end: 'striker' },
      { type: 'stop', fielder: KEEPER },
      { type: 'throw', fielder: KEEPER, to: 'bowler' },
    ]);
    expect(result.runs).toBe(1);
    expect(result.dismissal).toBeNull();
  });

  test('misfield: fumbles happen to poor hands, not safe ones, and cost runs', () => {
    const shot = towards('cover', 26, 0.2);
    const butterfingers: Ratings = { pace: 0.5, agility: 0.5, hands: 0, arm: 0.5 };
    const seeds = Array.from({ length: 40 }, (_, seed) => seed);
    const clean = seeds.map((seed) => play('new-ball', shot, { seed, fielders: SAFE_HANDS }));
    const poor = seeds.map((seed) => play('new-ball', shot, { seed, fielders: butterfingers }));
    const fumbles = (results: PlayResult[]) =>
      results.filter((result) => types(result).includes('misfield')).length;
    const runs = (results: PlayResult[]) => results.reduce((sum, result) => sum + result.runs, 0);
    expect(fumbles(poor)).toBeGreaterThan(fumbles(clean) + 2);
    expect(fumbles(poor)).toBeLessThan(30);
    expect(runs(poor)).toBeGreaterThan(runs(clean));
  });
});

describe('other outcomes', () => {
  const lobToMidOff = {
    x: (POSITIONS['mid-off'].x - BAT_AT.x) / 2.2,
    y: 10.6,
    z: (POSITIONS['mid-off'].z - BAT_AT.z) / 2.2,
  };

  test('a ball in the air to a fielder is caught and no runs count', () => {
    const result = play('new-ball', lobToMidOff, { fielders: SAFE_HANDS });
    expect(result.dismissal).toMatchObject({ kind: 'caught', batter: 'striker' });
    expect(result.runs).toBe(0);
  });

  test('poor hands put some of them down, and the ball stays live', () => {
    const results = Array.from({ length: 40 }, (_, seed) =>
      play('new-ball', lobToMidOff, {
        seed,
        fielders: { pace: 0.5, agility: 0.5, hands: 0, arm: 0.5 },
      }),
    );
    const dropped = results.filter((result) => types(result).includes('drop'));
    expect(dropped.length).toBeGreaterThan(1);
    expect(dropped.length).toBeLessThan(25);
    for (const result of dropped) expect(result.dismissal?.kind).not.toBe('caught');
  });

  test('a ball that has not touched the bat cannot be caught', () => {
    expect(
      play('new-ball', lobToMidOff, { fielders: SAFE_HANDS, noCatch: true }).dismissal,
    ).toBeNull();
  });

  test('over the rope on the full is six; along the ground through a gap is four', () => {
    expect(play('new-ball', { x: 0, y: 22, z: -30 })).toMatchObject({ runs: 6, boundary: 6 });
    expect(play('new-ball', { x: 30, y: 1, z: 14 })).toMatchObject({ runs: 4, boundary: 4 });
  });

  test('the same loft carries square but bounces before the straight rope in prediction and play', () => {
    const oval = { square: 62, straight: 68, pace: 1, air: 1 };
    for (const square of [true, false]) {
      const input = setup('new-ball', { x: square ? 30 : 0, y: 14, z: square ? 0 : 30 });
      input.ball.pos.z = L / 2;
      input.env = groundEnvironment('hard', undefined, oval);
      const path = predictPath(input.ball, input.env);
      const result = resolvePlay(input);
      expect(path.end).toBe('boundary');
      expect(path.onTheFull).toBe(square);
      expect(path.points.at(-1)?.t).toBeCloseTo(result.duration, 8);
      expect(result.boundary).toBe(square ? 6 : 4);
    }
  });

  test('a fielder too far out for one throw uses a relay', () => {
    const weakArm: Ratings = { pace: 0.5, agility: 0.5, hands: 1, arm: 0 };
    const results = Array.from({ length: 12 }, (_, i) =>
      play('pace-spread', atAngle(i * 30, 24), { fielders: weakArm, caution: -3 }),
    );
    const relays = results
      .flatMap((result) => result.events)
      .filter((event) => event.type === 'throw' && typeof event.to === 'number');
    expect(relays.length).toBeGreaterThan(0);
  });

  test('a relay carries the called end through to the second throw', () => {
    for (const end of ['striker', 'bowler'] as const) {
      const input = setup('pace-spread', atAngle(90, 24), {
        fielders: { ...SAFE_HANDS, arm: 0 },
        caution: -3,
      });
      input.throwEnd = end;
      const throws = resolvePlay(input).events.filter((event) => event.type === 'throw');
      expect(throws[0]?.to).toEqual(expect.any(Number));
      expect(throws[1]).toMatchObject({ fielder: throws[0]?.to, to: end });
    }
  });

  test('wild throws sometimes run away for overthrows', () => {
    const wild: Ratings = { pace: 0.5, agility: 0.5, hands: 1, arm: 0 };
    let overthrows = 0;
    for (let seed = 0; seed < 60; seed++) {
      overthrows += types(
        play('pace-spread', atAngle((seed * 37) % 360, 22), {
          seed,
          fielders: wild,
          caution: -1.5,
        }),
      ).filter((type) => type === 'overthrow').length;
    }
    expect(overthrows).toBeGreaterThan(0);
  });

  test('the result maps on to what the rules engine expects', () => {
    expect(toBallOutcome(play('new-ball', { x: 0, y: 22, z: -30 }))).toEqual({
      credit: 'bat',
      boundary: 6,
    });
    expect(toBallOutcome(play('pace-spread', towards('deep-square-leg', 18)), 'byes')).toEqual({
      credit: 'byes',
      runsRun: 1,
    });
    const out = toBallOutcome(play('new-ball', lobToMidOff, { fielders: SAFE_HANDS }));
    expect(out.dismissal).toMatchObject({ kind: 'caught', batter: 'striker' });
  });
});

describe('across many shots', () => {
  const sweep = (field: FieldName, speed: number) =>
    Array.from({ length: 24 }, (_, i) => play(field, atAngle(i * 15, speed), { seed: i + speed }));

  test('every play ends, with a sensible result', () => {
    for (const field of ['new-ball', 'pace-spread', 'spin-spread', 'death'] as const) {
      for (const speed of [6, 12, 18, 24, 30, 36]) {
        for (const result of sweep(field, speed)) {
          expect(result.duration).toBeLessThan(30);
          expect(result.runs).toBeGreaterThanOrEqual(0);
          expect(result.runs).toBeLessThanOrEqual(6);
          if (result.boundary) expect(result.runs).toBe(result.boundary);
          if (result.dismissal?.kind === 'caught') expect(result.runs).toBe(0);
        }
      }
    }
  });

  test('harder hits score more, and protecting the straight boundaries saves runs', () => {
    const total = (results: PlayResult[]) => results.reduce((sum, result) => sum + result.runs, 0);
    expect(total(sweep('new-ball', 30))).toBeGreaterThan(total(sweep('new-ball', 18)));
    // Drives in the arc in front of the wicket: mid-off and mid-on up, against a field with long-off and long-on back.
    const straight = (field: FieldName) =>
      total(
        [-45, -30, -15, 0, 15, 30, 45].map((angle, i) =>
          play(field, atAngle(angle, 30), { seed: i, fielders: SAFE_HANDS }),
        ),
      );
    expect(straight('new-ball')).toBeGreaterThan(straight('death'));
  });

  test('the same seed gives the same play', () => {
    expect(play('pace-spread', atAngle(200, 21), { seed: 5 })).toEqual(
      play('pace-spread', atAngle(200, 21), { seed: 5 }),
    );
  });
});

test('a timed dive extends the chasing fielder’s reach only in the commanded direction', () => {
  const fixture = (side: number) => {
    const play = setup('practice-pace', { x: 0, y: 0.4, z: -18 }, { fielders: SAFE_HANDS });
    play.fielders = [
      createAgent(0, 1.5, L - 5.8, SAFE_HANDS),
      createAgent(KEEPER, 0, L + 10, SAFE_HANDS),
      createAgent(BOWLER, 0.8, 3, SAFE_HANDS),
    ];
    play.dives = [{ time: 0.11, direction: { x: side, z: 0 } }];
    return play;
  };
  const attempts: [number, number][] = [];
  const onLine = resolvePlay(fixture(-1), undefined, {
    frame() {},
    touch() {},
    dive(time, actor) {
      attempts.push([time, actor.id]);
    },
  });
  const away = resolvePlay(fixture(1));
  expect(attempts).toHaveLength(1);
  expect(attempts[0]?.[1]).toBe(0);
  expect(onLine.events[0]).toMatchObject({ type: 'catch', fielder: 0 });
  expect(onLine.duration).toBeLessThan(away.duration);
});

test('a skied ball off the roof is caught in play and cancels runs already completed', () => {
  const params = setup('new-ball', { x: 6, y: 36, z: -9 });
  params.env = groundEnvironment('green', 'dome');
  const result = resolvePlay(params);
  expect(types(result)).toEqual(['roof', 'run', 'catch']);
  expect(result.dismissal?.kind).toBe('caught');
  expect(result.boundary).toBe(0);
  expect(result.runs).toBe(0);
  expect(params.ball.bounces).toBe(0);
});
