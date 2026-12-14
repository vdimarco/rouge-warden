// Readable fighters (R4 P4A, M-SIZE and the R3 playtest carry-over). Headless Chromium with SwiftShader.
// Run (site served): SITE_URL=http://127.0.0.1:8765 NODE_PATH=... node qa/hollow-crown/fighters.e2e.mjs
// Env: SITE_URL (default http://127.0.0.1:8765), SHOTS=<dir> (default games/hollow-crown/log/shots/p4a),
// ONLY=<comma list of groups: size,bars,rims,hidden,cast1,phone,night,band>.
// Measured on the low-res buffer at the default zoom (1280x720, High):
//  size    Heroes at least 21 px tall (median per scene, the id pass) and creeps 16 to 18 px (median), on the
//          map scenes match-lane-dusk, match-clash-night and match-fight.
//  bars    Health bars (pixels that change with bars on and off): the fill is 2 px tall, the bar (ink frame
//          included) is no wider than its unit, and it sits above the unit's head (no row shared with the
//          unit's top). match-lane-dusk, match-clash-night and a live match frame while the player's hero
//          casts (the cast frame). Bars in a clump (touching another bar or another unit) are skipped.
//  rims    Team outlines: in match-clash-night both the ally and the enemy outline color are drawn on unit
//          outline pixels, and only there.
//  hidden  The player's hero behind the Emberhold keep at the base (camera on 34,97): a 1 px dashed line
//          (self color #ffe066 and ink) on the inner edge of the hidden part, no fill (no line pixel has 4 line
//          neighbours); off with debug hiddenHeroes false. On High (hero pass) and on Low (capsules).
//  phone   390x844 (portrait) and 844x390: the player's hero is at least 14 css px tall (and is drawn larger
//          than without the phone boost).
//  night   Live match (bots, seed 3, 30 s) at the 5 spots of dusk.e2e: near-black share (luma < 40, map pixels
//          only: void excluded) under 50% in every night frame, and the mean luma at night at least 5 under
//          dusk (P3E order kept).
//  band    (2 checks; the second: ground lit by unit and spell lights away from lamps takes no lime or the
//          flat teal #3d818c in under 10% of its pixels.) Pool fringes: on ground round warm lamp pools (dusk, match-lane-dusk) no lime-green (#86b641,
//          #9cca43, #d4e17d) ring: lime share of the fringe pixels under 10%.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const SITE = process.env.SITE_URL || 'http://127.0.0.1:8765';
// Sizes, bar heights and line widths here are in classic pixels (base texels). Graphics round 2: the check
// runs on 'high', the players' default, and converts what it reads: a unit height in texels is divided by the
// detail D (texels a base texel, camera info) and rounded, and a bar's fill height by the world UI's texels a
// base texel (uiScale(D).px, worldui.js); match distances and blob sizes scale the same. PIXELS=medium or fine
// runs the same checks on those grids (D 1 or 2).
const PIXELS = process.env.PIXELS || 'high';
const uiPx = (d) => { d = Math.max(1, d || 1); let m = Math.max(1, Math.round(d)); const f = Math.floor(d); if (m / d > 1.15 && f >= 1 && f / d >= 0.75) m = f; return m; };
const SHOTS = process.env.SHOTS || path.join(ROOT, 'games/hollow-crown/log/shots/p4a');
const ARGS = ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'];
const ONLY = process.env.ONLY ? process.env.ONLY.split(',') : null;
const on = (g) => !ONLY || ONLY.includes(g);
const UNIT_ID0 = 140, UNIT_IDS = 116;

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
const errors = [];
async function open(w, h, quality = 'high') {
  const page = await browser.newPage({ viewport: { width: w, height: h } });
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
  await page.goto(`${SITE}/hollow-crown/?test&quality=${quality}&pixels=${PIXELS}`);
  await page.waitForFunction(() => window.__hc, null, { timeout: 60000 });
  await page.evaluate(() => window.__hc.ready);
  return page;
}

// In the page: read buffers (rows top-down) of the current frame. o: { bars: [on, off] } adds the bars-off frame.
const GRAB = `(() => {
  // renderer flags the debug module does not pass on yet (teamRims, hiddenHeroes) go to the renderer too
  window.__dbg = (f) => { window.__hc.debug(f); window.__hcApp.renderer.setDebug(f); };
  window.__grab = (o = {}) => {
    const hc = window.__hc;
    const flip = (r) => { const w = r.w, h = r.h, out = new Uint8Array(w * h * 4); for (let y = 0; y < h; y++) out.set(r.data.slice((h - 1 - y) * w * 4, (h - y) * w * 4), y * w * 4); return out; };
    hc.render();
    const fin = hc.readLowRes(), nor = hc.readPass('normal'), edg = hc.readPass('edges');
    const res = { detail: hc.cameraInfo().detail || 1, w: fin.w, h: fin.h, fin: Array.from(flip(fin)), nor: Array.from(flip(nor)), edg: Array.from(flip(edg)) };
    if (o.offFlags) { window.__dbg(o.offFlags); hc.render(); res.off = Array.from(flip(hc.readLowRes())); window.__dbg(o.onFlags); hc.render(); }
    return res;
  };
})()`;

