// Style checks of the game frame (package GI), headless Chromium with SwiftShader, 1280x720 High.
// Run (site served on 8765): node qa/hollow-crown/style.e2e.mjs
// Env: SITE_URL (default http://127.0.0.1:8765), SHOTS=<dir> (default games/hollow-crown/log/shots/gi),
// SCENES=<comma list> (default the three map scenes; the testbeds can be named too), PIXELS=<pixel size>
// (default fine, the game's default since 2026-12-13; medium is the classic grid).
// Scenes: the testbeds lane-dusk, clash-night and day, and the same framings on the real map with the G2
// models (match-lane-dusk, match-clash-night, match-day; game/view/map-scenes.js).
// Per scene, measured on the low-res buffer at the default zoom:
//  1. Hero height 21 to 32 px, creep height 16 to 18 px (D4, R4 P4A): the tallest run of a unit's object id in the id
//     pass, median over the units fully on screen (units cut by the frame edge are skipped). Heights are in base
//     px (engine/render/size.js): low-res px over the detail (2 on fine at 1280x720), so the size on screen is checked.
//  2. Unit outline 100%: every silhouette pixel of a unit carries the unit outline flag (edges pass).
//  3. At most 48 colors in the final low-res frame of the world art. Since the playtest follow-up the world UI
//     (bars, hit numbers, name plates) draws after the composite in its own UI colours, on top of the art, so the
//     count reads the same frame with the world UI off (debug bars false); the note gives the count with it too.
//  4. Light pools of 3 or 4 rings: rays from each light's ground point over ground pixels (object id 1),
//     colors counted in runs of 2 px or more until the frame matches the lights-off frame (the method of
//     light.e2e check 8); the median ray has 3 or 4 shades.
//  5. A screenshot of each scene beside its locked reference (A-01, B-05, C-01) is saved.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const SITE = process.env.SITE_URL || 'http://127.0.0.1:8765';
const SHOTS = process.env.SHOTS || path.join(ROOT, 'games/hollow-crown/log/shots/gi');
const REFS = path.join(ROOT, 'games/hollow-crown/refs/locked/style');
const ARGS = ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'];
const REF = { 'lane-dusk': 'A-01-battlefield.webp', 'clash-night': 'B-05-creep-clash.webp', day: 'C-01-battlefield.webp' };
const ALL = ['match-lane-dusk', 'match-clash-night', 'match-day']; // testbeds by SCENES=lane-dusk,clash-night,day
const SCENES = process.env.SCENES ? process.env.SCENES.split(',') : ALL;
const PIXELS = process.env.PIXELS || 'fine';
const HERO = [21, 32], CREEP = [16, 18], UNIT_ID0 = 140, UNIT_IDS = 116;

let passed = 0, failed = 0;
async function check(name, fn) {
  try { const note = await fn(); passed++; console.log('ok   ' + name + (note ? '\n     ' + note : '')); }
  catch (e) { failed++; console.log('FAIL ' + name + '\n     ' + (e && e.message)); }
}
const assert = (ok, msg) => { if (!ok) throw new Error(msg); };
const median = (a) => { const s = a.slice().sort((p, q) => p - q); return s.length ? s[Math.floor(s.length / 2)] : NaN; };

const { chromium } = require('playwright');
const browser = await chromium.launch({ args: ARGS });
fs.mkdirSync(SHOTS, { recursive: true });
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
const errors = [];
page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
await page.goto(`${SITE}/hollow-crown/?test&quality=high&pixels=${PIXELS}`);
await page.waitForFunction(() => window.__hc, null, { timeout: 60000 });
await page.evaluate(() => window.__hc.ready);

