import { FEEDS } from '../sim/contact/feeds';
import { STROKES, type StrokeId } from '../sim/contact/strokes';
import { Rng } from '../sim/core/prng';
import { bowlingReleaseX } from '../sim/match/delivery';
import { PITCH } from '../sim/units';
import {
  BOWL_TARGET,
  type BowlingProfile,
  selectBowling,
  type Variation,
  yorkerAim,
} from './bowling-aim';

export type PracticeFeed = 'mixed' | 'stock' | 'medium' | 'off-spin' | 'leg-spin' | 'shot';
export type PracticeBowl = ReturnType<typeof selectBowling>;

export function practiceBowlerHand(bowler: number | null): 'left' | 'right' {
  return bowler === 7 || bowler === 10 ? 'left' : 'right';
}

/** A stable selection for a delivery, including any replanning after the shot input. */
export function practiceFeed(
  attempt: number,
  bowler: number | null,
  feed: PracticeFeed,
  stroke: StrokeId,
  batterHand: 'left' | 'right' = 'right',
  profile?: BowlingProfile,
  varyAccuracy = false,
): PracticeBowl {
  const mixed: Record<number, Variation> = {
    5: 'medium',
    6: 'leg-spin',
    7: 'stock',
    8: 'off-spin',
    10: 'medium',
  };
  const drill = feed === 'shot' ? FEEDS[stroke] : undefined;
  let variation: Variation =
    feed === 'shot'
      ? stroke === 'sweep' || stroke === 'reverse-sweep'
        ? 'off-spin'
        : 'stock'
      : feed === 'mixed'
        ? profile
          ? profile.kind === 'spin'
            ? profile.turn === 'leg'
              ? 'leg-spin'
              : 'off-spin'
            : 'stock'
          : (mixed[bowler ?? 9] ?? 'stock')
        : feed;
  if (feed === 'mixed' && profile?.kind === 'spin') {
    const ball = attempt % 6;
    if (profile.paceKmh && (ball === 1 || ball === 4)) variation = 'stock';
    if (profile.alternateSpin && (ball === 2 || ball === 5))
      variation = profile.alternateSpin === 'off' ? 'off-spin' : 'leg-spin';
  }
  const hand = profile?.hand ?? practiceBowlerHand(bowler);
  const random = new Rng(attempt).stream('practice-feed');
  const spin = variation === 'off-spin' || variation === 'leg-spin';
  if (!drill && spin && attempt % 3 === 2) {
    const quick = profile && feed === 'mixed' && attempt % 2 === 1;
    variation =
      variation === 'off-spin'
        ? quick
          ? 'quick-doosra'
          : 'doosra'
        : quick
          ? 'quick-googly'
          : 'googly';
  }
  if (!drill && variation === 'stock' && attempt % 4 === 2) variation = 'swing-away';
  if (!drill && feed === 'mixed' && variation === 'stock' && attempt % 6 === 5)
    variation = 'slower';
  if (!drill && profile && feed === 'mixed' && variation === 'stock' && attempt % 6 === 3)
    variation = 'pace-change';
  if (
    varyAccuracy &&
    profile?.kind === 'pace' &&
    profile.skill >= 0.9 &&
    feed === 'mixed' &&
    attempt % 6 === 4
  ) {
    const crease = bowler === 7 ? 'around' : 'over';
    return selectBowling(
      yorkerAim(hand, crease),
      'yorker',
      BOWL_TARGET,
      'casual',
      hand,
      crease,
      batterHand,
      profile,
    );
  }
  const lines = [-0.48, 0.17, -0.2, 0.26, -0.34, 0.02];
  const lengths = spin ? [3.4, 5.6, 4.3, 6.6, 3.9, 5.1] : [4.7, 8.1, 3.1, 6.8, 10.2, 5.7];
  const slot = attempt % lines.length;
  const opener = attempt === 0 && feed === 'mixed';
  const spread = profile && varyAccuracy ? 0.66 + 1.35 * (1 - profile.skill) : 1;
  const length =
    drill?.length ?? (opener ? 4.7 : (lengths[slot] ?? 4.7) + random.range(-0.45, 0.45) * spread);
  // Keep the drill on its intended contact line when the active bowler's release
  // side differs from the reference feed used by the stroke lab.
  const side = batterHand === 'right' ? 1 : -1;
  const distance = STROKES[stroke].contactDistance;
  const drift =
    ((bowlingReleaseX(hand, 'over') * side + 0.3) * (length - distance)) /
    (PITCH.length - PITCH.poppingCrease - distance);
  const line = drill
    ? drill.line + drift
    : opener
      ? 0.035
      : (lines[slot] ?? 0) + random.range(-0.07, 0.07) * spread;
  const bowl = selectBowling(
    { x: line, z: PITCH.length - length },
    variation,
    BOWL_TARGET,
    'casual',
    hand,
    !drill && (bowler === 6 || bowler === 7) ? 'around' : 'over',
  );
  if (drill) bowl.intent.kmh = drill.kmh;
  if (!drill && (variation === 'off-spin' || variation === 'leg-spin')) bowl.intent.turn *= 1.175;
  if (opener && !spin) bowl.intent.kmh = 132;
  if (!opener && !drill && profile && feed === 'mixed') {
    if (variation === 'stock')
      bowl.intent.kmh = Math.min(160, (profile.paceKmh ?? profile.kmh) + (attempt % 4) * 6);
    else if (variation === 'off-spin' || variation === 'leg-spin')
      bowl.intent.kmh = profile.kmh + 8 + (attempt % 4) * 3;
  }
  return bowl;
}
