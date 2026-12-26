import {
  homeGround,
  MATCH_FORMATS,
  type MatchEdition,
  type MatchSetup,
  MODES,
  mittiCup,
  PITCH_CHOICES,
  readMatchSetup,
  readRoster,
  SKIN_TONES,
  saveMatchSetup,
  saveRoster,
  TEAMS,
  type TeamName,
  teamsForEdition,
} from '../game/match-setup';
import { type Coin, newMatch, storeMatch, type TossChoice } from '../game/saved-match';
import { SPECIAL, specialGround } from '../game/special-grounds';
import { TEAM_CHAMPANEER, TEAM_NGP } from '../game/t20-rosters';
import { groundConditions, LIGHT_CONDITIONS, VENUES } from '../game/venues';

// Original T20 match-ups. Keep the player's squad choices, overs and difficulty.
const fixtures = [
  ['India', 'New Zealand', 'dharamshala', 'green', 'day', 'Dharamshala'],
  ['India', 'Australia', 'ahmedabad', 'dry', 'night', 'Ahmedabad'],
  ['India', 'Pakistan', 'mcg', 'hard', 'night', 'Melbourne'],
  ['England', 'New Zealand', 'lords', 'green', 'dusk', 'London'],
  [TEAM_NGP, TEAM_CHAMPANEER, 'lagaan', 'dry', 'day', 'Mitti Cup'],
] as const satisfies readonly [
  TeamName,
  TeamName,
  MatchSetup['venue'],
  MatchSetup['surface'],
  MatchSetup['lighting'],
  string,
][];

const options = (values: readonly (string | number)[]) =>
  values
    .map(
      (value) =>
        `<option value="${value}">${String(value).replace(/^./, (text) => text.toUpperCase())}</option>`,
    )
    .join('');

export function setupPanel(base: string, retroPreview: boolean) {
  return `
    <section class="menu-panel match-setup" id="match-setup" aria-labelledby="match-setup-title">
      <header><h1 id="match-setup-title" tabindex="-1">Cricket 2027</h1></header>
      <form class="menu-actions" action="${base}play/" method="get">
        <input type="hidden" name="setup" value="1" />
        <input type="hidden" name="edition" value="2027" />
        ${retroPreview ? '<input type="hidden" name="preview" value="1997" />' : ''}
        <label data-modern>Fixture<select id="fixture"><option value="">Custom match</option>
          ${fixtures.map(([home, away, venue, , , title]) => `<option value="${venue}">${home} v ${away} · ${title}</option>`).join('')}
        </select></label>
        <div class="menu-row">
          <label id="player-mode">Players<select name="mode">${options(MODES)}</select></label>
          <label>Overs per side<select name="overs">${options(MATCH_FORMATS['2027'].overs)}</select></label>
          <label>Your team<select name="batting">${options(TEAMS)}</select></label>
          <label>Opposition<select name="fielding">${options(TEAMS)}</select></label>
          <label data-modern>Venue<select name="venue"><optgroup label="Stadiums and practice">${Object.entries(
            VENUES,
          )
            .filter(([key]) => !specialGround(key))
            .map(([id, venue]) => `<option value="${id}">${venue.name}</option>`)
            .join('')}</optgroup><optgroup label="Beyond the stadium">${Object.entries(SPECIAL)
            .map(([key, g]) => `<option value="${key}">${g.name}</option>`)
            .join('')}</optgroup></select><small id="ground-guide"></small></label>
          <label>Pitch<select name="surface">${Object.entries(PITCH_CHOICES)
            .map(([id, name]) => `<option value="${id}">${name}</option>`)
            .join('')}</select></label>
          <label data-modern>Time<select name="lighting">${options(LIGHT_CONDITIONS)}</select></label>
          <label>Difficulty<select name="assist">${options(['casual', 'classic', 'pro'])}</select></label>
          <label data-retro hidden>Picture<select name="aspect"><option value="">Fill screen</option><option value="4:3">4:3 with borders</option></select></label>
          <p id="format-label">Twenty20 rules</p>
        </div>
        <button class="primary" name="match" value="1">Play match</button>
        <div class="menu-row">
          <button>Practise batting</button>
          <button name="role" value="bowl">Practise bowling</button>
        </div>
        <p role="status" id="setup-status"></p>
        <details class="roster-editor">
          <summary>Edit teams and batting order</summary>
          <label>Team to edit<select id="editor-team"></select></label>
          <p id="editor-hint">Players 1–11 play. Use the arrows to change the order or bring in a reserve.</p>
          <ol id="editor-players"></ol>
          <div class="menu-row">
            <button type="button" id="save-team">Save team</button>
            <button type="button" id="export-team">Export JSON</button>
          </div>
          <label>Import JSON<input id="import-team" type="file" accept=".json,application/json" /></label>
          <p role="status" id="editor-status"></p>
        </details>
        <a href="#edition">Back</a>
      </form>
      <dialog id="toss" aria-labelledby="toss-title">
        <form method="dialog" class="menu-panel">
          <h2 id="toss-title">Toss</h2>
          <div class="menu-actions">
            <label>Call<select name="call"><option value="heads">Heads</option><option value="tails">Tails</option></select></label>
            <label>If you win<select name="decision"><option value="bat">Bat first</option><option value="bowl">Bowl first</option></select></label>
            <button class="primary" value="toss">Flip coin</button>
            <button value="cancel">Back</button>
            <p role="status" id="toss-status"></p>
          </div>
        </form>
      </dialog>
    </section>`;
}

