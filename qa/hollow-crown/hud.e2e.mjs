// HUD checks for Hollow Crown (package G5) in headless Chromium with SwiftShader.
// Run (site served on 8765): node qa/hollow-crown/hud.e2e.mjs
// Env: SITE_URL (default http://127.0.0.1:8765), SHOTS=<dir> (default games/hollow-crown/log/shots/g5).
// The G5 preview page (game/ui/preview.html?test&screen=match) draws the HUD of a made-up match with
// every field filled. At 1280x720 (mouse), 390x844 and 844x390 (phones at DPR 2, touch), each without
// and with safe-area insets (a notch and a home bar):
//  - every BIBLE 13 HUD element is drawn: score, clock and sun-moon dial; allied and enemy heads with
//    HP bars; the minimap; the hero panel (portrait, level, XP ring, HP, mana, trait, Q W E R with
//    ranks, mana cost, cooldown, "+"); six items and gold; the kill feed; an event banner; on touch
//    the stick zone, attack, Q W E R, items, Hold Fast, shop and pause;
//  - every widget lies inside the safe area and inside its own HUD block; no two blocks (and no
//    touch controls) overlap (bounding boxes from window.__hc);
//  - the shop and the scoreboard open inside the safe area;
//  - text comes only from the pixel fonts: no canvas fillText, no page text outside the canvas, and
//    every pixel on the canvas is a palette or UI color (smooth fonts would add blended colors).
// Art pixel size (CR-style R1 19): at 1280x720 the portrait, every head and every ability icon has
// 3 device px (one UI px, the world's pixel) as its most common run, and under 20% of its cells
// form a 2-color checker (the critic's method: cells every 6 px equal to the diagonal neighbour and
// unlike the side neighbours).
// Live match (CR-game R1 13): the same layout checks in a real bot match of game/main.js at the three
// sizes: widgets inside the safe area, no overlap of HUD blocks and touch controls, touch controls at
// least 44 css px, landscape item slots clear of the middle of the world view, portrait enemy heads
// in the top bar.
// Over-unit bars, damage numbers and ground markers are drawn in the world (render worldui and the
// view), not by G5, and are not checked here.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const SITE = process.env.SITE_URL || 'http://127.0.0.1:8765';
const SHOTS = process.env.SHOTS || path.join(ROOT, 'games/hollow-crown/log/shots/g5');
const ARGS = ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'];
const SIZES = [
  { name: '1280x720', width: 1280, height: 720, dpr: 1, touch: false, insets: [0, 0, 0, 0] },
  { name: '390x844', width: 390, height: 844, dpr: 2, touch: true, insets: [47, 0, 34, 0] },
  { name: '844x390', width: 844, height: 390, dpr: 2, touch: true, insets: [0, 47, 21, 47] },
];

let passed = 0, failed = 0;
async function check(name, fn) {
  try { const note = await fn(); passed++; console.log('ok   ' + name + (note ? '\n     ' + note : '')); }
  catch (e) { failed++; console.log('FAIL ' + name + '\n     ' + (e && e.message)); }
}
const assert = (ok, msg) => { if (!ok) throw new Error(msg); };
const overlap = (a, b) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
const inside = (r, s) => r.x >= s.x && r.y >= s.y && r.x + r.w <= s.x + s.w && r.y + r.h <= s.y + s.h;
const fmt = (r) => `${r.x},${r.y} ${r.w}x${r.h}`;

const COMMON = ['hud:score', 'hud:score:0', 'hud:score:1', 'hud:dial', 'hud:ally:0', 'hud:ally:0:hp', 'hud:ally:1', 'hud:ally:2', 'hud:ally:3',
  'hud:enemy:0', 'hud:enemy:0:hp', 'hud:enemy:1', 'hud:enemy:2', 'hud:enemy:3', 'hud:enemy:4', 'minimap', 'hud:hero', 'hud:portrait', 'hud:hp', 'hud:mana',
  'hud:trait', 'hud:gold', 'banner', 'banner:text', 'feed:0:victim', 'feed:1:killer'];
const DESKTOP = ['hud:ability:Q', 'hud:ability:W', 'hud:ability:E', 'hud:ability:R', 'hud:ability:W:cd', 'hud:level:Q', 'hud:items',
  'hud:item:1', 'hud:item:2', 'hud:item:3', 'hud:item:4', 'hud:item:5', 'hud:item:6', 'hud:item:3:cd'];
const TOUCH = ['touch:Q', 'touch:W', 'touch:E', 'touch:R', 'touch:attack', 'touch:item1', 'touch:item2', 'touch:item3', 'touch:item4',
  'touch:item5', 'touch:item6', 'touch:holdFast', 'touch:shop', 'touch:pause'];

