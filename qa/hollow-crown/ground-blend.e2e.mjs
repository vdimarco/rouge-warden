// Browser check for the ground blend across cell edges and the plain unknown fog (2026-12-14, the
// "too pixel" follow-up; openspec design.md "Ground blend").
// Run (site served on 8765): NODE_PATH=/opt/node22/lib/node_modules node qa/hollow-crown/ground-blend.e2e.mjs
// Env: SITE_URL (default http://127.0.0.1:8765), SHOTS (folder for screenshots; none when unset).
// Method: a live bot match, seed 3, Medium graphics, fine pixels, 1280x720, night.
// 1. Edges: fog, shadows and lights off (the critic's set-up). On the G-buffer of 3 lane spots, every pair of
//    neighbouring ground pixels (object id 1) with different material bytes is an edge step. A cell edge
//    drawn as a tile stair gives long straight runs of such steps along a row or a column. Gate: at most
//    STRAIGHT % of the edge steps lie in straight runs of RUN texels or more.
// 2. Unknown fog: fog on, the camera over the enemy's far side, which the player has never seen. Gate: the
//    two most common colors (the dark floor and the mist patches) cover at least FLAT % of the ground pixels
//    in the final frame (the ground keeps no cell pattern under unknown fog).
// Measured 2026-12-14: before the blend 66 to 88% straight and a top-2 fog share of 53 to 54%; after 0.1 to
// 2.4% and 85 to 98%.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const SITE = process.env.SITE_URL || 'http://127.0.0.1:8765';
const SHOTS = process.env.SHOTS || null;
const RUN = 10, STRAIGHT = Number(process.env.STRAIGHT || 25), FLAT = Number(process.env.FLAT || 75);
const EDGE_SPOTS = [['lane', 40, 88], ['causeway', 9, 60], ['crownscar-base', 28, 100]];
const FOG_SPOTS = [['far-north', 70, 50], ['far-east', 100, 40]];

let passed = 0, failed = 0;
async function check(name, fn) {
  try { const m = await fn(); passed++; console.log('ok   ' + name + (m ? '\n     ' + m : '')); } catch (e) { failed++; console.log('FAIL ' + name + '\n     ' + e.message); }
}

const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const errors = [];
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
page.on('pageerror', (e) => errors.push(e.message));
await page.goto(SITE + '/hollow-crown/?test&quality=medium&seed=3&pixels=fine');
await page.waitForFunction(() => window.__hc, null, { timeout: 60000 });
await page.evaluate(async () => { await window.__hc.ready; });
await page.evaluate(() => window.__hc.start({ side: 'emberhold', hero: 'sela', bot: true, lock: false, seed: 3 }));
await page.evaluate(() => { const hc = window.__hc; hc.step(300); hc.command({ type: 'center', on: false }); hc.setMood('night'); hc.step(30); });

async function shot(name) {
  if (!SHOTS) return;
  fs.mkdirSync(SHOTS, { recursive: true });
  await page.screenshot({ path: path.join(SHOTS, `ground-blend-${name}.png`) });
}

// Edge steps between ground pixels with different materials, and the share in straight runs of RUN or more.
const edges = [];
await page.evaluate(() => window.__hc.debug({ fog: false, shadows: false, lights: false }));
for (const [name, x, z] of EDGE_SPOTS) {
  const r = await page.evaluate(([x, z, RUN]) => {
    const hc = window.__hc;
    hc.camera(x, z); hc.step(1); hc.render();
    const f = hc.readPass('id'), d = f.data, W = f.w, H = f.h;
    const ground = (i) => d[i * 4 + 3] === 1, mat = (i) => d[i * 4 + 2];
    // v[y][x]: step between (x, y) and (x + 1, y); h[y][x]: between (x, y) and (x, y + 1).
    const v = new Uint8Array(W * H), h = new Uint8Array(W * H);
    let steps = 0;
    for (let y = 1; y < H - 2; y++) for (let x2 = 1; x2 < W - 2; x2++) {
      const i = y * W + x2;
      if (!ground(i)) continue;
      if (ground(i + 1) && mat(i + 1) !== mat(i)) { v[i] = 1; steps++; }
      if (ground(i + W) && mat(i + W) !== mat(i)) { h[i] = 1; steps++; }
    }
    let straight = 0;
    for (let x2 = 0; x2 < W; x2++) for (let y = 0; y < H;) { // vertical runs of v
      if (!v[y * W + x2]) { y++; continue; }
      let n = 0; while (y < H && v[y * W + x2]) { n++; y++; }
      if (n >= RUN) straight += n;
    }
    for (let y = 0; y < H; y++) for (let x2 = 0; x2 < W;) { // horizontal runs of h
      if (!h[y * W + x2]) { x2++; continue; }
      let n = 0; while (x2 < W && h[y * W + x2]) { n++; x2++; }
      if (n >= RUN) straight += n;
    }
    return { steps, straight, share: steps ? 100 * straight / steps : 0, w: W, h: H };
  }, [x, z, RUN]);
  edges.push({ name, ...r });
  await shot(`edges-${name}`);
}
await page.evaluate(() => window.__hc.debug({ fog: true, shadows: true, lights: true }));

// Unknown fog: colors of the ground pixels in the final frame.
const fogs = [];
for (const [name, x, z] of FOG_SPOTS) {
  const r = await page.evaluate(([x, z]) => {
    const hc = window.__hc;
    hc.camera(x, z); hc.step(1); hc.render();
    const id = hc.readPass('id').data, f = hc.readLowRes(), d = f.data, counts = new Map();
    let n = 0;
    for (let y = 1; y < f.h - 2; y++) for (let x2 = 1; x2 < f.w - 2; x2++) {
      const i = y * f.w + x2;
      if (id[i * 4 + 3] !== 1) continue; // both reads are rows of the low-res target in the same order
      const k = (d[i * 4] << 16) | (d[i * 4 + 1] << 8) | d[i * 4 + 2];
      counts.set(k, (counts.get(k) || 0) + 1); n++;
    }
    const v = [...counts.values()].sort((a, b) => b - a), top = (v[0] || 0) + (v[1] || 0);
    return { n, colors: counts.size, top: n ? 100 * top / n : 0 };
  }, [x, z]);
  fogs.push({ name, ...r });
  await shot(`fog-${name}`);
}

for (const r of edges) console.log(`     ${r.name}: ${r.steps} edge steps, ${r.share.toFixed(1)}% in straight runs of ${RUN}+ texels (${r.w}x${r.h})`);
for (const r of fogs) console.log(`     ${r.name}: ${r.n} ground px, ${r.colors} colors, top 2 colors ${r.top.toFixed(1)}%`);

await check(`ground edges: at most ${STRAIGHT}% of edge steps in straight runs of ${RUN}+ texels`, async () => {
  for (const r of edges) {
    assert.ok(r.steps > 100, `${r.name}: only ${r.steps} edge steps (no material edge in view)`);
    assert.ok(r.share <= STRAIGHT, `${r.name}: ${r.share.toFixed(1)}% straight`);
  }
});
await check(`unknown fog: two colors cover at least ${FLAT}% of the ground`, async () => {
  for (const r of fogs) {
    assert.ok(r.n > 5000, `${r.name}: only ${r.n} ground px`);
    assert.ok(r.top >= FLAT, `${r.name}: top 2 colors ${r.top.toFixed(1)}% (${r.colors} colors)`);
  }
});
await check('no page errors', async () => { assert.deepEqual(errors, []); });

console.log(`\n${passed} passed, ${failed} failed`);
await browser.close();
process.exit(failed ? 1 : 0);