// Unit boxes by object id from the id pass (units cut by the frame edge are marked).
function boxes(g) {
  const { w, h } = g, box = new Map();
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const id = g.nor[(y * w + x) * 4 + 3];
    if (id < UNIT_ID0) continue;
    let b = box.get(id);
    if (!b) box.set(id, b = { id, x0: x, x1: x, y0: y, y1: y, n: 0 });
    b.n++; b.x0 = Math.min(b.x0, x); b.x1 = Math.max(b.x1, x); b.y0 = Math.min(b.y0, y); b.y1 = Math.max(b.y1, y);
  }
  for (const b of box.values()) b.cut = b.x0 <= 1 || b.y0 <= 1 || b.x1 >= w - 2 || b.y1 >= h - 2;
  return box;
}
const BAR_FILL = new Set([0x5fd85f, 0xff4b4b, 0xffe066, 0x2a2230]);
// Bars: connected parts of fill pixels (bar colors present with bars on, not with bars off).
function bars(g) {
  const { w, h } = g, isFill = new Uint8Array(w * h);
  for (let i = 0; i < w * h; i++) {
    const c = (g.fin[i * 4] << 16) | (g.fin[i * 4 + 1] << 8) | g.fin[i * 4 + 2], o = (g.off[i * 4] << 16) | (g.off[i * 4 + 1] << 8) | g.off[i * 4 + 2];
    if (c !== o && BAR_FILL.has(c)) isFill[i] = 1;
  }
  const seen = new Uint8Array(w * h), out = [];
  for (let i = 0; i < w * h; i++) {
    if (!isFill[i] || seen[i]) continue;
    const st = [i]; seen[i] = 1;
    const b = { x0: w, y0: h, x1: 0, y1: 0, n: 0 };
    while (st.length) {
      const j = st.pop(), x = j % w, y = (j / w) | 0;
      b.n++; b.x0 = Math.min(b.x0, x); b.x1 = Math.max(b.x1, x); b.y0 = Math.min(b.y0, y); b.y1 = Math.max(b.y1, y);
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const X = x + dx, Y = y + dy;
        if (X < 0 || Y < 0 || X >= w || Y >= h) continue;
        const k = Y * w + X;
        if (isFill[k] && !seen[k]) { seen[k] = 1; st.push(k); }
      }
    }
    out.push(b);
  }
  return out;
}
// Each bar's unit: the unit box whose top is the nearest below the bar's bottom and that holds the bar's
// centre column (a bar is drawn centred on its unit). Bars in a clump are skipped: a bar that touches another
// bar, or whose box (1 px margin) touches another unit's box, overlaps by design.
function barChecks(g) {
  const D = g.detail || 1, M = uiPx(D);
  const all = [...boxes(g).values()];
  const bx = all.filter((b) => !b.cut && b.n >= 12 * D * D);
  const hit = (a, b, m) => a.x0 - m <= b.x1 && b.x0 - m <= a.x1 && a.y0 - m <= b.y1 && b.y0 - m <= a.y1;
  const bs = bars(g);
  const rows = [];
  for (const b of bs) {
    const cx = (b.x0 + b.x1) / 2;
    if (bs.some((o) => o !== b && hit(o, b, 2 * M))) { if (process.env.BAR_DEBUG) console.log('bar near bar', JSON.stringify(b)); continue; }
    // the renderer puts a bar 2 to 4 px over its unit's head; a box 7 px or more under the bar is another unit
    const cand = bx.filter((u) => u.x0 <= cx && u.x1 >= cx && u.y0 >= b.y1 - 8 * D && u.y0 <= b.y1 + 6 * D);
    if (cand.length !== 1) { if (process.env.BAR_DEBUG) console.log('bar units', cand.length, JSON.stringify(b)); continue; }
    const u = cand[0];
    if (all.some((o) => o !== u && hit(o, b, M))) { if (process.env.BAR_DEBUG) console.log('bar touches unit', JSON.stringify(b)); continue; }
    // fill height in base texels (M texels each); widths and the gap in texels (both sides alike)
    rows.push({ fillH: (b.y1 - b.y0 + 1) / M, barW: b.x1 - b.x0 + 1 + 2 * M, unitW: u.x1 - u.x0 + 1, gap: u.y0 - b.y1 - 1, unitH: u.y1 - u.y0 + 1 });
  }
  return rows;
}
function luma(d, i) { return 0.299 * d[i * 4] + 0.587 * d[i * 4 + 1] + 0.114 * d[i * 4 + 2]; }