export function bindMatchSetup(panel: HTMLElement, initialEdition: MatchEdition) {
  const form = panel.querySelector('form');
  const teamSelect = panel.querySelector<HTMLSelectElement>('#editor-team');
  const playerList = panel.querySelector<HTMLOListElement>('#editor-players');
  const status = panel.querySelector('#editor-status');
  const hint = panel.querySelector('#editor-hint');
  const setupStatus = panel.querySelector('#setup-status');
  if (!form || !teamSelect || !playerList || !status || !setupStatus)
    throw new Error('Missing match setup controls');
  let edition = initialEdition;
  const setting = (name: keyof MatchSetup) => form.elements.namedItem(name) as HTMLSelectElement;
  const editionField = form.elements.namedItem('edition') as HTMLInputElement;
  const title = panel.querySelector('#match-setup-title');
  const formatLabel = panel.querySelector('#format-label');
  const getSetup = () =>
    ({
      mode: setting('mode').value,
      batting: setting('batting').value,
      fielding: setting('fielding').value,
      overs: Number(setting('overs').value),
      venue: setting('venue').value,
      surface: setting('surface').value,
      lighting: setting('lighting').value,
      assist: setting('assist').value,
      ...(edition === '1997' && setting('aspect').value === '4:3' && { aspect: '4:3' }),
    }) as MatchSetup;
  const team = () => teamSelect.value as TeamName;
  let roster: ReturnType<typeof readRoster> = [];

  function drawRoster() {
    const items = roster.map((player, index) => {
      const item = document.createElement('li');
      const text = document.createElement('span');
      text.textContent = `${index + 1}. ${player.gender === 'male' ? 'M' : 'F'}`;
      item.append(text);
      for (const property of ['name', 'batting', 'fielding'] as const) {
        const input = document.createElement('input');
        const label = document.createElement('label');
        label.textContent =
          property === 'name' ? 'Name' : property === 'batting' ? 'Batting' : 'Fielding';
        input.value = String(player[property]);
        if (property === 'name') {
          input.maxLength = 40;
          input.addEventListener('input', () => {
            player.name = input.value;
          });
        } else {
          input.type = 'number';
          input.min = '0';
          input.max = '100';
          input.addEventListener('input', () => {
            player[property] = input.valueAsNumber;
          });
        }
        label.append(input);
        item.append(label);
      }
      for (const difference of [-1, 1]) {
        const other = index + difference;
        const button = document.createElement('button');
        button.type = 'button';
        button.textContent = difference < 0 ? '↑' : '↓';
        button.setAttribute(
          'aria-label',
          `Move player ${index + 1} ${difference < 0 ? 'up' : 'down'}`,
        );
        button.disabled = other < 0 || other >= roster.length;
        button.addEventListener('click', () => {
          const neighbour = roster[other];
          if (!neighbour) return;
          roster[index] = neighbour;
          roster[other] = player;
          drawRoster();
        });
        item.append(button);
      }
      if (edition === '2027') {
        const label = document.createElement('label');
        label.className = 'complexion';
        label.textContent = 'Skin tone';
        const select = document.createElement('select');
        select.innerHTML = options(['Default', ...SKIN_TONES]);
        select.value = player.tone ?? 'Default';
        select.addEventListener('change', () => {
          const tone = SKIN_TONES[select.selectedIndex - 1];
          if (tone) player.tone = tone;
          else delete player.tone;
        });
        label.append(select);
        item.append(label);
      }
      return item;
    });
    playerList?.replaceChildren(...items);
  }
  function loadRoster() {
    roster = readRoster(team(), getSetup().mode, edition);
    if (hint)
      hint.textContent =
        roster.length === 11
          ? `${team()} uses this XI in every player mode. Use the arrows to change the batting order.`
          : 'Players 1–11 play. Use the arrows to change the order or bring in a reserve.';
    if (status) status.textContent = '';
    drawRoster();
  }
  const venue = setting('venue');
  function describeGround() {
    const guide = panel.querySelector('#ground-guide');
    if (!guide || edition !== '2027') return;
    const { square, straight, pace, air, crosswind } = groundConditions(
      venue.value as MatchSetup['venue'],
    );
    const speed = pace > 1 ? 'Fast outfield' : pace < 1 ? 'Slower outfield' : 'Even outfield';
    guide.textContent = `${square} m square · ${straight} m straight · ${crosswind ? `${crosswind} m/s crosswind on lofts` : air < 0.98 ? 'Extra carry' : speed}`;
  }
  const setConditions = () => {
    describeGround();
    const ground = specialGround(venue.value);
    if (!ground) return;
    setting('surface').value = ground.pitch;
    setting('lighting').value = ground.light;
  };
  let previousHome: MatchSetup['venue'] | undefined;
  function selectTeams(changedTeam = false) {
    const batting = setting('batting');
    const fielding = setting('fielding');
    if (batting.value === fielding.value)
      fielding.value = teamsForEdition(edition).find((name) => name !== batting.value) ?? '';
    for (const option of fielding.options) option.disabled = option.value === batting.value;
    const setup = getSetup();
    const home = homeGround(setup.batting, setup.fielding);
    // A mode change, reload or change of visiting side must keep a manual venue.
    if (changedTeam && home && home !== previousHome) {
      venue.value = home;
      setConditions();
    }
    previousHome = home;
    describeGround();
    const cup = mittiCup(setup);
    // Both clubs have a single XI. Keep the saved mode for international sides.
    panel.querySelector('#player-mode')?.toggleAttribute('hidden', cup);
    if (formatLabel) {
      formatLabel.toggleAttribute('data-cup', cup);
      formatLabel.textContent = cup
        ? 'Mitti Cup · Who can hit more sixes?'
        : MATCH_FORMATS[edition].label;
    }
    if (tossTitle) tossTitle.textContent = cup ? 'Mitti Cup · Toss' : 'Toss';
    if (!teamSelect) return;
    const previous = teamSelect.value;
    teamSelect.innerHTML = options([batting.value, fielding.value]);
    if ([batting.value, fielding.value].includes(previous)) teamSelect.value = previous;
    loadRoster();
  }
  const fixture = panel.querySelector<HTMLSelectElement>('#fixture')!;
  const tossTitle = panel.querySelector('#toss-title');
  const fields = ['batting', 'fielding', 'venue', 'surface', 'lighting'] as const;
  function chooseFixture() {
    const preset = fixtures.find((pair) => pair[2] === fixture.value);
    if (!preset) return;
    fields.forEach((field, i) => {
      setting(field).value = preset[i]!;
    });
    selectTeams();
  }
  fixture.addEventListener('change', chooseFixture);
  for (const field of fields)
    setting(field).addEventListener('change', () => {
      fixture.value = '';
    });
  function setEdition(selected: MatchEdition) {
    fixture.value = '';
    edition = selected;
    editionField.value = edition;
    const format = MATCH_FORMATS[edition];
    const saved = readMatchSetup(edition);
    for (const team of ['batting', 'fielding'] as const) {
      setting(team).innerHTML = options(teamsForEdition(edition));
    }
    setting('overs').innerHTML = options(format.overs);
    for (const [name, value] of Object.entries(saved))
      setting(name as keyof MatchSetup).value = String(value);
    setting('aspect').value = saved.aspect ?? '';
    for (const label of panel.querySelectorAll<HTMLElement>('[data-modern]'))
      label.hidden = edition !== '2027';
    const picture = panel.querySelector<HTMLElement>('[data-retro]');
    if (picture) picture.hidden = edition !== '1997';
    if (title) title.textContent = `Cricket ${edition}`;
    selectTeams();
  }
  setEdition(initialEdition);
  venue.addEventListener('change', setConditions);
  const query = new URLSearchParams(location.search);
  const requested = query.get('ground');
  if (initialEdition === '2027' && requested && specialGround(requested)) {
    venue.value = requested;
    setConditions();
  } else if (initialEdition === '2027' && query.get('fixture') === 'mitti') {
    fixture.value = 'lagaan';
    chooseFixture();
  }
  for (const name of ['mode', 'batting', 'fielding'] as const)
    setting(name).addEventListener('change', () => selectTeams(name !== 'mode'));
  teamSelect.addEventListener('change', loadRoster);
  function store(value: unknown) {
    try {
      roster = saveRoster(team(), getSetup().mode, value, edition);
      if (status) status.textContent = `${team()} team saved.`;
      return true;
    } catch (error) {
      if (status)
        status.textContent = error instanceof Error ? error.message : 'Could not save the team.';
      return false;
    }
  }
  panel.querySelector('#save-team')?.addEventListener('click', () => store(roster));
  panel
    .querySelector<HTMLInputElement>('#import-team')
    ?.addEventListener('change', async (event) => {
      const input = event.currentTarget as HTMLInputElement;
      const file = input.files?.[0];
      if (!file) return;
      try {
        if (file.size > 32_000) throw new Error('Team JSON must be smaller than 32 kB.');
        if (store(JSON.parse(await file.text()))) drawRoster();
      } catch (error) {
        status.textContent = error instanceof Error ? error.message : 'Could not import the team.';
      } finally {
        input.value = '';
      }
    });
  panel.querySelector('#export-team')?.addEventListener('click', () => {
    if (!store(roster)) return;
    const url = URL.createObjectURL(
      new Blob([JSON.stringify(roster, null, 2)], { type: 'application/json' }),
    );
    const link = document.createElement('a');
    link.href = url;
    link.download = `cricket-${team().toLowerCase()}-${getSetup().mode}.json`;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  });
  const toss = panel.querySelector<HTMLDialogElement>('#toss');
  form.addEventListener('submit', (event) => {
    try {
      const setup = getSetup();
      saveRoster(team(), setup.mode, roster);
      saveMatchSetup(setup, edition);
      if (event.submitter?.getAttribute('name') === 'match' && toss) {
        event.preventDefault();
        toss.showModal();
      }
    } catch (error) {
      event.preventDefault();
      setupStatus.textContent =
        error instanceof Error ? error.message : 'Could not save the match setup.';
    }
  });
  toss?.querySelector('form')?.addEventListener('submit', (event) => {
    if (event.submitter?.getAttribute('value') !== 'toss') return;
    event.preventDefault();
    const call = toss.querySelector<HTMLSelectElement>('[name="call"]')?.value as Coin;
    const choice = toss.querySelector<HTMLSelectElement>('[name="decision"]')?.value as TossChoice;
    const [random = 0, seed] = crypto.getRandomValues(new Uint32Array(2));
    const saved = newMatch(
      getSetup(),
      call,
      choice,
      random % 2 ? 'heads' : 'tails',
      MATCH_FORMATS[edition].ruleSet,
      edition === '2027' ? seed : undefined,
    );
    if (storeMatch(saved)) {
      const url = new URL(form.action);
      url.searchParams.set('match', '1');
      if (edition === '1997') {
        url.searchParams.set('edition', edition);
        url.searchParams.set('preview', '1997');
      } else url.searchParams.set('toss', '1');
      location.assign(url);
    } else {
      const status = toss.querySelector('#toss-status');
      if (status) status.textContent = 'Could not save the match. Check your browser storage.';
    }
  });
  return setEdition;
}
