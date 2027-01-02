import {
  AmbientLight,
  Frustum,
  Group,
  Matrix4,
  type Object3D,
  PerspectiveCamera,
  Quaternion,
  Scene,
  Sphere,
  Vector3,
  WebGLRenderer,
} from 'three';
import { clone } from 'three/addons/utils/SkeletonUtils.js';
import retroLines from '../../../assets/src/audio/1997.json';
import retroCues from '../../../assets/src/audio/1997-cues.json';
import { REST_STATURE } from '../../anim/skeleton';
import {
  broadcastLines,
  loadMatchVoices,
  playerVoiceKey,
  transitionVoice,
} from '../../audio/broadcast-voices';
import {
  chaseCaption,
  commentaryIntent,
  createCommentary,
  wideBoundaryLabel,
} from '../../audio/commentary';
import { highlights, leadCommentary } from '../../audio/match-calls';
import { createGameAudio } from '../../audio/mixer';
import type { selectBowling } from '../../game/bowling-aim';
import {
  type BroadcastView,
  deliveryHash,
  liveCoverage,
  postBallView,
  recordReplay,
  replayTime,
} from '../../game/broadcast-replay';
import {
  type BroadcastBall,
  battingMilestone,
  boundaryMilestone,
  broadcastBall,
  credibleAppeal,
  hasHatTrick,
  onFieldOutcome,
} from '../../game/broadcast-stats';
import { checkField, type FieldPlan, fieldPlanPosition } from '../../game/field-presets';
import { returnedWicket, runFrameAt } from '../../game/field-trace';
import { matchFeed } from '../../game/match-feed';
import {
  bowlingOrder,
  lineupAbilities,
  type RosterPlayer,
  readMatchSetup,
  readRoster,
  type TeamName,
} from '../../game/match-setup';
import {
  choosePlacedStroke,
  PRACTICE_TIMING,
  PRACTICE_WIDE_DISTANCE,
  type PracticeAssist,
  type PracticeOptions,
  type PracticeShot,
  practiceArrival,
  practiceClock,
  practiceDelivery,
  practiceGround,
  practiceKeeper,
  practiceSwingError,
  practiceWindow,
  stepOut,
} from '../../game/pace-practice';
import { type PracticeFeed, practiceBowlerHand, practiceFeed } from '../../game/practice-feed';
import {
  createPracticeInnings,
  PRACTICE_OVERS,
  QUICK_PLAY_OVERS,
  RESET_WALK,
  RESULT_BEAT,
  resetTiming,
} from '../../game/practice-innings';
import { openingToss, progressMatch, readSavedMatch, storeMatch } from '../../game/saved-match';
import { specialGround } from '../../game/special-grounds';
import { t20Player } from '../../game/t20-rosters';
import { LESSON_BALLS, type Lesson, lessonHint } from '../../game/tutorial';
import { type UmpireSignal, umpireSignals } from '../../game/umpire-signals';
import { groundConditions } from '../../game/venues';
import {
  type Action,
  batContactFeedback,
  bindKeys,
  bindPad,
  loadKeys,
  navigatePad,
  shortcutHint,
  shortcutName,
} from '../../platform/actions';
import {
  advancingLoft,
  arrowShot,
  type BattingArrow,
  bindBattingInput,
} from '../../platform/batting-input';
import { bindShotRing } from '../../platform/shot-ring';
import { detectTier, resolveTier } from '../../platform/tier';
import { betweenBallLoader, loadClips, loadModel } from '../../render/assets';
import { ballFocus } from '../../render/ball-focus';
import {
  apparentBallSize,
  ballMarkerStrength,
  createBallView,
  flightScale,
} from '../../render/ball-view';
import { createBatterStroke, STROKE_CLIP_FILES } from '../../render/batter-stroke';
import { createBroadcastRender, liveFrameRate } from '../../render/broadcast-render';
import {
  asCharacter,
  attach,
  type Character,
  equipBatter,
  trackPlayerBounds,
} from '../../render/character';
import { CLUB_MOTION, clubBase, deferredMotion, deliveryClip } from '../../render/club-motion';
import { createContactShadows } from '../../render/contact-shadows';
import { createFielder, loadFieldingClips } from '../../render/fielding';
import {
  CLASSIC_STROKE_FILES,
  FIRST_BALL_AUDIO,
  FIRST_BALL_CLIPS,
  FIRST_BALL_GROUND,
  FIRST_BALL_MODELS,
  WRIST_SPIN_FILE,
} from '../../render/first-ball-assets';
import {
  approachClip,
  BOWLING_REACH,
  bowlingRhythm,
  createPaceBowler,
} from '../../render/pace-bowler';
import { createPracticeBoots } from '../../render/practice-boots';
import { createPracticeCamera } from '../../render/practice-camera';
import { createPracticeMarkings } from '../../render/practice-markings';
import { createRunningBatter } from '../../render/running-batter';
import { addSliceGround } from '../../render/slice';
import { createUmpire } from '../../render/umpire';
import { chooseField, fieldPositions, GROUND, keeperPosition } from '../../sim/agents/field';
import type { Point } from '../../sim/agents/movement';
import type { DiveCommand } from '../../sim/agents/play';
import { CREASE, type End, NON_STRIKER_MARK, type RunCommand } from '../../sim/agents/running';
import type { StrokeId } from '../../sim/contact/strokes';
import { bowlingReleaseX, type LbwEvidence, wideGuides } from '../../sim/match/delivery';
import {
  type BallOutcome,
  type BallSummary,
  currentInnings,
  oversText,
  useReview,
} from '../../sim/rules/match';
import { fieldPhaseFor } from '../../sim/rules/rule-sets';
import { PITCH } from '../../sim/units';
import { isRetroPreview, ORIGINAL_1997_PATH } from '../../ui/editions';
import { dismissalText, displayMatchScorecard, scorecard } from '../../ui/match-scorecard';
import { readPreferences, writePreferences } from '../../ui/preferences';
import { bindTabs } from '../../ui/tabs';
import '../../ui/theme.css';
import {
  createRetroRender,
  loadRetroBodies,
  makeRetroJersey,
  retroBallScale,
  retroPose,
} from '../1997/renderer';
import { RETRO_ASSIST } from '../1997/tuning';
import {
  battingResult,
  contactLabel,
  runAdvice,
  sentenceCase,
  shotTiming,
} from './batting-feedback';
import { bindBowlingControls } from './bowling-controls';
import { displayBroadcastStats, drawBallTracking } from './broadcast-graphics';
import { createCheerSquad } from './cheer-squads';
import { bindFieldEditor } from './field-editor';
import { createJerseyAtlas, type LineupPlayer, makeJersey, showKeepingGear } from './lineup-kit';
import { outfieldLod } from './live-fielders';
import { createMatchBlinks } from './match-blinks';
import { loadOpeningLineup } from './opening-lineup';
import { createOutfieldImpostor, loadOutfieldCards } from './outfield-impostor';
import { fitOutfieldBody, fitPlayerCap, playerAppearance, playerMorph } from './player-appearance';
import { loadPlayerBodies } from './player-bodies';
import { createPlayerReactions, portraitBlink } from './player-reactions';
import { PORTRAITS, prepareBatter, preparePortraits } from './roster-head';
import {
  chasePressure,
  crowdAttention,
  crowdResponse,
  loadStadiumCrowd,
  squadCamera,
} from './stadium-crowd';
import { stadiumView } from './stadium-view';
import { CATCH_DURATION, createStandFans, FAN_CONTACT, standCatch } from './stand-catch';
import { rosterKit, TEAM_KITS, umpireKit } from './team-kits';
import { loadVenue, visitGround } from './venue';
import './pace-practice.css';

const get = <T extends HTMLElement>(selector: string): T => {
  const element = document.querySelector<T>(selector);
  if (!element) throw new Error(`Missing practice element ${selector}`);
  return element;
};
const screen = get<HTMLElement>('#practice');
// Pin the controls to the visible part of the pitch during pinch zoom and pan.
const viewport = window.visualViewport;
if (viewport) {
  const overlay = get('#match-overlay');
  // WebKit can retain the old fixed-position containing block after rotation.
  // Size the pitch to the layout viewport, independent of pinch zoom and pan.
  const fitPitch = () => {
    screen.style.width = window.innerWidth + 'px';
    screen.style.height = window.innerHeight + 'px';
  };
  const fitOverlay = () => {
    overlay.style.left = `${viewport.offsetLeft}px`;
    overlay.style.top = `${viewport.offsetTop}px`;
    overlay.style.width = `${viewport.width}px`;
    overlay.style.height = `${viewport.height}px`;
  };
  window.addEventListener('resize', fitPitch);
  viewport.addEventListener('resize', fitPitch);
  viewport.addEventListener('resize', fitOverlay);
  viewport.addEventListener('scroll', fitOverlay);
  document.addEventListener('fullscreenchange', fitOverlay);
  fitPitch();
  fitOverlay();
}
const loading = get('#pitch-loading');
const loadingStatus = get('#pitch-loading p');
const canvas = get<HTMLCanvasElement>('#pitch');
const ballMarker = get('#ball-marker');
const soundCaption = get('#sound-caption');
const next = get<HTMLButtonElement>('#next');
const statsButton = get<HTMLButtonElement>('#match-stats');
const statsDialog = get<HTMLDialogElement>('#broadcast-stats');
const fieldDialog = get<HTMLDialogElement>('#field-positions');
const fieldButton = get<HTMLButtonElement>('#choose-field');
const menuFieldButton = get<HTMLButtonElement>('#menu-field');
const focusStatsTab = bindTabs(statsDialog);
const reviewDialog = get<HTMLDialogElement>('#lbw-review');
const reviewDecision = get<HTMLButtonElement>('#review-decision');
const reviewContinue = get<HTMLButtonElement>('#review-continue');
const reviewEvidence = get('#review-evidence');
const reviewCall = get('#review-call');
const watchReplay = get<HTMLButtonElement>('#watch-replay');
const resultReplay = get<HTMLButtonElement>('#result-replay');
const replayControls = get('#replay-controls');
const replayAngle = get<HTMLSelectElement>('#replay-angle');
const replaySpeed = get<HTMLSelectElement>('#replay-speed');
const pauseReplay = get<HTMLButtonElement>('#pause-replay');
const skipReaction = get<HTMLButtonElement>('#skip-reaction');
const skipReplay = get<HTMLButtonElement>('#skip-replay');
const playShot = get<HTMLButtonElement>('#play-shot');
const runAction = get<HTMLButtonElement>('#run-action');
const holdAction = get<HTMLButtonElement>('#hold-action');
const stopAction = get<HTMLButtonElement>('#stop-at-crease');
const runRisk = get<HTMLSpanElement>('#run-risk');
const runningView = get('#running-view');
const runningState = get('#running-state');
const runnerMarkers = [...runningView.querySelectorAll<HTMLElement>('[data-runner]')];
const assist = get<HTMLSelectElement>('#assist');
const returnEnd = get<HTMLSelectElement>('#return-end');
const trail = get<HTMLInputElement>('#trail');
const autoNext = get<HTMLInputElement>('#auto-next');
const cue = get<HTMLElement>('#cue');
const transition = get('#match-transition');
const transitionText = get('#match-transition p');
const skipTransition = get<HTMLButtonElement>('#skip-transition');
const feedback = get<HTMLElement>('#feedback');
const verdict = get<HTMLElement>('#feedback strong');
const meter = get<HTMLMeterElement>('#feedback meter');
// The broadcast layout moves this label from the header into the live score.
const scoreLabel = get('#score-panel p');
const score = get<HTMLElement>('#score');
const overs = get<HTMLElement>('#overs');
const onStrike = get<HTMLElement>('#on-strike');
const matchPhase = get('#match-phase');
const freeHit = get('#free-hit');
const chase = get('#chase');
const speedReadout = get<HTMLOutputElement>('#delivery-speed');
const handControl = get<HTMLSelectElement>('#batter-hand');
const feedControl = get<HTMLSelectElement>('#practice-feed');
const shotControls = get<HTMLElement>('#shot-controls');
const arrowButtons = [
  ...shotControls.querySelectorAll<HTMLButtonElement>('button[data-bat-arrow]'),
];
const diveControls = get<HTMLElement>('#dive-controls');
const controllerShot = get<HTMLOutputElement>('#controller-shot');
const shots = [...shotControls.querySelectorAll<HTMLButtonElement>('button[data-shot]')].map(
  (button) => ({ button, stroke: button.dataset.shot as StrokeId }),
);
const keys = loadKeys();
function labelShortcut(button: HTMLButtonElement, action: Action) {
  const code = keys[action];
  button.setAttribute('aria-keyshortcuts', shortcutName(code));
  const label = button.querySelector('kbd');
  if (label) label.textContent = shortcutHint(code);
}
for (const button of arrowButtons) labelShortcut(button, button.dataset.batArrow as BattingArrow);
for (const { button, stroke } of shots) {
  if (button.hasAttribute('data-push')) {
    button.setAttribute('aria-keyshortcuts', `Shift+${shortcutName(keys.primary)}`);
    const key = button.querySelector('kbd');
    if (key) key.textContent = `Shift + ${shortcutHint(keys.primary)}`;
    continue;
  }
  if (button.hasAttribute('data-advance')) {
    button.setAttribute('aria-keyshortcuts', `Shift+${shortcutName(keys.up)}`);
    const key = button.querySelector('kbd');
    if (key) key.textContent = `Shift + ${shortcutHint(keys.up)}`;
    continue;
  }
  const action = stroke === 'lofted-drive' ? 'loft' : stroke;
  if (Object.hasOwn(keys, action)) labelShortcut(button, action as Action);
}
const runKey = shortcutHint(keys.up);
const holdKey = shortcutHint(keys.down);
const directionKeys = ([keys.left, keys.up, keys.right, keys.down] as const).map(shortcutHint);
const aimKeys = directionKeys.join('') === '←↑→↓' ? 'arrows' : directionKeys.join('/');
runAction.setAttribute(
  'aria-keyshortcuts',
  `${shortcutName(keys.up)} Shift+${shortcutName(keys.down)}`,
);
labelShortcut(holdAction, 'down');
labelShortcut(skipReplay, 'pause');
labelShortcut(skipTransition, 'right');
const controllerShots: readonly StrokeId[] = [
  'straight-drive',
  'forward-defence',
  ...new Set(
    shots.filter(({ button }) => !button.hasAttribute('data-push')).map(({ stroke }) => stroke),
  ),
];
const selectedHand = (batter: number): 'left' | 'right' =>
  batter === 0 && (handControl.value === 'right' || handControl.value === 'left')
    ? handControl.value
    : (matchTeams?.batting[batter]?.hand ?? (batter % 2 === 0 ? 'right' : 'left'));

const START = 'Bowl first ball';
const SHOW_UNTIL = 1.5;
// Contact first appears on the next render frame. Half a 60 Hz frame centers that delay.
const CONTACT_FRAME_OFFSET_MS = 8;
type PlayerShot = PracticeShot & { stroke: StrokeId };
const DIVE_DIRECTIONS = {
  left: { x: 1, z: 0 },
  right: { x: -1, z: 0 },
  up: { x: 0, z: 1 },
} as const;
type DiveDirection = keyof typeof DIVE_DIRECTIONS;
const query = new URLSearchParams(location.search);
const renderStats = query.has('renderStats');
const wantsMatch = query.has('match');
const requestedLesson = query.get('lesson');
const lesson: Lesson | undefined =
  !wantsMatch && (requestedLesson === 'batting' || requestedLesson === 'bowling')
    ? requestedLesson
    : undefined;
const savedMatch = wantsMatch ? readSavedMatch() : undefined;
const wantsRetro = savedMatch
  ? savedMatch.match.rules.id === '1997-odi'
  : query.get('edition') === '1997';
const retro = import.meta.env.DEV && wantsRetro;
const touchPlay = !retro && matchMedia('(pointer: coarse)').matches;
screen.toggleAttribute('data-touch-play', touchPlay);
if (touchPlay) {
  // Some mobile browsers delay :active until release. Show the press now,
  // leaving the existing click handlers in charge of committing the action.
  let touch: { button: HTMLButtonElement; id: number } | undefined;
  function clearTouch(event?: PointerEvent) {
    if (!touch || (event && touch.id !== event.pointerId)) return;
    touch.button.removeAttribute('data-touch-press');
    touch = undefined;
  }
  screen.addEventListener('pointerdown', (event) => {
    if (!event.isPrimary || event.button !== 0 || !(event.target instanceof Element)) return;
    clearTouch();
    const button = event.target.closest<HTMLButtonElement>(
      ':is(#shot-controls, #dive-controls, #running-view) button:enabled',
    );
    if (!button) return;
    touch = { button, id: event.pointerId };
    button.setAttribute('data-touch-press', '');
  });
  window.addEventListener('pointerup', clearTouch, true);
  window.addEventListener('pointercancel', clearTouch, true);
  window.addEventListener('blur', () => clearTouch());
}
skipTransition.hidden = retro;
const battingSide = savedMatch ? currentInnings(savedMatch.match).battingTeam : 0;
const fieldingSide = battingSide === 0 ? 1 : 0;
const collected = savedMatch?.setup;
const setup = collected
  ? {
      ...collected,
      batting: battingSide === 0 ? collected.batting : collected.fielding,
      fielding: fieldingSide === 1 ? collected.fielding : collected.batting,
    }
  : query.has('setup')
    ? readMatchSetup(retro ? '1997' : '2027')
    : undefined;
const rosterMode = setup?.mode ?? query.get('mode') ?? 'mixed';
const lineupFor = (team: TeamName) =>
  readRoster(team, setup?.mode ?? 'mixed', retro ? '1997' : '2027').slice(0, 11);
const chosen = savedMatch
  ? { batting: savedMatch.lineups[battingSide], fielding: savedMatch.lineups[fieldingSide] }
  : setup && { batting: lineupFor(setup.batting), fielding: lineupFor(setup.fielding) };
const matchTeams = setup &&
  chosen && {
    batting: lineupAbilities(setup.batting, chosen.batting),
    fielding: lineupAbilities(setup.fielding, chosen.fielding),
  };
const retroColors: Partial<Record<TeamName, readonly [number, number]>> = {
  India: [0x5baaff, 0xffc660],
  Australia: [0xffdc62, 0xdeb14a],
  England: [0xd16e83, 0x6c2638],
};
function teamKit(team: TeamName, player: RosterPlayer): LineupPlayer {
  if (!retro) {
    const kit = rosterKit(team, player);
    if (setup?.venue === 'lagaan') kit.sponsorFree = true;
    return kit;
  }
  const { id, name, gender } = player;
  const [color, accent] = retroColors[team] ?? [0x5baaff, 0xffc660];
  return { name, number: id + 1, gender, team, color, accent, trousers: color };
}
if (setup) assist.value = setup.assist;
const userBowls = savedMatch
  ? battingSide !== 0
  : lesson
    ? lesson === 'bowling'
    : query.get('role') === 'bowl';
const touchBowling = touchPlay && userBowls;
const touchBatting = touchPlay && !userBowls;
const tactical = !retro && savedMatch?.bowlingSeed !== undefined;
const pushShot = { stroke: 'straight-drive', lofted: false, checked: true } as const;
const canPush = !retro && !userBowls;
if (canPush) get('[data-push]').hidden = false;
if (tactical && !userBowls) {
  get('#practice-feed option[value="mixed"]').textContent = 'Match tactics';
}
const crowdBias = battingSide === 0 ? -1 : 1;
const quickPlay = !userBowls && (Boolean(savedMatch) || query.get('quick') === '1');
const matchBroadcast = !retro && !lesson && Boolean(savedMatch || quickPlay);
const bowlerOrder = matchTeams
  ? bowlingOrder(matchTeams.fielding, retro)
  : quickPlay && !retro
    ? [10, 9, 8, 7, 6]
    : undefined;
const totalOvers =
  savedMatch?.match.rules.overs ??
  (quickPlay ? (setup?.overs ?? QUICK_PLAY_OVERS) : PRACTICE_OVERS);
const pauseDialog = get<HTMLDialogElement>('#play-pause');
const resultDialog = get<HTMLDialogElement>('#play-result');
const pauseButton = get<HTMLButtonElement>('#pause-play');
const fullscreenButton = get<HTMLButtonElement>('#fullscreen-play');
const fullscreenStatus = get<HTMLOutputElement>('#fullscreen-status');
const pauseTitle = get('#pause-title');
const tossOptions = get('#toss-options');
const resumeButton = get<HTMLButtonElement>('#play-pause button[value=resume]');
labelShortcut(pauseButton, 'pause');
fullscreenButton.hidden = !document.fullscreenEnabled;
document.addEventListener('fullscreenchange', () => {
  fullscreenButton.textContent =
    document.fullscreenElement === screen ? 'Exit fullscreen' : 'Fullscreen';
  fullscreenStatus.value = '';
});
fullscreenButton.addEventListener('click', async () => {
  fullscreenStatus.value = '';
  fullscreenButton.disabled = true;
  try {
    if (document.fullscreenElement === screen) await document.exitFullscreen();
    else await screen.requestFullscreen();
    canvas.focus({ preventScroll: true });
  } catch {
    fullscreenStatus.value = 'Could not change fullscreen mode.';
  } finally {
    fullscreenButton.disabled = false;
  }
});
const alternate = new URLSearchParams(query);
if (userBowls) alternate.delete('role');
else alternate.set('role', 'bowl');
const swap = get<HTMLAnchorElement>('#swap-practice');
swap.href = `?${alternate}`;
swap.textContent = userBowls ? 'Practise batting' : 'Practise bowling';
swap.hidden = Boolean(savedMatch || lesson);
get('#help').textContent = touchPlay
  ? 'Tap or drag the ring to play. Up is straight. Tap Loft to lift it.'
  : `Use ${aimKeys} to drive · combine two for diagonals · direction + ${shortcutHint(keys.helicopter)} steers helicopter · ${holdKey} defends · ${shortcutHint(keys.loft)} lofts`;
