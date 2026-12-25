import { AnimationClip, AnimationMixer, MathUtils, SkinnedMesh, Sphere, Vector3 } from 'three';
import { MARKERS } from '../anim/clips';
import { FIELDER_BALL_ON_PALM } from '../anim/skeleton';
import type { Vec3 } from '../sim/core/vec';
import type { Character } from './character';
import { clubBase } from './club-motion';

const paceMarkers = MARKERS.Bowling_Pace_Delivery ?? [];
const releaseMarker = paceMarkers.find(({ name }) => name === 'release');
if (!releaseMarker) throw new Error('The pace clip needs a release marker');
export const PACE_RELEASE = releaseMarker.time;
export const PACE_APPROACH = 1.42;
// Metres at the unit-scale shared rig's authored release markers.
export const BOWLING_REACH = { pace: 1.91, off: 1.8, leg: 1.806 } as const;
// Match the forward travel measured from Quaternius's paired jog root-motion clip.
const APPROACH_SPEED = 5 / (28 / 30);
const GATHER_BLEND = 0.11;
// Approach from the bowling-arm side with a slight inward angle. Pivot around release.
const APPROACH_YAW = Math.PI / 15;

// Each player keeps their cadence, angle and gather across deliveries. The stock
// speed and release family set the length, so a slower variation isn't telegraphed.
export function bowlingRhythm(
  kmh: number,
  spin: 'leg' | 'off' | null,
  action: number,
  cadence: number,
) {
  const pace = MathUtils.clamp((kmh - 115) / 40, 0, 1);
  const brisk = spin === 'leg' ? 0.18 : 0;
  return {
    length: spin ? 1.83 + brisk + 0.29 * cadence : 1.52 + 0.52 * pace + 0.24 * cadence,
    acceleration: 0.14 + 0.055 * action,
    step: spin ? 1.15 + brisk * 0.55 + 0.09 * cadence : 1.82 + 0.31 * pace + 0.09 * cadence,
    angle: 0.14 + 0.083 * cadence,
    stepsPerSecond: spin ? 3.15 + brisk + 0.16 * action : 3.54 + 0.44 * pace + 0.14 * action,
    gather: (spin ? 1.02 : 0.98) + 0.13 * cadence,
    finish: 0.13 * action - 0.08 * cadence,
  };
}

// Select by action even on the first ball. A pending capture must never turn
// a spinner's approach into a walk or a quick's approach into a slow jog.
export function approachClip(
  clips: ReadonlyMap<string, AnimationClip>,
  spin: 'leg' | 'off' | null,
  action: number,
) {
  const name = spin ? (spin === 'leg' ? 'Wrist' : 'Finger') : action > 0 ? 'Fast' : 'Seam';
  return clips.get('Approach_' + name) ?? clips.get(spin ? 'Jog_Fwd_Loop' : 'Sprint_Loop');
}

// Travel over the supporting ankle measured at 30 Hz in the source loops.
// Compress the airborne part of a step to shorten a stride, keeping the
// loaded part in sync with distance travelled. Two steps per cycle.
const sprintPlant = [0, 0.031, 0.29, 0.56, 0.84];
const jogPlant = [0, 0.18, 0.36, 0.53, 0.7, 0.89];
export function runUpPhase(phase: number, step: number, sprint: boolean) {
  const planted = sprint ? sprintPlant : jogPlant;
  const keys = sprint ? 10 : 14;
  const half = Math.floor(phase);
  const distance = (phase - half) * step;
  const end = planted.length - 1;
  let frame = end + ((keys - end) * (distance - planted[end]!)) / (step - planted[end]!);
  for (let i = 1; i <= end; i++) {
    if (distance > planted[i]!) continue;
    frame = i - 1 + (distance - planted[i - 1]!) / (planted[i]! - planted[i - 1]!);
    break;
  }
  return (half + frame / keys) / 2;
}

