// Redraws public/og.jpg, the 1200x630 picture shown when the site's link is shared.
// It is a frame of the artwork itself (the dusk scene), so run this after changing the art or the palette.
//
//   npm run og        (needs Playwright, see test/browser.mjs)
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { ROOT } from '../build.mjs';
import { builtPage, launch } from '../test/browser.mjs';

const W = 1200, H = 630, SCENE = '#about', SKY_ABOVE_GROUND = 400;

const browser = await launch();
/* A tall viewport keeps the scene centred; the card is cut from around the horizon. */
const page = await browser.newPage({ viewport: { width: W, height: 1412 }, deviceScaleFactor: 1 });
await page.goto(builtPage(), { waitUntil: 'load' });
await page.waitForFunction(() => !!window.__print, null, { timeout: 30000 });
const ground = await page.evaluate((scene) => {
  document.documentElement.style.scrollBehavior = 'auto';
  window.__print.freeze({ time: 20, intro: 9 });
  scrollTo(0, document.querySelector(scene).offsetTop + 8);
  for (const el of document.querySelectorAll('main, .masthead')) el.style.visibility = 'hidden';   // artwork only: no words in the picture
  const l = window.__print.layout();
  return l.groundLine * l.H;
}, SCENE);
await page.waitForTimeout(900);
mkdirSync(join(ROOT, 'public'), { recursive: true });
await page.screenshot({ path: join(ROOT, 'public', 'og.jpg'), type: 'jpeg', quality: 88, clip: { x: 0, y: Math.round(ground - SKY_ABOVE_GROUND), width: W, height: H } });
await browser.close();
console.log('public/og.jpg  ' + W + 'x' + H);
