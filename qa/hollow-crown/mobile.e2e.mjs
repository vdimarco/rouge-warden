// Phone checks for Hollow Crown (Mobile package, 2026-12-11) in headless Chromium with SwiftShader.
// Run (site served on 8765): NODE_PATH=/opt/node22/lib/node_modules node qa/hollow-crown/mobile.e2e.mjs
// Env: SITE_URL (default http://127.0.0.1:8765), DPR (list, default 1,2), SIZES (match sizes, default
// 390x844,844x390,360x640,320x568), MENU_SIZES (default the match sizes and 750x342,640x360,568x320),
// SHOTS (default games/hollow-crown/log/shots/mobile/after), NOMENU=1, NOMATCH=1, PIXELS (pixel size, default high),
// QUALITY (graphics level, default low; Low keeps the classic grid, so QUALITY=medium checks the fine phone view).
// Touch emulation (hasTouch, isMobile), touches sent through the DevTools protocol.
// In a match (?test, quality low, Brannoc, Emberhold, seed 3), at each match size and DPR:
//  1. camera: the view shows at least as many tiles per screen height as 1280x720 does (measured
//     on a desktop page in the same run), and the player's hero (feet and head) is on screen and
//     under no HUD block, at the start, after a tap move and after 4 s of walking;
//  2. and 3. world share: the part of the screen no lasting HUD block covers (feed, banner, hint and
//     cancel are left out) is at least 60% in portrait and 65% in landscape;
//  4. every touch target (touch controls, the hero strip, the minimap) is at least 44 css px on its
//     shorter side;
//  5. the first-match hint shows ("Tap the ground to move"), a tap on the ground gives a move order
//     with a pulse marker at the order point, and the hint goes after the first move.
// Menus (title, side, pick, settings, keys, how to play, pause, result) at each menu size: no word
// cut (FIT.cuts of game/ui/widgets.js stays 0), every label inside the safe area, no two labels
// overlap, no label half over a button, button words fit their button, focusable widgets at least
// 44 css px.
// Shots: match-<size>[-dpr1].png, pick-<size>.png and the other menus (css px scale).
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const SITE = process.env.SITE_URL || 'http://127.0.0.1:8765';
const PIXELS = process.env.PIXELS || 'high'; // pixel size of the game page (high: the players' default since 2026-12-14)
const SHOTS = process.env.SHOTS || path.join(ROOT, 'games/hollow-crown/log/shots/mobile/after');
const ARGS = ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'];
const parse = (v) => v.split(',').filter(Boolean).map((t) => { const [w, h] = t.split('x').map(Number); return { name: t, width: w, height: h }; });
const MATCH = parse(process.env.SIZES || '390x844,844x390,360x640,320x568');
const MENUS = parse(process.env.MENU_SIZES || (process.env.SIZES || '390x844,844x390,360x640,320x568') + ',750x342,640x360,568x320');
const DPRS = (process.env.DPR || '1,2').split(',').map(Number);
const MIN = 44;

let passed = 0, failed = 0;
const results = [];
async function check(name, fn) {
  try { const note = await fn(); passed++; console.log('ok   ' + name + (note ? '\n     ' + note : '')); }
  catch (e) { failed++; console.log('FAIL ' + name + '\n     ' + (e && e.message)); }
}
const assert = (ok, msg) => { if (!ok) throw new Error(msg); };
const overlap = (a, b) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
const inside = (r, s, e = 0) => r.x >= s.x - e && r.y >= s.y - e && r.x + r.w <= s.x + s.w + e && r.y + r.h <= s.y + s.h + e;
const inRect = (p, r) => p[0] >= r.x && p[1] >= r.y && p[0] < r.x + r.w && p[1] < r.y + r.h;
const fmt = (r) => `${r.x.toFixed(0)},${r.y.toFixed(0)} ${r.w.toFixed(0)}x${r.h.toFixed(0)}`;

// Share of the W x H css screen no rect covers (1 css px grid).
function freeShare(rects, W, H) {
  const cov = new Uint8Array(W * H);
  for (const r of rects) {
    const x0 = Math.max(0, Math.floor(r.x)), y0 = Math.max(0, Math.floor(r.y));
    const x1 = Math.min(W, Math.ceil(r.x + r.w)), y1 = Math.min(H, Math.ceil(r.y + r.h));
    for (let y = y0; y < y1; y++) cov.fill(1, y * W + x0, y * W + x1);
  }
  let n = 0;
  for (let i = 0; i < cov.length; i++) n += cov[i];
  return 1 - n / (W * H);
}

