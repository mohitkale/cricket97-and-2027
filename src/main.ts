import { version } from '../package.json';
import { readSavedMatch } from './game/saved-match';
import {
  ACTIONS,
  type Action,
  bindPad,
  defaultKeys,
  loadKeys,
  navigatePad,
  saveKeys,
  validKey,
  withKey,
} from './platform/actions';
import { isTier } from './platform/tier';
import { FIRST_BALL_AUDIO } from './render/first-ball-assets';
import { EDITIONS, isRetroPreview, ORIGINAL_1997_PATH } from './ui/editions';
import { bindMatchSetup, setupPanel } from './ui/match-setup';
import { readPreferences, writePreferences } from './ui/preferences';
import './ui/theme.css';
import './ui/home.css';

const app = document.querySelector<HTMLDivElement>('#app');
if (!app) throw new Error('Missing #app element');
const base = import.meta.env.BASE_URL;
const query = new URLSearchParams(location.search);
const retroPreview = isRetroPreview(query);
const classicLink = base + ORIGINAL_1997_PATH;
const asksFor1997 = query.get('edition') === '1997';
if (asksFor1997 && !retroPreview) location.replace(classicLink);
const initialEdition = asksFor1997 && retroPreview ? '1997' : '2027';
const savedMatch = readSavedMatch();
const savedRetro = savedMatch?.match.rules.id === '1997-odi';
const resumeMatch = savedMatch && (!savedRetro || retroPreview);
const resumeEdition = savedRetro ? '&edition=1997&preview=1997' : '';

app.innerHTML = `
  <main class="home">
    <section class="menu-panel" id="home" aria-labelledby="home-title">
      <header><h1 id="home-title" tabindex="-1">Cricket</h1><p>Then. Now. Always.</p></header>
      <div class="menu-actions">
        <a class="primary quick-play" href="${base}play/?quick=1">Quick Play</a>
        ${resumeMatch ? `<a href="${base}play/?match=1${resumeEdition}">Resume match</a>` : ''}
        <div class="menu-row"><a href="#edition">Set up match</a><a href="#settings">Settings</a></div>
        <a href="${base}play/">Practice batting or bowling</a>
        <a href="${base}play/?lesson=batting">Learn to play</a>
        <div class="menu-row">
          <a href="#credits">Credits</a>
          <a href="https://github.com/mohitkale/cricket97-and-2027/issues/new?template=bug.yml">Play feedback</a>
        </div>
      </div>
    </section>
    <section class="menu-panel" id="edition" aria-labelledby="edition-title">
      <header><h1 id="edition-title" tabindex="-1">Choose an edition</h1></header>
      <div class="menu-actions">
        <label>Edition<select id="edition-choice">
          ${[...EDITIONS]
            .reverse()
            .map(({ id, name }) => `<option value="${id}">${name}</option>`)
            .join('')}
        </select></label>
        <a class="primary" id="continue-edition" href="#match-setup">Continue</a>
        <a href="#home">Back</a>
      </div>
    </section>
    ${setupPanel(base, retroPreview)}
    <section class="menu-panel" id="settings" aria-labelledby="settings-title">
      <header><h1 id="settings-title" tabindex="-1">Settings</h1></header>
      <div class="menu-actions">
        <label>Batting assist<select id="setting-assist">
          <option value="casual">Casual</option><option value="classic">Classic</option><option value="pro">Pro</option>
        </select></label>
        <label>Ball trail<select id="setting-trail"><option value="on">On</option><option value="off">Off</option></select></label>
        <label>Sound<select id="setting-sound"><option value="on">On</option><option value="off">Off</option></select></label>
        <label>Graphics quality<select id="setting-quality"><option value="auto">Auto</option><option value="phone-low">Performance</option><option value="phone">Balanced</option><option value="desktop">High</option></select></label>
        <label>Palette<select id="setting-palette"><option value="standard">Standard</option><option value="contrast">High contrast</option></select></label>
        <label>Motion<select id="setting-motion"><option value="system">System setting</option><option value="reduce">Reduced</option><option value="full">Full</option></select></label>
        <label>Casual play speed<select id="setting-casual-speed"><option value="1">Normal</option><option value="0.85">85%</option><option value="0.7">70%</option></select></label>
        <label>Cheerleader camera · Cricket 2027<select id="setting-cheers"><option value="on">After boundaries and wickets</option><option value="off">Off</option></select></label>
        <a href="#controls">Keyboard controls</a>
        <a class="primary" href="#home" id="save-settings">Done</a>
      </div>
    </section>
    <section class="menu-panel" id="controls" aria-labelledby="controls-title">
      <header><h1 id="controls-title" tabindex="-1">Keyboard controls</h1></header>
      <div class="menu-actions">
        <label>Action<select id="control-action">
          ${Object.entries(ACTIONS)
            .map(([id, { label }]) => `<option value="${id}">${label}</option>`)
            .join('')}
        </select></label>
        <button type="button" id="assign-key">Change key</button>
        <p id="assigned-key" aria-live="polite"></p>
        <button type="button" id="reset-keys">Restore defaults</button>
        <a class="primary" href="#settings">Done</a>
      </div>
    </section>
    <section class="menu-panel" id="credits" aria-labelledby="credits-title">
      <header><h1 id="credits-title" tabindex="-1">Credits</h1><p>Cricket: Then. Now. Always. · v${version}</p></header>
      <div class="menu-actions">
        <p>Character and motion assets include work by Quaternius, Grab3D, Cesium, and project contributors. Sky panoramas come from Poly Haven contributors.</p>
        <p>Wrist-spin arm motion adapted from <a href="https://doi.org/10.17632/dh2997483c.1">Nipun Lakshan’s cricket kinematics</a> under <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>.</p>
        <p>Batting, pace and fielding motion tracked and retargeted from <a href="https://commons.wikimedia.org/wiki/File:USC_v_Palmwoods_%E2%80%93_2021-22_Sunshine_Coast_Cricket_Association_Division_6_Semi_Final_(1).webm">USC v Palmwoods by PattmanSport</a> under <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>.</p>
        <p>The cricket crowd was recorded by OroborosNZ. Original commentary was synthesized offline with eSpeak NG and Piper.</p>
        <p>The game collects no player data. Match saves, rosters, and settings stay in this browser.</p>
        <a href="https://github.com/mohitkale/cricket97-and-2027/blob/main/ASSETS.md">Full asset credits and licences</a>
        <a href="https://github.com/mohitkale/cricket97-and-2027/blob/main/PRIVACY.md">Game data and privacy</a>
        <a class="primary" href="#home">Back</a>
      </div>
    </section>
  </main>`;

