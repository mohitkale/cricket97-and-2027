import { battingAverage, economyRate, strikeRate } from '../game/broadcast-stats';
import { mittiSixes, type SavedMatch } from '../game/saved-match';
import { type BatterCard, type BowlerCard, type InningsState, oversText } from '../sim/rules/match';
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

type NamedFigures<T> = { name: string; figures: T };

function leadersTable(title: string, rows: readonly { name: string; score: string }[]) {
  const table = document.createElement('table');
  table.setAttribute('aria-label', title);
  const body = table.createTBody();
  for (const { name, score } of rows) {
    const row = body.insertRow();
    row.insertCell().textContent = name;
    row.insertCell().textContent = score;
  }
  if (!rows.length) {
    const empty = body.insertRow().insertCell();
    empty.colSpan = 2;
    empty.textContent = 'No figures recorded';
  }
  return table;
}

function inningsOverview(
  innings: InningsState,
  index: number,
  battingTeam: string,
  bowlingTeam: string,
  batters: readonly NamedFigures<BatterCard>[],
  bowlers: readonly NamedFigures<BowlerCard>[],
  winner: boolean,
) {
  const section = document.createElement('section');
  section.className = 'result-innings';
  section.toggleAttribute('data-winner', winner);
  const header = document.createElement('div');
  header.className = 'result-innings-heading';
  const label = document.createElement('div');
  const order = document.createElement('small');
  const inningsOrder = index % 2 === 0 ? '1st innings' : '2nd innings';
  order.textContent =
    index < 2 ? inningsOrder : `Super over ${Math.floor(index / 2)} · ${inningsOrder}`;
  const team = document.createElement('h3');
  team.textContent = battingTeam;
  label.append(order, team);
  if (winner) {
    const badge = document.createElement('span');
    badge.className = 'result-winner';
    badge.textContent = 'Winner';
    team.append(badge);
  }
  const total = document.createElement('strong');
  total.textContent = `${innings.runs}/${innings.wickets} (${oversText(innings.legalBalls)} ov)`;
  header.append(label, total);

  const batting = [...batters]
    .sort((a, b) => b.figures.runs - a.figures.runs || a.figures.balls - b.figures.balls)
    .slice(0, 4)
    .map(({ name, figures: { runs, balls, out } }) => ({
      name,
      score: `${runs}${out ? '' : '*'} (${balls})`,
    }));
  const bowling = [...bowlers]
    .sort(
      (a, b) =>
        b.figures.wickets - a.figures.wickets ||
        a.figures.runs - b.figures.runs ||
        b.figures.balls - a.figures.balls,
    )
    .slice(0, 4)
    .map(({ name, figures: { wickets, runs, balls } }) => ({
      name,
      score: `${wickets}/${runs} (${oversText(balls)})`,
    }));
  const leaders = document.createElement('div');
  leaders.className = 'result-leaders';
  leaders.append(
    leadersTable(`${battingTeam} batting, runs (balls)`, batting),
    leadersTable(`${bowlingTeam} bowling, wickets/runs (overs)`, bowling),
  );
  section.append(header, leaders);
  return section;
}

export function scorecard(saved: SavedMatch) {
  const teams = [saved.setup.batting, saved.setup.fielding] as const;
  const modern = saved.match.rules.id === '2027-t20';
  const result = saved.match.result;
  const detailedResult = modern && Boolean(result);
  const winner = result?.type === 'win' ? result.winner : undefined;
  const overview = document.createElement('section');
  if (detailedResult) overview.className = 'result-overview';
  const sixes = mittiSixes(saved);
  if (sixes) {
    const duel = document.createElement('strong');
    duel.className = 'mitti-sixes';
    duel.textContent = `Mitti Cup · Sixes • NGP ${sixes.ngp} – ${sixes.champaneer} Champaneer`;
    overview.append(duel);
  }
  const inningsCards = saved.match.innings.flatMap((innings, index) => {
    if (!innings.ended) return [];
    const section = document.createElement('section');
    const title = document.createElement('h3');
    const table = document.createElement('table');
    const overs = oversText(innings.legalBalls);
    title.textContent = `${teams[innings.battingTeam]} · ${innings.runs}/${innings.wickets} (${overs} overs)`;
    table.innerHTML = `<thead><tr><th scope="col">Batter</th><th scope="col">Runs</th><th scope="col">Balls</th>${modern ? '<th scope="col" title="Match batting average">Avg</th><th scope="col" title="Strike rate">SR</th>' : ''}</tr></thead>`;
    const body = table.createTBody();
    const battingSide = innings.battingTeam;
    const fieldingSide = battingSide === 0 ? 1 : 0;
    const battingCards = innings.batters.map((figures, player) => ({
      player,
      name: saved.lineups[battingSide][player]?.name ?? 'Batter',
      figures,
    }));
    const batters = battingCards.filter(
      ({ figures }) => figures.balls || figures.runs || figures.out,
    );
    const bowlers = Object.entries(innings.bowlers).map(([player, figures]) => ({
      name: saved.lineups[fieldingSide][Number(player)]?.name ?? 'Bowler',
      figures,
    }));
    for (const { player, name, figures } of batters) {
      const { balls, runs, out } = figures;
      const row = body.insertRow();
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
        row.insertCell().textContent = battingAverage(saved.match.innings, battingSide, player);
        row.insertCell().textContent = strikeRate(figures);
      }
    }
    const extras = Object.values(innings.extras).reduce((sum, runs) => sum + runs, 0);
    const note = document.createElement('p');
    note.textContent = `Extras ${extras}${index >= 2 ? ' · Super over' : ''}`;
    const bowling = document.createElement('table');
    bowling.innerHTML = `<thead><tr><th scope="col">Bowler</th><th scope="col">Overs</th><th scope="col">Runs</th><th scope="col">Wickets</th>${modern ? '<th scope="col" title="Bowling economy">Econ</th>' : ''}</tr></thead>`;
    const bowlingBody = bowling.createTBody();
    for (const { name, figures } of bowlers) {
      const row = bowlingBody.insertRow();
      row.insertCell().textContent = name;
      row.insertCell().textContent = oversText(figures.balls);
      row.insertCell().textContent = String(figures.runs);
      row.insertCell().textContent = String(figures.wickets);
      if (modern) row.insertCell().textContent = economyRate(figures);
    }
    section.append(title, table, note, bowling);
    if (detailedResult) {
      const leaders = [...batters];
      for (const player of [innings.striker, innings.nonStriker]) {
        if (leaders.length >= 2) break;
        const atCrease = battingCards[player];
        if (atCrease && !leaders.includes(atCrease)) leaders.push(atCrease);
      }
      overview.append(
        inningsOverview(
          innings,
          index,
          teams[battingSide],
          teams[fieldingSide],
          leaders,
          bowlers,
          battingSide === winner,
        ),
      );
    } else {
      const row = document.createElement('p');
      row.textContent = title.textContent;
      overview.append(row);
    }
    return [
      {
        name:
          index >= 2 ? `Super over · ${teams[innings.battingTeam]}` : teams[innings.battingTeam],
        section,
      },
    ];
  });
  const final = saved.match.innings.at(-1);
  return {
    cards: inningsCards,
    overview,
    detailedResult,
    winner,
    title: result ? 'Match result' : saved.match.superOver ? 'Super over' : 'Innings break',
    summary:
      result?.type === 'win'
        ? `${teams[result.winner]} win by ${result.margin} ${result.margin === 1 ? result.by.slice(0, -1) : result.by}.`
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
  const panels = [{ name: 'Overview', section: card.overview }, ...card.cards].map(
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
