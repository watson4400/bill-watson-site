// Builds the site: joins src/*.js into src/page.html and writes dist/index.html,
// one self-contained file, then copies anything in public/ beside it.
//
//   node build.mjs                                the site, address-neutral
//   node build.mjs --url=https://your-domain.com  also writes the canonical link and link-preview image tags
//   SITE_URL=https://your-domain.com node build.mjs   same thing, for CI
//
// No dependencies. Needs Node 18 or newer.
import { createHash } from 'node:crypto';
import { cpSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

export const ROOT = fileURLToPath(new URL('.', import.meta.url));
export const DIST = join(ROOT, 'dist');
const SRC = join(ROOT, 'src');
const PUBLIC = join(ROOT, 'public');

/* Script files, in the order they are joined. Later files use what earlier ones define. */
const ORDER = ['core.js', 'art.js', 'props.js', 'actors.js', 'scenes.js', 'engine.js', 'app.js'];

/* The address the site will live at, from --url=... or SITE_URL. Empty means "not known yet". */
export function siteUrlFrom(argv = process.argv, env = process.env) {
  const flag = argv.find((a) => a.startsWith('--url='));
  const url = (flag ? flag.slice(6) : env.SITE_URL || '').trim().replace(/\/+$/, '');
  if (url && !/^https?:\/\/[^\s/"'<>]+(\/[^\s"'<>]*)?$/.test(url)) {
    throw new Error('The site address must look like https://your-domain.com (got "' + url + '").');
  }
  return url;
}

const OG_ALT = 'A screen-print landscape at dusk: a figure with a red umbrella walks past pines as the sun sets.';

/* The page's Content-Security-Policy. Nothing may load or run except what is written here:
   the page's own inline scripts and styles, each named by the hash of its exact text, and the typeface from Google Fonts.
   An injected script, style, image, frame, form or network request is refused by the browser.
   The hashes are worked out from the built page, so editing src/ needs no change here. */
export function contentPolicy(html) {
  const live = html.replace(/<!--[\s\S]*?-->/g, '');   // a tag named in a comment is not a tag
  const hashes = (tag) => [...live.matchAll(new RegExp('<' + tag + '>([\\s\\S]*?)</' + tag + '>', 'g'))].map((m) => "'sha256-" + createHash('sha256').update(m[1]).digest('base64') + "'");
  return [
    "default-src 'none'",
    'script-src ' + hashes('script').join(' '),
    'style-src ' + hashes('style').join(' ') + ' https://fonts.googleapis.com',
    'font-src https://fonts.gstatic.com',
    'img-src data:',
    "base-uri 'none'",
    "form-action 'none'",
  ].join('; ');
}

export function build({ url = '', quiet = false } = {}) {
  for (const f of [...ORDER.map((n) => join(SRC, n)), join(SRC, 'page.html')]) {
    if (!existsSync(f)) throw new Error('Missing source file: ' + f);
  }
  const read = (f) => readFileSync(join(SRC, f), 'utf8').replace(/\r\n?/g, '\n');   // browsers hash what they parse, and they parse LF
  const script = ORDER.map((f) => read(f).trim()).join('\n\n');
  const page = read('page.html');
  for (const mark of ['/*__SCRIPT__*/', '<!--SHARE-->', '<!--CSP-->']) {
    if (!page.includes(mark)) throw new Error('src/page.html has lost its ' + mark + ' marker.');
  }
  /* Tags that need the real address: where the page lives, and the picture shown when its link is shared. */
  const at = url.replace(/&/g, '&amp;');
  const share = url ? [
    '<link rel="canonical" href="' + at + '/">',
    '<meta property="og:url" content="' + at + '/">',
    existsSync(join(PUBLIC, 'og.jpg')) ? '<meta property="og:image" content="' + at + '/og.jpg">\n<meta property="og:image:width" content="1200">\n<meta property="og:image:height" content="630">\n<meta property="og:image:alt" content="' + OG_ALT + '">\n<meta name="twitter:card" content="summary_large_image">' : '',
  ].filter(Boolean).join('\n') : '';
  const body = page.replace(/<!--SHARE-->\n?/, () => (share ? share + '\n' : '')).replace('/*__SCRIPT__*/', () => script);
  const html = body.replace('<!--CSP-->', () => '<meta http-equiv="Content-Security-Policy" content="' + contentPolicy(body) + '">');

  rmSync(DIST, { recursive: true, force: true });
  mkdirSync(DIST, { recursive: true });
  if (existsSync(PUBLIC)) cpSync(PUBLIC, DIST, { recursive: true });
  writeFileSync(join(DIST, 'index.html'), html);
  if (!quiet) console.log('dist/index.html  ' + (Buffer.byteLength(html) / 1024).toFixed(1) + ' KB' + (url ? '  for ' + url : ''));
  return { file: join(DIST, 'index.html'), bytes: Buffer.byteLength(html), url };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try { build({ url: siteUrlFrom() }); } catch (err) { console.error(err.message); process.exit(1); }
}
