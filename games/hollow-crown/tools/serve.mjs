// Hollow Crown dev server (ARCHITECTURE 9). No dependencies.
// node games/hollow-crown/tools/serve.mjs [port=8770]
//   /            -> public/            (the site, so /hollow-crown/ is the game)
//   /_refs/      -> games/hollow-crown/refs/          (locked and motion references, never copied to public)
//   /_anim/      -> games/hollow-crown/design/anim/   (pose tables, for the model viewer's bone axes)
//   /_proof/     -> games/hollow-crown/tools/model/proof/  (proof recipes kept out of game/)
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(here, '../../..');
export const MOUNTS = [
  ['/_refs/', path.join(ROOT, 'games/hollow-crown/refs')],
  ['/_anim/', path.join(ROOT, 'games/hollow-crown/design/anim')],
  ['/_proof/', path.join(ROOT, 'games/hollow-crown/tools/model/proof')],
  ['/', path.join(ROOT, 'public')],
];
const TYPES = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8', '.css': 'text/css; charset=utf-8', '.png': 'image/png', '.webp': 'image/webp',
  '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.svg': 'image/svg+xml', '.webm': 'video/webm', '.mp4': 'video/mp4',
  '.md': 'text/plain; charset=utf-8', '.txt': 'text/plain; charset=utf-8', '.wasm': 'application/wasm', '.ico': 'image/x-icon',
};

export function resolvePath(urlPath) {
  let p;
  try { p = decodeURIComponent(urlPath.split('?')[0].split('#')[0]); } catch { return null; }
  for (const [prefix, dir] of MOUNTS) {
    if (!p.startsWith(prefix)) continue;
    const file = path.resolve(dir, '.' + p.slice(prefix.length - 1));
    if (file !== dir && !file.startsWith(dir + path.sep)) return null; // no escape from the mount
    return file;
  }
  return null;
}

export function createServer() {
  return http.createServer((req, res) => {
    let file = resolvePath(req.url);
    if (!file) { res.writeHead(403); res.end('forbidden'); return; }
    fs.stat(file, (err, st) => {
      if (!err && st.isDirectory()) {
        if (!req.url.split('?')[0].endsWith('/')) { res.writeHead(301, { location: req.url.split('?')[0] + '/' }); res.end(); return; }
        file = path.join(file, 'index.html');
      }
      fs.readFile(file, (e, data) => {
        if (e) { res.writeHead(404, { 'content-type': 'text/plain' }); res.end('not found'); return; }
        res.writeHead(200, { 'content-type': TYPES[path.extname(file).toLowerCase()] || 'application/octet-stream', 'cache-control': 'no-store' });
        res.end(data);
      });
    });
  });
}

// Start on a port (0 = any free port). -> Promise<{ server, port, url }>
export function start(port = 8770, host = '127.0.0.1') {
  return new Promise((ok, fail) => {
    const server = createServer();
    server.once('error', fail);
    server.listen(port, host, () => { const p = server.address().port; ok({ server, port: p, url: `http://${host}:${p}` }); });
  });
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const port = Number(process.argv[2] || 8770);
  start(port, '0.0.0.0').then(({ port: p }) => {
    console.log(`Hollow Crown dev server: http://127.0.0.1:${p}/hollow-crown/  tools: http://127.0.0.1:${p}/hollow-crown/tools/`);
  }, (e) => { console.error(e.message); process.exit(1); });
}
