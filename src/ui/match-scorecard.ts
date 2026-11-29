import type { SavedMatch } from '../game/saved-match';
import { oversText } from '../sim/rules/match';

export function scorecard(saved: SavedMatch) {
  const teams = [saved.setup.batting, saved.setup.fielding] as const;
  const inningsCards = saved.match.innings.flatMap((innings, index) => {
    if (!innings.ended) return [];
    const section = document.createElement('section');
    const title = document.createElement('h3');
    const table = document.createElement('table');
    const overs = oversText(innings.legalBalls);
    title.textContent = `${teams[innings.battingTeam]} · ${innings.runs}/${innings.wickets} (${overs} overs)`;
    table.innerHTML =
      '<thead><tr><th scope="col">Batter</th><th scope="col">Runs</th><th scope="col">Balls</th></tr></thead>';
    const body = table.createTBody();
    innings.batters.forEach(({ balls, runs, out }, player) => {
      if (balls === 0 && !out) return;
      const row = body.insertRow();
      const name = saved.lineups[innings.battingTeam][player]?.name ?? 'Batter';
      row.insertCell().textContent = out
        ? `${name} · ${out.kind.replaceAll('-', ' ')}`
        : `${name}*`;
      row.insertCell().textContent = String(runs);
      row.insertCell().textContent = String(balls);
    });
    const extras = Object.values(innings.extras).reduce((sum, runs) => sum + runs, 0);
    const note = document.createElement('p');
    note.textContent = `Extras ${extras}${index >= 2 ? ' · Super over' : ''}`;
    const bowling = document.createElement('table');
    bowling.innerHTML =
      '<thead><tr><th scope="col">Bowler</th><th scope="col">Overs</th><th scope="col">Runs</th><th scope="col">Wickets</th></tr></thead>';
    const bowlingBody = bowling.createTBody();
    const fieldingSide = innings.battingTeam === 0 ? 1 : 0;
    for (const [index, figures] of Object.entries(innings.bowlers)) {
      const row = bowlingBody.insertRow();
      row.insertCell().textContent = saved.lineups[fieldingSide][Number(index)]?.name ?? 'Bowler';
      row.insertCell().textContent = oversText(figures.balls);
      row.insertCell().textContent = String(figures.runs);
      row.insertCell().textContent = String(figures.wickets);
    }
    section.append(title, table, note, bowling);
    return [section];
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
