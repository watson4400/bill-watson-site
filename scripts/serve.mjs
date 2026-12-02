// Local preview: http://localhost:4173
// The site is rebuilt from src/ every time the page is loaded, so edit, save, refresh.
// No dependencies. Set PORT to use another port.
import { createReadStream, existsSync, statSync } from 'node:fs';
import { createServer } from 'node:http';
import { extname, join, normalize, sep } from 'node:path';
import { build, DIST } from '../build.mjs';

const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp', '.ico': 'image/x-icon', '.txt': 'text/plain; charset=utf-8', '.woff2': 'font/woff2' };
const port = Number(process.env.PORT) || 4173;

const server = createServer((req, res) => {
  let path;
  try { path = decodeURIComponent(new URL(req.url, 'http://localhost').pathname); } catch { res.writeHead(400).end('Bad request'); return; }
  if (path.endsWith('/')) path += 'index.html';
  if (path === '/index.html') {
    try { build({ quiet: true }); } catch (err) { res.writeHead(500, { 'content-type': 'text/plain; charset=utf-8' }).end('Build failed: ' + err.message); console.error('Build failed: ' + err.message); return; }
  }
  const file = normalize(join(DIST, path));
  if (!file.startsWith(DIST + sep) || !existsSync(file) || !statSync(file).isFile()) { res.writeHead(404, { 'content-type': 'text/plain; charset=utf-8' }).end('Not found'); return; }
  res.writeHead(200, { 'content-type': TYPES[extname(file).toLowerCase()] || 'application/octet-stream', 'cache-control': 'no-store', 'x-content-type-options': 'nosniff' });
  createReadStream(file).pipe(res);
});
server.on('error', (err) => { console.error(err.code === 'EADDRINUSE' ? 'Port ' + port + ' is in use. Try: PORT=4174 npm run dev' : err.message); process.exit(1); });
server.listen(port, '127.0.0.1', () => console.log('Preview at http://localhost:' + port + '   (rebuilt on every page load, Ctrl+C to stop)'));
