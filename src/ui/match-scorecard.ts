import { battingAverage, economyRate, strikeRate } from '../game/broadcast-stats';
import type { SavedMatch } from '../game/saved-match';
import { type BatterCard, oversText } from '../sim/rules/match';
import { bindTabs } from './tabs';

export function dismissalText(
  out: NonNullable<BatterCard['out']>,
  fielders: readonly { name: string }[],
) {
  const bowler = out.bowler === null ? '' : fielders[out.bowler]?.name;
  const fielder = out.fielder === null ? '' : fielders[out.fielder]?.name;
  return [
    out.kind.replaceAll('-', ' '),
    fielder,
    bowler && (out.kind === 'bowled' ? bowler : `b ${bowler}`),
  ]
    .filter(Boolean)
    .join(' · ');
}

export function scorecard(saved: SavedMatch) {
  const teams = [saved.setup.batting, saved.setup.fielding] as const;
  const modern = saved.match.rules.id === '2027-t20';
  const inningsCards = saved.match.innings.flatMap((innings, index) => {
    if (!innings.ended) return [];
    const section = document.createElement('section');
    const title = document.createElement('h3');
    const table = document.createElement('table');
    const overs = oversText(innings.legalBalls);
    title.textContent = `${teams[innings.battingTeam]} · ${innings.runs}/${innings.wickets} (${overs} overs)`;
    table.innerHTML = `<thead><tr><th scope="col">Batter</th><th scope="col">Runs</th><th scope="col">Balls</th>${modern ? '<th scope="col" title="Match batting average">Avg</th><th scope="col" title="Strike rate">SR</th>' : ''}</tr></thead>`;
    const body = table.createTBody();
    const fieldingSide = innings.battingTeam === 0 ? 1 : 0;
    innings.batters.forEach((batter, player) => {
      const { balls, runs, out } = batter;
      if (balls === 0 && !out) return;
      const row = body.insertRow();
      const name = saved.lineups[innings.battingTeam][player]?.name ?? 'Batter';
      const playerCell = row.insertCell();
      playerCell.textContent = out ? name : `${name}*`;
      if (out) {
        const detail = document.createElement('small');
        detail.textContent = dismissalText(out, saved.lineups[fieldingSide]);
        playerCell.append(detail);
      }
      row.insertCell().textContent = String(runs);
      row.insertCell().textContent = String(balls);
      if (modern) {
        row.insertCell().textContent = battingAverage(
          saved.match.innings,
          innings.battingTeam,
          player,
        );
        row.insertCell().textContent = strikeRate(batter);
      }
    });
    const extras = Object.values(innings.extras).reduce((sum, runs) => sum + runs, 0);
    const note = document.createElement('p');
    note.textContent = `Extras ${extras}${index >= 2 ? ' · Super over' : ''}`;
    const bowling = document.createElement('table');
    bowling.innerHTML = `<thead><tr><th scope="col">Bowler</th><th scope="col">Overs</th><th scope="col">Runs</th><th scope="col">Wickets</th>${modern ? '<th scope="col" title="Bowling economy">Econ</th>' : ''}</tr></thead>`;
    const bowlingBody = bowling.createTBody();
    for (const [index, figures] of Object.entries(innings.bowlers)) {
      const row = bowlingBody.insertRow();
      row.insertCell().textContent = saved.lineups[fieldingSide][Number(index)]?.name ?? 'Bowler';
      row.insertCell().textContent = oversText(figures.balls);
      row.insertCell().textContent = String(figures.runs);
      row.insertCell().textContent = String(figures.wickets);
      if (modern) row.insertCell().textContent = economyRate(figures);
    }
    section.append(title, table, note, bowling);
    return [
      {
        name:
          index >= 2 ? `Super over · ${teams[innings.battingTeam]}` : teams[innings.battingTeam],
        section,
        score: title.textContent,
      },
    ];
  });
  const result = saved.match.result;
  const final = saved.match.innings.at(-1);
  return {
    cards: inningsCards,
    title: result ? 'Match result' : saved.match.superOver ? 'Super over' : 'Innings break',
    summary:
      result?.type === 'win'
        ? `${teams[result.winner]} win by ${result.margin} ${result.by}.`
        : result?.type === 'tie'
          ? 'Match tied.'
          : final?.target
            ? `${teams[final.battingTeam]} need ${final.target} to win.`
            : `${teams[final?.battingTeam ?? 0]} to bat.`,
  };
}

export function displayMatchScorecard(root: HTMLElement, card: ReturnType<typeof scorecard>) {
  const tabs = document.createElement('div');
  tabs.className = 'stats-tabs';
  tabs.setAttribute('role', 'tablist');
  tabs.setAttribute('aria-label', 'Match scorecard');
  const overview = document.createElement('section');
  for (const innings of card.cards) {
    const row = document.createElement('p');
    row.textContent = innings.score;
    overview.append(row);
  }
  const panels = [{ name: 'Overview', section: overview }, ...card.cards].map(
    ({ name, section }, index) => {
      const tab = document.createElement('button');
      tab.type = 'button';
      tab.id = `result-tab-${index}`;
      tab.textContent = name;
      tab.tabIndex = index === 0 ? 0 : -1;
      tab.setAttribute('role', 'tab');
      tab.setAttribute('aria-selected', String(index === 0));
      section.id = `result-panel-${index}`;
      section.hidden = index !== 0;
      section.tabIndex = 0;
      section.setAttribute('role', 'tabpanel');
      section.setAttribute('aria-labelledby', tab.id);
      tab.setAttribute('aria-controls', section.id);
      tabs.append(tab);
      return section;
    },
  );
  root.replaceChildren(tabs, ...panels);
  return bindTabs(root);
}