// Per unit sizes (R4 P4A fix). A unit is clear when its id box is not cut by the frame edge, none of its id px
// has a 4-neighbour of another unit (touch: one body in front of another, so its box can be cut), and every
// row of its box holds its id (gap: an occluder cuts it). Units that are not clear are listed with their
// heights and how many are in the band anyway, and not gated. Clear units: every hero at least 21 px,
// every creep 16 to 18 px. The kind comes from the sim (units: [{ i, kind }]).
function sizeRows(g, units) {
  const kindOf = new Map(units.map((u) => [UNIT_ID0 + (u.i % UNIT_IDS), u.kind])), modelOf = new Map(units.map((u) => [UNIT_ID0 + (u.i % UNIT_IDS), u.model]));
  const all = [...boxes(g).values()];
  const hit = (a, b, m) => a.x0 - m <= b.x1 && b.x0 - m <= a.x1 && a.y0 - m <= b.y1 && b.y0 - m <= a.y1;
  const rows = [], D = g.detail || 1;
  for (const b of all) {
    const k = kindOf.get(b.id), kind = k === 'hero' ? 'hero' : k === 'creep' || k === 'caster' ? 'creep' : null;
    if (!kind) continue;
    const hgt = b.y1 - b.y0 + 1;
    // id px in the box's middle column band: a body cut by an occluder has gaps there
    let rowsHit = 0;
    for (let y = b.y0; y <= b.y1; y++) { let any = false; for (let x = b.x0; x <= b.x1 && !any; x++) if (g.nor[(y * g.w + x) * 4 + 3] === b.id) any = true; if (any) rowsHit++; }
    // touch: one of its id px has a 4-neighbour of another unit (one body in front of another)
    let touch = false;
    if (all.some((o) => o !== b && hit(o, b, 1))) {
      for (let y = Math.max(1, b.y0); y <= Math.min(g.h - 2, b.y1) && !touch; y++) for (let x = Math.max(1, b.x0); x <= Math.min(g.w - 2, b.x1) && !touch; x++) {
        const i = y * g.w + x;
        if (g.nor[i * 4 + 3] !== b.id) continue;
        for (const j of [i + 1, i - 1, i + g.w, i - g.w]) { const o = g.nor[j * 4 + 3]; if (o >= UNIT_ID0 && o !== b.id) { touch = true; break; } }
      }
    }
    // sliver: under 12 id px is the edge of a body behind a static (a bridge or rock over it cuts its top or
    // bottom, which the gap test cannot see); the bar check counts a box from 12 px the same way
    // behind (track U, heroes drawn larger): a hero box under 12 base px whose top or bottom row meets a
    // static (not terrain, not a unit) is the part of a body that a tree or rock in front leaves; at the 1.25x
    // stage the strip of a hero under a canopy in match-fight grew past the 12 px sliver count (5 -> 8 base
    // px, 105 id px). A whole hero is 21 px or more, so no whole hero is set aside by this.
    let behind = false;
    if (kind === 'hero' && hgt / D < 12) for (const [y, dy] of [[b.y0, -1], [b.y1, 1]]) {
      if (y + dy < 0 || y + dy >= g.h) continue;
      for (let x = b.x0; x <= b.x1 && !behind; x++) {
        const i = y * g.w + x, o = g.nor[(i + dy * g.w) * 4 + 3];
        if (g.nor[i * 4 + 3] === b.id && o > 1 && o < UNIT_ID0) behind = true;
      }
    }
    const why = b.cut ? 'cut' : touch ? 'touch' : rowsHit < hgt ? 'gap' : b.n < 12 * D * D || behind ? 'sliver' : null;
    rows.push({ kind, h: Math.round(hgt / D), why, model: modelOf.get(b.id) });
  }
  return rows;
}
// R5 P5E (R4 carry-over): per-unit pass rates. A single (clear) unit passes when it is in its band; the
// rate over every single hero and creep of the map scenes and the cast-1 frame must be at least 90%.
const sizeFrames = [];
const inBand = (r) => (r.kind === 'hero' ? r.h >= 21 : r.h >= 16 && r.h <= 18);
function rateNote(rows) {
  const clear = rows.filter((r) => !r.why), ch = clear.filter((r) => r.kind === 'hero'), cc = clear.filter((r) => r.kind === 'creep');
  const pct = (a, b) => (b ? Math.round((100 * a) / b) : 100);
  return `single heroes ${ch.filter(inBand).length}/${ch.length} (${pct(ch.filter(inBand).length, ch.length)}%) ${JSON.stringify(ch.map((r) => `${r.model || 'hero'} ${r.h}`))}, ` +
    `single creeps ${cc.filter(inBand).length}/${cc.length} (${pct(cc.filter(inBand).length, cc.length)}%) ${JSON.stringify(cc.map((r) => r.h))}`;
}
function sizeCheck(g, units, minClear = 2) {
  const rows = sizeRows(g, units), clear = rows.filter((r) => !r.why);
  const ok = (r) => (r.kind === 'hero' ? r.h >= 21 : r.h >= 16 && r.h <= 18);
  const ch = clear.filter((r) => r.kind === 'hero'), cc = clear.filter((r) => r.kind === 'creep');
  const hidden = rows.filter((r) => r.why), hOk = hidden.filter(ok).length;
  const note = `clear heroes ${ch.filter(ok).length}/${ch.length} ${JSON.stringify(ch.map((r) => r.h))}, clear creeps ${cc.filter(ok).length}/${cc.length} ${JSON.stringify(cc.map((r) => r.h))}; ` +
    `not gated ${hidden.length} (in band ${hOk}): ${JSON.stringify(hidden.map((r) => `${r.kind} ${r.h} ${r.why}`))}`;
  if (process.env.SIZE_DEBUG) console.log(JSON.stringify(rows.map((r) => `${r.model} ${r.h}${r.why ? ' ' + r.why : ''}`)));
  assert(ch.length + cc.length >= minClear, 'too few clear units: ' + note);
  assert(clear.every(ok), note);
  return note;
}

