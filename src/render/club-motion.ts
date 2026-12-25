import { AnimationClip } from 'three';

export const CLUB_MOTION = 'clips/2027-club-cricket.glb';
const roles = [
  'Bowling_Pace_Delivery',
  'Batting_Straight_Drive',
  'Field_Pickup_Static',
  'Field_Pickup_Moving',
] as const;

// Retain root travel, equipment sockets, finger curls and every untouched channel.
export function capturedTake(base: AnimationClip, pack: AnimationClip[]) {
  const capture = pack.find((clip) => clip.name === base.name);
  if (!capture || Math.abs(capture.duration - base.duration) > 0.001)
    throw new Error('Mismatched motion for ' + base.name);
  const tracks = new Map(capture.tracks.map((track) => [track.name, track]));
  return new AnimationClip(
    base.name,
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
        ready = roles.map((name) =>
          capturedTake(originals.find((clip) => clip.name === name)!, pack),
        );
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
