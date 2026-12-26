import { OVER_CLIPS } from '../anim/over-clips.ts';
import { type LightCondition, VENUES, type VenueKey } from '../game/venues.ts';

// Used by both the playable loaders and the browser-free production size check.
export const FIRST_BALL_MODELS = {
  heads: 'characters/2027-heads.glb',
  hairstyles: 'characters/2027-hairstyles.glb',
  maleBody: 'characters/2027-male-fit.glb',
  femaleBody: 'characters/2027-female-fit.glb',
  retroBody: 'characters/1997-shared-body.glb',
  outfieldCards: 'characters/2027-outfield-cards.webp',
  pitch: 'ground/slice-ground.glb',
  ball: 'equipment/white-ball.glb',
  retroBall: 'equipment/cricket-ball.glb',
  bat: 'equipment/bat.glb',
  helmet: 'equipment/helmet.glb',
  pads: 'equipment/pads.glb',
  keepingGloves: 'equipment/keeping-gloves.glb',
  umpireHat: 'equipment/umpire-hat.glb',
  boots: 'equipment/cricket-boots.glb',
  playerCap: 'equipment/2027-player-cap.glb',
  localHeadwear: 'equipment/2027-local-headwear.glb',
  stumps: 'equipment/stumps.glb',
} as const;

export const FIRST_BALL_AUDIO = {
  menu: 'audio/menu-music.mp3',
  effects: 'audio/cricket-fx.wav',
  retro: 'audio/1997.mp3',
  stadium: 'audio/stadium-crowd.mp3',
  matchVoices: 'audio/2027-voices-match.json',
} as const;

export const FIRST_BALL_GROUND = {
  crowdCards: 'ground/2027-crowd-cards.webp',
  pom: 'equipment/pom-pom.glb',
  ovalMarkings: 'ground/playing-markings.glb',
  skies: {
    day: 'ground/skies/suburban_field_02_1k.hdr',
    dusk: 'ground/skies/evening_field_1k.hdr',
    night: 'ground/skies/solitude_night_1k.hdr',
  },
} as const;

export const FIRST_BALL_CLIPS = {
  idle: 'clips/ual1-idle.glb',
  overhand: 'clips/ual2-throw.glb',
  locomotion: 'clips/ual1-fielding.glb',
  pace: 'clips/bowling-pace-delivery.glb',
  running: 'clips/over-movement.glb',
  officials: 'clips/over-officials.glb',
  reactions: 'clips/2027-player-reactions.glb',
  attention: 'clips/match-attention.glb',
  spin: 'clips/over-spin.glb',
} as const;

export const FIELD_CLIP_FILES = [
  FIRST_BALL_CLIPS.idle,
  FIRST_BALL_CLIPS.locomotion,
  FIRST_BALL_CLIPS.overhand,
  'clips/keeper-ready.glb',
  'clips/keeper-regulation-take.glb',
  'clips/over-field-actions.glb',
];

export const BATTING_TAKES = {
  'straight-drive': 'Batting_Straight_Drive',
  'on-drive': 'Batting_On_Drive',
  'back-defence': 'Batting_Back_Foot_Defence',
  cut: 'Batting_Cut',
  pull: 'Batting_Pull',
  hook: 'Batting_Pull',
  sweep: 'Batting_Sweep',
  'reverse-sweep': 'Batting_Reverse_Sweep',
  glance: 'Batting_Glance',
  flick: 'Batting_Glance',
  helicopter: 'Batting_Helicopter',
  'lofted-drive': 'Batting_Straight_Drive',
} as const;

export const CLASSIC_STROKE_FILES = [
  'clips/batting-stance.glb',
  'clips/batting-leave.glb',
  'clips/batting-front-foot-defence.glb',
  'clips/batting-cover-drive.glb',
  ...new Set(Object.values(BATTING_TAKES).flatMap((name) => OVER_CLIPS[name]?.file ?? [])),
];

export const ENTRANCE_FILE = 'clips/2027-entrance.glb';
export const WRIST_SPIN_FILE = 'clips/2027-wrist-spin.glb';
export const TECHNIQUE_FILE = 'clips/2027-technique.glb';
export const STROKE_CLIP_FILES = [...CLASSIC_STROKE_FILES, TECHNIQUE_FILE];

function matchClips(strokes = STROKE_CLIP_FILES) {
  return new Set([...Object.values(FIRST_BALL_CLIPS), ...FIELD_CLIP_FILES, ...strokes]);
}

export function firstBallAssets(venue: VenueKey, light: LightCondition) {
  const stadium = VENUES[venue].asset;
  const { retroBody: _retroBody, retroBall: _retroBall, ...models } = FIRST_BALL_MODELS;
  return [
    ...Object.values(models),
    ...matchClips(),
    ENTRANCE_FILE,
    WRIST_SPIN_FILE,
    FIRST_BALL_AUDIO.menu,
    FIRST_BALL_AUDIO.effects,
    FIRST_BALL_AUDIO.matchVoices,
    FIRST_BALL_GROUND.skies[light],
    ...(stadium
      ? venue === 'lagaan'
        ? [stadium, FIRST_BALL_AUDIO.stadium]
        : [stadium, FIRST_BALL_GROUND.crowdCards, FIRST_BALL_GROUND.pom, FIRST_BALL_AUDIO.stadium]
      : [FIRST_BALL_GROUND.ovalMarkings]),
  ];
}

export function retroFirstBallAssets() {
  const { retroBody, pitch, retroBall, bat, helmet, umpireHat, stumps } = FIRST_BALL_MODELS;
  return [
    retroBody,
    pitch,
    retroBall,
    bat,
    helmet,
    umpireHat,
    stumps,
    ...matchClips(CLASSIC_STROKE_FILES),
    FIRST_BALL_AUDIO.menu,
    FIRST_BALL_AUDIO.retro,
  ];
}
