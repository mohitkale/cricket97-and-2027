import assert from 'node:assert/strict';
import { parseArgs } from 'node:util';
import { chromium, type Page } from 'playwright-core';
import { installVirtualTime } from './virtual-time.ts';

const { positionals, values } = parseArgs({
  allowPositionals: true,
  options: { '4g': { type: 'boolean', default: false } },
});
const base = new URL(positionals[0] ?? 'http://127.0.0.1:4173/');
assert(base.pathname.endsWith('/'), 'Give the deployed site URL with its trailing slash');

const advance = (page: Page, ms: number, frame = 145) =>
  page.evaluate(([amount, frameMs]) => window.__vt.advance(amount ?? 0, frameMs), [ms, frame]);

async function transferred(page: Page) {
  const cdp = await page.context().newCDPSession(page);
  let bytes = 0;
  const http = new Set<string>();
  cdp.on('Network.requestWillBeSent', ({ requestId, request }) => {
    if (request.url.startsWith(base.href)) http.add(requestId);
  });
  cdp.on('Network.loadingFinished', ({ requestId, encodedDataLength }) => {
    if (http.has(requestId)) bytes += encodedDataLength;
  });
  await cdp.send('Network.enable');
  await cdp.send('Network.emulateNetworkConditions', {
    offline: false,
    latency: 150,
    downloadThroughput: 1_600_000 / 8,
    uploadThroughput: 750_000 / 8,
  });
  return () => bytes;
}

async function startSharedGame(page: Page) {
  const stage = page.locator('#practice');
  await page.getByRole('button', { name: 'Start batting', exact: true }).click();
  await advance(page, 1881, 60);
  await page.keyboard.press('Space');
  for (let attempt = 0; attempt < 9 && (await stage.getAttribute('data-legal')) !== '1'; attempt++)
    await advance(page, 1100);
  assert.equal(await stage.getAttribute('data-legal'), '1');
}

async function prepareClassic(page: Page) {
  await page.locator('#stage-setup').click();
  await page.locator('#start').click();
  await page.locator('#start').waitFor({ state: 'hidden' });
}

async function startClassic(page: Page) {
  await prepareClassic(page);
  await advance(page, 5600);
  const mode = await page.locator('#control-title').textContent();
  assert.match(mode ?? '', /YOU ARE (BATTING|BOWLING)/);
  if (mode?.includes('BOWLING')) {
    await page.locator('#controls button[data-choice="Good"]').click();
    await advance(page, 2200);
  }
  assert.match((await page.locator('#play-status').textContent()) ?? '', /COMPUTER|BALL IN PLAY/);
}

const browser = await chromium.launch({
  args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'],
});
try {
  for (const [name, path, budget, start] of [
    ['2027', 'play/?quick=1&quality=phone-low', 8_000_000, startSharedGame],
    ['1997', 'play/?quick=1&edition=1997', 3_000_000, startSharedGame],
    ['Legacy 1997', 'legacy/?era=97', 3_000_000, startClassic],
  ] as const) {
    const url = new URL(path, base).href;
    const viewport = { width: 640, height: 480 };
    if (values['4g']) {
      // Page-level network throttling does not cover requests opened by a service worker.
      const cold = await browser.newContext({ viewport, serviceWorkers: 'block' });
      const page = await cold.newPage();
      page.setDefaultTimeout(60_000);
      const bytes = await transferred(page);
      await page.goto(url, { waitUntil: 'domcontentloaded' });
      if (start === startSharedGame) await page.locator('#next:enabled').waitFor();
      else await prepareClassic(page);
      const firstBallBytes = bytes();
      console.log(`${name} throttled cold transfer: ${firstBallBytes.toLocaleString('en')} bytes`);
      assert(firstBallBytes > 0 && firstBallBytes <= budget, `${name} first-ball budget`);
      await cold.close();
    }
    const context = await browser.newContext({ viewport });
    await context.addInitScript(installVirtualTime, 7);
    const page = await context.newPage();
    page.setDefaultTimeout(60_000);
    await page.goto(url, { waitUntil: 'domcontentloaded' });
    const hasManifest = await page.locator('link[rel="manifest"]').count();
    assert.equal(hasManifest, 1, 'An edition must expose the install manifest');
    if (start === startSharedGame) await start(page);
    else await prepareClassic(page);
    await page.locator('html[data-offline-ready="true"]').waitFor({ state: 'attached' });

    await context.setOffline(true);
    const revisit = await context.newPage();
    revisit.setDefaultTimeout(60_000);
    const lobby = await revisit.goto(base.href, { waitUntil: 'domcontentloaded' });
    assert.equal(lobby?.fromServiceWorker(), true, 'The install start URL must work offline');
    await revisit.getByRole('link', { name: 'Quick Play' }).waitFor();
    const edition = await revisit.goto(url, { waitUntil: 'domcontentloaded' });
    assert.equal(edition?.fromServiceWorker(), true);
    await start(revisit);
    console.log(`${name} returned offline and began a delivery`);
    await context.close();
  }
} finally {
  await browser.close();
}
