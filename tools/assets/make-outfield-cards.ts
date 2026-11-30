// Run against a dev server from the same checkout, for example on port 4196.
import { chromium } from 'playwright-core';
import sharp from 'sharp';

const origin = process.argv[2] ?? 'http://127.0.0.1:4196';
const browser = await chromium.launch({ channel: 'chrome' });
try {
  const page = await browser.newPage();
  await page.goto(`${origin}/lab/?scene=outfield-cards&capture=1`);
  const frames = await page.evaluate(async () => {
    const lab = window.__lab;
    const canvas = document.querySelector('canvas');
    if (!lab) throw new Error('Outfield card scene unavailable');
    await lab.ready;
    const output = canvas ?? document.querySelector('canvas');
    if (!output) throw new Error('Outfield card canvas unavailable');
    return Array.from({ length: 24 }, (_, index) => {
      lab.renderAt(index);
      return output.toDataURL('image/png').split(',')[1] ?? '';
    });
  });
  const cards = frames.map((frame, index) => ({
    input: Buffer.from(frame, 'base64'),
    left: (index % 4) * 48,
    top: Math.floor(index / 4) * 96,
  }));
  const image = await sharp({
    create: { width: 192, height: 576, channels: 4, background: '#00000000' },
  })
    .composite(cards)
    .png()
    .toBuffer();
  await sharp(image).toFile(
    new URL('../../assets/src/characters/2027-outfield-cards.png', import.meta.url).pathname,
  );
  await sharp(image)
    .webp({ lossless: true })
    .toFile(
      new URL('../../public/assets/characters/2027-outfield-cards.webp', import.meta.url).pathname,
    );
} finally {
  await browser.close();
}