// One frame of a scene with every buffer the checks need (rows top-down).
async function grab(name) {
  return page.evaluate((name) => {
    const hc = window.__hc;
    hc.debug({ palette: true, outlines: true, glow: true, shadows: true, lights: true, fog: true, dither: true, pass: null, hud: false });
    hc.scene(name); hc.step(45);
    // Uint8Array: five plain arrays of a 962x542 frame ('high' pixels) crashed the page's reply.
    const flip = (r) => { const w = r.w, h = r.h, out = new Uint8Array(w * h * 4); for (let y = 0; y < h; y++) for (let x = 0; x < w * 4; x++) out[y * w * 4 + x] = r.data[(h - 1 - y) * w * 4 + x]; return out; };
    const fin = hc.readLowRes(), nor = hc.readPass('normal'), edg = hc.readPass('edges');
    const lights = hc.lights();
    hc.debug({ lights: false }); hc.render();
    const off = hc.readLowRes();
    hc.debug({ lights: true, bars: false }); hc.render();
    const art = hc.readLowRes();
    hc.debug({ bars: true }); hc.render();
    const units = hc.state().units.map((u, k) => ({ i: u.id, kind: u.kind }));
    return { w: fin.w, h: fin.h, fin: flip(fin), art: flip(art), off: flip(off), nor: flip(nor), edg: flip(edg), lights, units, detail: hc.cameraInfo().detail || 1 };
  }, name);
}

function measure(g) {
  const { w, h } = g;
  const idAt = (x, y) => g.nor[(y * w + x) * 4 + 3];
  // 1. heights per unit id
  const box = new Map();
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const id = idAt(x, y);
    if (id < UNIT_ID0) continue;
    let b = box.get(id);
    if (!b) box.set(id, b = { x0: x, x1: x, y0: y, y1: y });
    b.x0 = Math.min(b.x0, x); b.x1 = Math.max(b.x1, x); b.y0 = Math.min(b.y0, y); b.y1 = Math.max(b.y1, y);
  }
  const heights = { hero: [], creep: [] };
  const kindOfId = new Map();
  for (const u of g.units) kindOfId.set(UNIT_ID0 + (u.i % UNIT_IDS), u.kind);
  for (const [id, b] of box) {
    if (b.x0 <= 1 || b.y0 <= 1 || b.x1 >= w - 2 || b.y1 >= h - 2) continue;
    const k = kindOfId.get(id);
    const bh = Math.round((b.y1 - b.y0 + 1) / (g.detail || 1)); // base px
    if (k === 'hero') heights.hero.push(bh);
    else if (k === 'creep' || k === 'caster') heights.creep.push(bh);
  }
  // 2. outlines on unit silhouettes
  let sil = 0, flagged = 0;
  for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) {
    const id = idAt(x, y);
    if (id < UNIT_ID0) continue;
    if (idAt(x + 1, y) === id && idAt(x - 1, y) === id && idAt(x, y + 1) === id && idAt(x, y - 1) === id) continue;
    sil++;
    const e = g.edg[(y * w + x) * 4];
    if (e > 100 && e < 160) flagged++;
  }
  // 3. colors
  const cols = new Set(), withUI = new Set();
  for (let i = 0; i < w * h; i++) cols.add((g.art[i * 4] << 16) | (g.art[i * 4 + 1] << 8) | g.art[i * 4 + 2]);
  for (let i = 0; i < w * h; i++) withUI.add((g.fin[i * 4] << 16) | (g.fin[i * 4 + 1] << 8) | g.fin[i * 4 + 2]);
  // 4. pool rings
  const col = (b, x, y) => (b[(y * w + x) * 4] << 16) | (b[(y * w + x) * 4 + 1] << 8) | b[(y * w + x) * 4 + 2];
  const shades = [];
  for (const l of g.lights) {
    const [sx, sy] = l.at.map(Math.round);
    if (!(sx > 20 && sx < w - 20 && sy > 20 && sy < h - 20)) continue;
    for (let ang = 0; ang < 360; ang += 30) {
      const du = Math.cos(ang * Math.PI / 180), dv = Math.sin(ang * Math.PI / 180);
      const seq = [];
      let same = 0, lit = 0;
      for (let k = 3; k < 70; k++) {
        const x = Math.round(sx + du * k), y = Math.round(sy + dv * k);
        if (x < 0 || y < 0 || x >= w || y >= h) break;
        if (idAt(x, y) !== 1 || g.edg[(y * w + x) * 4] > 0) { seq.push(null); continue; }
        const c = col(g.fin, x, y), unlit = c === col(g.off, x, y);
        same = unlit ? same + 1 : 0;
        if (same >= 4) break;
        seq.push(unlit ? null : c);
        if (!unlit) lit++;
      }
      if (lit < 6) continue;
      const runs = new Set();
      for (let i = 0; i < seq.length;) { let j = i; while (j < seq.length && seq[j] === seq[i]) j++; if (seq[i] !== null && j - i >= 2) runs.add(seq[i]); i = j; }
      shades.push(runs.size);
    }
  }
  return { heights, sil, flagged, colors: cols.size, colorsUI: withUI.size, shades };
}

