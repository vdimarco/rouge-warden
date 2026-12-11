#!/usr/bin/env node
// The world at the map edge, roads, lamps and trees (R4 P4F: M-VOID, M-SURFACES, M-LAMPS, M-TREES).
// Run with the site served: NODE_PATH=/opt/node22/lib/node_modules SITE_URL=http://127.0.0.1:8765 node qa/hollow-crown/world.e2e.mjs
// Env: SITE_URL, SHOTS=<dir> keeps the pictures, ONLY=void,planks,lamps,draws runs a part, BASELINE=1 prints
// the numbers only (no gates; used to record the draw counts before the change).
// Checks (ROADMAP P4F done-when):
//   void   a match at 1280x720 and 844x390 (touch), the camera follows the hero (the centred-camera rule):
//          at both spawns and six side-lane spots, at most 3% of the low-res pixels are void: within 10% of
//          #0b0e24 (each channel within 26) in a flat 5 x 5 block (1 px outlines and dark texture are ink
//          too, so single ink pixels do not count), and at most 3% have no geometry (object id 0 in the
//          normal pass). Fog of war is off for the gate (unexplored fog is drawn in the same ink); the
//          share with fog on and the plain ink share are printed. Day mood.
//   planks the plank road and the plank bridge in the Reedmarch by day (map viewer): the pixels of the
//          prop (object id in the normal pass) show at least 4 colors of at least 2% each and no color
//          above 60%.
//   lamps  at most 85 lamp holders on the map (lamp-post props). At night every lamp head in frame shows a
//          core of 1 to 4 near-white px (1 to 2 px across), inside its own lamp's pixels.
//   draws  4 to 6 pine variants; draw calls on a 16-tile grid of free-camera spots at dusk stay within
//          +10% of the numbers before the change (BASE_DRAWS, mean and worst).
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const SITE = process.env.SITE_URL || 'http://127.0.0.1:8765';
const SHOTS = process.env.SHOTS || null;
const ONLY = process.env.ONLY ? process.env.ONLY.split(',') : null;
const BASELINE = !!process.env.BASELINE;
const run = (k) => !ONLY || ONLY.includes(k);
if (SHOTS) fs.mkdirSync(SHOTS, { recursive: true });

// Draw calls before P4F (BASELINE=1 at commit 9441e1fb, quality low, dusk, 64 spots): mean and worst.
export const BASE_DRAWS = { mean: 26.0, worst: 31 };
export const VOID_MAX = 3, LAMP_MAX = 85, PLANK_COLORS = 4, PLANK_TOP = 60;
const SPOTS = [['spawn-0', null, null], ['spawn-1', 124, 4], ['top-west', 9, 50], ['top-corner', 13, 13], ['top-north', 50, 9],
  ['bot-east', 119, 78], ['bot-corner', 115, 115], ['bot-south', 78, 119]];
const SIZES = [[1280, 720], [844, 390]];

let failed = 0, passed = 0;
const check = (ok, msg) => { console.log(`${ok ? 'ok  ' : 'FAIL'} ${msg}`); if (BASELINE) return; if (ok) passed++; else failed++; };
const errors = [];
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });

async function game(w, h) {
  const touch = w < 1000;
  const page = await browser.newPage({ viewport: { width: w, height: h }, hasTouch: touch, isMobile: touch });
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(`${SITE}/hollow-crown/?test&quality=low&seed=3`);
  await page.waitForFunction(() => window.__hc, null, { timeout: 90000 });
  await page.evaluate(async () => { await window.__hc.ready; });
  return page;
}

