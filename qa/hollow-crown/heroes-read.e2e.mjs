// Hero readability (playtest 2026-12-13: "Make it easier for me to see who the heroes are") in headless
// Chromium with SwiftShader.
// Run (site served): NODE_PATH=qa/browser/node_modules node qa/hollow-crown/heroes-read.e2e.mjs
// Env: SITE_URL, SIZES=1280x720,390x844,844x390, SHOTS=<dir> (pictures of each size, day and night),
//   TAG (shot name prefix, e.g. before- or after-), QUALITY (default medium, with the fine pixels a player gets),
//   ONLY=clump,busy,hud,bot,follow,heads (parts to run; default all), BOT_SEED (default 1).
//
// Stages:
//  clump  a 5v5 bot match (seed 4, Brannoc, Emberhold) runs to 1:15, then every hero but the farthest enemy is
//         packed round the player's hero (allies and enemies mixed, about 1 tile apart). The bots fight: the
//         check plays tick by tick, draws every tick, and keeps the frame with the most spell windups (glyphs)
//         in progress at once, with hit numbers up. It needs one frame with windups from 2 or more heroes AND 2
//         or more hit numbers (a glyph frame with no numbers never wins), so names are checked against both.
//  busy   the same fight with the HUD's passing boxes up (move hint, item hint, kill banner, pinned card).
//  hud    the label keep-out is switched off and a hero is moved under the bottom HUD panel: the readable
//         check must report that hero as not labelled (the check catches a covered name).
//  bot    a real 5v5 bot match with a fixed seed (BOT_SEED), no staging: the sim runs until a teamfight
//         (3 or more heroes of each team within 7 tiles, at least 5 of them seen by the player's team), the
//         camera centres on it, and 3 frames 6 ticks apart are checked.
//  follow a real 5v5 bot match (seed 3, Hollin) with the player's own follow camera: the player's first fight,
//         4 frames 5 ticks apart (a fight beside the kill feed and the ally heads on 844x390).
//
// "Readable" (every seen hero whose feet are on screen, below the top HUD strip, and not hidden under a HUD box): it has a label with alpha 1
// and at least the first 3 letters of its name in its side's colour; every pixel of the plate in the drawn
// low-res frame is the plate's ink or the letter colour at its letter pixels (no glyph, glow, outline, mark,
// leader or other plate drawn over it); no HUD box covers the plate; no other whole plate and no hit number
// overlaps it. Hit numbers do not overlap each other.
// Other checks: own label gold and whole; no label for a hero in fog; labels inside the screen, letters at
// least 10 css px; colorblind colours; team rings under heroes only; heroes larger than creeps; heads (mouse
// hover card and pin; touch roster with 44 px rows); no page errors.
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const SITE = process.env.SITE_URL || 'http://127.0.0.1:8765';
const SHOTS = process.env.SHOTS || '';
const TAG = process.env.TAG || '';
const QUALITY = process.env.QUALITY || 'medium';
// This Brannoc draft has a 3+ versus 3+ fight during the seven-minute search.
const BOT_SEED = +(process.env.BOT_SEED || 1);
const ONLY = new Set((process.env.ONLY || 'clump,busy,hud,bot,follow,heads').split(','));
const ARGS = ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'];
const ALL = {
  '1280x720': { width: 1280, height: 720, dpr: 1, touch: false },
  '390x844': { width: 390, height: 844, dpr: 2, touch: true },
  '844x390': { width: 844, height: 390, dpr: 2, touch: true },
};
const SIZES = (process.env.SIZES || '1280x720,390x844,844x390').split(',').map((n) => ({ name: n, ...ALL[n] }));

let passed = 0, failed = 0;
async function check(name, fn) {
  try { const note = await fn(); passed++; console.log('ok   ' + name + (note ? '\n     ' + note : '')); }
  catch (e) { failed++; console.log('FAIL ' + name + '\n     ' + (e && e.message)); }
}
const assert = (ok, msg) => { if (!ok) throw new Error(msg); };
const overlap = (a, b) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
const mid = (r) => [r.x + r.w / 2, r.y + r.h / 2];

