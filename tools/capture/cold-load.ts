// Run against a root production build. Count response bodies on the server
// so installation, preloads, redirects and duplicate worker fetches all count.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { extname, join, resolve } from 'node:path';
import { gzipSync } from 'node:zlib';
import { chromium } from 'playwright-core';
import { BUDGETS } from '../budget.ts';

const mime: Record<string, string> = {
  '.html': 'text/html',
  '.js': 'text/javascript',
  '.css': 'text/css',
  '.webmanifest': 'application/manifest+json',
  '.json': 'application/json',
  '.mp3': 'audio/mpeg',
  '.png': 'image/png',
  '.webp': 'image/webp',
};
const root = resolve('dist');
const requests: { path: string; bytes: number }[] = [];
const server = createServer((req, res) => {
  const path = new URL(req.url!, 'http://localhost').pathname.replace(/\/$/, '/index.html');
  const file = join(root, path);
  if (!file.startsWith(root + '/')) return res.writeHead(403).end();
  try {
    const data = readFileSync(file);
    const type = mime[extname(path)] ?? 'application/octet-stream';
    const compress = /^(text|application\/.*json)/.test(type);
    const body = compress ? gzipSync(data) : data;
    res.setHeader('Content-Type', type);
    if (compress) res.setHeader('Content-Encoding', 'gzip');
    res.setHeader('Cache-Control', 'max-age=600');
    requests.push({ path, bytes: body.length });
    res.end(body);
  } catch {
    console.error('Missing', path);
    res.writeHead(404).end();
  }
});
const browser = await chromium.launch({
  args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'],
});
try {
  await new Promise<void>((ready) => server.listen(0, '127.0.0.1', ready));
  const address = server.address();
  assert(address && typeof address !== 'string');
  const total = () => requests.reduce((sum, request) => sum + request.bytes, 0);
  for (const edition of ['2027', '1997'] as const) {
    requests.length = 0;
    const context = await browser.newContext({ viewport: { width: 844, height: 390 } });
    const page = await context.newPage();
    page.setDefaultTimeout(60_000);
    const errors: string[] = [];
    page.on('pageerror', (error) => errors.push(error.message));
    page.on('response', (response) => {
      if (response.status() >= 400) errors.push(response.url());
    });
    await page.goto('http://127.0.0.1:' + address.port + '/');
    await page.evaluate(async () => {
      await navigator.serviceWorker.ready;
    });
    await page.waitForLoadState('networkidle');
    const lobby = total();
    console.log(edition, 'lobby', lobby, requests.length);
    assert(lobby > 0 && lobby <= 65_000, 'Cold lobby including offline installation');
    assert(
      !requests.some(({ path }) => /\.(?:bin|glb|mp3|wav)$/.test(path)),
      'Menu loaded game assets',
    );
    const crowd = page.waitForResponse('**/assets/audio/stadium-crowd.mp3');
    if (edition === '2027') {
      await page.locator('.quick-play').click();
      await page.getByRole('button', { name: 'Start batting', exact: true }).click();
    } else {
      await page.locator('a[href*="era=97"]').click();
      await page.locator('#stage-setup').click();
      await page.locator('#start').click();
      await page.locator('#start').waitFor({ state: 'hidden' });
    }
    await (await crowd).finished();
    await page.waitForLoadState('networkidle');
    if (process.env.VERBOSE) console.table(requests);
    console.log(edition, 'including lobby and start', total(), requests.length);
    assert.deepEqual(errors, []);
    const paths = requests.map(({ path }) => path);
    assert(!paths.includes('/assets/audio/menu-music.mp3'));
    if (edition === '2027') {
      const models = paths.filter((path) => path.endsWith('.glb.bin'));
      assert(
        models.length && new Set(models).size === models.length,
        'Duplicate or missing models',
      );
      assert(!paths.some((path) => /rapier-|\.glb$|2027-portraits|2027-club-cricket/.test(path)));
    }
    assert(total() > lobby && total() <= BUDGETS[edition].firstBall);
    await context.close();
  }
} finally {
  await browser.close();
  server.close();
}
