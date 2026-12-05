// Descent browser check. Run:
//   python3 -m http.server 8765 --directory public &
//   NODE_PATH=qa/browser/node_modules node qa/hairline/descent.e2e.mjs
// Steps t with no wall time and saves PNGs. Env: OUT (folder), ROUTE (default side,solid), SITE_URL, EXTRA=1 (more frames).
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import fs from 'node:fs';
import path from 'node:path';
const require = createRequire(import.meta.url);
const { chromium } = require('playwright');

const OUT = process.env.OUT || join(tmpdir(), 'hairline-shots');
const BASE = process.env.SITE_URL || 'http://127.0.0.1:8765';
const ROUTE = process.env.ROUTE || 'side,solid';
fs.mkdirSync(OUT, { recursive: true });

const ts = process.env.EXTRA ? Array.from({ length: 21 }, (_, i) => i / 20) : [0, 0.25, 0.5, 0.75, 1];
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined, args: ['--disable-gpu'] });
const page = await browser.newPage({ viewport: { width: 960, height: 620 } });
const errors = [];
page.on('pageerror', (e) => errors.push(String(e)));
page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
await page.goto(`${BASE}/hairline/engine/descent/demo.html?route=${ROUTE}`);
await page.waitForSelector('html[data-ready="1"]');
const files = [];
const hashes = new Set();
for (const t of ts) {
  const state = await page.evaluate((tt) => { const fr = window.__descent.show(tt); return fr.state; }, t);
  const name = `descent_${String(Math.round(t * 100)).padStart(3, '0')}.png`;
  const file = path.join(OUT, name);
  await page.locator('#c').screenshot({ path: file });
  const buf = fs.readFileSync(file);
  hashes.add(buf.length + ':' + buf.subarray(100, 140).toString('hex'));
  files.push(file);
  console.log(name, state.hop, state.nmPerPx.toFixed(3), 'nm/px', state.pitchDeg.toFixed(0) + 'deg', state.shapeCount + ' shapes');
}
// Same t twice gives the same pixels.
const a = await page.evaluate(() => { window.__descent.show(0.37); return document.getElementById('c').toDataURL(); });
const b = await page.evaluate(() => { window.__descent.show(0.9); window.__descent.show(0.37); return document.getElementById('c').toDataURL(); });
if (a !== b) errors.push('determinism: frame at t=0.37 differs between two draws');
await browser.close();
if (errors.length) { console.error('FAIL', errors); process.exit(1); }
console.log('ok', files.length, 'frames in', OUT);
