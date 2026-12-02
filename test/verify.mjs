// Checks the built site in a headless browser: many screen sizes, every section, and the failure modes.
// Prints one line per problem and a summary; exits with code 1 if anything failed.
//
//   npm test          (needs Playwright, see test/browser.mjs)
//
// What it guards:
//   - words sit in open sky: inside the screen, clear of the menu, above the ground, nothing pale behind them
//   - no sideways scrolling, tap targets big enough, ink contrast high enough, text never tiny
//   - the menu highlights the section on screen; links, deep links and the keyboard all work
//   - with JavaScript off or WebGL off the page is one short readable document; reduced motion renders cleanly
//   - the Content-Security-Policy is in place, lets the page's own code run, and refuses anything injected
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { builtPage, launch } from './browser.mjs';

const SIZES = [[320, 568], [360, 640], [375, 667], [390, 844], [393, 852], [414, 896], [430, 932], [768, 1024], [820, 1180], [1024, 768], [1280, 720], [1366, 768], [1440, 900], [1920, 1080], [2560, 1440], [844, 390], [932, 430]];
const PLACEHOLDERS = ['example.com', 'lorem ipsum', 'TODO', '__SCRIPT__', '<!--SHARE-->', '<!--CSP-->', 'First project', 'Two or three sentences'];

const URL_ = builtPage(), html = readFileSync(fileURLToPath(URL_), 'utf8');
const fails = []; let checks = 0;
const ok = (cond, where, what) => { checks++; if (!cond) fails.push(where + ': ' + what); };
const lum = (r, g, b) => { const f = (c) => { c /= 255; return c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4); }; return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b); };
const contrast = (a, b) => (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
const rgb = (s) => (s.match(/[\d.]+/g) || []).slice(0, 3).map(Number);

/* ---- 1. the file itself ---- */
for (const bad of PLACEHOLDERS) ok(!html.toLowerCase().includes(bad.toLowerCase()), 'content', 'placeholder left in the page: ' + bad);
ok((html.match(/<h1[\s>]/g) || []).length === 1, 'content', 'expected exactly one h1');
ok(html.trimStart().toLowerCase().startsWith('<!doctype html>'), 'content', 'page must start with <!DOCTYPE html>');
try { JSON.parse(html.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/)[1]); checks++; } catch { fails.push('content: the JSON-LD block does not parse'); }
ok(/<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'sha256-[^"]+">/.test(html) && !/unsafe-/.test(html.match(/Content-Security-Policy" content="([^"]*)/)?.[1] ?? 'unsafe-'), 'content', 'the Content-Security-Policy is missing or has been loosened');
ok(!/<[a-z][^>]*\s(style|on[a-z]+)=/i.test(html.replace(/<(script|style)[\s\S]*?<\/\1>/g, '')), 'content', 'style="" and on...="" attributes are refused by the Content-Security-Policy');
ok(!/<script[^>]+src=|<img[^>]+src=["']https?:/i.test(html), 'content', 'the page should load no outside scripts or images');

/* ---- 2. every size, every section ---- */
const browser = await launch();
async function open(w, h, opts = {}) {
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 1, ...opts });
  const page = await ctx.newPage(), errs = [];
  page.on('console', (m) => { if (m.type() === 'error' || m.text().includes('Print disabled')) errs.push(m.text()); });
  page.on('pageerror', (e) => errs.push('PAGE ERROR ' + e.message));
  return { ctx, page, errs };
}
/* Share of the pixels in a screenshot that are too pale for text of luminance textL to read over. */
const probeCtx = await browser.newContext(), probe = await probeCtx.newPage();
const palePercent = (png, textL) => probe.evaluate(async ({ b64, textL }) => {
  const img = await createImageBitmap(await (await fetch('data:image/png;base64,' + b64)).blob());
  const c = new OffscreenCanvas(img.width, img.height), g = c.getContext('2d'); g.drawImage(img, 0, 0);
  const d = g.getImageData(0, 0, img.width, img.height).data;
  const f = (v) => { v /= 255; return v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); };
  let low = 0;
  for (let p = 0; p < d.length; p += 4) { const L = 0.2126 * f(d[p]) + 0.7152 * f(d[p + 1]) + 0.0722 * f(d[p + 2]); if ((Math.max(textL, L) + 0.05) / (Math.min(textL, L) + 0.05) < 3) low++; }
  return (100 * low) / (d.length / 4);
}, { b64: png.toString('base64'), textL });