// ---------- void ----------
if (run('void')) {
  const rows = [];
  for (const [w, h] of SIZES) {
    const page = await game(w, h);
    await page.evaluate(() => { const hc = window.__hc; hc.start({ side: 'emberhold', hero: 'sela', bot: false, lock: false, seed: 3 }); hc.step(30); hc.setMood('day'); hc.step(2); });
    for (const [name, x, z] of SPOTS) {
      const r = await page.evaluate(([x, z]) => {
        const hc = window.__hc, app = window.__hcApp, m = app.match, wd = m.ctx.world, i = wd.idx(m.player.id);
        if (x != null) { wd.f.x[i] = x; wd.f.z[i] = z; if (wd.f.px) { wd.f.px[i] = x; wd.f.pz[i] = z; } }
        hc.command({ type: 'center', on: true });
        const share = () => {
          const f = hc.readLowRes(), d = f.data, nor = hc.readPass('normal').data, W = f.w, H = f.h;
          const ink = new Uint8Array(W * H);
          for (let k = 0; k < W * H; k++) ink[k] = Math.abs(d[k * 4] - 11) <= 26 && Math.abs(d[k * 4 + 1] - 14) <= 26 && Math.abs(d[k * 4 + 2] - 36) <= 26 ? 1 : 0;
          let v = 0, any = 0, empty = 0;
          // The 1-texel margin is not shown.
          for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++) {
            const k = y * W + x;
            if (nor[k * 4 + 3] === 0) empty++;
            if (!ink[k]) continue;
            any++;
            let flat = true;
            for (let dy = -2; dy <= 2 && flat; dy++) for (let dx = -2; dx <= 2; dx++) { const yy = Math.min(H - 1, Math.max(0, y + dy)), xx = Math.min(W - 1, Math.max(0, x + dx)); if (!ink[yy * W + xx]) { flat = false; break; } }
            if (flat) v++;
          }
          const n = (W - 2) * (H - 2);
          return { v: (100 * v) / n, any: (100 * any) / n, empty: (100 * empty) / n };
        };
        hc.debug({ fog: false }); hc.step(4); hc.render();
        const off = share();
        hc.debug({ fog: true }); hc.render();
        const on = share();
        const c = app.camera.info();
        return { off, on, cam: [c.x, c.z], hero: [wd.f.x[i], wd.f.z[i]] };
      }, [x, z]);
      rows.push({ size: `${w}x${h}`, name, ...r });
      console.log(`  ${w}x${h} ${name.padEnd(10)} hero ${r.hero.map((v) => v.toFixed(1)).join(',')} camera ${r.cam.map((v) => v.toFixed(1)).join(',')}: void ${r.off.v.toFixed(2)}% (fog on ${r.on.v.toFixed(1)}%), no geometry ${r.off.empty.toFixed(2)}%, any ink ${r.off.any.toFixed(1)}%`);
      if (SHOTS) { await page.evaluate(() => { window.__hc.debug({ fog: false }); window.__hc.render(); }); await page.screenshot({ path: path.join(SHOTS, `void-${w}-${name}.png`) }); await page.evaluate(() => window.__hc.debug({ fog: true })); }
    }
    await page.close();
  }
  const worst = rows.reduce((a, b) => (b.off.v > a.off.v ? b : a)), worstE = rows.reduce((a, b) => (b.off.empty > a.off.empty ? b : a));
  check(worst.off.v <= VOID_MAX, `void at most ${VOID_MAX}% at the spawns and side lanes, 1280x720 and 844x390 (worst ${worst.off.v.toFixed(2)}% ${worst.size} ${worst.name})`);
  check(worstE.off.empty <= VOID_MAX, `no geometry on at most ${VOID_MAX}% (worst ${worstE.off.empty.toFixed(2)}% ${worstE.size} ${worstE.name})`);
}

// ---------- map viewer: planks, lamps ----------
let mapPage = null;
async function viewer() {
  if (mapPage) return mapPage;
  mapPage = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  mapPage.on('pageerror', (e) => errors.push(e.message));
  await mapPage.goto(SITE + '/hollow-crown/tools/map.html?test');
  await mapPage.waitForFunction(() => window.__map, null, { timeout: 60000 });
  await mapPage.evaluate(async () => { await window.__map.ready; });
  await mapPage.evaluate(() => window.__map.debug({ palette: true, outlines: true, glow: true, shadows: true, lights: true, fog: true, dither: true, pass: null }));
  return mapPage;
}

if (run('planks')) {
  const page = await viewer();
  // Reedmarch plank road pieces lie at (40..104, 119); the plank bridge at (112.5, 112.5).
  for (const [recipe, at, zoom] of [['plank-road', [72, 119], 0], ['plank-road', [56, 119], 1], ['plank-bridge', [112.5, 112.5], 0]]) {
    const r = await page.evaluate(({ recipe, at, zoom }) => {
      const m = window.__map;
      m.show('reedmarch', 'day', { at, zoom, isolate: false }); m.render(); m.render();
      const g = m.scene().props.find((p) => p.recipe === recipe);
      const f = m.readLowRes(), nor = m.readPass('normal'), count = new Map();
      let n = 0;
      for (let k = 0; k < f.w * f.h; k++) {
        if (nor.data[k * 4 + 3] !== g.objectId) continue;
        const c = (f.data[k * 4] << 16) | (f.data[k * 4 + 1] << 8) | f.data[k * 4 + 2];
        count.set(c, (count.get(c) || 0) + 1); n++;
      }
      return { n, colors: [...count.entries()].sort((a, b) => b[1] - a[1]).map(([c, k]) => ['#' + c.toString(16).padStart(6, '0'), k]) };
    }, { recipe, at, zoom });
    const big = r.colors.filter(([, k]) => k / r.n >= 0.02), top = r.n ? (100 * r.colors[0][1]) / r.n : 100;
    console.log(`  ${recipe} at ${at} zoom ${zoom}: ${r.n} px, ${r.colors.length} colors, ${big.length} of at least 2%: ${big.map(([c, k]) => `${c} ${((100 * k) / r.n).toFixed(0)}%`).join(' ')}`);
    if (SHOTS) await page.screenshot({ path: path.join(SHOTS, `planks-${recipe}-${at.join('-')}.png`) });
    check(r.n > 200 && big.length >= PLANK_COLORS && top <= PLANK_TOP, `${recipe} at ${at}: at least ${PLANK_COLORS} colors (${big.length}) and none above ${PLANK_TOP}% (top ${top.toFixed(0)}%)`);
  }
}