async function open(browser, S, dpr, touch = true) {
  const ctx = await browser.newContext({ viewport: { width: S.width, height: S.height }, deviceScaleFactor: dpr, hasTouch: touch, isMobile: touch });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  await page.goto(SITE + '/hollow-crown/?test&seed=3&quality=' + (process.env.QUALITY || 'low') + '&pixels=' + PIXELS);
  await page.waitForFunction(() => window.__hc && window.__hc.ready, null, { timeout: 120000 });
  await page.evaluate(() => window.__hc.ready);
  return { ctx, page, errors };
}

async function desktopTiles(browser) {
  const { ctx, page } = await open(browser, { width: 1280, height: 720 }, 1, false);
  await page.evaluate(() => window.__hc.start({ side: 'emberhold', hero: 'brannoc', seed: 3 }));
  await page.evaluate(() => window.__hc.step(2));
  const c = await page.evaluate(() => window.__hc.cameraInfo());
  await ctx.close();
  return { tilesH: (c.lowRes[1] - 2) * c.texelWorld, tilesW: (c.lowRes[0] - 2) * c.texelWorld };
}

// ---------- match ----------
async function matchChecks(browser, S, dpr, desk) {
  const tag = `${S.name} dpr ${dpr}`;
  const portrait = S.height > S.width;
  const { ctx, page, errors } = await open(browser, S, dpr);
  const cdp = await ctx.newCDPSession(page);
  const frame = () => page.evaluate(() => new Promise((r) => requestAnimationFrame(() => r())));
  const touch = async (type, pts) => { await cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts }); await frame(); };
  const tap = async (x, y) => { await touch('touchStart', [{ x, y, id: 1, radiusX: 4, radiusY: 4, force: 1 }]); await touch('touchEnd', []); };
  const step = (n) => page.evaluate((k) => window.__hc.step(k), n);
  await page.evaluate(() => window.__hc.start({ side: 'emberhold', hero: 'brannoc', seed: 3 }));
  await step(30);
  const read = () => page.evaluate(() => ({ cam: window.__hc.cameraInfo(), hero: window.__hc.heroScreen ? window.__hc.heroScreen() : null, hud: window.__hc.hudRects ? window.__hc.hudRects() : null, widgets: window.__hc.ui(), layout: window.__hc.layout(), hint: window.__hc.hint ? window.__hc.hint() : null }));
  // The baseline tree has no hudRects or heroScreen hooks: rects from the widgets, the hero from
  // project() at height 0 (before numbers only).
  const fallback = (r) => {
    if (!r.hud) {
      const want = (w) => (/^hud:(score|hero|items)$/.test(w.id || '') && w.kind !== 'label') || (w.id === 'minimap' && w.kind !== 'label') || (/^touch:[^:]+$/.test(w.id || '') && w.kind === 'panel' && w.id !== 'touch:knob' && w.id !== 'touch:cancel') || /^hud:(ally|enemy):\d(:hp)?$/.test(w.id || '');
      r.hud = { rects: r.widgets.filter(want).map((w) => ({ k: w.id, ...w.css })) };
    }
    return r;
  };
  const heroFallback = async (r) => {
    if (r.hero) return r;
    r.hero = await page.evaluate(() => {
      const s = window.__hc.state(), h = s.heroes.find((x) => x.self), c = window.__hc.cameraInfo();
      const cv = document.querySelector('canvas'), k = cv.width / cv.clientWidth, view = [c.lowRes[0] - 2, c.lowRes[1] - 2];
      const css = (y) => { const p = window.__hc.project(h.x, y, h.z); return [((p[0] - 1) * c.scale) / k, ((p[1] - 1 - view[1]) * c.scale + cv.height) / k]; };
      return { feet: css(0), head: css(2), x: h.x, z: h.z };
    });
    return r;
  };
  let r = await heroFallback(fallback(await read()));
  const file = `match-${S.name}${dpr === 1 ? '-dpr1' : ''}.png`;
  await page.screenshot({ path: path.join(SHOTS, file), scale: 'css' });
  const rects = (r.hud && r.hud.rects) || [];
  const free = freeShare(rects, S.width, S.height);
  const rec = { size: S.name, dpr, free: +(100 * free).toFixed(1), tilesH: +((r.cam.lowRes[1] - 2) * r.cam.texelWorld).toFixed(2), tilesW: +((r.cam.lowRes[0] - 2) * r.cam.texelWorld).toFixed(2), ppt: +(1 / r.cam.texelWorld).toFixed(2) };
  results.push(rec);
  const heroClear = (h) => {
    assert(h, 'no hero position');
    for (const [name, p] of [['feet', h.feet], ['head', h.head]]) {
      assert(p[0] >= 0 && p[1] >= 0 && p[0] < S.width && p[1] < S.height, `hero ${name} off screen at ${p.map((v) => v.toFixed(0))}`);
      const hit = rects.find((q) => inRect(p, q));
      assert(!hit, `hero ${name} at ${p.map((v) => v.toFixed(0))} under ${hit && hit.k} ${hit && fmt(hit)}`);
    }
    return `hero feet ${h.feet.map((v) => v.toFixed(0))} css`;
  };
  await check(`${tag}: view shows at least the desktop tiles per screen height; hero on screen, under no HUD block`, async () => {
    assert(rec.tilesH >= desk.tilesH - 0.01, `${rec.tilesH} tiles per screen height, desktop 1280x720 ${desk.tilesH.toFixed(2)}`);
    return `${rec.tilesH} x ${rec.tilesW} tiles (h x w; desktop ${desk.tilesH.toFixed(2)} x ${desk.tilesW.toFixed(2)}), ${rec.ppt} px a tile; ` + heroClear(r.hero);
  });
  await check(`${tag}: world free of HUD at least ${portrait ? 60 : 65}% of the screen`, async () => {
    assert(rects.length >= 10, `${rects.length} HUD rects`);
    assert(free >= (portrait ? 0.6 : 0.65), `${rec.free}% free`);
    return `${rec.free}% free (${rects.length} blocks and controls)`;
  });
  await check(`${tag}: touch targets at least ${MIN} css px; HUD inside the safe area`, async () => {
    const targets = r.widgets.filter((w) => ((/^touch:[^:]+$/.test(w.id || '') && w.kind === 'panel' && w.id !== 'touch:knob') || (w.id === 'hud:hero' && w.kind === 'button') || (w.id === 'minimap' && w.kind !== 'label')));
    assert(targets.length >= 11, `${targets.length} targets`);
    let bagNote = '';
    const bag = targets.find((w) => w.id === 'touch:bag');
    if (bag) { // folded items: the bag opens the item row, 44 css px slots, and closes it again
      await tap(bag.css.x + bag.css.w / 2, bag.css.y + bag.css.h / 2); await step(1);
      const open = await page.evaluate(() => window.__hc.ui().filter((w) => /^touch:item\d$/.test(w.id || '') && w.kind === 'panel'));
      assert(open.length === 6, `bag opened ${open.length} item slots`);
      const tiny = open.filter((w) => Math.min(w.css.w, w.css.h) < MIN - 0.01);
      assert(!tiny.length, 'small item slots ' + tiny.map((w) => w.id).join(', '));
      await tap(bag.css.x + bag.css.w / 2, bag.css.y + bag.css.h / 2); await step(1);
      const shut = await page.evaluate(() => window.__hc.ui().filter((w) => /^touch:item\d$/.test(w.id || '') && w.kind === 'panel').length);
      assert(shut === 0, `bag did not close (${shut} slots)`);
      bagNote = '; items folded: the bag opens 6 slots and closes them';
    }
    const small = targets.filter((w) => Math.min(w.css.w, w.css.h) < MIN - 0.01);
    assert(!small.length, small.map((w) => `${w.id} ${w.css.w.toFixed(0)}x${w.css.h.toFixed(0)}`).join(', '));
    const safe = r.layout.safe;
    const out = r.widgets.filter((w) => w.id && /^(hud:|touch:|minimap|hint:)/.test(w.id) && !inside(w, safe));
    assert(!out.length, out.slice(0, 3).map((w) => `${w.id} ${fmt(w)}`).join('; '));
    return `${targets.length} targets, smallest ${Math.min(...targets.map((w) => Math.min(w.css.w, w.css.h))).toFixed(0)} css px${bagNote}`;
  });
  await check(`${tag}: first-match hint shows`, async () => {
    const hint = r.widgets.filter((w) => /^hint:/.test(w.id || ''));
    assert(hint.some((w) => w.id === 'hint:move'), 'no hint panel');
    const box = hint.find((w) => w.id === 'hint:move');
    const lines = hint.filter((w) => w.kind === 'label');
    assert(lines.length >= 2 && lines.every((l) => inside(l, box)), 'hint lines outside the panel');
    return `${lines.length} lines, panel ${fmt(box.css)} css`;
  });
  // A tap on the ground, away from the hero, in the clear part of the screen.
  await check(`${tag}: a tap on the ground moves the hero and shows a pulse there; the hint goes`, async () => {
    const h = r.hero.feet;
    let pt = null;
    for (const [dx, dy] of [[0, -90], [70, -60], [-70, -60], [90, 0], [-90, 0], [0, 70]]) {
      const p = [h[0] + dx, h[1] + dy];
      if (p[0] < 10 || p[1] < 10 || p[0] > S.width - 10 || p[1] > S.height - 10) continue;
      if (rects.some((q) => inRect(p, { x: q.x - 6, y: q.y - 6, w: q.w + 12, h: q.h + 12 }))) continue;
      if (r.widgets.some((w) => w.id === 'hint:move' && inRect(p, w.css))) continue;
      pt = p; break;
    }
    assert(pt, 'no clear ground point near the hero');
    const before = await page.evaluate(() => window.__hc.commands().length);
    await tap(pt[0], pt[1]);
    await step(1);
    const res = await page.evaluate((n) => ({ cmds: window.__hc.commands().slice(n), pulse: window.__hc.pulse ? window.__hc.pulse() : null }), before);
    const tapC = res.cmds.find((c) => c.type === 'tap');
    assert(tapC && tapC.did && tapC.did.type === 'move', 'tap gave ' + JSON.stringify(res.cmds.map((c) => [c.type, c.did && c.did.type])));
    assert(res.pulse && Math.hypot(res.pulse.x - tapC.did.x, res.pulse.z - tapC.did.z) < 0.01, 'pulse ' + JSON.stringify(res.pulse));
    await page.screenshot({ path: path.join(SHOTS, `tap-${S.name}${dpr === 1 ? '-dpr1' : ''}.png`), scale: 'css' });
    await step(120);
    r = await heroFallback(fallback(await read()));
    const gone = !r.widgets.some((w) => w.id === 'hint:move');
    assert(gone, 'hint still shown 4 s after the move');
    return `tap at ${pt.map((v) => v.toFixed(0))} css -> move to ${tapC.did.x.toFixed(1)}, ${tapC.did.z.toFixed(1)}; pulse shown; hint gone`;
  });
  await check(`${tag}: after walking the hero is still on screen and under no HUD block`, async () => heroClear(r.hero));
  await check(`${tag}: no page errors`, async () => { assert(!errors.length, errors.slice(0, 3).join(' | ')); });
  await ctx.close();
}

