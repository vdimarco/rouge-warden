// Static server for the tool pages. Pure Node, no libraries.
// The tool pages live outside public/, so this server maps three roots:
//   /engine/  -> public/hairline/engine/   (also /public/hairline/engine/, so one relative import works in node and in the browser)
//   /tools/   -> games/hairline/tools/
//   /refs/    -> games/hairline/refs/
// Run: node games/hairline/tools/serve.mjs [port]   (default 8766)
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '../../..');
export const MOUNTS = {
  '/engine/': path.join(ROOT, 'public/hairline/engine/'),
  '/public/hairline/engine/': path.join(ROOT, 'public/hairline/engine/'),
  '/tools/': path.join(ROOT, 'games/hairline/tools/'),
  '/refs/': path.join(ROOT, 'games/hairline/refs/'),
  '/qa/': path.join(ROOT, 'qa/hairline/'),
};
const TYPES = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8',
  '.json': 'application/json', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.css': 'text/css',
};

// Map a URL path to a file path. Returns null if the path is outside every mount.
export function resolveUrl(url) {
  const p = decodeURIComponent(url.split('?')[0]);
  for (const [prefix, dir] of Object.entries(MOUNTS)) {
    if (!p.startsWith(prefix)) continue;
    const file = path.resolve(dir, p.slice(prefix.length));
    if (file !== dir.slice(0, -1) && !file.startsWith(dir)) return null;
    return file;
  }
  return null;
}

// Start the server. port 0 picks a free port. Returns { server, port, url, close() }.
export function startServer(port = 0) {
  const server = http.createServer((req, res) => {
    let file = null;
    try { file = resolveUrl(req.url); } catch { file = null; }
    if (file && fs.existsSync(file) && fs.statSync(file).isDirectory()) file = path.join(file, 'index.html');
    if (!file || !fs.existsSync(file)) { res.writeHead(404); res.end('not found'); return; }
    res.writeHead(200, { 'content-type': TYPES[path.extname(file)] || 'application/octet-stream', 'cache-control': 'no-store' });
    fs.createReadStream(file).pipe(res);
  });
  return new Promise((resolve, reject) => {
    server.on('error', reject);
    server.listen(port, '127.0.0.1', () => {
      const p = server.address().port;
      resolve({ server, port: p, url: `http://127.0.0.1:${p}`, close: () => new Promise((r) => server.close(() => r())) });
    });
  });
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const s = await startServer(Number(process.argv[2] || 8766));
  console.log(`hairline tools: ${s.url}/tools/viewer/  /tools/compare/  /tools/clips/  /tools/rooms/`);
}