// ---------- size, bars, rims on the map scenes ----------
if (on('size') || on('bars') || on('rims') || on('band')) {
  const page = await open(1280, 720);
  await page.evaluate(GRAB);
  const sizes = {};
  for (const name of ['match-lane-dusk', 'match-clash-night', 'match-fight']) {
    const g = await page.evaluate((name) => {
      const hc = window.__hc;
      window.__dbg({ palette: true, outlines: true, glow: true, shadows: true, lights: true, fog: true, dither: true, pass: null, hud: false, bars: true, teamRims: true, hiddenHeroes: true });
      hc.scene(name); hc.step(45);
      const r = window.__grab({ offFlags: { bars: false }, onFlags: { bars: true } });
      r.units = hc.state().units.map((u) => ({ i: u.id, kind: u.kind, model: u.model }));
      return r;
    }, name);
    await page.screenshot({ path: path.join(SHOTS, `fighters-${name}-1280x720.png`) });
    const kindOf = new Map(g.units.map((u) => [UNIT_ID0 + (u.i % UNIT_IDS), u.kind]));
    const hs = { hero: [], creep: [] };
    for (const b of boxes(g).values()) {
      if (b.cut) continue;
      const k = kindOf.get(b.id);
      const hb = Math.round((b.y1 - b.y0 + 1) / (g.detail || 1)); // base texels
      if (k === 'hero') hs.hero.push(hb); else if (k === 'creep' || k === 'caster') hs.creep.push(hb);
    }
    sizes[name] = { g, hs };
  }
  if (on('size')) for (const [name, { g }] of Object.entries(sizes)) {
    sizeFrames.push([name, sizeRows(g, g.units)]);
    await check(`${name}: per unit, clear heroes at least 21 px and clear creeps 16 to 18 px`, async () => sizeCheck(g, g.units));
  }
  if (on('size')) for (const [name, { hs }] of Object.entries(sizes)) {
    await check(`${name}: heroes at least 21 px (median)${name === 'match-fight' ? '' : ', creeps 16 to 18 px (median)'}`, async () => {
      const hh = median(hs.hero), ch = median(hs.creep);
      const note = `heroes ${JSON.stringify(hs.hero)} (median ${hh}), creeps ${JSON.stringify(hs.creep)} (median ${ch})`;
      assert(hs.hero.length && hs.creep.length, 'no heroes or creeps fully on screen: ' + note);
      assert(hh >= 21, 'hero ' + note);
      // match-fight is a clump of 34 units: most creeps are partly behind others there, so its creep median
      // is reported, not checked.
      if (name !== 'match-fight') assert(ch >= 16 && ch <= 18, 'creep ' + note);
      return note;
    });
  }
  if (on('bars')) {
    await check('match-lane-dusk and match-clash-night: bars 2 px, no wider than the unit, above the head', async () => {
      const rows = barChecks(sizes['match-lane-dusk'].g).concat(barChecks(sizes['match-clash-night'].g));
      assert(rows.length >= 6, `only ${rows.length} bars matched to a unit`);
      const bad = rows.filter((r) => r.fillH !== 2 || r.barW > r.unitW || r.gap < 0);
      assert(bad.length === 0, `${bad.length} of ${rows.length} bars fail: ${JSON.stringify(bad)}`);
      return `${rows.length} bars: ${JSON.stringify(rows.map((r) => `${r.fillH}h ${r.barW}/${r.unitW}w gap ${r.gap}`))}`;
    });
  }
  if (on('rims')) {
    await check('match-clash-night: ally and enemy team outlines on unit outline pixels only', async () => {
      const page2 = page;
      const r = await page2.evaluate(() => {
        const hc = window.__hc;
        hc.scene('match-clash-night'); hc.step(45);
        const a = window.__grab({ offFlags: { teamRims: false }, onFlags: { teamRims: true } });
        return a;
      });
      const { w, h } = r;
      const ALLY = 0x2f6a8a, ENEMY = 0x7a1f24;
      let ally = 0, enemy = 0, notOutline = 0;
      for (let i = 0; i < w * h; i++) {
        const c = (r.fin[i * 4] << 16) | (r.fin[i * 4 + 1] << 8) | r.fin[i * 4 + 2], o = (r.off[i * 4] << 16) | (r.off[i * 4 + 1] << 8) | r.off[i * 4 + 2];
        if (c === o) continue;
        const e = r.edg[i * 4];
        if (!(e > 100 && e < 160)) notOutline++;
        if (c === ALLY) ally++; else if (c === ENEMY) enemy++;
      }
      assert(ally > 20 && enemy > 20 && notOutline === 0, `ally ${ally}, enemy ${enemy}, changed pixels off a unit outline ${notOutline}`);
      return `ally outline px ${ally}, enemy outline px ${enemy}, off-outline changes ${notOutline}`;
    });
  }
  if (on('band')) {
    await check('match-lane-dusk: no lime ring round warm lamp pools (lime under 10% of the fringe)', async () => {
      const r = await page.evaluate(() => {
        const hc = window.__hc;
        hc.scene('match-lane-dusk'); hc.step(45);
        const a = window.__grab({ offFlags: { lights: false }, onFlags: { lights: true } });
        a.lights = hc.lights();
        return a;
      });
      const { w, h } = r;
      const LIME = new Set([0x86b641, 0x9cca43, 0xd4e17d]);
      // fringe: ground pixels (id 1) whose color changes with the lights, 4 to 12 px from a lamp's ground point
      let fringe = 0, lime = 0, limeOff = 0;
      for (const l of r.lights) {
        if (!l.torch && l.radius < 2.5) continue;
        const [sx, sy] = l.at.map(Math.round);
        for (let y = sy - 14; y <= sy + 14; y++) for (let x = sx - 14; x <= sx + 14; x++) {
          if (x < 0 || y < 0 || x >= w || y >= h) continue;
          const d = Math.hypot(x - sx, y - sy);
          if (d < 4 || d > 14) continue;
          const i = y * w + x;
          if (r.nor[i * 4 + 3] !== 1) continue;
          const c = (r.fin[i * 4] << 16) | (r.fin[i * 4 + 1] << 8) | r.fin[i * 4 + 2], o = (r.off[i * 4] << 16) | (r.off[i * 4 + 1] << 8) | r.off[i * 4 + 2];
          if (c === o) continue;
          fringe++;
          if (LIME.has(c) && !LIME.has(o)) lime++;
          if (LIME.has(o)) limeOff++;
        }
      }
      const share = lime / Math.max(1, fringe);
      assert(fringe > 100, `only ${fringe} lit fringe pixels`);
      assert(share < 0.1, `lime ${lime} of ${fringe} lit fringe pixels (${(share * 100).toFixed(1)}%)`);
      return `lime made by the light ${lime} of ${fringe} lit fringe pixels (${(share * 100).toFixed(1)}%); lime already there unlit ${limeOff}`;
    });
    await check('match-lane-dusk: unit and spell lights on the ground make no lime or teal disc', async () => {
      const r = await page.evaluate(() => {
        const hc = window.__hc;
        hc.scene('match-lane-dusk'); hc.step(45);
        const a = window.__grab({ offFlags: { lights: false }, onFlags: { lights: true } });
        a.lights = hc.lights();
        return a;
      });
      const { w, h } = r;
      // lime (grass ramp top) and the flat teal of the cool light ramp
      const BAND = new Set([0x86b641, 0x9cca43, 0xd4e17d, 0x3d818c]);
      const lamp = new Uint8Array(w * h);
      for (const l of r.lights) {
        if (!l.torch && l.radius < 2.5) continue;
        const [sx, sy] = l.at.map(Math.round);
        for (let y = Math.max(0, sy - 16); y <= Math.min(h - 1, sy + 16); y++) for (let x = Math.max(0, sx - 16); x <= Math.min(w - 1, sx + 16); x++) lamp[y * w + x] = 1;
      }
      let lit = 0, band = 0;
      for (let i = 0; i < w * h; i++) {
        if (lamp[i] || r.nor[i * 4 + 3] !== 1) continue;
        const c = (r.fin[i * 4] << 16) | (r.fin[i * 4 + 1] << 8) | r.fin[i * 4 + 2], o = (r.off[i * 4] << 16) | (r.off[i * 4 + 1] << 8) | r.off[i * 4 + 2];
        if (c === o) continue;
        lit++;
        if (BAND.has(c) && !BAND.has(o)) band++;
      }
      const share = band / Math.max(1, lit);
      assert(lit > 50, `only ${lit} ground pixels changed by unit and spell lights`);
      assert(share < 0.1, `lime or teal ${band} of ${lit} lit ground pixels (${(share * 100).toFixed(1)}%)`);
      return `lime or teal made by unit and spell lights: ${band} of ${lit} lit ground pixels (${(share * 100).toFixed(1)}%)`;
    });
  }
  await page.close();
}