const table = [];
for (const [w, h] of SIZES) {
  const where = w + 'x' + h, { ctx, page, errs } = await open(w, h);
  await page.goto(URL_, { waitUntil: 'load' });
  const started = await page.waitForFunction(() => !!window.__print, null, { timeout: 30000 }).then(() => true, () => false);
  ok(started, where, 'the print never started');
  if (!started) { await ctx.close(); continue; }
  const base = await page.evaluate(() => {
    document.documentElement.style.scrollBehavior = 'auto'; window.__print.freeze({ time: 20, intro: 9 });
    return { cls: document.documentElement.className, sw: document.documentElement.scrollWidth, iw: innerWidth, lay: window.__print.layout(),
      tops: [...document.querySelectorAll('main > section')].map((s) => s.offsetTop),
      anchors: [...document.querySelectorAll('a[href^="#"]')].map((a) => [a.getAttribute('href'), !!document.querySelector(a.getAttribute('href'))]) };
  });
  ok(!base.cls.includes('no-gl'), where, 'the WebGL print did not start');
  ok(base.cls.includes('inked'), where, 'the name was not printed into the artwork');
  ok(base.sw <= base.iw + 1, where, 'the page scrolls sideways (' + base.sw + ' > ' + base.iw + ')');
  for (const [href, found] of base.anchors) ok(found, where, 'link target missing: ' + href);
  const groundY = base.lay.groundLine * base.lay.H, row = [where.padEnd(9)];
  for (let i = 0; i < base.tops.length; i++) {
    await page.evaluate((y) => scrollTo(0, y), base.tops[i] + (i ? 8 : 0));
    await page.waitForTimeout(450);
    const m = await page.evaluate((i) => {
      const sec = document.querySelectorAll('main > section')[i], block = sec.querySelector('.block'), r = block.getBoundingClientRect();
      const cs = getComputedStyle(block), root = getComputedStyle(document.documentElement), menu = document.querySelector('.masthead nav').getBoundingClientRect();
      const sizes = [...block.querySelectorAll('li, p')].map((el) => parseFloat(getComputedStyle(el).fontSize));
      const taps = [...block.querySelectorAll('a'), ...document.querySelectorAll('.masthead a')].map((a) => [a.textContent.trim(), Math.round(a.getBoundingClientRect().height)]);
      return { id: sec.id, top: r.top, bottom: r.bottom, left: r.left, right: r.right, opacity: +cs.opacity, vin: sec.style.getPropertyValue('--in'), fit: block.style.getPropertyValue('--fit') || '1',
        bone: root.getPropertyValue('--bone'), sky: root.getPropertyValue('--sky'), menuBottom: menu.bottom, minText: sizes.length ? Math.min(...sizes) : null, taps,
        inMenu: !!document.querySelector('.masthead nav a[href="#' + sec.id + '"]'), current: [...document.querySelectorAll('nav a[aria-current]')].map((a) => a.getAttribute('href')), sw: document.documentElement.scrollWidth };
    }, i);
    const at = where + ' #' + m.id;
    ok(m.bottom <= groundY + 1, at, 'text runs onto the ground (bottom ' + Math.round(m.bottom) + ', ground ' + Math.round(groundY) + ')');
    ok(m.left >= 0 && m.right <= w + 1, at, 'text is wider than the screen (' + Math.round(m.left) + '..' + Math.round(m.right) + ')');
    ok(m.top >= m.menuBottom - 6, at, 'text collides with the menu');
    ok(m.opacity > 0.99, at, 'text is not fully shown at rest (opacity ' + m.opacity + ')');
    ok(i === 0 || +m.vin > 0.99, at, 'the wipe-in is not complete at rest (--in ' + m.vin + ')');
    ok(m.inMenu ? m.current.length === 1 && m.current[0] === '#' + m.id : m.current.length === 0, at, 'menu highlight is wrong: ' + JSON.stringify(m.current));
    ok(m.minText === null || m.minText >= 12.5, at, 'text is too small: ' + m.minText + 'px');
    ok(m.sw <= w + 1, at, 'sideways scroll');
    for (const [name, height] of m.taps) ok(height >= 40, at, 'tap target is short: "' + name + '" ' + height + 'px');
    const ink = contrast(lum(...rgb(m.bone)), lum(...rgb(m.sky)));
    ok(ink >= 4.5, at, 'ink contrast is low: ' + ink.toFixed(2));
    if (i > 0) {
      /* what is really behind the words: hide them, photograph the artwork under the block */
      await page.evaluate(() => { for (const el of document.querySelectorAll('main, .masthead')) el.style.visibility = 'hidden'; });
      const x = Math.max(0, Math.floor(m.left)), y = Math.max(0, Math.floor(m.top));
      const png = await page.screenshot({ clip: { x, y, width: Math.max(4, Math.min(w, Math.ceil(m.right)) - x), height: Math.max(4, Math.min(h, Math.ceil(m.bottom)) - y) } });
      await page.evaluate(() => { for (const el of document.querySelectorAll('main, .masthead')) el.style.visibility = ''; });
      const pale = await palePercent(png, lum(...rgb(m.bone)));
      ok(pale < 1, at, 'the artwork behind the text is too pale in ' + pale.toFixed(1) + '% of the block');
      row.push((m.id + ' ' + m.fit).padEnd(16));
    }
  }
  ok(errs.length === 0, where, 'console errors: ' + errs.slice(0, 2).join(' | '));
  table.push(row.join(' '));
  await ctx.close();
}

