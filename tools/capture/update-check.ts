import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { chromium } from 'playwright-core';

const worker = readFileSync('dist/offline-worker.js', 'utf8');
const client = readFileSync('dist/offline-client.js', 'utf8');
const id = worker.match(/"[a-f0-9]{16}"/)?.[0];
assert(id && client.includes(id));
let build = 'A';
const server = createServer((req, res) => {
  const path = new URL(req.url!, 'http://localhost').pathname;
  res.setHeader('Cache-Control', 'max-age=600');
  if (path === '/offline-worker.js' || path === '/offline-client.js') {
    res.setHeader('Content-Type', 'text/javascript');
    return res.end((path.includes('worker') ? worker : client).replace(id, JSON.stringify(build)));
  }
  if (path === '/' || path === '/play/') {
    res.setHeader('Content-Type', 'text/html');
    return res.end(
      `<title>${build}</title>${path === '/' ? '' : '<div id="practice"></div>'}<script type="module" src="/offline-client.js"></script>`,
    );
  }
  res.end(build);
}).listen(0, '127.0.0.1');
const browser = await chromium.launch();
try {
  const addr = server.address();
  assert(addr && typeof addr !== 'string');
  const url = 'http://127.0.0.1:' + addr.port + '/';
  const context = await browser.newContext();
  const lobby = await context.newPage(),
    game = await context.newPage();
  await lobby.goto(url);
  await lobby.waitForFunction(() => navigator.serviceWorker.controller !== null);
  const ball = () => lobby.evaluate(() => fetch('/assets/ball.glb').then((r) => r.text()));
  assert.equal(await ball(), 'A');
  await game.goto(url + 'play/');
  await game.evaluate(() => localStorage.setItem('match', '7/1'));
  build = 'B';
  await lobby.evaluate(() => window.dispatchEvent(new Event('online')));
  await lobby.waitForFunction(() => document.title === 'B', null, { timeout: 12000 });
  assert.equal(await game.title(), 'A');
  assert.equal(await ball(), 'B');
  assert.equal(await lobby.evaluate(() => localStorage.getItem('match')), '7/1');
  assert.deepEqual(await lobby.evaluate(() => caches.keys()), ['cricket-offline:/:B']);
  await context.setOffline(true);
  await lobby.goto(url + '?ground=snow');
  assert.equal(await lobby.title(), 'B');
  assert.equal(await ball(), 'B');
  console.log(
    'Updated open lobby, replaced same-path asset, kept active play and save, reopened offline',
  );
} finally {
  await browser.close();
  server.close();
}
