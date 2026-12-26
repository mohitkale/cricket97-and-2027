import { type StadiumKey, TERRACES } from '../../game/stadium-seating';
import type { LabSceneFactory } from '../scene';
import { anim } from './anim';
import { assetSample } from './asset-sample';
import { ballFlight } from './ball-flight';
import { batContact } from './bat-contact';
import { bowled } from './bowled';
import { character } from './character';
import { CANDIDATE_CLIPS, clipReview } from './clip-review';
import { bowlingStyles, collarFit } from './collar-fit';
import { crowdCards } from './crowd-cards';
import { crowdReview } from './crowd-review';
import { deliveryBall } from './delivery-ball';
import { fieldingScene } from './fielding';
import { heroField, heroHeadwear, heroNightReplay, heroRig, localXI } from './hero-rig';
import { arrival, matchReactions } from './match-reactions';
import { outfieldCards } from './outfield-cards';
import { pitchPlan } from './pitch-plan';
import { pitchWearReview } from './pitch-wear';
import { faceIdentities, playerFaces } from './player-faces';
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
  'fielding-short-return': fieldingScene('short-return'),
  'fielding-catch': fieldingScene('catch'),
  'fielder-celebration': fieldingScene('catch', true),
  'fielding-dive': fieldingScene('dive'),
  'fielding-caught-behind': fieldingScene('caught-behind'),
  'fielding-stumping': fieldingScene('stumping'),
  'practice-edge-keeper': fieldingScene('practice-edge-keeper'),
  'practice-edge-slip': fieldingScene('practice-edge-slip'),
  'match-skier': fieldingScene('match-skier'),
  'practice-loft-catch': fieldingScene('practice-loft-catch'),
  bowled,
  character,
  '2027-walk-in': arrival,
  '2027-match-reactions': matchReactions,
  '2027-player-faces': playerFaces,
  '2027-face-identities': faceIdentities,
  'hero-rig': heroRig,
  '2027-local-xi': localXI,
  '2027-collar-fit': collarFit,
  '2027-bowling-styles': bowlingStyles,
  'hero-field': heroField,
  '2027-headwear-fit': heroHeadwear,
  'hero-night-replay': heroNightReplay,
  'crowd-cards': crowdCards,
  'crowd-six': crowdReview,
  ...Object.fromEntries(
    (Object.keys(TERRACES) as StadiumKey[]).map((key) => [
      `venue-${key === 'stadium' ? 'horizon' : key}`,
      venueView(key),
    ]),
  ),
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