/* ---- 3. behaviour ---- */
{
  const { ctx, page, errs } = await open(390, 844);
  await page.goto(URL_, { waitUntil: 'load' }); await page.waitForTimeout(1500);
  const links = await page.evaluate(() => [...document.querySelectorAll('.masthead nav a')].map((a) => [a.textContent.trim(), a.getAttribute('href').slice(1)]));
  /* keyboard: Tab walks every link in order, each with a visible focus ring, each scrolled into view */
  const focusable = await page.evaluate(() => document.querySelectorAll('a[href]').length);
  for (let i = 0; i < focusable; i++) {
    await page.keyboard.press('Tab'); await page.waitForTimeout(i < links.length + 1 ? 60 : 1300);
    const f = await page.evaluate(() => { const a = document.activeElement, r = a.getBoundingClientRect(); return { tag: a.tagName, ring: getComputedStyle(a).outlineStyle, seen: r.top >= 0 && r.bottom <= innerHeight }; });
    ok(f.tag === 'A' && f.ring !== 'none' && f.seen, 'keyboard', 'Tab stop ' + (i + 1) + ' should be a visible, focused link: ' + JSON.stringify(f));
  }
  /* menu clicks */
  for (const [label, id] of [...links].reverse()) {
    await page.click('.masthead nav a[href="#' + id + '"]'); await page.waitForTimeout(3800);
    const b = await page.evaluate((id) => ({ cur: [...document.querySelectorAll('nav a[aria-current]')].map((x) => x.textContent.trim()), off: Math.abs(scrollY - document.getElementById(id).offsetTop), hash: location.hash }), id);
    ok(b.cur.join() === label && b.off < 4 && b.hash === '#' + id, 'menu click "' + label + '"', JSON.stringify(b));
  }
  await page.click('.seal'); await page.waitForTimeout(3600);
  ok((await page.evaluate(() => scrollY)) < 4, 'seal click', 'did not return to the top');
  /* a person scrolling and tapping, nothing frozen */
  await page.evaluate(() => { document.documentElement.style.scrollBehavior = 'auto'; scrollTo(0, 0); });
  for (let i = 0; i < 16; i++) { await page.mouse.wheel(0, 320); await page.waitForTimeout(140); }
  for (let i = 0; i < 8; i++) { await page.mouse.wheel(0, -500); await page.waitForTimeout(140); }
  await page.mouse.click(200, 600); await page.waitForTimeout(500);
  ok(errs.length === 0, 'live scrolling', 'console errors: ' + errs.slice(0, 2).join(' | '));
  /* the policy: an injected script, style or request must be refused */
  const inj = await page.evaluate(async () => {
    const s = document.createElement('script'); s.textContent = 'window.__injected = 1'; document.head.appendChild(s);
    const st = document.createElement('style'); st.textContent = 'main { outline-style: dashed }'; document.head.appendChild(st);
    const sent = await fetch('https://example.invalid/').then(() => true, () => false);
    return { script: window.__injected === 1, style: getComputedStyle(document.querySelector('main')).outlineStyle === 'dashed', sent };
  });
  ok(!inj.script && !inj.style && !inj.sent, 'security', 'the Content-Security-Policy let injected code through: ' + JSON.stringify(inj));
  errs.length = 0;   // those refusals are reported in the console, as they should be
  /* opening the page at a section link */
  if (links.length) {
    const [label, id] = links[Math.min(1, links.length - 1)];
    await page.goto(URL_ + '#' + id, { waitUntil: 'load' }); await page.waitForTimeout(2600);
    const a = await page.evaluate(() => ({ cur: [...document.querySelectorAll('nav a[aria-current]')].map((x) => x.textContent.trim()), y: scrollY }));
    ok(a.cur.join() === label && a.y > 100, 'deep link #' + id, 'did not open at ' + label + ': ' + JSON.stringify(a));
  }
  await ctx.close();
}