// Which HUD block a widget belongs to (null: a touch control, checked as its own block).
function blockOf(id, touch) {
  if (/^hud:(score|dial)/.test(id)) return 'score';
  if (id.startsWith('hud:ally')) return 'allies';
  if (id.startsWith('hud:enemy')) return 'enemies';
  if (id.startsWith('feed')) return 'feed';
  if (id.startsWith('banner')) return 'banner';
  if (id.startsWith('minimap')) return 'minimap';
  if (/^hud:(item|gold)/.test(id)) return touch ? 'hero' : 'items';
  if (id.startsWith('hud:')) return 'hero';
  return null;
}

async function main() {
  const { chromium } = require('playwright');
  const browser = await chromium.launch({ args: ARGS });
  fs.mkdirSync(SHOTS, { recursive: true });
  for (const S of SIZES) {
    const ctx = await browser.newContext({ viewport: { width: S.width, height: S.height }, deviceScaleFactor: S.dpr, hasTouch: S.touch, isMobile: S.touch });
    const page = await ctx.newPage();
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
    await page.goto(SITE + '/hollow-crown/game/ui/preview.html?test&screen=match&safe=0,0,0,0');
    await page.waitForFunction(() => window.__hc && window.__hc.flowLog, null, { timeout: 60000 });
    for (const inset of [false, true]) {
      if (inset && !S.insets.some(Boolean)) continue;
      const tag = `${S.name}${inset ? ' with insets ' + S.insets.join(',') : ''}`;
      const shot = await page.evaluate((ins) => { window.__hc.setSafe(...ins); window.__hc.overlay(null); window.__hc.step(2); return true; }, inset ? S.insets : [0, 0, 0, 0]);
      assert(shot, 'step');
      const data = await page.evaluate(() => ({ hud: window.__hc.hud(), widgets: window.__hc.ui(), layout: window.__hc.layout(), state: window.__hc.state() }));
      const { hud, widgets, layout } = data;
      const safe = layout.safe;
      const ids = new Set(widgets.map((w) => w.id));
      await page.screenshot({ path: path.join(SHOTS, `hud-${S.name}${inset ? '-insets' : ''}.png`) });

      await check(`${tag}: ${S.touch ? 'touch' : 'mouse'} HUD has every BIBLE 13 element`, async () => {
        assert(hud && hud.touch === S.touch, `touch HUD ${hud && hud.touch}, want ${S.touch}`);
        const want = [...COMMON, ...(S.touch ? TOUCH : DESKTOP)];
        const missing = want.filter((id) => !ids.has(id));
        assert(!missing.length, 'missing ' + missing.join(', '));
        if (S.touch) assert(hud.tl.stickZone && hud.tl.stickZone.w >= 44 && hud.tl.cancel, 'stick zone or cancel missing');
        return `${want.length} elements, ${widgets.length} widgets`;
      });
      await check(`${tag}: every widget inside the safe area`, async () => {
        const out = widgets.filter((w) => !inside(w, safe));
        assert(!out.length, out.slice(0, 4).map((w) => `${w.id || w.kind} ${fmt(w)}`).join('; ') + ` (safe ${fmt(safe)})`);
        const blocks = Object.entries(hud.ui).filter(([, r]) => !inside(r, safe));
        assert(!blocks.length, 'blocks outside: ' + blocks.map(([k, r]) => k + ' ' + fmt(r)).join('; '));
        return `safe ${fmt(safe)} UI px`;
      });
      await check(`${tag}: widgets inside their blocks; no blocks or touch controls overlap`, async () => {
        const stray = [];
        for (const w of widgets) {
          if (!w.id) continue;
          const b = blockOf(w.id, S.touch);
          if (b && hud.ui[b] && !inside(w, hud.ui[b])) stray.push(`${w.id} ${fmt(w)} not in ${b} ${fmt(hud.ui[b])}`);
        }
        assert(!stray.length, stray.slice(0, 4).join('; '));
        const boxes = Object.entries(hud.ui).map(([k, r]) => ({ k, ...r }));
        for (const w of widgets) if (w.id && /^touch:[^:]+$/.test(w.id) && w.kind === 'panel') boxes.push({ k: w.id, x: w.x, y: w.y, w: w.w, h: w.h });
        const hits = [];
        for (let i = 0; i < boxes.length; i++) for (let j = i + 1; j < boxes.length; j++) if (overlap(boxes[i], boxes[j])) hits.push(`${boxes[i].k} ${fmt(boxes[i])} x ${boxes[j].k} ${fmt(boxes[j])}`);
        assert(!hits.length, hits.slice(0, 4).join('; '));
        return `${boxes.length} boxes`;
      });
      await check(`${tag}: shop and scoreboard open inside the safe area`, async () => {
        const res = [];
        for (const o of ['shop', 'scoreboard']) {
          const ws = await page.evaluate((name) => { window.__hc.overlay(name); window.__hc.step(1); return window.__hc.ui(); }, o);
          const mine = ws.filter((w) => w.id && w.id.startsWith(o));
          assert(mine.length > 3, `${o}: ${mine.length} widgets`);
          const out = mine.filter((w) => !inside(w, safe));
          assert(!out.length, `${o}: ` + out.slice(0, 3).map((w) => `${w.id} ${fmt(w)}`).join('; '));
          res.push(`${o} ${mine.length}`);
          if (!inset) await page.screenshot({ path: path.join(SHOTS, `hud-${S.name}-${o}.png`) });
        }
        await page.evaluate(() => { window.__hc.overlay(null); window.__hc.step(1); });
        return res.join(', ') + ' widgets';
      });
    }
    await check(`${S.name}: text only from the pixel fonts`, async () => {
      const r = await page.evaluate(() => ({
        fillText: window.__hc.fillText(), text: document.body.innerText.trim(), colors: window.__hc.colors(),
        labels: window.__hc.ui().filter((w) => w.kind === 'label').length,
        elements: [...document.body.querySelectorAll('*')].map((e) => e.tagName.toLowerCase()).join(','),
      }));
      assert(r.fillText === 0, `fillText called ${r.fillText} times`);
      assert(r.text === '', 'page text: ' + r.text.slice(0, 80));
      assert(r.labels >= 3, 'only ' + r.labels + ' labels drawn');
      assert(r.colors.offPixels === 0, `${r.colors.offPixels} pixels off the palette: ` + JSON.stringify(r.colors.off.slice(0, 5)));
      return `${r.labels} pixel-font labels, ${r.colors.distinct} colors all in the palette, elements ${r.elements}`;
    });
    if (S.name === '1280x720') await check(`${S.name}: portrait, heads and ability icons drawn at one UI px per art px, no checker fill`, async () => {
      await page.evaluate(() => { window.__hc.setSafe(0, 0, 0, 0); window.__hc.overlay(null); window.__hc.step(2); });
      const res = await page.evaluate(() => {
        const L = window.__hc.layout(), k = L.cssPerUi * devicePixelRatio;
        const src = document.querySelector('canvas');
        const c = document.createElement('canvas'); c.width = src.width; c.height = src.height;
        const g = c.getContext('2d'); g.drawImage(src, 0, 0);
        const d = g.getImageData(0, 0, c.width, c.height).data;
        const at = (x, y) => { const i = (y * c.width + x) * 4; return (d[i] << 16) | (d[i + 1] << 8) | d[i + 2]; };
        const want = /^(hud:enemy:\d|hud:ally:\d|hud:portrait|hud:ability:[QWER]:icon)$/;
        return window.__hc.ui().filter((w) => w.kind === 'icon' && want.test(w.id)).map((w) => {
          const x0 = Math.round(w.x * k), y0 = Math.round(w.y * k), W = Math.round(w.w * k), H = Math.round(w.h * k);
          const runs = new Map();
          for (let y = y0; y < y0 + H; y++) { let r = 1; for (let x = x0 + 1; x < x0 + W; x++) { if (at(x, y) === at(x - 1, y)) r++; else { runs.set(r, (runs.get(r) || 0) + 1); r = 1; } } runs.set(r, (runs.get(r) || 0) + 1); }
          const run = [...runs].sort((a, b) => b[1] - a[1])[0][0];
          const gw = Math.floor(W / 6), gh = Math.floor(H / 6);
          const cell = (i, j) => at(x0 + i * 6 + 3, y0 + j * 6 + 3);
          let n = 0, ch = 0;
          for (let j = 0; j < gh - 1; j++) for (let i = 0; i < gw - 1; i++) { n++; const a = cell(i, j); if (a === cell(i + 1, j + 1) && a !== cell(i + 1, j) && a !== cell(i, j + 1)) ch++; }
          return { id: w.id, run, checker: n ? (100 * ch) / n : 0, k };
        });
      });
      assert(res.length >= 14, `${res.length} icons found`);
      const k = res[0].k;
      const bad = res.filter((r) => r.run !== k || r.checker >= 20);
      assert(!bad.length, bad.map((r) => `${r.id} run ${r.run} px, checker ${r.checker.toFixed(1)}%`).join('; '));
      const worst = res.reduce((a, b) => (b.checker > a.checker ? b : a));
      return `${res.length} icons, most common run ${k} px each, worst checker ${worst.checker.toFixed(1)}% (${worst.id})`;
    });
    await check(`${S.name}: no page errors`, async () => { assert(!errors.length, errors.slice(0, 3).join(' | ')); });
    await ctx.close();
  }
  if (process.env.LIVE !== '0') await liveMatch(browser);
  await browser.close();
  console.log(`\n${passed} passed, ${failed} failed`);
  process.exit(failed ? 1 : 0);
}
// The HUD in a live bot match of game/main.js (not the preview page).
async function liveMatch(browser) {
  for (const S of SIZES) {
    const ctx = await browser.newContext({ viewport: { width: S.width, height: S.height }, deviceScaleFactor: S.dpr, hasTouch: S.touch, isMobile: S.touch });
    const page = await ctx.newPage();
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await page.goto(SITE + '/hollow-crown/?test&seed=1&quality=low');
    await page.waitForFunction(() => window.__hc && window.__hc.ready, null, { timeout: 120000 });
    await page.evaluate(() => window.__hc.ready);
    await page.evaluate(() => window.__hc.start({ side: 'emberhold', hero: 'brannoc', bot: true, seed: 1 }));
    await page.evaluate(() => { window.__hc.step(300); window.__hc.render(); });
    const { widgets, layout } = await page.evaluate(() => ({ widgets: window.__hc.ui(), layout: window.__hc.layout() }));
    await page.screenshot({ path: path.join(SHOTS, `live-${S.name}.png`) });
    await check(`live match ${S.name}: HUD inside the safe area, blocks apart, touch controls at least 44 css px`, async () => {
      const safe = layout.safe;
      const out = widgets.filter((w) => w.id && (w.id.startsWith('hud:') || w.id.startsWith('touch:') || w.id === 'minimap') && !inside(w, safe));
      assert(!out.length, 'outside: ' + out.slice(0, 4).map((w) => `${w.id} ${fmt(w)}`).join('; '));
      const blocks = widgets.filter((w) => w.id && (/^touch:[^:]+$/.test(w.id) && w.kind === 'panel' || /^hud:(score|hero|items)$/.test(w.id) || w.id === 'minimap' || /^hud:(ally|enemy):\d$/.test(w.id) && w.kind === 'icon'));
      const hits = [];
      for (let i = 0; i < blocks.length; i++) for (let j = i + 1; j < blocks.length; j++) if (overlap(blocks[i], blocks[j])) hits.push(`${blocks[i].id} x ${blocks[j].id}`);
      assert(!hits.length, hits.slice(0, 4).join('; '));
      const small = widgets.filter((w) => /^touch:[^:]+$/.test(w.id || '') && w.kind === 'panel' && w.id !== 'touch:knob' && Math.min(w.css.w, w.css.h) < 44 - 0.01);
      assert(!small.length, 'small: ' + small.map((w) => `${w.id} ${w.css.w}x${w.css.h}`).join(', '));
      assert(!errors.length, errors.slice(0, 2).join(' | '));
      return `${blocks.length} blocks, ${widgets.length} widgets, layout ${layout.name}`;
    });
    if (S.touch) await check(`live match ${S.name}: ${S.width > S.height ? 'item slots in the right margin, clear of the middle' : 'enemy heads in the top bar'}`, async () => {
      if (S.width > S.height) {
        const items = widgets.filter((w) => /^touch:item\d$/.test(w.id || '') && w.kind === 'panel');
        assert(items.length === 6, `${items.length} item slots`);
        const mid = { x: S.width * 0.2, y: S.height * 0.3, w: S.width * 0.55, h: S.height * 0.4 };
        const inMid = items.filter((w) => overlap(w.css, mid));
        assert(!inMid.length, inMid.map((w) => `${w.id} ${fmt(w.css)}`).join('; ') + ' cross the middle ' + fmt(mid));
        const left = Math.min(...items.map((w) => w.css.x));
        assert(left >= S.width * 0.75, `item block starts at x ${left.toFixed(0)} css`);
        return `item block x ${left.toFixed(0)} to ${Math.max(...items.map((w) => w.css.x + w.css.w)).toFixed(0)} css, y ${Math.min(...items.map((w) => w.css.y)).toFixed(0)} to ${Math.max(...items.map((w) => w.css.y + w.css.h)).toFixed(0)} css`;
      }
      const heads = widgets.filter((w) => /^hud:enemy:\d$/.test(w.id || '') && w.kind === 'icon');
      assert(heads.length >= 3, `${heads.length} enemy heads`);
      const bottom = Math.max(...heads.map((w) => w.css.y + w.css.h));
      // the top bar: down to the bottom of the right button column (Hold Fast, shop, pause)
      const col = widgets.find((w) => w.id === 'touch:pause' && w.kind === 'panel');
      const barBottom = col.css.y + col.css.h;
      assert(bottom <= barBottom + 1, `enemy heads end at y ${bottom.toFixed(0)} css, top bar at ${barBottom.toFixed(0)}`);
      return `enemy heads y ${Math.min(...heads.map((w) => w.css.y)).toFixed(0)} to ${bottom.toFixed(0)} css (top bar bottom ${barBottom.toFixed(0)}, screen ${S.height})`;
    });
    await ctx.close();
  }
}

main().catch((e) => { console.error(e); process.exit(1); });
