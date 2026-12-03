import type { LabSceneFactory } from '../scene';
import { anim } from './anim';
import { assetSample } from './asset-sample';
import { ballFlight } from './ball-flight';
import { batContact } from './bat-contact';
import { bowled } from './bowled';
import { character } from './character';
import { CANDIDATE_CLIPS, clipReview } from './clip-review';
import { crowdCards } from './crowd-cards';
import { crowdReview } from './crowd-review';
import { deliveryBall } from './delivery-ball';
import { fieldingScene } from './fielding';
import { heroField, heroHeadwear, heroNightReplay, heroRig } from './hero-rig';
import { outfieldCards } from './outfield-cards';
import { pitchPlan } from './pitch-plan';
import { pitchWearReview } from './pitch-wear';
import { practiceArena, practiceHelmet } from './practice-assets';
import { runningScene } from './running';
import { strokeMap } from './stroke-map';
import { umpireScene } from './umpires';
import { venueView } from './venues';

/** Every lab scene by name. The capture harness addresses scenes by these keys. */
export const SCENES: Record<string, LabSceneFactory> = {
  anim,
  'asset-sample': assetSample,
  'ball-flight': ballFlight,
  'bat-contact': batContact,
  'delivery-ball': deliveryBall,
  'fielding-chase': fieldingScene('chase'),
  'fielder-celebration': fieldingScene('catch', true),
  'fielding-dive': fieldingScene('dive'),
  'fielding-caught-behind': fieldingScene('caught-behind'),
  'fielding-stumping': fieldingScene('stumping'),
  'practice-edge-keeper': fieldingScene('practice-edge-keeper'),
  'practice-edge-slip': fieldingScene('practice-edge-slip'),
  'practice-loft-catch': fieldingScene('practice-loft-catch'),
  bowled,
  character,
  'hero-rig': heroRig,
  'hero-field': heroField,
  '2027-headwear-fit': heroHeadwear,
  'hero-night-replay': heroNightReplay,
  'crowd-cards': crowdCards,
  'crowd-six': crowdReview,
  'venue-horizon': venueView('stadium'),
  'venue-coastal': venueView('coastal'),
  'venue-riverside': venueView('riverside'),
  'pitch-plan': pitchPlan,
  'pitch-wear': pitchWearReview,
  'outfield-cards': outfieldCards,
  'practice-arena': practiceArena,
  'practice-helmet': practiceHelmet,
  'running-safe': runningScene(false),
  'running-short': runningScene(true),
  'stroke-map': strokeMap,
  'umpire-boundaries': umpireScene('boundaries'),
  'umpire-extras': umpireScene('extras'),
  'umpire-dismissals': umpireScene('dismissals'),
  ...Object.fromEntries(
    Object.keys(CANDIDATE_CLIPS).map((name) => [`clip-${name}`, clipReview(name)]),
  ),
};
