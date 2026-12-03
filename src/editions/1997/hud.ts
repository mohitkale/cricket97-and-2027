import type { BroadcastBall } from '../../game/broadcast-stats';

const GLYPHS: Record<string, number[]> = {
  '0': [14, 17, 17, 17, 17, 17, 14],
  '1': [4, 12, 4, 4, 4, 4, 14],
  '2': [14, 17, 1, 2, 4, 8, 31],
  '3': [30, 1, 1, 14, 1, 1, 30],
  '4': [2, 6, 10, 18, 31, 2, 2],
  '5': [31, 16, 16, 30, 1, 1, 30],
  '6': [6, 8, 16, 30, 17, 17, 14],
  '7': [31, 1, 2, 4, 8, 8, 8],
  '8': [14, 17, 17, 14, 17, 17, 14],
  '9': [14, 17, 17, 15, 1, 2, 12],
  '/': [1, 1, 2, 4, 8, 16, 16],
  '.': [0, 0, 0, 0, 0, 12, 12],
};

const label = ({ extra, runs, wicket }: BroadcastBall) =>
  extra ? (extra === 'wide' ? `Wd ${runs}` : `Nb ${runs}`) : wicket ? 'W' : String(runs);

export function createAlderHud(panel: HTMLElement, score: HTMLElement, overs: HTMLElement) {
  const canvas = panel.querySelector<HTMLCanvasElement>('#retro-score');
  const context = canvas?.getContext('2d');
  const summary = panel.querySelector<HTMLDetailsElement>('#retro-over');
  const balls = panel.querySelector('#retro-over-balls');
  const batters = panel.querySelector('#retro-batters');
  if (!canvas || !context || !summary || !balls || !batters) return undefined;

  canvas.hidden = false;
  panel.dataset.bitmapScore = '';
  return {
    update(history: readonly BroadcastBall[], innings: number, batting: readonly string[]) {
      const text = `${score.textContent?.replaceAll(' ', '')}  ${overs.textContent?.replace(' overs', '').replaceAll(' ', '')}`;
      canvas.width = 6 * text.length;
      canvas.style.width = `${2 * canvas.width}px`;
      context.fillStyle = '#f2e5be';
      for (const [column, glyph] of Array.from(text).entries()) {
        for (const [row, bits] of (GLYPHS[glyph] ?? []).entries()) {
          for (let x = 0; x < 5; x++) {
            if (bits & (16 >> x)) context.fillRect(column * 6 + x, row, 1, 1);
          }
        }
      }

      const last = history.at(-1);
      summary.hidden = last?.innings !== innings;
      if (last?.innings !== innings) return;
      batters.textContent = batting.join(' · ');
      balls.setAttribute('aria-label', `Over ${last.over + 1}`);
      balls.replaceChildren(
        ...history.flatMap((ball) => {
          if (ball.innings !== innings || ball.over !== last.over) return [];
          const cell = document.createElement('li');
          cell.textContent = label(ball);
          return [cell];
        }),
      );
    },
  };
}