// Page helpers, installed once per page: window.__hr.read(extraHud) reads the frame just drawn.
async function install(page) {
  await page.evaluate(async () => {
    const { LETTERS3X5, lastLabels } = await import('/hollow-crown/engine/render/worldui.js');
    const { HEROES } = await import('/hollow-crown/game/content/heroes.js');
    const { LABEL_COLORS } = await import('/hollow-crown/game/ui/team-cue.js');
    const hexRgb = (h) => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
    const INK = hexRgb('#0b0e24'), TOL = 10;
    // pixels of a plate (texels, GL y up) that are not what the label drew: -> count, of total
    function plateForeign(r, px, W, H) {
      const s = r.h / 7, col = typeof r.color === 'string' ? hexRgb(r.color) : r.color.map((v) => Math.round(v * 255));
      const letter = new Set(), shown = r.text.slice(0, r.n);
      let ox = 1;
      for (const ch of shown) {
        const g = LETTERS3X5[ch];
        if (g) for (let row = 0; row < 5; row++) for (let c = 0; c < g[row].length; c++) if (g[row][c] === '#') letter.add((ox + c) + ':' + (5 - row));
        ox += (g ? g[0].length : 3) + 1;
      }
      let bad = 0, n = 0;
      const pw = Math.round(r.w / s), ph = 7;
      for (let ly = 0; ly < ph; ly++) for (let lx = 0; lx < pw; lx++) {
        const want = letter.has(lx + ':' + ly) ? col : INK;
        for (let ty = 0; ty < s; ty++) for (let tx = 0; tx < s; tx++) {
          const x = Math.round(r.x + lx * s + tx), y = Math.round(r.y + ly * s + ty);
          if (x < 0 || y < 0 || x >= W || y >= H) { bad++; n++; continue; }
          const o = (y * W + x) * 4;
          n++;
          if (Math.abs(px[o] - want[0]) > TOL || Math.abs(px[o + 1] - want[1]) > TOL || Math.abs(px[o + 2] - want[2]) > TOL) bad++;
        }
      }
      return { bad, n };
    }
    // Who is readable in the frame just drawn. extraHud: more css boxes to count as HUD (the checker's own test).
    function read(extraHud = []) {
      const hc = window.__hc, app = window.__hcApp, m = app.match, w = m.ctx.world, f = w.f, mf = app.mirror.f, me = m.player.id;
      const W = innerWidth, H = innerHeight;
      const low = app.renderer.readLowRes(), LW = app.renderer.size.low[0], LH = app.renderer.size.low[1];
      const raw = lastLabels(), labels = hc.labels(), numbers = hc.numbers();
      const hud = hc.ui().filter((x) => x.kind !== 'zone' && x.css.w > 0 && x.css.h > 0).map((x) => ({ id: x.id, css: x.css })).concat(extraHud);
      const cb = !!app.settings.get('colorblind'), C = cb ? LABEL_COLORS.colorblind : LABEL_COLORS.normal;
      const ov = (a, b) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
      const L = labels.map((l, k) => {
        const why = [];
        if (l.alpha < 1) why.push('faded');
        if (l.shown.length < 3 || !l.text.startsWith(l.shown)) why.push(`shows "${l.shown}"`);
        const pf = plateForeign(raw[k], low, LW, LH);
        if (pf.bad) why.push(`${pf.bad} of ${pf.n} plate pixels covered`);
        const under = hud.filter((x) => ov(x.css, l.css)).map((x) => x.id);
        if (under.length) why.push('under HUD ' + under.slice(0, 2).join(','));
        const others = labels.filter((o, j) => j !== k && o.alpha === 1 && ov(o.css, l.css)).map((o) => o.shown);
        if (others.length) why.push('under plate ' + others.join(','));
        const nums = numbers.filter((r) => ov(r, l.css)).length;
        if (nums) why.push(nums + ' hit numbers over it');
        return { ...l, foreign: pf.bad, why };
      });
      const heroes = m.heroes.filter((h) => w.alive(h.id)).map((h) => {
        const i = h.id & 4095, feet = hc.toCss(f.x[i], f.z[i]);
        const rel = h.id === me ? 'self' : h.team === m.player.team ? 'ally' : 'enemy';
        const name = HEROES[h.heroId].name.split(' ')[0].toUpperCase();
        const seen = mf.seen[i] === 1 && mf.alive[i] === 1;
        const onScreen = feet[0] >= 4 && feet[0] <= W - 4 && feet[1] >= 110 && feet[1] <= H - 4;
        // a hero whose feet and middle are both under a HUD box is hidden by the HUD, not on view
        const midP = hc.toCss(f.x[i], f.z[i], 1), inBox = (p) => hud.some((x) => p[0] >= x.css.x && p[0] <= x.css.x + x.css.w && p[1] >= x.css.y && p[1] <= x.css.y + x.css.h);
        const hidden = inBox(feet) && inBox(midP);
        const l = L.find((x) => x.text === name);
        const why = !l ? ['no label'] : l.why.slice();
        if (l && l.color !== C[rel]) why.push(`colour ${l.color}, want ${C[rel]}`);
        return { id: h.id, name, rel, seen, onScreen: onScreen && !hidden, hidden, feet, ok: !!l && !why.length, why };
      });
      const numHits = [];
      for (let i = 0; i < numbers.length; i++) for (let j = i + 1; j < numbers.length; j++) if (ov(numbers[i], numbers[j])) numHits.push([i, j]);
      return { heroes, labels: L, numbers, numHits, hud, W, H };
    }
    window.__hr = { read, colors: LABEL_COLORS };
  });
}

