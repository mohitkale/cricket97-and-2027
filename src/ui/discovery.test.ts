import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import sharp from 'sharp';
import { expect, test } from 'vitest';
import { ORIGINAL_1997_PATH } from './editions';

const read = (file: string) => readFileSync(join(import.meta.dirname, '../..', file), 'utf8');
const lobby = read('index.html');
const site = 'https://mohitkale.github.io/cricket97-and-2027/';

test('the static lobby links to both playable editions on Pages and preview paths', () => {
  const links = Array.from(lobby.matchAll(/<a\b[^>]*href="([^"]+)"/g), ([, href]) => href);
  for (const base of [site, `${site}pr/123/`]) {
    const urls = links.map((href) => new URL(href!, base).href);
    for (const path of [ORIGINAL_1997_PATH, 'play/', 'play/?quick=1', 'play/?lesson=batting']) {
      expect(urls).toContain(base + path);
    }
  }
});

test('the game, sitemap and sharing cards identify one canonical release', async () => {
  const game = JSON.parse(
    lobby.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/)?.[1] ?? '',
  );
  expect(game).toMatchObject({ '@type': 'VideoGame', isAccessibleForFree: true, url: site });
  expect(read('public/sitemap.xml')).toContain(`<loc>${site}</loc>`);
  expect(lobby).toContain(`rel="canonical" href="${site}"`);
  expect(lobby).toContain(`property="og:url" content="${site}"`);
  expect(game.image).toBe(`${site}cricket.jpg`);
  expect(lobby).toContain(`property="og:image" content="${game.image}"`);
  expect(lobby).toContain(`name="twitter:image" content="${game.image}"`);
  const image = await sharp(join(import.meta.dirname, '../../public/cricket.jpg')).metadata();
  expect(image).toMatchObject({ width: 1280, height: 640, format: 'jpeg' });
});
