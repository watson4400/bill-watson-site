// Packages the site for any web host: builds it, then writes release/site.zip.
// Unzip that at the root of your domain (or drop it on a static host) and the site is live.
//
//   node scripts/package.mjs
//   node scripts/package.mjs --url=https://your-domain.com
//
// The zip is written by hand (no dependencies) so this runs the same everywhere.
import { mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import { deflateRawSync } from 'node:zlib';
import { build, DIST, ROOT, siteUrlFrom } from '../build.mjs';

const CRC_TABLE = Array.from({ length: 256 }, (_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0; });
const crc32 = (buf) => { let c = 0xffffffff; for (let i = 0; i < buf.length; i++) c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };

function listFiles(dir) {
  return readdirSync(dir).sort().flatMap((name) => { const p = join(dir, name); return statSync(p).isDirectory() ? listFiles(p) : [p]; });
}

/* A minimal, standard zip: deflated entries, UTF-8 names, ordinary file permissions. */
export function zip(files) {
  const now = new Date();
  const time = (now.getHours() << 11) | (now.getMinutes() << 5) | (now.getSeconds() >> 1);
  const date = ((now.getFullYear() - 1980) << 9) | ((now.getMonth() + 1) << 5) | now.getDate();
  const parts = [], central = []; let offset = 0;
  for (const { name, data } of files) {
    const nameBuf = Buffer.from(name, 'utf8'), packed = deflateRawSync(data, { level: 9 }), crc = crc32(data);
    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0); local.writeUInt16LE(20, 4); local.writeUInt16LE(0x0800, 6); local.writeUInt16LE(8, 8);
    local.writeUInt16LE(time, 10); local.writeUInt16LE(date, 12); local.writeUInt32LE(crc, 14);
    local.writeUInt32LE(packed.length, 18); local.writeUInt32LE(data.length, 22); local.writeUInt16LE(nameBuf.length, 26); local.writeUInt16LE(0, 28);
    const entry = Buffer.alloc(46);
    entry.writeUInt32LE(0x02014b50, 0); entry.writeUInt16LE((3 << 8) | 20, 4); entry.writeUInt16LE(20, 6); entry.writeUInt16LE(0x0800, 8); entry.writeUInt16LE(8, 10);
    entry.writeUInt16LE(time, 12); entry.writeUInt16LE(date, 14); entry.writeUInt32LE(crc, 16);
    entry.writeUInt32LE(packed.length, 20); entry.writeUInt32LE(data.length, 24); entry.writeUInt16LE(nameBuf.length, 28);
    entry.writeUInt32LE((0o100644 << 16) >>> 0, 38); entry.writeUInt32LE(offset, 42);
    parts.push(local, nameBuf, packed); central.push(entry, nameBuf);
    offset += local.length + nameBuf.length + packed.length;
  }
  const dir = Buffer.concat(central), end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0); end.writeUInt16LE(files.length, 8); end.writeUInt16LE(files.length, 10);
  end.writeUInt32LE(dir.length, 12); end.writeUInt32LE(offset, 16);
  return Buffer.concat([...parts, dir, end]);
}

try {
  const { url } = build({ url: siteUrlFrom() });
  const files = listFiles(DIST).map((p) => ({ name: relative(DIST, p).split(sep).join('/'), data: readFileSync(p) }));
  if (!files.some((f) => f.name === 'index.html')) throw new Error('The build produced no index.html.');
  const out = join(ROOT, 'release');
  mkdirSync(out, { recursive: true });
  const archive = zip(files);
  writeFileSync(join(out, 'site.zip'), archive);
  console.log('release/site.zip   ' + (archive.length / 1024).toFixed(1) + ' KB, ' + files.length + ' file' + (files.length === 1 ? '' : 's') + ': ' + files.map((f) => f.name).join(', '));
  console.log(url ? 'Built for ' + url + '. Unzip at the root of that site.' : 'Address-neutral build. Add --url=https://your-domain.com for link previews and a canonical address.');
} catch (err) { console.error(err.message); process.exit(1); }