// The staged clump with real casts. -> { away, best: { casts, casters, frame read } }
async function stageClump(page, replayTick = null) {
  return page.evaluate(async (replayTick) => {
    const hc = window.__hc, app = window.__hcApp;
    await hc.start({ hero: 'brannoc', side: 'emberhold', seed: 4, bot: true, size: 5 });
    app.camera.setReducedMotion(true);
    for (let k = 0; k < 30 * 75; k++) { app.frameInput(1 / 30); app.step(1); }
    const m = app.match, w = m.ctx.world, f = w.f, me = m.player.id;
    const px = f.x[me & 4095], pz = f.z[me & 4095];
    const enemies = m.heroes.filter((h) => h.team !== m.player.team && w.alive(h.id));
    enemies.sort((a, b) => Math.hypot(f.x[b.id & 4095] - px, f.z[b.id & 4095] - pz) - Math.hypot(f.x[a.id & 4095] - px, f.z[a.id & 4095] - pz));
    const away = enemies[0] ? enemies[0].id : -1;
    // a tight clump: the 8 others on a ring of 1.3 tiles round the player's hero, allies and enemies mixed
    const others = m.heroes.filter((h) => h.id !== me && h.id !== away && w.alive(h.id));
    others.sort((a, b) => a.team - b.team);
    const ring = [];
    for (let k = 0; k < others.length; k++) ring.push(k % 2 ? others[others.length - 1 - (k >> 1)] : others[k >> 1]);
    ring.forEach((h, k) => {
      const a = (k / ring.length) * Math.PI * 2, i = h.id & 4095;
      f.x[i] = px + Math.cos(a) * 1.3; f.z[i] = pz + Math.sin(a) * 1.3;
    });
    app.st.hint = null;
    app.camera.setFollowing(true);
    const casts = [];
    m.ctx.events.on('castStart', (e) => casts.push({ unit: e.unit, tick: m.ctx.tick, ticks: e.ticks | 0 }));
    let best = null;
    for (let t = 0; t < 300; t++) {
      app.frameInput(1 / 30); app.step(1); hc.render();
      const now = m.ctx.tick;
      const live = casts.filter((c) => now >= c.tick && now < c.tick + Math.max(6, c.ticks) && app.mirror.f.seen[c.unit & 4095] === 1);
      const casters = new Set(live.map((c) => c.unit)).size;
      const nums = hc.numbers().length;
      // a frame with both counts first (windups of 2+ heroes AND 2+ hit numbers), then more of the scarcer one;
      // a glyph frame with no numbers never beats one with both
      const both = casters >= 2 && nums >= 2;
      const score = (both ? 1000 : 0) + Math.min(casters, 4) * 10 + Math.min(nums, 8);
      if (casters >= 1 && (!best || score > best.score)) best = { score, casters, live: live.length, nums, tick: now, frame: window.__hr.read() };
      if (replayTick !== null ? now >= replayTick : best && best.casters >= 3 && best.nums >= 3 && t > 30) break;
    }
    return { away, casts: casts.length, casters: new Set(casts.map((c) => c.unit)).size, best };
  }, replayTick);
}

async function readStatic(page) {
  return page.evaluate(async () => {
    const hc = window.__hc, app = window.__hcApp, m = app.match, mf = app.mirror.f, me = m.player.id;
    const sink = [];
    const { createTeamCue } = await import('/hollow-crown/game/ui/team-cue.js');
    const cue = createTeamCue(), sim = app.mirror.f.simId;
    let self = -1; for (let i = 0; i < app.mirror.count; i++) if (sim[i] === me) self = i;
    cue.decals(app.mirror, m.player.team, self, sink, false);
    const ringsAt = new Set();
    for (const d of sink) if (d.shape === 'ring' && d.r > 0.8 && d.r < 0.9) ringsAt.add(Math.round(d.x * 10) + ':' + Math.round(d.z * 10));
    let creepRings = 0, heroRings = 0, seenOthers = 0;
    for (let i = 0; i < app.mirror.count; i++) {
      if (!mf.alive[i] || mf.seen[i] !== 1) continue;
      if (mf.kind[i] === 'hero' && sim[i] !== me) seenOthers++;
      const key = Math.round(mf.x[i] * 10) + ':' + Math.round(mf.z[i] * 10);
      if (!ringsAt.has(key)) continue;
      if (mf.kind[i] === 'hero') heroRings++; else if (mf.kind[i] === 'creep') creepRings++;
    }
    const hs = [], cs = [];
    for (let i = 0; i < app.mirror.count; i++) {
      if (!mf.alive[i] || mf.seen[i] !== 1 || mf.dying[i]) continue;
      const h = app.view.heightOf(i);
      if (!(h > 0)) continue;
      if (mf.kind[i] === 'hero') hs.push(h); else if (mf.kind[i] === 'creep') cs.push(h);
    }
    return { heroRings, creepRings, seenOthers, hs, cs };
  });
}

// Every seen hero on screen readable, hit numbers apart. -> note
function readableNote(fr, min = 5) {
  const shown = fr.heroes.filter((h) => h.seen && h.onScreen);
  assert(shown.length >= min, `only ${shown.length} heroes on screen: ${JSON.stringify(fr.heroes.map((h) => [h.name, h.seen, h.feet.map(Math.round)]))}`);
  const bad = shown.filter((h) => !h.ok).map((h) => `${h.name} (${h.rel}): ${h.why.join(', ')}`);
  assert(!bad.length, bad.join('; '));
  assert(!fr.numHits.length, `${fr.numHits.length} pairs of hit numbers overlap (${fr.numbers.length} numbers)`);
  return `${shown.length} heroes on screen, all readable: ${fr.labels.map((l) => l.shown + (l.leader ? '|' : '')).join(' ')}; ${fr.numbers.length} hit numbers apart`;
}

async function shot(page, name) {
  if (!SHOTS) return;
  await page.screenshot({ path: path.join(SHOTS, `${TAG}${name}.png`) });
}