/** Sample a run-up and authored delivery in the world frame, with zero at sim release. */
export function createPaceBowler(
  character: Character,
  jog: AnimationClip,
  pace: AnimationClip,
  release: Vec3,
  walk?: AnimationClip,
  standing?: AnimationClip,
  tempo = 1,
  idle?: AnimationClip,
  alternates: readonly AnimationClip[] = [],
) {
  const { root } = character;
  root.rotation.y = APPROACH_YAW;
  const mixer = new AnimationMixer(root);
  let runUp = mixer.clipAction(jog).play();
  let returnWalk = walk ? mixer.clipAction(walk).play().setEffectiveWeight(0) : undefined;
  const wait = standing ? mixer.clipAction(standing).play().setEffectiveWeight(0) : undefined;
  let rest = idle && mixer.clipAction(idle).play().setEffectiveWeight(0);
  const ball = character.socket('ball');
  const palm = character.socket('glove_r');
  const grip = new Vector3();
  const hips = root.getObjectByName('pelvis');
  if (!hips) throw new Error('The pace bowler needs a pelvis joint');

  // Delivery clips translate the pelvis within the rig. The skinned mesh's
  // first-frame bounds can leave the camera while its head is still in shot.
  // Follow the hips with a conservative reach without reskinning every vertex.
  const bodies: SkinnedMesh[] = [];
  root.traverse((node) => {
    if (node instanceof SkinnedMesh && !node.parent?.name.startsWith('RosterHeads')) {
      node.boundingSphere = new Sphere(new Vector3(), 1.55);
      bodies.push(node);
    }
  });
  const centre = new Vector3();
  const trackBody = () => {
    hips.getWorldPosition(centre);
    for (const body of bodies) body.worldToLocal(body.boundingSphere!.center.copy(centre));
  };

  const originalScale = root.scale.clone();
  const anchor = new Vector3();
  const follow = new Vector3();
  let take = pace;
  // Split existing authored tracks so the shoulder turn can lead or trail
  // the stride without retiming the pelvis, planted foot or ball release.
  const split = new Map<AnimationClip, readonly [AnimationClip, AnimationClip]>();
  function layers(clip: AnimationClip) {
    let pair = split.get(clip);
    if (!pair) {
      const layer = (upper: boolean) =>
        new AnimationClip(
          clip.name + (upper ? '-arms' : '-stride'),
          clip.duration,
          clip.tracks.filter((t) => /^(spine|Head|upperarm|lowerarm|hand)/.test(t.name) === upper),
        );
      pair = [layer(false), layer(true)];
      split.set(clip, pair);
    }
    return [mixer.clipAction(pair[0]), mixer.clipAction(pair[1])] as const;
  }
  // Combine only the four captured arm tracks with the existing delivery.
  // The stable roster trait chooses a trial for both over and round the wicket.
  const spins = alternates
    .filter((c) => c.name.startsWith('WristSpin_'))
    .sort((a, b) => a.name.localeCompare(b.name))
    .map((motion) => {
      const measured = new Map(motion.tracks.map((t) => [t.name, t]));
      return (base: AnimationClip) =>
        new AnimationClip(
          motion.name,
          base.duration,
          base.tracks.map((t) => measured.get(t.name) ?? t),
        );
    });
  const deliveries = new Map<string, AnimationClip>();
  let [delivery, arms] = layers(take);
  let accent: typeof arms | undefined;
  let signature = 0;
  function pose(at: number, weight: number) {
    const t = MathUtils.clamp(at, 0, take.duration - 1e-5);
    const span = t < marker ? marker : take.duration - marker;
    const u = t < marker ? t / span : (t - marker) / span;
    // Zero offset and unit slope at gather, release and handover.
    const arc = 4 * u * (1 - u);
    // Retime the whole recovery, including the root and both feet. Match
    // velocity at release and at handover so a cut to the fielder stays clean.
    const shift = span * arc * arc;
    delivery.time = t + (style && t > marker ? style.finish * shift : 0);
    arms.time = delivery.time + signature * (style ? (t > marker ? 0.08 : 0.19) : 0.125) * shift;
    delivery.setEffectiveWeight(weight);
    // A bowler's alternate gather still contributes without masking the capture.
    const accentWeight = accent ? weight * (style ? (0.46 + 0.43 * signature) * arc : 0.32) : 0;
    if (accent) {
      accent.time = arms.time;
      accent.setEffectiveWeight(accentWeight);
    }
    arms.setEffectiveWeight(weight - accentWeight);
  }
  let marker = PACE_RELEASE;
  let x = 0;
  let z = 0;
  let across = 0;
  let downPitch = 0;
  let yaw = APPROACH_YAW;
  let strideRate = tempo;
  let approachTempo = tempo;
  let sprint = false;
  let style: ReturnType<typeof bowlingRhythm> | undefined;
  const walkStride = 1.12;
  const configure = (
    clip: AnimationClip,
    point: Vec3,
    hand: 'left' | 'right' = 'right',
    rhythm = tempo,
    keepStature = false,
    action = 0,
    approach?: AnimationClip,
    rhythmProfile?: ReturnType<typeof bowlingRhythm>,
  ) => {
    style = rhythmProfile;
    const gait = approach ?? jog;
    sprint =
      gait.name === 'Sprint_Loop' || gait.name === 'Approach_Fast' || gait.name === 'Approach_Seam';
    if (runUp.getClip() !== gait) {
      runUp.stop();
      runUp = mixer.clipAction(gait).play();
    }
    const family = clubBase(clip.name);
    const releaseAt = MARKERS[family]?.find(({ name }) => name === 'release');
    if (!releaseAt) throw new Error(`Missing release marker on ${clip.name}`);
    take = clip;
    marker = releaseAt.time;
    delivery.stop();
    arms.stop();
    [delivery, arms] = layers(take);
    const variation = (style || action > 0) && alternates.find((c) => c.name === family + '_Alt');
    accent?.stop();
    accent = undefined;
    if (variation) {
      if (style || approach || (take !== pace && take.name === pace.name))
        accent = mixer.clipAction(variation).reset().play();
      else arms = mixer.clipAction(variation);
    }
    if (family === 'Bowling_Leg_Spin' && spins.length) {
      const slot = MathUtils.clamp(
        Math.floor(((action + 1) * spins.length) / 2),
        0,
        spins.length - 1,
      );
      const base = arms.getClip();
      const key = base.uuid + ':' + slot;
      if (!deliveries.has(key)) deliveries.set(key, spins[slot]!(base));
      arms = mixer.clipAction(deliveries.get(key)!);
    }
    delivery.reset().play();
    arms.reset().play();
    signature = MathUtils.clamp(action, -1, 1);
    runUp.setEffectiveWeight(0);
    returnWalk?.setEffectiveWeight(0);
    wait?.setEffectiveWeight(0);
    rest?.setEffectiveWeight(0);
    root.position.set(0, 0, 0);
    yaw = (point.x > 0 ? -1 : 1) * (style?.angle ?? APPROACH_YAW + signature * 0.032);
    root.rotation.y = yaw;
    if (!keepStature) root.scale.copy(originalScale);
    root.scale.x = Math.abs(root.scale.x) * (hand === 'left' ? -1 : 1);
    pose(marker, 1);
    mixer.update(0);
    ball.getWorldPosition(anchor);
    if (!keepStature) {
      root.scale.multiplyScalar(point.y / anchor.y);
      ball.getWorldPosition(anchor);
    }
    x = point.x - anchor.x;
    z = point.z - anchor.z;
    root.position.set(x, 0, z);
    pose(clip.duration, 1);
    mixer.update(0);
    hips.getWorldPosition(follow);
    approachTempo = rhythm;
    // The captured spinner takes short steps, with 1.3 m of travel per cycle.
    // Slow playback of a pace stride leaves both feet suspended for too long.
    const compact = gait.name === 'Approach_Spin';
    strideRate = rhythm * (compact ? 1.65 : take.name === pace.name ? 1 : 0.53);
    const speed =
      Math.abs(root.scale.z) *
      (style
        ? style.step * style.stepsPerSecond
        : (compact ? 1.3 / gait.duration : APPROACH_SPEED) * strideRate);
    across = Math.sin(yaw) * speed;
    downPitch = Math.cos(yaw) * speed;
  };
  configure(pace, release);

  const approachTime = () =>
    style
      ? marker / style.gather + style.length
      : marker + (PACE_APPROACH - marker) / approachTempo;
  // Integrate the same speed curve for distance and clip phase to avoid skating.
  const progress = (t: number) =>
    style && t < 0 ? t * (1 + (0.5 * style.acceleration * t) / style.length) : t;
  function walkAt(x: number, z: number, direction: number, distance: number, time: number) {
    if (!returnWalk || !walk) return;
    root.rotation.y = direction;
    root.position.set(x, 0, z);
    runUp.setEffectiveWeight(0);
    delivery.setEffectiveWeight(0);
    arms.setEffectiveWeight(0);
    accent?.setEffectiveWeight(0);
    wait?.setEffectiveWeight(0);
    const walking = rest ? MathUtils.smoothstep(time, 0, 0.32) : 1;
    if (rest) {
      rest.time = MathUtils.euclideanModulo(time, rest.getClip().duration);
      rest.setEffectiveWeight(1 - walking);
    }
    const cycles = distance / (walkStride * Math.abs(root.scale.z));
    returnWalk.time = (cycles % 1) * walk.duration;
    returnWalk.setEffectiveWeight(walking);
    mixer.update(0);
    trackBody();
  }

  return {
    configure,
    installRoutines(takes: ReadonlyMap<string, AnimationClip>) {
      returnWalk?.stop();
      rest?.stop();
      returnWalk = mixer.clipAction(takes.get('Walk_Loop')!).play().setEffectiveWeight(0);
      rest = mixer.clipAction(takes.get('Idle_Loop')!).play().setEffectiveWeight(0);
    },
    get approachTime() {
      return approachTime();
    },
    get followThrough() {
      return take.duration - marker;
    },
    followPosition: follow,
    sample(
      timeFromRelease: number,
      ballPosition: Vector3,
      hipsPosition?: Vector3,
      waiting = false,
      palmGrip = false,
    ): void {
      const t = Math.max(-approachTime(), timeFromRelease);
      const gather = style?.gather ?? 1;
      const actionTime =
        t < 0 ? (t + marker / gather < 0 ? t + marker / gather : marker + t * gather) : marker + t;
      const blend = Math.min(1, Math.max(0, 1 + actionTime / (GATHER_BLEND + signature * 0.026)));
      const duration = runUp.getClip().duration;
      const travelled = progress(actionTime);
      const cycle = style
        ? runUpPhase(
            MathUtils.euclideanModulo(0.46 + travelled * style.stepsPerSecond, 2),
            style.step,
            sprint,
          )
        : 0.23 + (travelled * strideRate) / duration;
      runUp.time = MathUtils.euclideanModulo(cycle, 1) * duration;

      const recover = rest ? MathUtils.smoothstep(actionTime - take.duration, 0, 0.46) : 0;
      const standingWeight = waiting && wait ? 1 : recover;
      runUp.setEffectiveWeight((1 - blend) * (1 - standingWeight));
      pose(actionTime, blend * (1 - standingWeight));
      returnWalk?.setEffectiveWeight(0);
      const resting = rest ? standingWeight * (waiting ? 0.48 : 0.82) : 0;
      wait?.setEffectiveWeight(standingWeight - resting);
      if (rest) {
        rest.time = MathUtils.euclideanModulo(timeFromRelease, rest.getClip().duration);
        rest.setEffectiveWeight(resting);
      }
      const approach = progress(Math.min(0, actionTime));
      root.rotation.y = yaw;
      root.position.set(x + approach * across, 0, z + approach * downPitch);
      mixer.update(0);
      // The delivery carries pelvis travel. Do not slide back to the release point.
      if (recover > 0) {
        hips.getWorldPosition(anchor);
        root.position.x += follow.x - anchor.x;
        root.position.z += follow.z - anchor.z;
      }
      ball.getWorldPosition(ballPosition);
      if (palmGrip && timeFromRelease < 0) {
        palm.localToWorld(grip.set(...FIELDER_BALL_ON_PALM));
        ballPosition.lerp(grip, Math.min(1, -timeFromRelease / 0.13));
      }
      trackBody();
      hipsPosition?.copy(centre);
    },
    walkBack(time: number, station: { x: number; z: number } = follow) {
      const direction = rest
        ? Math.atan2(
            x - across * approachTime() - station.x,
            z - downPitch * approachTime() - station.z,
          )
        : Math.PI + yaw;
      const distance = 1.32 * (rest ? Math.max(0, time - 0.12) : time) * Math.abs(root.scale.z);
      walkAt(
        station.x + Math.sin(direction) * distance,
        station.z + Math.cos(direction) * distance,
        direction,
        distance,
        time,
      );
    },
    react(clip: AnimationClip, time: number) {
      delivery.setEffectiveWeight(0);
      arms.setEffectiveWeight(0);
      accent?.setEffectiveWeight(0);
      runUp.setEffectiveWeight(0);
      rest?.setEffectiveWeight(0);
      wait?.setEffectiveWeight(0);
      const reaction = mixer.clipAction(clip).play().setEffectiveWeight(1);
      reaction.time = Math.min(time, clip.duration - 1e-5);
      mixer.update(0);
      trackBody();
      reaction.setEffectiveWeight(0);
    },
  };
}