// ---------- menus ----------
const SCREENS = [
  ['title', {}], ['side', {}], ['pick', { side: 'emberhold' }], ['settings', {}], ['settings-keys', { page: 'keys' }], ['howto', {}],
];
async function menuChecks(browser, S, dpr) {
  const tag = `${S.name} dpr ${dpr}`;
  const { ctx, page, errors } = await open(browser, S, dpr);
  const hasGoto = await page.evaluate(() => typeof window.__hc.goto === 'function');
  const shots = async (name) => { if (dpr === 2 || DPRS.length === 1) await page.screenshot({ path: path.join(SHOTS, `${name}-${S.name}.png`), scale: 'css' }); };
  const measure = async () => page.evaluate(async () => {
    const W = await import('/hollow-crown/game/ui/widgets.js');
    W.FIT.cuts = 0;
    window.__hc.render();
    return { cuts: W.FIT.cuts, widgets: window.__hc.ui(), layout: window.__hc.layout(), screen: window.__hc.flow().screen };
  });
  const textCheck = (m) => {
    const safe = m.layout.safe, bad = [];
    const labels = m.widgets.filter((w) => w.kind === 'label');
    const buttons = m.widgets.filter((w) => w.kind === 'button' || w.kind === 'row');
    if (m.cuts) bad.push(`${m.cuts} words cut`);
    for (const l of labels) if (!inside(l, safe, 1)) bad.push(`label ${l.id} ${fmt(l)} outside the safe area`);
    for (let i = 0; i < labels.length; i++) for (let j = i + 1; j < labels.length; j++) {
      const a = labels[i], b = labels[j];
      const ia = { x: a.x + 1, y: a.y + 1, w: a.w - 2, h: a.h - 2 }, ib = { x: b.x + 1, y: b.y + 1, w: b.w - 2, h: b.h - 2 };
      if (overlap(ia, ib)) bad.push(`labels ${a.id} x ${b.id}`);
    }
    for (const l of labels) for (const b of buttons) if (overlap(l, b) && !inside(l, b, 1)) bad.push(`label ${l.id} ${fmt(l)} half over ${b.id} ${fmt(b)}`);
    for (const b of buttons) if (b.tw && b.tw > b.w - 2) bad.push(`${b.id} words ${b.tw} px in ${b.w} px`);
    const small = m.widgets.filter((w) => ['button', 'row', 'slider', 'toggle', 'cell'].includes(w.kind) && Math.min(w.css.w, w.css.h) < MIN - 0.01);
    for (const w of small) bad.push(`${w.id} ${w.css.w.toFixed(0)}x${w.css.h.toFixed(0)} css`);
    return { bad, labels: labels.length };
  };
  for (const [name, params] of SCREENS) {
    await check(`${tag}: ${name} screen: no text cut or overlapping, targets at least ${MIN} css px`, async () => {
      assert(hasGoto, 'no __hc.goto hook');
      await page.evaluate(([n, p]) => window.__hc.goto(n.replace('-keys', ''), p), [name, params]);
      const m = await measure();
      await shots(name);
      const { bad, labels } = textCheck(m);
      assert(!bad.length, bad.slice(0, 5).join('; ') + (bad.length > 5 ? ` (+${bad.length - 5})` : ''));
      return `${labels} labels`;
    });
  }
  // Pause over a match, then the result.
  await page.evaluate(() => window.__hc.start({ side: 'emberhold', hero: 'brannoc', seed: 3 }));
  await page.evaluate(() => window.__hc.step(2));
  for (const name of ['pause', 'result']) {
    await check(`${tag}: ${name} screen: no text cut or overlapping, targets at least ${MIN} css px`, async () => {
      assert(hasGoto, 'no __hc.goto hook');
      const params = name === 'pause' ? { time: 300 } : {
        won: true, side: 'emberhold', hero: 'brannoc', difficulty: 'normal', size: 5, time: 754, mvp: 'brannoc',
        rows: ['brannoc', 'sela', 'oriel', 'mirrow', 'gorrum', 'wren'].map((h, i) => ({ hero: h, team: i < 3 ? 0 : 1, kills: 12, deaths: 3, assists: 9, lastHits: 140, gold: 9876, heroDamage: 21000, buildingDamage: 8000, healing: 4500, self: i === 0, mvp: i === 0 })),
      };
      await page.evaluate(([n, p]) => window.__hc.goto(n, p), [name, params]);
      const m = await measure();
      await shots(name);
      const { bad, labels } = textCheck(m);
      assert(!bad.length, bad.slice(0, 5).join('; ') + (bad.length > 5 ? ` (+${bad.length - 5})` : ''));
      return `${labels} labels`;
    });
  }
  await check(`${tag}: menus: no page errors`, async () => { assert(!errors.length, errors.slice(0, 3).join(' | ')); });
  await ctx.close();
}