const setup = document.querySelector<HTMLElement>('#match-setup');
const setMatchEdition = setup && bindMatchSetup(setup, initialEdition);

const editionChoice = document.querySelector<HTMLSelectElement>('#edition-choice');
const continueEdition = document.querySelector<HTMLAnchorElement>('#continue-edition');
const settingsAssist = document.querySelector<HTMLSelectElement>('#setting-assist');
const settingsTrail = document.querySelector<HTMLSelectElement>('#setting-trail');
const settingsQuality = document.querySelector<HTMLSelectElement>('#setting-quality');
const settingsSound = document.querySelector<HTMLSelectElement>('#setting-sound');
const settingsPalette = document.querySelector<HTMLSelectElement>('#setting-palette');
const settingsMotion = document.querySelector<HTMLSelectElement>('#setting-motion');
const settingsSpeed = document.querySelector<HTMLSelectElement>('#setting-casual-speed');
const settingsCheers = document.querySelector<HTMLSelectElement>('#setting-cheers');
const controlAction = document.querySelector<HTMLSelectElement>('#control-action');
const panels = document.querySelectorAll<HTMLElement>('.home > .menu-panel');
if (
  !editionChoice ||
  !continueEdition ||
  !settingsAssist ||
  !settingsTrail ||
  !settingsQuality ||
  !settingsSound ||
  !settingsPalette ||
  !settingsMotion ||
  !settingsSpeed ||
  !settingsCheers ||
  !controlAction
)
  throw new Error('Missing menu controls');

editionChoice.value = initialEdition;

