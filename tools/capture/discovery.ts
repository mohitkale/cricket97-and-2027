// Run node tools/capture/discovery.ts with npm run dev on port 5173.
// The camera, player and pitch come directly from the game's animation lab.
import { chromium } from 'playwright-core';

const browser = await chromium.launch({
  args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'],
});
try {
  const page = await browser.newPage();
  async function frame(scene: string, t: number, width: number, height: number, layout = '') {
    await page.setViewportSize({ width, height });
    const origin =
      process.argv.slice(2).find((arg) => !arg.startsWith('--')) ?? 'http://localhost:5173';
    await page.goto(`${origin}/lab/?scene=${scene}&capture=1&seed=1`);
    await page.evaluate(() => window.__lab?.ready);
    await page.addStyleTag({ content: '#stage p, #stage output { display: none }' + layout });
    await page.evaluate((time) => {
      if (!window.__lab) throw new Error('Missing lab scene');
      window.__lab.renderAt(time);
    }, t);
  }

  await frame(
    'bat-contact&case=cover-drive&club=1',
    1.365,
    1280,
    640,
    `
    #stage { left: 470px }
    aside { position: absolute; inset: 0 auto 0 0; padding: 124px 76px; width: 508px;
      background: repeating-linear-gradient(105deg,#fff0 0 44px,#ffffff05 44px 88px),#10251f;
      clip-path: polygon(0 0,100% 0,75% 100%,0 100%); }
    span { font: bold 22px ui-monospace, monospace; letter-spacing: 3px; color: #d5f181 }
    h1 { margin: 36px 0; color: #fff9e7; font: italic 900 110px/.96 Arial, sans-serif; letter-spacing:-7px }
    b { color:#d5f181; display:block; margin-top:12px; font-size: 74px; line-height:.94; letter-spacing:-4px }
    strong { font: bold 28px Arial, sans-serif; color:#fff9e7 }
  `,
  );
  await page.evaluate(() => {
    document.body.insertAdjacentHTML(
      'beforeend',
      `
      <aside><span>TWO ERAS • ONE GAME</span>
      <h1>CRICKET<b>THEN. NOW.<br>ALWAYS.</b></h1>
      <strong>Free to play in your browser</strong></aside>`,
    );
  });
  await page.screenshot({ path: 'public/cricket.jpg', quality: 92 });

  if (!process.argv.includes('--card-only')) {
    await frame('venue-dome', 0.72, 840, 500);
    await page.screenshot({ path: 'docs/media/dome.jpg', quality: 84 });
    await frame('2027-player-faces&close=1', 2.6, 840, 560);
    await page.screenshot({ path: 'docs/media/players.jpg', quality: 84 });
  }
} finally {
  await browser.close();
}