if (userBowls) {
  get('#feed-setting').hidden = true;
  shotControls.hidden = true;
  scoreLabel.textContent = 'Bowling practice';
  get('#help').textContent = touchBowling
    ? 'Tap or drag to aim, or use the aim buttons. Tap Bowl in Casual. In Classic or Pro, release in the green zone.'
    : `Drag or use ${aimKeys} to aim · ${shortcutHint(keys.loft)} to release · ${directionKeys.slice(0, 3).join(' ')} dive after a hit`;
  canvas.setAttribute(
    'aria-label',
    touchBowling
      ? 'Bowling pitch. Tap or drag to aim.'
      : `Bowling pitch. Drag or use ${aimKeys} to aim.`,
  );
}
if (quickPlay) {
  const preferences = readPreferences();
  assist.value = setup?.assist ?? preferences.assist;
  screen.dataset.quick = '';
  scoreLabel.textContent = setup ? `${setup.batting} v ${setup.fielding}` : 'Quick Play';
  if (!touchPlay) get('#help').textContent = 'Press a shot key or tap a shot when it lights up.';
  overs.textContent = `0.0 / ${totalOvers} overs`;
  document.title = 'Quick Play · Cricket 2027';
}

if (savedMatch && setup) {
  scoreLabel.textContent = `${setup.batting} batting · ${setup.fielding} fielding`;
  document.title = 'Match · Cricket 2027';
  resumeButton.textContent = 'Resume match';
}

if (!retro) {
  runAction.setAttribute('aria-keyshortcuts', shortcutName(keys.up));
  stopAction.setAttribute('aria-keyshortcuts', `Shift+${shortcutName(keys.down)}`);
  stopAction.textContent = touchPlay ? 'Stop at crease' : `Stop at crease · Shift + ${holdKey}`;
  for (const { button } of shots) if (button.hasAttribute('data-advance')) button.hidden = false;
  screen.dataset.broadcastHud = '';
  const footer = get('#match-bottom');
  const scorePanel = get('#score-panel');
  const total = document.createElement('div');
  total.className = 'live-total';
  const battingTeam = setup?.batting ?? 'India';
  scoreLabel.textContent = battingTeam;
  scoreLabel.style.setProperty(
    '--team-color',
    `#${TEAM_KITS[battingTeam].color.toString(16).padStart(6, '0')}`,
  );
  total.append(scoreLabel, score, overs);
  scorePanel.prepend(total);
  scorePanel.append(get<HTMLTemplateElement>('#live-score-players').content.cloneNode(true));
  get('.live-bowling').append(speedReadout);
  const controls = get('#practice-controls');
  const notices = document.createElement('div');
  notices.className = 'live-notices';
  notices.append(
    get('#commentary'),
    get('#sound-caption'),
    feedback,
    matchPhase,
    freeHit,
    chase,
    get('#save-status'),
  );
  const actions = document.createElement('div');
  actions.className = 'live-actions';
  actions.append(next, playShot);
  if (!userBowls) {
    feedback.setAttribute('role', 'status');
    if (touchBatting) actions.prepend(feedback);
  }
  if (touchPlay) {
    const context = document.createElement('div');
    context.className = 'live-score-context';
    context.append(chase, freeHit);
    total.append(context);
    get('#play-pause .menu-actions').append(watchReplay, statsButton);
  } else actions.append(watchReplay, statsButton);
  get('#play-pause .menu-actions').append(...controls.querySelectorAll(':scope > a'));
  stopAction.before(runAction, holdAction);
  stopAction.after(runRisk);
  get('#running-actions').hidden = false;
  controls.append(notices, actions);
  footer.append(controls, scorePanel);
  footer.hidden = false;
  const options = get('#match-options');
  options.append(get('#practice-choices'), get('#practice-settings'));
  options.hidden = false;
  const guide = get('#match-key-guide');
  const help = get('#help');
  const shotHelp = touchPlay
    ? 'Tap or drag the ring to play in that direction. Up is straight past the bowler. Tap Loft to lift the shot, or Undo to clear it. You can still swipe the pitch.'
    : `Swing on “Play now.” Combine arrows for diagonals and add ${shortcutHint(keys.loft)} to loft. Shift + ${runKey} advances and lofts. Shift + ${holdKey} plays fine behind you.`;
  const battingHint = canPush
    ? `${shotHelp} ${touchPlay ? 'Tap Push' : `Press Shift + ${shortcutHint(keys.primary)}`} to guide a softer drive past the bowler.`
    : shotHelp;
  get('#match-key-hint').textContent = userBowls ? help.textContent : battingHint;
  if (userBowls) get('#key-guide-title').textContent = 'Bowling controls';
  else if (!touchPlay) {
    const list = document.createElement('ul');
    list.id = 'shot-key-list';
    for (const button of [...arrowButtons, ...shots.map(({ button }) => button)]) {
      if (button.hidden) continue;
      const item = document.createElement('li');
      const key = button.querySelector('kbd');
      if (!key) continue;
      const label = button.textContent?.slice(key.textContent?.length ?? 0).trim();
      if (button.dataset.batArrow) item.dataset.keyLabel = button.dataset.batArrow;
      const name = document.createElement('span');
      name.textContent = label ?? '';
      item.append(key.cloneNode(true), name);
      list.append(item);
    }
    guide.append(list);
  }
  guide.hidden = false;
  help.hidden = !lesson;
  canvas.setAttribute(
    'aria-label',
    userBowls ? (canvas.getAttribute('aria-label') ?? '') : battingHint,
  );
}

if (retro) {
  document.documentElement.dataset.edition = '1997';
  const aspect = savedMatch ? setup?.aspect : (query.get('aspect') ?? setup?.aspect);
  screen.toggleAttribute('data-retro-square', aspect === '4:3');
  document.title = `${savedMatch ? 'Match' : quickPlay ? 'Quick Play' : 'Practice'} · Retro Edition`;
}

if (lesson) {
  scoreLabel.textContent = lesson === 'batting' ? 'Batting lesson' : 'Bowling lesson';
  assist.value = readPreferences().assist;
}

function loadPitchBatch<T extends readonly unknown[]>(pending: T, from: number, to: number) {
  let settled = 0;
  for (const asset of pending) {
    void Promise.resolve(asset).then(
      () => {
        if (loading.hasAttribute('data-failed')) return;
        const progress = Math.round(from + ((to - from) * ++settled) / pending.length);
        next.textContent = `Loading pitch… ${progress}%`;
        loadingStatus.textContent = next.textContent;
      },
      () => {},
    );
  }
  return Promise.all(pending);
}