async function main() {
  const { chromium } = require('playwright');
  fs.mkdirSync(SHOTS, { recursive: true });
  const browser = await chromium.launch({ args: ARGS });
  const desk = await desktopTiles(browser);
  console.log(`desktop 1280x720: ${desk.tilesH.toFixed(2)} x ${desk.tilesW.toFixed(2)} tiles (h x w)`);
  if (process.env.NOMENU !== '1') for (const S of MENUS) await menuChecks(browser, S, DPRS[DPRS.length - 1]);
  if (process.env.NOMATCH !== '1') for (const dpr of DPRS) for (const S of MATCH) await matchChecks(browser, S, dpr, desk);
  await browser.close();
  if (results.length) {
    console.log('\nsize      dpr  free%  tilesH  tilesW  px/tile');
    for (const r of results) console.log(`${r.size.padEnd(9)} ${String(r.dpr).padStart(3)}  ${String(r.free).padStart(5)}  ${String(r.tilesH).padStart(6)}  ${String(r.tilesW).padStart(6)}  ${r.ppt}`);
    fs.writeFileSync(path.join(SHOTS, 'numbers.json'), JSON.stringify({ desk, results }, null, 1));
  }
  console.log(`\n${passed} passed, ${failed} failed`);
  process.exit(failed ? 1 : 0);
}
main().catch((e) => { console.error(e); process.exit(1); });
