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
  const page = await open('high', 3);
  const f = await grab(page, [[45]]);
  const S = (k) => ({'#c9b79a':'.','#ffd08a':',','#f2e6d0':'G','#4a555c':'s','#3a1d10':'#','#0c1c26':'0','#12303a':'1','#1a4350':'2','#1f5a66':'3','#ffb23d':'A','#ffd36b':'a','#f2a24a':'c','#d9772c':'d','#bff8ff':'W','#5ff3ff':'v','#3fe0ff':'w','#2b7b86':'t','#2b2536':'n','#433c50':'N','#6e5f52':'b'}[k] || 'o');
  const line = (x0, z0, x1, z1, y=0) => { let s=''; const n=Math.max(Math.abs(x1-x0),Math.abs(z1-z0)); for (let i=0;i<=n;i++){ const [sx,sy]=f.scr(x0+(x1-x0)*i/n, y, z0+(z1-z0)*i/n); s+=S(f.at(sx,sy)); } return s; };
  console.log('cam', f.cam, 'hero', f.hero.x, f.hero.z);
  console.log('x0 z-40..60 ', line(0,-40,0,60));
  console.log('x-27 z-40..40', line(-27,-40,-27,40));
  console.log('x-14 z-40..60', line(-14,-40,-14,60));
  console.log('x20 z-40..60', line(20,-40,20,60));
  console.log('z-10 x-46..46', line(-46,-10,46,-10));
  console.log('x0 z60..216', line(0,60,0,216));
  console.log('x-30 z60..216', line(-30,60,-30,216));
  console.log('x30 z60..216', line(30,60,30,216));
  console.log('col x=3  ', Array.from({length:270},(_, y)=>S(f.at(3,y))).join(''));
  console.log('col x=4  ', Array.from({length:270},(_, y)=>S(f.at(4,y))).join(''));
  console.log('col x=476', Array.from({length:270},(_, y)=>S(f.at(476,y))).join(''));
  const [cx, cy] = f.scr(0, -78, -70);
  console.log('cap', f.at(cx,cy), f.at(cx-50,cy), f.at(cx-20,cy), f.at(cx+50, cy));
  console.log('cap row', Array.from({length:160},(_, i)=>S(f.at(cx-80+i,cy))).join(''));
  console.log('col cx-30', Array.from({length:110},(_, i)=>S(f.at(cx-30,cy+20+i))).join(''));
  console.log('col cx+40', Array.from({length:110},(_, i)=>S(f.at(cx+40,cy+20+i))).join(''));
  // slab side: column under the deck edge on the long side and the end
  for (const [x,z] of [[48,100],[48,130],[48,150],[0,220],[-20,220]]) { const [sx,sy]=f.scr(x,0,z); console.log('side', x, z, Array.from({length:30},(_, i)=>f.at(sx,sy-3+i)).join(' ')); }
  { const [sx,sy]=f.scr(48,10,60); console.log('side row y10 z60..200', line(48,60,48,200,10)); }
  await page.close();
}
await browser.close();
