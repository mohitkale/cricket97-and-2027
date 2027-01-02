import { fileURLToPath } from 'node:url';
import type { AxeResults } from 'axe-core';
import type { Page } from 'playwright-core';
import sharp from 'sharp';
import release from '../../package.json' with { type: 'json' };
import { OVER_CLIPS } from '../../src/anim/over-clips.ts';
import { TERRACES } from '../../src/game/stadium-seating.ts';
import { FEEDS } from '../../src/sim/contact/feeds.ts';

export interface Viewport {
  width: number;
  height: number;
}

interface ScenarioBase {
  /** Seconds of scene time covered by the capture. */
  duration: number;
  /** Record a shorter clip by sampling less often in scene time. */
  playbackRate?: number;
  viewport: Viewport;
  seed: number;
}

/** A scene from src/lab, addressed by name. Rendered by calling renderAt(t). */
export interface LabScenario extends ScenarioBase {
  kind: 'lab';
  scene: string;
}

/** An ordinary page driven under virtual time: used for the prototype. */
export interface PageScenario extends ScenarioBase {
  kind: 'page';
  path: string;
  hasTouch?: boolean;
  benchmark?: boolean;
  /** Milliseconds of virtual time per animation frame. Larger is faster to capture. */
  frameMs: number;
  /** Bring the page to the moment the capture should start. */
  setup(page: Page, advance: (ms: number) => Promise<void>): Promise<void>;
  verify?(page: Page, lastFrame?: Buffer): Promise<void>;
}

export type Scenario = LabScenario | PageScenario;

const PHONE_LANDSCAPE: Viewport = { width: 844, height: 390 };
/** Small on purpose: the prototype renders in software here, and every virtual frame is drawn. */
const SMALL_LANDSCAPE: Viewport = { width: 640, height: 360 };

// A queued shot and the handover to an automatic reset both run inside a
// delivery frame. Rendering twice costs two draws but displays only the last.
function watchDeliveryFrames(check: 'queued' | 'handover') {
  const data = document.querySelector<HTMLElement>('#practice')!.dataset;
  let frame = Number(data.renderFrame);
  function sample() {
    const next = Number(data.renderFrame);
    // The handover fixture also issues a direct click during flight, which
    // deliberately draws on input. Only count the frame completing the ball.
    if (check === 'queued' || data.phase === 'ready') {
      if (next > frame + 1) data.duplicateDraw = data.phase;
      if (data.phase === 'ready' && next === frame + 1) data.singleHandover = 'true';
    }
    frame = next;
    if (data.phase !== 'ready') requestAnimationFrame(sample);
  }
  requestAnimationFrame(sample);
}

async function checkLessonStart(page: Page, label: string, instruction: string) {
  const title = page.locator('#match-bottom .live-total p');
  const hint = page.locator('#help');
  if (
    (await page.locator('#pitch-loading').isVisible()) ||
    !(await title.isVisible()) ||
    (await title.textContent()) !== label ||
    !(await hint.isVisible()) ||
    !(await hint.textContent())?.includes(instruction) ||
    (await page.locator('#overs').textContent()) !== '0 / 3 balls'
  )
    throw new Error(`Missing live label, instructions or ball counter in ${label}`);
}

async function checkFirstLessonBall(page: Page) {
  const count = await page.locator('#overs').textContent();
  const stage = page.locator('#practice');
  if ((await stage.getAttribute('data-legal')) !== '1' || count !== '1 / 3 balls')
    throw new Error(
      `Expected one lesson ball, got ${count} at ${await stage.getAttribute('data-phase')}`,
    );
}

function startReset(leave: boolean) {
  const stage = document.querySelector<HTMLElement>('#practice')!;
  const shot = document.querySelector<HTMLButtonElement>('[data-shot="helicopter"]')!;
  function sample() {
    const data = stage.dataset;
    if (data.cameraShot === 'umpire') data.sawSignal = 'true';
    if (data.cameraShot?.startsWith('cheer-') || data.cameraShot === 'village-score') {
      if (!data.sawSignal || (data.phase !== 'reset' && data.phase !== 'ready'))
        data.earlyCut = 'true';
      data.squad = data.cameraShot;
    }
    if (data.phase === 'reset') {
      data.sawWalk = 'true';
      if (data.resetGrounded !== 'true' || data.ballHolder) data.badReset = 'true';
    }
    if (data.sawWalk && data.phase === 'approach') data.sawNext = 'true';
    requestAnimationFrame(sample);
  }
  function swing() {
    if (shot.disabled) requestAnimationFrame(swing);
    else setTimeout(() => shot.click(), 270);
  }
  document.querySelector<HTMLInputElement>('#auto-next')!.checked = true;
  document.querySelector<HTMLButtonElement>('#next')!.click();
  if (!leave) requestAnimationFrame(swing);
  requestAnimationFrame(sample);
}

async function auditMenus(game: Page) {
  // Axe uses real timers. The capture page runs on the harness's virtual clock.
  const page = await game.context().newPage();
  try {
    for (const hash of ['', '#edition', '#match-setup', '#settings', '#controls']) {
      await page.goto(new URL(`/${hash}`, game.url()).href);
      await page.getByRole('heading', { level: 1 }).waitFor();
      if (!hash)
        await page.addScriptTag({
          path: fileURLToPath(import.meta.resolve('axe-core/axe.min.js')),
        });
      const violations = await page.evaluate(async () => {
        const { axe } = window as unknown as { axe: { run(): Promise<AxeResults> } };
        return (await axe.run()).violations.map(({ id, impact }) => ({ id, impact }));
      });
      const critical = violations.filter(({ impact }) => impact === 'critical');
      if (critical.length)
        throw new Error(
          `Critical accessibility findings in ${hash || 'Home'}: ${JSON.stringify(critical)}`,
        );
      console.log(`axe ${hash || 'Home'}: ${JSON.stringify(violations)}`);
    }
  } finally {
    await page.close();
    await game.bringToFront();
  }
}

/** Same batting role on both public routes. Seed the toss, not the match state. */
async function startFromLobby(page: Page, route: 'quick' | 'match' | 'practice') {
  await page.addInitScript(() => {
    const url = new URL(location.href);
    if (!url.pathname.endsWith('/play/')) return;
    url.searchParams.set('quality', 'phone-low');
    url.searchParams.set('renderStats', '1');
    history.replaceState(null, '', url);
  });
  if (route === 'quick') await page.getByRole('link', { name: 'Quick Play' }).click();
  else {
    await page.getByRole('link', { name: 'Set up match' }).click();
    await page.getByRole('combobox', { name: /^Edition/ }).selectOption('2027');
    await page.getByRole('link', { name: 'Continue' }).click();
    if (route === 'practice') await page.getByRole('button', { name: 'Practise batting' }).click();
    else {
      await page.getByRole('button', { name: 'Play match' }).click();
      await page.evaluate(() => {
        Object.defineProperty(Crypto.prototype, 'getRandomValues', {
          value: (values: Uint32Array) => {
            values.set([1, 10]);
            return values;
          },
        });
      });
      await page.getByRole('button', { name: 'Flip coin' }).click();
    }
  }
  await page.getByRole('button', { name: 'Start batting', exact: true }).waitFor();
  const feed = await page.locator('#practice-feed option:checked').textContent();
  if (feed !== (route === 'match' ? 'Match tactics' : 'Mixed attack'))
    throw Error('Unexpected default feed for ' + route);
  const search = new URL(page.url()).searchParams;
  if (
    search.get(route === 'practice' ? 'setup' : route) !== '1' ||
    search.get('edition') === '1997'
  )
    throw Error('Unexpected launch from ' + route);
  // The configured match starts with the toss result and collapsed settings.
  if (route === 'match')
    await page.getByRole('button', { name: 'Match controls and settings', exact: true }).click();
  await page.getByLabel('Auto next').uncheck();
  await page.locator('#batter-hand').selectOption('right');
  await page.getByRole('button', { name: 'Start batting', exact: true }).click();
  if (await page.locator('#skip-transition').isVisible())
    await page.locator('#skip-transition').click();
}

async function checkTouchHud(page: Page) {
  const buttons = page.locator('#shot-controls button:visible');
  const labels = (await buttons.allInnerTexts()).map((label) => label.replace(/\s+/g, ' ').trim());
  if (labels.join() !== 'Off-side drive,Straight drive,Leg-side drive,Loft,Push,Pull')
    throw Error('Unexpected touch shots ' + labels);
  await page.evaluate(() => {
    const box = (selector: string) => {
      const rect = document.querySelector(selector)?.getBoundingClientRect();
      if (
        !rect?.width ||
        rect.left < 0 ||
        rect.right > innerWidth ||
        rect.top < 0 ||
        rect.bottom > innerHeight
      )
        throw Error('Outside screen: ' + selector);
      return rect;
    };
    const score = box('#score-panel'),
      ring = box('#shot-ring'),
      pads = box('#shot-controls');
    for (const selector of [
      '#score',
      '#overs',
      '#live-striker',
      '#live-partner',
      '#live-bowler',
      '#live-figures',
    ])
      box(selector);
    if (ring.width < 132 || ring.right > pads.left) throw Error('Batting pads overlap');
    if (innerWidth > innerHeight) {
      const cue = box('#cue');
      if (
        score.right > innerWidth * 0.4 ||
        score.bottom > cue.top ||
        cue.bottom > ring.top ||
        ring.right > innerWidth * 0.3 ||
        pads.left < innerWidth * 0.7
      )
        throw Error('The landscape HUD obstructs the run-up or the timing cue');
    } else if (score.top < Math.max(ring.bottom, pads.bottom))
      throw Error('Portrait score covers the controls');

    // Reproduce WebKit retaining the previous media orientation after rotation.
    // Change only the rendered pitch and overlay, leaving media queries alone.
    const pitch = document.querySelector<HTMLElement>('#practice')!;
    const overlay = document.querySelector<HTMLElement>('#match-overlay')!;
    const shots = document.querySelector<HTMLElement>('#shot-controls')!;
    const portrait = innerWidth > innerHeight;
    const before = [pitch.style.cssText, overlay.style.cssText] as const;
    try {
      for (const element of [pitch, overlay]) {
        element.style.width = portrait ? '390px' : '844px';
        element.style.height = portrait ? '844px' : '390px';
      }
      const panel = document.querySelector('#score-panel')!.getBoundingClientRect();
      const columns = getComputedStyle(shots).gridTemplateColumns.split(' ').length;
      if (
        portrait
          ? panel.width < 340 || panel.top < 730 || columns !== 2
          : panel.right > 340 || panel.top > 50 || columns !== 3
      )
        throw Error('Score or pads follow stale media orientation');
      for (const name of document.querySelectorAll<HTMLElement>(
        '.live-crease span, #live-bowler, #live-figures',
      ))
        if (
          !name.clientWidth ||
          name.scrollWidth > name.clientWidth ||
          name.getBoundingClientRect().right > panel.right
        )
          throw Error('Clipped score after rotation: ' + name.id);
    } finally {
      [pitch.style.cssText, overlay.style.cssText] = before;
    }
  });
  for (const button of await buttons.all()) {
    const box = await button.boundingBox();
    if (!box || box.width < 44 || box.height < 44)
      throw Error('Batting button too small after rotation');
  }
}

async function startPacePractice(
  page: Page,
  advance: (ms: number) => Promise<void>,
  direction: 'ArrowLeft' | 'ArrowRight' = 'ArrowRight',
) {
  await advance(50);
  await page.getByRole('button', { name: 'Start batting', exact: true }).click();
  await page.evaluate((direction) => {
    const cue = document.getElementById('cue');
    if (!cue) throw new Error('The practice timing cue did not load');
    const observer = new MutationObserver(() => {
      if (cue.textContent !== 'Play now') return;
      observer.disconnect();
      window.setTimeout(
        () => window.dispatchEvent(new KeyboardEvent('keydown', { code: direction })),
        210,
      );
    });
    observer.observe(cue, { childList: true });
  }, direction);
}

async function startBowling(page: Page, advance: (ms: number) => Promise<void>, spin: boolean) {
  if (spin) await page.locator('#delivery-type').selectOption('off-spin');
  await advance(50);
  await page.getByRole('button', { name: 'Start timing' }).click();
  await releaseOnTarget(page);
}

async function releaseOnTarget(page: Page) {
  await page.evaluate(() => {
    window.setTimeout(
      () => window.dispatchEvent(new KeyboardEvent('keydown', { code: 'Space' })),
      1130,
    );
  });
}

export async function startPracticeOver(
  page: Page,
  bowling: boolean,
  legalBalls: number,
  shotDelay = 210,
) {
  await page.locator('#next:enabled').waitFor();
  await page.evaluate(
    ({ bowling, legalBalls, shotDelay }) => {
      const stage = document.querySelector<HTMLElement>('#practice');
      const cue = document.getElementById('cue');
      const meter = document.querySelector<HTMLOutputElement>('#bowling output');
      const next = document.querySelector<HTMLButtonElement>('#next');
      const auto = document.querySelector<HTMLInputElement>('#auto-next');
      if (!stage || !cue || !meter || !next || !auto) throw new Error('Missing practice controls');
      let previousAttempt = -1;
      function playBall() {
        const attempt = Number(stage?.dataset.attempts);
        if (Number(stage?.dataset.legal) >= legalBalls) {
          if (auto) auto.checked = false;
          return;
        }
        const inputReady = bowling
          ? meter?.dataset.ready === 'true' && !meter.hidden
          : cue?.textContent === 'Play now';
        if (inputReady && previousAttempt !== attempt) {
          previousAttempt = attempt;
          const play = () =>
            window.dispatchEvent(
              new KeyboardEvent('keydown', { code: bowling ? 'Space' : 'ArrowRight' }),
            );
          const delay = bowling ? 55 : shotDelay;
          if (delay) window.setTimeout(play, delay);
          else play();
        }
        requestAnimationFrame(playBall);
      }
      requestAnimationFrame(playBall);
      next.click();
    },
    { bowling, legalBalls, shotDelay },
  );
}

/** Click a visible button whose text matches, waiting in real time for it to appear. */
async function press(page: Page, text: RegExp): Promise<void> {
  await page.locator('button:visible', { hasText: text }).first().click({ timeout: 20_000 });
}

/**
 * Take the prototype from page load to the first delivery of a match, batting first.
 * Real-time pauses let network and WebAssembly loading finish; virtual time only moves
 * by fixed amounts, so the game state at the first captured frame is the same every run.
 */
async function startLegacyMatch(page: Page, advance: (ms: number) => Promise<void>): Promise<void> {
  const settle = () => page.waitForTimeout(1500);
  await advance(100);
  await press(page, /SET UP MATCH/);
  await advance(100);
  await page.locator('#start').click({ timeout: 20_000 });
  await settle();
  await advance(300);
  // Each prompt appears only in some flows (toss won or lost, intro on or off).
  for (const prompt of [/heads/i, /^\s*bat/i, /skip intro/i]) {
    const button = page.locator('button:visible', { hasText: prompt }).first();
    if (await button.isVisible()) {
      await button.click();
      await advance(300);
    }
  }
}

async function startOpeningLineup(
  page: Page,
  advance: (ms: number) => Promise<void>,
  mode: 'Mixed' | 'Female',
): Promise<void> {
  await advance(100);
  await page.locator('#stage-setup').click();
  const dialog = page.getByRole('dialog', { name: 'Match setup' });
  await dialog.locator('.setup-modes label', { hasText: new RegExp(`^${mode}$`) }).click();
  await dialog.locator('#match-overs').selectOption('2');
  await dialog.locator('#match-conditions').selectOption(mode === 'Mixed' ? 'night' : 'day');
  await dialog.getByRole('button', { name: 'Play match' }).click();
  await dialog.waitFor({ state: 'hidden' });
  await page.waitForLoadState('networkidle');
  await advance(200);
  // Keep the pose and opening card in sync from the first frame of the capture.
  await page.locator('.show-opening-lineup').waitFor({ timeout: 10_000 });
  const players = page.locator('.opening-player-labels [data-player-gender]');
  const variants = await players.evaluateAll((rows) =>
    rows.map((row) => row.getAttribute('data-player-gender')),
  );
  if (variants.length !== 3 || new Set(variants).size !== (mode === 'Female' ? 1 : 2)) {
    throw new Error(`Unexpected opening players for ${mode}: ${variants.join(', ')}`);
  }
}

/** Source and fitted clips under review, with lengths in seconds. */
const CLIP_REVIEWS: [string, number][] = [
  ...Object.entries(OVER_CLIPS).map(([name, clip]): [string, number] => [name, clip.duration]),
  ['TreeChopping_Loop', 0.97],
  ['Sword_Attack', 1.53],
  ['Sword_Regular_A', 0.43],
  ['Sword_Regular_B', 0.53],
  ['Sword_Regular_C', 2.0],
  ['Sword_Heavy_Combo', 4.33],
  ['Farm_Harvest', 2.5],
  ['OverhandThrow', 1.33],
  ['Sword_Idle', 1.67],
  ['Idle_Loop', 2.5],
  ['Walk_Loop', 1.3333],
  ['Jog_Fwd_Loop', 0.9333],
  ['Sprint_Loop', 0.6666],
  ['Crouch_Idle_Loop', 2.9333],
  ['Keeper_Ready_Loop', 2.5],
  ['Keeper_Regulation_Take', 0.9],
  ['Bowling_Pace_Delivery', 40 / 30],
  ['capture-OverhandThrow-truth', 1.3],
  ['capture-OverhandThrow-seen', 1.3],
  ['capture-standin-throw-front', 1.3],
  ['capture-standin-throw-side', 1.3],
];

// The same single can finish with a short toss to the chasing bowler or a
// throw to the keeper at the crease. Both must leave a trail only in flight.
function watchReturn() {
  const s = document.querySelector<HTMLElement>('#practice')!.dataset;
  function watch() {
    if (Number(s.crowdEnergy) > 0.3) s.sawApplause = 'true';
    if (s.phase === 'return') {
      if (s.ballHolder) {
        if (s.ballTrail === 'true') s.heldTrail = 'true';
        if (!s.sawReturnTrail) s.sawGather = 'true';
        else s.receiver = s.keeperHolding === 'true' ? 'keeper' : s.ballHolder;
      } else if (s.ballTrail === 'true' && Number(s.ballScale) <= 1.15) {
        s.sawReturnTrail = 'true';
        if (s.cameraShot === 'return') s.sawCreaseTrail = 'true';
        if (s.cameraShot === 'outfield') s.sawOutfieldTrail = 'true';
      }
      if (s.cameraShot === 'return') s.sawReturn = 'true';
    }
    requestAnimationFrame(watch);
  }
  requestAnimationFrame(watch);
}

const pushCases = ['touch', 'keyboard', 'call-and-stop', 'return-end', 'return-outfield'];

