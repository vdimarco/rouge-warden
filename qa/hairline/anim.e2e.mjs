// Anim browser check: draw every rig through the real renderer (strict palette, test mode).
// Run (server on 8765): NODE_PATH=qa/browser/node_modules node qa/hairline/anim.e2e.mjs
// Env: SITE_URL, CHROME (Chrome binary), SHOTS=<dir> to keep PNG pictures.
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { RIG_IDS, getRigData } from '../../public/hairline/engine/anim/index.js';

const require = createRequire(new URL('../browser/', import.meta.url));
const { chromium } = require('playwright');
const SITE = process.env.SITE_URL || 'http://127.0.0.1:8765';
const exe = process.env.CHROME || (existsSync('/usr/bin/google-chrome') ? '/usr/bin/google-chrome' : undefined);
const SHOTS = process.env.SHOTS;
if (SHOTS) mkdirSync(SHOTS, { recursive: true });

const browser = await chromium.launch({ executablePath: exe, args: ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const errors = [];
let n = 0;

const PAL = { hero_side: 'B1', hero_top: 'B1', hero_3d: 'B3', killer_particle: 'B1', via_void: 'B1', seu_strike: 'B2', hot_carrier: 'B3', latchup: 'B3' };
const CASES = [
  ['hero_side', 'idle', 0.3, 4], ['hero_side', 'run', 0.5, 4], ['hero_side', 'attack1', 0.2, 4], ['hero_top', 'walk', 0.3, 5], ['hero_3d', 'walk', 0.3, 4],
  ['killer_particle', 'windup', 0.3, 6], ['via_void', 'windup', 0.3, 3], ['seu_strike', 'telegraph', 0.4, 4], ['hot_carrier', 'fly', 0.3, 6], ['latchup', 'idle', 0.3, 1],
];

for (const [rig, clip, t, zoom] of CASES) {
  const page = await browser.newPage({ viewport: { width: 480, height: 270 } });
  page.on('pageerror', (e) => errors.push(rig + ': ' + e.message));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(rig + ': ' + m.text()); });
  await page.goto(`${SITE}/hairline/engine/anim/selftest.html?test&rig=${rig}&clip=${clip}&t=${t}&zoom=${zoom}&palette=${PAL[rig]}`);
  await page.evaluate(() => window.__anim.ready);
  const px = await page.evaluate(() => Array.from(window.__anim.renderer.readPixels(0, 0, 480, 270)));
  const seen = new Set();
  for (let i = 0; i < px.length; i += 4) seen.add((px[i] << 16) | (px[i + 1] << 8) | px[i + 2]);
  assert.ok(seen.size >= 6, rig + ' draws more than a flat colour: ' + seen.size + ' colours');
  // Only palette colours may appear.
  const { paletteFor, hexToRgb } = await import('../../public/hairline/engine/core/config.js');
  const allowed = new Set(paletteFor(PAL[rig]).map((h) => { const [r, g, b] = hexToRgb(h); return (r << 16) | (g << 8) | b; }));
  for (const c of seen) assert.ok(allowed.has(c), rig + ' colour #' + c.toString(16).padStart(6, '0') + ' is not in palette ' + PAL[rig]);
  if (SHOTS) {
    const png = await page.evaluate(() => document.getElementById('c').toDataURL('image/png').split(',')[1]);
    writeFileSync(`${SHOTS}/${rig}-${clip}.png`, Buffer.from(png, 'base64'));
  }
  n++; console.log('ok', rig, clip, seen.size + ' colours');
  await page.close();
}
void RIG_IDS; void getRigData;
await browser.close();
assert.deepEqual(errors, [], 'page errors: ' + errors.join('; '));
console.log('\nanim e2e: ' + n + ' passed');
