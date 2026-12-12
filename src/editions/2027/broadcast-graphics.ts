import {
  type BroadcastBall,
  battingAverage,
  economyRate,
  liveTotals,
  strikeRate,
} from '../../game/broadcast-stats';
import type { PracticeFrame } from '../../game/pace-practice';
import { GROUND } from '../../sim/agents/field';
import type { GroundConditions } from '../../sim/ball/ball';
import type { LbwEvidence } from '../../sim/match/delivery';
import { type InningsState, oversText } from '../../sim/rules/match';
import { PITCH } from '../../sim/units';

const ink = '#e8f4dd';
const grass = '#244d3b';
const lime = '#ccf46c';
type Point = readonly [number, number];

function path(context: CanvasRenderingContext2D, points: readonly Point[], colour: string) {
  context.strokeStyle = colour;
  context.lineWidth = 2;
  context.beginPath();
  points.forEach(([x, y], index) => {
    if (index === 0) context.moveTo(x, y);
    else context.lineTo(x, y);
  });
  context.stroke();
}

function dot(context: CanvasRenderingContext2D, [x, y]: Point, colour: string) {
  context.fillStyle = colour;
  context.beginPath();
  context.arc(x, y, 4, 0, Math.PI * 2);
  context.fill();
}

function plot(canvas: HTMLCanvasElement) {
  const context = canvas.getContext('2d');
  if (!context) return;
  context.fillStyle = grass;
  context.fillRect(0, 0, canvas.width, canvas.height);
  return context;
}

export function drawBallTracking(
  canvas: HTMLCanvasElement,
  frames: readonly PracticeFrame[],
  review: LbwEvidence,
  pitched: { x: number; z: number } | null,
) {
  const context = plot(canvas);
  if (!context) return;
  const near = Math.max(0, Math.min((pitched?.z ?? review.at.z) - 0.5, PITCH.length - 5));
  const point = ({ x, z }: { x: number; z: number }): Point => [
    canvas.width / 2 + x * 67,
    18 + ((PITCH.length - z) / (PITCH.length - near)) * (canvas.height - 36),
  ];
  context.fillStyle = '#8a8d68';
  context.fillRect(canvas.width / 2 - 49, 16, 98, canvas.height - 29);
  const [wicketX, wicketY] = point({ x: 0, z: PITCH.length });
  path(
    context,
    [
      [wicketX - 10, wicketY],
      [wicketX + 10, wicketY],
    ],
    ink,
  );
  path(
    context,
    frames
      .filter(({ time, pos }) => time < review.time && pos.z >= near)
      .map(({ pos }) => point(pos))
      .concat([point(review.at)]),
    ink,
  );
  context.setLineDash([4, 4]);
  path(context, review.projected.map(point), lime);
  context.setLineDash([]);
  if (pitched) dot(context, point(pitched), ink);
  dot(context, point(review.at), '#ffe29c');
}

export function displayBroadcastStats(
  dialog: HTMLDialogElement,
  innings: InningsState,
  rows: readonly BroadcastBall[],
  overs: number,
  names: readonly string[],
  bowlerName: string,
  reviews?: number,
  matchInnings: readonly InningsState[] = [innings],
  ground?: GroundConditions,
) {
  const set = (selector: string, text: string) => {
    const element = dialog.querySelector(selector);
    if (element) element.textContent = text;
  };
  const { partnership, partnershipBalls, requiredRate } = liveTotals(innings, overs);
  set(
    '#stats-score',
    `${innings.runs} / ${innings.wickets} · ${oversText(innings.legalBalls)} overs`,
  );
  for (const [i, batter] of [innings.striker, innings.nonStriker].entries()) {
    const card = innings.batters[batter];
    set(
      `#stats-batter-${i}`,
      `${names[batter] ?? 'Batter'} · ${card?.runs ?? 0} (${card?.balls ?? 0}) · Avg ${battingAverage(matchInnings, innings.battingTeam, batter)} · SR ${strikeRate(card)}`,
    );
  }
  const bowler = innings.bowler === null ? undefined : innings.bowlers[innings.bowler];
  set(
    '#stats-bowler',
    `${bowlerName} · ${bowler?.wickets ?? 0}/${bowler?.runs ?? 0} · Econ ${economyRate(bowler)}`,
  );
  set(
    '#stats-stand',
    `${partnership} ${partnership === 1 ? 'run' : 'runs'} from ${partnershipBalls} ${partnershipBalls === 1 ? 'ball' : 'balls'}`,
  );
  set('#stats-rate', requiredRate === null ? '—' : `${requiredRate.toFixed(2)} per over`);
  const reviewLabel = dialog.querySelector<HTMLElement>('#stats-reviews-label');
  const reviewCount = dialog.querySelector<HTMLElement>('#stats-reviews');
  if (reviewCount && reviewLabel) {
    reviewCount.hidden = reviews === undefined;
    reviewLabel.hidden = reviews === undefined;
    if (reviews !== undefined) reviewCount.textContent = String(reviews);
  }
  const last = rows.at(-1);
  set('#stats-speed', last ? `${Math.round(last.kmh)} km/h` : '—');
  const over = dialog.querySelector('#stats-over');
  if (over)
    over.replaceChildren(
      ...rows
        .filter((entry) => entry.over === last?.over)
        .map((entry) => {
          const ball = document.createElement('li');
          ball.textContent = entry.wicket
            ? 'W'
            : entry.extra === 'wide'
              ? `${entry.runs}wd`
              : entry.extra
                ? `${entry.runs}nb`
                : String(entry.runs);
          return ball;
        }),
    );
  const wagon = dialog.querySelector<HTMLCanvasElement>('#wagon-wheel');
  const pitch = dialog.querySelector<HTMLCanvasElement>('#pitch-map');
  if (!wagon || !pitch) return;
  const outfield = plot(wagon);
  const lengths = plot(pitch);
  if (!outfield || !lengths) return;
  // Scale the rope and shots together, with the striker at the near end.
  const sx = (wagon.width / 2 - 8) / GROUND.boundaryRadius;
  const sz = (wagon.height / 2 - 8) / GROUND.boundaryRadius;
  const origin: Point = [wagon.width / 2, wagon.height / 2 - (PITCH.length / 2) * sz];
  outfield.strokeStyle = '#75aa87';
  outfield.beginPath();
  outfield.ellipse(
    origin[0],
    wagon.height / 2,
    (ground?.square ?? GROUND.boundaryRadius) * sx,
    (ground?.straight ?? GROUND.boundaryRadius) * sz,
    0,
    0,
    Math.PI * 2,
  );
  outfield.stroke();
  lengths.fillStyle = '#9a9065';
  lengths.fillRect(pitch.width / 2 - 43, 9, 86, pitch.height - 18);
  path(
    lengths,
    [
      [pitch.width / 2 - 43, pitch.height - 19],
      [pitch.width / 2 + 43, pitch.height - 19],
    ],
    ink,
  );
  for (const entry of rows) {
    const colour = entry.runs >= 4 ? lime : ink;
    if (entry.strike)
      path(
        outfield,
        [origin, [origin[0] + entry.strike[0] * sx, origin[1] - entry.strike[1] * sz]],
        colour,
      );
    if (entry.pitch)
      dot(
        lengths,
        [pitch.width / 2 + entry.pitch[0] * 29, pitch.height - 19 - entry.pitch[1] * 6],
        colour,
      );
  }
}