export const SCENARIOS: Record<string, Scenario> = {
  ...Object.fromEntries(
    (
      [
        ['practice-helicopter', 'helicopter', 'KeyM'],
        ['practice-left-spin', 'sweep', 'KeyB'],
        ['practice-reverse-sweep', 'reverse-sweep', 'KeyG'],
      ] as const
    ).map(([name, shot, key]): [string, Scenario] => [
      name,
      {
        kind: 'page',
        path: '/play/',
        duration: 5.1,
        viewport: { width: 960, height: 540 },
        seed: 1,
        frameMs: 33,
        setup: async (page) => {
          await page.locator('#next:enabled').waitFor();
          await page
            .locator('#practice-feed')
            .selectOption(shot === 'helicopter' ? 'mixed' : 'off-spin');
          if (shot === 'sweep') await page.locator('#batter-hand').selectOption('left');
          await page.evaluate(
            ({ stroke, code }) => {
              const cue = document.getElementById('cue');
              const stage = document.getElementById('practice');
              const next = document.querySelector<HTMLButtonElement>('#next');
              const button = document.querySelector<HTMLButtonElement>(`[data-shot="${stroke}"]`);
              if (!cue || !stage || !next || !button) throw new Error('Missing batting controls');
              const waitForShot = () => {
                if (button.disabled) {
                  requestAnimationFrame(waitForShot);
                  return;
                }
                window.dispatchEvent(new KeyboardEvent('keydown', { code }));
                if (cue.textContent === 'Shot played') stage.dataset.sawShot = 'true';
              };
              requestAnimationFrame(waitForShot);
              setTimeout(() => next.click(), 650);
            },
            { stroke: shot, code: key },
          );
        },
        async verify(page) {
          if ((await page.locator('#practice').getAttribute('data-saw-shot')) !== 'true')
            throw new Error(`The ${shot} shortcut did not play the shot`);
        },
      },
    ]),
  ),
  'bowling-crease-and-aim': {
    kind: 'page',
    path: '/play/?role=bowl',
    duration: 4.3,
    frameMs: 35,
    viewport: { width: 960, height: 540 },
    seed: 1,
    async setup(page) {
      await page.locator('#next:enabled').waitFor();
      await page.locator('#auto-next').uncheck();
      await page.evaluate(() => {
        const stage = document.querySelector<HTMLElement>('#practice');
        const panel = document.querySelector<HTMLElement>('#bowling');
        const crease = document.querySelector<HTMLSelectElement>('#bowling-crease');
        const next = document.querySelector<HTMLButtonElement>('#next');
        if (!stage || !panel || !crease || !next)
          throw new Error('Missing bowling practice controls');
        const standingLane = stage.dataset.nonStrikerLane;
        const initialAim = Number(panel.dataset.aim?.split(',')[0]);
        setTimeout(() => {
          crease.value = 'around';
          crease.dispatchEvent(new Event('change'));
          if (Number(stage.dataset.nonStrikerLane) === -Number(standingLane))
            stage.dataset.sawClearance = 'true';
        }, 260);
        setTimeout(() => {
          next.click();
          window.dispatchEvent(new KeyboardEvent('keydown', { code: 'ArrowLeft' }));
        }, 520);
        setTimeout(() => {
          window.dispatchEvent(new KeyboardEvent('keyup', { code: 'ArrowLeft' }));
          if (Number(panel.dataset.aim?.split(',')[0]) - initialAim > 0.27)
            stage.dataset.sawHeldAim = 'true';
        }, 850);
        setTimeout(() => {
          if (Number(panel.dataset.aimScale) < 0.66) stage.dataset.sawSmallerAim = 'true';
          window.dispatchEvent(new KeyboardEvent('keydown', { code: 'Space' }));
        }, 1640);
      });
    },
    async verify(page) {
      const stage = page.locator('#practice');
      for (const check of ['saw-clearance', 'saw-held-aim', 'saw-smaller-aim']) {
        if ((await stage.getAttribute(`data-${check}`)) !== 'true')
          throw new Error(`Bowling capture failed ${check}`);
      }
      if (!(await stage.getAttribute('data-landing')))
        throw new Error('Bowling capture missed the landing');
    },
  },
  'practice-fielding-dive': {
    kind: 'page',
    path: '/play/?role=bowl',
    duration: 6.2,
    frameMs: 40,
    viewport: { width: 960, height: 540 },
    seed: 1,
    async setup(page, advance) {
      await page.locator('#next:enabled').waitFor();
      await page.locator('#auto-next').uncheck();
      await page.locator('#batter-hand').selectOption('left');
      await page.locator('#bowling-crease').selectOption('around');
      // The opening dialog blocks aim keys. Start timing first, then set the
      // length before the scheduled release so this delivery reaches the bat.
      await startBowling(page, advance, false);
      const pitch = page.locator('#pitch');
      const aim = await page.locator('#bowling').getAttribute('data-aim');
      for (let step = 0; step < 5; step++) await pitch.press('ArrowDown');
      if ((await page.locator('#bowling').getAttribute('data-aim')) === aim)
        throw new Error('Bowling aim did not respond to the arrow keys');
      await page.evaluate(() => {
        const cue = document.getElementById('cue');
        if (!cue) throw new Error('The practice timing cue did not load');
        const observer = new MutationObserver(() => {
          if (!['Clean hit', 'Mistimed hit', 'Off the toe', 'Edge'].includes(cue.textContent ?? ''))
            return;
          observer.disconnect();
          setTimeout(
            () => window.dispatchEvent(new KeyboardEvent('keydown', { code: 'ArrowLeft' })),
            280,
          );
        });
        observer.observe(cue, { childList: true });
      });
    },
    async verify(page) {
      if ((await page.locator('#practice').getAttribute('data-dive')) !== 'ArrowLeft')
        throw new Error('The live fielding dive did not reach the simulation');
    },
  },
  'practice-feedback-left': {
    kind: 'page',
    path: '/play/',
    duration: 5.1,
    frameMs: 30,
    viewport: { width: 960, height: 540 },
    seed: 1,
    setup: (page, advance) => startPacePractice(page, advance, 'ArrowLeft'),
  },
  'practice-wide-guides': {
    kind: 'page',
    path: '/play/',
    duration: 2.7,
    frameMs: 33,
    viewport: { width: 1120, height: 700 },
    seed: 1,
    async setup(page) {
      await page.locator('#next:enabled').waitFor();
      await page.locator('#batter-hand').selectOption('right');
      await page.evaluate(() => {
        const hand = document.querySelector<HTMLSelectElement>('#batter-hand');
        const next = document.querySelector<HTMLButtonElement>('#next');
        if (!hand || !next) throw new Error('Missing practice controls');
        setTimeout(() => {
          hand.value = 'left';
          hand.dispatchEvent(new Event('change'));
        }, 850);
        setTimeout(() => next.click(), 1750);
      });
    },
    async verify(page) {
      const stage = page.locator('#practice');
      if ((await stage.getAttribute('data-batter-hand')) !== 'left')
        throw new Error('The left-handed guard was not rendered');
      if ((await stage.getAttribute('data-phase')) !== 'approach')
        throw new Error('The bowler did not start the run-up');
    },
  },
  'practice-return': {
    kind: 'page',
    path: '/play/',
    duration: 8,
    frameMs: 30,
    viewport: { width: 960, height: 540 },
    seed: 1,
    async setup(page, advance) {
      await page.locator('#next:enabled').waitFor();
      await page.locator('#assist').selectOption('classic');
      await page.locator('#return-end').selectOption('bowler');
      await page.locator('#auto-next').uncheck();
      await advance(50);
      await page.evaluate(() => {
        const cue = document.getElementById('cue');
        const stage = document.getElementById('practice');
        const next = document.querySelector<HTMLButtonElement>('#next');
        if (!cue || !stage || !next) throw new Error('Missing practice controls');
        const observer = new MutationObserver(() => {
          if (cue.textContent === 'Play now' && !stage.dataset.shotScheduled) {
            stage.dataset.shotScheduled = 'true';
            setTimeout(
              () => window.dispatchEvent(new KeyboardEvent('keydown', { code: 'ArrowDown' })),
              140,
            );
          }
          if (cue.textContent === 'Returning ball' && next.hidden) stage.dataset.sawReturn = 'true';
        });
        observer.observe(cue, { childList: true });
        setTimeout(() => next.click(), 350);
      });
    },
    async verify(page) {
      const stage = page.locator('#practice');
      if ((await stage.getAttribute('data-saw-return')) !== 'true')
        throw new Error('The fielder did not return the ball before the next delivery');
      if ((await stage.getAttribute('data-attempts')) !== '1')
        throw new Error('The delivery did not finish after the return');
    },
  },
  'practice-feedback-right': {
    kind: 'page',
    path: '/play/',
    duration: 5.1,
    frameMs: 30,
    viewport: { width: 390, height: 845 },
    seed: 1,
    setup: startPacePractice,
  },
  'bowling-left-around': {
    kind: 'page',
    path: '/play/?role=bowl',
    duration: 4.2,
    frameMs: 30,
    viewport: { width: 960, height: 540 },
    seed: 1,
    setup: async (page) => {
      await startPracticeOver(page, true, 6);
      const stage = page.locator('#practice');
      for (let interval = 0; interval < 14; interval++) {
        await page.evaluate(() => window.__vt.advance(7000, 350));
        if (Number(await stage.getAttribute('data-legal')) >= 6) break;
      }
      await page.locator('#next:enabled').click();
      if ((await page.locator('#bowling-arm').textContent()) !== 'Left')
        throw new Error('The left-arm bowler did not take over');
      await page.locator('#bowling-crease').selectOption('around');
      await page.locator('#delivery-type').selectOption('googly');
      const pitch = page.locator('#pitch');
      const bounds = await pitch.boundingBox();
      if (!bounds) throw new Error('The next over has no visible pitch');
      await pitch.click({ position: { x: bounds.width * 0.5, y: bounds.height * 0.42 } });
      await releaseOnTarget(page);
    },
    async verify(page) {
      const stage = page.locator('#practice');
      if ((await stage.getAttribute('data-bowling-end')) !== '1')
        throw new Error('Practice did not change ends');
      const aim = (await page.locator('#bowling').getAttribute('data-aim'))?.split(',').map(Number);
      const land = (await stage.getAttribute('data-landing'))?.split(',').map(Number);
      const gap = Math.hypot(
        (aim?.[0] ?? Infinity) - (land?.[0] ?? 0),
        (aim?.[1] ?? Infinity) - (land?.[1] ?? 0),
      );
      if (!(gap < 0.05))
        throw new Error(`After changing ends, the ball missed the circle by ${gap.toFixed(2)} m`);
    },
  },
  ...Object.fromEntries(
    [false, true].map((bowling): [string, Scenario] => [
      bowling ? 'practice-over-bowling' : 'practice-over-batting',
      {
        kind: 'page',
        path: bowling ? '/play/?role=bowl' : '/play/',
        duration: bowling ? 49 : 65,
        playbackRate: 2,
        viewport: SMALL_LANDSCAPE,
        seed: 1,
        frameMs: 170,
        setup: (page) => startPracticeOver(page, bowling, 6, 0),
        async verify(page) {
          const count = await page.locator('#practice').getAttribute('data-legal');
          if (count !== '6') throw new Error(`Expected 6 legal balls in capture, played ${count}`);
        },
      },
    ]),
  ),
  ...Object.fromEntries(
    [
      ['boundaries', 2],
      ['extras', 5],
      ['dismissals', 6],
    ].map(([name, count]): [string, Scenario] => [
      `umpire-${name}`,
      {
        kind: 'lab',
        scene: `umpire-${name}`,
        duration: Number(count) * 1.3,
        viewport: SMALL_LANDSCAPE,
        seed: 1,
      },
    ]),
  ),
  ...Object.fromEntries(
    ['running-safe', 'running-short'].map((name): [string, Scenario] => [
      name,
      { kind: 'lab', scene: name, duration: 2.55, viewport: SMALL_LANDSCAPE, seed: 1 },
    ]),
  ),
  ...Object.fromEntries(
    [false, true].map((spin): [string, Scenario] => [
      spin ? 'bowling-input-spin' : 'bowling-input',
      {
        kind: 'page',
        path: '/play/?role=bowl',
        duration: 3.8,
        viewport: { width: 768, height: 432 },
        seed: 1,
        frameMs: 30,
        setup: (page, advance) => startBowling(page, advance, spin),
      },
    ]),
  ),
  ...Object.fromEntries(
    ['chase', 'dive', 'caught-behind', 'stumping'].map((name): [string, Scenario] => [
      `fielding-${name}`,
      {
        kind: 'lab',
        scene: `fielding-${name}`,
        duration: name === 'chase' ? 4 : 2.1,
        viewport: SMALL_LANDSCAPE,
        seed: 1,
      },
    ]),
  ),
  ...Object.fromEntries(
    [
      ['landscape', { width: 768, height: 432 }],
      ['wide', { width: 800, height: 360 }],
      ['portrait', { width: 390, height: 845 }],
    ].map(([name, viewport]): [string, Scenario] => [
      `pace-practice-${name}`,
      {
        kind: 'page',
        path: '/play/',
        duration: 3.1,
        frameMs: 25,
        viewport: viewport as Viewport,
        seed: 1,
        setup: startPacePractice,
      },
    ]),
  ),
  'quick-play-menu': {
    kind: 'page',
    path: '/',
    duration: 2.4,
    frameMs: 50,
    viewport: { width: 390, height: 844 },
    seed: 1,
    async setup(page) {
      await page.getByRole('link', { name: 'Quick Play', exact: true }).waitFor();
      await page.evaluate(() => {
        window.setTimeout(() => {
          location.hash = 'edition';
        }, 750);
        window.setTimeout(() => {
          location.hash = 'settings';
        }, 1500);
      });
    },
  },
  'quick-play-sound': {
    kind: 'page',
    path: '/play/?quick=1',
    duration: 2.5,
    frameMs: 45,
    viewport: { width: 390, height: 844 },
    seed: 1,
    async setup(page) {
      await page.getByRole('button', { name: 'Start batting' }).click();
      await page.evaluate(() => {
        window.setTimeout(
          () => document.querySelector<HTMLButtonElement>('#pause-play')?.click(),
          600,
        );
        window.setTimeout(
          () => document.querySelector<HTMLButtonElement>('#toggle-sound')?.click(),
          1050,
        );
      });
    },
    async verify(page) {
      const muted = await page.getByRole('button', { name: 'Sound' }).getAttribute('aria-pressed');
      if (muted !== 'false') throw new Error('Sound control did not mute the match');
    },
  },
  'input-remap': {
    kind: 'page',
    path: '/#controls',
    duration: 2.8,
    frameMs: 45,
    viewport: { width: 390, height: 844 },
    seed: 1,
    async setup(page) {
      await page.getByLabel('Action').selectOption('run');
      await page.evaluate(() => {
        window.setTimeout(
          () => document.querySelector<HTMLButtonElement>('#assign-key')?.click(),
          800,
        );
        window.setTimeout(
          () => window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyF' })),
          1550,
        );
      });
    },
    async verify(page) {
      if ((await page.locator('#assigned-key').textContent()) !== 'Current key: F')
        throw new Error('The remapped action did not update');
    },
  },
  '2027-remapped-batting': {
    kind: 'page',
    path: '/#controls',
    duration: 5.3,
    frameMs: 32,
    viewport: { width: 960, height: 644 },
    seed: 1,
    async setup(page, advance) {
      await page.locator('#control-action').focus();
      await page.keyboard.press('l');
      await page.keyboard.press('Tab');
      await page.keyboard.press('Enter');
      await page.keyboard.press('f');
      if ((await page.locator('#assigned-key').textContent()) !== 'Current key: F')
        throw new Error('The Loft rebind did not save');
      await page.goto(new URL('play/?quick=1', page.url()).href);
      await page.getByRole('button', { name: 'Start batting' }).waitFor();
      await page.locator('#auto-next').evaluate((input: HTMLInputElement) => {
        input.checked = false;
      });
      const loft = page.locator('[data-shot="lofted-drive"]');
      if (
        (await loft.getAttribute('aria-keyshortcuts')) !== 'F' ||
        (await loft.locator('kbd').textContent()) !== 'F'
      )
        throw new Error('The live Loft button does not use the remapped key');
      await page.keyboard.press('Enter');
      await advance(1881);
      await page.keyboard.press('Space');
      if (await page.locator('#practice').getAttribute('data-stroke'))
        throw new Error('The previous Loft binding still plays a shot');
      await page.keyboard.press('f');
    },
    async verify(page) {
      if ((await page.locator('#practice').getAttribute('data-stroke')) !== 'lofted-drive')
        throw new Error('The remapped key did not play Loft');
    },
  },
  '2027-gamepad-batting': {
    kind: 'page',
    path: '/play/?quick=1',
    duration: 7,
    playbackRate: 1.5,
    frameMs: 65,
    viewport: { width: 960, height: 644 },
    seed: 1,
    async setup(page, advance) {
      await page.getByRole('button', { name: 'Start batting' }).waitFor();
      await page.evaluate(() => {
        const stage = document.querySelector<HTMLElement>('#practice');
        const auto = document.querySelector<HTMLInputElement>('#auto-next');
        if (!stage || !auto) throw new Error('Missing gamepad fixture controls');
        auto.checked = false;
        const pad = {
          mapping: 'standard',
          axes: [0, 0],
          get buttons() {
            return Array.from({ length: 16 }, (_, index) => ({
              pressed: Number(stage.dataset.padButton) === index,
            }));
          },
          vibrationActuator: {
            effects: ['dual-rumble'],
            async playEffect(effect: string) {
              stage.dataset.padContactEffect = effect;
              return 'complete';
            },
          },
        };
        Object.defineProperty(navigator, 'getGamepads', { value: () => [pad] });
      });
      const stage = page.locator('#practice');
      const press = async (button: number) => {
        await stage.evaluate((element, value) => {
          (element as HTMLElement).dataset.padButton = String(value);
        }, button);
        await advance(16);
        await stage.evaluate((element) => {
          delete (element as HTMLElement).dataset.padButton;
        });
        await advance(16);
      };
      await press(0);
      await press(4);
      if ((await page.locator('#controller-shot').textContent()) !== 'A · Helicopter')
        throw new Error('The gamepad did not cycle to the previous shot');
      await press(5);
      if ((await page.locator('#controller-shot').textContent()) !== 'A · Straight drive')
        throw new Error('The gamepad did not cycle to the next shot');
      await advance(1785);
      await press(2);
    },
    async verify(page) {
      const stage = page.locator('#practice');
      const stroke = await stage.getAttribute('data-stroke');
      const pulse = await stage.getAttribute('data-pad-contact-effect');
      const legal = await stage.getAttribute('data-legal');
      const score = await page.locator('#score').textContent();
      if (
        stroke !== 'lofted-drive' ||
        pulse !== 'dual-rumble' ||
        legal !== '1' ||
        score !== '6 / 0'
      )
        throw new Error(
          `Unexpected gamepad result: ${JSON.stringify({ stroke, pulse, legal, score })}`,
        );
    },
  },
  '2027-touch-controls': {
    kind: 'page',
    path: '/play/?role=bowl',
    duration: 5.6,
    frameMs: 70,
    viewport: { width: 390, height: 844 },
    hasTouch: true,
    seed: 1,
    async setup(page, advance) {
      await page.getByLabel('Assist').selectOption('classic');
      await page.getByLabel('Auto next').tap();
      await page.getByRole('button', { name: 'Start bowling', exact: true }).tap();
      const start = page.getByRole('button', { name: 'Start timing', exact: true });
      await start.waitFor();
      const bowling = page.locator('#bowling');
      const firstAim = await bowling.getAttribute('data-aim');
      await page.touchscreen.tap(190, 392);
      const aimed = await bowling.getAttribute('data-aim');
      if (!aimed || aimed === firstAim) throw new Error('Touch did not move the bowling marker');
      await start.tap();
      await advance(1190);
      if (!(await bowling.locator('output').isVisible()))
        throw new Error('The timing meter is missing in Classic mode');
      const release = page.getByRole('button', { name: 'Release ball', exact: true });
      await release.tap();
    },
    async verify(page) {
      if ((await page.locator('#practice').getAttribute('data-legal')) !== '1')
        throw new Error('The touch release did not bowl a legal delivery');
    },
  },
  '2027-touch-ring-keyboard': {
    kind: 'page',
    path: '/play/?quick=1&quality=phone-low&renderStats=1',
    duration: 3.6,
    frameMs: 85,
    seed: 1,
    hasTouch: true,
    viewport: PHONE_LANDSCAPE,
    async setup(page, advance) {
      await page.getByLabel('Auto next').tap();
      await page.getByRole('button', { name: 'Start batting', exact: true }).tap();
      await advance(280);
      const ring = page.locator('#shot-ring');
      const activate = async (name: string, queued: boolean) => {
        await ring.getByRole('button', { name, exact: true }).focus();
        await page.keyboard.press('Enter');
        await advance(35);
        const aimed = (await ring.getAttribute('data-aimed')) !== null;
        const cue = await page.locator('#cue').textContent();
        if (aimed !== queued || (cue === 'Shot queued') !== queued)
          throw Error(`${name} left aim=${aimed} and cue="${cue}"`);
      };
      await activate('Play forward right', true);
      await activate('Clear queued shot', false);
      await activate('Play forward left', true);
      await page.evaluate(watchDeliveryFrames, 'queued' as const);
    },
    async verify(page) {
      // The bowler-end camera maps screen left to positive world x.
      const left = SCENARIOS['2027-touch-ring-left'];
      if (left?.kind !== 'page' || !left.verify) throw Error('Missing forward-left shot check');
      await left.verify(page);
    },
  },
  ...Object.fromEntries(
    ([true, false] as const).map((left): [string, Scenario] => [
      '2027-touch-ring-' + (left ? 'left' : 'right'),
      {
        kind: 'page',
        path: '/play/?quick=1&quality=phone-low&renderStats=1',
        duration: 3.6,
        frameMs: 85,
        seed: 1,
        hasTouch: true,
        viewport: left ? { width: 360, height: 740 } : PHONE_LANDSCAPE,
        async setup(page, advance) {
          await page.getByLabel('Auto next').tap();
          await page.getByRole('button', { name: 'Start batting', exact: true }).tap();
          await advance(280);
          const ring = page.locator('#shot-ring'),
            box = await ring.boundingBox();
          const pads = await page.locator('#shot-controls').boundingBox();
          if (!box || !pads || box.x + box.width > pads.x || box.width < 132)
            throw Error('Overlapping batting controls');
          const at = (x: number, y: number) =>
            page.touchscreen.tap(box.x + box.width * x, box.y + box.height * y);
          await at(0.87, 0.5);
          await at(0.5, 0.5);
          await advance(30);
          if (
            (await ring.getAttribute('data-aimed')) !== null ||
            (await page.locator('#cue').textContent()) === 'Shot queued'
          )
            throw Error('Could not undo aim');
          await at(left ? 0.24 : 0.76, 0.24);
          if (!left) await page.locator('[data-touch-bat][data-shot="lofted-drive"]').tap();
          await advance(35);
          if (
            (await ring.getAttribute('data-aimed')) === null ||
            (await page.locator('#cue').textContent()) !== 'Shot queued'
          )
            throw Error('Missing queued direction');
          await page.evaluate(watchDeliveryFrames, 'queued' as const);
        },
        async verify(page) {
          const state = await page.locator('#practice').evaluate((el) => el.dataset);
          const dir = left ? 1 : -1;
          const [x, z] = state.shotAim?.split(',').map(Number) ?? [];
          const exit = Number(state.shotExit?.split(',')[0]);
          if (state.duplicateDraw) throw Error('Duplicate draw during ' + state.duplicateDraw);
          if (
            !(x && x * dir > 0.6 && z && z < -0.6 && exit * dir > 0) ||
            (await page.locator('#shot-ring').isVisible())
          )
            throw Error(
              'Shot failed to follow ring ' +
                JSON.stringify([state.stroke, state.shotAim, state.shotExit]),
            );
        },
      },
    ]),
  ),
  ...Object.fromEntries(
    (
      [
        ['portrait', { width: 360, height: 740 }, '[data-shot="pull"]', 'pull'],
        [
          'landscape',
          PHONE_LANDSCAPE,
          '[data-shot="lofted-drive"]:not([data-advance])',
          'lofted-drive',
        ],
      ] as const
    ).map(([name, viewport, selector, stroke]): [string, Scenario] => [
      `2027-mobile-batting-${name}`,
      {
        kind: 'page',
        path: stroke === 'pull' ? '/' : '/play/?quick=1&quality=phone-low&renderStats=1',
        duration: 4,
        frameMs: 70,
        viewport,
        hasTouch: true,
        seed: 1,
        async setup(page, advance) {
          if (stroke === 'pull') {
            await page.evaluate(async () => {
              const setupModule = '/src/game/match-setup.ts';
              const savedModule = '/src/game/saved-match.ts';
              const inningsModule = '/src/game/practice-innings.ts';
              const { DEFAULT_SETUP } = await import(setupModule);
              const { newMatch, progressMatch } = await import(savedModule);
              const { createPracticeInnings } = await import(inningsModule);
              const game = newMatch({ ...DEFAULT_SETUP, overs: 5 }, 'heads', 'bat', 'heads');
              const innings = createPracticeInnings(5, undefined, game.match);
              innings.finish({});
              if (!progressMatch(game, innings.attempts))
                throw new Error('Could not save the short-ball fixture');
            });
            await page.goto(
              new URL('/play/?match=1&quality=phone-low&renderStats=1', page.url()).href,
            );
          }
          await page.getByLabel('Auto next').tap();
          await page.getByRole('button', { name: 'Start batting', exact: true }).tap();
          await advance(320);
          const buttons = page.locator('#shot-controls button:visible');
          if ((await buttons.count()) !== 6 || !(await page.locator('[data-push]').isVisible()))
            throw new Error('Expected six visible touch shots including Push');
          if (
            !(await page.getByRole('button', { name: 'Pull', exact: true }).isVisible()) ||
            (await page.locator('#shot-controls [data-bat-arrow="down"]').isVisible())
          )
            throw new Error('The phone should offer Pull in place of Defend');
          for (const button of await buttons.all()) {
            const box = await button.boundingBox();
            if (
              !box ||
              box.height < 44 ||
              box.x < 0 ||
              box.x + box.width > viewport.width ||
              box.y + box.height > viewport.height
            )
              throw new Error('A touch shot was too small or outside the screen');
          }
          await page.locator(selector).tap();
          await advance(75);
          if (
            (await page.locator('#cue').textContent()) !== 'Shot queued' ||
            (await page.locator(selector).getAttribute('data-queued')) === null
          )
            throw new Error('The tap during the run-up did not queue the shot');
        },
        async verify(page) {
          const stage = page.locator('#practice');
          if ((await stage.getAttribute('data-stroke')) !== stroke)
            throw new Error(`The queued touch shot did not play ${stroke}`);
          if (!(await stage.getAttribute('data-shot-exit')))
            throw new Error('The queued touch shot did not hit the ball');
          if (stroke !== 'pull') return;
          for (let i = 0; i < 20 && !(await page.locator('#next').isVisible()); i++)
            await page.evaluate(() => window.__vt.advance(600, 80));
          if (
            !(await page.locator('#next').isVisible()) ||
            !(await page.locator('.live-actions #feedback strong').isVisible()) ||
            (await page.locator('.live-notices').isVisible())
          )
            throw new Error(
              'The mobile footer should show the verdict and Next ball without commentary',
            );
          const pause = page.getByRole('dialog', { name: 'Play paused' });
          await page.locator('#pause-play').tap();
          await pause.getByRole('button', { name: 'Match stats', exact: true }).tap();
          const stats = page.getByRole('dialog', { name: 'Match stats' });
          await stats.getByRole('button', { name: 'Back to play', exact: true }).tap();
          await pause.getByRole('button', { name: 'Replay last ball', exact: true }).tap();
          await page.getByRole('button', { name: 'Skip replay', exact: true }).tap();
          if ((await stage.getAttribute('data-legal')) !== '2')
            throw new Error('The mobile replay should return to the same score');
        },
      },
    ]),
  ),
  ...Object.fromEntries(
    pushCases.map((input): [string, PageScenario] => [
      input.startsWith('return-') ? `2027-${input}` : `2027-push-${input}`,
      {
        kind: 'page',
        path: '/',
        duration: input.startsWith('return-')
          ? 3.9
          : input === 'keyboard'
            ? 4.7
            : input === 'touch'
              ? 6.6
              : 9.4,
        playbackRate: input.startsWith('return-') ? 1 : 1.5,
        frameMs: input.startsWith('return-') ? 78 : 56,
        viewport: input === 'keyboard' ? PHONE_LANDSCAPE : { width: 360, height: 740 },
        hasTouch: input !== 'keyboard',
        seed: 1,
        async setup(page, advance) {
          await page.evaluate(async () => {
            const setup = '/src/game/match-setup.ts';
            const saved = '/src/game/saved-match.ts';
            const innings = '/src/game/practice-innings.ts';
            const { DEFAULT_SETUP } = await import(setup);
            const { newMatch, progressMatch } = await import(saved);
            const { createPracticeInnings } = await import(innings);
            const game = newMatch(DEFAULT_SETUP, 'heads', 'bowl', 'heads', '2027-t20', 1);
            const first = createPracticeInnings(2, undefined, game.match);
            first.finish({ boundary: 6 });
            first.finish({ runsRun: 1 });
            for (let i = 2; i < 12; i++) first.finish({});
            const chase = createPracticeInnings(2, undefined, game.match);
            for (let i = 0; i < 6; i++) chase.finish({});
            if (!progressMatch(game, chase.attempts)) throw new Error('Could not save chase');
          });
          await page.goto(
            new URL('/play/?match=1&quality=phone-low&renderStats=1', page.url()).href,
          );
          await page.getByLabel('Auto next').uncheck();
          // The batting UI hides this fixture control. Auto finds the bowler
          // 18.55 m from the wicket. Pin the other case to the striker's end.
          if (input === 'return-end')
            await page.locator('#return-end').selectOption('striker', { force: true });
          await page.getByRole('button', { name: 'Start batting', exact: true }).click();
          if (input !== 'keyboard') {
            await advance(250);
            const buttons = page.locator('#shot-controls button:visible');
            if ((await buttons.count()) !== 6) throw new Error('Expected six shots including Push');
            for (const button of await buttons.all()) {
              const box = await button.boundingBox();
              if (
                !box ||
                box.height < 44 ||
                box.width < 44 ||
                box.x < 0 ||
                box.x + box.width > 360 ||
                box.y + box.height > 740
              )
                throw new Error('Touch target outside match viewport');
            }
            await page.locator('[data-push]').tap();
            await advance(80);
            if (!(await page.locator('[data-push][data-queued]').count()))
              throw new Error('Push did not queue');
          } else {
            for (let i = 0; i < 80 && !(await page.locator('#play-shot').isEnabled()); i++)
              await advance(50);
            await advance(288);
            await page.keyboard.press('Shift+Enter');
          }
          await page.evaluate((call) => {
            const risk = document.querySelector<HTMLElement>('#run-risk')!;
            const run = document.querySelector<HTMLButtonElement>('#run-action')!;
            const stop = document.querySelector<HTMLButtonElement>('#stop-at-crease')!;
            const data = document.querySelector<HTMLElement>('#practice')!.dataset;
            function watch() {
              const box = risk.getBoundingClientRect();
              if (
                box.width &&
                box.top >= 0 &&
                box.bottom <= innerHeight &&
                box.right <= innerWidth
              ) {
                if (data.cameraShot === 'running') data.sawRunning = 'true';
                if (!call && data.sawRisk && data.sawRunning) return;
                if (!data.sawRisk && risk.textContent === 'Next · High risk' && !run.disabled) {
                  data.sawRisk = 'true';
                  if (call) setTimeout(() => run.click(), 650);
                } else if (
                  call &&
                  !data.sawQueue &&
                  risk.textContent === 'Next run called' &&
                  run.disabled
                ) {
                  data.sawQueue = 'true';
                  setTimeout(() => stop.click(), 750);
                } else if (risk.textContent === 'Stopping at the crease' && !run.disabled) {
                  data.sawStop = 'true';
                  return;
                }
              }
              requestAnimationFrame(watch);
            }
            requestAnimationFrame(watch);
          }, input === 'call-and-stop');
          if (input.startsWith('return-')) {
            await page.evaluate(watchReturn);
            await advance(5500);
          }
        },
        async verify(page) {
          for (let i = 0; i < 12 && !(await page.locator('#next').isVisible()); i++)
            await page.evaluate(() => window.__vt.advance(420, 80));
          const state = await page.locator('#practice').evaluate((el: HTMLElement) => el.dataset);
          const chase = await page.evaluate(
            () => JSON.parse(localStorage.getItem('cricket:active-match') ?? '{}').match.innings[1],
          );
          if (!state.sawRunning) throw new Error('No pitch view during the live run decision');
          if (input.startsWith('return-')) {
            const crease = input === 'return-end';
            if (!state.sawGather || !state.sawReturnTrail || state.heldTrail || !state.sawApplause)
              throw Error(
                `Expected gather, compact airborne trail, clean take and applause on ${input}`,
              );
            if (
              crease
                ? !state.sawCreaseTrail || state.receiver !== 'keeper'
                : !state.sawOutfieldTrail || state.sawReturn || state.receiver !== 'bowler'
            )
              throw Error(`Wrong return view or receiver on ${input}: ${state.receiver}`);
          }
          if (!state.sawRisk || (input === 'call-and-stop' && !(state.sawQueue && state.sawStop)))
            throw new Error(`Missing next-run warning or queue / stop acknowledgement on ${input}`);
          const verdict = page.locator('#feedback strong');
          if (
            !(await verdict.isVisible()) ||
            !(await verdict.textContent())?.endsWith('Clean hit · 1 run')
          )
            throw new Error(
              `Expected the single to be visible on ${input}: ${await verdict.textContent()}`,
            );
          if (
            state.pushed === undefined ||
            state.pitchSurface !== 'hard' ||
            !state.shotExit ||
            chase.runs !== 1 ||
            chase.legalBalls !== 7 ||
            chase.target !== 8 ||
            chase.striker !== 0
          )
            throw new Error(
              JSON.stringify({
                input,
                pushed: state.pushed,
                pitch: state.pitchSurface,
                exit: state.shotExit,
                chase,
              }),
            );
        },
      },
    ]),
  ),
  ...Object.fromEntries(
    (['quick', 'match'] as const).map((route): [string, PageScenario] => [
      `2027-hud-${route}`,
      {
        kind: 'page',
        path: '/',
        viewport: route === 'quick' ? { width: 568, height: 320 } : PHONE_LANDSCAPE,
        hasTouch: true,
        duration: 3.5,
        playbackRate: 1.5,
        frameMs: 80,
        seed: 1,
        async setup(page, advance) {
          await startFromLobby(page, route);
          for (const viewport of [
            { width: 932, height: 430 },
            { width: 568, height: 320 },
            { width: 360, height: 740 },
            this.viewport,
          ]) {
            await page.setViewportSize(viewport);
            await advance(80);
            await checkTouchHud(page);
          }
          await page.locator('[data-push]').tap();
          await advance(60);
          if (!(await page.locator('[data-push][data-queued]').count()))
            throw Error('Push failed to queue');
        },
        async verify(page) {
          if (!(await page.locator('#practice[data-pushed][data-stroke="straight-drive"]').count()))
            throw Error('The queued Push never played');
        },
      },
    ]),
  ),
  ...Object.fromEntries(
    (['quick', 'match', 'practice'] as const).map((route): [string, PageScenario] => [
      `2027-keys-${route}`,
      {
        kind: 'page',
        path: '/',
        viewport: { width: 960, height: 540 },
        duration: 1.2,
        frameMs: 75,
        seed: 1,
        async setup(page, advance) {
          await startFromLobby(page, route);
          await advance(100);
          const guide = page.locator('#shot-key-list li');
          if (
            (await guide.count()) !== 15 ||
            (await guide.filter({ hasText: 'Push' }).locator('kbd').textContent()) !==
              'Shift + Enter' ||
            (await page.locator('#practice-controls a:visible, #shot-ring:visible').count()) ||
            !(await page.locator('#play-pause a[href$="#match-setup"]').count())
          )
            throw Error('Unexpected desktop guide or live navigation');
          for (let i = 0; i < 60 && !(await page.locator('#play-shot').isEnabled()); i++)
            await advance(70);
          await advance(205);
          await page.keyboard.press('Shift+Enter');
          await advance(75);
          if (!(await page.locator('#practice[data-pushed]').count()))
            throw Error('Shift+Enter failed to push');
        },
      },
    ]),
  ),
  '2027-mobile-batting-camera': {
    kind: 'page',
    path: '/',
    viewport: { width: 367, height: 820 },
    duration: 2,
    frameMs: 70,
    hasTouch: true,
    seed: 1,
    async setup(page, advance) {
      await page.evaluate(async () => {
        const setupModule = '/src/game/match-setup.ts';
        const savedModule = '/src/game/saved-match.ts';
        const inningsModule = '/src/game/practice-innings.ts';
        const { DEFAULT_SETUP } = await import(setupModule);
        const { newMatch, progressMatch } = await import(savedModule);
        const { createPracticeInnings } = await import(inningsModule);
        const game = newMatch({ ...DEFAULT_SETUP, batting: 'Team NGP' }, 'heads', 'bat', 'heads');
        const innings = createPracticeInnings(2, undefined, game.match);
        innings.finish({ dismissal: { kind: 'bowled' } });
        for (let ball = 0; ball < 3; ball++) innings.finish({});
        if (!progressMatch(game, innings.attempts))
          throw new Error('Could not save the Team NGP camera fixture');
      });
      await page.goto(new URL('/play/?match=1&quality=phone-low&renderStats=1', page.url()).href);
      await page.getByRole('button', { name: 'Start batting', exact: true }).tap();
      await advance(90);
      const stage = page.locator('#practice');
      if (
        (await stage.getAttribute('data-camera-shot')) !== 'live' ||
        (await page.locator('#live-striker').textContent()) !== 'Atul K.'
      )
        throw new Error('Expected Atul K. in the live phone batting view');
    },
  },
  '2027-mobile-casual-bowling': {
    kind: 'page',
    path: '/',
    duration: 2.5,
    frameMs: 85,
    viewport: { width: 360, height: 740 },
    hasTouch: true,
    seed: 1,
    async setup(page, advance) {
      await page.evaluate(async () => {
        const setupModule = '/src/game/match-setup.ts';
        const savedModule = '/src/game/saved-match.ts';
        const { DEFAULT_SETUP } = await import(setupModule);
        const { newMatch, storeMatch } = await import(savedModule);
        const game = newMatch(DEFAULT_SETUP, 'heads', 'bowl', 'heads');
        if (!storeMatch(game)) throw new Error('Could not save the mobile bowling match');
      });
      await page.goto(new URL('/play/?match=1&quality=phone-low&renderStats=1', page.url()).href);
      await page.getByRole('button', { name: 'Start bowling', exact: true }).tap();
      await page.locator('#skip-transition').tap();
      const bowling = page.locator('#bowling');
      const readAim = async () => (await bowling.getAttribute('data-aim'))?.split(',').map(Number);
      const before = await readAim();
      await page.getByRole('button', { name: 'Aim left', exact: true }).tap();
      await page.getByRole('button', { name: 'Fuller', exact: true }).tap();
      const after = await readAim();
      if (
        !before ||
        !after ||
        Number(after[0]) <= Number(before[0]) ||
        Number(after[1]) <= Number(before[1])
      )
        throw new Error('The mobile bowling buttons did not change line and length');
      if (!(await page.getByRole('button', { name: 'Bowl', exact: true }).isVisible()))
        throw new Error('The one-tap bowling control is missing');
      if (await page.locator('.live-notices').isVisible())
        throw new Error('Field-limit text should stay out of the mobile footer');
      for (const viewport of [
        { width: 568, height: 320 },
        PHONE_LANDSCAPE,
        { width: 360, height: 740 },
      ]) {
        await page.setViewportSize(viewport);
        await advance(90);
        if (viewport.width > viewport.height) {
          const panel = await bowling.boundingBox();
          if (!panel || panel.x + panel.width > viewport.width * 0.4)
            throw Error('Bowling options cover the target');
        }
        const controls = await page
          .locator('#touch-bowl-aim button, #next, #practice-menu button:visible')
          .all();
        for (const control of controls) {
          const box = await control.boundingBox();
          if (
            !box ||
            box.height < 44 ||
            box.x < 0 ||
            box.x + box.width > viewport.width ||
            box.y + box.height > viewport.height
          )
            throw new Error('A mobile bowling control was too small or outside the screen');
          if (await control.evaluate((button) => button.scrollWidth > button.clientWidth))
            throw new Error('A mobile bowling control label was clipped');
        }
      }
      // Capture the aim marker before following the same delivery into the run-up.
      await page.getByRole('button', { name: 'Bowl', exact: true }).evaluate((button) => {
        setTimeout(() => (button as HTMLButtonElement).click(), 500);
      });
    },
    async verify(page) {
      const bowl = page.getByRole('button', { name: 'Bowl', exact: true });
      const stage = page.locator('#practice');
      if (
        !(await stage.getAttribute('data-landing')) ||
        (await page.locator('#bowling output').isVisible())
      )
        throw new Error('A single Casual tap should release the ball without a meter');
      for (let i = 0; i < 20 && !(await bowl.isVisible()); i++)
        await page.evaluate(() => window.__vt.advance(600, 85));
      if (!(await bowl.isVisible()) || (await stage.getAttribute('data-legal')) !== '1')
        throw new Error(
          `The ball should count and leave the next delivery ready to aim: ${JSON.stringify(
            await stage.evaluate((element) => ({
              phase: element.dataset.phase,
              legal: element.dataset.legal,
              attempts: element.dataset.attempts,
              next: document.querySelector('#next')?.textContent,
              feedback: document.querySelector('#feedback strong')?.textContent,
            })),
          )}`,
        );
      await page.evaluate(() => window.__vt.advance(1800, 85));
      if (!(await bowl.isVisible()) || (await stage.getAttribute('data-legal')) !== '1')
        throw new Error('Casual bowling released a second ball without a tap');
    },
  },
  'quick-play-commentary': {
    kind: 'page',
    path: '/play/?quick=1',
    duration: 7.4,
    frameMs: 16,
    viewport: PHONE_LANDSCAPE,
    seed: 1,
    async setup(page) {
      await page.locator('#auto-next').evaluate((control: HTMLInputElement) => {
        control.checked = false;
      });
      await page.getByRole('button', { name: 'Start batting' }).click();
      await page.evaluate(() => {
        // The first Casual delivery's lofted drive begins at 1.881 s.
        window.setTimeout(
          () => window.dispatchEvent(new KeyboardEvent('keydown', { code: 'Space' })),
          1881,
        );
      });
    },
    async verify(page) {
      const caption = await page.locator('#commentary').textContent();
      const delay = await page.locator('#practice').getAttribute('data-commentary-delay');
      if (
        !caption ||
        !['All the way for six!', "Four! That's raced away."].includes(caption) ||
        delay === null ||
        Number(delay) >= 400
      )
        throw new Error(`Boundary commentary did not arrive in time: ${caption}, ${delay}`);
      console.log(`Boundary caption at ${delay} ms after rope crossing`);
    },
  },
  '1997-commentary': {
    kind: 'page',
    path: '/play/?quick=1&edition=1997&preview=1997&renderStats=1',
    duration: 8.2,
    frameMs: 45,
    viewport: { width: 640, height: 480 },
    seed: 1,
    async setup(page) {
      await page.evaluate(() => {
        const start = AudioBufferSourceNode.prototype.start;
        AudioBufferSourceNode.prototype.start = function (when, offset, duration) {
          if (offset === 4.6 && duration === 2.4)
            document.documentElement.dataset.retroTheme = 'playing';
          return start.call(this, when, offset, duration);
        };
      });
      await page.getByRole('button', { name: 'Start batting' }).click();
      await page.locator('html[data-retro-theme="playing"]').waitFor({ state: 'attached' });
      await page.evaluate(() => {
        window.setTimeout(
          () => window.dispatchEvent(new KeyboardEvent('keydown', { code: 'Space' })),
          1881,
        );
      });
    },
    async verify(page) {
      const output = page.locator('#commentary');
      const voice = await output.getAttribute('data-voice-played');
      const caption = await output.textContent();
      if (!voice || !/^(boundary|regular)\/\d+$/.test(voice) || !caption?.trim())
        throw new Error(`Missing 1997 boundary commentary: ${voice}, ${caption}`);
      console.log(`1997 spoken cue ${voice}: ${caption}`);
    },
  },
  '1997-odi-picture': {
    kind: 'page',
    path: '/?preview=1997',
    duration: 4.75,
    frameMs: 35,
    viewport: PHONE_LANDSCAPE,
    seed: 1,
    hasTouch: true,
    async setup(page) {
      await page.getByRole('link', { name: 'Set up match' }).click();
      await page.getByRole('combobox', { name: /^Edition/ }).selectOption('1997');
      await page.getByRole('link', { name: 'Continue' }).click();
      const options = await page.getByLabel('Overs per side').locator('option').allTextContents();
      if (options.join() !== '5,10,20,50') throw new Error(`Wrong 1997 match lengths: ${options}`);
      await page.getByLabel('Picture').selectOption('4:3');
      await page.getByRole('button', { name: 'Play match' }).click();
      await page.evaluate(() => {
        Object.defineProperty(Crypto.prototype, 'getRandomValues', {
          value: (bytes: Uint8Array) => bytes.fill(1),
        });
      });
      await page.getByRole('button', { name: 'Flip coin' }).click();
      await page.getByRole('button', { name: 'Start batting' }).click();
      await page.evaluate(() => {
        window.setTimeout(
          () => window.dispatchEvent(new KeyboardEvent('keydown', { code: 'Space' })),
          1881,
        );
      });
    },
    async verify(page) {
      const canvas = await page.locator('#pitch').evaluate((pitch) => {
        if (!(pitch instanceof HTMLCanvasElement)) throw new Error('Missing pitch canvas');
        return {
          bitmap: [pitch.width, pitch.height],
          rendered: [pitch.clientWidth, pitch.clientHeight],
        };
      });
      if (canvas.bitmap.join() !== '320,240' || canvas.rendered.join() !== '520,390')
        throw new Error(`Incorrect 4:3 presentation: ${JSON.stringify(canvas)}`);
      const rules = await page.evaluate(() => {
        const saved = localStorage.getItem('cricket:active-match');
        return saved ? JSON.parse(saved).match.rules : undefined;
      });
      if (rules?.id !== '1997-odi' || rules.overs !== 5 || rules.freeHit)
        throw new Error(`Incorrect 1997 playing conditions: ${JSON.stringify(rules)}`);
    },
  },
  '1997-renderer': {
    kind: 'page',
    path: '/play/?quick=1&edition=1997&preview=1997&renderStats=1',
    duration: 5.1,
    frameMs: 27,
    viewport: { width: 640, height: 480 },
    seed: 1,
    async setup(page) {
      await page.getByRole('button', { name: 'Start batting' }).click();
      await page.evaluate(() => {
        const stage = document.querySelector<HTMLElement>('#practice');
        if (!stage) throw new Error('Missing 1997 stage');
        let calls = 0;
        let triangles = 0;
        const stats = new MutationObserver(() => {
          calls = Math.max(calls, Number(stage.dataset.drawCalls));
          triangles = Math.max(triangles, Number(stage.dataset.triangles));
          stage.dataset.peakDrawCalls = String(calls);
          stage.dataset.peakTriangles = String(triangles);
        });
        stats.observe(stage, {
          attributes: true,
          attributeFilter: ['data-draw-calls', 'data-triangles'],
        });
        window.setTimeout(
          () => window.dispatchEvent(new KeyboardEvent('keydown', { code: 'Space' })),
          1881,
        );
      });
    },
    async verify(page) {
      const view = await page.locator('#pitch').evaluate((canvas) => {
        if (!(canvas instanceof HTMLCanvasElement)) throw new Error('Missing 1997 canvas');
        return {
          width: canvas.width,
          height: canvas.height,
          sampling: getComputedStyle(canvas).imageRendering,
        };
      });
      const stage = page.locator('#practice');
      const calls = Number(await stage.getAttribute('data-peak-draw-calls'));
      const triangles = Number(await stage.getAttribute('data-peak-triangles'));
      if (view.width !== 320 || view.height !== 240 || view.sampling !== 'pixelated')
        throw new Error(`1997 is missing its low-resolution canvas: ${JSON.stringify(view)}`);
      if (!(calls > 0 && calls < 60 && triangles > 0 && triangles < 40000))
        throw new Error(
          `1997 scene exceeded its budget: ${calls} draw calls, ${triangles} triangles`,
        );
      console.log(`1997 render: ${calls} draw calls, ${triangles} triangles`);
      if ((await stage.getAttribute('data-stroke')) !== 'lofted-drive')
        throw new Error('1997 did not play the shared batting stroke');
    },
  },
  ...Object.fromEntries(
    [
      ['portrait', { width: 390, height: 844 }],
      ['landscape', PHONE_LANDSCAPE],
    ].map(([name, viewport]): [string, Scenario] => [
      `quick-play-${name}`,
      {
        kind: 'page',
        path: '/play/?quick=1',
        duration: 4.8,
        frameMs: 32,
        viewport: viewport as Viewport,
        seed: 1,
        async setup(page) {
          await page.getByRole('button', { name: 'Start batting' }).waitFor();
          await page.evaluate(() => {
            const auto = document.querySelector<HTMLInputElement>('#auto-next');
            const next = document.querySelector<HTMLButtonElement>('#next');
            if (!auto || !next) throw new Error('Missing live batting controls');
            auto.checked = false;
            window.setTimeout(() => {
              next.click();
              window.setTimeout(
                () => document.querySelector<HTMLButtonElement>('#play-shot')?.click(),
                1900,
              );
            }, 420);
          });
        },
        async verify(page) {
          const shot = page.locator(
            '#practice[data-quick][data-fielders="9"][data-input-response]',
          );
          if (!(await shot.count())) throw new Error('Quick Play did not record the first shot');
        },
      },
    ]),
  ),
  ...Object.fromEntries(
    CLIP_REVIEWS.map(([name, duration]): [string, Scenario] => [
      `clip-${name}`,
      {
        kind: 'lab',
        scene: `clip-${name}`,
        duration,
        viewport: { width: 720, height: 420 },
        seed: 1,
      },
    ]),
  ),
  'asset-sample': {
    kind: 'lab',
    scene: 'asset-sample',
    duration: 4,
    viewport: PHONE_LANDSCAPE,
    seed: 1,
  },
  anim: {
    kind: 'lab',
    scene: 'anim',
    duration: 3,
    viewport: { width: 960, height: 540 },
    seed: 1,
  },
  'anim-bat': {
    kind: 'lab',
    scene: 'anim&state=bat',
    duration: 3,
    viewport: { width: 960, height: 540 },
    seed: 1,
  },
  'anim-bat-quarter': {
    kind: 'lab',
    scene: 'anim&state=bat&rate=quarter',
    duration: 6.7,
    viewport: { width: 960, height: 540 },
    seed: 1,
  },
  'anim-bat-female-left': {
    kind: 'lab',
    scene: 'anim&state=bat&body=female&hand=left',
    duration: 1.7,
    viewport: { width: 960, height: 540 },
    seed: 1,
  },
  'anim-bat-male': {
    kind: 'lab',
    scene: 'anim&state=bat&body=male',
    duration: 1.7,
    viewport: { width: 960, height: 540 },
    seed: 1,
  },
  'batting-backlift': {
    kind: 'lab',
    scene: 'anim&state=bat&clip=Batting_Backlift&once=1',
    duration: 0.56,
    viewport: { width: 960, height: 540 },
    seed: 1,
  },
  'batting-backlift-quarter': {
    kind: 'lab',
    scene: 'anim&state=bat&clip=Batting_Backlift&once=1&rate=quarter',
    duration: 2.24,
    viewport: { width: 960, height: 540 },
    seed: 1,
  },
  'batting-leave': {
    kind: 'lab',
    scene: 'anim&state=bat&clip=Batting_Leave&once=1',
    duration: 1.12,
    viewport: { width: 960, height: 540 },
    seed: 1,
  },
  'batting-leave-quarter': {
    kind: 'lab',
    scene: 'anim&state=bat&clip=Batting_Leave&once=1&rate=quarter',
    duration: 4.48,
    viewport: { width: 960, height: 540 },
    seed: 1,
  },
  ...Object.fromEntries(
    [
      ['front-foot-defence', 'Batting_Front_Foot_Defence', 1.55],
      ['cover-drive', 'Batting_Cover_Drive', 1.72],
    ].flatMap(([name, clip, duration]) =>
      [1, 4].map((slow): [string, Scenario] => [
        `batting-${name}${slow === 4 ? '-quarter' : ''}`,
        {
          kind: 'lab',
          scene: `anim&state=bat&clip=${clip}&once=1${slow === 4 ? '&rate=quarter' : ''}`,
          duration: Number(duration) * slow,
          viewport: { width: 960, height: 540 },
          seed: 1,
        },
      ]),
    ),
  ),
  'keeper-ready-quarter': {
    kind: 'lab',
    scene: 'clip-Keeper_Ready_Loop&rate=quarter',
    duration: 10,
    viewport: { width: 720, height: 420 },
    seed: 1,
  },
  'pace-delivery-quarter': {
    kind: 'lab',
    scene: 'clip-Bowling_Pace_Delivery&rate=quarter',
    duration: (40 / 30) * 4,
    viewport: { width: 960, height: 540 },
    seed: 1,
  },
  'keeper-regulation-take-quarter': {
    kind: 'lab',
    scene: 'clip-Keeper_Regulation_Take&rate=quarter',
    duration: 3.6,
    viewport: { width: 720, height: 420 },
    seed: 1,
  },
  'umpire-idle-quarter': {
    kind: 'lab',
    scene: 'clip-Idle_Loop&rate=quarter',
    duration: 10,
    viewport: { width: 720, height: 420 },
    seed: 1,
  },
  'pace-run-up': {
    kind: 'lab',
    scene: 'anim&state=walk&clip=Jog_Fwd_Loop&ball=1',
    duration: 1.2,
    viewport: { width: 960, height: 540 },
    seed: 1,
  },
  'pace-run-up-quarter': {
    kind: 'lab',
    scene: 'anim&state=walk&clip=Jog_Fwd_Loop&ball=1&rate=quarter',
    duration: 4.8,
    viewport: { width: 960, height: 540 },
    seed: 1,
  },
  'anim-sprint': {
    kind: 'lab',
    scene: 'anim&state=walk&clip=Sprint_Loop',
    duration: 1,
    viewport: { width: 960, height: 540 },
    seed: 1,
  },
  ...Object.fromEntries(
    (['practice-edge-keeper', 'practice-edge-slip', 'practice-loft-catch'] as const).map(
      (name): [string, Scenario] => [
        name,
        {
          kind: 'lab',
          scene: name,
          duration:
            name === 'practice-loft-catch' ? 4.4 : name === 'practice-edge-slip' ? 3.1 : 1.9,
          viewport: { width: 960, height: 540 },
          seed: 1,
        },
      ],
    ),
  ),
  'practice-helmet': {
    kind: 'lab',
    scene: 'practice-helmet',
    duration: 1.3,
    viewport: { width: 800, height: 560 },
    seed: 1,
  },
  'practice-arena': {
    kind: 'lab',
    scene: 'practice-arena',
    duration: 1.6,
    viewport: { width: 960, height: 640 },
    seed: 1,
  },
  bowled: {
    kind: 'lab',
    scene: 'bowled',
    duration: 2,
    viewport: { width: 960, height: 480 },
    seed: 1,
  },
  character: {
    kind: 'lab',
    scene: 'character',
    duration: 4,
    viewport: { width: 960, height: 540 },
    seed: 1,
  },
  '2027-face-identities': {
    kind: 'lab',
    scene: '2027-face-identities',
    viewport: { width: 1400, height: 640 },
    duration: 2,
    seed: 1,
  },
  '2027-field-reactions': {
    kind: 'lab',
    scene: '2027-player-faces&view=gestures',
    viewport: { width: 1200, height: 760 },
    duration: 5.4,
    seed: 1,
  },
  '2027-close-portraits': {
    kind: 'lab',
    scene: '2027-player-faces&close=1',
    viewport: { width: 1560, height: 1040 },
    duration: 4,
    seed: 1,
  },
  '2027-player-faces': {
    kind: 'lab',
    scene: '2027-player-faces',
    viewport: { width: 1320, height: 880 },
    duration: 5.4,
    seed: 1,
  },
  '2027-mitti-setup': {
    kind: 'page',
    path: '/?fixture=mitti#match-setup',
    viewport: { width: 360, height: 800 },
    duration: 0.8,
    frameMs: 70,
    hasTouch: true,
    seed: 1,
    async setup(page) {
      const opponent = page.locator('select[name=fielding]');
      await opponent.waitFor();
      if (
        (await opponent.inputValue()) !== 'Team Champaneer' ||
        !(await opponent.evaluate((el) => el.clientWidth >= 200))
      )
        throw new Error('The phone layout must fit the full team name');
    },
  },
  '2027-mitti-cup': {
    kind: 'page',
    path: '/?fixture=mitti#match-setup',
    viewport: PHONE_LANDSCAPE,
    duration: 2.6,
    hasTouch: true,
    benchmark: true,
    frameMs: 70,
    seed: 1,
    async setup(page, advance) {
      const venue = page.locator('select[name=venue]');
      if (
        (await venue.inputValue()) !== 'lagaan' ||
        (await venue.locator('option:checked').textContent()) !== 'Lagaan Ground' ||
        (await page.locator('select[name=fielding]').inputValue()) !== 'Team Champaneer'
      )
        throw new Error('Expected Team Champaneer at Lagaan Ground');
      await page.selectOption('select[name=fielding]', 'India');
      if ((await venue.inputValue()) !== 'vca-sadar') throw new Error('Missing NGP home ground');
      await venue.selectOption('dome');
      await page.selectOption('select[name=mode]', 'male');
      if ((await venue.inputValue()) !== 'dome') throw new Error('Manual venue overwritten');
      await page.selectOption('select[name=fielding]', 'Team Champaneer');
      await page.addInitScript(() => {
        if (location.pathname === '/play/')
          history.replaceState(null, '', '?match=1&renderStats=1&quality=phone-low');
      });
      await page.evaluate(() => {
        Object.defineProperty(crypto, 'getRandomValues', { value: (a: Uint32Array) => a.fill(43) });
      });
      await page.getByRole('button', { name: 'Play match' }).click();
      await page.getByRole('button', { name: 'Flip coin' }).click();
      await page.locator('#next:enabled').click();
      await advance(260);
      await page.locator('#skip-transition').click();
      await advance(150);
      if (
        (await page.getAttribute('#practice', 'data-venue')) !== 'lagaan' ||
        (await page.textContent('#live-bowler')) !== 'Murli' ||
        (await page.textContent('#live-striker')) !== 'Rajat J.'
      )
        throw new Error('Expected the two local XIs at Lagaan Ground');
    },
  },
  ...Object.fromEntries(
    [
      ...Object.keys(FEEDS)
        .filter((name) => name !== 'straight-drive')
        .map((name) => [name, 'bat-contact&case=' + name] as const),
      ['pickup', 'fielding-chase'] as const,
      ...['dive', 'catch', 'caught-behind', 'short-return', 'stumping'].map(
        (name) => [name, 'fielding-' + name] as const,
      ),
    ].flatMap(([name, scene]) =>
      [0, 1].map((club): [string, Scenario] => [
        `2027-${club ? 'club' : 'opening'}-${name}`,
        {
          kind: 'lab',
          scene: scene + '&club=' + club,
          duration:
            scene.startsWith('bat-') || name === 'pickup' ? 3.5 : name === 'dive' ? 3.65 : 2.35,
          viewport: { width: 900, height: 510 },
          seed: 1,
        },
      ]),
    ),
  ),
  ...Object.fromEntries(
    (
      [
        ['entrance', '2027-walk-in', 3.8],
        ['guard', 'bat-contact&case=straight&routine=1', 5.1],
        ['guard-left', 'bat-contact&case=flick&routine=1', 5.1],
        ['keeper-step', 'fielding-stumping&steps=1', 3.94],
        ['appeal', '2027-match-reactions&appeal=1', 3.4],
        ['celebration', '2027-match-reactions', 3.4],
        ['beaten', 'bat-contact&case=miss&response=1', 4.9],
        ['acknowledge', 'bat-contact&case=flick&response=1', 4.9],
        ['off-spin', '2027-bowling-styles&style=off&runup=1', 4],
        ['leg-spin', '2027-bowling-styles&style=leg&runup=1', 4],
        ['run-up', '2027-bowling-styles&runup=1', 4],
        ['running-safe', 'running-safe', 4.1],
        ['running-short', 'running-short', 4.1],
        ['boundaries', 'umpire-boundaries', 2.6],
        ['extras', 'umpire-extras', 6.5],
        ['dismissals', 'umpire-dismissals', 7.8],
      ] as const
    ).flatMap(([name, scene, duration]) =>
      [0, 1].map((club): [string, Scenario] => [
        `2027-${club ? 'club' : 'opening'}-${name}`,
        {
          kind: 'lab',
          scene: scene + '&club=' + club,
          duration,
          viewport: scene.startsWith('2027-bowling')
            ? { width: 1200, height: 540 }
            : { width: 900, height: 510 },
          seed: 1,
        },
      ]),
    ),
  ),
  ...Object.fromEntries(
    ['pace', 'off', 'leg'].map((style): [string, Scenario] => [
      '2027-spell-' + style,
      {
        kind: 'lab',
        scene: '2027-bowling-styles&club=1&runup=1&signatures=1&style=' + style,
        duration: 4,
        viewport: { width: 1120, height: 496 },
        seed: 1,
      },
    ]),
  ),
  '2027-club-pace': {
    kind: 'lab',
    scene: '2027-bowling-styles&club=1',
    duration: 3,
    viewport: { width: 1200, height: 540 },
    seed: 1,
  },
  '2027-club-drive': {
    kind: 'lab',
    scene: 'bat-contact&case=straight&club=1',
    duration: 4.1,
    viewport: { width: 900, height: 510 },
    seed: 1,
  },
  '2027-wrist-spin': {
    kind: 'lab',
    scene: '2027-bowling-styles&style=leg',
    duration: 3,
    viewport: { width: 1200, height: 540 },
    seed: 1,
  },
  '2027-bowling-styles': {
    kind: 'lab',
    scene: '2027-bowling-styles',
    duration: 3,
    viewport: { width: 1200, height: 540 },
    seed: 1,
  },
  '2027-collar-fit': {
    kind: 'lab',
    scene: '2027-collar-fit',
    duration: 4,
    viewport: { width: 1260, height: 840 },
    seed: 1,
  },
  '2027-local-xi': {
    kind: 'lab',
    scene: '2027-local-xi',
    duration: 8,
    viewport: { width: 1280, height: 720 },
    seed: 1,
  },
  'hero-rig': {
    kind: 'lab',
    scene: 'hero-rig',
    duration: 4,
    viewport: { width: 960, height: 600 },
    seed: 1,
  },
  '2027-male-jersey': {
    kind: 'page',
    path: '/lab/characters.html',
    viewport: { width: 1080, height: 820 },
    duration: 3,
    frameMs: 100,
    seed: 1,
    async setup(page, advance) {
      const model = page.locator('#model');
      await model.waitFor();
      await page.locator('#model[data-role="batter"]').waitFor();
      await page.getByLabel('Squad').selectOption('male');
      await page.getByRole('button', { name: 'Fielder', exact: true }).click();
      await page.getByLabel('Pose').selectOption('kit');
      await page.getByLabel('Zoom').fill('2.15');
      await page.getByRole('button', { name: 'Front', exact: true }).click();
      await advance(100);
      await model.evaluate((canvas) => {
        setTimeout(() => {
          for (let step = 0; step < 4; step++)
            canvas.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight' }));
        }, 1000);
        setTimeout(
          () => document.querySelector<HTMLButtonElement>('[data-angle="90"]')?.click(),
          2000,
        );
      });
    },
    async verify(page) {
      if (
        !(await page.locator('#model-detail').innerText()).includes('Male model') ||
        (await page.locator('#model').getAttribute('data-angle')) !== '90'
      )
        throw new Error('The jersey capture did not reach the male fielder’s side view');
    },
  },
  '2027-dome-rebound': {
    kind: 'page',
    path: '/',
    viewport: PHONE_LANDSCAPE,
    duration: 3.8,
    playbackRate: 1.1,
    frameMs: 50,
    hasTouch: true,
    seed: 1,
    async setup(page, advance) {
      await page.evaluate(async () => {
        const setupModule = '/src/game/match-setup.ts';
        const savedModule = '/src/game/saved-match.ts';
        const { DEFAULT_SETUP } = await import(setupModule);
        const { newMatch, storeMatch } = await import(savedModule);
        const match = newMatch(
          { ...DEFAULT_SETUP, mode: 'male', venue: 'dome', lighting: 'night', surface: 'green' },
          'heads',
          'bat',
          'heads',
        );
        storeMatch(match);
      });
      await page.goto(new URL('/play/?match=1&quality=phone-low&renderStats=1', page.url()).href);
      await page.locator('#next:enabled').click();
      await page.locator('#skip-transition').click();
      await advance(200);
      await page.locator('[data-shot="lofted-drive"][data-touch-bat]').click();
      await advance(2250);
    },
    async verify(page) {
      const state = await page.locator('#practice').evaluate((stage) => stage.dataset);
      if (!Number(state.roofHit) || state.venue !== 'dome')
        throw new Error('Expected roof impact ' + JSON.stringify(state));
    },
  },
  'hero-field': {
    kind: 'lab',
    scene: 'hero-field',
    duration: 2,
    viewport: PHONE_LANDSCAPE,
    seed: 1,
  },
  ...Object.fromEntries(
    (['vca-sadar', 'vca-jamtha', 'dharamshala', 'ahmedabad'] as const).flatMap((venue) =>
      [0, 1].map((end) => [
        `2027-${venue}-batting-end-${end + 1}`,
        {
          kind: 'page',
          path: '/',
          viewport: PHONE_LANDSCAPE,
          duration: 1.5,
          frameMs: 75,
          seed: 1,
          async setup(page, advance) {
            await page.evaluate(
              async ({ venue, end }) => {
                const setupModule = '/src/game/match-setup.ts';
                const savedModule = '/src/game/saved-match.ts';
                const inningsModule = '/src/game/practice-innings.ts';
                const { DEFAULT_SETUP } = await import(setupModule);
                const { newMatch, progressMatch } = await import(savedModule);
                const { createPracticeInnings } = await import(inningsModule);
                const night = venue === 'ahmedabad' || (venue === 'dharamshala' && end === 1);
                const lighting = night ? 'night' : 'day';
                const game = newMatch(
                  { ...DEFAULT_SETUP, venue, lighting },
                  'heads',
                  'bat',
                  'heads',
                );
                const innings = createPracticeInnings(game.setup.overs, undefined, game.match);
                if (end) {
                  for (let ball = 0; ball < game.match.rules.ballsPerOver; ball++)
                    innings.finish({});
                }
                if (!progressMatch(game, innings.attempts))
                  throw new Error('Could not save the stadium fixture');
              },
              { venue, end },
            );
            await page.goto(
              new URL('/play/?match=1&quality=phone-low&renderStats=1', page.url()).href,
            );
            await page.getByRole('button', { name: 'Start batting', exact: true }).click();
            if (!end) await page.locator('#skip-transition').click();
            await advance(170);
          },
          async verify(page) {
            const state = await page.locator('#practice').evaluate((stage) => stage.dataset);
            if (
              state.venue !== venue ||
              Number(state.bowlingEnd) !== end ||
              state.cameraShot !== 'live'
            )
              throw new Error('Expected the live batting camera at the selected venue and end');
            const calls = Number(state.drawCalls);
            const triangles = Number(state.triangles);
            if (!(calls > 0 && calls <= 120 && triangles > 0 && triangles <= 250_000))
              throw new Error(`Phone geometry budget exceeded: ${calls} / ${triangles}`);
            console.log(`${venue}, batting end ${end + 1}: ${calls} draws, ${triangles} triangles`);
          },
        } satisfies PageScenario,
      ]),
    ),
  ),
  '2027-fullscreen-jamtha': {
    kind: 'page',
    path: '/',
    duration: 2,
    // Match headless Chromium's fullscreen surface so captures contain the entire HUD.
    viewport: { width: 800, height: 600 },
    frameMs: 80,
    seed: 1,
    async setup(page, advance) {
      await page.evaluate(async () => {
        const setupModule = '/src/game/match-setup.ts';
        const savedModule = '/src/game/saved-match.ts';
        const { DEFAULT_SETUP } = await import(setupModule);
        const { newMatch, storeMatch } = await import(savedModule);
        const game = newMatch(
          { ...DEFAULT_SETUP, mode: 'male', venue: 'vca-jamtha', lighting: 'night' },
          'heads',
          'bat',
          'heads',
        );
        if (!storeMatch(game)) throw new Error('Could not save the Jamtha match');
      });
      await page.goto(new URL('/play/?match=1&quality=phone-low&renderStats=1', page.url()).href);
      const enter = page.getByRole('button', { name: 'Fullscreen', exact: true });
      const exit = page.getByRole('button', { name: 'Exit fullscreen', exact: true });
      await page.locator('#practice[data-phase="ready"][data-venue="vca-jamtha"]').waitFor();
      await page.evaluate(() => {
        const playback = AudioBufferSourceNode.prototype.start;
        const offsets: number[] = [];
        (window as Window & { nameCueOffsets?: number[] }).nameCueOffsets = offsets;
        AudioBufferSourceNode.prototype.start = function (when, offset, duration) {
          if (offset !== undefined && duration !== undefined) offsets.push(offset);
          return playback.call(this, when, offset, duration);
        };
      });
      await page.getByRole('button', { name: 'Start batting', exact: true }).click();
      await advance(180);
      await page.locator('#practice[data-presentation-voice="opening"]').waitFor();
      const firstNamesPlayed = await page.evaluate(async () => {
        const bank = await fetch('../assets/audio/2027-voices-match.json').then((response) =>
          response.json(),
        );
        const offsets = (window as Window & { nameCueOffsets?: number[] }).nameCueOffsets ?? [];
        return ['Abhishek', 'Vaibhav'].every((name) =>
          offsets.includes(bank[`name/lead/${name}`]?.offset),
        );
      });
      if (!firstNamesPlayed)
        throw new Error('Opening commentary did not play the first-name clips');
      await page.locator('#skip-transition').click();
      const button = await enter.boundingBox();
      if (!button || button.x < 560 || button.y > 60)
        throw new Error('Fullscreen control is missing from the top right');
      await enter.click();
      await exit.waitFor();
      await exit.click();
      await enter.waitFor();
      if (await page.evaluate(() => document.fullscreenElement !== null))
        throw new Error('The fullscreen button did not return to windowed play');
      await enter.click();
      await exit.waitFor();
    },
    async verify(page) {
      if (!(await page.evaluate(() => document.fullscreenElement?.id === 'practice')))
        throw new Error('Fullscreen must include the pitch and match controls');
      const stage = page.locator('#practice');
      const calls = Number(await stage.getAttribute('data-draw-calls'));
      const triangles = Number(await stage.getAttribute('data-triangles'));
      if (!(calls > 0 && calls <= 120 && triangles > 0 && triangles <= 250_000))
        throw new Error(`Jamtha phone view exceeds its geometry budget: ${calls} / ${triangles}`);
    },
  },
  '2027-headwear-fit': {
    kind: 'lab',
    scene: '2027-headwear-fit',
    viewport: { width: 900, height: 540 },
    duration: 4,
    playbackRate: 2,
    seed: 1,
  },
  ...Object.fromEntries(
    Object.keys(TERRACES).map((key): [string, Scenario] => {
      const name = key === 'stadium' ? 'horizon' : key;
      return [
        `venue-${name}`,
        { kind: 'lab', scene: `venue-${name}`, duration: 2, viewport: PHONE_LANDSCAPE, seed: 1 },
      ];
    }),
  ),
  ...Object.fromEntries(
    [
      'horizon',
      'mcg',
      'wankhede',
      'eden',
      'ahmedabad',
      'vca-sadar',
      'vca-jamtha',
      'lords',
      'dharamshala',
      'coastal',
      'riverside',
    ].map((name): [string, Scenario] => [
      '2027-stands-' + name,
      {
        kind: 'lab',
        scene: 'venue-' + name + '&architecture=1',
        duration: 2,
        viewport: { width: 1120, height: 556 },
        seed: 1,
      },
    ]),
  ),
  'crowd-six': {
    kind: 'lab',
    scene: 'crowd-six',
    duration: 2,
    viewport: PHONE_LANDSCAPE,
    seed: 1,
  },
  '2027-super-over': {
    kind: 'page',
    path: '/',
    viewport: { width: 390, height: 844 },
    duration: 0.8,
    frameMs: 75,
    seed: 1,
    async setup(page) {
      await page.evaluate(async () => {
        const setupModule = '/src/game/match-setup.ts';
        const savedModule = '/src/game/saved-match.ts';
        const inningsModule = '/src/game/practice-innings.ts';
        const { DEFAULT_SETUP } = await import(setupModule);
        const { newMatch, storeMatch } = await import(savedModule);
        const { createPracticeInnings } = await import(inningsModule);
        const saved = newMatch(DEFAULT_SETUP, 'heads', 'bat', 'heads');
        for (let side = 0; side < 2; side++) {
          const innings = createPracticeInnings(2, undefined, saved.match);
          for (let ball = 0; ball < 12; ball++) innings.finish(ball === 0 ? { runsRun: 2 } : {});
        }
        const extra = createPracticeInnings(1, undefined, saved.match);
        extra.finish({ illegal: 'no-ball' });
        saved.attempts = 1;
        storeMatch(saved);
      });
      await page.goto(new URL('/play/?match=1&renderStats=1&quality=phone', page.url()).href);
      await page.getByRole('button', { name: 'Start timing', exact: true }).waitFor();
    },
    async verify(page) {
      if (
        (await page.locator('#match-phase').textContent()) !== 'Super over' ||
        !(await page.locator('#free-hit').isVisible()) ||
        (await page.locator('#score').textContent()) !== '1 / 0' ||
        (await page.locator('#overs').textContent()) !== '0.0 / 1 overs' ||
        (await page.locator('#practice').getAttribute('data-fielders')) !== '11'
      )
        throw new Error('The tied match did not resume in a legal super over with a free hit');
    },
  },
  '2027-lbw-review': {
    kind: 'page',
    path: '/',
    viewport: { width: 390, height: 844 },
    duration: 1,
    frameMs: 85,
    seed: 1,
    async setup(page, advance) {
      await page.evaluate(async () => {
        const setupModule = '/src/game/match-setup.ts';
        const savedModule = '/src/game/saved-match.ts';
        const { DEFAULT_SETUP } = await import(setupModule);
        const { newMatch, storeMatch } = await import(savedModule);
        const saved = newMatch(DEFAULT_SETUP, 'heads', 'bowl', 'heads');
        // Resume the recorded left-arm spell irrespective of the new opening order.
        const inningsModule = '/src/game/practice-innings.ts';
        (await import(inningsModule)).createPracticeInnings(2, [9, 10], saved.match);
        saved.attempts = 3;
        storeMatch(saved);
      });
      await page.goto(new URL('/play/?match=1&renderStats=1&quality=phone', page.url()).href);
      await page.locator('#auto-next').evaluate((element: HTMLInputElement) => {
        element.checked = false;
      });
      // Aim once the start dialog has released the keyboard. This turns in from
      // outside the left-handed opener's off stump and strikes in line.
      await page.getByRole('button', { name: 'Start timing', exact: true }).click();
      await page.locator('#delivery-type').selectOption('leg-spin');
      await page.locator('#pitch').focus();
      await page.keyboard.press('ArrowRight');
      await page.keyboard.press('ArrowDown');
      await advance(1190);
      await page.getByRole('button', { name: 'Release ball', exact: true }).click();
      await advance(8500);
      await page.getByRole('button', { name: 'Review decision', exact: true }).click();
    },
    async verify(page) {
      const call = await page.locator('#review-call').textContent();
      const zones = await page.locator('#review-zones li').allTextContents();
      if (
        call !== 'Decision overturned · OUT' ||
        zones.length !== 3 ||
        zones[0] !== 'Pitching · outside off' ||
        zones[1] !== 'Impact · in line' ||
        zones[2] !== 'Wickets · hitting'
      )
        throw new Error('Expected the recorded LBW delivery to overturn the call');
      await page.locator('#review-continue').click();
      await page.evaluate(() => window.__vt.advance(85, 40));
      const score = await page.locator('#score').textContent();
      if (score !== '0 / 1') throw new Error(`Expected one reviewed wicket, got ${score}`);
      const { legal, reviews } = await page.evaluate(() => {
        const saved = JSON.parse(localStorage.getItem('cricket:active-match') ?? '{}');
        const innings = saved.match?.innings?.[0];
        return { legal: innings?.legalBalls, reviews: innings?.reviews?.[1] };
      });
      if (legal !== 1 || reviews !== 2)
        throw new Error('A successful review should retain its allowance and score one delivery');
    },
  },
  'release-credits': {
    kind: 'page',
    path: '/#credits',
    viewport: { width: 390, height: 844 },
    duration: 1,
    frameMs: 64,
    seed: 1,
    async setup(page) {
      await page.getByRole('heading', { name: 'Credits', exact: true }).waitFor();
      await page.getByRole('link', { name: 'Full asset credits and licences' }).waitFor();
      await page.getByRole('link', { name: 'Game data and privacy' }).waitFor();
      if (!(await page.locator('#credits').textContent())?.includes(`v${release.version}`))
        throw new Error('The credits must show the release version');
    },
  },
  '2027-match-start-menu': {
    kind: 'page',
    path: '/play/?quick=1&quality=phone-low&renderStats=1',
    viewport: { width: 390, height: 844 },
    duration: 1,
    seed: 1,
    frameMs: 64,
    async setup(page) {
      const menu = page.getByRole('dialog', { name: 'Quick Play' });
      await menu.getByRole('button', { name: 'Start batting' }).waitFor();
      if (
        (await menu.locator('#shot-key-list li').count()) !== 15 ||
        !(await menu.locator('#shot-key-list li').filter({ hasText: 'Push' }).isVisible())
      )
        throw new Error('The start menu is missing batting shortcuts');
      if (
        !(await menu.getByLabel('Feed').isVisible()) ||
        !(await menu.getByLabel('Assist').isVisible())
      )
        throw new Error('The start menu is missing match options');
    },
  },
  '2027-v2-batting-chords': {
    kind: 'page',
    path: '/',
    viewport: { width: 920, height: 540 },
    duration: 3.2,
    frameMs: 64,
    seed: 1,
    async setup(page, advance) {
      await page.evaluate(async () => {
        const setupModule = '/src/game/match-setup.ts';
        const savedModule = '/src/game/saved-match.ts';
        const { DEFAULT_SETUP } = await import(setupModule);
        const { newMatch, storeMatch } = await import(savedModule);
        const saved = newMatch(
          { ...DEFAULT_SETUP, mode: 'male', venue: 'oval', overs: 5 },
          'heads',
          'bat',
          'heads',
        );
        const xi = saved.lineups[0];
        [xi[0], xi[2]] = [xi[2], xi[0]];
        if (!storeMatch(saved)) throw new Error('Could not save the chord fixture');
      });
      await page.goto(new URL('/play/?match=1&quality=phone-low&renderStats=1', page.url()).href);
      await page.getByLabel('Auto next').uncheck();
      const stage = page.locator('#practice');
      const next = page.locator('#next');
      const chords = [
        [['ArrowLeft', 'ArrowUp'], '0.71,-0.71'],
        [['ArrowRight', 'ArrowUp'], '-0.71,-0.71'],
        [['ArrowLeft', 'KeyZ', 'Space'], '1.00,0.00'],
        [['ArrowLeft', 'KeyM', 'Space'], '1.00,0.00'],
      ] as const;
      for (const [round, [keys, aim]] of chords.entries()) {
        const skip = page.locator('#skip-transition');
        if (await skip.isVisible()) await skip.click();
        await next.click();
        if (round === 0) await page.keyboard.press('ArrowRight');
        const cue = page.locator('#cue');
        for (let i = 0; i < 60 && (await cue.textContent()) !== 'Play now'; i++) await advance(64);
        if ((await cue.textContent()) !== 'Play now')
          throw new Error(`No batting cue for ${keys.join('+')}`);
        await advance(147);
        for (const key of keys) {
          await page.keyboard.down(key);
          await page.evaluate(() => window.__vt.advance(10, 10));
        }
        await advance(50);
        for (const key of [...keys].reverse()) await page.keyboard.up(key);
        const actual = await stage.getAttribute('data-shot-aim');
        if (actual !== aim || !(await stage.getAttribute('data-shot-exit')))
          throw new Error(
            `${keys.join('+')} on ball ${round + 1}: ${actual}, ${await stage.getAttribute('data-stroke')}, ${await stage.getAttribute('data-shot-exit')}`,
          );
        if (round === chords.length - 1) break;
        await advance(500);
        await page.keyboard.press('KeyC');
        for (let i = 0; i < 20 && !(await next.isEnabled()); i++)
          await page.evaluate(() => window.__vt.advance(760, 380));
        if ((await stage.getAttribute('data-attempts')) !== String(round + 1))
          throw new Error(`Delivery ${round + 1} failed to finish after another shot key`);
        if (round === 1) {
          await page.getByRole('button', { name: 'Match stats' }).click();
          const figures = await page.locator('#stats-panel-overview .player-cards').textContent();
          if (!figures?.includes('Avg') || !figures.includes('SR') || !figures.includes('Econ'))
            throw new Error('The match overview did not show the player rates');
          await page.getByRole('button', { name: 'Back to play' }).click();
        }
      }
    },
  },
  '2027-batter-guard': {
    kind: 'page',
    path: '/lab/characters.html',
    viewport: { width: 1200, height: 865 },
    duration: 8.5,
    playbackRate: 2,
    frameMs: 100,
    seed: 1,
    async setup(page, advance) {
      await page.locator('#model[data-role="batter"]').waitFor();
      await page.evaluate(async (modulePath) => {
        const { defaultRoster, saveRoster } = await import(modulePath);
        saveRoster('India', 'mixed', defaultRoster('India', 'mixed', '1997'));
      }, '/src/game/match-setup.ts');
      await page.reload({ waitUntil: 'networkidle' });
      await page.locator('#model[data-role="batter"]').waitFor();
      await page.getByLabel('Team').selectOption('India');
      await page.getByLabel('Squad').selectOption('mixed');
      if ((await page.locator('#model-name').textContent()) !== 'Avani Joshi')
        throw new Error('Expected Avani Joshi in the mixed India squad');
      if (!(await page.locator('#model-detail').innerText()).includes('Right-handed'))
        throw new Error('The first grip capture needs a right-handed batter');
      await page.getByLabel('Zoom').fill('1.85');
      await page.getByRole('button', { name: 'Front', exact: true }).click();
      await advance(100);
      await page.evaluate(() => {
        const squad = document.querySelector<HTMLSelectElement>('#squad');
        const camera = (degrees: number) =>
          document.querySelector<HTMLButtonElement>(`[data-angle="${degrees}"]`)?.click();
        if (!squad) throw new Error('Missing batter roster controls');
        setTimeout(() => camera(-90), 1050);
        setTimeout(() => camera(90), 2100);
        setTimeout(() => camera(180), 3150);
        setTimeout(() => {
          squad.value = 'male';
          squad.dispatchEvent(new Event('change', { bubbles: true }));
          camera(0);
        }, 4200);
        setTimeout(() => camera(90), 5250);
        setTimeout(() => camera(-90), 6300);
        setTimeout(() => camera(180), 7350);
      });
    },
    async verify(page) {
      const angle = await page.locator('#model').getAttribute('data-angle');
      const player = await page.locator('#model-detail').innerText();
      if (angle !== '180' || !player.includes('Male model') || !player.includes('Left-handed'))
        throw new Error('The capture did not reach the left-handed batter’s back view');
    },
  },
  '2027-character-viewer': {
    kind: 'page',
    path: '/lab/characters.html',
    viewport: { width: 1090, height: 800 },
    duration: 8,
    playbackRate: 1.8,
    frameMs: 80,
    seed: 1,
    async setup(page, advance) {
      const errors: string[] = [];
      page.on('console', (message) => {
        if (message.type() === 'error') errors.push(message.text());
      });
      const model = page.locator('#model');
      await page.locator('#model[data-role="batter"]').waitFor();
      await advance(80);
      const initialAngle = await model.getAttribute('data-angle');
      await advance(500);
      if (initialAngle === (await model.getAttribute('data-angle')))
        throw new Error('The character camera did not rotate');
      await page.getByRole('button', { name: 'Back', exact: true }).click();
      await advance(80);
      if ((await model.getAttribute('data-angle')) !== '180')
        throw new Error('The Back control did not show the back of the jersey');
      await model.press('ArrowRight');
      await advance(80);
      if ((await model.getAttribute('data-angle')) === '180')
        throw new Error('Arrow Right did not orbit the character');
      const canvas = await model.boundingBox();
      if (!canvas) throw new Error('The character viewport did not render');
      const oldAngle = await model.getAttribute('data-angle');
      await page.mouse.move(canvas.x + canvas.width / 2, canvas.y + canvas.height / 2);
      await page.mouse.down();
      await page.mouse.move(canvas.x + canvas.width / 2 + 65, canvas.y + canvas.height / 2, {
        steps: 3,
      });
      await page.mouse.up();
      await advance(80);
      if ((await model.getAttribute('data-angle')) === oldAngle)
        throw new Error('Dragging did not orbit the character');

      await page.getByLabel('Team').selectOption('South Africa');
      await page.getByLabel('Squad').selectOption('female');
      await page.getByRole('button', { name: 'Wicketkeeper' }).click();
      const detail = page.locator('#model-detail');
      if (
        !(await detail.textContent())?.includes('Wicketkeeper · South Africa') ||
        (await page.getByLabel('Player').locator('option').count()) !== 13
      )
        throw new Error('Team or squad changes did not reach the model picker');
      await page.getByRole('button', { name: 'Bowler’s-end umpire' }).click();
      if (
        !(await page.locator('#roster').isHidden()) ||
        !(await detail.textContent())?.includes('Male model')
      )
        throw new Error('The bowler’s-end umpire did not use the match official kit');
      await page.getByRole('button', { name: 'Square-leg umpire' }).click();
      if (!(await detail.textContent())?.includes('Female model') || errors.length)
        throw new Error(`The square-leg umpire did not render: ${errors.join('\n')}`);

      await page.getByRole('button', { name: 'Batter', exact: true }).click();
      await page.getByLabel('Team').selectOption('India');
      await page.getByLabel('Squad').selectOption('mixed');
      await page.getByRole('button', { name: 'Front' }).click();
      await page.getByRole('button', { name: 'Auto-rotate' }).click();
      await page.evaluate(() => {
        const roles = [...document.querySelectorAll<HTMLButtonElement>('#roles button')];
        for (const [index, button] of roles.entries()) {
          if (index)
            setTimeout(() => {
              button.click();
              document.querySelector<HTMLButtonElement>('[data-angle="0"]')?.click();
              document.querySelector<HTMLButtonElement>('#rotate')?.click();
            }, index * 1280);
        }
      });
    },
    async verify(page) {
      if ((await page.locator('#model').getAttribute('data-role')) !== 'square-umpire')
        throw new Error('The complete rotation did not reach both umpires');
    },
  },
  '2027-jersey-sponsor': {
    kind: 'page',
    path: '/',
    viewport: { width: 1080, height: 680 },
    duration: 5,
    playbackRate: 1.5,
    frameMs: 80,
    seed: 1,
    async setup(page, advance) {
      const shaderErrors: string[] = [];
      page.on('console', (message) => {
        if (message.type() === 'error' && /shader|WebGLProgram/i.test(message.text()))
          shaderErrors.push(message.text());
      });
      await page.evaluate(async () => {
        const setupModule = '/src/game/match-setup.ts';
        const savedModule = '/src/game/saved-match.ts';
        const { DEFAULT_SETUP } = await import(setupModule);
        const { newMatch, storeMatch } = await import(savedModule);
        const saved = newMatch(
          { ...DEFAULT_SETUP, batting: 'Australia', fielding: 'Pakistan' },
          'heads',
          'bowl',
          'heads',
        );
        if (!storeMatch(saved)) throw new Error('Could not save the jersey fixture');
      });
      await page.goto(new URL('/play/?match=1&quality=phone-low&renderStats=1', page.url()).href);
      const start = page.getByRole('button', { name: 'Start timing', exact: true });
      await start.waitFor();
      const stage = page.locator('#practice');
      if (Number(await stage.getAttribute('data-outfield-cards')) < 1 || shaderErrors.length)
        throw new Error(`Expected the distant fielders to render: ${shaderErrors.join('\n')}`);
      await start.click();
      await advance(160);
      if ((await stage.getAttribute('data-player-intro')) === null || shaderErrors.length)
        throw new Error(`The opening lineup did not render: ${shaderErrors.join('\n')}`);
      const readable = await stage.evaluate((stage) => {
        const edge = getComputedStyle(stage.querySelector('#pitch-frame')!, '::after');
        const skip = stage.querySelector('#skip-transition')!;
        const box = skip.getBoundingClientRect();
        const hit = document.elementFromPoint(box.x + box.width / 2, box.y + box.height / 2);
        return (
          edge.pointerEvents === 'none' && edge.backgroundImage !== 'none' && skip.contains(hit)
        );
      });
      if (!readable) throw new Error('The introduction must leave Skip reachable above the pitch');
      await page.evaluate(() => {
        setTimeout(
          () => document.querySelector<HTMLButtonElement>('#skip-transition')?.click(),
          2100,
        );
        setTimeout(() => document.querySelector<HTMLButtonElement>('#next')?.click(), 3290);
      });
    },
    async verify(page) {
      const cleared = await page
        .locator('#pitch-frame')
        .evaluate((frame) => getComputedStyle(frame, '::after').backgroundImage === 'none');
      if (!cleared) throw new Error('Opening shot shading persisted onto the field');
    },
  },
  '2027-v2-opening-and-loft': {
    kind: 'page',
    path: '/',
    viewport: { width: 1100, height: 720 },
    duration: 6.4,
    frameMs: 64,
    seed: 1,
    async setup(page) {
      await page.evaluate(async () => {
        const setupModule = '/src/game/match-setup.ts';
        const savedModule = '/src/game/saved-match.ts';
        const { DEFAULT_SETUP } = await import(setupModule);
        const { newMatch, storeMatch } = await import(savedModule);
        const saved = newMatch(
          { ...DEFAULT_SETUP, mode: 'male', fielding: 'South Africa', venue: 'oval' },
          'heads',
          'bat',
          'heads',
        );
        if (!storeMatch(saved)) throw new Error('Could not save the v2 fixture');
      });
      await page.goto(new URL('/play/?match=1&quality=phone-low&renderStats=1', page.url()).href);
      await page.getByRole('button', { name: 'Start batting', exact: true }).click();
      const intro = page.locator('#match-transition');
      if (
        !(await intro.isVisible()) ||
        !/\bVaibhav\b(?! S\.)/.test((await intro.textContent()) ?? '')
      )
        throw new Error('The opening batter introduction did not use the T20 lineup');
      await page.evaluate(() => {
        const stage = document.querySelector<HTMLElement>('#practice');
        const pitch = document.querySelector<HTMLCanvasElement>('#pitch');
        const charge = document.querySelector<HTMLButtonElement>('[data-advance]');
        if (!stage || !pitch || !charge) throw new Error('Missing v2 batting controls');
        const press = (shiftKey: boolean) => {
          const code = shiftKey ? 'ArrowUp' : 'ArrowRight';
          pitch.dispatchEvent(new KeyboardEvent('keydown', { code, shiftKey, bubbles: true }));
          pitch.dispatchEvent(new KeyboardEvent('keyup', { code, shiftKey, bubbles: true }));
        };
        setTimeout(() => {
          press(false);
          stage.dataset.openingSkipped = String(stage.dataset.presentation !== 'opening');
          function waitForShot() {
            if (charge?.disabled) requestAnimationFrame(waitForShot);
            else setTimeout(() => press(true), 193);
          }
          requestAnimationFrame(waitForShot);
        }, 1720);
        function watchRunningPanel() {
          if (!stage) return;
          const actions = stage.querySelector('#running-actions');
          if (
            actions?.querySelector('#run-action:not([hidden])') &&
            actions.textContent?.includes('Turn back')
          )
            stage.dataset.runningShortcuts = 'present';
          else requestAnimationFrame(watchRunningPanel);
        }
        requestAnimationFrame(watchRunningPanel);
      });
    },
    async verify(page) {
      const stage = page.locator('#practice');
      if ((await stage.getAttribute('data-opening-skipped')) !== 'true')
        throw new Error('Right Arrow did not skip the opening');
      if ((await stage.getAttribute('data-presentation-voice')) !== 'opening')
        throw new Error('The opening commentator did not play');
      if ((await stage.getAttribute('data-stroke')) !== 'lofted-drive')
        throw new Error('Shift + Up did not play the advancing loft');
      if (!(await stage.getAttribute('data-shot-exit')))
        throw new Error('The advancing loft did not connect');
      if ((await stage.getAttribute('data-running-shortcuts')) !== 'present')
        throw new Error('The running panel did not show the keyboard calls');
    },
  },
  '2027-v2-fielder-celebration': {
    kind: 'lab',
    scene: 'fielder-celebration',
    viewport: { width: 840, height: 540 },
    duration: 3.1,
    seed: 3,
  },
  '2027-v2-head-high-catch': {
    kind: 'lab',
    scene: 'fielder-celebration',
    viewport: { width: 840, height: 540 },
    duration: 1.4,
    seed: 17,
  },
  '2027-skied-catch': {
    kind: 'lab',
    scene: 'match-skier',
    viewport: { width: 844, height: 390 },
    duration: 6.8,
    playbackRate: 1.5,
    seed: 1,
  },
  ...Object.fromEntries(
    (
      [
        ['maiden', 5, 2],
        ['fifty', 9, 2],
        ['hundred', 22, 3],
      ] as const
    ).map(([event, balls, seed]): [string, Scenario] => [
      '2027-' + event,
      {
        kind: 'page',
        path: '/',
        viewport: SMALL_LANDSCAPE,
        hasTouch: true,
        seed,
        frameMs: 85,
        duration: event === 'maiden' ? 4.5 : 7.4,
        async setup(page, advance) {
          await page.evaluate(
            async ([count, matchSeed]) => {
              const setup = '/src/game/match-setup.ts',
                save = '/src/game/saved-match.ts',
                play = '/src/game/practice-innings.ts';
              const { DEFAULT_SETUP, bowlingOrder, lineupAbilities } = await import(setup);
              const { newMatch, progressMatch } = await import(save);
              const { createPracticeInnings } = await import(play);
              const game = newMatch(
                { ...DEFAULT_SETUP, overs: 5 },
                'heads',
                'bat',
                'heads',
                '2027-t20',
                matchSeed,
              );
              const innings = createPracticeInnings(
                5,
                bowlingOrder(lineupAbilities(game.setup.fielding, game.lineups[1])),
                game.match,
              );
              // Run a single at each change of ends so the same opener keeps strike.
              for (let i = 0; i < count; i++)
                innings.finish(
                  count === 5 || i >= 19 ? {} : i % 6 === 5 ? { runsRun: 1 } : { boundary: 6 },
                );
              if (!progressMatch(game, count)) throw Error('Could not save highlight fixture');
            },
            [balls, seed] as const,
          );
          await page.goto(
            new URL('/play/?match=1&quality=phone-low&renderStats=1', page.url()).href,
          );
          await page.locator('#auto-next').uncheck();
          await page.locator('#next:enabled').click();
          if (await page.locator('#skip-transition').isVisible())
            await page.locator('#skip-transition').click();
          await advance(220);
          if (event !== 'maiden')
            await page.locator('[data-shot="lofted-drive"]:not([data-advance])').tap();
          await page.evaluate(() => {
            const stage = document.querySelector<HTMLElement>('#practice')!;
            function watch() {
              if (stage.dataset.cameraShot === 'scorer') {
                stage.dataset.salute = document.querySelector('#cue')?.textContent ?? '';
                const score = document.querySelector('#score-panel');
                if (score && getComputedStyle(score).visibility === 'visible')
                  stage.dataset.staleScore = 'true';
              }
              if (stage.dataset.presentation === 'over') stage.dataset.card = stage.innerText;
              requestAnimationFrame(watch);
            }
            watch();
          });
          await advance(event === 'maiden' ? 1800 : 3500);
        },
        async verify(page) {
          const state = await page.locator('#practice').evaluate((s) => s.dataset);
          if (
            event === 'maiden'
              ? !state.card?.includes('Maiden over')
              : state.staleScore ||
                !state.salute?.includes(event === 'fifty' ? '50 runs' : '100 runs')
          )
            throw Error(
              'Missing ' +
                event +
                ' highlight ' +
                JSON.stringify([
                  state.card,
                  state.salute,
                  state.deliveryEnding,
                  state.attempts,
                  state.shotExit,
                ]),
            );
        },
      },
    ]),
  ),
  '2027-step-out': {
    kind: 'page',
    path: '/',
    viewport: PHONE_LANDSCAPE,
    hasTouch: true,
    duration: 3.7,
    frameMs: 60,
    seed: 10,
    async setup(page, advance) {
      await page.evaluate(async () => {
        const setup = '/src/game/match-setup.ts';
        const saved = '/src/game/saved-match.ts';
        const { DEFAULT_SETUP } = await import(setup);
        const { newMatch, progressMatch } = await import(saved);
        const game = newMatch(DEFAULT_SETUP, 'heads', 'bat', 'heads', '2027-t20', 10);
        if (!progressMatch(game, 0)) throw new Error('Could not save step-out fixture');
      });
      await page.goto(new URL('/play/?match=1&quality=phone-low&renderStats=1', page.url()).href);
      await page.getByLabel('Auto next').uncheck();
      await page.getByRole('button', { name: 'Start batting', exact: true }).click();
      if (await page.locator('#skip-transition').isVisible())
        await page.locator('#skip-transition').click();
      await advance(250);
      await page.locator('[data-shot="lofted-drive"]:not([data-advance])').tap();
    },
    async verify(page) {
      const stage = page.locator('#practice');
      const state = await stage.evaluate((s) => ({ ...s.dataset }));
      if (state.stepped === undefined || !state.shotExit)
        throw new Error('Queued loft must use the step and connect ' + JSON.stringify(state));
    },
  },
  '2027-v2-offside-drive': {
    kind: 'lab',
    scene: 'bat-contact&case=offside',
    viewport: { width: 840, height: 540 },
    duration: 2.92,
    seed: 1,
  },
  '2027-v2-over-change': {
    kind: 'page',
    path: '/',
    viewport: PHONE_LANDSCAPE,
    duration: 7.2,
    frameMs: 80,
    seed: 1,
    async setup(page) {
      await page.evaluate(async () => {
        const setupModule = '/src/game/match-setup.ts';
        const savedModule = '/src/game/saved-match.ts';
        const inningsModule = '/src/game/practice-innings.ts';
        const { DEFAULT_SETUP } = await import(setupModule);
        const { newMatch, storeMatch } = await import(savedModule);
        const { createPracticeInnings } = await import(inningsModule);
        const saved = newMatch(
          { ...DEFAULT_SETUP, fielding: 'New Zealand', venue: 'oval' },
          'heads',
          'bat',
          'heads',
        );
        const fixture = createPracticeInnings(2, undefined, saved.match);
        for (let ball = 0; ball < 5; ball++) fixture.finish({});
        saved.attempts = fixture.attempts;
        if (!storeMatch(saved)) throw new Error('Could not save the over-change fixture');
      });
      await page.goto(new URL('/play/?match=1&quality=phone-low&renderStats=1', page.url()).href);
      await page.getByLabel('Auto next').uncheck();
      await page.getByRole('button', { name: 'Start batting', exact: true }).click();
      await page.evaluate(() => {
        const stage = document.querySelector<HTMLElement>('#practice');
        const transition = document.querySelector<HTMLElement>('#match-transition');
        if (!stage || !transition) throw new Error('Missing over transition');
        function watch() {
          if (!stage || !transition) return;
          if (stage.dataset.presentationVoice && transition.textContent?.includes('New bowler')) {
            stage.dataset.announcedOver = 'true';
          } else requestAnimationFrame(watch);
        }
        requestAnimationFrame(watch);
      });
    },
    async verify(page) {
      const stage = page.locator('#practice');
      if (
        (await stage.getAttribute('data-announced-over')) !== 'true' ||
        (await stage.getAttribute('data-legal')) !== '6'
      )
        throw new Error('The completed over did not show and speak its bowler change');
      await page.locator('#skip-transition').click();
      if (await page.locator('#match-transition').isVisible())
        throw new Error('The Skip button did not dismiss the over card');
    },
  },
  '2027-zoomed-match-corners': {
    kind: 'page',
    path: '/play/?quick=1&quality=phone-low',
    viewport: { width: 1024, height: 488 },
    duration: 1.4,
    seed: 1,
    frameMs: 45,
    async setup(page, advance) {
      await page.getByLabel('Auto next').uncheck();
      await page.getByRole('button', { name: 'Start batting' }).click();
      const running = page.locator('#running-view');
      for (let i = 0; i < 100 && !(await running.isVisible()); i++) await advance(80);
      await running.waitFor();
      const session = await page.context().newCDPSession(page);
      try {
        for (const scale of [1.25, 1, 1.25]) {
          await session.send('Emulation.setPageScaleFactor', { pageScaleFactor: scale });
          await advance(0);
          await page.evaluate((scale) => {
            const view = window.visualViewport;
            if (!view || Math.abs(view.scale - scale) > 0.01)
              throw new Error(`Expected zoom ${scale}, got ${view?.scale}`);
            for (const id of ['pause-play', 'fullscreen-play', 'running-view', 'score-panel']) {
              const rect = document.getElementById(id)?.getBoundingClientRect();
              if (
                !rect ||
                rect.width === 0 ||
                rect.left < view.offsetLeft + 8 ||
                rect.top < view.offsetTop + 8 ||
                rect.right > view.offsetLeft + view.width - 8 ||
                rect.bottom > view.offsetTop + view.height - 8
              )
                throw new Error(
                  `${id} outside visible ${view.width} × ${view.height} at ${scale}: ${JSON.stringify(rect)}`,
                );
            }
          }, scale);
        }
      } finally {
        await session.detach();
      }
    },
  },
  '2027-live-score-strip': {
    kind: 'page',
    path: '/play/?quick=1&quality=phone-low&renderStats=1',
    viewport: { width: 1280, height: 720 },
    duration: 3.5,
    seed: 1,
    frameMs: 64,
    async setup(page, advance) {
      const start = page.getByRole('button', { name: 'Start batting' });
      await start.waitFor();
      await page.getByLabel('Auto next').uncheck();
      await start.click();
      const score = page.locator('#match-bottom #score-panel');
      const strip = await score.boundingBox();
      if (!strip || strip.x > 30 || strip.y < 570 || strip.width < 650)
        throw new Error('The live score strip is missing from the lower left');
      const pause = page.getByRole('dialog', { name: 'Play paused' });
      const stage = page.locator('#practice');
      await page.keyboard.press('Escape');
      await pause.waitFor();
      const frame = await stage.getAttribute('data-render-frame');
      await advance(200);
      if ((await stage.getAttribute('data-render-frame')) !== frame)
        throw new Error('The match kept rendering while paused');
      await pause.getByRole('button', { name: 'Resume batting' }).click();
      await pause.waitFor({ state: 'hidden' });
      await advance(32);
      const shot = page.locator('[data-bat-arrow="left"]');
      await page.evaluate(() => window.__vt.advance(4200, 4200));
      for (let i = 0; i < 125 && !(await shot.isEnabled()); i++) await advance(32);
      if (!(await shot.isEnabled()))
        throw new Error('Quick Play skipped the cue after a slow frame');
      const speed = page.locator('.live-bowling #delivery-speed');
      if (!(await speed.isVisible())) throw new Error('Delivery speed was missing at the shot cue');
      if ((await score.boundingBox())?.height !== strip.height)
        throw new Error('Delivery speed changed the height of the live score strip');
      await advance(150);
      await page.keyboard.press('ArrowLeft');
      await advance(40);
      const exit = ((await stage.getAttribute('data-shot-exit')) ?? '').split(',').map(Number);
      if (!(Number(exit[0]) > Math.abs(Number(exit[1]))))
        throw new Error(`The left arrow failed to send the ball off side: ${exit}`);
    },
    async verify(page) {
      if (
        !(await page.locator('#live-striker').textContent()) ||
        !(await page.locator('#live-partner').textContent()) ||
        !(await page.locator('#live-bowler').textContent()) ||
        !(await page.locator('#live-figures').textContent())
      )
        throw new Error('The live score strip is missing player figures');
    },
  },
  '2027-shot-chords': {
    kind: 'page',
    path: '/play/?quick=1&quality=phone-low&renderStats=1',
    viewport: PHONE_LANDSCAPE,
    duration: 4.2,
    playbackRate: 1.5,
    frameMs: 75,
    seed: 1,
    async setup(page, advance) {
      const cases = [
        { keys: ['ArrowUp', 'ArrowLeft'], stroke: 'cover-drive', aim: '0.71,-0.71' },
        { keys: ['ArrowRight', 'ArrowUp'], stroke: 'on-drive', aim: '-0.71,-0.71' },
        { keys: ['ArrowLeft', 'Space'], stroke: 'cover-drive', aim: '1.00,0.00' },
        { keys: ['KeyM', 'ArrowLeft'], stroke: 'helicopter', aim: '1.00,0.00' },
        { keys: ['ArrowRight', 'KeyM'], stroke: 'helicopter', aim: '-1.00,0.00' },
        { keys: ['ArrowUp', 'KeyM'], stroke: 'helicopter', aim: '0.00,-1.00' },
      ];
      const stage = page.locator('#practice');
      for (const [index, { keys, stroke, aim }] of cases.entries()) {
        if (index) await page.reload();
        const start = page.getByRole('button', { name: 'Start batting', exact: true });
        await start.waitFor();
        await page.locator('#auto-next').evaluate((input: HTMLInputElement) => {
          input.checked = false;
        });
        await start.click();
        const shot = page.locator(
          stroke === 'helicopter' ? '[data-shot="helicopter"]' : '#play-shot',
        );
        for (let i = 0; i < 60 && !(await shot.isEnabled()); i++) await advance(32);
        if (!(await shot.isEnabled())) throw new Error(`No timing cue for ${stroke}`);
        const [first, second] = keys;
        if (!first || !second) throw new Error('Missing keyboard chord');
        await page.keyboard.down(first);
        await advance(60);
        await page.keyboard.down(second);
        await page.keyboard.up(second);
        await page.keyboard.up(first);
        await advance(44);
        const actual = await stage.getAttribute('data-stroke');
        const point = await stage.getAttribute('data-shot-aim');
        if (actual !== stroke || point !== aim)
          throw new Error(
            `Expected ${stroke} aimed ${aim} using ${keys}, got ${actual} aimed ${point}`,
          );
      }
    },
  },
  '2027-match-arrow-keys': {
    kind: 'page',
    path: '/',
    viewport: { width: 960, height: 620 },
    duration: 2.9,
    playbackRate: 1.6,
    frameMs: 80,
    seed: 1,
    async setup(page, advance) {
      const keys = [
        ['ArrowDown', 'forward-defence'],
        ['ArrowLeft', 'cover-drive', 'coarse-frames'],
        ['ArrowRight', 'on-drive'],
        ['ArrowUp', 'straight-drive'],
        ['ArrowDown', 'forward-defence', 'pointer'],
      ] as const;
      for (const [key, expected, input] of keys) {
        await page.evaluate(async () => {
          const setupModule = '/src/game/match-setup.ts';
          const savedModule = '/src/game/saved-match.ts';
          const inningsModule = '/src/game/practice-innings.ts';
          const { DEFAULT_SETUP } = await import(setupModule);
          const { newMatch, storeMatch } = await import(savedModule);
          const { createPracticeInnings } = await import(inningsModule);
          const saved = newMatch(
            { ...DEFAULT_SETUP, fielding: 'England', overs: 5, lighting: 'dusk' },
            'heads',
            'bat',
            'heads',
          );
          const innings = createPracticeInnings(5, [9, 2, 5, 6, 7, 8, 10], saved.match);
          innings.finish({ illegal: 'wide' });
          innings.finish({ boundary: 4 });
          innings.finish({ dismissal: { kind: 'run-out', batter: 'non-striker' } });
          for (let ball = 2; ball < 13; ball++) innings.finish({});
          saved.attempts = innings.attempts;
          if (!storeMatch(saved)) throw new Error('Could not save the batting fixture');
        });
        await page.goto(new URL('/play/?match=1&quality=phone-low&renderStats=1', page.url()).href);
        await page.getByRole('button', { name: 'Start batting', exact: true }).click();
        const shot = page.locator(`[data-bat-arrow][aria-keyshortcuts="${key}"]`);
        if (
          (await page.locator('#score').textContent()) !== '5 / 1' ||
          (await page.locator('#practice').getAttribute('data-legal')) !== '13' ||
          (await page.locator('[data-bat-arrow]:visible').count()) !== 0
        )
          throw new Error('The saved India–England match did not show the compact HUD');
        for (let frame = 0; frame < 60 && !(await shot.isEnabled()); frame++) {
          if (input === 'coarse-frames') await page.evaluate(() => window.__vt.advance(300, 300));
          else await advance(32);
        }
        if (!(await shot.isEnabled())) throw new Error('The match batting cue did not open');
        if (input !== 'coarse-frames') await advance(132);
        if (input === 'pointer')
          await page.locator('#pitch').click({ position: { x: 300, y: 350 } });
        else await page.keyboard.down(key);
        await advance(40);
        const actual = await page.locator('#practice').getAttribute('data-stroke');
        if (actual !== expected)
          throw new Error(`${input ?? 'Held key'} ${key} should play ${expected}, got ${actual}`);
        if (input !== 'pointer') await page.keyboard.up(key);
      }
    },
  },
  '2027-five-wides': {
    kind: 'page',
    path: '/',
    viewport: PHONE_LANDSCAPE,
    hasTouch: true,
    duration: 8.5,
    playbackRate: 3,
    frameMs: 140,
    seed: 1,
    async setup(page, advance) {
      await page.evaluate(async () => {
        const setup = '/src/game/match-setup.ts';
        const saved = '/src/game/saved-match.ts';
        const { DEFAULT_SETUP } = await import(setup);
        const { newMatch, storeMatch } = await import(saved);
        if (!storeMatch(newMatch(DEFAULT_SETUP, 'heads', 'bowl', 'heads', '2027-t20', 1)))
          throw Error('Could not save the bowling fixture');
      });
      await page.goto(new URL('/play/?match=1&quality=phone-low&renderStats=1', page.url()).href);
      await page.getByLabel('Auto next').uncheck();
      await page.getByRole('button', { name: 'Start bowling', exact: true }).tap();
      const aim = () => page.locator('#bowling').getAttribute('data-aim');
      const original = await aim();
      await page.touchscreen.tap(94, 91);
      await page.locator('#skip-transition').tap();
      await advance(100);
      await page.touchscreen.tap(94, 91);
      if (!original || (await aim()) !== original)
        throw Error('Stray tap or Skip moved the target');
      const right = page.getByRole('button', { name: 'Aim right', exact: true });
      for (let i = 0; i < 10; i++) await right.tap();
      for (let i = 0; i < 4; i++) await page.getByRole('button', { name: 'Shorter' }).tap();
      const deliberate = await aim();
      await page.touchscreen.tap(756, 112);
      if (deliberate === original || (await aim()) !== deliberate)
        throw Error('Deliberate aim was lost');
      await page.getByRole('button', { name: 'Bowl', exact: true }).tap();
      await advance(1800);
    },
    async verify(page) {
      // The two umpire signals play before the score commits.
      for (let i = 0; i < 10 && !(await page.locator('#next').isVisible()); i++)
        await page.evaluate(() => window.__vt.advance(480, 120));
      const result = await page.evaluate(() => ({
        score: document.querySelector('#score')?.textContent,
        caption: document.querySelector('#commentary')?.textContent,
        feedback: document.querySelector('#feedback strong')?.textContent,
        cue: document.querySelector('#cue')?.textContent,
        legal: document.querySelector<HTMLElement>('#practice')?.dataset.legal,
      }));
      if (
        result.score !== '5 / 0' ||
        result.legal !== '0' ||
        ![result.caption, result.feedback, result.cue].every((text) => text?.includes('Five wides'))
      )
        throw Error('Incorrect wide boundary: ' + JSON.stringify(result));
    },
  },
  '2027-bowling-wides-variants': {
    kind: 'page',
    path: '/',
    viewport: PHONE_LANDSCAPE,
    duration: 5.9,
    playbackRate: 2,
    frameMs: 80,
    seed: 1,
    async setup(page, advance) {
      async function save(balls: number) {
        await page.evaluate(async (count) => {
          const setupModule = '/src/game/match-setup.ts';
          const savedModule = '/src/game/saved-match.ts';
          const inningsModule = '/src/game/practice-innings.ts';
          const { DEFAULT_SETUP } = await import(setupModule);
          const { newMatch, storeMatch } = await import(savedModule);
          const { createPracticeInnings } = await import(inningsModule);
          const saved = newMatch({ ...DEFAULT_SETUP, overs: 5 }, 'heads', 'bowl', 'heads');
          // Mixed India XI, with the left-arm orthodox spinner bowling the second over.
          const innings = createPracticeInnings(5, [9, 6, 5, 7, 8, 10], saved.match);
          for (let ball = 0; ball < count; ball++) innings.finish({});
          saved.attempts = innings.attempts;
          if (!storeMatch(saved)) throw new Error('Could not save the bowling fixture');
        }, balls);
        await page.goto(new URL('/play/?match=1&quality=phone-low&renderStats=1', page.url()).href);
        await page.locator('#auto-next').uncheck();
      }
      const stage = page.locator('#practice');
      const next = page.locator('#next');
      await save(5);
      // The opening dialog blocks aiming until Start timing is pressed.
      await next.click();
      // The Australian opener bats left-handed, so the leg-side line is on the left.
      for (let i = 0; i < 10; i++) await page.locator('#pitch').press('ArrowLeft');
      await advance(1190);
      await next.click();
      await advance(5400);
      if (
        (await stage.getAttribute('data-legal')) !== '5' ||
        (await stage.getAttribute('data-attempts')) !== '6' ||
        (await page.locator('#score').textContent()) !== '1 / 0'
      )
        throw new Error('The leg-side wide must add one run and repeat ball six');
      await save(6);
      const delivery = page.locator('#delivery-type');
      if (
        (await stage.getAttribute('data-bowler-arm')) !== 'left' ||
        (await delivery.inputValue()) !== 'off-spin'
      )
        throw new Error('The second spell should open with a left-arm spinner');
      await next.click();
      await delivery.selectOption('quick-doosra');
      await advance(1190);
      await next.click();
    },
    async verify(page) {
      if ((await page.locator('#delivery-speed').textContent()) !== '130 km/h')
        throw new Error('The left-arm quick doosra should release at 130 km/h');
    },
  },
  ...Object.fromEntries(
    (['pickup', 'return'] as const).map((kind): [string, Scenario] => [
      `2027-bowler-${kind}`,
      {
        kind: 'page',
        path: '/',
        viewport: { width: 960, height: 620 },
        duration: kind === 'pickup' ? 6.4 : 5.9,
        playbackRate: 2,
        frameMs: 65,
        seed: 1,
        async setup(page, advance) {
          await page.evaluate(async () => {
            const setupModule = '/src/game/match-setup.ts';
            const matchModule = '/src/game/saved-match.ts';
            const inningsModule = '/src/game/practice-innings.ts';
            const { DEFAULT_SETUP } = await import(setupModule);
            const { newMatch, storeMatch } = await import(matchModule);
            const { createPracticeInnings } = await import(inningsModule);
            const saved = newMatch({ ...DEFAULT_SETUP, overs: 5 }, 'heads', 'bowl', 'heads');
            const innings = createPracticeInnings(5, undefined, saved.match);
            innings.finish({});
            saved.attempts = 1;
            if (!storeMatch(saved)) throw new Error('Could not save the bowling fixture');
          });
          await page.goto(
            new URL('/play/?match=1&quality=phone-low&renderStats=1', page.url()).href,
          );
          await page.locator('#auto-next').uncheck();
          await page.locator('#return-end').selectOption('bowler');
          const pitch = page.locator('#pitch');
          for (let i = 0; i < (kind === 'pickup' ? 2 : 4); i++) await pitch.press('ArrowRight');
          for (let i = 0; i < (kind === 'pickup' ? 3 : 4); i++) await pitch.press('ArrowUp');
          await page.getByRole('button', { name: 'Start timing', exact: true }).click();
          await advance(1190);
          await page.locator('#practice').evaluate((element, fixture) => {
            const stage = element as HTMLElement;
            const states: string[] = [];
            function sample() {
              const { ballHolder, ballHoldAction: action, phase } = stage.dataset;
              const state = [phase, ballHolder, action].filter(Boolean).join('/');
              if (state !== states.at(-1)) states.push(state);
              stage.dataset.possessionTrace = states.join(', ');
              if (
                stage.dataset.ballHolder === 'bowler' &&
                (fixture === 'pickup' ? action?.includes('Pickup') : action?.includes('Catch'))
              )
                stage.dataset.sawBowlerPossession = 'true';
              else requestAnimationFrame(sample);
            }
            requestAnimationFrame(sample);
          }, kind);
          await page.getByRole('button', { name: 'Release ball', exact: true }).click();
        },
        async verify(page) {
          const stage = page.locator('#practice');
          if ((await stage.getAttribute('data-saw-bowler-possession')) !== 'true') {
            const trace = await stage.getAttribute('data-possession-trace');
            const landing = await stage.getAttribute('data-landing');
            throw new Error(`Missing bowler possession after the ${kind} at ${landing}. ${trace}`);
          }
        },
      },
    ]),
  ),
  ...Object.fromEntries(
    (['keeper', 'pad'] as const).map((kind): [string, Scenario] => [
      `2027-bowler-after-${kind}`,
      {
        kind: 'page',
        path: '/',
        viewport: { width: 960, height: 620 },
        duration: kind === 'keeper' ? 3.8 : 5.4,
        playbackRate: 1.5,
        frameMs: 45,
        seed: 1,
        async setup(page) {
          await page.evaluate(async (fixture) => {
            const setupModule = '/src/game/match-setup.ts';
            const matchModule = '/src/game/saved-match.ts';
            const inningsModule = '/src/game/practice-innings.ts';
            const { DEFAULT_SETUP } = await import(setupModule);
            const { newMatch, storeMatch } = await import(matchModule);
            const { createPracticeInnings } = await import(inningsModule);
            const saved = newMatch(
              { ...DEFAULT_SETUP, fielding: 'England', overs: 5 },
              'heads',
              'bat',
              'heads',
            );
            const innings = createPracticeInnings(5, [9, 5, 7, 8, 10], saved.match);
            for (let ball = 0; ball < (fixture === 'keeper' ? 1 : 3); ball++) innings.finish({});
            if (fixture === 'pad')
              for (let wide = 0; wide < 6; wide++) innings.finish({ illegal: 'wide' });
            saved.attempts = innings.attempts;
            if (!storeMatch(saved)) throw new Error('Could not save the keeper and pad fixture');
          }, kind);
          await page.goto(
            new URL('/play/?match=1&quality=phone-low&renderStats=1', page.url()).href,
          );
          const start = page.getByRole('button', { name: 'Start batting', exact: true });
          await start.waitFor();
          await page.locator('#auto-next').evaluate((box: HTMLInputElement) => {
            box.checked = false;
          });
          await page.locator('#practice').evaluate((node) => {
            const stage = node as HTMLElement;
            const strides = new Set<string>();
            const sample = () => {
              if (stage.dataset.bowlerFielding === 'true') stage.dataset.sawBowlerFielding = 'true';
              if (stage.dataset.keeperHolding === 'true') stage.dataset.sawKeeperHold = 'true';
              const stride = stage.dataset.bowlerStride;
              if (stride && stride !== '0') strides.add(stride);
              stage.dataset.sawBowlerStrides = String(strides.size);
              requestAnimationFrame(sample);
            };
            requestAnimationFrame(sample);
          });
          await start.click();
        },
        async verify(page) {
          const stage = page.locator('#practice');
          const ending = await stage.getAttribute('data-delivery-ending');
          if (kind === 'keeper') {
            if (
              ending !== 'left' ||
              (await stage.getAttribute('data-saw-keeper-hold')) !== 'true' ||
              (await stage.getAttribute('data-saw-bowler-fielding')) === 'true'
            )
              throw new Error(
                `A keeper take should leave the bowler at the follow-through: ${ending}`,
              );
          } else if (
            ending !== 'pad' ||
            Number(await stage.getAttribute('data-saw-bowler-strides')) < 2
          ) {
            throw new Error(`The loose pad ball should show the bowler stepping: ${ending}`);
          }
        },
      },
    ]),
  ),
  '2027-left-arm-pad': {
    kind: 'page',
    path: '/',
    viewport: { width: 960, height: 644 },
    duration: 4.6,
    playbackRate: 1.25,
    frameMs: 45,
    seed: 1,
    async setup(page, advance) {
      await page.evaluate(async () => {
        const setupModule = '/src/game/match-setup.ts';
        const matchModule = '/src/game/saved-match.ts';
        const inningsModule = '/src/game/practice-innings.ts';
        const { DEFAULT_SETUP } = await import(setupModule);
        const { newMatch, storeMatch } = await import(matchModule);
        const { createPracticeInnings } = await import(inningsModule);
        const saved = newMatch(
          { ...DEFAULT_SETUP, fielding: 'England', mode: 'female', overs: 5 },
          'heads',
          'bowl',
          'heads',
        );
        const innings = createPracticeInnings(5, [9, 2, 5, 6, 7, 8, 10], saved.match);
        innings.finish({ runsRun: 1 });
        for (let ball = 1; ball < 6; ball++) innings.finish({});
        innings.finish({ runsRun: 1 });
        saved.attempts = innings.attempts;
        if (!storeMatch(saved)) throw new Error('Could not save the left-arm spin fixture');
      });
      await page.goto(new URL('/play/?match=1&quality=phone-low&renderStats=1', page.url()).href);
      const start = page.getByRole('button', { name: 'Start timing', exact: true });
      await start.waitFor();
      await page.locator('#auto-next').uncheck();
      if (
        (await page.locator('#score').textContent()) !== '2 / 0' ||
        (await page.locator('#overs').textContent()) !== '1.1 / 5 overs' ||
        (await page.locator('#on-strike').textContent()) !== 'Avani Nash · LHB' ||
        (await page.locator('#bowling-arm').textContent()) !== 'Left'
      )
        throw new Error('The left-arm spin fixture did not match the recorded delivery');
      await page.locator('#delivery-type').selectOption('off-spin');
      await start.click();
      await advance(1190);
      await page.locator('#practice').evaluate((node) => {
        const stage = node as HTMLElement;
        let distance = 0;
        const sample = () => {
          if (stage.dataset.bowlerFielding === 'true') {
            distance = Math.max(distance, Number(stage.dataset.bowlerFieldTravel ?? 0));
            stage.dataset.sampledBowlerTravel = distance.toFixed(3);
            if (stage.dataset.playerReaction === 'Bowling_Appeal')
              stage.dataset.sawMovingAppeal = 'true';
          }
          if (stage.dataset.keeperHolding === 'true') stage.dataset.sawKeeperHold = 'true';
          requestAnimationFrame(sample);
        };
        requestAnimationFrame(sample);
      });
      await page.getByRole('button', { name: 'Release ball', exact: true }).click();
    },
    async verify(page) {
      const stage = page.locator('#practice');
      const travel = Number(await stage.getAttribute('data-sampled-bowler-travel'));
      const movingAppeal = (await stage.getAttribute('data-saw-moving-appeal')) === 'true';
      if (
        (await stage.getAttribute('data-delivery-ending')) !== 'pad' ||
        (await stage.getAttribute('data-saw-keeper-hold')) !== 'true' ||
        (await stage.getAttribute('data-legal')) !== '8' ||
        movingAppeal ||
        travel < 0.15 ||
        travel > 0.65
      )
        throw new Error(
          `Expected a short step during the pad deflection, saw ${travel} m and appeal ${movingAppeal}`,
        );
    },
  },
  '2027-bowler-keeper-spacing': {
    kind: 'page',
    path: '/',
    viewport: { width: 960, height: 644 },
    duration: 8.2,
    playbackRate: 1.5,
    frameMs: 50,
    seed: 1,
    async setup(page, advance) {
      await page.evaluate(async () => {
        const setupModule = '/src/game/match-setup.ts';
        const matchModule = '/src/game/saved-match.ts';
        const inningsModule = '/src/game/practice-innings.ts';
        const { DEFAULT_SETUP } = await import(setupModule);
        const { newMatch, storeMatch } = await import(matchModule);
        const { createPracticeInnings } = await import(inningsModule);
        const saved = newMatch(
          { ...DEFAULT_SETUP, fielding: 'England', mode: 'female', overs: 5, surface: 'dry' },
          'heads',
          'bowl',
          'heads',
        );
        const innings = createPracticeInnings(5, [9, 2, 5, 6, 7, 8, 10], saved.match);
        for (let wide = 0; wide < 5; wide++) innings.finish({ illegal: 'wide' });
        for (let ball = 0; ball < 29; ball++)
          innings.finish(ball < 4 ? { boundary: 6 } : ball === 4 ? { runsRun: 2 } : {});
        saved.attempts = innings.attempts;
        if (!storeMatch(saved)) throw new Error('Could not save the loose body-ball fixture');
      });
      await page.goto(new URL('/play/?match=1&quality=phone-low&renderStats=1', page.url()).href);
      const start = page.getByRole('button', { name: 'Start timing', exact: true });
      await start.waitFor();
      await page.locator('#auto-next').uncheck();
      if (
        (await page.locator('#score').textContent()) !== '31 / 0' ||
        (await page.locator('#overs').textContent()) !== '4.5 / 5 overs' ||
        (await page.locator('#on-strike').textContent()) !== 'Avani Reed · RHB' ||
        (await page.locator('#bowling-arm').textContent()) !== 'Left'
      )
        throw new Error('The body-ball fixture did not match the recorded position');
      const pitch = page.locator('#pitch');
      for (let step = 0; step < 3; step++) {
        await pitch.press('ArrowRight');
        await pitch.press('ArrowDown');
      }
      await start.click();
      await advance(1190);
      await page.locator('#practice').evaluate((node) => {
        const stage = node as HTMLElement;
        let closest = Infinity;
        const sample = () => {
          if (stage.dataset.bowlerFielding === 'true' && stage.dataset.bowlerKeeperGap) {
            closest = Math.min(closest, Number(stage.dataset.bowlerKeeperGap));
            stage.dataset.sampledFielderSpace = closest.toFixed(3);
            if (stage.dataset.playerReaction === 'Bowling_Appeal')
              stage.dataset.sawMovingAppeal = 'true';
          }
          if (stage.dataset.ballHolder === 'bowler') stage.dataset.sawBowlerHold = 'true';
          if (stage.dataset.keeperHolding === 'true') stage.dataset.sawKeeperHold = 'true';
          requestAnimationFrame(sample);
        };
        requestAnimationFrame(sample);
      });
      await page.getByRole('button', { name: 'Release ball', exact: true }).click();
    },
    async verify(page) {
      const stage = page.locator('#practice');
      const state = await stage.evaluate((node) => {
        const {
          deliveryEnding,
          sampledFielderSpace,
          sawBowlerHold,
          sawKeeperHold,
          sawMovingAppeal,
        } = (node as HTMLElement).dataset;
        return {
          deliveryEnding,
          gap: Number(sampledFielderSpace),
          sawBowlerHold,
          sawKeeperHold,
          sawMovingAppeal,
        };
      });
      const score = await page.locator('#score').textContent();
      if (
        state.deliveryEnding !== 'body' ||
        state.sawBowlerHold !== 'true' ||
        state.sawKeeperHold !== 'true' ||
        state.sawMovingAppeal === 'true' ||
        score !== '32 / 0' ||
        !Number.isFinite(state.gap) ||
        state.gap < 0.75
      )
        throw new Error(
          `Expected a spaced pickup and a leg bye: ${JSON.stringify({ score, ...state })}`,
        );
    },
  },
  '2027-spin-return': {
    kind: 'page',
    path: '/',
    viewport: { width: 960, height: 620 },
    duration: 7.2,
    playbackRate: 1.6,
    frameMs: 45,
    seed: 1,
    async setup(page) {
      await page.evaluate(async () => {
        const setupModule = '/src/game/match-setup.ts';
        const matchModule = '/src/game/saved-match.ts';
        const inningsModule = '/src/game/practice-innings.ts';
        const { DEFAULT_SETUP, defaultRoster, lineupAbilities, saveRoster } = (await import(
          setupModule
        )) as typeof import('../../src/game/match-setup');
        const { newMatch, storeMatch } = (await import(
          matchModule
        )) as typeof import('../../src/game/saved-match');
        const { createPracticeInnings } = await import(inningsModule);
        // Keep the original mixed squads and their abilities in this recorded 2027 innings.
        for (const team of ['India', 'England'] as const) {
          saveRoster(team, 'mixed', defaultRoster(team, 'mixed', '1997'));
        }
        const match = newMatch(
          { ...DEFAULT_SETUP, fielding: 'England', overs: 5, lighting: 'dusk' },
          'heads',
          'bat',
          'heads',
          '2027-t20',
          // Fix the match AI seed so the keeper fields the ball and throws to the leg spinner.
          5,
        );
        const england = match.lineups[1];
        const order = lineupAbilities('England', england).flatMap(({ bowling }, id) =>
          bowling ? [id] : [],
        );
        const opener = order.indexOf(england.findIndex(({ id }) => id === 9));
        if (opener > 0) order.unshift(...order.splice(opener, 1));
        const innings = createPracticeInnings(5, order, match.match);
        innings.finish({ dismissal: { kind: 'bowled', batter: 'striker' } });
        innings.finish({ runsRun: 1 });
        for (let ball = 2; ball < 18; ball++) {
          innings.finish(ball < 6 ? { boundary: 6 } : {});
        }
        for (let wide = 0; wide < 3; wide++) innings.finish({ illegal: 'wide' });
        match.attempts = innings.attempts;
        if (!storeMatch(match)) throw new Error('Could not save the spin return fixture');
      });
      await page.goto(new URL('/play/?match=1&quality=phone-low&renderStats=1', page.url()).href);
      const start = page.getByRole('button', { name: 'Start batting', exact: true });
      await start.waitFor();
      await page.locator('#auto-next').evaluate((box: HTMLInputElement) => {
        box.checked = false;
      });
      const stage = page.locator('#practice');
      if (
        (await page.locator('#score').textContent()) !== '28 / 1' ||
        (await stage.getAttribute('data-legal')) !== '18' ||
        (await page.locator('#on-strike').textContent()) !== 'Kim Shah · LHB'
      )
        throw new Error('The spin return fixture did not match the recorded position');
      await stage.evaluate((node) => {
        const element = node as HTMLElement;
        const sample = () => {
          if (element.dataset.ballHolder === 'bowler') element.dataset.sawSpinReturn = 'true';
          else requestAnimationFrame(sample);
        };
        requestAnimationFrame(sample);
      });
      await start.click();
    },
    async verify(page) {
      const stage = page.locator('#practice');
      if (
        (await stage.getAttribute('data-bowling-style')) !== 'leg' ||
        (await stage.getAttribute('data-saw-spin-return')) !== 'true'
      )
        throw new Error('The bowler did not secure the return after the leg-spin delivery');
    },
  },
  '2027-accessible-match': {
    kind: 'page',
    path: '/',
    viewport: PHONE_LANDSCAPE,
    // At 0.7× the final single and match outro take about 15.4 s.
    duration: 16.5,
    playbackRate: 6,
    frameMs: 65,
    seed: 1,
    async setup(page, advance) {
      for (let i = 0; i < 3; i++) await page.keyboard.press('Tab');
      if (
        !(await page
          .getByRole('link', { name: 'Settings' })
          .evaluate((link) => link.matches(':focus')))
      )
        throw new Error('Settings was not reachable by Tab from Home');
      await page.keyboard.press('Enter');
      await page.getByRole('heading', { name: 'Settings' }).waitFor();
      for (let i = 0; i < 5; i++) await page.keyboard.press('Tab');
      await page.keyboard.press('h');
      await page.keyboard.press('Tab');
      await page.keyboard.press('r');
      await page.keyboard.press('Tab');
      await page.keyboard.press('7');
      await page.keyboard.press('Tab');
      await page.keyboard.press('o');
      await page.keyboard.press('Tab');
      await page.keyboard.press('Tab');
      await page.keyboard.press('Enter');
      await page.getByRole('heading', { name: 'Cricket', exact: true }).waitFor();
      const settings = await page.evaluate(() =>
        JSON.parse(localStorage.getItem('cricket:preferences') ?? '{}'),
      );
      if (
        !settings.highContrast ||
        settings.motion !== 'reduce' ||
        settings.casualSpeed !== 0.7 ||
        settings.cheerCamera !== false
      )
        throw new Error('Accessibility settings could not be saved with the keyboard');
      await auditMenus(page);
      await page.evaluate(async () => {
        const setupModule = '/src/game/match-setup.ts';
        const savedModule = '/src/game/saved-match.ts';
        const inningsModule = '/src/game/practice-innings.ts';
        const { DEFAULT_SETUP } = await import(setupModule);
        const { newMatch, progressMatch } = await import(savedModule);
        const { createPracticeInnings } = await import(inningsModule);
        const saved = newMatch(DEFAULT_SETUP, 'heads', 'bat', 'heads');
        const first = createPracticeInnings(2, undefined, saved.match);
        for (let ball = 0; ball < 12; ball++) first.finish({ boundary: 4 });
        const second = createPracticeInnings(2, undefined, saved.match);
        for (let ball = 0; ball < 11; ball++) second.finish({});
        if (!progressMatch(saved, 11) || saved.stage !== 'play')
          throw new Error('Could not prepare the final delivery');
      });
      await page.goto(new URL('/play/?match=1&quality=phone-low&renderStats', page.url()).href);
      const start = page.getByRole('button', { name: 'Start timing' });
      await start.waitFor();
      await start.press('Enter');
      await advance(300);
      const meter = page.locator('#bowling output');
      const position = await meter.getAttribute('style');
      await page.keyboard.press('Escape');
      const pause = page.getByRole('dialog', { name: 'Play paused' });
      await pause.waitFor();
      await advance(1500);
      if ((await meter.getAttribute('style')) !== position)
        throw new Error('The bowling timer moved while paused');
      await pause.getByRole('button', { name: 'Resume match' }).press('Enter');
      // Let the native dialog close event restart the meter at the paused time.
      await advance(0);
      await advance(1315);
      if ((await meter.getAttribute('data-ready')) !== 'true')
        throw new Error('The resumed bowling meter missed the release window');
      await page.evaluate(() => {
        const stage = document.querySelector<HTMLElement>('#practice');
        const marker = document.querySelector<HTMLElement>('#ball-marker');
        const caption = document.querySelector('#sound-caption');
        if (!stage || !marker || !caption) throw new Error('Missing accessibility controls');
        const observer = new MutationObserver(() => {
          if (!marker.hidden) stage.dataset.sawBallMarker = 'true';
          if (caption.textContent) stage.dataset.sawSoundCaption = 'true';
        });
        observer.observe(marker, { attributes: true, attributeFilter: ['hidden'] });
        observer.observe(caption, { childList: true });
      });
      await page.getByRole('button', { name: 'Release ball' }).press('Enter');
    },
    async verify(page) {
      const stage = page.locator('#practice');
      const state = await stage.evaluate((element) => ({
        reduced: element.hasAttribute('data-reduced-motion'),
        camera: element.dataset.cameraShot,
        speed: Number(element.dataset.playbackSpeed),
        marker: element.dataset.sawBallMarker,
        caption: element.dataset.sawSoundCaption,
        legal: element.dataset.legal,
        phase: element.dataset.phase,
        presentation: element.dataset.presentation,
        cue: document.getElementById('cue')?.textContent,
        result: document.querySelector<HTMLDialogElement>('#play-result')?.open,
        summary: document.getElementById('result-score')?.textContent,
      }));
      if (
        !state.reduced ||
        state.camera !== 'live' ||
        state.speed !== 0.7 ||
        state.marker !== 'true' ||
        state.caption !== 'true' ||
        state.legal !== '12' ||
        !state.result ||
        state.summary !== 'India win by 47 runs.' ||
        !(await page.getByRole('dialog', { name: 'Match result' }).isVisible())
      )
        throw new Error(
          `The accessible delivery did not reach the result: ${JSON.stringify(state)}`,
        );
    },
  },
  '2027-result-scorecard-tabs': {
    kind: 'page',
    path: '/',
    viewport: { width: 390, height: 844 },
    duration: 4.5,
    playbackRate: 1.5,
    frameMs: 85,
    seed: 1,
    async setup(page) {
      const names = await page.evaluate(async () => {
        const setupModule = '/src/game/match-setup.ts';
        const savedModule = '/src/game/saved-match.ts';
        const inningsModule = '/src/game/practice-innings.ts';
        const { DEFAULT_SETUP } = await import(setupModule);
        const { newMatch, progressMatch } = await import(savedModule);
        const { createPracticeInnings } = await import(inningsModule);
        const saved = newMatch({ ...DEFAULT_SETUP, overs: 5 }, 'heads', 'bowl', 'heads');
        const score = (overs: readonly (readonly (0 | 4 | 6 | 'catch')[])[]) => {
          const innings = createPracticeInnings(5, undefined, saved.match);
          for (const over of overs)
            for (const ball of over)
              innings.finish(
                ball === 'catch'
                  ? { dismissal: { kind: 'caught', fielder: 1 } }
                  : ball
                    ? { boundary: ball }
                    : {},
              );
          return innings.attempts;
        };
        score([
          ['catch', 4, 0, 0, 0, 0],
          [6, 'catch', 0, 0, 0, 0],
          [4, 4, 'catch', 0, 0, 0],
          [6, 4, 'catch', 0, 0, 0],
          [4, 0, 0, 0, 0, 0],
        ]);
        const attempts = score([
          [4, 'catch', 0, 0, 0, 0],
          [4, 'catch', 0, 0, 0, 0],
          [6, 'catch', 0, 0, 0, 0],
          [6, 0, 0, 0, 0, 0],
          [6, 6, 4],
        ]);
        if (!progressMatch(saved, attempts) || saved.stage !== 'result')
          throw new Error('The finished match fixture could not be saved');
        return {
          teams: [saved.setup.fielding, saved.setup.batting],
          catcher: saved.lineups[0][1].name,
          bowler: saved.lineups[0][9].name,
          leaders: [
            [2, 3, 1, 4].map((id) => saved.lineups[1][id].name),
            [9, 10, 6, 7].map((id) => saved.lineups[0][id].name),
            [4, 2, 3, 0].map((id) => saved.lineups[0][id].name),
            [9, 10, 6, 7].map((id) => saved.lineups[1][id].name),
          ],
        };
      });
      await page.goto(new URL('/play/?match=1&quality=phone-low', page.url()).href);
      const result = page.getByRole('dialog', { name: 'Match result' });
      await result.waitFor();
      const tabs = result.getByRole('tab');
      if ((await tabs.allTextContents()).join('|') !== ['Overview', ...names.teams].join('|'))
        throw new Error('Expected a result overview and one scorecard tab per innings');
      if (
        (await result.locator('#result-score').textContent()) !==
        `${names.teams[1]} win by 7 wickets.`
      )
        throw new Error('The result did not name the chasing side as the winner');
      const overview = result.getByRole('tabpanel', { name: 'Overview' });
      const order = await overview.locator('.result-innings-heading small').allTextContents();
      const winner = await overview.locator('.result-innings[data-winner] h3').innerText();
      if (order.join('|') !== '1st innings|2nd innings' || !winner.includes(names.teams[1]))
        throw new Error('Expected the innings in match order and the winner highlighted');
      const tables = await overview.getByRole('table').all();
      if (await overview.locator('caption, thead').count())
        throw new Error('The result overview still uses space for table headings');
      const height = await overview.evaluate((panel) => panel.getBoundingClientRect().height);
      if (height > 310) throw new Error(`The result overview is ${height}px tall`);
      for (const [index, table] of tables.entries()) {
        const leaders = await table.locator('tbody tr td:first-child').allTextContents();
        if (leaders.join('|') !== names.leaders[index]?.join('|'))
          throw new Error(`Unexpected leader order in table ${index + 1}: ${leaders.join(', ')}`);
      }
      const columns = await overview
        .locator('.result-leaders')
        .evaluateAll((groups) =>
          groups.map((group) =>
            [...group.children].map((table) => table.getBoundingClientRect().left),
          ),
        );
      if (tables.length !== 4 || columns.some(([left, right]) => !(Number(left) < Number(right))))
        throw new Error('Expected batting and bowling side by side in both innings');
      await page.keyboard.press('ArrowRight');
      const detail = result.getByText(`caught · ${names.catcher} · b ${names.bowler}`);
      if (!(await detail.isVisible()) || (await result.getByRole('tabpanel').count()) !== 1)
        throw new Error('The innings tab did not show the credited catcher and bowler');
      await page.keyboard.press('Home');
      await result.locator('[role="tablist"]').evaluate((list) => {
        list.querySelectorAll<HTMLButtonElement>('button').forEach((tab, index) => {
          if (index) setTimeout(() => tab.click(), 1450 + index * 850);
        });
      });
    },
  },
  '2027-result-scorecard-openers': {
    kind: 'page',
    path: '/',
    viewport: { width: 390, height: 844 },
    duration: 1,
    frameMs: 85,
    seed: 1,
    async setup(page) {
      for (const finish of ['wide', 'four'] as const) {
        const names = await page.evaluate(async (finish) => {
          const setupModule = '/src/game/match-setup.ts';
          const savedModule = '/src/game/saved-match.ts';
          const inningsModule = '/src/game/practice-innings.ts';
          const { DEFAULT_SETUP } = await import(setupModule);
          const { newMatch, progressMatch } = await import(savedModule);
          const { createPracticeInnings } = await import(inningsModule);
          const saved = newMatch({ ...DEFAULT_SETUP, overs: 2 }, 'heads', 'bowl', 'heads');
          const first = createPracticeInnings(2, undefined, saved.match);
          for (let ball = 0; ball < 12; ball++) first.finish({});
          const chase = createPracticeInnings(2, undefined, saved.match);
          chase.finish(finish === 'wide' ? { illegal: 'wide' } : { boundary: 4 });
          if (!progressMatch(saved, chase.attempts) || saved.stage !== 'result')
            throw new Error('Could not save the finished chase');
          return saved.lineups[0].slice(0, 2).map(({ name }: { name: string }) => name);
        }, finish);
        await page.goto(new URL('/play/?match=1&quality=phone-low', page.url()).href);
        const overview = page.getByRole('tabpanel', { name: 'Overview' });
        const batting = overview.locator('.result-innings[data-winner]').getByRole('table').first();
        await batting.waitFor();
        const rows = await batting
          .locator('tbody tr')
          .evaluateAll((rows) =>
            rows.map((row) => [...row.children].map((cell) => cell.textContent)),
          );
        const expected = [
          [names[0], finish === 'wide' ? '0* (0)' : '4* (1)'],
          [names[1], '0* (0)'],
        ];
        if (JSON.stringify(rows) !== JSON.stringify(expected))
          throw new Error(`Expected both openers in the ${finish} chase: ${JSON.stringify(rows)}`);
      }
    },
  },
  '2027-field-edit-over-change': {
    kind: 'page',
    path: '/',
    viewport: PHONE_LANDSCAPE,
    duration: 14,
    playbackRate: 3,
    frameMs: 80,
    seed: 1,
    async setup(page, advance) {
      await page.evaluate(async () => {
        const setupModule = '/src/game/match-setup.ts';
        const savedModule = '/src/game/saved-match.ts';
        const inningsModule = '/src/game/practice-innings.ts';
        const { DEFAULT_SETUP } = await import(setupModule);
        const { newMatch, storeMatch } = await import(savedModule);
        const { createPracticeInnings } = await import(inningsModule);
        const saved = newMatch({ ...DEFAULT_SETUP, overs: 5 }, 'heads', 'bowl', 'heads');
        const innings = createPracticeInnings(5, undefined, saved.match);
        for (let ball = 0; ball < 5; ball++) innings.finish({});
        saved.attempts = innings.attempts;
        if (!storeMatch(saved)) throw new Error('Could not save the fielding fixture');
      });
      await page.goto(new URL('/play/?match=1&quality=phone-low&renderStats=1', page.url()).href);
      const field = page.locator('#menu-field');
      await field.click();
      const editor = page.getByRole('dialog', { name: 'Field positions' });
      const map = editor.getByRole('img');
      const before = await map.evaluate((canvas: HTMLCanvasElement) => canvas.toDataURL());
      await editor.locator('#field-position').selectOption({ label: 'gully' });
      const apply = editor.getByRole('button', { name: 'Apply field' });
      if (!(await apply.isEnabled())) throw new Error('A valid gully should be selectable');
      const changed = await map.evaluate((canvas: HTMLCanvasElement) => canvas.toDataURL());
      if (before === changed) throw new Error('The field map did not show the edited position');
      await apply.click();
      await field.click();
      if ((await map.evaluate((canvas: HTMLCanvasElement) => canvas.toDataURL())) !== changed)
        throw new Error('The field change did not reach the active delivery');
      await editor.getByRole('button', { name: 'Close', exact: true }).click();
      await page.locator('#delivery-type').selectOption('off-spin');
      const pitch = page.locator('#pitch');
      for (const key of ['ArrowLeft', 'ArrowLeft', 'ArrowLeft', 'ArrowUp', 'ArrowUp'])
        await pitch.press(key);
      await page.evaluate(() => {
        const stage = document.querySelector<HTMLElement>('#practice');
        const transition = document.getElementById('match-transition');
        const field = document.querySelector<HTMLButtonElement>('#choose-field');
        if (!stage || !transition || !field) throw new Error('Missing match controls');
        function sample(now: number) {
          if (!stage || !transition) return;
          if (transition.textContent?.includes('End of over 1.0')) {
            stage.dataset.overAnnouncementStart ??= String(now);
            if (transition.textContent.includes('New bowler')) stage.dataset.sawNewBowler = 'true';
          }
          if (stage.dataset.phase === 'reset' && stage.dataset.cameraShot === 'live') {
            stage.dataset.walkBackWide = 'true';
            if (stage.dataset.resetGrounded !== 'true') stage.dataset.badCrease = 'true';
          }
          if (stage.dataset.phase === 'reset' && stage.dataset.overAnnouncementStart) {
            stage.dataset.overReadTime = String(now - Number(stage.dataset.overAnnouncementStart));
            setTimeout(() => field?.click(), 350);
          } else requestAnimationFrame(sample);
        }
        requestAnimationFrame(sample);
      });
      await page.getByRole('button', { name: 'Start timing', exact: true }).click();
      await advance(1190);
      await page.getByRole('button', { name: 'Release ball', exact: true }).click();
    },
    async verify(page) {
      const stage = page.locator('#practice');
      const observed = await stage.evaluate((element: HTMLElement) => ({
        legal: element.dataset.legal,
        newBowler: element.dataset.sawNewBowler,
        walkBackWide: element.dataset.walkBackWide,
        badCrease: element.dataset.badCrease,
        readTime: Number(element.dataset.overReadTime),
      }));
      if (
        observed.legal !== '6' ||
        observed.newBowler !== 'true' ||
        observed.walkBackWide !== 'true' ||
        observed.badCrease ||
        observed.readTime < 2000 ||
        !Number.isFinite(observed.readTime)
      )
        throw new Error(
          `Expected a completed over, a bowler intro, and a wide reset: ${JSON.stringify(observed)}`,
        );
    },
  },
  '2027-live-field-presets': {
    kind: 'page',
    path: '/',
    viewport: PHONE_LANDSCAPE,
    duration: 10,
    playbackRate: 2,
    frameMs: 80,
    seed: 1,
    async setup(page, advance) {
      await page.evaluate(async () => {
        const setupModule = '/src/game/match-setup.ts';
        const savedModule = '/src/game/saved-match.ts';
        const inningsModule = '/src/game/practice-innings.ts';
        const { DEFAULT_SETUP } = await import(setupModule);
        const { newMatch, storeMatch } = await import(savedModule);
        const { createPracticeInnings } = await import(inningsModule);
        const saved = newMatch({ ...DEFAULT_SETUP, overs: 5 }, 'heads', 'bowl', 'heads');
        const innings = createPracticeInnings(5, undefined, saved.match);
        innings.finish({});
        saved.attempts = 1;
        if (!storeMatch(saved)) throw new Error('Could not save the fielding fixture');
      });
      await page.goto(new URL('/play/?match=1&quality=phone-low&renderStats=1', page.url()).href);
      await page.locator('#auto-next').uncheck();
      const editor = page.getByRole('dialog', { name: 'Field positions' });
      const presets = editor.getByLabel('Field preset');
      await page.locator('#menu-field').click();
      await presets.selectOption({ label: 'Boundary defence' });
      const apply = editor.locator('#apply-field');
      if (!(await apply.isDisabled())) throw new Error('The powerplay must limit boundary riders');
      await presets.selectOption({ label: 'Balanced ring' });
      await apply.click();
      await page.getByRole('button', { name: 'Start timing', exact: true }).click();
      await advance(1190);
      await page.getByRole('button', { name: 'Release ball', exact: true }).click();
      await advance(250);
      const field = page.locator('#practice-hud #choose-field');
      await field.click();
      if ((await apply.textContent()) !== 'Apply next ball') throw new Error('Ball was not live');
      const frame = await page.locator('#practice').getAttribute('data-render-frame');
      await advance(300);
      if ((await page.locator('#practice').getAttribute('data-render-frame')) !== frame)
        throw new Error('The delivery continued underneath the field editor');
      await page.evaluate(() => {
        const select = document.querySelector<HTMLSelectElement>('#field-preset');
        const apply = document.querySelector<HTMLButtonElement>('#apply-field');
        if (!select || !apply) throw new Error('The field editor did not open');
        setTimeout(() => {
          select.value = 'leg-side';
          select.dispatchEvent(new Event('change'));
        }, 1350);
        setTimeout(() => apply.click(), 3000);
      });
    },
    async verify(page) {
      const path = page.url();
      const attempts = Number(await page.locator('#practice').getAttribute('data-attempts'));
      if (attempts !== 2)
        throw new Error(`Expected the paused delivery to finish once, saw ${attempts}`);
      await page.goto(path);
      await page.locator('#menu-field').click();
      const editor = page.getByRole('dialog', { name: 'Field positions' });
      if ((await editor.getByLabel('Field preset').inputValue()) !== 'leg-side')
        throw new Error('The chosen field was not restored after reloading the match');
    },
  },
  '2027-touch-input': {
    kind: 'page',
    path: '/play/?quick=1&quality=phone-low&renderStats=1',
    viewport: { width: 360, height: 740 },
    hasTouch: true,
    frameMs: 40,
    duration: 0.32,
    seed: 1,
    async setup(page, advance) {
      await page.getByRole('button', { name: 'Start batting', exact: true }).tap();
      await advance(160);
      const drive = page.locator('[data-bat-arrow="left"]');
      const finger = { isPrimary: true, pointerId: 3, pointerType: 'touch', button: 0 };
      await drive.locator('span').dispatchEvent('pointerdown', finger);
      if (!(await drive.evaluate((b) => getComputedStyle(b).outlineStyle === 'solid')))
        throw new Error('No feedback on initial touch');
      await drive.dispatchEvent('pointercancel', finger);
      if (await page.locator('[data-touch-press], [data-queued]').count())
        throw new Error('Cancelled touch left a press or shot behind');
      await drive.tap();
      if ((await page.locator('#cue').textContent()) !== 'Shot queued')
        throw new Error('No immediate feedback after tap');
      if (await page.locator('[data-touch-press]').count())
        throw new Error('Press remained after touch release');
    },
  },
  '2027-shot-input': {
    kind: 'page',
    path: '/play/?quick=1&quality=phone-low&renderStats=1',
    viewport: { width: 768, height: 480 },
    frameMs: 16,
    duration: 0.24,
    playbackRate: 0.2,
    seed: 1,
    async setup(page, advance) {
      await page.getByRole('button', { name: 'Start batting', exact: true }).click();
      const left = page.locator('[data-bat-arrow="left"]');
      for (let i = 0; i < 50 && !(await left.isEnabled()); i++) await advance(64);
      if (!(await left.isEnabled())) throw new Error('The shot cue did not open');
      await page.keyboard.press('ArrowLeft');
      if (
        !(await left.evaluate(
          (button) =>
            button.hasAttribute('data-press') && getComputedStyle(button).outlineStyle === 'solid',
        ))
      )
        throw new Error('The first press was not visible before chord resolution');
    },
    async verify(page) {
      if (await page.locator('[data-press]').count()) throw new Error('Stuck key preview');
      if (!(await page.locator('#practice').getAttribute('data-stroke')))
        throw new Error('Expected a played shot');
    },
  },
  '2027-reset-replay': {
    kind: 'page',
    path: '/',
    viewport: { width: 390, height: 844 },
    hasTouch: true,
    frameMs: 120,
    duration: 1.25,
    seed: 1,
    async setup(page, advance) {
      // New Zealand's left-arm opener traps the batter LBW on a leave.
      // The default Australia fixture produces a dot ball instead.
      await page.evaluate(async () => {
        const path = '/src/game/match-setup.ts';
        const { DEFAULT_SETUP, saveMatchSetup } = await import(path);
        saveMatchSetup({ ...DEFAULT_SETUP, fielding: 'New Zealand' });
      });
      await page.goto(
        new URL('/play/?quick=1&setup=1&quality=phone-low&renderStats=1', page.url()).href,
      );
      const stage = page.locator('#practice');
      await page.locator('#next:enabled').waitFor();
      await page.locator('#auto-next').evaluate((input: HTMLInputElement) => {
        input.checked = true;
      });
      await page.locator('#next').evaluate((button: HTMLButtonElement) => button.click());
      // Leave the ball. Skip only after the umpire and wicket close-up, then
      // make sure we commit one delivery and restore the right opener on replay.
      const skip = page.locator('#skip-reaction');
      let decision = false;
      for (let i = 0; i < 32 && !(await skip.isVisible()); i++) {
        await advance(240);
        if (
          (await stage.getAttribute('data-camera-shot')) === 'umpire' &&
          (await page.locator('#cue').textContent()) === 'Out · LBW'
        )
          decision = true;
      }
      if (
        !decision ||
        !(await skip.isVisible()) ||
        (await stage.getAttribute('data-team-reaction')) !== 'wicket'
      )
        throw Error('Expected the LBW call and a skippable celebration before the reset');
      await skip.tap();
      if ((await stage.getAttribute('data-legal')) !== '1' || (await skip.isVisible()))
        throw Error('Skipping the wicket did not commit exactly one ball');
      for (let i = 0; i < 32 && (await stage.getAttribute('data-phase')) !== 'reset'; i++)
        await advance(480);
      if (
        (await stage.getAttribute('data-striker')) !== '2' ||
        (await stage.getAttribute('data-reset-grounded')) !== 'true'
      )
        throw new Error('Missing incoming batter at the crease');
      const first = await stage.getAttribute('data-render-frame');
      await advance(240);
      if (
        (await stage.getAttribute('data-presentation')) !== 'batter' ||
        (await stage.getAttribute('data-render-frame')) === first
      )
        throw new Error('Quick Play froze behind the new-batter card');
      await page.locator('#watch-replay').evaluate((button: HTMLButtonElement) => button.click());
      await advance(360);
      if ((await stage.getAttribute('data-striker')) !== '0')
        throw new Error('Replay lost the opener');
      await page.locator('#skip-replay').evaluate((button: HTMLButtonElement) => button.click());
      const before = await stage.getAttribute('data-replay-original-hash');
      if (
        !before ||
        before !== (await stage.getAttribute('data-replay-hash')) ||
        (await stage.getAttribute('data-striker')) !== '2' ||
        (await stage.getAttribute('data-reset-grounded')) !== 'true'
      )
        throw new Error('Replay did not restore the walk-back and incoming batter');
    },
    async verify(page) {
      for (const viewport of [PHONE_LANDSCAPE, { width: 390, height: 844 }]) {
        await page.setViewportSize(viewport);
        // Polling timers are frozen during capture. Present the resize without
        // advancing the match clock before checking the new layout.
        const [width, height] = await page.evaluate(async () => {
          await window.__vt.advance(0);
          const pitch = document.querySelector<HTMLCanvasElement>('#pitch')!;
          return [pitch.clientWidth, pitch.clientHeight];
        });
        if (width !== viewport.width || height !== viewport.height)
          throw new Error(
            `Pitch ${width}x${height} after rotation to ${viewport.width}x${viewport.height}`,
          );
      }
    },
  },
  ...Object.fromEntries(
    ['landscape', 'portrait'].map((layout): [string, Scenario] => [
      `2027-stand-catch-${layout}`,
      {
        kind: 'page',
        path: '/',
        viewport: layout === 'landscape' ? PHONE_LANDSCAPE : { width: 390, height: 844 },
        duration: 3.85,
        frameMs: 80,
        seed: 1,
        benchmark: true,
        async setup(page, advance) {
          // Keep the left-arm quick opening after the change to reverse batting order.
          await page.evaluate(async () => {
            const path = '/src/game/match-setup.ts';
            const { defaultRoster, saveRoster } = await import(path);
            const xi = defaultRoster('Australia', 'mixed');
            [xi[9], xi[10]] = [xi[10], xi[9]];
            saveRoster('Australia', 'mixed', xi);
          });
          await page.goto(
            new URL('/play/?quick=1&setup=1&quality=phone-low&renderStats=1', page.url()).href,
          );
          await page.locator('#next:enabled').waitFor();
          await page.evaluate(() => {
            document.querySelector<HTMLInputElement>('#auto-next')!.checked = false;
            document.querySelector<HTMLButtonElement>('#next')!.click();
          });
          // A helicopter 549 ms after this bowler's 2474 ms approach reaches an occupied row.
          await advance(3023);
          const shot = page.locator('[data-shot="helicopter"]');
          if (!(await shot.isEnabled())) throw new Error('Missed the early helicopter window');
          await shot.evaluate((button: HTMLButtonElement) => button.click());
          await page.evaluate(() => {
            const stage = document.querySelector<HTMLElement>('#practice')!;
            function sample() {
              const data = stage.dataset;
              if (!data.crowdSixAt && Number(data.crowdFollowing) > 0.65) data.sawIncoming = 'true';
              if (data.cameraShot === 'stands') {
                if (document.querySelector('#cue')?.textContent?.includes('Crowd catch'))
                  data.received = 'true';
                else data.reached = 'true';
              }
              if (data.received && data.cameraShot === 'umpire') data.signalled = 'true';
              requestAnimationFrame(sample);
            }
            requestAnimationFrame(sample);
          });
          await advance(2500);
        },
        async verify(page) {
          const { reached, received, signalled, sawIncoming, crowdFollowing } = await page
            .locator('#practice')
            .evaluate((stage: HTMLElement) => stage.dataset);
          if (!reached || !received || !signalled)
            throw new Error('Expected a reach, a crowd catch and the six signal');
          if (!sawIncoming || Number(crowdFollowing) !== 0)
            throw new Error('Missing pre-boundary crowd swell or crowd did not settle');
        },
      },
    ]),
  ),
  ...Object.fromEntries(
    ['boundary', 'wicket', 'off', 'village'].map((event): [string, PageScenario] => [
      event === 'village' ? '2027-village-score' : `2027-cheer-${event}`,
      {
        kind: 'page',
        path: '/#match-setup',
        viewport: event === 'wicket' ? { width: 390, height: 844 } : PHONE_LANDSCAPE,
        duration: 2.45,
        frameMs: 80,
        seed: 1,
        benchmark: true,
        async setup(page, advance) {
          const wicket = event === 'wicket';
          const venue = wicket ? 'ahmedabad' : 'dharamshala';
          await page.selectOption('#fixture', venue);
          const form = page.locator('#match-setup > form');
          const values = await form.evaluate((el: HTMLFormElement) =>
            Object.fromEntries(new FormData(el)),
          );
          if (values.venue !== venue || values.fielding !== (wicket ? 'Australia' : 'New Zealand'))
            throw new Error('Fixture did not select the venue and opposition');
          // Isolate the camera test by keeping the same opening delivery at both venues.
          await page.evaluate(
            async ({ venue, lighting }) => {
              const module = '/src/game/match-setup.ts';
              const { DEFAULT_SETUP, saveMatchSetup } = await import(module);
              saveMatchSetup({ ...DEFAULT_SETUP, venue, lighting });
            },
            event === 'village' ? { venue: 'lagaan', lighting: 'day' } : values,
          );
          await page.goto(
            new URL('/play/?quick=1&setup=1&quality=phone-low&renderStats=1', page.url()).href,
          );
          await page.locator('#next:enabled').waitFor();
          if (event === 'off') {
            await page.locator('#toggle-cheers').click();
            await page.reload();
            await page.locator('#next:enabled').waitFor();
            if ((await page.locator('#toggle-cheers').getAttribute('aria-pressed')) !== 'false')
              throw new Error('Camera setting did not persist');
          }
          await page.evaluate(startReset, wicket);
          const stage = page.locator('#practice');
          for (let i = 0; i < 35 && !(await stage.getAttribute('data-saw-signal')); i++)
            await advance(320);
          if (wicket) {
            for (let i = 0; i < 55 && !(await stage.getAttribute('data-squad')); i++)
              await advance(160);
          } else await advance(600);
        },
        async verify(page) {
          const { squad, sawSignal, earlyCut, cameraShot, legal } = await page
            .locator('#practice')
            .evaluate((el: HTMLElement) => el.dataset);
          const expected =
            event === 'village'
              ? 'village-score'
              : event === 'off'
                ? undefined
                : event === 'wicket'
                  ? 'cheer-Australia'
                  : 'cheer-India';
          if (
            !sawSignal ||
            earlyCut ||
            squad !== expected ||
            cameraShot?.startsWith('cheer-') ||
            cameraShot === 'village-score' ||
            legal !== '1'
          )
            throw new Error(
              JSON.stringify({ expected, squad, sawSignal, earlyCut, cameraShot, legal }),
            );
        },
      },
    ]),
  ),
  '2027-between-balls': {
    kind: 'page',
    path: '/play/?quick=1&setup=1&quality=phone-low&renderStats=1',
    viewport: PHONE_LANDSCAPE,
    duration: 10.5,
    benchmark: true,
    playbackRate: 1.5,
    frameMs: 80,
    seed: 1,
    async setup(page) {
      await page.locator('#next:enabled').waitFor();
      await page.evaluate(startReset, false);
      await page.evaluate(watchDeliveryFrames, 'handover' as const);
    },
    async verify(page) {
      const { sawSignal, sawWalk, sawNext, badReset, duplicateDraw, singleHandover } = await page
        .locator('#practice')
        .evaluate((stage: HTMLElement) => stage.dataset);
      if (!singleHandover || duplicateDraw) throw Error('Expected one draw at the handover');
      if (!sawSignal || !sawWalk || !sawNext || badReset)
        throw new Error(
          'Expected signal, grounded batters and next approach: ' +
            JSON.stringify({ sawSignal, sawWalk, sawNext, badReset }),
        );
    },
  },
  '2027-floodlit-reaction': {
    kind: 'page',
    path: '/?lighting=night',
    viewport: { width: 1080, height: 600 },
    duration: 3.1,
    benchmark: true,
    frameMs: 80,
    seed: 1,
    async setup(page, advance) {
      const wicket = SCENARIOS['2027-wicket-reaction'];
      if (wicket?.kind !== 'page') throw new Error('Missing wicket fixture');
      const shaderErrors: string[] = [];
      page.on('console', (message) => {
        if (message.type() === 'error' && /shader|WebGLProgram/i.test(message.text()))
          shaderErrors.push(message.text());
      });
      await wicket.setup(page, advance);
      if ((await page.locator('#practice').getAttribute('data-lighting')) !== 'night')
        throw new Error('Expected the reaction under floodlights');
      await advance(4500);
      if (shaderErrors.length) throw new Error(shaderErrors.join('\n'));
    },
    async verify(page) {
      if ((await page.locator('#practice').getAttribute('data-celebration-on-camera')) !== 'true')
        throw new Error('The floodlit bowler did not celebrate in close-up');
    },
  },
  '2027-wicket-reaction': {
    kind: 'page',
    path: '/',
    viewport: PHONE_LANDSCAPE,
    duration: 7.55,
    benchmark: true,
    playbackRate: 1.5,
    frameMs: 80,
    seed: 1,
    async setup(page, advance) {
      const floodlit = new URL(page.url()).searchParams.get('lighting') === 'night';
      await page.evaluate(async (night) => {
        const setupModule = '/src/game/match-setup.ts';
        const savedModule = '/src/game/saved-match.ts';
        const inningsModule = '/src/game/practice-innings.ts';
        const { DEFAULT_SETUP } = await import(setupModule);
        const { newMatch, storeMatch } = await import(savedModule);
        const { createPracticeInnings } = await import(inningsModule);
        const setup = { ...DEFAULT_SETUP, overs: 5 };
        if (night) setup.lighting = 'night';
        const saved = newMatch(setup, 'heads', 'bowl', 'heads');
        const innings = createPracticeInnings(5, undefined, saved.match);
        for (let ball = 0; ball < 2; ball++) innings.finish({ dismissal: { kind: 'bowled' } });
        saved.attempts = innings.attempts;
        saved.broadcastBalls = Array.from({ length: 2 }, () => ({
          innings: 0,
          over: 0,
          runs: 0,
          wicket: true,
          kmh: 116,
          bowler: 9,
          creditedWicket: true,
        }));
        if (!storeMatch(saved)) throw new Error('Could not save the hat-trick fixture');
      }, floodlit);
      const quality = floodlit ? 'desktop' : 'phone-low';
      await page.goto(new URL(`/play/?match=1&quality=${quality}&renderStats=1`, page.url()).href);
      await page.locator('#next:enabled').waitFor();
      await page.locator('#auto-next').uncheck();
      await page.locator('#delivery-type').selectOption('off-spin');
      await page.getByRole('button', { name: 'Start timing', exact: true }).click();
      const pitch = page.locator('#pitch');
      await pitch.press('ArrowLeft');
      for (let i = 0; i < 9; i++) await pitch.press('ArrowUp');
      await advance(1190);
      await page.evaluate(() => {
        const stage = document.querySelector<HTMLElement>('#practice');
        if (!stage) throw new Error('Missing match stage');
        let firstBreak: number | undefined;
        function sample(now: number) {
          if (!stage) return;
          if (stage.dataset.phase === 'approach' && stage.dataset.cameraShot !== 'live')
            throw Error('The bowler lost the run-up view before a stroke was played');
          if (stage.dataset.cameraShot === 'stumps' && !stage.dataset.sawWicketCall) {
            firstBreak ??= now;
            if (now - firstBreak >= 500) stage.dataset.sawStumps = 'true';
          }
          if (stage.dataset.cameraShot === 'umpire' && Number(stage.dataset.crowdEnergy) > 0.5)
            stage.dataset.sawWicketCall = 'true';
          if (
            stage.dataset.teamReaction === 'wicket' &&
            stage.dataset.playerReaction === 'Player_Celebration' &&
            stage.dataset.cameraShot === 'bowler' &&
            stage.querySelector('#cue')?.textContent === 'Out · Bowled' &&
            stage.querySelector('#skip-reaction:not([hidden])')
          ) {
            const caption = stage.querySelector('#cue')?.getBoundingClientRect();
            if (caption && caption.height > 0 && caption.height < stage.clientHeight / 3)
              stage.dataset.celebrationOnCamera = 'true';
          } else requestAnimationFrame(sample);
        }
        requestAnimationFrame(sample);
      });
      await page.getByRole('button', { name: 'Release ball', exact: true }).click();
    },
    async verify(page) {
      const stage = page.locator('#practice');
      const card = await page.locator('#match-transition').textContent();
      if (
        (await stage.getAttribute('data-saw-stumps')) !== 'true' ||
        (await stage.getAttribute('data-saw-wicket-call')) !== 'true' ||
        (await stage.getAttribute('data-celebration-on-camera')) !== 'true' ||
        (await page.locator('#score').textContent()) !== '0 / 3' ||
        !card?.includes('Hat-trick ·') ||
        !card.includes('New batter ·') ||
        !/0 \(1\) · bowled · /.test(card)
      )
        throw new Error(`Expected a hat-trick celebration and batter change, got: ${card}`);
    },
  },
  '2027-match-stats-portrait': {
    kind: 'page',
    path: '/play/?quick=1&quality=phone',
    viewport: { width: 390, height: 844 },
    duration: 2.4,
    playbackRate: 2,
    frameMs: 85,
    seed: 1,
    async setup(page, advance) {
      await page.locator('#auto-next').evaluate((element: HTMLInputElement) => {
        element.checked = false;
      });
      await page.getByRole('button', { name: 'Start batting', exact: true }).click();
      await advance(1881);
      await page.keyboard.press('Space');
      await advance(7800);
      await page.getByRole('button', { name: 'Match stats', exact: true }).click();
      await page.evaluate(() => {
        const tabs = document.querySelectorAll<HTMLButtonElement>('#broadcast-stats [role="tab"]');
        tabs.forEach((tab, index) => {
          if (index) setTimeout(() => tab.click(), index * 600);
        });
      });
    },
    async verify(page) {
      await page.keyboard.press('Home');
      for (const [name, selectors] of [
        ['Overview', ['#stats-batter-0', '#stats-rate']],
        ['Latest over', ['#stats-over']],
        ['Wagon wheel', ['#wagon-wheel']],
        ['Pitch map', ['#pitch-map']],
      ] as const) {
        const tab = page.getByRole('tab', { name, selected: true });
        if (!(await tab.count()) || (await page.getByRole('tabpanel').count()) !== 1)
          throw new Error(`Expected one visible panel with ${name} selected`);
        if (!(await tab.evaluate((tab) => document.activeElement === tab)))
          throw new Error(`Keyboard focus did not follow ${name}`);
        for (const selector of selectors) {
          const bounds = await page.locator(selector).boundingBox();
          if (
            !bounds ||
            bounds.x < 0 ||
            bounds.y < 0 ||
            bounds.x + bounds.width > 390 ||
            bounds.y + bounds.height > 844
          )
            throw new Error(`Broadcast stats are clipped in portrait: ${selector}`);
        }
        await page.keyboard.press('ArrowRight');
      }
      await page.keyboard.press('End');
      if (!(await page.getByRole('tab', { name: 'Pitch map', selected: true }).count()))
        throw new Error('End did not select the final chart');
      await page.getByRole('button', { name: 'Back to play' }).click();
      if (await page.getByRole('dialog', { name: 'Match stats' }).isVisible())
        throw new Error('Back to play did not close the stats');
    },
  },
  '2027-match-bowling-slips-running': {
    kind: 'page',
    path: '/',
    viewport: PHONE_LANDSCAPE,
    duration: 4.8,
    playbackRate: 1.5,
    frameMs: 55,
    seed: 1,
    async setup(page, advance) {
      await page.evaluate(async () => {
        const setupModule = '/src/game/match-setup.ts';
        const savedModule = '/src/game/saved-match.ts';
        const inningsModule = '/src/game/practice-innings.ts';
        const { DEFAULT_SETUP } = await import(setupModule);
        const { newMatch, storeMatch } = await import(savedModule);
        const { createPracticeInnings } = await import(inningsModule);
        const saved = newMatch({ ...DEFAULT_SETUP, overs: 5 }, 'heads', 'bowl', 'heads');
        const innings = createPracticeInnings(5, undefined, saved.match);
        for (let i = 0; i < 3; i++) innings.finish({});
        saved.attempts = innings.attempts;
        if (!storeMatch(saved)) throw new Error('Could not save the match fixture');
      });
      await page.goto(new URL('/play/?match=1&quality=phone-low&renderStats=1', page.url()).href);
      const start = page.getByRole('button', { name: 'Start timing', exact: true });
      await start.waitFor();
      const stage = page.locator('#practice');
      if (
        (await stage.getAttribute('data-legal')) !== '3' ||
        (await stage.getAttribute('data-batter-hand')) !== 'right' ||
        (await stage.getAttribute('data-slips-across-guard')) !== 'true'
      )
        throw new Error('The saved bowling innings did not render two slips across the RHB guard');
      await page.locator('#auto-next').uncheck();
      if (await page.locator('#running-view').isVisible())
        throw new Error('The runner panel already shows before release');
      await page.evaluate(() => {
        const stage = document.querySelector<HTMLElement>('#practice');
        const view = document.querySelector<HTMLElement>('#running-view');
        const markers = [...document.querySelectorAll<HTMLElement>('[data-runner]')];
        const status = document.getElementById('running-state');
        if (!stage || !view || markers.length !== 2 || !status)
          throw new Error('Missing runner HUD');
        function sample() {
          if (!stage || !view || !status) return;
          if (
            !view.hidden &&
            status.textContent === 'Running' &&
            markers.every((marker) => {
              const position = Number.parseFloat(
                marker.style.getPropertyValue('--crease-progress'),
              );
              return position > 3 && position < 97;
            })
          )
            stage.dataset.opponentsRunningVisible = 'true';
          requestAnimationFrame(sample);
        }
        requestAnimationFrame(sample);
      });
      const pitch = page.locator('#pitch');
      await pitch.press('ArrowRight');
      await pitch.press('ArrowRight');
      await start.click();
      await advance(1190);
      await page.getByRole('button', { name: 'Release ball', exact: true }).click();
    },
    async verify(page) {
      if (
        (await page.locator('#practice').getAttribute('data-opponents-running-visible')) !== 'true'
      )
        throw new Error('The saved bowling innings never showed both opponents running');
      if (await page.getByRole('button', { name: 'Run ↑', exact: true }).isVisible())
        throw new Error('The bowling side can see the batting run controls');
    },
  },
  '2027-quick-stroke': {
    kind: 'page',
    path: '/play/?quick=1&quality=phone-low&renderStats=1',
    viewport: PHONE_LANDSCAPE,
    hasTouch: true,
    duration: 8.4,
    playbackRate: 1.5,
    frameMs: 80,
    seed: 1,
    async setup(page, advance) {
      await page.getByRole('button', { name: 'Start batting', exact: true }).tap();
      await advance(220);
      await page.locator('[data-touch-bat][data-shot="lofted-drive"]').tap();
      await page.evaluate(() => {
        const stage = document.querySelector<HTMLElement>('#practice')!;
        const cue = document.querySelector<HTMLElement>('#cue')!;
        function watch() {
          const state = stage.dataset;
          if (state.phase === 'approach' && state.cameraShot !== 'live')
            throw Error('The camera left the bowler before the queued shot');
          if (state.cameraShot === 'batter') state.hit = cue.textContent ?? '';
          // The reset can reuse the outfield view and boundary age after clearing the cue.
          if (
            state.phase === 'follow' &&
            state.cameraShot === 'outfield' &&
            Number(state.boundaryAge) >= 0.7
          ) {
            if (cue.textContent !== 'Four' || !cue.getClientRects().length)
              throw Error(`Missing Four at the rope after ${state.boundaryAge}s`);
            state.ropeCall = cue.textContent;
          }
          if (state.cameraShot === 'umpire') state.officialCall = cue.textContent ?? '';
          if (state.cameraShot?.startsWith('cheer-')) state.afterCall = state.cameraShot;
          requestAnimationFrame(watch);
        }
        watch();
      });
      // Use the same cadence for the queued swing and the start of the clip.
      await advance(1800);
    },
    async verify(page) {
      const { hit, ropeCall, officialCall, afterCall, legal, deliveryEnding, stroke, cameraShot } =
        await page.locator('#practice').evaluate((stage) => stage.dataset);
      if (
        hit !== 'Lofted drive · Clean hit' ||
        ropeCall !== 'Four' ||
        officialCall !== 'Four' ||
        afterCall !== 'cheer-India' ||
        legal !== '1'
      )
        throw Error(
          JSON.stringify({
            hit,
            ropeCall,
            officialCall,
            afterCall,
            legal,
            deliveryEnding,
            stroke,
            cameraShot,
          }),
        );
    },
  },
  '2027-shot-verdict': {
    kind: 'page',
    path: '/play/?quick=1&setup=1&quality=phone-low&renderStats=1',
    viewport: { width: 1024, height: 576 },
    duration: 8.8,
    playbackRate: 2,
    frameMs: 180,
    seed: 1,
    async setup(page) {
      await page.locator('#batter-hand').selectOption('right');
      await page.getByLabel('Auto next').uncheck();
      await page.getByRole('button', { name: 'Start batting', exact: true }).click();
      await page.evaluate(async () => {
        // Anchor the off-centre swing to the live cue, independent of run-up length.
        const shot = document.querySelector<HTMLButtonElement>('[data-shot="helicopter"]')!;
        for (let i = 0; i < 300 && shot.disabled; i++) await window.__vt.advance(16);
        if (shot.disabled) throw Error('The helicopter timing window never opened');
        await window.__vt.advance(230, 46);
      });
      await page.keyboard.press('m');
    },
    async verify(page) {
      const verdict = page.locator('#feedback strong');
      const text = await verdict.textContent();
      if (
        !(await verdict.isVisible()) ||
        text?.toLowerCase() !== 'helicopter · on time · off-centre · six'
      )
        throw new Error(`Expected visible timing, contact and six for the helicopter, got ${text}`);
    },
  },
  ...Object.fromEntries(
    ['helicopter', 'straight-drive'].map((stroke): [string, Scenario] => [
      `live-broadcast-${stroke}`,
      {
        kind: 'page',
        path: '/play/?quick=1&setup=1&quality=phone-low&renderStats=1',
        viewport: stroke === 'helicopter' ? PHONE_LANDSCAPE : { width: 390, height: 844 },
        duration: stroke === 'helicopter' ? 10.2 : 4.8,
        playbackRate: 1.5,
        frameMs: 34,
        seed: 1,
        async setup(page) {
          await page.locator('#next:enabled').waitFor();
          await page.locator('#auto-next').evaluate((element: HTMLInputElement) => {
            element.checked = false;
          });
          await page.evaluate((stroke) => {
            const stage = document.querySelector<HTMLElement>('#practice');
            const next = document.querySelector<HTMLButtonElement>('#next');
            const run = document.querySelector<HTMLButtonElement>('#run-action');
            const runningView = document.querySelector<HTMLElement>('#running-view');
            const marker = runningView?.querySelector<HTMLElement>('[data-runner="striker"]');
            const shot = document.querySelector<HTMLButtonElement>(
              stroke === 'helicopter' ? '[data-shot="helicopter"]' : '#play-shot',
            );
            if (!stage || !next || !shot || !run || !runningView || !marker)
              throw new Error('Missing match controls');
            const views = new Set<string>();
            function sample() {
              if (!stage || !runningView || !marker) return;
              if (stage.dataset.cameraShot) views.add(stage.dataset.cameraShot);
              stage.dataset.capturedViews = [...views].join(' ');
              if (stage.dataset.teamReaction || stage.dataset.playerReaction)
                stage.dataset.sawReaction = 'true';
              const age = Number(stage.dataset.boundaryAge);
              if (age >= 0 && age < 0.85 && stage.dataset.cameraShot !== 'outfield')
                stage.dataset.earlyCut = 'true';
              if (age >= 0.77 && age < 0.9 && stage.dataset.cameraShot === 'outfield')
                stage.dataset.heldRope = 'true';
              if (!runningView.hidden && !marker.hasAttribute('data-grounded'))
                stage.dataset.sawRunning = 'true';
              requestAnimationFrame(sample);
            }
            function swing() {
              if (shot?.disabled) requestAnimationFrame(swing);
              else
                setTimeout(() => {
                  shot?.click();
                  if (stroke === 'straight-drive') {
                    function runOnce() {
                      if (run?.hidden) requestAnimationFrame(runOnce);
                      else run?.click();
                    }
                    requestAnimationFrame(runOnce);
                  }
                }, 270);
            }
            next.click();
            requestAnimationFrame(swing);
            requestAnimationFrame(sample);
          }, stroke);
        },
        async verify(page) {
          const stage = page.locator('#practice');
          const views = (await stage.getAttribute('data-captured-views'))?.split(' ') ?? [];
          if (
            stroke === 'helicopter' &&
            (views.includes('scorer') || (await stage.getAttribute('data-saw-reaction')) === 'true')
          )
            throw new Error('An ordinary boundary triggered a staged player reaction');
          if (!views.includes('batter')) throw new Error('Missing view from behind the batter');
          if (stroke === 'helicopter' && !views.includes('outfield'))
            throw new Error('Missing elevated view of the ball in the deep');
          if (
            stroke === 'helicopter' &&
            ((await stage.getAttribute('data-held-rope')) !== 'true' ||
              (await stage.getAttribute('data-early-cut')) === 'true')
          )
            throw new Error('The camera cut away before showing the boundary complete');
          if (
            stroke === 'straight-drive' &&
            (await stage.getAttribute('data-saw-running')) !== 'true'
          )
            throw new Error('Missing live runner positions');
        },
      },
    ]),
  ),
  'live-broadcast-catch-hold': {
    kind: 'page',
    path: '/play/?role=bowl&quality=phone-low&renderStats=1',
    viewport: PHONE_LANDSCAPE,
    duration: 6.6,
    playbackRate: 1.7,
    frameMs: 68,
    seed: 1,
    async setup(page, advance) {
      const next = page.locator('#next:enabled');
      await next.waitFor();
      await page.locator('#auto-next').uncheck();
      await page.locator('#batter-hand').selectOption('right');
      await page.locator('#delivery-type').selectOption('off-spin');
      await page.locator('#bowling-crease').selectOption('around');
      const pitch = page.locator('#pitch');
      // Two wides advance the seed and leave the same striker facing the catch delivery.
      for (let i = 0; i < 2; i++) {
        await next.click();
        if (i === 0) for (let step = 0; step < 10; step++) await pitch.press('ArrowRight');
        await advance(1190);
        await next.click();
        await page.evaluate(() => window.__vt.advance(6500, 420));
        for (let frame = 0; frame < 20 && !(await next.isVisible()); frame++) await advance(650);
        if (!(await next.isVisible())) throw new Error('A lead-in delivery stayed live');
      }
      const stage = page.locator('#practice');
      if (
        (await stage.getAttribute('data-attempts')) !== '2' ||
        (await stage.getAttribute('data-batter-hand')) !== 'right'
      )
        throw new Error('Missing lead-in deliveries for the slip catch');
      await next.click();
      for (let i = 0; i < 16; i++) await pitch.press('ArrowLeft');
      for (let i = 0; i < 6; i++) await pitch.press('ArrowUp');
      await page.evaluate(() => {
        const stage = document.querySelector<HTMLElement>('#practice');
        if (!stage) throw new Error('Missing match');
        function sample() {
          if (!stage) return;
          if (stage.dataset.teamReaction || stage.dataset.playerReaction)
            stage.dataset.sawReaction = 'true';
          const age = Number(stage.dataset.catchAge);
          const camera = stage.dataset.cameraShot;
          if (Number.isNaN(age) && camera === 'catch') stage.dataset.catchLead = 'true';
          if (age >= 0 && age < 0.8 && camera !== 'catch') stage.dataset.earlyCut = 'true';
          if (age >= 0.68 && age < 0.85 && camera === 'catch') stage.dataset.catchRecovery = 'true';
          requestAnimationFrame(sample);
        }
        requestAnimationFrame(sample);
      });
      await advance(1190);
      await next.click();
      if ((await stage.getAttribute('data-delivery-ending')) !== 'caught') {
        const aim = await page.locator('#bowling').getAttribute('data-aim');
        throw new Error(
          `Slip fixture at ${aim} ended ${await stage.getAttribute('data-delivery-ending')}`,
        );
      }
    },
    async verify(page) {
      const stage = page.locator('#practice');
      if (
        (await stage.getAttribute('data-attempts')) !== '3' ||
        (await stage.getAttribute('data-saw-reaction')) === 'true' ||
        (await stage.getAttribute('data-catch-lead')) !== 'true' ||
        (await stage.getAttribute('data-catch-recovery')) !== 'true' ||
        (await stage.getAttribute('data-early-cut')) === 'true'
      )
        throw new Error(
          `The broadcast did not hold the slip catch through the gather: ${JSON.stringify(await stage.evaluate(({ dataset }) => ({ lead: dataset.catchLead, recovery: dataset.catchRecovery, cut: dataset.earlyCut, age: dataset.catchAge })))}`,
        );
    },
  },
  'live-broadcast-replay': {
    kind: 'page',
    path: '/play/?quick=1&renderStats=1',
    viewport: PHONE_LANDSCAPE,
    duration: 3,
    frameMs: 90,
    seed: 1,
    async setup(page) {
      await page.locator('#auto-next').evaluate((element: HTMLInputElement) => {
        element.checked = false;
      });
      await page.getByRole('button', { name: 'Start batting', exact: true }).click();
      // Keep the batting cue within its 80 ms presentation cap and skip
      // redundant software frames once the shot has been played.
      await page.evaluate(() => window.__vt.advance(1881, 75));
      await page.keyboard.press('Space');
      await page.evaluate(() => window.__vt.advance(7800, 120));
      await page.getByRole('button', { name: 'Replay last ball', exact: true }).first().click();
      await page.locator('#replay-angle').selectOption('stumps');
    },
    async verify(page) {
      const screen = page.locator('#practice');
      const expected = await screen.getAttribute('data-replay-original-hash');
      const { quality, cameraShot, drawCalls } = await screen.evaluate((stage) => stage.dataset);
      if (quality !== 'desktop' || cameraShot !== 'stumps' || !(Number(drawCalls) <= 300))
        throw new Error(
          `Expected a single desktop stump view within budget, got ${quality} ${cameraShot} ${drawCalls}`,
        );
      const score = await page.locator('#score').textContent();
      await page.getByRole('button', { name: 'Skip replay', exact: true }).click();
      if (
        !expected ||
        (await screen.getAttribute('data-replay-hash')) !== expected ||
        (await page.locator('#score').textContent()) !== score
      )
        throw new Error('Replay changed the recorded delivery or score');
    },
  },
  'hero-night-replay': {
    kind: 'lab',
    scene: 'hero-night-replay',
    duration: 4,
    viewport: { width: 960, height: 600 },
    seed: 1,
  },
  ...Object.fromEntries(
    ['day', 'dusk', 'night'].flatMap((lighting) =>
      ['phone', 'desktop'].map((quality): [string, Scenario] => [
        `2027-light-${lighting}-${quality}`,
        {
          kind: 'page',
          path: `/play/?quick=1&setup=1&quality=${quality}&renderStats=1`,
          viewport: quality === 'phone' ? PHONE_LANDSCAPE : { width: 960, height: 540 },
          duration: 2.5,
          frameMs: 60,
          seed: 1,
          benchmark: lighting === 'night',
          async setup(page) {
            await page.evaluate((condition) => {
              localStorage.setItem(
                'cricket:match-setup',
                JSON.stringify({
                  mode: 'mixed',
                  batting: 'India',
                  fielding: 'Australia',
                  overs: 2,
                  venue: 'stadium',
                  lighting: condition,
                  assist: 'casual',
                  surface: 'standard',
                }),
              );
            }, lighting);
            await page.reload();
            await page.getByRole('button', { name: 'Start batting', exact: true }).click();
          },
          async verify(page) {
            const stage = page.locator('#practice');
            if ((await stage.getAttribute('data-lighting')) !== lighting)
              throw new Error('The capture did not use the selected light condition');
          },
        },
      ]),
    ),
  ),
  ...Object.fromEntries(
    (['day', 'dusk', 'night'] as const).map((lighting): [string, PageScenario] => {
      const mobile = lighting !== 'night';
      const venue = mobile ? 'stadium' : 'ahmedabad';
      return [
        `2027-stands-${lighting}`,
        {
          kind: 'page',
          path: '/',
          viewport: mobile ? PHONE_LANDSCAPE : { width: 960, height: 540 },
          hasTouch: mobile,
          duration: 1.2,
          frameMs: 90,
          seed: 1,
          benchmark: true,
          async setup(page, advance) {
            await page.evaluate(
              ({ venue, lighting }) =>
                localStorage.setItem(
                  'cricket:match-setup',
                  JSON.stringify({
                    mode: 'mixed',
                    batting: 'India',
                    fielding: 'Australia',
                    overs: 2,
                    venue,
                    lighting,
                    assist: 'casual',
                    surface: 'standard',
                  }),
                ),
              { venue, lighting },
            );
            await page.goto(
              new URL(page.url()).origin +
                '/play/?quick=1&setup=1&quality=' +
                (mobile ? 'phone' : 'desktop') +
                '&renderStats=1',
            );
            await page.getByRole('button', { name: 'Start batting', exact: true }).click();
            await advance(920);
          },
          async verify(page, frame) {
            const stage = page.locator('#practice');
            if (
              !frame ||
              (await stage.getAttribute('data-venue')) !== venue ||
              (await stage.getAttribute('data-lighting')) !== lighting ||
              (await page.evaluate(() => matchMedia('(pointer:coarse)').matches)) !== mobile
            )
              throw Error('Wrong stand view');
            // Inspect the final composited frame. Ignore HUD controls at the edges.
            const {
              data,
              info: { width, height },
            } = await sharp(frame).removeAlpha().raw().toBuffer({ resolveWithObject: true });
            let washed = 0,
              count = 0,
              darkRows = 0;
            for (let y = 4; y < height * 0.32; y++) {
              let dark = 0;
              for (let x = Math.floor(width * 0.41); x < width * 0.59; x++) {
                const i = (y * width + x) * 3;
                const luma = 0.21 * data[i]! + 0.72 * data[i + 1]! + 0.07 * data[i + 2]!;
                if (luma > 232) washed++;
                if (luma < 80) dark++;
                count++;
              }
              if (dark > width * 0.052) darkRows++;
            }
            if (washed > count * 0.06 || darkRows < height * 0.07)
              throw Error(
                'Check glare and far-side contrast ' + JSON.stringify({ washed, count, darkRows }),
              );
          },
        },
      ];
    }),
  ),
  'pitch-wear': {
    kind: 'lab',
    scene: 'pitch-wear',
    duration: 2,
    viewport: { width: 960, height: 540 },
    seed: 1,
  },
  ...Object.fromEntries(
    ['laptop', 'integrated'].map((device): [string, PageScenario] => [
      '2027-auto-' + device,
      {
        kind: 'page',
        path: '/',
        viewport: { width: 960, height: 540 },
        duration: 2.4,
        frameMs: 100,
        seed: 1,
        async setup(page) {
          if (device === 'integrated') {
            // Only substitute the adapter name. Both scenes draw the real match
            // through Chromium WebGL, on the capture harness's virtual clock.
            await page.addInitScript(() => {
              const proto = WebGL2RenderingContext.prototype;
              const original = proto.getParameter;
              proto.getParameter = function (key: number) {
                return key === 0x9246 // UNMASKED_RENDERER_WEBGL
                  ? 'ANGLE (Intel Inc., ANGLE Metal Renderer: Intel(R) UHD Graphics 630, Unspecified Version)'
                  : original.call(this, key);
              };
            });
          }
          await page.goto(new URL('/play/?quick=1&renderStats=1', page.url()).href);
          await page.getByRole('button', { name: 'Start batting', exact: true }).click();
        },
        async verify(page) {
          const state = await page.locator('#practice').evaluate((stage) => stage.dataset);
          const expected = device === 'integrated' ? 'phone' : 'desktop';
          const scale = Number(state.resolutionScale);
          if (
            state.quality !== expected ||
            !(scale > 0 && scale < 1) ||
            !(Number(state.drawCalls) > 0)
          )
            throw Error('Auto failed to adapt ' + JSON.stringify([device, state.quality, scale]));
          console.log(device + ' Auto: ' + state.quality + ' at ' + scale);
        },
      },
    ]),
  ),
  '2027-day-batting': {
    kind: 'page',
    path: '/play/?quick=1',
    duration: 3.2,
    viewport: { width: 960, height: 540 },
    frameMs: 42,
    seed: 1,
    async setup(page) {
      await page.getByRole('button', { name: 'Start batting', exact: true }).click();
    },
  },
  'stroke-map': {
    kind: 'lab',
    scene: 'stroke-map',
    duration: 3,
    viewport: { width: 720, height: 720 },
    seed: 1,
  },
  'ball-flight': {
    kind: 'lab',
    scene: 'ball-flight',
    duration: 0.8,
    viewport: PHONE_LANDSCAPE,
    seed: 1,
  },
  'delivery-ball': {
    kind: 'lab',
    scene: 'delivery-ball',
    duration: 2.3,
    viewport: { width: 960, height: 540 },
    seed: 1,
  },
  'delivery-ball-trail': {
    kind: 'lab',
    scene: 'delivery-ball&trail=1',
    duration: 2.3,
    viewport: { width: 960, height: 540 },
    seed: 1,
  },
  'pace-bowler-flight': {
    kind: 'lab',
    scene: 'delivery-ball&bowler=1',
    duration: 7.9,
    viewport: { width: 960, height: 540 },
    seed: 1,
  },
  'pace-sim-release': {
    kind: 'lab',
    scene: 'delivery-ball&bowler=1&release=1',
    duration: 0.5,
    viewport: { width: 960, height: 540 },
    seed: 1,
  },
  ...Object.fromEntries(
    ['clean', 'late', 'edge', 'miss', 'advance', 'hook', 'flick'].map(
      (name): [string, Scenario] => [
        `bat-contact-${name}`,
        {
          kind: 'lab',
          scene: `bat-contact&case=${name}`,
          duration: 2.92,
          viewport: { width: 900, height: 510 },
          seed: 1,
        },
      ],
    ),
  ),
  'pitch-plan': {
    kind: 'lab',
    scene: 'pitch-plan',
    duration: 2,
    viewport: PHONE_LANDSCAPE,
    seed: 1,
  },
  'legacy-2027-delivery': {
    kind: 'page',
    path: '/legacy/?era=2027',
    duration: 5,
    viewport: SMALL_LANDSCAPE,
    frameMs: 50,
    seed: 7,
    setup: startLegacyMatch,
  },
  'legacy-2027-bowler-end': {
    kind: 'page',
    path: '/legacy/?era=2027',
    duration: 7,
    viewport: { width: 768, height: 432 },
    frameMs: 100,
    seed: 7,
    async setup(page, advance) {
      await startLegacyMatch(page, advance);
      await page.locator('#fullscreen').click();
      await advance(50);
      if (!(await page.evaluate(() => document.fullscreenElement?.id === 'stage'))) {
        throw new Error('The match stage did not enter fullscreen');
      }
      await page.evaluate(() => {
        const score = document.getElementById('broadcast-score');
        if (!score) throw new Error('The match scoreboard did not load');
        const observer = new MutationObserver(() => {
          const cue = document.getElementById('batting-cue');
          const play = document.querySelector<HTMLButtonElement>('#stage-controls [data-assisted]');
          if (!cue || cue.hidden || cue.textContent !== 'HIT NOW' || !play || play.disabled) return;
          observer.disconnect();
          play.click();
        });
        observer.observe(score, { subtree: true, childList: true, attributes: true });
      });
      // The seeded toss may put the human side in the field. Start that delivery too.
      const bowl = page.locator('#stage-controls [data-assisted]', { hasText: 'BOWL GOOD LENGTH' });
      if ((await bowl.count()) && (await bowl.isEnabled())) await bowl.dispatchEvent('click');
    },
  },
  'legacy-2027-live-outfield': {
    kind: 'page',
    path: '/legacy/?era=2027',
    duration: 3.2,
    viewport: { width: 940, height: 528 },
    frameMs: 100,
    seed: 7,
    async setup(page, advance) {
      await startOpeningLineup(page, advance, 'Mixed');
      await page.getByRole('button', { name: 'Skip intro' }).click();
      await advance(200);
      const stage = page.locator('#stage');
      const counts = async () =>
        (await stage.getAttribute('data-shared-fielders'))?.split('/').map(Number) ?? [];
      const [active, , male, female] = await counts();
      if (active !== 9 || !male || !female) throw new Error('Mixed outfield must show both bodies');
      await page.locator('#fullscreen').click();
      await advance(100);
      const assisted = page.locator('#stage-controls [data-assisted]');
      let chased = false;
      for (let step = 0; step < 80 && !chased; step++) {
        if ((await assisted.count()) && (await assisted.isEnabled())) {
          const label = (await assisted.textContent())?.trim();
          const cue = (await page.locator('#batting-cue').textContent())?.trim();
          if (label === 'BOWL GOOD LENGTH' || (label === 'PLAY SHOT' && cue === 'HIT NOW')) {
            await assisted.dispatchEvent('click');
          }
        }
        await advance(150);
        chased = ((await counts())[1] ?? 0) > 0;
      }
      if (!chased) throw new Error('No authored forward chase during the played delivery');
    },
  },
  '2027-touch-dive': {
    kind: 'page',
    path: '/play/?role=bowl',
    duration: 2.4,
    viewport: { width: 390, height: 844 },
    frameMs: 70,
    seed: 1,
    async setup(page, advance) {
      await page.locator('#next:enabled').waitFor();
      await page.locator('#auto-next').uncheck();
      await page.locator('#batter-hand').selectOption('left');
      await page.locator('#bowling-crease').selectOption('around');
      for (let step = 0; step < 5; step++) await page.locator('#pitch').press('ArrowDown');
      await startBowling(page, advance, false);
      const dive = page.getByRole('button', { name: 'Dive left', exact: true });
      for (let frame = 0; frame < 48 && !(await dive.isVisible()); frame++) await advance(120);
      if (!(await dive.isVisible()))
        throw new Error('The dive actions did not appear after contact');
      await page.evaluate(() => {
        window.setTimeout(
          () => document.querySelector<HTMLButtonElement>('[data-dive="left"]')?.click(),
          240,
        );
      });
    },
    async verify(page) {
      if ((await page.locator('#practice').getAttribute('data-dive')) !== 'ArrowLeft')
        throw new Error('The dive button did not reach the simulation');
    },
  },
  '2027-tutorial': {
    kind: 'page',
    path: '/',
    duration: 12,
    playbackRate: 2.5,
    viewport: { width: 720, height: 480 },
    frameMs: 80,
    seed: 1,
    async setup(page) {
      await page.getByRole('link', { name: 'Settings', exact: true }).click();
      await page.getByLabel('Graphics quality').selectOption('phone-low');
      await page.getByRole('link', { name: 'Done', exact: true }).click();
      await page.getByRole('link', { name: 'Learn to play', exact: true }).click();
      const start = page.getByRole('button', { name: 'Start batting', exact: true });
      await start.waitFor();
      await page.getByLabel('Auto next').uncheck();
      await start.click();
      await checkLessonStart(page, 'Batting lesson', 'Loft when Play now appears.');
      await page.locator('[data-shot="lofted-drive"]:not([data-advance])').evaluate((loft) => {
        function swing() {
          if (loft.hasAttribute('disabled')) requestAnimationFrame(swing);
          else (loft as HTMLButtonElement).click();
        }
        requestAnimationFrame(swing);
      });
    },
    verify: checkFirstLessonBall,
  },
  '2027-bowling-tutorial': {
    kind: 'page',
    path: '/play/?lesson=bowling&quality=phone-low',
    duration: 10,
    playbackRate: 2,
    viewport: PHONE_LANDSCAPE,
    hasTouch: true,
    frameMs: 70,
    seed: 1,
    async setup(page) {
      await page.getByRole('button', { name: 'Start bowling', exact: true }).waitFor();
      await page.getByLabel('Auto next').uncheck();
      await page.getByRole('button', { name: 'Start bowling', exact: true }).tap();
      await checkLessonStart(page, 'Bowling lesson', 'Aim the circle, then tap Bowl.');
      await page.getByRole('button', { name: 'Bowl', exact: true }).tap();
    },
    verify: checkFirstLessonBall,
  },
  '2027-loading-progress': {
    kind: 'page',
    path: '/play/?quick=1&quality=phone-low',
    duration: 3.5,
    playbackRate: 1.5,
    viewport: PHONE_LANDSCAPE,
    frameMs: 65,
    seed: 1,
    async setup(page) {
      await page.route('**/2027-female-fit.glb', async (route) => {
        await page.waitForFunction(() => performance.now() >= 1500);
        await route.continue();
      });
      await page.reload({ waitUntil: 'domcontentloaded' });
      const loading = page.getByRole('button', { name: /Loading pitch… \d+%/ });
      await loading.waitFor();
      if (await loading.isEnabled()) throw new Error('First ball became available while loading');
    },
    async verify(page) {
      await page.getByRole('button', { name: 'Start batting', exact: true }).waitFor();
    },
  },
  '2027-bowling-lesson-end': {
    kind: 'page',
    path: '/play/?lesson=bowling&quality=phone-low',
    duration: 9,
    playbackRate: 2.5,
    viewport: { width: 900, height: 500 },
    frameMs: 80,
    seed: 1,
    async setup(page, advance) {
      const next = page.locator('#next');
      const stage = page.locator('#practice');
      await page.getByRole('button', { name: 'Start timing', exact: true }).waitFor();
      await page.getByLabel('Auto next').uncheck();
      for (let ball = 1; ball <= 3; ball++) {
        await next.click();
        await advance(1190);
        await page.getByRole('button', { name: 'Release ball', exact: true }).click();
        if (ball < 3) {
          for (
            let elapsed = 0;
            elapsed < 12000 && (await stage.getAttribute('data-legal')) !== String(ball);
            elapsed += 600
          )
            await advance(600);
          if ((await stage.getAttribute('data-legal')) !== String(ball))
            throw new Error(`Bowling lesson did not count delivery ${ball}`);
        }
      }
    },
    async verify(page) {
      const dialog = page.getByRole('dialog', { name: 'Bowling complete' });
      const home = dialog.getByRole('button', { name: 'Home', exact: true });
      const duplicate = dialog.getByRole('link', { name: 'Home', exact: true });
      if ((await home.count()) !== 1 || (await duplicate.count()) !== 0)
        throw new Error('The bowling lesson must end with one visible Home action');
      if ((await page.locator('#practice').getAttribute('data-legal')) !== '3')
        throw new Error('The bowling lesson must finish after three legal deliveries');
      const lobby = new URL('../', page.url());
      await home.click();
      await page.waitForURL(lobby.href);
    },
  },
  ...Object.fromEntries(
    (
      [
        ['desktop', { width: 1280, height: 720 }],
        ['portrait', { width: 390, height: 844 }],
        ['landscape', PHONE_LANDSCAPE],
      ] as const
    ).flatMap(([size, viewport]) =>
      (['win', 'loss'] as const).map((result): [string, PageScenario] => {
        const touch = size !== 'desktop';
        const won = result === 'win';
        const bowl = size === 'portrait';
        return [
          `2027-toss-${size}-${result}`,
          {
            kind: 'page',
            path: '/#match-setup',
            viewport,
            hasTouch: touch,
            duration: 1.5,
            frameMs: 100,
            seed: 7,
            async setup(page) {
              if (size === 'landscape') await page.emulateMedia({ reducedMotion: 'reduce' });
              await page.evaluate((heads) => {
                Object.defineProperty(crypto, 'getRandomValues', {
                  value: (values: Uint32Array) => values.fill(heads ? 1 : 2),
                });
              }, won);
              await page.getByRole('button', { name: 'Play match', exact: true }).click();
              if (bowl) await page.getByLabel('If you win').selectOption('bowl');
              const flip = page.getByRole('button', { name: 'Flip coin' });
              if (touch) await flip.tap();
              else await flip.press('Enter');
              await page.locator('#play-pause #next:enabled').waitFor();
            },
            async verify(page) {
              const summary = await page.locator('#play-pause').evaluate((dialog) => {
                const header = dialog.querySelector('header')!;
                const button = header.querySelector('button');
                const { top, bottom, left, right } = header.getBoundingClientRect();
                const modal = dialog.getBoundingClientRect();
                return {
                  open: dialog.matches(':modal'),
                  focused: button === document.activeElement,
                  centered:
                    Math.abs(left + right - innerWidth) <= 2 &&
                    Math.abs(modal.top + modal.bottom - innerHeight) <= 2,
                  fits:
                    top >= 0 && bottom <= innerHeight && header.scrollWidth <= header.clientWidth,
                  face: header.querySelector('#toss-face')?.textContent,
                  title: header.querySelector('h2')?.textContent,
                  role: header.querySelector('#toss-role')?.textContent,
                  start: button?.textContent,
                };
              });
              const batting = won && !bowl;
              if (
                !summary.open ||
                !summary.focused ||
                !summary.centered ||
                !summary.fits ||
                summary.face !== (won ? 'Heads' : 'Tails') ||
                summary.title !== (won ? 'India' : 'Australia') + ' won the toss' ||
                summary.role !== (batting ? 'You bat first' : 'You bowl first') ||
                summary.start !==
                  (batting ? 'Start batting' : touch ? 'Start bowling' : 'Start timing')
              )
                throw Error('Incorrect toss result: ' + JSON.stringify(summary));
              const options = page.getByRole('button', { name: 'Match controls and settings' });
              if (won) {
                if (touch) await options.tap();
                else {
                  await page.keyboard.press('Tab');
                  await page.keyboard.press('Space');
                }
                if (
                  !(await page.locator('#match-key-guide').isVisible()) ||
                  !(await page.locator('#auto-next').isVisible()) ||
                  !(await page.locator('#toggle-sound').isVisible())
                )
                  throw Error('The opening match options are inaccessible');
                await options.click();
                if (!touch) await page.keyboard.press('Shift+Tab');
              }
              if (touch) await page.locator('#next').tap();
              else await page.keyboard.press('Enter');
              if (
                (await page.locator('#play-pause').isVisible()) ||
                (await page.locator('#toss-face').textContent())
              )
                throw Error('The toss should clear on Start');
            },
          },
        ];
      }),
    ),
  ),
  '2027-match-resume': {
    kind: 'page',
    path: '/#match-setup',
    duration: 3.2,
    viewport: { width: 720, height: 480 },
    frameMs: 80,
    seed: 7,
    async setup(page, advance) {
      await page.evaluate(() => {
        Object.defineProperty(crypto, 'getRandomValues', {
          value: (value: Uint8Array) => {
            value[0] = 1;
            return value;
          },
        });
      });
      await page.getByRole('button', { name: 'Play match', exact: true }).click();
      await page.getByRole('button', { name: 'Flip coin', exact: true }).click();
      const next = page.locator('#next:enabled');
      await next.waitFor();
      await page.locator('#auto-next').evaluate((input) => {
        if (input instanceof HTMLInputElement) input.checked = false;
      });
      await next.click();
      await advance(12000);
      const count = await page.locator('#practice').getAttribute('data-legal');
      if (count !== '1') throw new Error('The first ball did not finish');
      await page.reload();
      await next.waitFor();
      if ((await page.locator('#practice').getAttribute('data-legal')) !== count)
        throw new Error('Match did not resume at the saved ball');
      await next.click();
    },
  },
  '2027-match-setup': {
    kind: 'page',
    path: '/#match-setup',
    duration: 2.4,
    viewport: { width: 390, height: 844 },
    frameMs: 100,
    seed: 7,
    async setup(page) {
      const play = page.getByRole('button', { name: 'Play match', exact: true });
      await play.waitFor();
      for (const viewport of [
        { width: 1280, height: 720 },
        { width: 390, height: 844 },
      ]) {
        await page.setViewportSize(viewport);
        const box = await play.boundingBox();
        if (!box || box.y < 0 || box.y + box.height > viewport.height)
          throw new Error('The main action must fit on the initial match setup');
      }
      await page.getByLabel('Players').selectOption('mixed');
      await page.getByLabel('Opposition').selectOption('England');
      await page.getByLabel('Overs per side').selectOption('5');
      await page.evaluate(() => {
        window.setTimeout(() => document.querySelector('summary')?.click(), 1000);
      });
    },
  },
  '2027-team-ngp': {
    kind: 'page',
    path: '/#match-setup',
    duration: 2,
    viewport: PHONE_LANDSCAPE,
    frameMs: 80,
    seed: 7,
    async setup(page, advance) {
      await page.locator('#match-setup select[name="batting"]').selectOption('Team NGP');
      await page.getByText('Edit teams and batting order', { exact: true }).click();
      const roster = await page
        .locator('#editor-players li input[maxlength="40"]')
        .evaluateAll((inputs) => inputs.map((input) => (input as HTMLInputElement).value));
      if (roster.length !== 11 || roster[0] !== 'Rajat J.' || roster[10] !== 'Anshu')
        throw new Error('The team editor did not load Team NGP’s XI');
      if (!(await page.locator('select[name="fielding"] option[value="Team NGP"]').count()))
        throw new Error('Team NGP is missing from the opposition selector');
      await page.evaluate(() => {
        Object.defineProperty(crypto, 'getRandomValues', {
          value: (value: Uint8Array) => {
            value[0] = 1;
            return value;
          },
        });
      });
      await page.getByRole('button', { name: 'Play match', exact: true }).click();
      await page.getByRole('button', { name: 'Flip coin', exact: true }).click();
      const start = page.getByRole('button', { name: 'Start batting', exact: true });
      await start.waitFor();
      const files = await page.evaluate(async () => {
        const bank = await fetch('../assets/audio/2027-voices-match.json').then((res) =>
          res.json(),
        );
        return ['Rajat', 'Mohit'].map(
          (name) => bank[`name/lead/${name}`]?.file as string | undefined,
        );
      });
      if (files.some((file) => !file)) throw new Error('Missing Team NGP’s first-name callouts');
      const clips = Promise.all(
        [...new Set(files)].map((file) =>
          page.waitForResponse((response) => response.ok() && response.url().endsWith(`/${file}`)),
        ),
      );
      await start.click();
      await advance(180);
      await clips;
      await page.locator('#skip-transition').click();
      await advance(160);
    },
    async verify(page) {
      const stage = page.locator('#practice');
      const batters = await page.locator('.live-crease').innerText();
      if (
        (await stage.getAttribute('data-batter-hand')) !== 'right' ||
        !batters.includes('Rajat J.') ||
        !batters.includes('Mohit K.')
      )
        throw new Error(`Expected Team NGP’s right-handed openers: ${batters}`);
    },
  },
  '2027-team-ngp-keeper-bowls': {
    kind: 'page',
    path: '/',
    duration: 2.5,
    viewport: PHONE_LANDSCAPE,
    frameMs: 80,
    seed: 7,
    async setup(page, advance) {
      await page.evaluate(async () => {
        const setupModule = '/src/game/match-setup.ts';
        const savedModule = '/src/game/saved-match.ts';
        const inningsModule = '/src/game/practice-innings.ts';
        const { DEFAULT_SETUP } = await import(setupModule);
        const { newMatch, progressMatch } = await import(savedModule);
        const { createPracticeInnings } = await import(inningsModule);
        const game = newMatch(
          { ...DEFAULT_SETUP, batting: 'Team NGP', overs: 10 },
          'heads',
          'bowl',
          'heads',
        );
        const innings = createPracticeInnings(10, [9, 0, 1, 2, 3, 4, 5, 6, 7, 8, 10], game.match);
        for (let ball = 0; ball < 42; ball++) innings.finish({});
        if (innings.batting.bowler !== 6 || !progressMatch(game, innings.attempts))
          throw new Error('Could not prepare Raunak’s over');
      });
      await page.goto(new URL('/play/?match=1&quality=phone-low&renderStats=1', page.url()).href);
      await page.getByRole('button', { name: 'Start timing', exact: true }).click();
      await advance(1180);
      await page.getByRole('button', { name: 'Release ball', exact: true }).click();
    },
    async verify(page) {
      const stage = await page.locator('#practice').evaluate((element) => element.dataset);
      const bowler = await page.locator('#live-bowler').textContent();
      if (
        bowler !== 'Raunak J.' ||
        stage.keeper !== '9' ||
        stage.bowlingStyle !== 'leg' ||
        stage.fielders !== '11'
      )
        throw new Error(
          `Expected Raunak’s leg spin and Amol keeping wicket: ${JSON.stringify({ bowler, ...stage })}`,
        );
    },
  },
  'legacy-2027-match-setup': {
    kind: 'page',
    path: '/legacy/?era=2027',
    duration: 1,
    viewport: { width: 390, height: 844 },
    frameMs: 100,
    seed: 7,
    async setup(page, advance) {
      await page.locator('#stage-setup').click();
      const dialog = page.getByRole('dialog', { name: 'Match setup' });
      const play = dialog.getByRole('button', { name: 'Play match' });
      for (const viewport of [
        { width: 1280, height: 720 },
        { width: 390, height: 844 },
      ]) {
        await page.setViewportSize(viewport);
        const box = await play.boundingBox();
        if (!box || box.y < 0 || box.y + box.height > viewport.height) {
          throw new Error('Play match must fit in the initial setup view');
        }
      }
      for (const mode of ['Male', 'Female', 'Mixed']) {
        await dialog.locator('.setup-modes label', { hasText: new RegExp(`^${mode}$`) }).click();
        for (const side of ['home', 'away']) {
          const lineup = dialog.locator(`#${side}-roster .player:not(.reserve)`);
          const genders = await lineup.evaluateAll((rows) =>
            rows.map((row) => row.getAttribute('data-roster-gender')),
          );
          const expected = mode === 'Mixed' ? 2 : 1;
          if (
            genders.length !== 11 ||
            new Set(genders).size !== expected ||
            (expected === 1 && genders[0] !== mode.toLowerCase())
          ) {
            throw new Error(`Invalid ${mode} playing XI for ${side}`);
          }
        }
        await dialog.locator('#match-overs').selectOption('2');
        await play.click();
        await dialog.waitFor({ state: 'hidden' });
        await advance(100);
        if (!(await page.locator('#match-format').textContent())?.includes(`${mode} · 2 overs`)) {
          throw new Error(`The match did not start with the selected ${mode} settings`);
        }
        await page.locator('#newmatch').click();
      }
    },
  },
  'legacy-2027-lineup-mixed': {
    kind: 'page',
    path: '/legacy/?era=2027',
    duration: 3.3,
    viewport: { width: 1024, height: 660 },
    frameMs: 90,
    seed: 7,
    setup: (page, advance) => startOpeningLineup(page, advance, 'Mixed'),
  },
  'legacy-2027-lineup-female': {
    kind: 'page',
    path: '/legacy/?era=2027',
    duration: 3.3,
    viewport: { width: 390, height: 844 },
    frameMs: 90,
    seed: 7,
    setup: (page, advance) => startOpeningLineup(page, advance, 'Female'),
  },
  'retro-menu': {
    kind: 'page',
    path: '/',
    duration: 1.8,
    viewport: { width: 1280, height: 800 },
    frameMs: 80,
    seed: 7,
    async setup(page, advance) {
      await page.getByRole('link', { name: 'Retro Edition', exact: true }).click();
      await page.waitForURL(/\/legacy\/\?era=97$/);
      await page.locator('#stage-setup').waitFor();
      await advance(200);
      if (
        !(await page.title()).startsWith('Retro Edition') ||
        !(await page.locator('.brand-name').innerText()).includes('RETRO')
      )
        throw new Error('Missing retro edition title or match branding');
      await page.evaluate(() => {
        window.setTimeout(
          () => document.querySelector<HTMLButtonElement>('#stage-setup')?.click(),
          950,
        );
      });
    },
  },
  'legacy-1997-delivery': {
    kind: 'page',
    path: '/',
    duration: 5,
    viewport: SMALL_LANDSCAPE,
    frameMs: 50,
    seed: 7,
    async setup(page, advance) {
      await page.getByRole('link', { name: 'Set up match' }).click();
      await page.getByRole('combobox', { name: /^Edition/ }).selectOption('1997');
      await page.getByRole('link', { name: 'Continue' }).click();
      await page.waitForURL(/\/legacy\/\?era=97$/);
      await startLegacyMatch(page, advance);
      await page.locator('#fullscreen').click();
      await advance(3900);
      if (!(await page.evaluate(() => document.fullscreenElement?.id === 'stage')))
        throw new Error('The 1997 match stage did not enter fullscreen');
    },
  },
};
