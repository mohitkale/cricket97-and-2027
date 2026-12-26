/** Real-time production Quick Play. No virtual clock, screenshots or per-frame IPC. */
import assert from 'node:assert/strict';
import { chromium, devices, webkit } from 'playwright-core';

const [base = 'http://127.0.0.1:4173/', engine = 'webkit'] = process.argv.slice(2);
assert(base.endsWith('/') && (engine === 'webkit' || engine === 'chromium'));
const browser = await (engine === 'webkit' ? webkit : chromium).launch();
try {
  const page = await browser.newPage({
    ...devices['iPhone 13 landscape'],
    viewport: { width: 844, height: 390 },
    deviceScaleFactor: 3,
    serviceWorkers: 'block',
  });
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('requestfailed', (r) => {
    if (r.url().includes('/assets/')) errors.push(r.url() + ' ' + r.failure()?.errorText);
  });
  page.on('response', (response) => {
    if (!response.ok() && response.status() >= 400) errors.push(response.url());
  });
  await page.goto(new URL('play/?quick=1&renderStats=1&quality=phone', base).href, {
    waitUntil: 'domcontentloaded',
  });
  const start = page.getByRole('button', { name: 'Start batting', exact: true });
  await start.waitFor({ timeout: 45000 });
  const menuMs = await page.evaluate(() => Math.round(performance.now()));
  await start.tap();
  const ring = page.locator('#shot-ring');
  await ring.waitFor({ state: 'visible' });
  const box = await ring.boundingBox();
  assert(box, 'Touch controls missing');
  await page.touchscreen.tap(box.x + box.width * 0.74, box.y + box.height * 0.224);
  await page.locator('[data-touch-bat][data-shot="lofted-drive"]').tap();
  // One queued loft then leave the rest. Start interval sampling after input
  // to keep Playwright's touch dispatch and locator waits out of frame timing.
  const frames = await page.evaluate(async () => {
    const s = document.querySelector<HTMLElement>('#practice')!.dataset;
    const sample = (time: number) => ({
      time,
      id: Number(s.renderFrame),
      attempts: Number(s.attempts),
      legal: Number(s.legal),
      phase: s.phase!,
      shot: s.cameraShot,
      calls: Number(s.drawCalls),
      triangles: Number(s.triangles),
      scale: Number(s.resolutionScale),
      portraits: s.portraits,
      motion: s.clubMotion,
      presentation: s.presentation,
      aim: s.shotAim,
      exit: s.shotExit,
    });
    const rows: ReturnType<typeof sample>[] = [];
    const start = performance.now();
    await new Promise<void>((done, fail) => {
      const timeout = setTimeout(
        () => fail(new Error('Innings stalled at ball ' + s.legal)),
        240000,
      );
      const frame = (now: number) => {
        const previous = rows.at(-1);
        if (previous?.id !== Number(s.renderFrame)) rows.push(sample(now - start));
        if (Number(s.legal) >= 12) {
          clearTimeout(timeout);
          done();
        } else requestAnimationFrame(frame);
      };
      requestAnimationFrame(frame);
    });
    return rows;
  });
  assert.deepEqual(errors, []);
  const last = frames.at(-1)!;
  assert.equal(last.legal, 12);
  const first = frames.find((f) => f.attempts === 0 && f.phase === 'follow');
  assert(first?.aim && first.exit, 'First directed touch shot missed');
  assert.equal(last.motion, 'ready');
  assert.equal(last.portraits, 'close');
  const gaps = frames.slice(1).map((f, i) => {
    const prev = frames[i]!;
    const phase = prev.presentation || f.presentation ? 'presentation' : f.phase;
    return {
      ms: f.time - prev.time,
      phase,
      ball: prev.attempts + 1,
      shot: f.shot,
      over: prev.legal < 6 ? 1 : 2,
      cheering: !!(prev.shot?.startsWith('cheer-') || f.shot?.startsWith('cheer-')),
    };
  });
  // Count one observed frame per callback. Keep the entire gap when IDs jump.
  const stats = (values: typeof gaps) => {
    const times = values.map((g) => g.ms).sort((a, b) => a - b);
    const percentile = (p: number) => times[Math.ceil(p * times.length) - 1];
    return {
      intervals: times.length,
      fps: +((1000 * times.length) / times.reduce((s, t) => s + t, 0)).toFixed(2),
      p50: percentile(0.5),
      p95: percentile(0.95),
      p99: percentile(0.99),
      max: percentile(1),
      over50: times.filter((t) => t > 50).length,
    };
  };
  const active = gaps.filter((g) => ['approach', 'flight', 'follow', 'return'].includes(g.phase));
  // Include the cuts into and out of the first celebration, even under a card.
  const entry = gaps.findIndex((g) => g.cheering);
  const celebration = entry < 0 ? [] : gaps.slice(entry);
  const exit = celebration.findIndex((g) => !g.cheering);
  if (exit >= 0) celebration.length = exit;
  console.log(
    JSON.stringify(
      {
        engine,
        version: browser.version(),
        base,
        menuMs,
        elapsed: Math.round(last.time - frames[0]!.time),
        firstShot: { aim: first.aim, exit: first.exit },
        balls: last.legal,
        attempts: last.attempts,
        minScale: Math.min(...frames.map((f) => f.scale)),
        peakCalls: Math.max(...frames.map((f) => f.calls)),
        peakTriangles: Math.max(...frames.map((f) => f.triangles)),
        portraitsBall: frames.find((f) => f.portraits)?.attempts! + 1,
        motionBall: frames.find((f) => f.motion)?.attempts! + 1,
        overall: stats(gaps),
        active: stats(active),
        firstCelebration: celebration.length ? stats(celebration) : null,
        overs: [1, 2].map((over) => ({
          over,
          active: stats(active.filter((g) => g.over === over)),
          overall: stats(gaps.filter((g) => g.over === over)),
        })),
        // Attempt numbers include wides. Keep announcements and walks leading
        // into each attempt separate so moving a hitch cannot hide it.
        deliveries: Array.from({ length: last.attempts }, (_, i) => {
          const ball = i + 1;
          const live = active.filter((g) => g.ball === ball);
          const reset = gaps.filter((g) => g.ball === ball && g.phase === 'reset');
          const card = gaps.filter((g) => g.ball === ball && g.phase === 'presentation');
          return {
            ball,
            active: live.length ? stats(live) : null,
            reset: reset.length ? stats(reset) : null,
            announcement: card.length ? stats(card) : null,
          };
        }),
        phases: Object.fromEntries(
          [...new Set(gaps.map((g) => g.phase))].map((phase) => [
            phase,
            stats(gaps.filter((g) => g.phase === phase)),
          ]),
        ),
        longest: gaps.sort((a, b) => b.ms - a.ms).slice(0, 18),
      },
      null,
      2,
    ),
  );
} finally {
  await browser.close();
}