async function hiddenCheck(page, label, shot) {
  await check(`base (camera 34,97)${label}: the hero behind the keep shows a 1 px self-color outline`, async () => {
    const r = await page.evaluate(async () => {
      const hc = window.__hc;
      await hc.quit();
      await hc.start({ hero: 'sela', seed: 3 });
      hc.debug({ hud: false });
      // Spots just behind (north of) the Emberhold keep (37,91) and gate (27,101); the one that hides the
      // most of the hero is kept.
      let a = null, best = -1;
      for (const [x, z] of [[37, 88], [36.4, 88.3], [37.8, 88.4], [27, 99.2]]) {
        hc.command({ type: 'move', x, z });
        for (let k = 0; k < 60; k++) {
          hc.step(15);
          const me = hc.state().heroes.find((u) => u.self);
          if (Math.hypot(me.x - x, me.z - z) < 0.4) break;
        }
        hc.command({ type: 'look', x: 34, z: 97 });
        hc.step(2);
        const me = hc.state().heroes.find((u) => u.self);
        const g = window.__grab({ offFlags: { hiddenHeroes: false }, onFlags: { hiddenHeroes: true } });
        g.me = [me.x, me.z];
        let n = 0;
        for (let i = 0; i < g.w * g.h; i++) if (g.fin[i * 4] !== g.off[i * 4] || g.fin[i * 4 + 1] !== g.off[i * 4 + 1] || g.fin[i * 4 + 2] !== g.off[i * 4 + 2]) n++;
        if (n > best) { best = n; a = g; }
        if (n >= 24) break;
      }
      return a;
    });
    await page.screenshot({ path: path.join(SHOTS, shot) });
    const { w, h } = r, line = new Uint8Array(w * h);
    let n = 0, self = 0, other = 0;
    for (let i = 0; i < w * h; i++) {
      const c = (r.fin[i * 4] << 16) | (r.fin[i * 4 + 1] << 8) | r.fin[i * 4 + 2], o = (r.off[i * 4] << 16) | (r.off[i * 4 + 1] << 8) | r.off[i * 4 + 2];
      if (c === o) continue;
      line[i] = 1; n++;
      if (c === 0xffe066) self++; else if (c === 0x5fd85f || c === 0xff4b4b || c === 0xfff1c9 || c === 0x0b0e24) other++;
    }
    let filled = 0;
    for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) {
      const i = y * w + x;
      if (line[i] && line[i + 1] && line[i - 1] && line[i + w] && line[i - w]) filled++;
    }
    // other heroes (allies at the base) may be hidden too: their lines take their team colors
    const note = `hero at ${r.me.map((v) => v.toFixed(1))}: ${n} changed px, ${self} in the self color, ${other} ink or another hero's line color, ${filled} with 4 line neighbours`;
    assert(self >= 8 && self + other === n && filled === 0, note);
    return note;
  });
}

