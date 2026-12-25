import { AnimationClip } from 'three';
import type { Signal } from '../game/umpire-signals';
import type { StrokeId } from '../sim/contact/strokes';
import { BATTING_TAKES } from './first-ball-assets.ts';

export const CLUB_MOTION = 'clips/2027-club-cricket.glb';
export const CLUB_STROKES = {
  ...BATTING_TAKES,
  'forward-defence': 'Batting_Front_Foot_Defence',
  'cover-drive': 'Batting_Cover_Drive',
  'square-drive': 'Batting_Square_Drive',
  hook: 'Batting_Hook',
  flick: 'Batting_Flick',
  'lofted-drive': 'Batting_Loft',
  leave: 'Batting_Leave',
} as const satisfies Record<StrokeId | 'leave', string>;

// Keep the same hand, stock action and follow-through for each player, even on
// a change of pace. Each pair flanks the original delivery in the middle third.
const finishes: Record<string, readonly string[]> = {
  Bowling_Pace_Delivery: ['Bowling_Pace_Delivery_Brace', 'Bowling_Pace_Delivery_Drive'],
  Bowling_Off_Spin: ['Bowling_Off_Spin_Compact', 'Bowling_Off_Spin_High'],
  Bowling_Leg_Spin: ['Bowling_Leg_Spin_Late', 'Bowling_Leg_Spin_Side'],
};
export function deliveryClip(
  clips: ReadonlyMap<string, AnimationClip>,
  name: string,
  action: number,
) {
  const choice = finishes[name]?.[action < -1 / 3 ? 0 : action > 1 / 3 ? 1 : -1];
  return (choice && clips.get(choice)) || clips.get(name);
}

// These variants share their timing and equipment channels with a full rig clip.
const bases: Record<string, string> = {
  ...Object.fromEntries(
    Object.entries(finishes).flatMap(([base, variants]) => variants.map((key) => [key, base])),
  ),
  Walk_In: 'Walk_Loop',
  Batter_Wait: 'Idle_Loop',
  Batting_Stance_Tall: 'Batting_Stance_Loop',
  Batting_Guard: 'Batting_Stance_Loop',
  Batting_Reset: 'Batting_Stance_Loop',
  Keeper_Sidestep: 'Fielder_Sidestep',
  Keeper_Appeal: 'Bowling_Appeal',
  Keeper_Celebration: 'Player_Celebration',
  Batter_Acknowledge: 'Idle_Loop',
  Batter_Partner: 'Idle_Loop',
  Batter_Beaten: 'Idle_Loop',
  Batter_Dismissed: 'Idle_Loop',
  Approach_Fast: 'Sprint_Loop',
  Approach_Seam: 'Sprint_Loop',
  Approach_Finger: 'Jog_Fwd_Loop',
  Approach_Wrist: 'Jog_Fwd_Loop',
  Approach_Pace: 'Jog_Fwd_Loop',
  Approach_Spin: 'Walk_Loop',
  Batting_Square_Drive: CLUB_STROKES['cover-drive'],
  Batting_Hook: BATTING_TAKES.hook,
  Batting_Flick: BATTING_TAKES.flick,
  Batting_Loft: BATTING_TAKES['lofted-drive'],
};
export const clubBase = (name: string) => bases[name] ?? name;
export const CLUB_FIELD = [
  'Field_Pickup_Static',
  'Field_Pickup_Moving',
  'Field_Catch_High',
  'Field_Catch_Low',
  'Field_Dive_Left',
  'Field_Dive_Right',
  'Field_Throw_Underarm',
  'OverhandThrow',
  'Keeper_Regulation_Take',
  'Keeper_Take_Low',
  'Keeper_Take_Wide',
  'Keeper_Dive',
  'Keeper_Stumping',
] as const;
export const CLUB_SIGNALS = {
  out: 'Umpire_Out',
  four: 'Umpire_Four',
  six: 'Umpire_Six',
  wide: 'Umpire_Wide',
  'no-ball': 'Umpire_No_Ball',
  bye: 'Umpire_Bye',
  'leg-bye': 'Umpire_Leg_Bye',
  'dead-ball': 'Umpire_Dead_Ball',
} as const satisfies Record<Signal, string>;
export const CLUB_BOWLING = [
  'Bowling_Pace_Delivery',
  'Bowling_Off_Spin',
  'Bowling_Leg_Spin',
  'Bowling_Pace_Delivery_Brace',
  'Bowling_Pace_Delivery_Drive',
  'Bowling_Off_Spin_Compact',
  'Bowling_Off_Spin_High',
  'Bowling_Leg_Spin_Late',
  'Bowling_Leg_Spin_Side',
  'Approach_Fast',
  'Approach_Seam',
  'Approach_Finger',
  'Approach_Wrist',
  'Approach_Pace',
  'Approach_Spin',
] as const;
export const CLUB_RUNNING = ['Batter_Run', 'Batter_Ground_Bat'] as const;
export const CLUB_REACTIONS = [
  'Bowling_Appeal',
  'Keeper_Appeal',
  'Player_Celebration',
  'Keeper_Celebration',
  'Batter_Acknowledge',
  'Batter_Partner',
  'Batter_Beaten',
  'Batter_Dismissed',
] as const;
export const CLUB_KEEPING = ['Keeper_Ready_Loop', 'Keeper_Sidestep'] as const;
export const CLUB_ROLES = [
  ...CLUB_BOWLING,
  ...CLUB_RUNNING,
  ...Object.values(CLUB_SIGNALS),
  ...Object.values(CLUB_STROKES),
  ...CLUB_FIELD,
  ...CLUB_KEEPING,
  ...CLUB_REACTIONS,
  'Idle_Loop',
  'Walk_Loop',
  'Batter_Wait',
  'Batting_Stance_Loop',
  'Batting_Stance_Tall',
  'Batting_Guard',
  'Batting_Reset',
] as const;