/* ---- 4. failure modes ---- */
for (const [w, h] of [[390, 844], [1440, 900]]) {
  { // JavaScript off
    const { ctx, page } = await open(w, h, { javaScriptEnabled: false });
    await page.goto(URL_, { waitUntil: 'load' });
    const s = await page.evaluate(() => ({ h1: getComputedStyle(document.querySelector('h1')).color, text: document.querySelector('main').innerText.length, sw: document.documentElement.scrollWidth, sh: document.documentElement.scrollHeight }));
    ok(!/rgba\(0, 0, 0, 0\)|transparent/.test(s.h1), 'JavaScript off ' + w, 'the name is invisible'); ok(s.text > 100, 'JavaScript off ' + w, 'the content is missing'); ok(s.sw <= w + 1, 'JavaScript off ' + w, 'sideways scroll'); ok(s.sh < h * 3.2, 'JavaScript off ' + w, 'the still page should be short, not ' + (s.sh / h).toFixed(1) + ' screens');
    await ctx.close();
  }
  { // WebGL unavailable
    const { ctx, page } = await open(w, h);
    await page.addInitScript(() => { const get = HTMLCanvasElement.prototype.getContext; HTMLCanvasElement.prototype.getContext = function (type, ...rest) { return /webgl/.test(type) ? null : get.call(this, type, ...rest); }; });
    await page.goto(URL_, { waitUntil: 'load' }); await page.waitForTimeout(900);
    const s = await page.evaluate(() => ({ cls: document.documentElement.className, h1: getComputedStyle(document.querySelector('h1')).color, sh: document.documentElement.scrollHeight }));
    ok(s.cls.includes('no-gl') && !/rgba\(0, 0, 0, 0\)/.test(s.h1), 'WebGL off ' + w, 'the fallback was not applied: ' + JSON.stringify(s)); ok(s.sh < h * 3.2, 'WebGL off ' + w, 'the still page should be short, not ' + (s.sh / h).toFixed(1) + ' screens');
    await ctx.close();
  }
  { // reduced motion
    const { ctx, page, errs } = await open(w, h, { reducedMotion: 'reduce' });
    await page.goto(URL_, { waitUntil: 'load' }); await page.waitForTimeout(1500);
    const cls = await page.evaluate(() => document.documentElement.className);
    ok(cls.includes('inked') && errs.length === 0, 'reduced motion ' + w, 'did not render cleanly: ' + cls + ' ' + errs.join(' | '));
    await ctx.close();
  }
}
await browser.close();

console.log('size      text scale used in each section (1 = full size)');
console.log(table.join('\n'));
console.log('\n' + checks + ' checks, ' + fails.length + ' failed');
if (fails.length) { console.log(fails.join('\n')); process.exit(1); }