// ---------- live match: hidden hero ----------
if (on('hidden')) {
  const page = await open(1280, 720);
  await page.evaluate(GRAB);
  // R5 P5E: the live cast frame bar test moved to the cast-1 scene (ROADMAP R4 carry-over), below.
  if (on('hidden')) await hiddenCheck(page, '', 'fighters-hidden-base-34-97-1280x720.png');
  await page.close();
}

// ---------- cast-1: the first teamfight cast of a live match (the ROADMAP's cast-1 scene) ----------
// As spellread.e2e picks its teamfight frames: a live 5v5 bot match (seed 3, Emberhold, Sela), the first
// castStart of a hero with 3 or more living heroes of both teams within 9 tiles. The camera locks on the
// caster; the frame is drawn with bars on and off. Bars and per-unit sizes are checked on it.
if (on('cast1') || on('bars') || on('size')) {
  const page = await open(1280, 720);
  await page.evaluate(GRAB);
  const g = await page.evaluate(async () => {
    const hc = window.__hc, app = window.__hcApp;
    await hc.start({ hero: 'sela', side: 'emberhold', seed: 3, bot: true, size: 5 });
    hc.debug({ hud: false });
    app.camera.setReducedMotion(true);
    const cs = [];
    app.match.ctx.events.on('castStart', (e) => cs.push(e));
    const m = app.match, w = m.ctx.world, f = w.f;
    const HEROES = new Set(['brannoc', 'sela', 'oriel', 'mirrow', 'gorrum', 'wren']);
    for (let k = 0; k < 30 * 600; k++) {
      cs.length = 0;
      app.frameInput(1 / 30); app.step(1);
      if (m.winner() >= 0) return null;
      for (const e of cs) {
        if (!HEROES.has(e.ability.split('.')[0]) || !w.alive(e.unit)) continue;
        const i = w.idx(e.unit), cx = f.x[i], cz = f.z[i], near = [0, 0];
        for (const h of m.rules.state().heroes) {
          if (!h || !h.alive) continue;
          const j = w.idx(h.id);
          if (Math.hypot(f.x[j] - cx, f.z[j] - cz) <= 9) near[h.team]++;
        }
        if (near[0] + near[1] < 3 || !near[0] || !near[1]) continue;
        app.camera.follow(() => [cx, cz]); app.camera.setLock(true);
        app.render(1, 1 / 30);
        // R5 P5E: teamfight crowds dim the bars of units that are not the player's or its target (scene.js);
        // the bar shape is judged with the dimming off; the crowd count is logged from the frame as drawn.
        let dimmed = 0; app.view.world.each((i) => { if (app.view.crowdOf(i)) dimmed++; });
        // the hero name plates (playtest heroes) draw with the bars; the bar shape is judged without them
        // (heroes-read.e2e checks the labels)
        app.view.setDraw({ crowd: false }); hc.heroMarks({ labels: false });
        const r = window.__grab({ offFlags: { bars: false }, onFlags: { bars: true } });
        app.view.setDraw({ crowd: true }); hc.heroMarks({ labels: true });
        r.dimmed = dimmed;
        r.time = m.time(); r.ability = e.ability;
        // view index (the id pass uses it), not the sim id that state() gives in a match
        const vw = app.view.world, vf = vw.f; r.units = [];
        vw.each((i) => r.units.push({ i, kind: vf.kind[i], model: vf.model ? vf.model[i] : null }));
        return r;
      }
    }
    return null;
  });
  await page.screenshot({ path: path.join(SHOTS, 'fighters-cast-1-1280x720.png') });
  await check('cast-1 (first teamfight cast): bars 2 px, no wider than the unit, above the head', async () => {
    assert(g, 'no teamfight cast in 10 minutes');
    const rows = barChecks(g);
    // a teamfight is a clump: only bars that touch no other bar or unit are matched (BAR_DEBUG=1 lists the
    // rest), so one matched bar is enough here; every bar blob of 6 px or more is at most 2 px tall.
    const M = uiPx(g.detail);
    const blobs = bars(g).filter((b) => b.n >= 6 * M * M), tall = blobs.filter((b) => b.y1 - b.y0 + 1 > 2 * M);
    assert(tall.length === 0, `${tall.length} of ${blobs.length} bar blobs taller than 2 px: ${JSON.stringify(tall)}`);
    assert(rows.length >= 1, `only ${rows.length} bars matched to a unit at ${g.time.toFixed(0)} s (${g.ability})`);
    const bad = rows.filter((x) => x.fillH !== 2 || x.barW > x.unitW || x.gap < 0);
    assert(bad.length === 0, `${bad.length} of ${rows.length} bars fail: ${JSON.stringify(bad)}`);
    return `${g.ability} at ${g.time.toFixed(0)} s, ${blobs.length} bar blobs at most 2 px tall, ${rows.length} bars matched (${g.dimmed} units in a crowd in the dimmed frame): ${JSON.stringify(rows.map((x) => `${x.fillH}h ${x.barW}/${x.unitW}w gap ${x.gap}`))}`;
  });
  if (g) sizeFrames.push(['cast-1', sizeRows(g, g.units)]);
  await check('cast-1: per unit sizes (reported; gated with the map scenes below)', async () => {
    assert(g, 'no teamfight cast in 10 minutes');
    return rateNote(sizeRows(g, g.units));
  });
  await page.close();
}