// Retain root travel, equipment sockets, finger curls and every untouched channel.
export function capturedTake(base: AnimationClip, pack: AnimationClip[], name = base.name) {
  const capture = pack.find((clip) => clip.name === name);
  if (!capture || Math.abs(capture.duration - base.duration) > 0.001)
    throw new Error('Mismatched motion for ' + base.name);
  const tracks = new Map(capture.tracks.map((track) => [track.name, track]));
  return new AnimationClip(
    name,
    base.duration,
    base.tracks.map((track) => tracks.get(track.name) ?? track),
  );
}

// Loading may finish during a replay or another delivery. Only the next live
// start may take ownership of the new clips. A failed request gets one retry.
export function deferredMotion(load: () => Promise<AnimationClip[]>, originals: AnimationClip[]) {
  let attempts = 0;
  let state: 'idle' | 'loading' | 'loaded' = 'idle';
  let ready: AnimationClip[] | undefined;
  return {
    async afterBall() {
      if (state !== 'idle' || attempts >= 2) return;
      state = 'loading';
      attempts++;
      try {
        const pack = await load();
        ready = CLUB_ROLES.map((name) => {
          const base = originals.find((clip) => clip.name === clubBase(name));
          if (!base) throw new Error('Missing motion base for ' + name);
          const clip = capturedTake(base, pack, name);
          // Reject partial takes instead of letting one limb silently use an old clip.
          for (const joint of [
            'pelvis',
            'Head',
            'upperarm_l',
            'upperarm_r',
            'thigh_l',
            'thigh_r',
          ]) {
            const track = base.tracks.find((t) => t.name === joint + '.quaternion');
            if (!track || clip.tracks.includes(track))
              throw new Error('Incomplete motion for ' + name);
          }
          return clip;
        });
        state = 'loaded';
      } catch {
        state = 'idle';
      }
    },
    beginBall() {
      const clips = ready;
      ready = undefined;
      return clips;
    },
  };
}