// Our frame beside the locked reference, both 720 px tall.
async function sideBySide(name, shot) {
  const base = name.replace(/^match-/, '');
  const ref = REF[base];
  if (!ref) return null;
  const p = await browser.newPage({ viewport: { width: 2560, height: 720 } });
  const b64 = (f) => fs.readFileSync(f).toString('base64');
  await p.setContent(`<body style="margin:0;background:#000;display:flex"><img src="data:image/png;base64,${b64(shot)}" style="height:720px"><img src="data:image/webp;base64,${b64(path.join(REFS, ref))}" style="height:720px"></body>`);
  await p.waitForTimeout(200);
  const out = path.join(SHOTS, `compare-${name}-vs-${ref.replace('.webp', '')}.jpg`);
  await p.screenshot({ path: out, type: 'jpeg', quality: 85 });
  await p.close();
  return path.basename(out);
}

for (const name of SCENES) {
  let g = null, m = null;
  await check(`${name}: frame`, async () => {
    g = await grab(name);
    m = measure(g);
    const shot = path.join(SHOTS, `style-${name}-1280x720.png`);
    await page.screenshot({ path: shot });
    const cmp = await sideBySide(name, shot);
    return `${g.units.length} units, ${g.lights.length} lights; saved ${path.basename(shot)}${cmp ? ', ' + cmp : ''}`;
  });
  if (!m) continue;
  await check(`${name}: hero height ${HERO.join(' to ')} px, creep height ${CREEP.join(' to ')} px`, async () => {
    const hh = median(m.heights.hero), ch = median(m.heights.creep);
    const note = `heroes ${JSON.stringify(m.heights.hero)} (median ${hh}), creeps ${JSON.stringify(m.heights.creep)} (median ${ch})`;
    assert(m.heights.hero.length > 0 && m.heights.creep.length > 0, 'no heroes or creeps fully on screen: ' + note);
    assert(hh >= HERO[0] && hh <= HERO[1], 'hero ' + note);
    assert(ch >= CREEP[0] && ch <= CREEP[1], 'creep ' + note);
    return note;
  });
  await check(`${name}: unit outline 100%`, async () => {
    assert(m.sil > 20, `only ${m.sil} silhouette pixels`);
    assert(m.flagged === m.sil, `outline flag on ${m.flagged}/${m.sil} silhouette pixels`);
    return `${m.flagged}/${m.sil} silhouette pixels outlined`;
  });
  await check(`${name}: at most 48 colors`, async () => {
    assert(m.colors <= 48, `${m.colors} colors`);
    return `${m.colors} colors (${m.colorsUI} with the world UI on top)`;
  });
  await check(`${name}: light pools of 3 or 4 rings`, async () => {
    const md = median(m.shades), good = m.shades.filter((n) => n >= 3 && n <= 4).length / (m.shades.length || 1);
    const hist = {}; for (const n of m.shades) hist[n] = (hist[n] || 0) + 1;
    const note = `rays ${m.shades.length}, median ${md}, 3 or 4 on ${(good * 100).toFixed(0)}%, shades per ray ${JSON.stringify(hist)}`;
    assert(m.shades.length >= 10, 'too few lit rays: ' + note);
    assert(md >= 3 && md <= 4, note);
    return note;
  });
}
await check('no console errors', async () => { assert(errors.length === 0, errors.slice(0, 3).join(' | ')); });

await browser.close();
console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
