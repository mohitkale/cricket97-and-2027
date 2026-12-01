import type { Viewport } from './scenarios';

export interface RenderSample {
  calls: number;
  triangles: number;
  workMs: number;
}

export function benchmarkRow(name: string, viewport: Viewport, samples: readonly RenderSample[]) {
  if (!samples.length || samples.some((sample) => !Object.values(sample).every(Number.isFinite))) {
    throw new Error(`No valid benchmark frames recorded for ${name}`);
  }
  const times = samples.map(({ workMs }) => workMs).sort((a, b) => a - b);
  function percentile(fraction: number) {
    return times[Math.ceil(times.length * fraction) - 1]?.toFixed(1);
  }
  return [
    name,
    `${viewport.width}×${viewport.height}`,
    samples.length,
    Math.max(...samples.map(({ calls }) => calls)),
    Math.max(...samples.map(({ triangles }) => triangles)),
    percentile(0.5),
    percentile(0.95),
  ].join(' | ');
}

export function benchmarkReport(rows: readonly string[]) {
  return [
    '### Render benchmarks',
    '',
    'Frame work measures elapsed browser time, including completion of WebGL commands, in software-rendered Chromium. Captures advance the game on a fixed clock.',
    '',
    '| Benchmark | Viewport | Rendered frames | Peak draw calls | Peak triangles | p50 frame work (ms) | p95 frame work (ms) |',
    '| --- | --- | ---: | ---: | ---: | ---: | ---: |',
    ...rows.map((row) => `| ${row} |`),
    '',
  ].join('\n');
}