function showPanel(moveFocus: boolean) {
  const target = ['#edition', '#match-setup', '#settings', '#controls', '#credits'].includes(
    location.hash,
  )
    ? location.hash
    : '#home';
  document.documentElement.dataset.edition =
    target === '#edition' || target === '#match-setup' ? editionChoice?.value : '2027';
  for (const panel of panels) {
    panel.hidden = `#${panel.id}` !== target;
    if (!panel.hidden && moveFocus) panel.querySelector('h1')?.focus();
  }
}
editionChoice.addEventListener('change', () => {
  const edition = EDITIONS.find(({ id }) => id === editionChoice.value);
  if (!edition) return;
  document.documentElement.dataset.edition = edition.id;
  continueEdition.href = edition.id === '1997' && !retroPreview ? classicLink : '#match-setup';
  setMatchEdition?.(retroPreview ? edition.id : '2027');
});
const preferences = readPreferences();
settingsAssist.value = preferences.assist;
settingsTrail.value = preferences.trail ? 'on' : 'off';
settingsQuality.value = preferences.quality;
settingsSound.value = preferences.sound ? 'on' : 'off';
settingsPalette.value = preferences.highContrast ? 'contrast' : 'standard';
settingsMotion.value = preferences.motion;
settingsSpeed.value = String(preferences.casualSpeed);
settingsCheers.value = preferences.cheerCamera ? 'on' : 'off';
document.documentElement.toggleAttribute('data-high-contrast', preferences.highContrast);
settingsPalette.addEventListener('change', () => {
  document.documentElement.toggleAttribute(
    'data-high-contrast',
    settingsPalette.value === 'contrast',
  );
});
let menuMusic: HTMLAudioElement | undefined;
function syncMenuMusic() {
  if (settingsSound?.value !== 'on' || document.hidden) {
    menuMusic?.pause();
    return;
  }
  if (!menuMusic) {
    menuMusic = new Audio(`${import.meta.env.BASE_URL}assets/${FIRST_BALL_AUDIO.menu}`);
    menuMusic.loop = true;
    menuMusic.volume = 0.24;
  }
  void menuMusic.play().catch(() => {});
}
document.addEventListener('pointerdown', syncMenuMusic, { once: true });
document.addEventListener('keydown', syncMenuMusic, { once: true });
document.addEventListener('visibilitychange', () => {
  if (menuMusic) syncMenuMusic();
});
settingsSound.addEventListener('change', syncMenuMusic);
window.addEventListener('pagehide', () => menuMusic?.pause());
document.querySelector('#save-settings')?.addEventListener('click', () => {
  writePreferences({
    assist:
      settingsAssist.value === 'classic' || settingsAssist.value === 'pro'
        ? settingsAssist.value
        : 'casual',
    trail: settingsTrail.value === 'on',
    sound: settingsSound.value === 'on',
    cheerCamera: settingsCheers.value === 'on',
    scorerCamera: readPreferences().scorerCamera,
    quality: isTier(settingsQuality.value) ? settingsQuality.value : 'auto',
    highContrast: settingsPalette.value === 'contrast',
    motion:
      settingsMotion.value === 'reduce' || settingsMotion.value === 'full'
        ? settingsMotion.value
        : 'system',
    casualSpeed: settingsSpeed.value === '0.7' ? 0.7 : settingsSpeed.value === '0.85' ? 0.85 : 1,
  });
});
window.addEventListener('hashchange', () => showPanel(true));
showPanel(Boolean(location.hash));

let keys = loadKeys();
let waiting = false;
const keyLabel = document.querySelector('#assigned-key');
function showKey() {
  const action = controlAction?.value as Action;
  const value = keys[action]
    .replace(/^Key/, '')
    .replace(/^Digit/, '')
    .replace(/^Arrow/, 'Arrow ');
  if (keyLabel)
    keyLabel.textContent = waiting ? 'Press a key, or Escape to cancel.' : `Current key: ${value}`;
}
controlAction.addEventListener('change', () => {
  waiting = false;
  showKey();
});
window.addEventListener('hashchange', () => {
  if (location.hash !== '#controls') {
    waiting = false;
    showKey();
  }
});
document.querySelector('#assign-key')?.addEventListener('click', () => {
  waiting = true;
  showKey();
});
document.querySelector('#reset-keys')?.addEventListener('click', () => {
  waiting = false;
  keys = defaultKeys();
  saveKeys(keys);
  showKey();
});
window.addEventListener('keydown', (event) => {
  if (
    !waiting ||
    location.hash !== '#controls' ||
    event.repeat ||
    event.metaKey ||
    event.ctrlKey ||
    event.altKey
  )
    return;
  if (event.code !== 'Escape' && !validKey(event.code)) return;
  event.preventDefault();
  waiting = false;
  if (event.code !== 'Escape') {
    keys = withKey(keys, controlAction.value as Action, event.code);
    saveKeys(keys);
  }
  showKey();
});
bindPad((action) => {
  const modal = document.querySelector<HTMLDialogElement>('dialog[open]');
  if (modal) {
    if (action === 'back') modal.close();
    else navigatePad(action, modal);
    return;
  }
  if (action === 'back') {
    const parent = { '#controls': 'settings', '#match-setup': 'edition' };
    location.hash = parent[location.hash as keyof typeof parent] ?? 'home';
  } else {
    const panel = document.querySelector('.home > .menu-panel:not([hidden])');
    if (panel) navigatePad(action, panel);
  }
});
showKey();