async function main() {
  const { chromium } = require('playwright');
  const browser = await chromium.launch({ args: ARGS });
  if (SHOTS) fs.mkdirSync(SHOTS, { recursive: true });
  for (const S of SIZES) {
    const ctx = await browser.newContext({ viewport: { width: S.width, height: S.height }, deviceScaleFactor: S.dpr, hasTouch: S.touch, isMobile: S.touch });
    const page = await ctx.newPage();
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    page.on('console', (msg) => { if (msg.type() === 'error') errors.push(msg.text()); });
    await page.goto(`${SITE}/hollow-crown/?test&quality=${QUALITY}&pixels=${process.env.PIXELS || 'high'}`);
    await page.waitForFunction(() => window.__hc, null, { timeout: 60000 });
    await page.evaluate(() => window.__hc.ready);
    await install(page);
    const want = (rel, c) => (rel === 'self' ? c.self : rel === 'ally' ? c.ally : c.enemy);

    if (ONLY.has('clump') || ONLY.has('busy') || ONLY.has('heads')) {
      const st = await stageClump(page);
      await shot(page, `clump-day-${S.name}`);
      if (SHOTS) {
        await page.evaluate(() => { window.__hc.setMood('night'); window.__hc.render(); window.__hc.render(); });
        await shot(page, `clump-night-${S.name}`);
        await page.evaluate(() => { window.__hc.setMood('day'); window.__hc.render(); window.__hc.render(); });
      }
      const fr = st.best && st.best.frame;
      if (ONLY.has('clump')) {
        await check(`${S.name}: clump: real spell windups from 2 or more heroes at once, with hit numbers`, async () => {
          assert(st.best && st.best.casters >= 2, `${st.casts} casts from ${st.casters} heroes; best frame ${st.best ? st.best.casters : 0} casters at once`);
          assert(st.best.nums >= 2, `best frame (tick ${st.best.tick}) has windups of ${st.best.casters} heroes but only ${st.best.nums} hit numbers`);
          assert(st.best.frame.numbers.length >= 2, `${st.best.frame.numbers.length} hit numbers seen by the readable check`);
          return `${st.casts} casts from ${st.casters} heroes; frame at tick ${st.best.tick}: windups of ${st.best.casters} heroes, ${st.best.nums} hit numbers`;
        });
        await check(`${S.name}: clump: every seen hero on screen has a readable name (no glyph, glow, mark, plate or number over it)`, async () => {
          assert(fr, 'no cast frame');
          return readableNote(fr);
        });
        await check(`${S.name}: clump: own label gold and whole; no label for a hero in fog`, async () => {
          const self = fr.labels.filter((l) => l.self);
          assert(self.length === 1 && self[0].text === 'BRANNOC' && self[0].alpha === 1 && self[0].shown === 'BRANNOC', JSON.stringify(self.map((l) => [l.shown, l.alpha])));
          const fog = fr.heroes.filter((h) => !h.seen), leak = fog.filter((h) => fr.labels.some((l) => l.text === h.name));
          assert(!leak.length, 'labels for heroes in fog: ' + leak.map((h) => h.name).join(', '));
          return `${fog.length} heroes in fog`;
        });
        await check(`${S.name}: clump: labels inside the screen, letters at least 10 css px, never under 3 letters`, async () => {
          const out = fr.labels.filter((l) => l.css.x < 0 || l.css.y < 0 || l.css.x + l.css.w > fr.W + 0.5 || l.css.y + l.css.h > fr.H + 0.5);
          assert(!out.length, 'outside: ' + out.map((l) => `${l.shown} ${JSON.stringify(l.css)}`).join('; '));
          const two = fr.labels.filter((l) => l.shown.length < 3);
          assert(!two.length, 'cut: ' + two.map((l) => l.shown).join(', '));
          const letter = Math.min(...fr.labels.map((l) => (l.css.h * 5) / 7));
          assert(letter >= 10 - 0.01, `letters ${letter.toFixed(1)} css px tall`);
          const short = fr.labels.filter((l) => l.shown !== l.text).length;
          return `letters ${letter.toFixed(1)} css px; ${short} of ${fr.labels.length} labels in the 3-letter form`;
        });
        await check(`${S.name}: with Colorblind on, the labels take the colorblind pair`, async () => {
          const cb = await page.evaluate(() => { const app = window.__hcApp; app.settings.set('colorblind', true); window.__hc.render(); window.__hc.render(); const l = window.__hc.labels(); app.settings.set('colorblind', false); window.__hc.render(); return l; });
          const C = await page.evaluate(() => window.__hr.colors.colorblind), bad = [];
          for (const l of cb) {
            const h = fr.heroes.find((x) => x.name === l.text);
            if (h && l.color !== want(h.rel, C)) bad.push(`${l.text} ${l.color}`);
          }
          assert(cb.length && !bad.length, bad.join('; ') || 'no labels');
          return `${cb.length} labels`;
        });
        const g = await readStatic(page);
        await check(`${S.name}: team rings under every other seen hero, none under creeps`, async () => {
          assert(g.heroRings === g.seenOthers && g.creepRings === 0, `rings: heroes ${g.heroRings} of ${g.seenOthers}, creeps ${g.creepRings}`);
          return `${g.heroRings} hero rings`;
        });
        await check(`${S.name}: heroes drawn clearly larger than creeps`, async () => {
          const med = (a) => { const s = a.slice().sort((p, q) => p - q); return s[Math.floor(s.length / 2)]; };
          const hh = med(g.hs), ch = med(g.cs);
          assert(g.hs.length && g.cs.length && hh >= 1.3 * ch, `hero ${hh} tiles, creep ${ch} tiles`);
          return `x${(hh / ch).toFixed(2)}`;
        });
      }

      if (ONLY.has('busy')) {
        // Searching 300 ticks for the most simultaneous casts lets the bots
        // disperse. Replay the same fight to that frame before enabling the
        // passing HUD boxes, then let the sim advance the usual 12 ticks.
        if (st.best) await stageClump(page, st.best.tick);
        const b = await page.evaluate(async () => {
          const hc = window.__hc, app = window.__hcApp, st = app.st, m = app.match, me = m.player.id;
          st.hint = { t: 0, moved: -1 };
          app.banners.clear(); app.banners.push('first-blood', undefined, m.player.team);
          const info = m.rules.heroInfo(me), k = (info.items || []).findIndex((x) => x);
          const it = k >= 0 ? info.items[k] : null;
          st.itemHint = it ? { id: it.id, slot: k + 1, name: it.name || it.id, t: 0 } : null;
          const foe = m.heroes.find((h) => h.team !== m.player.team && m.ctx.world.alive(h.id) && app.mirror.f.seen[h.id & 4095] === 1);
          if (foe) { st.pinned = foe.id; st.pinHead = null; }
          for (let t = 0; t < 12; t++) { app.frameInput(1 / 30); app.step(1); hc.render(); }
          hc.render();
          // the item hint box against the fixed HUD blocks and the status chips (UI px)
          const out = st.hudOut, ir = st.itemHintRect, on = [];
          const ov = (a, r) => r && r.w > 0 && a.x < r.x + r.w && r.x < a.x + a.w && a.y < r.y + r.h && r.y < a.y + a.h;
          if (ir && out) {
            for (const k in out.rects) if (!['feed', 'banner', 'cancel', 'toast'].includes(k) && ov(ir, out.rects[k])) on.push(k);
            if (ov(ir, out.statusRect)) on.push('status');
            const tl = out.tl, L = st.layout;
            if (tl && L) for (const c of [tl.attack, ...(tl.abilities || []), ...(tl.buttons || [])]) {
              if (!c || !c.w) continue;
              const [x0, y0] = L.toUi(c.x, c.y), [x1, y1] = L.toUi(c.x + c.w, c.y + c.h);
              if (ov(ir, { x: x0, y: y0, w: x1 - x0, h: y1 - y0 })) on.push('touch:' + (c.id || '?'));
            }
          }
          return { frame: window.__hr.read(), item: !!st.itemHint, banner: !!app.banners.current, hint: !!st.hint, card: !!st.card,
            itemOn: on, status: !!(out && out.statusRect) };
        });
        await shot(page, `busy-${S.name}`);
        await check(`${S.name}: busy HUD: every seen hero readable, own label clear of the HUD`, async () => {
          assert(b.item && b.banner && b.hint && b.card, `not every box was up: ${JSON.stringify({ item: b.item, banner: b.banner, hint: b.hint, card: b.card })}`);
          const me = b.frame.labels.find((l) => l.self);
          assert(me && me.alpha === 1 && me.shown === 'BRANNOC' && !me.why.length, 'own label ' + JSON.stringify(me && [me.shown, me.why]));
          return readableNote(b.frame, 4);
        });
        await check(`${S.name}: busy HUD: the item hint covers no HUD block, head row or status chip`, async () => {
          assert(b.item, 'no item hint');
          assert(!b.itemOn.length, 'item hint over: ' + b.itemOn.join(', '));
          return `clear${b.status ? ' (status chips up)' : ' (no status chips this frame)'}`;
        });
        await check(`${S.name}: busy HUD: every label over its bar or tied to it by a leader`, async () => {
          const bad = [];
          for (const l of b.frame.labels) {
            const [ax, ay] = l.anchor, bottom = l.css.y + l.css.h;
            const over = ax >= l.css.x - 1 && ax <= l.css.x + l.css.w + 1 && bottom <= ay + 1 && ay - bottom <= l.css.h;
            if (!over && !l.leader) bad.push(`${l.shown} off its bar with no leader`);
            if (Math.abs(ay - bottom) > 5.5 * l.css.h || Math.abs(ax - (l.css.x + l.css.w / 2)) > 2.6 * l.css.w) bad.push(`${l.shown} far from its bar`);
          }
          assert(!bad.length, bad.join('; '));
          return `${b.frame.labels.filter((l) => l.leader).length} of ${b.frame.labels.length} with a leader`;
        });
      }

      if (!S.touch && ONLY.has('heads')) {
        await check(`${S.name}: hovering an enemy head shows its card with name and role; a click pins it`, async () => {
          const head = (await page.evaluate(() => window.__hc.ui())).find((x) => x.id === 'heads:enemy:0' && x.kind === 'zone');
          assert(head, 'no enemy head zone');
          const [x, y] = mid(head.css);
          await page.mouse.move(x, y);
          await page.evaluate(() => { window.__hc.step(1); window.__hc.step(1); });
          const card = await page.evaluate(() => { const c = window.__hcApp.st.card; return c && { name: c.name, role: c.role }; });
          const want0 = await page.evaluate(() => window.__hcApp.st.hud.m.enemies[0].name);
          assert(card && card.name === want0 && card.role, `card ${JSON.stringify(card)}, want ${want0}`);
          await page.mouse.down(); await page.evaluate(() => window.__hc.step(1)); await page.mouse.up(); await page.evaluate(() => window.__hc.step(1));
          await page.mouse.move(S.width / 2, S.height / 2);
          await page.evaluate(() => { window.__hc.step(1); window.__hc.step(1); });
          const pinned = await page.evaluate(() => { const c = window.__hcApp.st.card; return c && c.name; });
          assert(pinned === want0, `after the click and moving away: card ${pinned}`);
          return `card ${card.name}, ${card.role}; pinned`;
        });
      } else if (ONLY.has('heads')) {
        await check(`${S.name}: a tap on the heads opens the roster (44 css px targets); a tap on a row shows that hero's card`, async () => {
          const cdp = await ctx.newCDPSession(page);
          const frame = () => page.evaluate(() => new Promise((r) => requestAnimationFrame(() => r())));
          const tap = async (x, y) => {
            await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y, id: 1, radiusX: 4, radiusY: 4, force: 1 }] });
            await frame(); await page.evaluate(() => window.__hc.step(1));
            await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
            await frame(); await page.evaluate(() => window.__hc.step(1));
          };
          const zones = (await page.evaluate(() => window.__hc.ui())).filter((x) => /^heads:roster:\d$/.test(x.id || ''));
          assert(zones.length, 'no roster zone');
          const small = zones.filter((z) => Math.min(z.css.w, z.css.h) < 44 - 0.01);
          assert(!small.length, 'small zones: ' + small.map((z) => `${z.id} ${z.css.w}x${z.css.h}`).join(', '));
          await tap(...mid(zones[0].css));
          assert(await page.evaluate(() => window.__hcApp.st.overlay) === 'roster', 'the roster did not open');
          const rows = (await page.evaluate(() => window.__hc.ui())).filter((x) => /^roster:(ally|enemy):\d$/.test(x.id || '') && x.kind === 'zone');
          const wantN = await page.evaluate(() => 1 + window.__hcApp.st.hud.m.allies.length + window.__hcApp.st.hud.m.enemies.length);
          assert(rows.length === wantN, `${rows.length} rows, want ${wantN}`);
          const smallRows = rows.filter((r) => Math.min(r.css.w, r.css.h) < 44 - 0.01);
          assert(!smallRows.length, 'small rows: ' + smallRows.map((r) => r.id).join(', '));
          assert(rows.every((r) => r.css.x >= 0 && r.css.y >= 0 && r.css.x + r.css.w <= S.width && r.css.y + r.css.h <= S.height), 'a row is off the screen');
          const row = rows.find((r) => r.id === 'roster:enemy:1');
          await tap(...mid(row.css));
          const res = await page.evaluate(() => { const st = window.__hcApp.st, c = st.card; return { overlay: st.overlay, card: c && { name: c.name, role: c.role }, want: st.hud.m.enemies[1].name }; });
          assert(res.overlay === null && res.card && res.card.name === res.want && res.card.role, JSON.stringify(res));
          await tap(S.width / 2, S.height / 2);
          return `${rows.length} rows; card ${res.card.name}, ${res.card.role}`;
        });
      }
    }

    if (ONLY.has('hud')) {
      // The checker itself: a name under a HUD box must not count. First on a synthetic box over a readable
      // label, then for real: the keep-out off and a hero moved under the bottom HUD panel.
      const h = await page.evaluate(async () => {
        const hc = window.__hc, app = window.__hcApp, R = app.renderer;
        if (!app.match) { await hc.start({ hero: 'brannoc', side: 'emberhold', seed: 4, bot: true, size: 5 }); for (let k = 0; k < 30 * 20; k++) { app.frameInput(1 / 30); app.step(1); } }
        app.st.pinned = null; app.st.itemHint = null; app.st.hint = null; app.banners.clear();
        hc.render(); hc.render();
        const fr0 = window.__hr.read();
        const ok0 = fr0.labels.find((l) => !l.why.length && !l.self);
        const fake = ok0 ? window.__hr.read([{ id: 'test-panel', css: ok0.css }]) : null;
        const synthetic = ok0 ? { name: ok0.text, flagged: !fake.heroes.find((x) => x.name === ok0.text).ok } : null;
        // real: the keep-out off, an ally moved so its bar sits under the bottom HUD panel
        const orig = R.setLabelKeepOut;
        R.setLabelKeepOut = function (r, n, p) { return orig.call(R, r, 0, p); };
        const m = app.match, w = m.ctx.world, f = w.f, me = m.player.id;
        // the largest fixed HUD panel; an ally's plate is steered onto its middle (the camera moves first, then
        // the ally, as the camera stops at the map edge), reading the plate where the frame drew it
        const panels = hc.ui().filter((x) => x.kind !== 'zone' && /^(hud:|minimap)/.test(x.id || '') && x.css.w >= 60 && x.css.h >= 40 && x.css.y > 70)
          .sort((a, b) => b.css.w * b.css.h - a.css.w * a.css.h);
        const panel = panels[0];
        let moved = null;
        const ally = m.heroes.find((x) => x.team === m.player.team && x.id !== me && w.alive(x.id));
        if (panel && ally) {
          const i = ally.id & 4095, name = window.__hr.read().heroes.find((x) => x.id === ally.id).name;
          const [tx, ty] = [panel.css.x + panel.css.w / 2, panel.css.y + panel.css.h / 2];
          let cam = [f.x[me & 4095], f.z[me & 4095]];
          for (let it = 0; it < 8; it++) {
            app.frameInput(1 / 30); app.step(1); hc.render(); hc.render();
            const l = hc.labels().find((x) => x.text === name);
            const ax = f.x[i], az = f.z[i], c0 = hc.toCss(ax, az), cx = hc.toCss(ax + 1, az), cz = hc.toCss(ax, az + 1);
            const c = l ? [l.css.x + l.css.w / 2, l.css.y + l.css.h / 2] : hc.toCss(ax, az, 2.5);
            const ex = tx - c[0], ey = ty - c[1];
            if (Math.abs(ex) < 6 && Math.abs(ey) < 4) break;
            const a11 = cx[0] - c0[0], a12 = cz[0] - c0[0], a21 = cx[1] - c0[1], a22 = cz[1] - c0[1], det = a11 * a22 - a12 * a21;
            const dx = (a22 * ex - a12 * ey) / det, dz = (a11 * ey - a21 * ex) / det;
            if (it < 3) { cam = [cam[0] - dx, cam[1] - dz]; hc.camera(cam[0], cam[1]); }
            else { f.x[i] += dx; f.z[i] += dz; }
          }
          app.frameInput(1 / 30); app.step(1); hc.render(); hc.render();
          const fr = window.__hr.read();
          const hh = fr.heroes.find((x) => x.id === ally.id), l = fr.labels.find((x) => x.text === hh.name);
          const on = l && l.css.x < panel.css.x + panel.css.w && panel.css.x < l.css.x + l.css.w && l.css.y < panel.css.y + panel.css.h && panel.css.y < l.css.y + l.css.h;
          moved = on ? { name: hh.name, panel: panel.id, label: { shown: l.shown, why: l.why }, flagged: !hh.ok, seen: hh.seen } : { none: true, label: l && l.css, panel: panel.css };
        }
        if (!moved) moved = { none: true, panels: panels.map((q) => [q.id, q.css]) };
        R.setLabelKeepOut = orig;
        hc.render(); hc.render();
        const fr2 = window.__hr.read();
        const back = moved && !moved.none ? fr2.heroes.find((x) => x.name === moved.name) : null;
        return { synthetic, moved, back: back && { ok: back.ok, why: back.why, hidden: back.hidden } };
      });
      await check(`${S.name}: hud: the readable check fails a name under a HUD panel`, async () => {
        assert(h.synthetic && h.synthetic.flagged, 'synthetic box over a label was not flagged: ' + JSON.stringify(h.synthetic));
        assert(h.moved && !h.moved.none && h.moved.label, 'could not put a labelled hero under the HUD: ' + JSON.stringify(h.moved));
        assert(h.moved.flagged, `${h.moved.name} under ${h.moved.panel} counted as labelled: ${JSON.stringify(h.moved.label)}`);
        return `synthetic: ${h.synthetic.name} flagged; real: ${h.moved.name} under ${h.moved.panel} flagged (${h.moved.label.why.join(', ')}); with the keep-out back: ${h.back && h.back.ok ? 'readable' : 'not readable ' + JSON.stringify(h.back)}`;
      });
      await check(`${S.name}: hud: with the keep-out on, the same hero's name moves off the panel (or the hero is hidden by it)`, async () => {
        assert(h.back && (h.back.ok || h.back.hidden), JSON.stringify(h.back));
        return h.back.ok ? 'readable off the panel' : 'the hero is under the panel itself: ' + h.back.why.join(', ');
      });
    }

    if (ONLY.has('bot')) {
      const r = await page.evaluate(async (seed) => {
        const hc = window.__hc, app = window.__hcApp;
        await hc.start({ hero: 'brannoc', side: 'emberhold', seed, bot: true, size: 5 });
        app.camera.setReducedMotion(true);
        app.st.hint = null;
        const m = app.match, w = m.ctx.world, f = w.f, mf = app.mirror.f;
        const casts = [];
        m.ctx.events.on('castStart', (e) => casts.push({ unit: e.unit, tick: m.ctx.tick }));
        let fight = null;
        for (let t = 0; t < 30 * 60 * 7 && !fight; t++) {
          app.frameInput(1 / 30); app.step(1);
          if (t % 15) continue;
          // w.alive keeps the slot of a hero waiting to respawn. Only living
          // heroes can count toward the three per side required for the fight.
          const hs = m.heroes.filter((h) => w.alive(h.id) && !f.dead[w.idx(h.id)]);
          for (const c of hs) {
            const cx = f.x[c.id & 4095], cz = f.z[c.id & 4095];
            const near = hs.filter((h) => Math.hypot(f.x[h.id & 4095] - cx, f.z[h.id & 4095] - cz) < 7);
            const a = near.filter((h) => h.team === 0).length, b = near.filter((h) => h.team === 1).length;
            const seen = near.filter((h) => mf.seen[h.id & 4095] === 1).length;
            const recent = casts.filter((k) => m.ctx.tick - k.tick < 60 && near.some((h) => h.id === k.unit)).length;
            if (a >= 3 && b >= 3 && seen >= 5 && recent >= 1) {
              const x = near.reduce((s, h) => s + f.x[h.id & 4095], 0) / near.length, z = near.reduce((s, h) => s + f.z[h.id & 4095], 0) / near.length;
              fight = { t, x, z, a, b, seen };
              break;
            }
          }
        }
        if (!fight) return { fight: null };
        const frames = [];
        for (let k = 0; k < 3; k++) {
          for (let j = 0; j < 6; j++) {
            app.frameInput(1 / 30); app.step(1);
            const hs = m.heroes.filter((h) => w.alive(h.id) && !f.dead[w.idx(h.id)] && mf.seen[h.id & 4095] === 1);
            const near = hs.filter((h) => Math.hypot(f.x[h.id & 4095] - fight.x, f.z[h.id & 4095] - fight.z) < 9);
            if (near.length) hc.camera(near.reduce((s, h) => s + f.x[h.id & 4095], 0) / near.length, near.reduce((s, h) => s + f.z[h.id & 4095], 0) / near.length);
            hc.render();
          }
          hc.render();
          const fr = window.__hr.read();
          const live = casts.filter((c) => m.ctx.tick - c.tick < 20).length;
          frames.push({ fr, live, time: m.ctx.tick / 30 });
        }
        return { fight, frames };
      }, BOT_SEED);
      await shot(page, `bot-${S.name}`);
      await check(`${S.name}: bot match (seed ${BOT_SEED}): a teamfight is found`, async () => {
        assert(r.fight, 'no teamfight in 7 minutes');
        return `at ${(r.fight.t / 30).toFixed(0)} s: ${r.fight.a} v ${r.fight.b} heroes within 7 tiles, ${r.fight.seen} seen`;
      });
      if (r.fight) {
        // a teamfight frame: at least 3 heroes on screen; every one readable
        for (let k = 0; k < r.frames.length; k++) {
          const F = r.frames[k];
          await check(`${S.name}: bot match frame ${k + 1} (${F.time.toFixed(1)} s, ${F.live} casts in the last 20 ticks): every seen hero readable`, async () => readableNote(F.fr, 3));
        }
      }
    }

    if (ONLY.has('follow')) {
      // The player's own follow camera (integration review): a real fight is often near the HUD (the kill feed,
      // the ally heads), where the 'bot' part's centred camera never looks. Seed 3, Hollin, Emberhold: the
      // player's first fight with 2+ seen enemies and 3+ allies within 7 tiles and 2+ casts in 30 ticks.
      const r = await page.evaluate(async () => {
        const hc = window.__hc, app = window.__hcApp;
        await hc.start({ hero: 'hollin', side: 'emberhold', seed: 3, bot: true, size: 5 });
        app.st.hint = null; // a player reads the first-match move hint for 25 s; it is long gone at a fight
        const m = app.match, w = m.ctx.world, f = w.f, mf = app.mirror.f, me = m.player.id;
        const casts = []; m.ctx.events.on('castStart', (e) => casts.push({ unit: e.unit, tick: m.ctx.tick }));
        let fight = null;
        for (let t = 0; t < 30 * 60 * 9 && !fight; t++) {
          app.frameInput(1 / 30); app.step(1);
          if (t % 10 || !w.alive(me) || f.dead[w.idx(me)]) continue;
          const px = f.x[me & 4095], pz = f.z[me & 4095];
          const hs = m.heroes.filter((h) => w.alive(h.id) && !f.dead[w.idx(h.id)] && Math.hypot(f.x[h.id & 4095] - px, f.z[h.id & 4095] - pz) < 7);
          const en = hs.filter((h) => h.team !== m.player.team && mf.seen[h.id & 4095] === 1).length, al = hs.length - hs.filter((h) => h.team !== m.player.team).length;
          if (en >= 2 && al >= 3 && casts.filter((c) => m.ctx.tick - c.tick < 30).length >= 2) fight = { t, en, al };
        }
        if (!fight) return { fight: null };
        const frames = [];
        for (let k = 0; k < 4; k++) {
          for (let j = 0; j < 5; j++) { app.frameInput(1 / 30); app.step(1); hc.render(); }
          frames.push({ fr: window.__hr.read(), time: m.ctx.tick / 30 });
        }
        return { fight, frames };
      });
      await shot(page, `follow-${S.name}`);
      await check(`${S.name}: own camera (seed 3, Hollin): the player's fight is found`, async () => {
        assert(r.fight, 'no fight in 9 minutes');
        return `at ${(r.fight.t / 30).toFixed(0)} s: ${r.fight.en} enemies seen, ${r.fight.al} allies within 7 tiles`;
      });
      if (r.fight) for (let k = 0; k < r.frames.length; k++) {
        const F = r.frames[k];
        await check(`${S.name}: own camera frame ${k + 1} (${F.time.toFixed(1)} s): every seen hero readable`, async () => readableNote(F.fr, 2));
      }
    }

    await check(`${S.name}: no page errors`, async () => { assert(!errors.length, errors.slice(0, 3).join(' | ')); });
    await ctx.close();
  }
  await browser.close();
  console.log(`\n${passed} passed, ${failed} failed`);
  process.exit(failed ? 1 : 0);
}
main().catch((e) => { console.error(e); process.exit(1); });