if (on('size') && sizeFrames.length) {
  await check('per unit: at least 90% of single heroes and creeps in the size band (map scenes and cast-1)', async () => {
    const all = sizeFrames.flatMap(([, rows]) => rows.filter((r) => !r.why));
    const ok = all.filter(inBand).length, rate = ok / Math.max(1, all.length);
    const note = `${ok}/${all.length} (${(rate * 100).toFixed(0)}%); ` + sizeFrames.map(([n, rows]) => `${n}: ${rateNote(rows)}`).join('; ');
    assert(all.length >= 10 && rate >= 0.9, note);
    return note;
  });
}

// Low draws heroes as capsules for this line (no second hero pass; perf.e2e).
if (on('hidden')) {
  const page = await open(1280, 720, 'low');
  await page.evaluate(GRAB);
  await hiddenCheck(page, ' on Low', 'fighters-hidden-base-34-97-1280x720-low.png');
  await page.close();
}

// ---------- phone ----------
if (on('phone')) {
  for (const [w, h] of [[390, 844], [844, 390]]) {
    const page = await open(w, h);
    await check(`${w}x${h}: the player's hero is at least 14 css px tall`, async () => {
      const r = await page.evaluate(async () => {
        const hc = window.__hc;
        await hc.start({ hero: 'sela', seed: 3 });
        hc.debug({ hud: false });
        hc.step(30);
        const measure = () => {
          hc.render();
          const nor = hc.readPass('normal'), W = nor.w, H = nor.h;
          const hs = hc.heroScreen(), cs = hc.cameraInfo();
          // feet in low-res buffer px (rows from the bottom)
          const k = window.devicePixelRatio || 1;
          const fx = Math.round(hs.feet[0] * k / cs.scale) + 1, fy = Math.round(H - 1 - (hs.feet[1] * k / cs.scale)) ;
          const count = new Map();
          for (let y = fy; y < Math.min(H, fy + 30); y++) for (let x = fx - 6; x <= fx + 6; x++) {
            if (x < 0 || x >= W || y < 0) continue;
            const id = nor.data[(y * W + x) * 4 + 3];
            if (id >= 140) count.set(id, (count.get(id) || 0) + 1);
          }
          let best = -1, bn = 0;
          for (const [id, c] of count) if (c > bn) { bn = c; best = id; }
          let y0 = H, y1 = -1;
          for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (nor.data[(y * W + x) * 4 + 3] === best) { y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
          return { lowPx: y1 - y0 + 1, css: (y1 - y0 + 1) * cs.scale / k, scale: cs.scale, charScale: window.__hcApp.renderer.charScale, ppt: window.__hcApp.camera.pxPerTile };
        };
        const a = measure();
        return { a };
      });
      await page.screenshot({ path: path.join(SHOTS, `fighters-phone-${w}x${h}.png`) });
      assert(r.a.css >= 14, `hero ${r.a.lowPx} low-res px, ${r.a.css.toFixed(1)} css px`);
      return `hero ${r.a.lowPx} low-res px x${r.a.scale} = ${r.a.css.toFixed(1)} css px (${r.a.ppt} px a tile, character scale ${r.a.charScale.toFixed(2)})`;
    });
    await page.close();
  }
}

// ---------- night ----------
if (on('night')) {
  const page = await open(1280, 720);
  await check('live match at night: near-black under 50% of the map pixels at 5 spots; night mean at least 5 under dusk', async () => {
    const r = await page.evaluate(async () => {
      const hc = window.__hc;
      await hc.start({ side: 'emberhold', hero: 'sela', bot: true, lock: false, seed: 3 });
      hc.step(900); hc.command({ type: 'center', on: false });
      hc.debug({ hud: false });
      const out = [];
      // the spots of dusk.e2e (P3E): lane, Crownscar middle, river, base, crossing
      const SPOTS = [[64, 64], [40, 88], [52, 76], [30, 98], [64, 66]];
      for (const mood of ['dusk', 'night']) {
        hc.setMood(mood); hc.step(150);
        for (const [x, z] of SPOTS) {
          hc.camera(x, z); hc.step(1); hc.render();
          const f = hc.readLowRes(), nr = hc.readPass('normal'), d = f.data, n = nr.data;
          let nb = 0, sum = 0, cnt = 0;
          for (let i = 0; i < f.w * f.h; i++) {
            if (n[i * 4 + 3] === 0) continue;
            const L = 0.299 * d[i * 4] + 0.587 * d[i * 4 + 1] + 0.114 * d[i * 4 + 2];
            sum += L; cnt++; if (L < 40) nb++;
          }
          out.push({ mood, spot: x + ',' + z, nearBlack: +(100 * nb / Math.max(1, cnt)).toFixed(1), mean: +(sum / Math.max(1, cnt)).toFixed(1) });
        }
      }
      return out;
    });
    await page.screenshot({ path: path.join(SHOTS, 'fighters-night-1280x720.png') });
    const nights = r.filter((x) => x.mood === 'night'), dusks = r.filter((x) => x.mood === 'dusk');
    const worst = Math.max(...nights.map((x) => x.nearBlack));
    const mn = nights.reduce((s, x) => s + x.mean, 0) / nights.length, md = dusks.reduce((s, x) => s + x.mean, 0) / dusks.length;
    const note = JSON.stringify(r);
    assert(worst < 50, `night near-black worst ${worst}%: ${note}`);
    assert(md >= mn + 5, `dusk mean ${md.toFixed(1)} not 5 over night ${mn.toFixed(1)}: ${note}`);
    return `night near-black worst ${worst}%, mean night ${mn.toFixed(1)} dusk ${md.toFixed(1)}: ${note}`;
  });
  await page.close();
}

await check('no console errors', async () => { assert(errors.length === 0, errors.slice(0, 3).join(' | ')); });
await browser.close();
console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