if (run('lamps')) {
  const page = await viewer();
  const total = await page.evaluate(() => { const g = window.__map.scene().props.find((p) => p.recipe === 'lamp-post'); return g ? g.instances.length : 0; });
  check(total <= LAMP_MAX, `at most ${LAMP_MAX} lamp holders on the map (${total})`);
  // Night views with lamps: the Crownfall avenue, the Causeway corner bridge, a Reedmarch tower, the Ashfern mouth.
  const views = [['crownfall', [64, 63.2]], ['old-causeway', [14, 18]], ['reedmarch', [44, 116]], ['old-causeway', [12, 30]], ['crownscar', [30, 98]]];
  let lamps = 0, good = 0;
  const bad = [];
  for (const [place, at] of views) {
    const r = await page.evaluate(({ place, at }) => {
      const m = window.__map;
      m.show(place, 'night', { at, zoom: 1, isolate: false }); m.render(); m.render();
      const sc = m.scene(), g = sc.props.find((p) => p.recipe === 'lamp-post');
      const f = m.readLowRes(), nor = m.readPass('normal'), out = [], w = f.w, h = f.h;
      for (const inst of g.instances) {
        const s = inst.xform[5], y = sc.heightAt(inst.at[0], inst.at[1]) + 1.78 * s;
        const q = m.project(inst.at[0], y, inst.at[1]), px = Math.round(q[0]), py = Math.round(q[1]);
        if (px < 4 || py < 4 || px >= w - 4 || py >= h - 4) continue;
        let own = 0, core = 0; const cols = {};
        for (let dy = -3; dy <= 3; dy++) for (let dx = -3; dx <= 3; dx++) {
          const k = ((h - 1 - (py + dy)) * w + px + dx) * 4; // rows are bottom-up, project gives y from the top
          if (nor.data[k + 3] !== g.objectId) continue;
          own++;
          const r = f.data[k], gg = f.data[k + 1], b = f.data[k + 2];
          if (r >= 230 && gg >= 150) core++; // the flame core: #fff1c9, or the bright amber (#ffb347, #e8a15a) it snaps to in some palettes
          const c = ((r << 16) | (gg << 8) | b).toString(16).padStart(6, '0'); cols[c] = (cols[c] || 0) + 1;
        }
        out.push({ at: inst.at, own, core, cols });
      }
      return out;
    }, { place, at });
    for (const l of r) {
      if (l.own < 4) continue; // hidden behind a tree or a roof
      lamps++;
      if (l.core >= 1 && l.core <= 4) good++; else bad.push(`${l.at.join(',')} core ${l.core}${process.env.DEBUG ? ' ' + JSON.stringify(l.cols) : ''}`);
    }
    if (SHOTS) await page.screenshot({ path: path.join(SHOTS, `lamps-${place}-${at.join('-')}.png`) });
  }
  console.log(`  ${lamps} lamps in frame, ${good} with a 1 to 4 px core${bad.length ? '; not: ' + bad.slice(0, 8).join(' | ') : ''}`);
  check(lamps >= 8 && good === lamps, `every lamp head in frame shows a 1 to 2 px core (${good}/${lamps})`);
}

if (run('draws')) {
  const page = await viewer();
  const pines = await page.evaluate(() => window.__map.scene().props.filter((g) => g.recipe === 'pine' || g.recipe.startsWith('pine-')).map((g) => [g.recipe, g.instances.length]));
  console.log(`  pine variants: ${pines.map(([r, n]) => `${r} ${n}`).join(', ')}`);
  check(pines.length >= 4 && pines.length <= 6, `4 to 6 pine variants (${pines.length})`);
  const gp = await game(1280, 720);
  const r = await gp.evaluate(() => {
    const hc = window.__hc;
    hc.debug({ palette: true, outlines: true, glow: true, shadows: true, lights: true, fog: true, dither: true, pass: null });
    hc.title(); hc.setMood('dusk');
    const out = [];
    for (let z = 8; z < 128; z += 16) for (let x = 8; x < 128; x += 16) { hc.camera(x, z); hc.render(); hc.render(); out.push({ x, z, draws: hc.stats().draws }); }
    return out;
  });
  await gp.close();
  const mean = r.reduce((s, q) => s + q.draws, 0) / r.length, worst = r.reduce((a, b) => (b.draws > a.draws ? b : a));
  console.log(`  draws on ${r.length} spots: mean ${mean.toFixed(1)}, worst ${worst.draws} at ${worst.x},${worst.z} (before: mean ${BASE_DRAWS.mean}, worst ${BASE_DRAWS.worst})`);
  check(mean <= BASE_DRAWS.mean * 1.1 && worst.draws <= Math.ceil(BASE_DRAWS.worst * 1.1), `draw calls within +10% (mean ${mean.toFixed(1)} <= ${(BASE_DRAWS.mean * 1.1).toFixed(1)}, worst ${worst.draws} <= ${Math.ceil(BASE_DRAWS.worst * 1.1)})`);
}

await browser.close();
check(errors.length === 0, `no page errors ${errors.slice(0, 3).join(' | ')}`);
console.log(`\n${passed} passed, ${failed} failed`);
if (failed) process.exitCode = 1;