async function start() {
  next.setAttribute('aria-live', 'polite');
  next.textContent = 'Loading pitch… 0%';
  const condition = retro ? 'day' : (setup?.lighting ?? 'day');
  const preferences = readPreferences();
  trail.checked = preferences.trail;
  const memoryGb = (navigator as Navigator & { deviceMemory?: number }).deviceMemory;
  const quality = query.get('quality') ?? preferences.quality;
  const initial = resolveTier(
    detectTier({
      coarsePointer: matchMedia('(pointer: coarse)').matches,
      screenShortSide: Math.min(window.screen.width, window.screen.height),
      cores: navigator.hardwareConcurrency,
      ...(memoryGb !== undefined && { memoryGb }),
    }),
    quality,
  );
  const reducedMotion =
    preferences.motion === 'reduce' ||
    (preferences.motion === 'system' && matchMedia('(prefers-reduced-motion: reduce)').matches);
  screen.toggleAttribute('data-reduced-motion', reducedMotion);
  document.documentElement.toggleAttribute('data-high-contrast', preferences.highContrast);
  replayAngle.disabled = reducedMotion;
  const renderer = new WebGLRenderer({
    canvas,
    antialias: !retro && initial !== 'phone-low',
    powerPreference: !retro && initial === 'phone' ? 'high-performance' : 'default',
  });
  const tier = retro ? initial : resolveTier(initial, quality, renderer.getContext());
  const locomotion = loadClips(FIRST_BALL_CLIPS.locomotion);
  let openingLineup =
    savedMatch && !retro
      ? loadOpeningLineup(reducedMotion ? undefined : locomotion).catch(() => {
          // A failed optional entrance should use the moving score card, too.
          openingLineup = undefined;
          return undefined;
        })
      : undefined;
  const voiceIndex = retro
    ? {}
    : loadMatchVoices(`${import.meta.env.BASE_URL}assets/${FIRST_BALL_AUDIO.matchVoices}`);
  const venueKey = retro ? 'oval' : (setup?.venue ?? 'stadium');
  const conditions = retro
    ? undefined
    : savedMatch
      ? savedMatch.ground
      : groundConditions(venueKey);
  const audio = createGameAudio(
    `${import.meta.env.BASE_URL}assets/${retro ? FIRST_BALL_AUDIO.retro : FIRST_BALL_AUDIO.effects}`,
    !retro && setup?.venue !== 'oval'
      ? `${import.meta.env.BASE_URL}assets/${FIRST_BALL_AUDIO.stadium}`
      : undefined,
    retro ? retroCues : undefined,
    venueKey,
  );
  const caption = get<HTMLOutputElement>('#commentary');
  let commentaryBall = 0;
  let pressure = 0;
  let announcedBoundary = false;
  let wideBoundary = '';
  let reactedToChase = false;
  let announcedWicket = false;
  let renderedFrames = 0;
  let lessonSucceeded = false;
  let controllerSelection = 0;
  const scene = new Scene();
  const pitchActors = new Group();
  scene.add(pitchActors);
  const panoramic = ['vca-jamtha', 'ahmedabad', 'dharamshala'].includes(venueKey);
  const village = venueKey === 'lagaan';
  const allowCheers = venueKey !== 'oval' && !village && !lesson && !reducedMotion;
  const selectedPitch = setup?.surface === 'standard' ? undefined : setup?.surface;
  const phone = tier !== 'desktop';
  const arena = retro ? undefined : loadVenue(venueKey, condition, conditions);
  const audience =
    village || venueKey === 'oval'
      ? undefined
      : loadStadiumCrowd(venueKey, phone, condition === 'night').catch(() => undefined);
  const bareMarkings =
    !retro && venueKey === 'oval'
      ? loadModel(FIRST_BALL_GROUND.ovalMarkings).then((model) => scene.add(model))
      : undefined;
  const markings = createPracticeMarkings(PRACTICE_WIDE_DISTANCE);
  pitchActors.add(markings.root);
  // Start all first-ball requests together. In particular the field cards
  // and keeping gear need not wait for player fitting or the venue to finish.
  const [
    bodies,
    jogClips,
    paceClips,
    strikeClips,
    ballAsset,
    bat,
    helmet,
    pads,
    ground,
    venue,
    crowd,
    fieldingClips,
    keeperGloves,
    runningClips,
    officialClips,
    attentionClips,
    reactionClips,
    hats,
    boots,
    spinClips,
    wristSpin,
    playerCap,
    pom,
    cards,
  ] = await loadPitchBatch(
    [
      retro ? loadRetroBodies() : loadPlayerBodies(),
      locomotion,
      loadClips(FIRST_BALL_CLIPS.pace),
      Promise.all((retro ? CLASSIC_STROKE_FILES : STROKE_CLIP_FILES).map(loadClips)),
      loadModel(retro ? FIRST_BALL_MODELS.retroBall : FIRST_BALL_MODELS.ball),
      loadModel(FIRST_BALL_MODELS.bat),
      loadModel(FIRST_BALL_MODELS.helmet),
      retro ? undefined : loadModel(FIRST_BALL_MODELS.pads),
      addSliceGround(
        scene,
        renderer,
        pitchActors,
        condition,
        retro ? undefined : { pitch: selectedPitch ?? 'hard', fineGrass: !phone, venue: venueKey },
        retro ? undefined : { phone },
        retro,
      ),
      arena,
      audience,
      loadFieldingClips(locomotion),
      retro ? undefined : loadModel(FIRST_BALL_MODELS.keepingGloves),
      loadClips(FIRST_BALL_CLIPS.running),
      loadClips(FIRST_BALL_CLIPS.officials),
      loadClips(FIRST_BALL_CLIPS.attention),
      retro ? [] : loadClips(FIRST_BALL_CLIPS.reactions),
      loadModel(FIRST_BALL_MODELS.umpireHat),
      retro ? undefined : loadModel(FIRST_BALL_MODELS.boots),
      loadClips(FIRST_BALL_CLIPS.spin),
      retro ? [] : loadClips(WRIST_SPIN_FILE),
      retro ? undefined : loadModel(FIRST_BALL_MODELS.playerCap),
      allowCheers ? loadModel(FIRST_BALL_GROUND.pom).catch(() => undefined) : undefined,
      retro ? undefined : loadOutfieldCards().catch(() => undefined),
      bareMarkings,
    ],
    0,
    98,
  );
  const portraitFill = retro ? undefined : new AmbientLight(0xfff3e7, 0);
  if (portraitFill) scene.add(portraitFill);
  if (venue) scene.add(venue.root);
  if (crowd) scene.add(crowd.mesh);
  const frameStadium = phone && venue ? stadiumView(venue.root, crowd?.mesh) : undefined;
  screen.dataset.venue = venueKey;
  if (conditions) screen.dataset.rope = `${conditions.square}x${conditions.straight}`;
  screen.dataset.lighting = condition;
  screen.dataset.quality = tier;
  screen.dataset.pitchSurface = selectedPitch ?? 'standard';
  const strikerInfo = {
    name: (rosterMode === 'male' ? 'Neel' : 'Avani') + (retro ? ' Joshi' : ''),
    team: 'India',
    color: 0x5baaff,
    accent: 0xffc660,
    trousers: 0x4a91ef,
    ...(!retro && TEAM_KITS.India),
    sponsorFree: village,
    number: 18,
    gender: rosterMode === 'male' ? 'male' : 'female',
  } as const;
  const bowlerInfo = {
    name: (rosterMode === 'female' ? 'Adele' : 'Alex') + (retro ? ' Brannigan' : ''),
    team: 'Australia',
    color: 0xffdc62,
    accent: 0xdeb14a,
    trousers: 0xf7ca53,
    ...(!retro && TEAM_KITS.Australia),
    sponsorFree: village,
    number: 36,
    gender: rosterMode === 'female' ? 'female' : 'male',
  } as const;
  const frustum = new Frustum();
  const projection = new Matrix4();
  const bodyBounds = new Sphere(new Vector3(), 5);
  function cloneBody(gender: LineupPlayer['gender']) {
    const body = asCharacter(clone(bodies[gender]), retro ? 1 : undefined, phone && !retro);
    if (retro && gender === 'female') body.setStature(1.71);
    return body;
  }
  function makeKit(
    root: Character['root'],
    atlas: ReturnType<typeof createJerseyAtlas> | undefined,
    slot: number,
  ) {
    return atlas ? makeJersey(root, atlas, slot, true) : makeRetroJersey(root);
  }
  function playerBody(gender: LineupPlayer['gender']) {
    const player = cloneBody(gender);
    player.root.traverse((part) => {
      part.castShadow = true;
    });
    player.root.visible = false;
    pitchActors.add(player.root);
    return player;
  }

  const walk = jogClips.find(({ name }) => name === 'Walk_Loop');
  const jog = jogClips.find(({ name }) => name === 'Jog_Fwd_Loop');
  const delivery = paceClips.find(({ name }) => name === 'Bowling_Pace_Delivery');
  let session = createPracticeInnings(
    totalOvers,
    bowlerOrder,
    savedMatch?.stage === 'result' ? undefined : savedMatch?.match,
    savedMatch?.attempts,
  );
  let mode = assist.value as PracticeAssist;
  const selectedEnd = () => (returnEnd.value || undefined) as End | undefined;
  const runCommands: RunCommand[] = [];
  const diveCommands: DiveCommand[] = [];
  let activeShot: PracticeShot | undefined;
  let activeBowl: ReturnType<typeof selectBowling> | undefined;
  let strikerHand = selectedHand(session.batting.striker);
  const bowlingProfile = () =>
    matchTeams?.fielding[session.batting.bowler ?? -1]?.bowling ?? undefined;
  const incomingFeed = () => {
    if (userBowls) return;
    const profile = bowlingProfile();
    if (
      tactical &&
      savedMatch?.bowlingSeed !== undefined &&
      profile &&
      feedControl.value === 'mixed'
    )
      return matchFeed(
        savedMatch.bowlingSeed,
        savedMatch.match.innings.length,
        session.attempts,
        session.batting,
        session.rules,
        profile,
        strikerHand,
        assist.value as PracticeAssist,
      );
    return practiceFeed(
      session.attempts,
      session.batting.bowler,
      feedControl.value as PracticeFeed,
      'straight-drive',
      !retro || setup ? strikerHand : 'right',
      profile,
      !retro,
    );
  };
  let activeFeed = incomingFeed();
  const currentBowlerHand = () =>
    bowlingProfile()?.hand ??
    practiceBowlerHand(session.batting.ended ? null : session.batting.bowler);
  let swingError = 0;
  // A live delivery keeps its field if a dive or run request has to resimulate it.
  let activeField: FieldPlan | undefined;
  const locationPreset = specialGround(venueKey);
  const options = (): PracticeOptions => {
    const throwEnd = selectedEnd();
    const rosterBowler = chosen?.fielding[session.batting.bowler ?? 9];
    const style = (activeBowl ?? activeFeed)?.style;
    const stature = playerAppearance(
      setup && rosterBowler ? teamKit(setup.fielding, rosterBowler) : bowlerInfo,
    ).stature;
    const releaseScale = savedMatch
      ? (BOWLING_REACH[style ?? 'pace'] * stature) / (REST_STATURE * (style ? 2.25 : 2.12))
      : undefined;
    const nextBowler = session.batting.bowler ?? 9;
    const keeper = matchTeams && practiceKeeper(matchTeams.fielding, nextBowler);
    const orderedField =
      activeField &&
      matchTeams?.fielding.flatMap((_, id) => {
        if (id === keeper || id === nextBowler) return [];
        const spot = fieldPlanPosition(activeField, id, nextBowler);
        return spot ? [spot] : [];
      });
    return {
      ...(throwEnd && { throwEnd }),
      ...(activeBowl && { bowl: activeBowl }),
      ...(activeFeed && { feed: activeFeed }),
      strikerHand,
      tactical,
      playerPlacement: !retro,
      broadcastField: !retro,
      routineReturns: true,
      innings: session.batting,
      ...(matchTeams && { teams: matchTeams, overs: totalOvers }),
      ...(savedMatch && { rules: session.rules }),
      ...(retro && { contactAssist: RETRO_ASSIST[mode] }),
      ...(selectedPitch && { pitchType: selectedPitch }),
      ...(locationPreset && { profile: locationPreset.profile }),
      ...(conditions && { ground: conditions }),
      running: { automatic: true, commands: runCommands, queueNext: !retro },
      dives: diveCommands,
      ...(orderedField && { manualField: orderedField }),
      ...(releaseScale !== undefined && { releaseScale }),
    };
  };
  let played = practiceDelivery(0, mode, undefined, undefined, options());
  let incomingFrames = played.frames;
  let viewFrames = played.frames;
  let trace = viewFrames.map(({ pos }) => pos);
  const release = played.frames[0];
  if (!walk || !jog || !delivery || !release) throw new Error('Missing pace practice fixture');
  let framingReleaseX = release.pos.x;
  const nonStrikerMark = { x: release.pos.x > 0 ? -1.45 : 1.45, z: NON_STRIKER_MARK };
  const ball = createBallView(ballAsset);
  const camera = createPracticeCamera();
  const indoor = venueKey === 'dome';
  const graphics = retro
    ? createRetroRender(renderer, scene, camera.camera)
    : createBroadcastRender(renderer, scene, camera.camera, condition, tier, quality === 'auto');
  const fps = !retro && query.get('fps') === '1' ? liveFrameRate() : undefined;
  const fpsLabel = fps && document.createElement('span');
  if (fpsLabel) {
    fpsLabel.id = 'live-fps';
    get('#practice-hud').prepend(fpsLabel);
  }
  pitchActors.add(ball.root);
  const attention = attentionClips.find(({ name }) => name === 'Match_Attention');
  if (!attention) throw new Error('Missing match attention clip');
  const celebration = officialClips.find(({ name }) => name === 'Player_Celebration');
  const cheersButton = get<HTMLButtonElement>('#toggle-cheers');
  const cutawaySetting = village ? 'scorerCamera' : 'cheerCamera';
  let cutawayEnabled = preferences[cutawaySetting];
  function showCheerSetting() {
    cheersButton.setAttribute('aria-pressed', String(cutawayEnabled));
    cheersButton.textContent = `${village ? 'Scorer' : 'Cheerleader'} camera ${cutawayEnabled ? 'on' : 'off'}`;
  }
  cheersButton.hidden = village ? !!lesson || reducedMotion : !pom || !celebration;
  showCheerSetting();
  cheersButton.addEventListener('click', () => {
    cutawayEnabled = !cutawayEnabled;
    writePreferences({ ...readPreferences(), [cutawaySetting]: cutawayEnabled });
    showCheerSetting();
  });
  const squads = new Map<TeamName, ReturnType<typeof createCheerSquad>>();
  // These casts use the already loaded opening models. Fit them before play
  // instead of cloning and dressing three rigs in the boundary or wicket frame.
  function prepareSquad(team: TeamName, side: 'batting' | 'fielding') {
    if (!pom || !boots || !celebration || squads.has(team)) return;
    const squad = createCheerSquad(team, side, cloneBody, celebration, pom, boots);
    squads.set(team, squad);
    scene.add(squad.group);
  }
  if (cutawayEnabled && autoNext.checked) {
    prepareSquad(setup?.batting ?? 'India', 'batting');
    prepareSquad(setup?.fielding ?? 'Australia', 'fielding');
  }
  let cheering: TeamName | undefined;
  let lastSquad: { team: string; ball: number } | undefined;
  let showSlate = false;
  const appeal = officialClips.find(({ name }) => name === 'Bowling_Appeal');
  for (const clip of [celebration, appeal]) if (clip) fieldingClips.set(clip.name, clip);
  let playerReactions = createPlayerReactions([...reactionClips, ...officialClips]);
  crowd?.setTeams(
    setup ? TEAM_KITS[setup.batting].color : strikerInfo.color,
    setup ? TEAM_KITS[setup.fielding].color : bowlerInfo.color,
  );
  const partner = {
    ...strikerInfo,
    name: retro ? 'Sam Dev' : 'Sam',
    number: 7,
    gender: rosterMode === 'mixed' ? ('male' as const) : strikerInfo.gender,
  };
  const batters =
    setup && chosen
      ? chosen.batting.map((player) => teamKit(setup.batting, player))
      : [
          strikerInfo,
          partner,
          ...['Shah', 'Singh', 'Rao', 'Kumar', 'Patel', 'Nair', 'Jain', 'Das', 'Basu'].map(
            (name, index) => {
              const gender = index % 2 === 0 ? strikerInfo.gender : partner.gender;
              return {
                ...strikerInfo,
                name: retro ? name : t20Player('India', gender, index + 2)!.name,
                number: index + 22,
                gender,
              };
            },
          ),
        ];
  const atlas = retro ? undefined : createJerseyAtlas(3);
  const genders = [
    ...new Set<LineupPlayer['gender']>([
      ...batters.map(({ gender }) => gender),
      bowlerInfo.gender,
      ...(chosen?.fielding.map(({ gender }) => gender) ?? []),
    ]),
  ];
  const battingActors = genders.map((gender) => {
    const striker = playerBody(gender);
    equipBatter(striker, helmet, pads);
    const stroke = createBatterStroke(
      striker,
      bat.clone(true),
      retro ? strikeClips.flat() : [...strikeClips.flat(), ...runningClips],
      'right',
      release.pos,
      !retro,
    );
    stroke.bat.visible = false;
    pitchActors.add(stroke.bat);
    const runners = ([0, 1] as const).map((slot) => {
      const player = playerBody(gender);
      equipBatter(player, helmet, pads);
      return {
        character: player,
        motion: createRunningBatter(
          player,
          bat.clone(true),
          runningClips,
          slot,
          fieldingClips.get('Idle_Loop'),
          !retro,
        ),
        dress: makeKit(player.root, atlas, slot),
      };
    });
    return {
      gender,
      striker,
      stroke,
      runners,
      focus: !retro && !reducedMotion ? ballFocus(striker.root) : undefined,
      dress: makeKit(striker.root, atlas, 0),
    };
  });
  const alternates = [
    ...strikeClips.flat().filter((take) => take.name.endsWith('_Alt')),
    ...wristSpin,
  ];
  const bowlingActors = genders.map((gender) => {
    const player = playerBody(gender);
    return {
      gender,
      player,
      motion: createPaceBowler(
        player,
        jog,
        delivery,
        release.pos,
        walk,
        attention,
        1.2,
        retro ? undefined : fieldingClips.get('Idle_Loop'),
        alternates,
      ),
      dress: makeKit(player.root, atlas, 2),
      cap: playerCap && fitPlayerCap(player, playerCap),
    };
  });
  const background = betweenBallLoader(
    () => !Number.isFinite(liveAt) && !replay && !bowlingControls?.timing,
  );
  let installFaces: (() => void) | undefined;
  let portraitsRequested = false;
  let preparedBatter = -1;
  const motion = retro
    ? undefined
    : deferredMotion(
        async () => (await background.load(CLUB_MOTION)).animations,
        [
          delivery,
          jog,
          walk,
          ...spinClips,
          ...runningClips,
          ...officialClips,
          ...strikeClips.flat(),
          ...fieldingClips.values(),
        ],
      );
  const bowlingClips = new Map(
    [delivery, ...spinClips, ...jogClips].map((clip) => [clip.name, clip]),
  );
  const fieldIds = Array.from({ length: 11 }, (_, id) => id);
  const fieldAtlas = retro ? undefined : createJerseyAtlas(fieldIds.length);
  const kits =
    setup && chosen
      ? chosen.fielding.map((player) => teamKit(setup.fielding, player))
      : fieldIds.map((id) =>
          id === (bowlerOrder?.[0] ?? 9)
            ? bowlerInfo
            : {
                ...bowlerInfo,
                number: id + 1,
                name: id === played.field.keeper ? 'Keeper' : '',
                gender:
                  rosterMode === 'mixed' && id % 2 === 0 ? ('female' as const) : bowlerInfo.gender,
              },
        );
  fieldAtlas?.write(kits);
  const matchVoices = await voiceIndex;
  const nextCall = leadCommentary();
  const commentary = retro
    ? createCommentary(1, retroLines)
    : createCommentary(1, broadcastLines(matchVoices), 90);
  const matchVoice = (word: string) => transitionVoice(matchVoices, word);
  const regularKeeper = matchTeams
    ? matchTeams.fielding.findIndex(({ keeper }) => keeper)
    : played.field.keeper;
  const replacementKeeper = matchTeams?.fielding[regularKeeper]?.bowling
    ? practiceKeeper(matchTeams.fielding, regularKeeper)
    : -1;
  const field = fieldIds.map((id, index) => {
    const kit = kits[index] ?? bowlerInfo;
    const keeper = id === played.field.keeper;
    const character = cloneBody(kit.gender);
    const bowls = bowlerOrder?.includes(id) ?? id >= 6;
    const standardStature = kit.gender === 'female' ? 1.71 : 1.83;
    const standard = retro || (!savedMatch && (keeper || bowls));
    const stature = standard ? standardStature : fitOutfieldBody(character, kit);
    if (standard) character.setStature(stature);
    const wearsCap =
      playerCap && (savedMatch || !keeper) && fitPlayerCap(character, playerCap)(kit);
    const keepingGear: Object3D[] = [];
    if (id === regularKeeper || id === replacementKeeper) {
      for (const name of ['glove_l', 'glove_r'] as const) {
        const glove = keeperGloves?.getObjectByName(name)?.clone(true);
        if (glove) {
          attach(character, name, glove);
          keepingGear.push(glove);
        }
      }
      for (const name of ['pad_l', 'pad_r'] as const) {
        const pad = pads?.getObjectByName(`keeper_${name}`)?.clone(true);
        if (pad) {
          attach(character, name, pad);
          keepingGear.push(pad);
        }
      }
    }
    makeKit(character.root, fieldAtlas, index)({ ...kit, wearsCap: Boolean(wearsCap) });
    const impostor = cards && createOutfieldImpostor(cards, kit, stature);
    pitchActors.add(character.root);
    if (impostor) pitchActors.add(impostor.sprite);
    return {
      id,
      character,
      actor: createFielder(character, fieldingClips, keeper, !retro, id),
      focus: !retro && !reducedMotion ? ballFocus(character.root) : undefined,
      impostor,
      keepingGear,
    };
  });
  const fieldPoses: (number | undefined)[] = [];
  const pitch = new Vector3(0, 0, PITCH.length - PITCH.poppingCrease);
  const officialAtlas = retro ? undefined : createJerseyAtlas(2);
  const officialMotion = new Map(fieldingClips);
  for (const clip of officialClips) officialMotion.set(clip.name, clip);
  for (const clip of attentionClips) officialMotion.set(clip.name, clip);
  const officials = (['bowler', 'square'] as const).map((station, index) => {
    const kit = umpireKit(station);
    const character = cloneBody(kit.gender);
    makeKit(character.root, officialAtlas, index)(kit);
    attach(character, 'helmet', hats.clone(true));
    pitchActors.add(character.root);
    return {
      ...createUmpire(character, officialMotion, station, retro ? undefined : 'Umpire_Attention'),
      setLod: character.setLod,
      blinking: false,
    };
  });
  const creasePlayers = [
    ...battingActors.flatMap(({ striker, runners }) => [
      striker,
      ...runners.map((r) => r.character),
    ]),
    ...bowlingActors.map(({ player }) => player),
  ];
  const onField = [
    ...creasePlayers.map((player) => player.root),
    ...field.map(({ character }) => character.root),
    ...officials.map(({ root }) => root),
  ];
  // Distant fielders are drawn as cards, which keep a shadow too.
  const cardFor = new Map(
    field.map(({ character, impostor }) => [character.root, impostor?.sprite]),
  );
  const contactShadows = retro
    ? undefined
    : createContactShadows(
        onField.map((root) => ({ root, standIn: cardFor.get(root) })),
        condition === 'night' ? 0.34 : 0.48,
      );
  if (contactShadows) scene.add(contactShadows.mesh);
  const trackBounds = retro ? undefined : trackPlayerBounds(onField);
  const quietBlinks = retro || reducedMotion ? undefined : createMatchBlinks(onField);
  const drawBoots =
    boots &&
    createPracticeBoots(
      boots,
      pitchActors,
      onField,
      // The body still casts its silhouette under all four lights. The boot batch spans the field.
      !phone || condition !== 'night',
    );
  // Three calls this after updating world transforms but before culling.
  // Reuse the same bone matrices for bounds, boots and shadows at either end.
  scene.onBeforeRender = (_renderer, _scene, lens) => {
    frameStadium?.(lens);
    if (pitchActors.visible) {
      trackBounds?.(true);
      drawBoots?.(true);
    }
    contactShadows?.update(true);
  };
  const officialFocus = new Vector3();
  function lineup(
    mirroredBowler = false,
    ids: Pick<typeof session.batting, 'striker' | 'nonStriker' | 'bowler'> = session.batting,
  ) {
    playerReactions.clear();
    const { striker, nonStriker, bowler } = ids;
    const hand = selectedHand(striker);
    const first = batters[striker] ?? strikerInfo;
    const second = batters[nonStriker] ?? partner;
    const currentBowler = kits[bowler ?? 9] ?? bowlerInfo;
    const batter = battingActors.find(({ gender }) => gender === first.gender);
    const runner = battingActors.find(({ gender }) => gender === second.gender);
    const bowling = bowlingActors.find(({ gender }) => gender === currentBowler.gender);
    const front = batter?.runners[0];
    const back = runner?.runners[1];
    if (!batter || !bowling || !front || !back) throw new Error('Missing practice lineup');
    atlas?.write([first, second, currentBowler]);
    for (const actor of battingActors) {
      actor.striker.root.visible = false;
      actor.stroke.bat.visible = false;
      for (const { motion } of actor.runners) motion.root.visible = false;
    }
    for (const actor of bowlingActors) actor.player.root.visible = false;
    if (savedMatch && !retro) {
      fitOutfieldBody(batter.striker, first);
      fitOutfieldBody(front.character, first);
      fitOutfieldBody(back.character, second);
      fitOutfieldBody(bowling.player, currentBowler);
      if (mirroredBowler) bowling.player.root.scale.x *= -1;
    }
    batter.stroke.setHand(hand);
    if (savedMatch) batter.stroke.setGuardPhase(((first.number * 7) % 11) / 11);
    front.motion.setHand(hand);
    back.motion.setHand(selectedHand(nonStriker));
    const strikerKit = {
      ...first,
      wearsHelmet: true,
      wearsBattingGloves: true,
      mirrored: hand === 'left',
    };
    batter.dress(strikerKit);
    front.dress(strikerKit);
    back.dress({
      ...second,
      wearsHelmet: true,
      wearsBattingGloves: true,
      mirrored: selectedHand(nonStriker) === 'left',
    });
    const wearsCap = bowling.cap?.(currentBowler) ?? false;
    bowling.dress({ ...currentBowler, mirrored: mirroredBowler, wearsCap });
    onStrike.textContent = `${first.name} · ${hand === 'right' ? 'RHB' : 'LHB'}`;
    screen.dataset.striker = String(striker);
    screen.dataset.batterHand = hand;
    return {
      ids: { striker, nonStriker, bowler },
      mirroredBowler,
      striker: batter.stroke,
      striking: batter.striker,
      focus: batter.focus,
      strikerManner: playerAppearance(first),
      partnerManner: playerAppearance(second),
      bowler: bowling.motion,
      bowling: bowling.player,
      front: front.motion,
      back: back.motion,
      names: {
        striker: first.name,
        nonStriker: second.name,
        bowler: currentBowler.name || 'the bowler',
      },
    };
  }
  const fieldManners = kits.map(playerAppearance);
  let actors = lineup();
  let resetActors: typeof actors | undefined;
  let activeEnd = session.end;
  screen.dataset.bowlingEnd = String(activeEnd);
  screen.dataset.legal = String(session.batting.legalBalls);
  screen.dataset.attempts = String(session.attempts);
  let signals: UmpireSignal[] = [];
  let deadAt = 0;
  let resultAt = 0;
  let stumpsAt = Infinity;
  let celebrateAt = Infinity;
  let milestone = 0;
  let appealing = false;
  let boundaryAt = Infinity;
  let keepLiveView = false;
  let responseAt = Infinity;
  let boundaryResponse = false;
  let reactionFace: { root: Character['root']; name: string } | undefined;
  let changeBeat = 0,
    walkRate = 1;
  let presentation: { timer: number; finish?: () => void } | undefined;
  let openingFrame = 0;
  let wicket = played.result.wicketBroken;
  let firstBounce: (typeof played.frames)[number] | undefined;
  let coverage: ReturnType<typeof liveCoverage>;
  let fanPlay: ReturnType<typeof standCatch>;
  let fans: ReturnType<typeof createStandFans> | undefined;
  let batterPass: number | undefined;
  let bowlerFieldAt = Infinity;
  const broadcastBalls: BroadcastBall[] = savedMatch ? (savedMatch.broadcastBalls ??= []) : [];
  const inningsNumber = () => savedMatch?.match.innings.indexOf(session.batting) ?? 0;
  const provisionalOutcome = () =>
    savedMatch ? onFieldOutcome(played.result) : played.result.outcome;
  let review:
    | {
        evidence: LbwEvidence;
        outcome: BallOutcome;
        side: 'batting' | 'fielding';
      }
    | undefined;
  const planField = () => {
    screen.dataset.fielders = String(played.field.track.size);
    batterPass =
      played.result.batterHit ??
      played.frames.find(({ pos }) => pos.z >= PITCH.length - PITCH.poppingCrease)?.time;
    wicket = played.result.wicketBroken ?? returnedWicket(played.field.wicket);
    firstBounce = played.frames.find(({ bounces }) => bounces > 0);
    coverage = liveCoverage(played, !retro);
    fanPlay =
      crowd && !reducedMotion && played.result.outcome.boundary === 6
        ? standCatch(coverage.tail, crowd.positions, activeEnd === 1)
        : undefined;
    if (fanPlay && coverage.rope !== undefined) {
      // Ease the flight down after the rope so the outfield view always shows the six.
      const rope = coverage.rope;
      const flight = fanPlay.from.time - rope;
      const slow = Math.max(0.9 / flight, 1);
      coverage.hold = flight * slow + CATCH_DURATION;
      coverage.tail = coverage.tail.map((frame) => ({
        ...frame,
        time: rope + (frame.time - rope) * slow,
      }));
      fans ??= createStandFans(pitchActors, fieldingClips, (index, gender) => {
        const fan = cloneBody(gender);
        const team = setup?.batting ?? 'India';
        const kit = TEAM_KITS[team];
        makeKit(
          fan.root,
          officialAtlas,
          0,
        )({
          ...kit,
          team,
          name: '',
          gender,
          number: 51 + index,
          trousers: 0x2e394e,
          color: index === 0 ? kit.color : index === 1 ? 0xe74938 : 0x139883,
        });
        return fan;
      });
    }
    viewFrames = coverage.tail.length ? [...played.frames, ...coverage.tail] : played.frames;
    trace = viewFrames.map(({ pos }) => pos);
    deadAt = Math.max(played.fieldReturn?.dead ?? played.frames.at(-1)?.time ?? 0, wicket?.t ?? 0);
    resultAt = played.fieldReturn ? played.fieldReturn.end + 0.2 : deadAt;
    const returnEnd = played.field.wicket?.end;
    const outcome = provisionalOutcome();
    const ruling = session.preview(outcome);
    // The on-field call usually begins just 120 ms after a bowled wicket.
    // Give the bails time to fall before cutting to the official.
    stumpsAt =
      matchBroadcast && !reducedMotion && ruling.wicket === 'bowled'
        ? (played.result.wicketBroken?.t ?? Infinity)
        : Infinity;
    if (Number.isFinite(stumpsAt))
      coverage.hold = Math.max(coverage.hold, stumpsAt + 0.6 - resultAt);
    signals = umpireSignals(
      ruling.noBallForBouncers ? { ...outcome, illegal: 'no-ball' } : outcome,
      {
        dead: resultAt + coverage.hold,
        freeHit: ruling.wasFreeHit,
        ...(returnEnd && { returnEnd }),
      },
    );
    wideBoundary =
      outcome.illegal === 'wide' && outcome.boundary && !ruling.noBallForBouncers
        ? wideBoundaryLabel(ruling.runs)
        : '';
    const { bowler, legalBalls, batters, striker } = session.batting;
    const innings = inningsNumber();
    const highlightAt = Math.max(resultAt + coverage.hold, ...signals.map(({ end }) => end));
    const showHighlights = !retro && !reducedMotion;
    appealing = matchBroadcast && credibleAppeal(played.result.lbw, ruling);
    milestone =
      !retro && (savedMatch || quickPlay)
        ? battingMilestone(outcome, ruling, batters[striker]?.runs ?? 0)
        : 0;
    celebrateAt =
      showHighlights && ruling.wicket && (savedMatch || quickPlay) ? highlightAt : Infinity;
    boundaryAt =
      showHighlights &&
      (milestone || boundaryMilestone(outcome, ruling, batters[striker]?.runs ?? 0))
        ? highlightAt
        : Infinity;
    keepLiveView =
      !retro &&
      Boolean(outcome.boundary || ruling.wicket) &&
      !Number.isFinite(Math.min(celebrateAt, boundaryAt));
    const { field: fieldTrace, result } = played;
    const dismissal = result.outcome.dismissal;
    // A normal match response stays inside the existing live coverage. Never
    // infer a wicket from the appeal or from a catch on a free hit.
    boundaryResponse = !!milestone || (!!outcome.boundary && !ruling.wicket);
    responseAt = Math.min(celebrateAt, boundaryAt);
    if (keepLiveView && matchBroadcast && showHighlights && playerReactions.tracked) {
      responseAt = boundaryResponse
        ? resultAt
        : dismissal?.kind === 'caught' || dismissal?.kind === 'bowled'
          ? resultAt + 0.34
          : (signals.find((s) => s.signal === 'out')?.start ?? Infinity);
    }
    const keeperCatch = dismissal?.kind === 'caught' && dismissal.fielder === fieldTrace.keeper;
    const bowlingTrack = fieldTrace.track.get(fieldTrace.bowler);
    const firstMove =
      bowlingTrack && (bowlingTrack.keys.at(-1)?.distance ?? 0) >= 0.35
        ? bowlingTrack.keys.find(({ speed }) => speed > 0.12)?.time
        : undefined;
    // A dead take still has a starting field layout, but there is no fielding run.
    bowlerFieldAt =
      result.play && !keeperCatch
        ? Math.min(firstMove ?? Infinity, (bowlingTrack?.events[0]?.time ?? Infinity) - 0.35)
        : Infinity;
    if (renderStats) screen.dataset.deliveryEnding = result.ending;
    for (const { id, actor, keepingGear, character } of field) {
      const bowler = id === fieldTrace.bowler;
      const keeping = id === fieldTrace.keeper;
      showKeepingGear(character.root, keepingGear, keeping);
      actor.plan(bowler && !Number.isFinite(bowlerFieldAt) ? undefined : fieldTrace.track.get(id), {
        bowler,
        keeping,
        batterDeflection: bowler && Boolean(result.lbw && result.play),
      });
    }
  };
  planField();

  const position = new Vector3();
  const resetBowlerMark = new Vector3();
  const socket = new Vector3();
  const axis = new Vector3();
  const turn = new Quaternion();
  const orientation = new Quaternion();
  const halfTurn = new Quaternion(0, 1, 0, 0);
  const before = new Vector3();
  const projected = new Vector3();

  let soundCaptionUntil = 0;
  function captionSound(text: string, time = 0) {
    soundCaption.textContent = text;
    soundCaptionUntil = time + 1.1;
  }
  let liveAt = Number.NaN;
  let inputAt = Number.NaN;
  let lastFlightFrameAt = 0;
  let lastShotWindow = 0;
  const windows = new Map<StrokeId, ReturnType<typeof practiceWindow>>();
  let advanceWindow: ReturnType<typeof practiceWindow> | undefined;
  let bounceAt = 0;
  let showsHint = false;
  let earlyLate = 0;
  let deadSince = Number.NaN;
  let resetAt = 0;
  let lastWalk: number | undefined;
  let resetFrame = 0;
  let flightFrame = 0;
  let pausedAt = 0;
  let awaitingStart = !retro;
  let wasResetting = false;
  let stopPendingContact: (() => void) | undefined;
  let choice = false;
  let queuedShot:
    | { shot: PlayerShot; keyAt: number | undefined; touch: boolean; playAt: number }
    | undefined;
  let previousKeyAt: number | undefined;
  let keyLockAt = -Infinity;
  let tooLate = false;
  let broken = false;
  let pathIndex = 0;
  let lastFlight = 0;
  let bowlingTiming = '';
  let replay:
    | {
        record: ReturnType<typeof recordReplay>;
        original: typeof played;
        shownAt: number;
        shownWalk: number | undefined;
        shownSpin: Quaternion;
        restoreResult: boolean;
        elapsed: number;
        frame: number;
        tick: number;
      }
    | undefined;
  const bowlingControls = userBowls
    ? bindBowlingControls(
        canvas,
        camera.camera,
        pitchActors,
        get('#bowling'),
        currentBowlerHand,
        () => selectedHand(session.batting.ended ? 0 : session.batting.striker),
        (configuration) => {
          if (replay) return;
          const input = performance.now();
          if (configuration && !session.batting.ended) prepareDelivery(configuration);
          draw(-actors.bowler.approachTime);
          screen.dataset.aimResponse = (performance.now() - input).toFixed(1);
        },
        startDelivery,
        !retro,
        touchBowling,
        () => (presentation || replay ? undefined : (assist.value as PracticeAssist)),
      )
    : null;

  function announce(
    ruling: BallSummary,
    inningsRuns: number,
    inningsWickets: number,
    legalAfter = session.batting.legalBalls,
  ) {
    const event = played.result.outcome;
    const batter =
      event.dismissal?.batter === 'non-striker' ? actors.names.nonStriker : actors.names.striker;
    const at = performance.now() / 1000;
    commentary.enqueue(
      commentaryIntent(
        {
          ball: commentaryBall,
          at,
          batter,
          bowler: actors.names.bowler,
          score: [inningsRuns, inningsWickets],
          ...(!retro &&
            session.batting.target !== null && {
              chase: {
                needed: Math.max(0, session.batting.target - inningsRuns),
                balls: session.batting.ended
                  ? 0
                  : Math.max(0, totalOvers * session.rules.ballsPerOver - legalAfter),
              },
            }),
        },
        ruling,
        event.boundary,
        ruling.noBallForBouncers ? 'no-ball' : event.illegal,
      ),
    );
    writeCaption();
  }

  function chaseReaction(ruling: BallSummary, score: number) {
    if (reactedToChase || retro || session.batting.target === null || ruling.wicket) return;
    reactedToChase = true;
    const won = score >= session.batting.target;
    if (!won && (pressure <= 0.4 || !ruling.legal)) return;
    const call = won ? 'WIN' : ruling.runs ? 'RUN' : 'DOT';
    if (!reducedMotion) crowd?.react(performance.now() / 1000, call, pressure);
    audio.reaction(crowdResponse(call, pressure).peak, call === 'DOT' ? -crowdBias : crowdBias);
  }

  function writeCaption() {
    if (presentation) return;
    const line = commentary.advance(performance.now() / 1000);
    if (!line) return;
    caption.textContent = line.caption;
    if (retro) {
      const played = audio.speakCue(line.id);
      if (renderStats && played) caption.dataset.voicePlayed = line.id;
      return;
    }
    const call = nextCall(line.event);
    if (call && !line.event.wideBoundary)
      caption.textContent = call.text + chaseCaption(line.event.chase);
    const voice = call && { role: call.voice, clips: [call] };
    if (voice) {
      if (renderStats) caption.dataset.voice = voice.role;
      void audio.speak(`${import.meta.env.BASE_URL}assets/audio/`, voice.clips).then((played) => {
        if (played && renderStats) caption.dataset.voicePlayed = voice.role;
      });
    }
  }

  // Keep rig queries and aim rays in the sim frame. Turn the playing actors and
  // bowler-end camera together for the alternate end of the physical ground.
  function turnCamera() {
    const view = camera.camera;
    view.position.x *= -1;
    view.position.z = PITCH.length - view.position.z;
    view.quaternion.premultiply(halfTurn);
    view.updateMatrixWorld();
  }

  function draw(time: number, walkTime?: number, replayView?: BroadcastView) {
    const { result } = played;
    // Read the viewport before writing any running controls or umpire cues.
    const width = canvas.clientWidth;
    const height = canvas.clientHeight;
    playerReactions.clear();
    const frames = viewFrames;
    const { rope, take, hold } = coverage;
    // The last ball remains replayable. Dress the incoming pair only once, at
    // the physical ends seen by this camera until the over actually changes ends.
    const between = retro ? undefined : walkTime;
    lastWalk = between;
    const squad =
      cheering && cutawayEnabled && between !== undefined && between < 1.15
        ? squads.get(cheering)
        : undefined;
    // Ground the incoming pair once. During the cutaway the pitch is hidden,
    // and every walk clip samples absolute time on the first frame back.
    const holdPitch = squad && resetActors;
    if (between !== undefined && !resetActors) {
      const { striker, nonStriker } = session.batting;
      const swap = session.end !== activeEnd;
      resetActors = lineup(actors.mirroredBowler, {
        striker: swap ? nonStriker : striker,
        nonStriker: swap ? striker : nonStriker,
        bowler: actors.ids.bowler,
      });
    } else if (between === undefined && resetActors) {
      actors = lineup(actors.mirroredBowler, actors.ids);
      resetActors = undefined;
    }
    const {
      striker,
      striking,
      bowler,
      bowling,
      front,
      back,
      focus: strikerFocus,
    } = resetActors ?? actors;
    const live = Number.isFinite(liveAt);
    const settled = time >= deadAt;
    const sampled = retro
      ? retroPose(time, result.contact?.impact ? result.contact.time : 0)
      : time;
    const landingProgress = Math.min(
      1,
      Math.max(0, (time + bowler.approachTime) / (bounceAt + bowler.approachTime)),
    );
    markings.showLanding(
      !replayView &&
        showsHint &&
        walkTime === undefined &&
        (userBowls
          ? live && time <= bounceAt + 0.16
          : time < bounceAt && (!result.contact?.impact || time < result.contact.time)),
      userBowls
        ? (bowlingControls?.markerScale ?? 1) * 0.91 * (1 - 0.52 * landingProgress)
        : touchBatting
          ? 1.25
          : 1,
    );
    if (between === undefined)
      bowler.sample(sampled, socket, undefined, time < 0 && !live && !replayView, !retro);
    strikerFocus?.restore();
    if (!holdPitch) striker.sample(sampled, between);
    const runs = between === undefined ? played.field.running : [];
    const strikerRunning = !holdPitch && front.sample(between ?? sampled, runs, undefined, settled);
    if (!holdPitch) back.sample(between ?? sampled, runs, nonStrikerMark, settled);
    striking.root.visible = !strikerRunning;
    striker.bat.visible = !strikerRunning;
    const runningFrame = runFrameAt(played.field.running, time);
    const running = runningFrame.current;
    runningView.toggleAttribute('hidden', !live || settled || Boolean(replayView) || !running);
    if (!runningView.hidden && running) {
      const { next } = runningFrame;
      const status = running.returning
        ? 'Turning back'
        : running.active
          ? 'Running'
          : running.batters.every(({ home }) => home)
            ? 'Both grounded'
            : 'Out of the crease';
      if (runningState.textContent !== status) runningState.textContent = status;
      const share = next ? (time - running.time) / (next.time - running.time) : 0;
      runnerMarkers.forEach((marker, index) => {
        const runner = running.batters[index];
        if (!runner) return;
        const { z, home } = runner;
        const position = z + ((next?.batters[index]?.z ?? z) - z) * share;
        const at = home ? CREASE[runner.goal] : position;
        const progress = (at - CREASE.bowler) / (CREASE.striker - CREASE.bowler);
        marker.toggleAttribute('data-grounded', home);
        marker.style.setProperty(
          '--crease-progress',
          `${100 * Math.max(0, Math.min(1, progress))}%`,
        );
      });
    }
    const canRun = !settled && !!running?.available;
    if (!userBowls && live && (canRun || !runAction.hidden || !stopAction.hidden)) {
      runAction.hidden = !canRun;
      runAction.disabled = Boolean(running?.returning || running?.queued);
      const runLabel = touchBatting
        ? running?.active
          ? 'Next run'
          : 'Run'
        : retro
          ? running?.active
            ? 'Stop at next crease'
            : `Run ${runKey}`
          : `${running?.active ? 'Next run' : 'Run'} · ${runKey}`;
      if (runAction.textContent !== runLabel) runAction.textContent = runLabel;
      stopAction.hidden = retro || !canRun || !running?.active;
      stopAction.disabled = running?.returning ?? false;
      holdAction.hidden = !canRun;
      holdAction.disabled = running?.returning ?? false;
      const holdLabel = running?.active ? 'Turn back' : 'Hold';
      const holdHint = touchBatting ? holdLabel : `${holdLabel}${retro ? ' ' : ' · '}${holdKey}`;
      if (holdAction.textContent !== holdHint) holdAction.textContent = holdHint;
      runRisk.hidden = !canRun;
      if (canRun && running) {
        const latest = runCommands.at(-1);
        const holding = latest && latest.time <= time && latest.action !== 'run';
        const { text, risk } = runAdvice(running, Boolean(holding), retro);
        if (runRisk.textContent !== text) {
          runRisk.textContent = text;
          if (!retro) runRisk.dataset.risk = risk ?? 'called';
        }
      }
    }
    if (time < 0) {
      position.copy(socket);
      orientation.identity();
    } else {
      if (live && speedReadout.hidden) {
        speedReadout.value = `${Math.round(result.kmh)} km/h`;
        speedReadout.hidden = false;
      }
      if (time < lastFlight) pathIndex = 0;
      while (pathIndex + 1 < frames.length && (frames[pathIndex + 1]?.time ?? Infinity) <= time)
        pathIndex++;
      const previous = frames[pathIndex] ?? release;
      const following = frames[pathIndex + 1];
      if (!previous) throw new Error('Missing current ball frame');
      position.set(previous.pos.x, previous.pos.y, previous.pos.z);
      if (following && following.time > previous.time) {
        const f = (time - previous.time) / (following.time - previous.time);
        position.x += (following.pos.x - previous.pos.x) * f;
        position.y += (following.pos.y - previous.pos.y) * f;
        position.z += (following.pos.z - previous.pos.z) * f;
      }
      axis.set(previous.spin.x, previous.spin.y, previous.spin.z);
      const step = Math.max(0, time - lastFlight);
      const spin = axis.length();
      if (spin > 0 && step > 0)
        orientation.premultiply(turn.setFromAxisAngle(axis.normalize(), spin * step)).normalize();
    }
    const tracking = time > 0 && !settled && between === undefined;
    if (tracking && !strikerRunning) strikerFocus?.follow(position, time);
    let heldBy: (typeof field)[number] | undefined;
    let touchAt = -Infinity;
    const handover = Math.max(bowler.followThrough, bowlerFieldAt);
    for (const player of field) {
      if (holdPitch) break;
      const { id, actor, character, impostor } = player;
      player.focus?.restore();
      if (impostor) impostor.sprite.visible = false;
      const track = played.field.track.get(id);
      const isBowler = id === played.field.bowler;
      const active = !!track && (!isBowler || (walkTime === undefined && time >= handover));
      character.root.visible = active;
      if (isBowler) {
        bowling.root.visible = !active;
        if (walkTime !== undefined)
          bowler.walkBack(retro ? retroPose(walkTime) : walkTime, resetBowlerMark);
        if (renderStats) screen.dataset.bowlerFielding = String(active);
      }
      if (!active) continue;
      fieldPoses[id] = actor.sample(
        between === undefined
          ? sampled
          : between - RESULT_BEAT - RESET_WALK - actors.bowler.approachTime,
        time < 0 || between !== undefined ? pitch : position,
        isBowler ? bowler.followPosition : undefined,
        handover,
        phone && !retro && !isBowler && !track?.events.length,
      );
      if (tracking && player.focus) {
        const range =
          id === played.field.keeper ? 0 : character.root.position.distanceToSquared(position);
        if (range < 144) {
          actor.showPose();
          player.focus.follow(position, time, Math.min(1, (144 - range) / 63));
        }
      }
      if (isBowler) {
        resetBowlerMark.copy(character.root.position);
        if (renderStats) {
          screen.dataset.bowlerStride = String(fieldPoses[id] ?? 0);
          screen.dataset.bowlerFieldTravel = Math.hypot(
            character.root.position.x - bowler.followPosition.x,
            character.root.position.z - bowler.followPosition.z,
          ).toFixed(3);
        }
      }
      if (between !== undefined) continue;
      for (const event of track?.events ?? []) {
        if (event.time > time || event.time <= touchAt) continue;
        touchAt = event.time;
        heldBy = event.kind === 'release' ? undefined : player;
      }
    }
    quietBlinks?.(
      between ?? (live && !replayView ? time + bowler.approachTime : undefined),
      between === undefined ? bowler.approachTime - 0.35 : RESULT_BEAT + RESET_WALK,
      session.attempts,
      between !== undefined,
    );
    const reaction =
      !live || replayView || walkTime !== undefined
        ? undefined
        : time >= celebrateAt
          ? celebration
          : !reducedMotion &&
              appealing &&
              result.lbw &&
              (!result.play || !Number.isFinite(bowlerFieldAt)) &&
              time >= result.lbw.time &&
              time < resultAt + 0.34
            ? appeal
            : undefined;
    const reactionTime = time - (reaction === celebration ? celebrateAt : (result.lbw?.time ?? 0));
    const reactionPlayer =
      reaction &&
      field.find(
        ({ id, character }) =>
          id ===
            (reaction === celebration
              ? (result.outcome.dismissal?.fielder ?? played.field.bowler)
              : played.field.bowler) && character.root.visible,
      );
    if (reaction && reaction !== celebration) {
      if (playerReactions.tracked) {
        for (const id of [played.field.bowler, played.field.keeper]) {
          const keeper = id === played.field.keeper;
          const root = keeper
            ? field[id]?.character.root
            : (reactionPlayer?.character.root ?? bowling.root);
          const manner = fieldManners[id];
          if (
            !root ||
            !manner ||
            (keeper && (heldBy?.id === id || played.field.track.get(id)?.events.length))
          )
            continue;
          playerReactions.sample(root, manner, 'fielder', false, reactionTime, false, {
            keeper,
            appeal: true,
          });
          fieldPoses[id] = undefined;
        }
      } else if (reactionPlayer) {
        reactionPlayer.actor.react(reaction.name, reactionTime);
        fieldPoses[reactionPlayer.id] = undefined;
      } else bowler.react(reaction, reactionTime);
    }
    const emotionalBeat =
      live && !replayView && walkTime === undefined && time >= Math.min(celebrateAt, boundaryAt);
    if (skipReaction.hidden === emotionalBeat) skipReaction.hidden = !emotionalBeat;
    const isBoundary = boundaryResponse;
    const hero = strikerRunning ? front.root : striking.root;
    let leadTake: string | undefined;
    if (live && !replayView && walkTime === undefined && time >= responseAt) {
      const elapsed = time - responseAt;
      const big = !!milestone || !isBoundary || result.outcome.boundary === 6;
      const partnerOut = result.outcome.dismissal?.batter === 'non-striker';
      const batterResponse = playerReactions.sample(
        hero,
        actors.strikerManner,
        isBoundary ? 'scorer' : partnerOut ? 'partner' : 'dismissed',
        isBoundary,
        elapsed,
        big,
        { acknowledge: !!milestone, ...(!strikerRunning && { bat: striker.bat }) },
      );
      playerReactions.sample(
        back.root,
        actors.partnerManner,
        partnerOut ? 'dismissed' : 'partner',
        isBoundary,
        elapsed,
        big,
      );
      const leadId = result.outcome.dismissal?.fielder ?? played.field.bowler;
      const lead =
        field.find(({ id, character }) => id === leadId && character.root.visible)?.character
          .root ?? bowling.root;
      for (const id of new Set([leadId, played.field.keeper, played.field.bowler])) {
        const person =
          id === leadId
            ? lead
            : id === played.field.bowler && bowling.root.visible
              ? bowling.root
              : field[id]?.character.root;
        const manner = fieldManners[id];
        if (person && manner) {
          const takeName = playerReactions.sample(
            person,
            manner,
            'fielder',
            !isBoundary,
            elapsed,
            big,
            { keeper: id === played.field.keeper },
          );
          if (takeName) fieldPoses[id] = undefined;
          if (id === leadId && emotionalBeat) leadTake = isBoundary ? batterResponse : takeName;
        }
      }
    }
    if (emotionalBeat) screen.dataset.teamReaction = isBoundary ? 'boundary' : 'wicket';
    else if (screen.hasAttribute('data-team-reaction')) delete screen.dataset.teamReaction;
    const ballInHand = (rope === undefined || time < rope) && heldBy?.actor.heldBall(position);
    if (ballInHand) orientation.identity();
    if (renderStats) {
      const keeper = field[played.field.keeper]?.character.root;
      screen.dataset.keeper = String(played.field.keeper);
      if (keeper?.visible) {
        const fielder = field.find(({ id }) => id === played.field.bowler)?.character.root;
        const currentBowler = fielder?.visible ? fielder : bowling.root;
        screen.dataset.bowlerKeeperGap = Math.hypot(
          currentBowler.position.x - keeper.position.x,
          currentBowler.position.z - keeper.position.z,
        ).toFixed(3);
      }
      screen.dataset.keeperHolding = String(
        Boolean(ballInHand && heldBy?.id === played.field.keeper),
      );
      if (screen.dataset.bowlerFielding !== 'true') delete screen.dataset.bowlerStride;
      if (leadTake) screen.dataset.playerReaction = leadTake;
      else if (reaction && reaction !== celebration) screen.dataset.playerReaction = reaction.name;
      else delete screen.dataset.playerReaction;
      if (ballInHand && heldBy) {
        screen.dataset.ballHolder = heldBy.id === played.field.bowler ? 'bowler' : 'fielder';
        screen.dataset.ballHoldAction = heldBy.actor.actionName ?? '';
      } else {
        delete screen.dataset.ballHolder;
        delete screen.dataset.ballHoldAction;
      }
    }
    const face = reaction ? (reactionPlayer?.character.root ?? bowling.root) : undefined;
    const expression = reaction === celebration ? 'Smile' : 'Appeal';
    if (reactionFace && (reactionFace.root !== face || reactionFace.name !== expression)) {
      playerMorph(reactionFace.root, reactionFace.name, 0);
      reactionFace = undefined;
    }
    if (!playerReactions.tracked && face && reaction && reaction !== celebration) {
      reactionFace = { root: face, name: expression };
      playerMorph(
        face,
        expression,
        Math.max(0, Math.min(1, reactionTime * 6, (reaction.duration - reactionTime) * 4)),
      );
    }
    const incoming =
      live &&
      !retro &&
      !replayView &&
      between === undefined &&
      !announcedBoundary &&
      result.contact?.impact &&
      time >= result.contact.time &&
      touchAt === -Infinity &&
      (time < deadAt || rope !== undefined)
        ? crowdAttention(position, activeEnd === 1)
        : undefined;
    if (!reducedMotion) crowd?.follow(incoming);
    const returnPoint = coverage.returnPoint(time);
    const suspense =
      live && !replayView && between === undefined && returnPoint && time < deadAt
        ? 0.22 + 0.48 * pressure
        : 0;
    audio.anticipate(Math.max(incoming?.strength ?? 0, suspense), incoming?.pan ?? 0);
    let showOfficial: Object3D | undefined;
    for (const official of officials) {
      if (holdPitch) break;
      const signal = official.sample(between ?? sampled, between === undefined ? signals : []);
      if (!retro && !reducedMotion && (signal || official.blinking)) {
        const blink = signal ? portraitBlink(time - signal.start) : 0;
        playerMorph(official.root, 'Blink', blink);
        official.blinking = blink > 0;
      }
      if (signal && !replayView && time >= resultAt && walkTime === undefined) {
        showOfficial = official.root;
        if (live && !retro && signal.signal === 'out' && !announcedWicket && !result.lbw) {
          announcedWicket = true;
          if (!reducedMotion) {
            venue?.highlight('WICKET');
            crowd?.react(performance.now() / 1000, 'WICKET', pressure);
          }
          audio.reaction(crowdResponse('WICKET', pressure).peak, -crowdBias, 'WICKET');
        }
        officialFocus.copy(official.root.position);
        officialFocus.y = 1.07;
        const label = wideBoundary || signal.text;
        if (cue.textContent !== label) cue.textContent = label;
      }
    }
    if (walkTime === undefined && Number.isFinite(liveAt)) {
      if (
        !retro &&
        appealing &&
        result.lbw &&
        lastFlight < result.lbw.time &&
        time >= result.lbw.time
      )
        void audio.appeal(`${import.meta.env.BASE_URL}assets/audio/team-appeal.mp3`, -crowdBias);
      if (!replayView && milestone && time >= boundaryAt) {
        cue.textContent = actors.names.striker + ' · ' + milestone + ' runs';
        if (lastFlight < boundaryAt) {
          audio.reaction(0.94, crowdBias, 'SIX');
          crowd?.react(performance.now() / 1000, 'SIX', pressure);
          const call =
            milestone === 100
              ? highlights.hundred
              : milestone === 50
                ? highlights.fifty
                : undefined;
          if (call) void audio.speak(`${import.meta.env.BASE_URL}assets/audio/`, [call]);
        }
      }
      if (!replayView && time >= celebrateAt && !announcedWicket) {
        announcedWicket = true;
        venue?.highlight('WICKET');
        crowd?.react(performance.now() / 1000, 'WICKET', pressure);
        audio.reaction(crowdResponse('WICKET', pressure).peak, -crowdBias, 'WICKET');
      }
      if (take && lastFlight < take.time && time >= take.time) cue.textContent = 'Catch taken';
      if (
        !retro &&
        !reactedToChase &&
        time >= resultAt &&
        !result.lbw &&
        !result.outcome.boundary &&
        !result.outcome.dismissal &&
        session.batting.target !== null
      ) {
        const ruling = session.preview(result.outcome);
        chaseReaction(ruling, session.batting.runs + ruling.runs);
      }
      if (!announcedBoundary && rope !== undefined && time >= rope) {
        announcedBoundary = true;
        cue.textContent = wideBoundary || (result.outcome.boundary === 6 ? 'Six' : 'Four');
        const at = performance.now() / 1000;
        const event = result.outcome.boundary === 6 ? 'SIX' : 'FOUR';
        const excitement = crowdResponse(event, pressure).peak;
        if (!reducedMotion) {
          if (!wideBoundary) venue?.highlight(event);
          crowd?.react(at, event, pressure);
        }
        audio.reaction(excitement, crowdBias, event);
        if (renderStats && result.outcome.boundary === 6) screen.dataset.crowdSixAt = String(at);
        const ruling = session.preview(result.outcome);
        if (!milestone)
          announce(
            ruling,
            session.batting.runs + ruling.runs,
            session.batting.wickets,
            session.batting.legalBalls + Number(ruling.legal),
          );
        screen.dataset.commentaryDelay = ((time - rope) * 1000).toFixed(1);
      } else {
        writeCaption();
      }
      if (!retro && soundCaption.textContent && time >= soundCaptionUntil) captionSound('');
      for (const hit of coverage.roofs) {
        if (lastFlight < hit.time && time >= hit.time) {
          audio.effect('pitch', -hit.pos.x / 65);
          captionSound('Dome roof hit', time);
          if (renderStats) screen.dataset.roofHit = String(hit.time);
        }
      }
      if (firstBounce && lastFlight < firstBounce.time && time >= firstBounce.time) {
        audio.effect('pitch', -firstBounce.pos.x / 3);
        captionSound('Ball pitched', time);
      }
      if (
        result.contact?.impact &&
        lastFlight < result.contact.time &&
        time >= result.contact.time
      ) {
        if (!userBowls) batContactFeedback();
        if (!stopPendingContact) audio.effect('bat', -result.contact.impact.centre.x / 3);
        captionSound('Bat contact', time);
        stopPendingContact = undefined;
      }
      if (result.batterHit !== null && lastFlight < result.batterHit && time >= result.batterHit)
        audio.gasp(crowdBias);
      if (wicket && lastFlight < wicket.t && time >= wicket.t) {
        audio.effect('stumps', -wicket.at.x / 3);
        captionSound('Stumps hit', time);
      }
    }
    lastFlight = time;
    const fanAge = time - (resultAt + hold - CATCH_DURATION);
    const closeUp =
      fanPlay &&
      live &&
      !replayView &&
      walkTime === undefined &&
      fanAge >= 0 &&
      fanAge < CATCH_DURATION;
    ball.root.visible = walkTime === undefined;
    ball.setPose(position, orientation, practiceGround.surfaceAt(position.x, position.z).height);
    // A throw starts a new trail. Never connect the gather to the releasing hand.
    let first = pathIndex;
    while (first > 0 && pathIndex - first < 17 && frames[first - 1]!.time >= touchAt) first--;
    ball.setTrail(
      trace,
      pathIndex,
      position,
      walkTime === undefined &&
        time >= 0 &&
        time < stumpsAt &&
        time < (played.fieldReturn?.end ?? deadAt + hold) &&
        trail.checked &&
        !ballInHand &&
        !closeUp,
      first,
      height,
    );
    if (between === undefined && wicket && time >= wicket.t) {
      ground.breakWicket(wicket, time - wicket.t);
      broken = true;
    } else if (broken) {
      ground.breakWicket(null, 0);
      broken = false;
    }
    if (width < 1 || height < 1) return;
    if (Number.isFinite(liveAt)) graphics.observe(performance.now());
    graphics.resize(width, height);
    const frameOfficial = !reducedMotion && showOfficial;
    screen.toggleAttribute('data-official-shot', !!frameOfficial && !retro);
    const elevatedPitch = touchPlay && !frameOfficial && !replayView;
    camera.frame(
      width,
      height,
      frameOfficial ? officialFocus : position,
      frameOfficial ? 1 : 0,
      framingReleaseX,
      {
        match: Boolean(savedMatch),
        widePavilion: panoramic && (!userBowls || elevatedPitch) && !frameOfficial,
        elevatedPitch,
        approach:
          (savedMatch || quickPlay) && !retro && !reducedMotion && !replayView
            ? Math.max(0, -time - 0.85)
            : 0,
        scenic: !!locationPreset && !frameOfficial,
        indoor,
      },
    );
    const breaking = live && !replayView && !showOfficial && !emotionalBeat && time >= stumpsAt;
    screen.toggleAttribute('data-stumps-shot', breaking);
    const cut = reducedMotion
      ? undefined
      : breaking
        ? 'stumps'
        : (replayView ??
          (!lesson &&
          !keepLiveView &&
          !showOfficial &&
          walkTime === undefined &&
          Number.isFinite(deadSince)
            ? reaction && reaction === celebration
              ? 'bowler'
              : postBallView(time, resultAt + hold, provisionalOutcome(), session.attempts)
            : undefined));
    // Start beside the striker at impact, then track the outgoing ball.
    const age =
      live && matchBroadcast && !replayView && result.contact?.impact
        ? time - result.contact.time
        : undefined;
    const coverageShot =
      !reducedMotion && (!cut || cut === 'follow') && !showOfficial && walkTime === undefined
        ? (coverage.view(time) ??
          (age !== undefined && age >= 0 && time < deadAt ? 'batter' : undefined))
        : undefined;
    // Hold both ends through the run call and throw. Leave the end of a
    // boundary, catch or close return to its dedicated shot.
    const fieldView =
      coverageShot &&
      coverageShot !== 'catch' &&
      coverageShot !== 'return' &&
      !userBowls &&
      !retro &&
      live &&
      !settled &&
      !replayView &&
      running &&
      time >= (played.field.running[0]?.time ?? Infinity) + 0.62 &&
      time < (rope ?? Infinity) - 0.7
        ? 'running'
        : coverageShot;
    if (fieldView)
      camera.field(
        width,
        height,
        position,
        coverage.heading,
        fieldView,
        fieldView === 'return' ? returnPoint : take?.ball,
        age,
      );
    const fieldBowler =
      cut === 'bowler' ? field.find(({ id }) => id === played.field.bowler) : undefined;
    const bowlerPosition =
      reactionPlayer?.character.root.position ??
      (fieldBowler?.character.root.visible
        ? fieldBowler.character.root.position
        : bowling.root.position);
    const portrait =
      emotionalBeat && !reducedMotion && !frameOfficial
        ? isBoundary
          ? hero
          : (reactionPlayer?.character.root ?? bowling.root)
        : undefined;
    if (between !== undefined && !reducedMotion)
      camera.betweenBalls(width, height, nonStrikerMark.x);
    if (frameOfficial && !retro) camera.official(width, height, frameOfficial, onField);
    if (portraitFill) portraitFill.intensity = portrait ? 1.25 : frameOfficial ? 0.45 : 0;
    if (portrait) camera.portrait(width, height, portrait);
    else if (cut && cut !== 'follow')
      camera.cut(cut, width, height, position, bowlerPosition, indoor, breaking);
    if (fans && crowd) {
      fans.group.visible = !!closeUp;
      if (closeUp && fanPlay) {
        crowd.focus.copy(fanPlay.point);
        fans.sample(fanPlay, fanAge, camera.camera, position);
        ball.setPose(position, orientation, 0);
        if (fanAge >= FAN_CONTACT && cue.textContent !== 'Six · Crowd catch!')
          cue.textContent = 'Six · Crowd catch!';
        if (portraitFill) portraitFill.intensity = 1.15;
      } else crowd.focus.setScalar(0);
    }
    // Keep close-ups at full detail. A 9k-triangle face is several pixels
    // across at the opposite crease on a phone. Account for zoom on long lenses.
    const lens = camera.camera;
    const fullDetail = Math.max(10, 6.8 * lens.projectionMatrix.elements[5]!);
    if (phone && !retro) {
      for (const player of creasePlayers)
        if (player.root.visible)
          player.setLod(player.root.position.distanceTo(lens.position) < fullDetail ? 0 : 1);
      for (const official of officials)
        official.setLod(
          frameOfficial === official.root
            ? 0
            : official.root.position.distanceTo(camera.camera.position) < 14
              ? 1
              : 2,
        );
    }
    // Test in pitch coordinates before turning both actors and lens at the opposite end.
    if (phone && !retro)
      frustum.setFromProjectionMatrix(
        projection.multiplyMatrices(lens.projectionMatrix, lens.matrixWorldInverse),
      );
    // Choose models against the lens used for this frame, including on a hard cut.
    for (const { id, character, impostor, actor } of field) {
      if (holdPitch) break;
      if (!character.root.visible) continue;
      const keeper = id === played.field.keeper;
      const eye = camera.camera.position;
      const distance = character.root.position.distanceTo(eye);
      const pose = fieldPoses[id];
      const closeCatcher =
        character.root.position.z >= PITCH.length &&
        Math.abs(character.root.position.x) <= 4 &&
        distance < (savedMatch ? 49 : 45);
      if (
        impostor &&
        id !== played.field.bowler &&
        !keeper &&
        !closeCatcher &&
        pose !== undefined &&
        distance > (phone ? 46 : 66)
      ) {
        impostor.sample(eye, character.root.position, character.root.rotation.y, pose);
        character.root.visible = false;
      } else {
        // Include a diving player's reach and contact shadow. Impostors already
        // bypass the rig, and the renderer handles their own sprite bounds.
        if (phone && !retro) {
          bodyBounds.center.copy(character.root.position);
          if (!frustum.intersectsSphere(bodyBounds)) {
            character.root.visible = false;
            continue;
          }
        }
        actor.showPose();
        const lod = outfieldLod(distance, phone);
        character.setLod(
          keeper
            ? phone && distance >= fullDetail
              ? 1
              : 0
            : closeCatcher
              ? phone
                ? Math.min(1, lod)
                : 0
              : lod,
        );
      }
    }
    // At long range the ball can coincide with a bright truss or cloud. Keep
    // a fine contrast edge at the projected centre, fading out before a catch.
    const struck = !!played.result.contact?.impact && time >= played.result.contact.time;
    const marked =
      retro || preferences.highContrast || closeUp || time >= deadAt
        ? 0
        : ballMarkerStrength(position.y, apparentBallSize(camera.camera, position, height), struck);
    const highBall = marked > 0;
    if (retro) {
      const lens = camera.camera;
      ballAsset.scale.setScalar(retroBallScale(lens.position.distanceTo(position), lens.fov));
    } else ballAsset.scale.setScalar(flightScale(camera.camera, position, height));
    if (activeEnd === 1) {
      pitchActors.position.z = PITCH.length;
      pitchActors.quaternion.copy(halfTurn);
      turnCamera();
    }
    // The squads are fixed in stadium space. Only film them during the existing
    // automatic reset, never over a live ball, umpire decision, replay or line-up.
    const scorerShot = showSlate && cutawayEnabled && between !== undefined && between < 1.25;
    if (village) screen.toggleAttribute('data-village-score', scorerShot);
    if (scorerShot) {
      visitGround(camera.camera, 'lagaan', width / height, between);
      if (portraitFill) portraitFill.intensity = 0.55;
    }
    if (squad && between !== undefined) {
      squad.group.visible = true;
      pitchActors.visible = false;
      squad.sample(camera.camera, between);
      if (portraitFill) portraitFill.intensity = 0.85;
    }
    const showMarker =
      (preferences.highContrast || highBall) &&
      time >= 0 &&
      walkTime === undefined &&
      (Number.isFinite(liveAt) || replayView !== undefined) &&
      !ballInHand;
    if (showMarker) {
      ballMarker.toggleAttribute('data-flight', highBall);
      ballMarker.style.opacity = highBall ? String(marked) : '';
      ball.root.localToWorld(projected.set(position.x, position.y, position.z));
      projected.project(camera.camera);
      ballMarker.style.left = `${50 + projected.x * 50}%`;
      ballMarker.style.top = `${50 - projected.y * 50}%`;
    }
    ballMarker.toggleAttribute(
      'hidden',
      !showMarker || Math.abs(projected.x) > 1 || Math.abs(projected.y) > 1 || projected.z > 1,
    );
    venue?.waves(reducedMotion ? 0 : performance.now() / 1000);
    const excitement = crowd?.sample(reducedMotion ? 0 : performance.now() / 1000) ?? 0;
    graphics.render();
    if (squad) {
      squad.group.visible = false;
      pitchActors.visible = true;
    }
    if (renderStats) {
      if (between !== undefined) {
        const safe = (actor: Object3D, end: End) =>
          ['foot_l', 'foot_r'].some((joint) => {
            const foot = actor.getObjectByName(joint);
            if (!foot) return false;
            const z = pitchActors.worldToLocal(foot.getWorldPosition(projected)).z;
            return end === 'striker' ? z > CREASE.striker : z < CREASE.bowler;
          });
        screen.dataset.resetGrounded = String(
          striking.root.visible &&
            back.root.visible &&
            safe(striking.root, 'striker') &&
            safe(back.root, 'bowler'),
        );
      } else delete screen.dataset.resetGrounded;
      screen.dataset.cameraShot = scorerShot
        ? 'village-score'
        : squad
          ? `cheer-${cheering}`
          : closeUp
            ? 'stands'
            : portrait
              ? isBoundary
                ? 'scorer'
                : 'bowler'
              : (fieldView ?? cut ?? (frameOfficial ? 'umpire' : 'live'));
      screen.dataset.playbackSpeed = String(playbackSpeed());
      if (rope !== undefined && time >= rope) screen.dataset.boundaryAge = (time - rope).toFixed(3);
      if (take && time >= take.time) screen.dataset.catchAge = (time - take.time).toFixed(3);
      screen.dataset.ballTrail = String(ball.trail.visible);
      screen.dataset.ballScale = String(ballAsset.scale.x);
      screen.dataset.drawCalls = String(renderer.info.render.calls);
      screen.dataset.triangles = String(renderer.info.render.triangles);
      screen.dataset.renderFrame = String(++renderedFrames);
      screen.dataset.spectators = String(crowd?.count ?? 0);
      screen.dataset.resolutionScale = String(graphics.scale);
      screen.dataset.bloom = String(graphics.bloom);
      screen.dataset.crowdEnergy = excitement.toFixed(3);
      screen.dataset.crowdFollowing = (reducedMotion ? 0 : (incoming?.strength ?? 0)).toFixed(3);
      screen.dataset.outfieldCards = String(
        field.filter(({ impostor }) => impostor?.sprite.visible).length,
      );
      if (time < 0) {
        const stumps = pitchActors
          .localToWorld(projected.set(0, 0, PITCH.length))
          .project(camera.camera).x;
        const guard = striking.root.getWorldPosition(projected).project(camera.camera).x - stumps;
        const slips = field.filter(({ id, character }) => {
          const station = played.field.track.get(id)?.keys[0];
          return (
            character.root.visible &&
            station &&
            station.z > PITCH.length &&
            Math.abs(station.x) >= 1 &&
            Math.abs(station.x) <= 4
          );
        });
        screen.dataset.slipsAcrossGuard = String(
          slips.length === 2 &&
            slips.every(
              ({ character }) =>
                (character.root.getWorldPosition(projected).project(camera.camera).x - stumps) *
                  guard <
                0,
            ),
        );
      }
    }
    if (activeEnd === 1) {
      pitchActors.position.z = 0;
      pitchActors.quaternion.identity();
      // Restore pitch coordinates for the next sample. Socket queries refresh
      // their own ancestor chain and the next render traverses the visible rigs.
      pitchActors.updateWorldMatrix(false, false);
      turnCamera();
    }
    if (Number.isFinite(inputAt) && before.distanceToSquared(striker.bat.position) > 0.000001) {
      screen.dataset.inputResponse = (performance.now() - inputAt).toFixed(1);
      inputAt = Number.NaN;
    }
    const phase =
      walkTime !== undefined
        ? 'reset'
        : played.fieldReturn && time >= deadAt && time < resultAt
          ? 'return'
          : time < 0
            ? live
              ? 'approach'
              : 'ready'
            : result.contact?.impact && time > result.contact.time
              ? 'follow'
              : 'flight';
    if (screen.dataset.phase !== phase) screen.dataset.phase = phase;
  }

  function updateLesson() {
    if (!lesson) return;
    const balls = session.batting.legalBalls;
    const hint = get('#help');
    hint.textContent =
      !lessonSucceeded && touchBowling && assist.value === 'casual'
        ? 'Aim the circle, then tap Bowl.'
        : lessonHint(lesson, balls, lessonSucceeded);
    hint.hidden = !hint.textContent;
    overs.textContent = `${balls} / ${LESSON_BALLS} balls`;
  }

  function showLessonEnd() {
    get('#result-title').textContent =
      lesson === 'batting' ? 'Batting complete' : 'Bowling complete';
    get('#result-score').textContent =
      lesson === 'batting'
        ? lessonSucceeded
          ? 'Boundary scored.'
          : 'Three balls played.'
        : 'First over complete.';
    get('#play-again').textContent = lesson === 'batting' ? 'Practise bowling' : 'Home';
    get('#result-home').hidden = lesson === 'bowling';
    resultDialog.showModal();
  }

  function updateMatchScore() {
    const { runs, wickets, legalBalls, target } = session.batting;
    const inningsIndex = savedMatch?.match.innings.indexOf(session.batting) ?? 0;
    const priorBalls =
      savedMatch?.match.innings
        .slice(0, Math.max(0, inningsIndex))
        .reduce((balls, innings) => balls + innings.legalBalls, 0) ?? 0;
    const wornBalls = priorBalls + legalBalls;
    ground.setWear(wornBalls);
    if (renderStats) screen.dataset.pitchBalls = String(wornBalls);
    score.textContent = `${runs} / ${wickets}`;
    venue?.scoreboard(setup?.batting ?? 'India', runs, wickets, `${oversText(legalBalls)} overs`);
    overs.textContent = `${oversText(legalBalls)} / ${totalOvers} overs`;
    if (savedMatch) {
      const currentOver = Math.min(totalOvers - 1, Math.floor(legalBalls / 6));
      const phase = fieldPhaseFor(session.rules, currentOver);
      const superOver = savedMatch.match.superOver && inningsIndex >= 2;
      matchPhase.hidden = false;
      matchPhase.textContent = superOver
        ? 'Super over'
        : phase.maxOutsideCircle === 2
          ? 'Powerplay · 2 outside'
          : `Field limit · ${phase.maxOutsideCircle} outside`;
      freeHit.hidden = !session.batting.freeHit || Boolean(session.batting.ended);
    }
    const needed = target === null ? 0 : Math.max(0, target - runs);
    chase.textContent =
      target === null ? '' : touchPlay ? `Need ${needed}` : `Target ${target} · ${needed} needed`;
    if (!retro) {
      const { striker, nonStriker, bowler, batters: cards, bowlers } = session.batting;
      for (const [role, id] of [
        ['striker', striker],
        ['partner', nonStriker],
      ] as const) {
        const name = get(`#live-${role}`);
        name.textContent = batters[id]?.name ?? '—';
        name.title = name.textContent ?? '';
        name.parentElement?.setAttribute(
          'aria-label',
          `${name.textContent}, ${role === 'striker' ? 'facing' : 'non-striker'}`,
        );
        get(`#live-${role}-runs`).textContent =
          `${cards[id]?.runs ?? 0} (${cards[id]?.balls ?? 0})`;
      }
      const card = bowler === null ? undefined : bowlers[bowler];
      get('#live-bowler').textContent =
        bowler === null ? '—' : (kits[bowler]?.name ?? bowlerInfo.name);
      get('#live-figures').textContent =
        `${card?.wickets ?? 0}/${card?.runs ?? 0} (${oversText(card?.balls ?? 0)})`;
      score.title = `${runs} runs for ${wickets} wickets`;
    }
  }

  function showMatchScorecard() {
    if (!savedMatch || resultDialog.open) return;
    const card = scorecard(savedMatch);
    get('#result-title').textContent = card.title;
    get('#result-score').textContent = card.summary;
    resultDialog.toggleAttribute('data-detailed-result', card.detailedResult);
    resultDialog.toggleAttribute('data-winner', card.detailedResult && card.winner !== undefined);
    const focus = displayMatchScorecard(get('#match-cards'), card);
    get('#play-again').textContent = savedMatch.stage === 'result' ? 'New match' : 'Continue';
    resultDialog.showModal();
    focus();
  }

  function clearPresentation() {
    transition.hidden = true;
    if (!presentation) return;
    clearTimeout(presentation.timer);
    cancelAnimationFrame(openingFrame);
    audio.cancelSpeech();
    presentation = undefined;
    delete screen.dataset.presentation;
    delete screen.dataset.playerIntro;
  }

  function endPresentation(skip = false) {
    const current = presentation;
    if (!current) return;
    const playerIntro = screen.hasAttribute('data-player-intro');
    clearPresentation();
    if (current.finish) current.finish();
    else {
      if (playerIntro) draw(lastFlight);
      if (skip && autoNext.checked && !pauseDialog.open) advanceDelivery();
    }
  }

  function present(
    kind: 'opening' | 'over' | 'batter' | 'outro',
    lines: readonly string[],
    words: readonly string[],
    finish?: () => void,
  ) {
    clearPresentation();
    const clips = words.flatMap((word) => {
      if (word === 'maiden' || word === 'wicketMaiden' || word === 'fifty' || word === 'hundred')
        return [highlights[word]];
      if (kind === 'batter') {
        if (word !== 'wicket') return [];
        const last = session.batting.fallOfWickets.at(-1);
        const result = last && session.batting.batters[last.batter]?.out?.kind;
        const call = nextCall({
          kind: 'wicket',
          ball: commentaryBall,
          runs: 0,
          result: result?.replaceAll('-', ' ') ?? 'out',
        });
        return call ? [call] : [];
      }
      const clip = matchVoice(word);
      return clip ? [clip] : [];
    });
    const duration = Math.max(
      2.2,
      clips.reduce((sum, { duration }) => sum + duration + 0.1, 0.32),
    );
    const timer = window.setTimeout(endPresentation, duration * 1000);
    presentation = { timer, ...(finish && { finish }) };
    transitionText.textContent = lines.join('\n');
    transition.hidden = false;
    screen.dataset.presentation = kind;
    if (clips.length)
      void audio.speak(`${import.meta.env.BASE_URL}assets/audio/`, clips).then((played) => {
        if (played && presentation?.timer === timer && renderStats)
          screen.dataset.presentationVoice = kind;
      });
    return duration;
  }

  skipTransition.addEventListener('click', () => endPresentation(true));
  const spokenName = (name?: string) => playerVoiceKey('lead', name);

  function introduceOpening() {
    const { striker, nonStriker, bowler } = session.batting;
    const openingBowler = bowler === null ? undefined : kits[bowler];
    const first = batters[striker];
    const second = batters[nonStriker];
    if (!first || !second || !openingBowler || bowler === null) {
      advanceDelivery(touchBowling);
      return;
    }
    const firstName = spokenName(first.name);
    const secondName = spokenName(second.name);
    const names =
      matchVoice(firstName) && matchVoice(secondName)
        ? ['opening', firstName, 'and', secondName]
        : [];
    const words = names.length ? names : ['welcome'];
    audio.startMatch();
    next.hidden = true;
    pauseButton.hidden = true;
    present(
      'opening',
      [batterIntro(striker), batterIntro(nonStriker), `Opening bowler · ${bowlerIntro(bowler)}`],
      words,
      () => {
        next.hidden = false;
        pauseButton.hidden = false;
        advanceDelivery(touchBowling);
      },
    );
    canvas.focus();
    showPlayers([first, second, openingBowler]);
  }

  function showPlayers(players: readonly (LineupPlayer | undefined)[]) {
    const current = presentation;
    void openingLineup?.then((lineup) => {
      if (!lineup || !current || presentation !== current) return;
      lineup.setPlayers(players);
      screen.dataset.playerIntro = '';
      const start = performance.now();
      const location = players.length === 3 && locationPreset;
      const lineupText = transitionText.textContent;
      const flyover =
        location && !reducedMotion ? new PerspectiveCamera(49, 1, 0.6, 300) : undefined;
      const render = (now: number) => {
        if (presentation !== current) return;
        const age = (now - start) / 1000;
        if (flyover && location && age < 1.12) {
          if (transitionText.textContent === lineupText) transitionText.textContent = location.name;
          visitGround(
            flyover,
            venueKey,
            canvas.clientWidth / Math.max(1, canvas.clientHeight),
            age,
          );
          venue?.waves(now / 1000);
          renderer.render(scene, flyover);
        } else {
          if (location && transitionText.textContent === location.name)
            transitionText.textContent = lineupText;
          lineup.render(
            renderer,
            canvas.clientWidth / Math.max(1, canvas.clientHeight),
            flyover ? age - 1.12 : age,
            condition === 'night',
            reducedMotion,
          );
        }
        if (!reducedMotion) openingFrame = requestAnimationFrame(render);
      };
      openingFrame = requestAnimationFrame(render);
    });
  }

  function bowlerIntro(player: number) {
    const profile = matchTeams?.fielding[player]?.bowling;
    const name = kits[player]?.name ?? 'Bowler';
    if (!profile) return name;
    const style =
      profile.kind === 'pace' ? 'pace' : `${profile.turn === 'leg' ? 'leg' : 'off'} spin`;
    const figures = session.batting.bowlers[player];
    return `${name} · ${profile.hand}-arm ${style} · ${figures?.wickets ?? 0}/${figures?.runs ?? 0}`;
  }

  function batterIntro(player: number) {
    const batter = batters[player];
    const profile = matchTeams?.batting[player];
    if (!batter || !profile) return batter?.name ?? 'Batter';
    const temperament = profile.temperament ?? 0;
    const style = temperament > 0.06 ? 'attacking' : temperament < -0.06 ? 'patient' : 'balanced';
    const hand = selectedHand(player) === 'left' ? 'LHB' : 'RHB';
    if (retro)
      return `${batter.name} · ${hand} · ${style} · Batting ${Math.round(profile.batting * 100)}/100 · ${Math.round(playerAppearance(batter).stature * 100)} cm`;
    const power = profile.battingPower && ` · Power ${Math.round(profile.battingPower * 100)}%`;
    return `${batter.name} · ${hand} · ${style} · Batting ${Math.round(profile.batting * 100)}${power ?? ''}`;
  }

  function finish(outcome: BallOutcome) {
    captionSound('');
    const { contact } = played.result;
    const legalBefore = session.batting.legalBalls;
    const innings = inningsNumber();
    const deliveryBowler = session.batting.bowler;
    const nextBatter = session.batting.nextBatter;
    const figures = deliveryBowler === null ? undefined : session.batting.bowlers[deliveryBowler];
    const before = figures?.maidens ?? 0;
    const ruling = session.finish(outcome);
    const maiden = !retro && (figures?.maidens ?? 0) > before;
    const wicketMaiden =
      maiden &&
      ((ruling.wicket && ruling.wicket !== 'run-out') ||
        broadcastBalls.some(
          (b) =>
            b.innings === innings &&
            b.over === Math.floor(legalBefore / 6) &&
            b.bowler === deliveryBowler &&
            b.creditedWicket,
        ));
    const special = maiden
      ? wicketMaiden
        ? 'wicketMaiden'
        : 'maiden'
      : milestone === 100
        ? 'hundred'
        : milestone === 50
          ? 'fifty'
          : undefined;
    const extraCall = special && (maiden || reducedMotion) ? [special] : [];
    const achievement = maiden
      ? wicketMaiden
        ? 'Wicket maiden'
        : 'Maiden over'
      : milestone
        ? actors.names.striker + ' · ' + milestone + ' runs'
        : '';
    if (!session.batting.ended && motion) {
      void motion.afterBall();
      const index = session.batting.nextBatter;
      const waiting = batters[index];
      if (waiting && preparedBatter !== index) {
        const actor = battingActors.find(({ gender }) => gender === waiting.gender)!;
        preparedBatter = index;
        void prepareBatter(actor.striker.root, playerAppearance(waiting), background.nextFrame);
      }
      if (!portraitsRequested && tier !== 'phone-low') {
        portraitsRequested = true;
        void background
          .load(PORTRAITS)
          .then(({ scene: heads }) =>
            preparePortraits(
              pitchActors,
              heads,
              background.nextFrame,
              renderer,
              camera.camera,
              scene,
              actors.bowling.root,
            ),
          )
          .then((install) => {
            installFaces = install;
          })
          .catch(() => {
            // Original fitted heads remain usable offline.
          });
      }
    }
    const side = ruling.wicket ? 'fielding' : outcome.boundary ? 'batting' : undefined;
    const team = side && (setup?.[side] ?? (side === 'batting' ? 'India' : 'Australia'));
    cheering = undefined;
    showSlate =
      village &&
      !reducedMotion &&
      !lesson &&
      autoNext.checked &&
      !session.batting.ended &&
      (!!side ||
        (session.batting.legalBalls > legalBefore && session.batting.legalBalls % 6 === 0));
    if (
      side &&
      team &&
      pom &&
      boots &&
      celebration &&
      squadCamera(cutawayEnabled, reducedMotion, team, commentaryBall, lastSquad) &&
      autoNext.checked &&
      !session.batting.ended
    ) {
      cheering = team;
      lastSquad = { team, ball: commentaryBall };
      prepareSquad(team, side);
    }
    if (savedMatch || quickPlay) {
      broadcastBalls.push(
        broadcastBall(played, outcome, ruling, innings, legalBefore, deliveryBowler ?? undefined),
      );
      statsButton.hidden = false;
    }
    if (ruling.wicket && !announcedWicket) {
      if (!reducedMotion) crowd?.react(performance.now() / 1000, 'WICKET', pressure);
      audio.reaction(crowdResponse('WICKET', pressure).peak, -crowdBias, 'WICKET');
    }
    if (savedMatch && !progressMatch(savedMatch, session.attempts)) {
      get('#save-status').textContent = 'Match save unavailable';
    }
    if (outcome.boundary && !announcedBoundary)
      audio.reaction(
        outcome.boundary === 6 ? 1 : 0.68,
        crowdBias,
        outcome.boundary === 6 ? 'SIX' : 'FOUR',
      );
    const { legalBalls, runs, wickets, ended } = session.batting;
    if (!side) chaseReaction(ruling, runs);
    changeBeat = 0;
    walkRate = 1;
    if ((savedMatch || (!retro && quickPlay)) && (!ended || retro)) {
      const lines: string[] = [];
      const words: string[] = [];
      if (ruling.wicket) {
        const fallen = session.batting.fallOfWickets.at(-1);
        const card = fallen && session.batting.batters[fallen.batter];
        if (card?.out && fallen)
          lines.push(
            `${batters[fallen.batter]?.name} · ${card.runs} (${card.balls}) · ${dismissalText(card.out, kits)}`,
          );
        if (!ended) lines.push(`New batter · ${batterIntro(nextBatter)}`);
        words.push('wicket');
        if (deliveryBowler !== null && hasHatTrick(broadcastBalls, innings, deliveryBowler))
          lines.unshift(`Hat-trick · ${kits[deliveryBowler]?.name}`);
      }
      if (ruling.overComplete && !ended && session.batting.bowler !== null) {
        lines.unshift(
          `End of over ${oversText(legalBalls)} · ${runs}/${wickets}`,
          `New bowler · ${bowlerIntro(session.batting.bowler)}`,
        );
        const name = spokenName(kits[session.batting.bowler]?.name);
        words.unshift('over', matchVoice(name) ? name : 'bowler-fallback', 'new-bowler');
      }
      if (achievement && (maiden || reducedMotion || lines.length)) {
        lines.unshift(achievement);
        if (maiden && words[0] === 'over') words.shift();
        words.unshift(...extraCall);
      }
      if (lines.length && retro) {
        transitionText.textContent = lines.join('\n');
        transition.hidden = false;
        changeBeat = ruling.overComplete ? 2 : 1.25;
      } else if (lines.length) {
        const card = present(ruling.wicket ? 'batter' : 'over', lines, words);
        const incoming = ruling.wicket && batters[nextBatter];
        const timing = resetTiming(card, reducedMotion || !!(incoming && openingLineup));
        changeBeat = timing.delay;
        walkRate = timing.rate;
        if (incoming) showPlayers([undefined, incoming]);
      }
    }
    if (
      !milestone &&
      !announcedBoundary &&
      !presentation &&
      !(ended && !retro && (savedMatch || quickPlay))
    )
      announce(ruling, runs, wickets);
    updateMatchScore();
    if (lesson) {
      lessonSucceeded ||= lesson === 'batting' ? Boolean(outcome.boundary) : ruling.legal;
      updateLesson();
    }
    const lessonEnded = Boolean(lesson && legalBalls >= LESSON_BALLS);
    let outcomeLabel: string | null = ruling.noBallForBouncers
      ? 'no-ball'
      : (outcome.illegal ?? ruling.wicket);
    const fielder = played.result.play?.dismissal?.fielder;
    if (outcomeLabel === 'caught' && fielder !== undefined) {
      const caught = played.field.track.get(fielder)?.events.find(({ kind }) => kind === 'catch');
      const slips = [...played.field.track.keys()].slice(0, 2);
      if (fielder === played.field.keeper) outcomeLabel = 'Caught behind';
      else if (caught && slips.includes(fielder) && caught.z > PITCH.length)
        outcomeLabel = 'Caught at slip';
      else if (caught && Math.hypot(caught.x, caught.z - GROUND.centre.z) > GROUND.circleRadius)
        outcomeLabel = 'Caught in the deep';
    }
    const batting = !retro && !userBowls;
    const strike = contactLabel(contact, batting);
    const timing = shotTiming(earlyLate, choice, tooLate);
    const shotName = activeShot?.checked ? 'Push' : activeShot?.stroke.replaceAll('-', ' ');
    const nextLabel =
      ended === 'all-out'
        ? 'All out'
        : ended
          ? quickPlay
            ? 'Innings complete'
            : 'Practice complete'
          : ruling.overComplete
            ? 'Change ends'
            : '';
    if (batting) {
      const action = choice && shotName ? [sentenceCase(shotName), timing, strike] : [timing];
      const result = document.createElement('span');
      result.textContent = wideBoundary || battingResult(outcome, ruling, outcomeLabel);
      verdict.replaceChildren(
        action.join(' · '),
        ' · ',
        result,
        nextLabel ? ` · ${nextLabel}` : '',
      );
    } else {
      const action = userBowls
        ? [bowlingTiming, played.result.pitched ? '' : 'Full toss']
        : choice || tooLate
          ? [shotName, strike, timing]
          : [timing];
      const runsLabel = ruling.runs ? `${ruling.runs} run${ruling.runs === 1 ? '' : 's'}` : '';
      verdict.textContent = [
        ...action,
        wideBoundary || outcomeLabel,
        wideBoundary ? '' : runsLabel,
        nextLabel,
      ]
        .filter(Boolean)
        .join(' · ');
    }
    meter.value = Math.max(-1, Math.min(1, earlyLate / 0.19));
    meter.hidden = userBowls || touchBatting || (!choice && !tooLate);
    feedback.hidden = false;
    cue.classList.remove('playing');
    cue.textContent = touchBowling ? wideBoundary : '';
    liveAt = Number.NaN;
    if (!session.batting.ended) background.resume();
    // The final live frame has already drawn. Leave lineup and texture changes
    // for the scheduled reset rather than rendering two scenes in this frame.
    const walking = !retro && !ended && !lessonEnded && !changeBeat && autoNext.checked;
    if (walking) ballMarker.hidden = true;
    else if (venue || screen.hasAttribute('data-team-reaction')) draw(lastFlight);
    screen.dataset.phase = 'ready';
    screen.dataset.legal = String(legalBalls);
    screen.dataset.attempts = String(session.attempts);
    next.disabled = false;
    playShot.hidden = true;
    delete screen.dataset.touchShot;
    diveControls.hidden = true;
    controllerShot.hidden = true;
    for (const { button } of shots) button.disabled = true;
    runAction.hidden = true;
    holdAction.hidden = true;
    runRisk.hidden = true;
    next.hidden = false;
    assist.disabled = false;
    returnEnd.disabled = false;
    handControl.disabled = !ended;
    feedControl.disabled = false;
    next.textContent = ended ? (quickPlay ? 'Bat again' : 'Restart practice') : 'Next ball';
    watchReplay.hidden = Boolean(lesson);
    resultReplay.hidden = Boolean(lesson);
    function showResult() {
      audio.finishMatch();
      next.hidden = false;
      pauseButton.hidden = false;
      if (lessonEnded) showLessonEnd();
      else if (savedMatch) showMatchScorecard();
      else if (quickPlay) {
        get('#result-score').textContent =
          `${runs} runs · ${wickets} wickets · ${oversText(legalBalls)} overs`;
        resultDialog.showModal();
      }
    }
    if (ended && !retro && (savedMatch || quickPlay)) {
      const summary =
        savedMatch?.stage === 'result'
          ? scorecard(savedMatch).summary
          : `${runs} runs · ${wickets} wickets`;
      next.hidden = true;
      pauseButton.hidden = true;
      present(
        'outro',
        [
          achievement,
          savedMatch?.stage === 'result' ? 'Match complete' : 'Innings complete',
          summary,
        ].filter(Boolean),
        [...extraCall, savedMatch?.stage === 'result' ? 'match' : 'innings'],
        showResult,
      );
    } else if (ended || lessonEnded) showResult();
    if (!ended && !lessonEnded && autoNext.checked) scheduleReset();
  }

  function scheduleReset() {
    if (!resetFrame && !replay && !statsDialog.open && !fieldDialog.open && !pauseDialog.open) {
      // A replay or stats visit can interrupt an already announced change.
      resetAt =
        performance.now() -
        (lastWalk === undefined ? 0 : (changeBeat + lastWalk / walkRate) * 1000);
      resetFrame = requestAnimationFrame(reset);
    }
  }

  function reset(now: number) {
    resetFrame = 0;
    if (!autoNext.checked) return;
    const elapsed = ((now - resetAt) / 1000 - changeBeat) * walkRate - RESULT_BEAT;
    if (elapsed >= RESET_WALK) {
      advanceDelivery(touchBowling);
      return;
    }
    // Use the score-reading beat for the first steps rather than cutting
    // back to the previous ball at the rope. Keep the next delivery on time.
    const walking = elapsed + (retro ? 0 : RESULT_BEAT);
    if (walking >= 0 && (!presentation || !changeBeat)) draw(lastFlight, walking);
    resetFrame = requestAnimationFrame(reset);
  }

  let editedPlayers: number[] = [];
  let fieldBowler = 9;
  const fieldOver = () => Math.floor(session.batting.legalBalls / session.rules.ballsPerOver);
  const openFieldEditor = bindFieldEditor(
    fieldDialog,
    (choice, positions) => {
      if (!savedMatch) return;
      if (choice === 'automatic') delete savedMatch.fieldPlan;
      else
        savedMatch.fieldPlan = {
          choice,
          bowler: fieldBowler,
          byPlayer: Object.fromEntries(editedPlayers.map((id, index) => [id, positions[index]])),
        };
      if (!storeMatch(savedMatch)) get('#save-status').textContent = 'Match could not be saved.';
      if (!Number.isFinite(liveAt) && !Number.isFinite(deadSince) && !bowlingControls?.timing) {
        prepareDelivery(bowlingControls?.preview(mode));
        draw(-actors.bowler.approachTime);
      }
    },
    (positions) => checkField(positions, session.rules, fieldOver()),
    conditions,
  );
  fieldButton.hidden = menuFieldButton.hidden = !(savedMatch && userBowls && !retro);
  let fieldPausedMatch = false;
  function showFieldEditor() {
    if (!savedMatch || replay || session.batting.ended || fieldDialog.open) return;
    fieldPausedMatch = !pauseDialog.open;
    if (fieldPausedMatch) pauseMatch();
    fieldBowler = session.batting.bowler ?? played.field.bowler;
    const keeper = matchTeams
      ? practiceKeeper(matchTeams.fielding, fieldBowler)
      : played.field.keeper;
    editedPlayers = fieldIds.filter((id) => id !== fieldBowler && id !== keeper);
    const spin =
      session.batting.bowler === played.field.bowler
        ? Boolean(activeBowl?.style)
        : bowlingProfile()?.kind === 'spin';
    const kind = spin ? 'spin' : 'pace';
    const automatic = fieldPositions(
      chooseField(session.rules, fieldOver(), kind, true, true),
      'right',
      kind,
    );
    const plan = savedMatch.fieldPlan;
    const savedPositions = editedPlayers.flatMap((id) => {
      const point = fieldPlanPosition(plan, id, fieldBowler);
      return point ? [point] : [];
    });
    const usePlan =
      savedPositions.length === 9 && !checkField(savedPositions, session.rules, fieldOver()).error;
    const positions = (usePlan ? savedPositions : automatic).map((point, index) => ({
      ...point,
      name: kits[editedPlayers[index] ?? -1]?.name ?? 'Fielder',
    }));
    openFieldEditor(positions, {
      leftHanded: selectedHand(session.batting.striker) === 'left',
      spin,
      fixedPositions: [
        { ...(played.field.track.get(played.field.bowler)?.keys[0] ?? { x: 0, z: 4 }), label: 'B' },
        { ...keeperPosition(spin), label: 'K' },
      ],
      automatic,
      choice: (usePlan && plan?.choice) || 'automatic',
      nextBall: Number.isFinite(liveAt) || Number.isFinite(deadSince),
    });
  }
  fieldButton.addEventListener('click', showFieldEditor);
  menuFieldButton.addEventListener('click', showFieldEditor);
  fieldDialog.addEventListener('close', () => {
    if (fieldPausedMatch) resumeMatch();
  });

  statsButton.addEventListener('click', () => {
    if (Number.isFinite(liveAt) || replay || reviewDialog.open) return;
    cancelAnimationFrame(resetFrame);
    resetFrame = 0;
    const innings = inningsNumber();
    displayBroadcastStats(
      statsDialog,
      session.batting,
      broadcastBalls.filter((ball) => ball.innings === innings),
      totalOvers,
      batters.map(({ name }) => name),
      kits[session.batting.bowler ?? 9]?.name || 'Bowler',
      savedMatch ? session.batting.reviews[userBowls ? 1 : 0] : undefined,
      savedMatch?.match.innings,
      conditions,
    );
    statsDialog.showModal();
    focusStatsTab();
  });
  statsDialog.addEventListener('close', () => {
    statsButton.focus();
    if (autoNext.checked && !session.batting.ended) scheduleReset();
  });

  skipReaction.addEventListener('click', () => {
    if (skipReaction.hidden || pauseDialog.open || !Number.isFinite(liveAt)) return;
    cancelAnimationFrame(flightFrame);
    completeDelivery();
  });

  function completeDelivery() {
    skipReaction.hidden = true;
    const evidence = played.result.lbw;
    const outcome = provisionalOutcome();
    if (
      savedMatch &&
      appealing &&
      evidence &&
      evidence.hitting &&
      session.preview(outcome).legal &&
      !session.batting.freeHit
    ) {
      const side = userBowls ? 'fielding' : 'batting';
      const eligible = userBowls ? !evidence.onFieldOut : evidence.onFieldOut;
      const remaining = session.batting.reviews[userBowls ? 1 : 0];
      if (eligible && remaining > 0) {
        review = { evidence, outcome, side };
        reviewCall.textContent = `On-field decision ${evidence.onFieldOut ? 'OUT' : 'NOT OUT'} · ${remaining} ${remaining === 1 ? 'review' : 'reviews'} left`;
        reviewEvidence.hidden = true;
        reviewDecision.hidden = false;
        reviewContinue.textContent = 'Play on';
        reviewDialog.showModal();
        return;
      }
    }
    finish(outcome);
  }
  reviewDecision.addEventListener('click', () => {
    if (!review || !savedMatch || reviewDecision.hidden) return;
    const { evidence, side } = review;
    const successful = evidence.onFieldOut !== evidence.out;
    if (!useReview(savedMatch.match, side, successful)) return;
    review.outcome = played.result.outcome;
    reviewCall.textContent = `${successful ? 'Decision overturned' : 'Decision stands'} · ${evidence.out ? 'OUT' : 'NOT OUT'}`;
    const pitch = played.result.pitched;
    drawBallTracking(get<HTMLCanvasElement>('#review-track'), played.frames, evidence, pitch);
    const zones = [
      `Pitching · ${evidence.pitched?.replaceAll('-', ' ') ?? 'full toss'}`,
      `Impact · ${evidence.impact.replaceAll('-', ' ')}`,
      `Wickets · ${evidence.hitting ? 'hitting' : 'missing'}`,
    ];
    get('#review-zones').replaceChildren(
      ...zones.map((zone) => {
        const item = document.createElement('li');
        item.textContent = zone;
        return item;
      }),
    );
    reviewEvidence.hidden = false;
    reviewDecision.hidden = true;
    reviewContinue.textContent = 'Continue';
    reviewContinue.focus();
  });
  reviewDialog.addEventListener('close', () => {
    if (!review) return;
    const { outcome } = review;
    review = undefined;
    finish(outcome);
  });

  function startReplay() {
    if (replay || Number.isFinite(liveAt) || watchReplay.hidden || pauseDialog.open) return;
    clearPresentation();
    const record = recordReplay(played, actors.bowler.approachTime, deadAt);
    const original = played;
    const restoreResult = resultDialog.open;
    if (restoreResult) resultDialog.close();
    cancelAnimationFrame(resetFrame);
    resetFrame = 0;
    replay = {
      record,
      original,
      shownAt: lastFlight,
      shownWalk: lastWalk,
      shownSpin: orientation.clone(),
      restoreResult,
      elapsed: 0,
      frame: 0,
      tick: performance.now(),
    };
    if (renderStats) screen.dataset.replayOriginalHash = deliveryHash(original);
    played = record.source;
    screen.dataset.replay = '';
    replayControls.hidden = false;
    pauseReplay.textContent = 'Pause replay';
    skipReplay.focus();
    draw(record.start, undefined, replayAngle.value as BroadcastView);
    replay.frame = requestAnimationFrame(replayFrame);
  }

  function replayFrame(now: number) {
    if (!replay) return;
    replay.elapsed += ((now - replay.tick) / 1000) * Number(replaySpeed.value);
    replay.tick = now;
    const time = replayTime(replay.record, replay.elapsed);
    draw(time, undefined, replayAngle.value as BroadcastView);
    if (time >= replay.record.end) finishReplay();
    else replay.frame = requestAnimationFrame(replayFrame);
  }

  function finishReplay() {
    if (!replay) return;
    const { record, original, shownAt, shownWalk, shownSpin, restoreResult, frame } = replay;
    cancelAnimationFrame(frame);
    if (renderStats) screen.dataset.replayHash = deliveryHash(record.source);
    replay = undefined;
    background.resume();
    played = original;
    delete screen.dataset.replay;
    replayControls.hidden = true;
    pathIndex = 0;
    lastFlight = shownAt;
    orientation.copy(shownSpin);
    draw(shownAt, shownWalk);
    if (restoreResult) {
      resultDialog.showModal();
      resultReplay.focus();
    } else {
      (touchPlay ? pauseButton : watchReplay).focus();
      if (autoNext.checked && !session.batting.ended) scheduleReset();
    }
  }

  watchReplay.addEventListener('click', () => {
    if (touchPlay && pauseDialog.open) {
      pauseDialog.close('replay');
      audio.setPaused(false);
    }
    startReplay();
  });
  resultReplay.addEventListener('click', startReplay);
  skipReplay.addEventListener('click', finishReplay);
  pauseReplay.addEventListener('click', () => {
    if (!replay) return;
    if (replay.frame) {
      cancelAnimationFrame(replay.frame);
      replay.frame = 0;
      pauseReplay.textContent = 'Resume replay';
    } else {
      replay.tick = performance.now();
      replay.frame = requestAnimationFrame(replayFrame);
      pauseReplay.textContent = 'Pause replay';
    }
  });

  function choose(
    command: PlayerShot,
    keyAt?: number,
    source: 'direct' | 'touch' | 'queued' = 'direct',
  ) {
    const touch = source === 'touch';
    const revising = choice && keyAt !== undefined && keyAt === previousKeyAt;
    if (!Number.isFinite(liveAt) || (choice && !revising) || pauseDialog.open) return;
    const now = performance.now();
    const shotAt = presentedBattingTime(now);
    const time = deliveryTime(shotAt);
    if (revising && time > keyLockAt) return;
    const placed = !retro && choosePlacedStroke(command, incomingFrames, strikerHand);
    const shot = {
      ...command,
      stroke: placed && placed.stroke !== 'leave' ? placed.stroke : command.stroke,
    };
    // On an early commitment the first beat is a step, moving both the
    // collision plane and the clip. A later loft stays at the crease.
    const step =
      (tactical || quickPlay) &&
      !shot.advance &&
      shot.lofted &&
      advanceWindow &&
      time <= advanceWindow.ideal - 0.08 &&
      activeFeed &&
      feedControl.value === 'mixed' &&
      stepOut(
        shot,
        activeFeed.intent,
        savedMatch?.bowlingSeed ?? 1,
        session.attempts,
        !!activeFeed.style,
      );
    const window =
      (shot.advance || step ? advanceWindow : windows.get(shot.stroke)) ??
      practiceWindow(
        practiceArrival(incomingFrames, shot.stroke, played.result.batterHit, !retro, shot.advance),
        mode,
      );
    const ideal = window.ideal - (step ? 0.14 : 0);
    const expected = ideal + PRACTICE_TIMING[mode].lead;
    if (time < window.opens) {
      if (!revising && (touch || time >= (retro ? window.opens - 0.14 : -0.12)))
        queuedShot = {
          shot,
          keyAt,
          touch,
          playAt: touch && mode === 'casual' ? ideal : window.opens,
        };
      return;
    }
    queuedShot = undefined;
    const pressed = keyAt === undefined ? time : deliveryTime(presentedBattingTime(keyAt));
    const swingAt = Math.max(window.opens, pressed);
    if (swingAt > window.closes) {
      if (revising) return;
      tooLate = true;
      earlyLate = swingAt - ideal;
      return;
    }
    if (step) shot.advance = true;
    const timingError = practiceSwingError(swingAt, expected, mode);
    const { striker } = actors;
    const next = practiceDelivery(session.attempts, mode, shot, timingError, options());
    const event = next.result.contact;
    const swingTime = event?.impact ? Math.min(time, event.time - 0.018) : time;
    if (swingTime < time - 0.07 || (revising && swingTime < lastFlight)) {
      if (revising) return;
      tooLate = true;
      earlyLate = swingAt - ideal;
      return;
    }
    stopPendingContact?.();
    stopPendingContact = undefined;
    played = next;
    activeShot = shot;
    swingError = timingError;
    earlyLate = swingAt - ideal;
    planField();
    const chosen = played.result.contact;
    const start = swingTime - 0.018;
    before.copy(striker.bat.position);
    inputAt = now;
    liveAt += now - shotAt + ((time - swingTime) * 1000) / (playbackSpeed() * flightSpeed());
    choice = true;
    previousKeyAt = keyAt;
    keyLockAt = (chosen?.impact ? chosen.time : expected + timingError) - 0.022;
    screen.dataset.stroke = shot.stroke;
    if (renderStats) {
      screen.toggleAttribute('data-pushed', !!shot.checked);
      screen.toggleAttribute('data-stepped', !!step);
    }
    if (renderStats && shot.aim) {
      screen.dataset.shotAim = `${shot.aim.x.toFixed(2)},${shot.aim.z.toFixed(2)}`;
    }
    if (renderStats) {
      const hit = chosen?.impact;
      const after = hit && played.frames.find(({ time }) => time >= chosen.time + 0.03);
      if (hit && after)
        screen.dataset.shotExit = `${(after.pos.x - hit.centre.x).toFixed(3)},${(after.pos.z - hit.centre.z).toFixed(3)}`;
      else delete screen.dataset.shotExit;
    }
    pathIndex = 0;
    striker.plan(
      shot.stroke,
      start,
      chosen?.impact ? chosen.time : Math.max(swingTime + 0.105, expected + timingError),
      chosen?.impact ?? null,
      retro ? undefined : shot,
    );
    playShot.disabled = true;
    delete screen.dataset.touchShot;
    for (const button of arrowButtons) button.disabled = true;
    for (const { button } of shots) button.disabled = true;
    cue.classList.remove('playing');
    cue.textContent = 'Shot played';
    // Direct input needs immediate feedback. A queued shot is already inside frame().
    if (source !== 'queued' || retro) draw(swingTime);
  }
  const currentRun = () => runFrameAt(played.field.running, lastFlight).current;
  const previewKeys = new Map<string, HTMLButtonElement>();
  for (const button of arrowButtons) previewKeys.set(button.dataset.batArrow!, button);
  for (const { button, stroke } of shots) {
    if (!button.hasAttribute('data-advance') && !button.hasAttribute('data-push'))
      previewKeys.set(stroke, button);
  }
  let pressed: HTMLButtonElement | undefined;
  function previewKey(key?: string) {
    pressed?.removeAttribute('data-press');
    pressed = key ? previewKeys.get(key) : undefined;
    pressed?.setAttribute('data-press', '');
    cue.toggleAttribute('data-press', !!key);
  }
  const battingControls = userBowls
    ? null
    : bindBattingInput(
        canvas,
        choose,
        () => strikerHand,
        () => Number.isFinite(liveAt) && !choice && !pauseDialog.open,
        !retro,
        previewKey,
      );
  playShot.addEventListener('click', () => choose({ stroke: 'straight-drive', lofted: false }));
  function tapShot(button: HTMLButtonElement, shot: PlayerShot) {
    const previous = queuedShot;
    choose(shot, undefined, touchBatting ? 'touch' : 'direct');
    if (touchBatting && queuedShot?.touch && queuedShot !== previous) {
      shotControls.querySelector('[data-queued]')?.removeAttribute('data-queued');
      button.dataset.queued = '';
      cue.textContent = 'Shot queued';
    }
  }
  function steer(button: HTMLButtonElement, shot: PlayerShot) {
    tapShot(button, {
      ...shot,
      stroke: button.dataset.shot === 'pull' ? 'pull' : shot.stroke,
      lofted: button.dataset.shot === 'lofted-drive',
      checked: button.hasAttribute('data-push'),
    });
  }
  const ring = touchBatting
    ? bindShotRing(
        shotControls,
        () => strikerHand,
        (shot) => {
          if (choice || !Number.isFinite(liveAt) || pauseDialog.open) return;
          if (!shot) {
            if (queuedShot?.touch) queuedShot = undefined;
            shotControls.querySelector('[data-queued]')?.removeAttribute('data-queued');
            return;
          }
          const button = shotControls.querySelector<HTMLButtonElement>(
            '[data-touch-bat][data-queued]',
          );
          if (button) steer(button, shot);
          else {
            shotControls.querySelector('[data-queued]')?.removeAttribute('data-queued');
            choose(shot, undefined, 'touch');
          }
        },
      )
    : undefined;
  for (const { button, stroke } of shots)
    button.addEventListener('click', () => {
      if (ring?.shot && button.hasAttribute('data-touch-bat')) {
        steer(button, ring.shot);
        return;
      }
      tapShot(
        button,
        button.hasAttribute('data-advance')
          ? advancingLoft
          : button.hasAttribute('data-push')
            ? pushShot
            : { stroke, lofted: stroke === 'lofted-drive' },
      );
    });
  for (const button of arrowButtons)
    button.addEventListener('click', () => {
      ring?.reset();
      tapShot(button, arrowShot(button.dataset.batArrow as BattingArrow, strikerHand));
    });
  const callRun = (action?: RunCommand['action']) => {
    const current = currentRun();
    if (
      !Number.isFinite(liveAt) ||
      pauseDialog.open ||
      lastFlight >= deadAt ||
      userBowls ||
      !current?.available ||
      current.returning
    )
      return;
    if (action === 'run' && (current.queued || (retro && current.active))) return;
    if ((runCommands.at(-1)?.time ?? -Infinity) > lastFlight) return;
    runCommands.push({
      time: lastFlight + 1e-6,
      action: action ?? (current.active ? 'cancel' : 'run'),
    });
    played = practiceDelivery(session.attempts, mode, activeShot, swingError, options());
    pathIndex = 0;
    planField();
  };
  runAction.addEventListener('click', () =>
    callRun(retro && currentRun()?.active ? 'hold' : 'run'),
  );
  holdAction.addEventListener('click', () => callRun('cancel'));
  stopAction.addEventListener('click', () => callRun('hold'));
  function dive(direction: DiveCommand['direction'], key: DiveDirection) {
    const { contact } = played.result;
    if (
      !Number.isFinite(liveAt) ||
      lastFlight >= deadAt ||
      !contact?.impact ||
      lastFlight <= contact.time ||
      lastFlight - (diveCommands.at(-1)?.time ?? -Infinity) < 0.75
    )
      return;
    diveCommands.push({ time: lastFlight + 1e-6, direction });
    played = practiceDelivery(session.attempts, mode, activeShot, swingError, options());
    pathIndex = 0;
    planField();
    if (
      [...played.field.track.values()].some(
        ({ dives }) => (dives?.at(-1)?.time ?? -Infinity) > lastFlight,
      )
    )
      screen.dataset.dive = { left: 'ArrowLeft', right: 'ArrowRight', up: 'ArrowUp' }[key];
  }

  for (const button of diveControls.querySelectorAll<HTMLButtonElement>('[data-dive]')) {
    button.addEventListener('click', () => {
      const direction = button.dataset.dive as DiveDirection;
      dive(DIVE_DIRECTIONS[direction], direction);
      canvas.focus();
    });
  }

  function prepareDelivery(bowl?: ReturnType<typeof selectBowling>) {
    if (session.batting.ended) {
      session = createPracticeInnings(totalOvers, bowlerOrder);
      if (!savedMatch) broadcastBalls.length = 0;
      updateMatchScore();
      screen.dataset.legal = '0';
      screen.dataset.attempts = '0';
    }
    strikerHand = selectedHand(session.batting.striker);
    for (const button of arrowButtons) {
      const direction = button.dataset.batArrow as BattingArrow;
      const label = button.querySelector('span');
      if (label && (direction === 'left' || direction === 'right')) {
        const stroke = arrowShot(direction, strikerHand).stroke;
        const name = stroke === 'cover-drive' ? 'Off-side drive' : 'Leg-side drive';
        label.textContent = name;
        const guideLabel = pauseDialog.querySelector(`[data-key-label="${direction}"] span`);
        if (guideLabel) guideLabel.textContent = name;
      }
      button.disabled = true;
    }
    if (savedMatch) {
      const { off, leg } = wideGuides(strikerHand, undefined, true);
      markings.wide(off, leg);
    }
    activeFeed = incomingFeed();
    const incoming = bowl ?? activeFeed;
    resetActors = undefined;
    actors = lineup(incoming?.hand === 'left');
    activeEnd = session.end;
    ground.setStrikerEnd(activeEnd === 1);
    screen.dataset.bowlingEnd = String(activeEnd);
    const { bowler, striker } = actors;
    mode = assist.value as PracticeAssist;
    activeShot = undefined;
    activeBowl = bowl;
    swingError = 0;
    runCommands.length = 0;
    diveCommands.length = 0;
    delete screen.dataset.dive;
    delete screen.dataset.landing;
    activeField = !retro && userBowls ? savedMatch?.fieldPlan : undefined;
    played = practiceDelivery(session.attempts, mode, undefined, undefined, options());
    incomingFrames = played.frames;
    planField();
    windows.clear();
    for (const stroke of [
      'straight-drive',
      'cover-drive',
      'square-drive',
      'on-drive',
      'forward-defence',
      ...shots.map(({ stroke }) => stroke),
    ] as const) {
      windows.set(
        stroke,
        practiceWindow(
          practiceArrival(played.frames, stroke, played.result.batterHit, !retro && !userBowls),
          mode,
        ),
      );
    }
    advanceWindow = retro
      ? undefined
      : practiceWindow(
          practiceArrival(incomingFrames, 'lofted-drive', played.result.batterHit, true, true),
          mode,
        );
    lastShotWindow = Math.max(...[...windows.values()].map(({ closes }) => closes));
    speedReadout.hidden = true;
    showsHint = played.result.pitched !== null;
    bounceAt = played.result.pitchTime ?? Infinity;
    markings.landing(played.result.pitched);
    choice = false;
    queuedShot = undefined;
    previousKeyAt = undefined;
    keyLockAt = -Infinity;
    tooLate = false;
    earlyLate = 0;
    pathIndex = 0;
    lastFlight = 0;
    if (touchBatting) shotControls.querySelector('[data-queued]')?.removeAttribute('data-queued');
    striker.reset();
    const style = incoming?.style === 'off' ? 'Bowling_Off_Spin' : 'Bowling_Leg_Spin';
    const launch = played.frames[0];
    const rhythm = savedMatch
      ? 1.03 + ((kits[session.batting.bowler ?? 9]?.number ?? 1) % 5) * 0.08
      : undefined;
    const player =
      !retro && (savedMatch || quickPlay) ? fieldManners[session.batting.bowler ?? 9] : undefined;
    const action = player?.bowlingAction ?? 0;
    const take = deliveryClip(
      bowlingClips,
      incoming?.style ? style : 'Bowling_Pace_Delivery',
      action,
    );
    if (!take || !launch) throw new Error('Missing bowling take or launch');
    if (renderStats) screen.dataset.deliveryClip = take.name;
    const profile = bowlingProfile();
    bowler.configure(
      take,
      launch.pos,
      incoming?.hand,
      rhythm,
      Boolean(savedMatch),
      action,
      retro ? undefined : approachClip(bowlingClips, incoming?.style ?? null, action),
      !retro
        ? bowlingRhythm(
            (incoming?.style ? profile?.kmh : (profile?.paceKmh ?? profile?.kmh)) ??
              incoming?.intent.kmh ??
              135,
            incoming?.style ?? null,
            action,
            player?.cadence ?? 0,
          )
        : undefined,
    );
    resetBowlerMark.copy(bowler.followPosition);
    striker.lookDownPitch(launch.pos);
    screen.dataset.bowlerArm = incoming?.hand ?? 'right';
    screen.dataset.bowlingStyle = incoming?.style ?? 'pace';
    framingReleaseX = bowlingReleaseX(currentBowlerHand(), 'over');
    // The framing stays with the bowler; the partner clears the actual approach lane.
    const approachX = incoming?.intent.crease
      ? bowlingReleaseX(incoming.hand, incoming.intent.crease)
      : framingReleaseX;
    nonStrikerMark.x = approachX > 0 ? -1.45 : 1.45;
    screen.dataset.nonStrikerLane = String(nonStrikerMark.x);
    if (bowl) {
      bowlingTiming = bowl.timing;
      const { stroke } = played.batting;
      const contact = played.result.contact;
      const event = contact?.impact
        ? contact.time
        : practiceArrival(played.frames, stroke, played.result.batterHit);
      if (stroke !== 'leave') {
        striker.plan(
          stroke,
          Math.max(0, event - (played.batting.advance ? 0.34 : 0.22)),
          event,
          contact?.impact ?? null,
          played.batting,
        );
        choice = true;
      }
    }
  }

  function startDelivery(bowl?: ReturnType<typeof selectBowling>) {
    if (replay || reviewDialog.open || statsDialog.open || fieldDialog.open) return;
    statsButton.hidden = true;
    watchReplay.hidden = true;
    resultReplay.hidden = true;
    const input = performance.now();
    if (Number.isFinite(liveAt) || pauseDialog.open || resultDialog.open) return;
    if (installFaces) {
      installFaces();
      preparedBatter = -1;
      if (renderStats) screen.dataset.portraits = 'close';
      installFaces = undefined;
    }
    const captures = motion?.beginBall();
    if (captures) {
      const library = new Map(captures.map((clip) => [clip.name, clip]));
      if (reducedMotion) library.delete('Batter_Wait');
      playerReactions.clear();
      playerReactions = createPlayerReactions([...reactionClips, ...officialClips], library);
      fieldingClips.set('Keeper_Sidestep', library.get('Keeper_Sidestep')!);
      for (const official of officials) official.installCalls(library);
      if (!reducedMotion) for (const actor of bowlingActors) actor.motion.installRoutines(library);
      for (const actor of battingActors)
        for (const runner of actor.runners) runner.motion.installRunning(library);
      for (const clip of captures) {
        if (
          reducedMotion &&
          ['Batting_Stance_Loop', 'Idle_Loop', 'Walk_Loop'].includes(clubBase(clip.name))
        )
          continue;
        if (
          clip.name.startsWith('Approach_') ||
          (clip.name.startsWith('Bowling_') && clip.name !== 'Bowling_Appeal')
        )
          bowlingClips.set(clip.name, clip);
        else if (clip.name.startsWith('Batting_'))
          for (const { stroke } of battingActors) stroke.installStroke(clip);
        else if (fieldingClips.has(clip.name)) fieldingClips.set(clip.name, clip);
      }
      if (renderStats) screen.dataset.clubMotion = 'ready';
    }
    battingControls?.reset();
    ring?.reset();
    prepareDelivery(bowl);
    clearPresentation();
    cue.textContent = '';
    feedback.hidden = true;
    next.disabled = true;
    next.hidden = true;
    playShot.hidden = userBowls || touchBatting;
    screen.toggleAttribute('data-touch-shot', touchBatting);
    playShot.disabled = true;
    assist.disabled = true;
    returnEnd.disabled = true;
    handControl.disabled = true;
    feedControl.disabled = true;
    delete screen.dataset.inputResponse;
    delete screen.dataset.commentaryDelay;
    delete screen.dataset.boundaryAge;
    delete screen.dataset.catchAge;
    delete screen.dataset.roofHit;
    commentaryBall++;
    pressure =
      retro || session.batting.target === null
        ? 0
        : chasePressure(
            session.batting.target - session.batting.runs,
            totalOvers * session.rules.ballsPerOver - session.batting.legalBalls,
          );
    announcedBoundary = false;
    reactedToChase = false;
    announcedWicket = false;
    caption.textContent = '';
    stopPendingContact?.();
    stopPendingContact = undefined;
    delete screen.dataset.stroke;
    screen.removeAttribute('data-pushed');
    screen.removeAttribute('data-stepped');
    delete screen.dataset.shotAim;
    delete screen.dataset.shotExit;
    canvas.focus();
    audio.startMatch();
    fps?.();
    if (fpsLabel) fpsLabel.textContent = '';
    liveAt = performance.now();
    lastFlightFrameAt = liveAt;
    if (Number.isFinite(deadSince))
      screen.dataset.resetDelay = ((liveAt - deadSince) / 1000).toFixed(3);
    deadSince = Number.NaN;
    if (bowl) {
      const landing = played.result.pitched;
      screen.dataset.landing = landing ? `${landing.x},${landing.z}` : '';
      if (!landing) cue.textContent = `${bowl.timing} · Full toss`;
      else if (bowl.timing !== 'On time') cue.textContent = `${bowl.timing} · Bounce adjusted`;
      draw(-actors.bowler.approachTime);
      screen.dataset.releaseResponse = (performance.now() - input).toFixed(1);
    }
    flightFrame = requestAnimationFrame(frame);
  }

  let lastSelectedBowler: number | null = null;
  function selectBowlerStyle() {
    const profile = bowlingProfile();
    if (savedMatch && bowlingControls && profile && session.batting.bowler !== lastSelectedBowler) {
      bowlingControls.setBowler(profile);
      lastSelectedBowler = session.batting.bowler;
    }
  }

  const mobileBowlLabel = () => (assist.value === 'casual' ? 'Bowl' : 'Start timing');

  function advanceDelivery(aimFirst = false) {
    if (replay || reviewDialog.open || statsDialog.open || fieldDialog.open) return;
    clearPresentation();
    statsButton.hidden = true;
    watchReplay.hidden = true;
    resultReplay.hidden = true;
    cancelAnimationFrame(resetFrame);
    resetFrame = 0;
    if (!bowlingControls) {
      startDelivery();
      return;
    }
    if (!bowlingControls.timing) {
      const showAim =
        touchBowling && (aimFirst || !bowlingControls.aiming || session.batting.ended);
      if (touchBowling && !showAim && assist.value === 'casual') {
        bowlingControls.bowlCasual();
        return;
      }
      if (showAim) deadSince = Number.NaN;
      selectBowlerStyle();
      prepareDelivery(bowlingControls.preview(assist.value as PracticeAssist));
      bowlingControls.ready();
      draw(-actors.bowler.approachTime);
      screen.dataset.phase = 'aim';
      if (showAim) {
        next.textContent = mobileBowlLabel();
        return;
      }
    }
    if (!bowlingControls.press(assist.value as PracticeAssist, playbackSpeed())) return;
    feedback.hidden = true;
    assist.disabled = true;
    next.textContent = 'Release ball';
    canvas.focus();
  }
  next.addEventListener('click', (event) => {
    if (event.isTrusted) void audio.unlock();
    if (awaitingStart) {
      awaitingStart = false;
      pauseDialog.close('start');
      next.classList.remove('primary');
      playShot.before(next);
      resumeButton.hidden = false;
      pauseTitle.textContent = 'Play paused';
      get('#toss-face').textContent = get('#toss-role').textContent = '';
      tossOptions.hidden = true;
      if (!retro && savedMatch && session.attempts === 0) {
        introduceOpening();
        return;
      }
      if (touchBowling) {
        advanceDelivery(true);
        return;
      }
    }
    advanceDelivery();
  });
  const soundButton = get<HTMLButtonElement>('#toggle-sound');
  const soundControl = get<HTMLInputElement>('#sound');
  function setSound(enabled: boolean, gesture = false) {
    soundControl.checked = enabled;
    soundButton.setAttribute('aria-pressed', String(enabled));
    soundButton.textContent = enabled ? 'Sound on' : 'Sound off';
    audio.setMuted(!enabled);
    if (enabled && gesture) void audio.unlock();
  }
  setSound(readPreferences().sound);
  soundControl.addEventListener('change', (event) =>
    setSound(soundControl.checked, event.isTrusted),
  );
  soundButton.addEventListener('click', (event) =>
    setSound(!soundControl.checked, event.isTrusted),
  );
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
      stopPendingContact?.();
      stopPendingContact = undefined;
    }
    audio.setHidden(document.hidden);
  });
  window.addEventListener('pagehide', (event) => {
    if (!event.persisted) {
      audio.dispose();
      contactShadows?.dispose();
      graphics.dispose();
    }
  });
  function pauseMatch() {
    pausedAt = performance.now();
    battingControls?.reset();
    wasResetting = resetFrame !== 0;
    cancelAnimationFrame(resetFrame);
    cancelAnimationFrame(flightFrame);
    resetFrame = 0;
    bowlingControls?.pause();
    stopPendingContact?.();
    stopPendingContact = undefined;
    audio.setPaused(true);
  }
  pauseButton.addEventListener('click', () => {
    pauseDialog.returnValue = '';
    pauseMatch();
    pauseDialog.showModal();
    resumeButton.focus();
  });
  pauseDialog.addEventListener('cancel', (event) => {
    if (awaitingStart) event.preventDefault();
  });
  function resumeMatch() {
    const elapsed = performance.now() - pausedAt;
    audio.setPaused(false);
    bowlingControls?.resume(elapsed);
    if (touchBowling && bowlingControls?.aiming && !bowlingControls.timing)
      next.textContent = mobileBowlLabel();
    if (Number.isFinite(deadSince)) deadSince += elapsed;
    if (Number.isFinite(liveAt)) {
      fps?.();
      liveAt += elapsed;
      lastFlightFrameAt = performance.now();
      flightFrame = requestAnimationFrame(frame);
    } else if (wasResetting && autoNext.checked) {
      resetAt += elapsed;
      resetFrame = requestAnimationFrame(reset);
    } else if (autoNext.checked && Number.isFinite(deadSince) && !session.batting.ended) {
      scheduleReset();
    }
  }
  pauseDialog.addEventListener('close', () => {
    if (pauseDialog.returnValue !== 'start' && pauseDialog.returnValue !== 'replay') resumeMatch();
  });
  resultDialog.addEventListener('cancel', (event) => {
    if (savedMatch || lesson) event.preventDefault();
  });
  get('#play-again').addEventListener('click', (event) => {
    event.preventDefault();
    if (lesson) {
      location.assign(lesson === 'batting' ? '?lesson=bowling' : import.meta.env.BASE_URL);
      return;
    }
    if (savedMatch) {
      if (savedMatch.stage === 'result') {
        location.assign(
          `${import.meta.env.BASE_URL}${retro ? '?edition=1997&preview=1997' : ''}#match-setup`,
        );
      } else {
        savedMatch.stage = 'play';
        if (storeMatch(savedMatch)) location.reload();
        else
          get('#result-score').textContent =
            'Could not save the innings. Check your browser storage.';
      }
      return;
    }
    resultDialog.close();
    advanceDelivery();
  });
  function send(action: Action, repeat: boolean, fast: boolean, aimStep = 1, keyboard = false) {
    if (replay) {
      if (action === 'pause' && !repeat) finishReplay();
      return action === 'pause';
    }
    if (presentation && action === 'right' && !repeat) {
      endPresentation(true);
      return true;
    }
    if (presentation?.finish) return false;
    if (
      pauseDialog.open ||
      resultDialog.open ||
      reviewDialog.open ||
      statsDialog.open ||
      fieldDialog.open
    )
      return false;
    if (!skipReaction.hidden && action === 'right' && !repeat) {
      skipReaction.click();
      return true;
    }
    if (action === 'left' || action === 'right' || action === 'up' || action === 'down') {
      if (bowlingControls) {
        if (!Number.isFinite(liveAt)) bowlingControls.aim(action, fast, aimStep);
        else if (!repeat && action !== 'down') dive(DIVE_DIRECTIONS[action], action);
      } else if (!repeat) {
        if (
          (!retro || choice) &&
          currentRun()?.available &&
          (action === 'up' || action === 'down')
        ) {
          callRun(action === 'up' ? 'run' : fast ? 'hold' : 'cancel');
        } else {
          if (keyboard) battingControls?.keyDown(action, fast);
          else battingControls?.aim(action, fast);
        }
      }
      return true;
    }
    if (repeat) return true;
    if (action === 'pause') {
      if (pauseButton.hidden) return false;
      pauseButton.click();
    } else if (action === 'run') {
      callRun();
    } else if (action === 'primary' || action === 'loft') {
      if (!next.hidden && !next.disabled) {
        if (navigator.userActivation?.isActive) void audio.unlock();
        advanceDelivery();
      } else if (canPush && keyboard && fast && action === 'primary') {
        choose(pushShot);
      } else {
        if (keyboard)
          battingControls?.keyDown(action === 'loft' ? 'lofted-drive' : 'straight-drive', fast);
        else
          battingControls?.shot(
            action === 'loft'
              ? { stroke: 'lofted-drive', lofted: true }
              : { stroke: 'straight-drive', lofted: false },
          );
      }
    } else if (keyboard) {
      battingControls?.keyDown(action, fast);
    } else {
      battingControls?.shot({ stroke: action, lofted: false });
    }
    return true;
  }
  bindKeys(
    keys,
    (action, repeat, fast, amount) => {
      if (
        document.activeElement?.matches('button, a[href]') &&
        (action === 'primary' || action === 'loft')
      )
        return false;
      return send(action, repeat, fast, amount, true);
    },
    () => battingControls?.reset(),
    (action) => battingControls?.keyUp(action),
  );
  bindPad((action, repeat) => {
    if (replay) {
      if (action === 'back' || action === 'pause') finishReplay();
      else navigatePad(action, replayControls);
      return;
    }
    const modal = [reviewDialog, statsDialog, fieldDialog, pauseDialog, resultDialog].find(
      ({ open }) => open,
    );
    if (modal) {
      if (action === 'back' || action === 'pause') {
        if (
          !(awaitingStart && modal === pauseDialog) &&
          !((savedMatch || lesson) && modal === resultDialog)
        )
          modal.close();
      } else navigatePad(action, modal);
      return;
    }
    if (action === 'back' || action === 'pause') {
      send('pause', repeat, false);
      return;
    }
    const focused = document.activeElement;
    if (focused === canvas && !userBowls && Number.isFinite(liveAt) && !choice) {
      if (action === 'previous' || action === 'next') {
        const step = action === 'previous' ? -1 : 1;
        controllerSelection =
          (controllerSelection + step + controllerShots.length) % controllerShots.length;
        const name = controllerShots[controllerSelection]?.replaceAll('-', ' ') ?? '';
        controllerShot.textContent = `A · ${name.charAt(0).toUpperCase() + name.slice(1)}`;
        controllerShot.hidden = false;
        return;
      }
      const stroke = controllerShots[controllerSelection];
      if (action === 'primary' && !repeat && stroke) {
        battingControls?.shot({ stroke, lofted: stroke === 'lofted-drive' });
        return;
      }
    }
    if (
      action === 'previous' ||
      action === 'next' ||
      (focused instanceof HTMLElement && focused.matches('button, select, a[href], input'))
    ) {
      navigatePad(action, screen);
      return;
    }
    send(action, repeat, false);
  });
  for (const control of [handControl, feedControl]) {
    control.addEventListener('change', () => {
      if (replay || Number.isFinite(liveAt) || (session.attempts !== 0 && !bowlingControls?.timing))
        return;
      prepareDelivery(bowlingControls?.preview(assist.value as PracticeAssist));
      draw(-actors.bowler.approachTime);
    });
  }
  autoNext.addEventListener('change', () => {
    if (
      autoNext.checked &&
      !session.batting.ended &&
      Number.isFinite(deadSince) &&
      !Number.isFinite(liveAt) &&
      !bowlingControls?.timing
    )
      scheduleReset();
  });

  function playbackSpeed() {
    return mode === 'casual' ? preferences.casualSpeed : 1;
  }

  function flightSpeed() {
    return savedMatch && (userBowls || mode !== 'casual') ? 1 : PRACTICE_TIMING[mode].speed;
  }

  function deliveryTime(at: number, impact?: number) {
    return practiceClock(
      ((at - liveAt) / 1000) * playbackSpeed() - actors.bowler.approachTime,
      mode,
      impact,
      batterPass,
      flightSpeed(),
    );
  }

  function presentedBattingTime(at: number) {
    if (
      (retro && !savedMatch) ||
      userBowls ||
      mode !== 'casual' ||
      choice ||
      lastFlight >= lastShotWindow
    )
      return at;
    // Preserve the batting cue through a slow frame in both Quick Play and saved matches.
    const releaseAt = liveAt + (actors.bowler.approachTime * 1000) / playbackSpeed();
    return Math.min(at, Math.max(releaseAt, lastFlightFrameAt) + 80);
  }

  function frame(now: number) {
    liveAt += now - presentedBattingTime(now);
    lastFlightFrameAt = now;
    let impact = played.result.contact?.impact ? played.result.contact.time : undefined;
    let time = deliveryTime(now, impact);
    if (queuedShot && time >= queuedShot.playAt) {
      choose(queuedShot.shot, queuedShot.keyAt, 'queued');
      impact = played.result.contact?.impact ? played.result.contact.time : undefined;
      time = deliveryTime(now, impact);
    }
    const contact = played.result.contact;
    if (userBowls) {
      const hideDives = !contact?.impact || time <= contact.time || time >= deadAt;
      if (diveControls.hidden !== hideDives) diveControls.hidden = hideDives;
    }
    if (contact?.impact && impact !== undefined && lastFlight < impact && !stopPendingContact) {
      const outputAt =
        liveAt + ((actors.bowler.approachTime + impact / flightSpeed()) * 1000) / playbackSpeed();
      if (outputAt - now <= 52) {
        stopPendingContact = audio.scheduleEffect(
          'bat',
          -contact.impact.centre.x / 3,
          outputAt + CONTACT_FRAME_OFFSET_MS,
        );
      }
    }
    if (!userBowls && !choice && time < deadAt) {
      const ready = (stroke: StrokeId) => {
        const window = windows.get(stroke);
        return !!window && time >= window.opens && time <= window.closes;
      };
      const arrowOpen = arrowButtons.some((button) => {
        const stroke = arrowShot(button.dataset.batArrow as BattingArrow, strikerHand).stroke;
        return ready(stroke);
      });
      let waiting = false;
      for (const window of windows.values()) {
        if (time < window.opens) {
          waiting = true;
          break;
        }
      }
      const nextCue = queuedShot?.touch
        ? 'Shot queued'
        : arrowOpen
          ? 'Play now'
          : waiting
            ? 'Get ready'
            : '';
      if (cue.textContent !== nextCue) cue.textContent = nextCue;
      cue.classList.toggle('playing', arrowOpen);
      const disabled = !ready('straight-drive');
      if (playShot.disabled !== disabled) playShot.disabled = disabled;
      for (const button of arrowButtons) {
        const stroke = arrowShot(button.dataset.batArrow as BattingArrow, strikerHand).stroke;
        const window = windows.get(stroke);
        const blocked = !(touchBatting ? window && time <= window.closes : ready(stroke));
        if (button.disabled !== blocked) button.disabled = blocked;
        if (touchBatting) button.toggleAttribute('data-in-window', ready(stroke));
      }
      for (const { button, stroke } of shots) {
        if (touchBatting && button.hasAttribute('data-touch-bat')) {
          const window = windows.get(stroke);
          const blocked = !(window && time <= window.closes);
          if (button.disabled !== blocked) button.disabled = blocked;
          button.toggleAttribute('data-in-window', ready(stroke));
        } else {
          const blocked = button.hasAttribute('data-advance')
            ? !advanceWindow || time < advanceWindow.opens || time > advanceWindow.closes
            : !ready(stroke);
          if (button.disabled !== blocked) button.disabled = blocked;
        }
      }
    } else if (impact !== undefined && time >= impact && time < deadAt) {
      const shot = activeShot?.checked
        ? 'Push'
        : sentenceCase(played.batting.stroke.replaceAll('-', ' '));
      const strike = coverage.roofs.some((hit) => time >= hit.time && time < hit.time + 0.85)
        ? 'Off the roof · Ball live'
        : (matchBroadcast ? shot + ' · ' : '') +
          contactLabel(played.result.contact, !retro && !userBowls);
      if (cue.textContent !== strike) cue.textContent = strike;
    }
    if (touchBatting && (time > lastShotWindow || time >= deadAt)) delete screen.dataset.touchShot;
    if (played.fieldReturn && time >= deadAt && time < resultAt) {
      if (cue.textContent !== 'Returning ball') cue.textContent = 'Returning ball';
    }
    if (time >= deadAt && !Number.isFinite(deadSince)) deadSince = now;
    draw(time);
    const rate = fps?.(now);
    if (fpsLabel && rate !== undefined) fpsLabel.textContent = rate + ' FPS';
    const until = Math.max(
      SHOW_UNTIL,
      resultAt + Math.max(0.35, coverage.hold),
      Number.isFinite(celebrateAt) ? celebrateAt + 1.65 : 0,
      Number.isFinite(boundaryAt)
        ? boundaryAt + (milestone === 100 ? 3.2 : milestone === 50 ? 2.7 : 1.65)
        : 0,
      ...signals.map(({ end }) => end),
    );
    if (time < until) flightFrame = requestAnimationFrame(frame);
    else completeDelivery();
  }
  window.addEventListener('resize', () => {
    if (replay) draw(lastFlight, undefined, replayAngle.value as BroadcastView);
    else if (!Number.isFinite(liveAt))
      draw(Number.isFinite(deadSince) ? lastFlight : -actors.bowler.approachTime, lastWalk);
  });

  selectBowlerStyle();
  prepareDelivery(bowlingControls?.preview(assist.value as PracticeAssist));
  if (
    retro &&
    savedMatch?.stage === 'play' &&
    !session.batting.legalBalls &&
    session.batting.bowler !== null
  ) {
    const { bowler, striker, nonStriker } = session.batting;
    const hand = (id: number) => (selectedHand(id) === 'left' ? 'LHB' : 'RHB');
    transitionText.textContent = `Opening bowler · ${bowlerIntro(bowler)}\nOpening batters · ${actors.names.striker} (${hand(striker)}) and ${actors.names.nonStriker} (${hand(nonStriker)})`;
    transition.hidden = false;
  }
  updateMatchScore();
  // Three packs expression textures on first draw. Prime the two optional
  // cutaways under the loading screen, before the player can start a delivery.
  if (squads.size) {
    pitchActors.visible = false;
    renderer.setScissor(0, 0, 1, 1);
    renderer.setScissorTest(true);
    for (const squad of squads.values()) {
      squad.group.visible = true;
      squad.sample(camera.camera, 0);
      renderer.render(scene, camera.camera);
      squad.group.visible = false;
    }
    renderer.setScissorTest(false);
    pitchActors.visible = true;
  }
  draw(-actors.bowler.approachTime);
  screen.dataset.phase = 'ready';
  loading.hidden = true;
  delete screen.dataset.loading;
  next.removeAttribute('aria-live');
  next.disabled = false;
  next.textContent = userBowls
    ? touchBowling
      ? 'Start bowling'
      : 'Start timing'
    : !retro || quickPlay || lesson
      ? 'Start batting'
      : START;
  pauseButton.hidden = false;
  statsButton.hidden = !broadcastBalls.length;
  updateLesson();
  const toss = savedMatch && openingToss(savedMatch);
  if (awaitingStart && (!savedMatch || savedMatch.stage === 'play')) {
    pauseTitle.textContent = lesson
      ? lesson === 'batting'
        ? 'Batting lesson'
        : 'Bowling lesson'
      : savedMatch
        ? 'Match controls'
        : quickPlay
          ? 'Quick Play'
          : userBowls
            ? 'Bowling practice'
            : 'Batting practice';
    resumeButton.hidden = true;
    next.classList.add('primary');
    if (toss && query.has('toss')) {
      get('#toss-face').textContent = toss.face;
      pauseTitle.textContent = toss.winner;
      const role = get('#toss-role');
      role.textContent = toss.action;
      role.after(next);
      tossOptions.hidden = false;
      tossOptions.onclick = () => {
        tossOptions.ariaExpanded = String(tossOptions.ariaExpanded !== 'true');
      };
    } else resumeButton.before(next);
    pauseDialog.showModal();
    next.focus();
  } else awaitingStart = false;
  if (savedMatch) {
    if (savedMatch.stage !== 'play') showMatchScorecard();
    else if (retro && toss) {
      cue.textContent = `${toss.face}. ${savedMatch.toss.playerWon ? 'You won the toss.' : 'The opposition won the toss.'}`;
    }
  }
}

if ((wantsRetro || query.get('edition') === '1997') && !isRetroPreview(query))
  location.replace(import.meta.env.BASE_URL + ORIGINAL_1997_PATH);
else if (wantsMatch && !savedMatch) location.replace(`${import.meta.env.BASE_URL}#match-setup`);
else
  void start().catch((error: unknown) => {
    console.error(error);
    loading.dataset.failed = '';
    loadingStatus.textContent = 'Could not load the cricket pitch.';
    loading.hidden = false;
  });
