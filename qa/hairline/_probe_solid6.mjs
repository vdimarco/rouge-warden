// Round 5, solid view in the browser: the three-quarter hero in four facings, the deck with its pool and streak,
// the stack shadow, the wires, the backdrop and its motes. Needs the site on 8765.
//   CHROME=/opt/pw-browsers/chromium NODE_PATH=qa/browser/node_modules node qa/hairline/solid.e2e.mjs
// Env: SITE_URL, CHROME, SHOTS (a folder: solid_3x.png, solid_hero_4_facings_6x.png and others are written there).
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { existsSync, mkdirSync } from 'node:fs';
import { paletteFor } from '../../public/hairline/engine/core/config.js';

const require = createRequire(new URL('../browser/', import.meta.url));
const { chromium } = require('playwright');
const SITE = process.env.SITE_URL || 'http://127.0.0.1:8765';
const SHOTS = process.env.SHOTS || '';
if (SHOTS) mkdirSync(SHOTS, { recursive: true });
const exe = process.env.CHROME || (existsSync('/usr/bin/google-chrome') ? '/usr/bin/google-chrome' : undefined);

let n = 0;
const ok = (m) => { n++; console.log('ok', m); };
const errors = [];
const browser = await chromium.launch({ executablePath: exe, args: ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
async function open(quality = 'high', scale = 3) {
  const page = await browser.newPage({ viewport: { width: 480 * scale, height: 270 * scale } });
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  await page.goto(`${SITE}/hairline/?test&scale=${scale}&view=solid&quality=${quality}`);
  await page.waitForFunction(() => window.__hl);
  await page.evaluate(() => window.__hl.ready);
  return page;
}
const hexOf = (px, i) => '#' + [px[i], px[i + 1], px[i + 2]].map((v) => v.toString(16).padStart(2, '0')).join('');
const lum = (c) => parseInt(c.slice(1, 3), 16) * 0.3 + parseInt(c.slice(3, 5), 16) * 0.59 + parseInt(c.slice(5, 7), 16) * 0.11;
const allowed = new Set(paletteFor('B1'));
const BACK = ['#0c1c26', '#12303a', '#1a4350', '#1f5a66'];
// A frame after a script of steps: pixels, state, and helpers on them.
async function grab(page, script = [], reset = false) {
  const got = await page.evaluate(({ script, reset }) => {
    if (reset) window.__hl.goto('solid');
    for (const s of script) window.__hl.step(s[0], s[1] || {});
    window.__hl.frame();
    return { px: Array.from(window.__hl.pixels(0, 0, 480, 270)), s: window.__hl.state() };
  }, { script, reset });
  const px = got.px, cam = got.s.camera, h = got.s.hero;
  const at = (x, y) => (x < 0 || y < 0 || x >= 480 || y >= 270 ? 'out' : hexOf(px, (y * 480 + x) * 4));
  const scr = (x, y, z) => [Math.round(x - z - Math.round(cam.x)), Math.round((x + z) / 2 + y - Math.round(cam.y))];
  const feet = scr(h.x, h.y + 12, h.z);
  const count = (x0, y0, x1, y1) => { const m = new Map(); for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) m.set(at(x, y), (m.get(at(x, y)) || 0) + 1); return m; };
  return { px, at, scr, feet, hero: h, cam, count, all: () => count(0, 0, 479, 269) };
}
async function clip(page, name, x, y, w, h, scale) {
  if (!SHOTS) return;
  const bb = await page.locator('#screen').boundingBox();
  x = Math.max(0, Math.min(480 - w, x)); y = Math.max(0, Math.min(270 - h, y));
  await page.screenshot({ path: `${SHOTS}/${name}`, clip: { x: bb.x + x * scale, y: bb.y + y * scale, width: w * scale, height: h * scale } });
}

// 1. The hero: three-quarter, facing the camera at spawn, four facings.
{
  const page = await open('high', 6);
  const moves = [['spawn', []], ['right', [[14, { right: true }], [20]]], ['down', [[14, { down: true }], [20]]], ['left', [[14, { left: true }], [20]]], ['up', [[14, { up: true }], [20]]]];
  for (const [name, script] of moves) {
    const f = await grab(page, [[5], ...script], true);
    const [fx, fy] = f.feet;
    const c = f.count(fx - 14, fy - 42, fx + 14, fy + 2);
    console.log(name, f.hero.facing, [...c].sort((a,b)=>b[1]-a[1]).map(e=>e.join(':')).join(' '));
    for (let y = fy - 42; y <= fy + 3; y++) { let row=''; for (let x = fx - 16; x <= fx + 16; x++) { const k=f.at(x,y); row += k==='#3a1d10'?'#':k==='#fff3c8'?'T':k==='#f2e6d0'?'L':k==='#e8ffff'?'V':k==='#5ff3ff'?'v':k==='#ffb23d'?'A':k==='#ffd36b'?'a':k==='#c9b79a'?'.':k==='#ffd08a'?',':'o'; } console.log(String(y-fy).padStart(4), row); }
  }
  const r = await grab(page, [[5], [8, { right: true, roll: true }]], true);
  { const [fx,fy]=r.feet; for (let y = fy - 42; y <= fy + 3; y++) { let row=''; for (let x = fx - 16; x <= fx + 16; x++) { const k=r.at(x,y); row += k==='#3a1d10'?'#':k==='#fff3c8'?'T':k==='#f2e6d0'?'L':k==='#e8ffff'?'V':k==='#5ff3ff'?'v':k==='#c9b79a'?'.':k==='#ffd08a'?',':'o'; } console.log(String(y-fy).padStart(4), row); } }
  await page.close();
}
await browser.close();
