// UI checks for Hollow Crown (package E9) in headless Chromium with SwiftShader.
// Run (site served on 8765): node qa/hollow-crown/ui.e2e.mjs
// Env: SITE_URL (default http://127.0.0.1:8765), ONLY=<part of a check name>, SHOTS=<dir> (default games/hollow-crown/log/shots/e9).
// Checks:
//  1. The 5x7, 3x5 and 7x11 fonts render pixel-exact against their glyph bitmaps (every glyph, at
//     UI scales 2 and 3, plain and outlined), with only the text and outline colors (no smoothing).
//     The title font's bevel outline (title.webp: inner line, tan ring, dark line, 1 UI px each) is
//     checked the same way.
//  2. A panel, a button, a bar and a 16-step cooldown sweep draw in at most 2 draw calls; the sweep
//     has 16 distinct steps that clear clockwise from 12 o'clock; the plain frame is the title.webp
//     panel: dark line, 2 px tan border, dark line, navy fill, corner plates with 2 x 2 rivets.
//  2b. Title style (R0a CR-style 17, 18, 19): a title-screen mock (bevel title, menu panel with an
//     arrow cursor, HUD panels) at 1280x720: every UI color is a palette color (render/palette.js)
//     or a reserved UI slot; the full screen stays at 48 colors or fewer; panel fill and border are
//     within OKLab 0.06 of title.webp; title stem / cap height is at least 0.27.
//  3. Keyboard focus moves with the arrow keys (real key presses) and Enter / Space activate;
//     a mouse click focuses and clicks.
//  3b. Context loss (R0b CR-code 13): after a forced WEBGL_lose_context lose and restore, the same
//     frame (panel, button, bar, sweep, label, icon) draws the same pixels with no GL error, and
//     the page never calls batch.rebuild(): the batch and icon atlas see the new generation.
//  4. At 1280x720, 390x844 and 844x390 (with notch insets) the test widgets and touch controls
//     sit inside the safe area, touch controls leave the top-centre score clear, and every touch
//     button is at least 44 css px on its shorter side.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const SITE = process.env.SITE_URL || 'http://127.0.0.1:8765';
const SHOTS = process.env.SHOTS || path.join(ROOT, 'games/hollow-crown/log/shots/e9');
const ARGS = ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'];
const PAGE = SITE + '/hollow-crown/__ui_check.html';

const HTML = `<!doctype html><meta charset="utf-8">
<style>html,body{margin:0;background:#000;overflow:hidden}canvas{display:block;width:100vw;height:100vh}</style>
<canvas id="c" tabindex="0"></canvas>
<script type="module">
import * as U from '/hollow-crown/engine/ui/index.js';
import * as IN from '/hollow-crown/engine/input/index.js';
import { resetContext } from '/hollow-crown/engine/gl/registry.js';
const canvas = document.getElementById('c');
const dpr = Math.min(2, devicePixelRatio || 1);
canvas.width = Math.round(innerWidth * dpr); canvas.height = Math.round(innerHeight * dpr);
const gl = canvas.getContext('webgl2', { antialias: false, preserveDrawingBuffer: true, premultipliedAlpha: false });
let draws = 0;
const de = gl.drawElements.bind(gl), da = gl.drawArrays.bind(gl);
gl.drawElements = (...a) => { draws++; return de(...a); };
gl.drawArrays = (...a) => { draws++; return da(...a); };
const ui = U.createUI(gl);
// What gl/context.js does in the game: bump the generation on lose and restore.
canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); resetContext(gl); });
canvas.addEventListener('webglcontextrestored', () => resetContext(gl));
const input = IN.createInput(canvas);
const clear = (r = 0, g = 0, b = 0) => { gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, canvas.width, canvas.height); gl.clearColor(r, g, b, 1); gl.clear(gl.COLOR_BUFFER_BIT); };
function read() {
  const W = canvas.width, H = canvas.height, px = new Uint8Array(W * H * 4);
  gl.readPixels(0, 0, W, H, gl.RGBA, gl.UNSIGNED_BYTE, px);
  return { W, H, at: (x, y) => { const i = ((H - 1 - y) * W + x) * 4; return [px[i], px[i + 1], px[i + 2]]; } };
}
const hexOf = (c) => '#' + c.map((v) => v.toString(16).padStart(2, '0')).join('');

// 1. Fonts: draw every glyph (plain, then outlined) and compare each device pixel to the bitmap.
const BEV = [0x00ff00ff, 0x0000ffff, 0xff0000ff]; // inner, ring, outer (test colors)
// Desktop UI scale k is round(2/3 of world scale) above 2. Request the
// 4-pixel world grid for a true 3-pixel UI, as on 1920x1080.
window.fontCheck = (name, k, outlined) => {
  const L = U.computeLayout({ w: innerWidth, h: innerHeight, dpr, scale: k === 3 ? 4 : 2 });
  const bevel = outlined === 'bevel', R = bevel ? 3 : 1;
  clear();
  ui.begin({ layout: L });
  const f = ui.fonts[name], chars = Object.keys(f.glyphs), pos = [];
  let x = 1 + 2 * R, y = 1 + 2 * R;
  for (const ch of chars) {
    const w = f.glyphs[ch][0].length;
    if (x + w + 2 * R > L.uiW) { x = 1 + 2 * R; y += f.h + 2 + 2 * R; }
    f.draw(ui.batch, ch, x, y, 0xffffffff, bevel ? { bevel: BEV } : outlined ? { outline: 0xff0000ff } : {});
    pos.push([ch, x, y]); x += w + 2 + 2 * R;
  }
  ui.end();
  const img = read();
  let mismatch = 0, checked = 0, other = 0;
  const bad = [];
  for (const [ch, gx, gy] of pos) {
    const g = f.glyphs[ch], w = g[0].length;
    for (let yy = -R; yy < f.h + R; yy++) for (let xx = -R; xx < w + R; xx++) {
      const ink = yy >= 0 && xx >= 0 && yy < f.h && xx < w && g[yy][xx] === '#';
      let d = ink ? 0 : 99; // Chebyshev distance to the glyph's ink
      if (!ink && outlined && ch !== ' ') for (let dy = -R; dy <= R; dy++) for (let dx = -R; dx <= R; dx++) {
        const a = yy + dy, b = xx + dx;
        if (a >= 0 && b >= 0 && a < f.h && b < w && g[a][b] === '#') d = Math.min(d, Math.max(Math.abs(dx), Math.abs(dy)));
      }
      const want = d === 0 ? '#ffffff' : bevel ? (['#000000', '#00ff00', '#0000ff', '#ff0000'][d] || '#000000') : d === 1 ? '#ff0000' : '#000000';
      for (let sy = 0; sy < L.k; sy++) for (let sx = 0; sx < L.k; sx++) {
        const c = hexOf(img.at((gx + xx) * L.k + sx, (gy + yy) * L.k + sy));
        checked++;
        if (c !== want) { mismatch++; if (bad.length < 5) bad.push(ch + '@' + xx + ',' + yy + ' ' + c + '!=' + want); }
        if (!['#ffffff', '#000000', '#ff0000', '#00ff00', '#0000ff'].includes(c)) other++;
      }
    }
  }
  return { glyphs: chars.length, k: L.k, checked, mismatch, other, bad, draws: ui.batch.stats.draws };
};

// 2. Widgets in one frame; count draw calls.
window.widgetCheck = () => {
  const L = U.computeLayout({ w: innerWidth, h: innerHeight, dpr, scale: 4 });
  clear(0.04, 0.05, 0.12);
  draws = 0;
  ui.begin({ layout: L });
  ui.panel(10, 10, 120, 60, { style: 'ember' });
  ui.button('b', 20, 30, 60, 15, 'PLAY');
  ui.bar(20, 50, 80, 6, 0.7, 'ally', {});
  ui.icon('none', 100, 30);
  ui.cooldown(100, 30, 24, 24, 0.5, { seconds: 4 });
  ui.label('READY', 140, 10, { outline: true });
  const r = ui.end();
  const one = draws;
  // 17 sweeps, one per step count, in one frame.
  clear(0, 0, 0);
  draws = 0;
  ui.begin({ layout: L });
  const S = 24, boxes = [];
  for (let s = 0; s <= 16; s++) {
    const bx = 4 + (s % 9) * (S + 4), by = 4 + Math.floor(s / 9) * (S + 4);
    ui.rect(bx, by, S, S, '#ffffff');
    ui.cooldown(bx, by, S, S, s / 16, { alpha: 1, color: '#000000' });
    boxes.push([bx, by]);
  }
  ui.end();
  const sweepDraws = draws;
  const img = read();
  const shaded = [], quads = [];
  for (const [bx, by] of boxes) {
    let n = 0; const q = [0, 0, 0, 0]; // TR, BR, BL, TL quadrants
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
      const c = img.at((bx + x) * L.k + 1, (by + y) * L.k + 1);
      if (c[0] < 128) { n++; q[(x >= S / 2 ? (y < S / 2 ? 0 : 1) : (y >= S / 2 ? 2 : 3))]++; }
    }
    shaded.push(n); quads.push(q);
  }
  // Frame style: a plain panel, sampled across its left edge, top edge and a corner.
  clear(0, 0, 0);
  ui.begin({ layout: L });
  ui.panel(10, 10, 60, 30, { style: 'plain' });
  ui.end();
  const f = read(), at = (x, y) => hexOf(f.at(x * L.k + 1, y * L.k + 1));
  const frame = {
    left: [10, 11, 12, 13, 14].map((x) => at(x, 25)), top: [10, 11, 12, 13, 14].map((y) => at(30, y)),
    bottom: [39, 38, 37, 36, 35].map((y) => at(30, y)), corner: [[11, 11], [12, 12], [13, 13], [14, 14], [15, 15]].map(([x, y]) => at(x, y)),
  };
  return { draws: one, quads: r.quads, sweepDraws, shaded, quads4: quads, frame };
};

// 2b. Title-screen mock for the style checks. Background: navy ground like title.webp.
window.styleCheck = () => {
  const L = U.computeLayout({ w: innerWidth, h: innerHeight, dpr, scale: 4 });
  clear(0x11 / 255, 0x19 / 255, 0x30 / 255); // #111930, a palette color
  ui.begin({ layout: L });
  const cx = Math.floor(L.uiW / 2);
  ui.label('HOLLOW CROWN', cx, 14, { font: 'title', scale: 2, align: 'center', bevel: true, id: 'title' });
  ui.label('ENGINE TESTBED', cx, 44, { align: 'center', color: 'dim', outline: true, id: 'sub' });
  const items = ['PLAY', 'HOW TO PLAY', 'SETTINGS'];
  const m = ui.menuSize(items);
  ui.setFocus('menu:0');
  ui.menu('menu', cx - Math.floor(m.w / 2), 150, items);
  ui.label('PRESS ANY KEY', cx, 150 + m.h + 6, { align: 'center', outline: true, id: 'press' });
  // HUD bits: faction panels with the optional strip, bars, a keycap, a toggle, a slider.
  ui.panel(8, 180, 70, 40, { style: 'ember', strip: true });
  ui.panel(84, 180, 70, 40, { style: 'veil', strip: true });
  ui.bar(12, 190, 60, 7, 0.7, 'ally', { text: '700' });
  ui.bar(12, 200, 60, 5, 0.4, 'mana');
  ui.bar(88, 190, 60, 7, 0.5, 'enemy');
  ui.bar(88, 200, 60, 5, 0.9, 'xp');
  ui.keyHint('Q', 300, 190); ui.toggle('t', 320, 190, true, 'SOUND'); ui.slider('s', 300, 205, 60, 0.5);
  ui.button('b1', 300, 160, 60, 14, 'BUTTON');
  ui.end();
  const img = read(), W = img.W, H = img.H;
  const counts = new Map();
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const h = hexOf(img.at(x, y)); counts.set(h, (counts.get(h) || 0) + 1); }
  // Title stem / cap height: the cream run widths across the H, and its cream height, in device px.
  const t = ui.widgets.find((w) => w.id === 'title');
  const k = L.k, cream = '#fff1c9';
  const hx0 = (t.x + 3) * k, midY = (t.y + 3 + 2 * 2) * k; // the H at glyph row 2 (above the bar)
  let run = 0, runs = [];
  for (let x = hx0; x < hx0 + 20 * k; x++) { if (hexOf(img.at(x, midY + 1)) === cream) run++; else if (run) { runs.push(run); run = 0; } }
  let top = -1, bot = -1;
  for (let y = t.y * k; y < (t.y + t.h) * k; y++) if (hexOf(img.at(hx0 + 1, y)) === cream) { if (top < 0) top = y; bot = y; }
  return { colors: [...counts.entries()].sort((a, b) => b[1] - a[1]), k, stemRuns: runs.slice(0, 2), cap: bot - top + 1, panel: (() => { const mx = cx - Math.floor(m.w / 2), my = 150 + Math.floor(m.h / 2); return { fill: hexOf(img.at((mx + 4) * k + 1, my * k + 1)), border: [hexOf(img.at((mx + 1) * k + 1, my * k + 1)), hexOf(img.at((mx + 2) * k + 1, my * k + 1))] }; })() };
};

// 3. Focus: four buttons; run one UI frame after the test presses keys.
const focusClicks = [];
window.focusFrame = () => {
  const L = U.computeLayout({ w: innerWidth, h: innerHeight, dpr, scale: 4 });
  clear();
  ui.begin({ layout: L, input });
  const clicked = [];
  if (ui.button('A', 10, 10, 50, 14, 'A')) clicked.push('A');
  if (ui.button('B', 10, 30, 50, 14, 'B')) clicked.push('B');
  if (ui.button('C', 10, 50, 50, 14, 'C')) clicked.push('C');
  if (ui.button('D', 80, 30, 50, 14, 'D')) clicked.push('D');
  ui.end();
  input.consume();
  return { focus: ui.focus, clicked, k: L.k };
};

// 4. Layout: HUD stand-ins and touch controls anchored to the safe area.
window.layoutCheck = (safe) => {
  const L = U.computeLayout({ w: innerWidth, h: innerHeight, dpr, safe });
  const tl = IN.touchLayout(L);
  const touch = IN.createTouchControls(tl);
  clear(0.04, 0.05, 0.12);
  ui.begin({ layout: L });
  const s = L.safe;
  // Score and clock, top centre.
  const sc = L.anchor('top', 64, 15);
  ui.panel(sc.x, sc.y, sc.w, sc.h, { style: 'ember', id: 'score' });
  ui.label('12 08:42 9', sc.x + 32, sc.y + 4, { font: 'num', align: 'center' });
  // Hero panel, bottom centre on desktop; on phones the touch controls take the bottom.
  const hw = Math.min(150, s.w - 8);
  const hp = L.name === 'desktop' ? L.anchor('bottom', hw, 40) : L.anchor('top-left', Math.min(96, s.w - 8), 26, { dy: L.name === 'portrait-phone' ? 56 : 28 });
  ui.panel(hp.x, hp.y, hp.w, hp.h, { style: 'veil', id: 'hero' });
  ui.bar(hp.x + 4, hp.y + 5, hp.w - 8, 7, 0.8, 'ally', { text: '980/1200', id: 'hp' });
  ui.bar(hp.x + 4, hp.y + 13, hp.w - 8, 5, 0.6, 'mana', { id: 'mana' });
  if (L.name === 'desktop') {
    for (let i = 0; i < 4; i++) {
      const bx = hp.x + 4 + i * 22, by = hp.y + 20;
      ui.panel(bx, by, 18, 18, { style: 'ember', id: 'ab' + i });
      ui.cooldown(bx + 1, by + 1, 16, 16, i / 4, { seconds: i * 3, id: 'cd' + i });
    }
    const mm = L.anchor('bottom-right', 54, 54);
    ui.panel(mm.x, mm.y, mm.w, mm.h, { id: 'minimap' });
  }
  ui.tooltip('TOOLTIP NEAR\\nTHE EDGE', s.x + s.w - 10, s.y + s.h - 10, { id: 'tip' });
  ui.label('HOLLOW CROWN', s.x + Math.floor(s.w / 2), s.y + Math.floor(s.h * 0.3), { font: 'title', align: 'center', outline: true, id: 'title' });
  if (L.name !== 'desktop') touch.draw(ui);
  ui.end();
  const widgets = ui.widgets.map((w) => ({ ...w, inside: L.inside(w), css: L.cssRect(w) }));
  const touchRects = [tl.attack, ...tl.abilities, ...tl.items, ...tl.buttons, tl.minimap, tl.cancel];
  const cs = L.cssSafe;
  return {
    name: L.name, k: L.k, dpr: L.dpr, safe: L.safe, cssSafe: cs, ui: [L.uiW, L.uiH],
    outside: widgets.filter((w) => !w.inside).map((w) => w.kind + ':' + w.id),
    drawnTouch: L.name === 'desktop' ? [] : widgets.filter((w) => w.kind === 'panel' && !w.id).map((w) => Math.min(w.css.w, w.css.h)),
    touch: touchRects.map((r) => ({ id: r.id, short: Math.min(r.w, r.h), inside: r.x >= cs.x && r.y >= cs.y && r.x + r.w <= cs.x + cs.w && r.y + r.h <= cs.y + cs.h })),
    readSafe: U.readSafeArea(),
    // The score and clock (top centre) must stay clear of the touch controls.
    scoreHits: L.name === 'desktop' ? [] : touchRects.filter((r) => r.id !== 'cancel').filter((r) => { const c = L.cssRect(sc); return r.x < c.x + c.w && c.x < r.x + r.w && r.y < c.y + c.h && c.y < r.y + r.h; }).map((r) => r.id),
  };
};
// 3b. Lose and restore the context, then draw the same frame. batch.rebuild() is never called.
window.loseCheck = async () => {
  const L = U.computeLayout({ w: innerWidth, h: innerHeight, dpr, scale: 4 });
  const icons = U.createIconAtlas(gl, { cols: 2, rows: 2 });
  icons.add('dot', (set) => { for (let y = 4; y < 20; y++) for (let x = 4; x < 20; x++) set(x, y, (x + y) & 1 ? '#c8703f' : '#fff1c9'); });
  ui.setIcons(icons);
  let calls = 0;
  const realRebuild = ui.batch.rebuild;
  ui.batch.rebuild = () => { calls++; realRebuild(); };
  const frame = () => {
    clear(0.04, 0.05, 0.12);
    ui.begin({ layout: L });
    ui.panel(10, 10, 140, 70);
    ui.button('lb', 20, 30, 60, 15, 'PLAY');
    ui.bar(20, 52, 80, 6, 0.6, 'ally', {});
    ui.icon('dot', 110, 30);
    ui.cooldown(110, 30, 24, 24, 0.25, { alpha: 1, color: '#000000' });
    ui.label('READY 42', 20, 64, { outline: true });
    ui.end();
    const img = read(); let h = 0, ink = 0;
    for (let y = 0; y < 90 * 3; y++) for (let x = 0; x < 160 * 3; x++) { const c = img.at(x, y); h = (h * 31 + c[0] * 7 + c[1] * 3 + c[2]) >>> 0; if (c[0] + c[1] + c[2] > 120) ink++; }
    return { h, ink };
  };
  const before = frame();
  const ext = gl.getExtension('WEBGL_lose_context');
  const steps = [];
  const wait = (ev) => new Promise((res, rej) => {
    const t = setTimeout(() => rej(new Error('no ' + ev + ' event in 10 s; steps: ' + steps.join(', '))), 10000);
    canvas.addEventListener(ev, () => { clearTimeout(t); steps.push(ev); res(); }, { once: true });
  });
  let w = wait('webglcontextlost'); ext.loseContext(); await w;
  steps.push('lost frame'); frame(); steps.push('lost frame done'); // drawing while lost must not throw
  await new Promise((r) => setTimeout(r, 50));
  w = wait('webglcontextrestored'); ext.restoreContext(); await w;
  const after = frame();
  const err = gl.getError();
  ui.batch.rebuild = realRebuild;
  ui.setIcons(null);
  return { before, after, err, calls, lost: gl.isContextLost() };
};
window.ready = true;
</script>`;

const { chromium } = require('playwright');
const browser = await chromium.launch({ args: ARGS });
let passed = 0, failed = 0;
// ONLY=<text> runs only the checks whose name contains it (for example ONLY=context).
let skipped = 0;
const ok = (name, fn) => process.env.ONLY && !name.includes(process.env.ONLY) ? Promise.resolve(skipped++) : fn().then(() => { passed++; console.log('ok   ' + name); }, (e) => { failed++; console.log('FAIL ' + name + '\n     ' + String(e.stack || e).split('\n').slice(0, 5).join('\n     ')); });
const errors = [];

async function open(viewport, dpr = 1) {
  const ctx = await browser.newContext({ viewport, deviceScaleFactor: dpr });
  const page = await ctx.newPage();
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  page.on('pageerror', (e) => errors.push(String(e)));
  await page.route(PAGE, (r) => r.fulfill({ contentType: 'text/html', body: HTML }));
  await page.goto(PAGE);
  await page.waitForFunction(() => window.ready === true, null, { timeout: 30000 });
  return { ctx, page };
}

fs.mkdirSync(SHOTS, { recursive: true });
const { ctx, page } = await open({ width: 1280, height: 720 });

await ok('fonts render 5x7, 3x5 and 7x11 glyphs pixel-exact (scales 2 and 3, plain and outlined)', async () => {
  for (const name of ['word', 'num', 'title']) for (const k of [2, 3]) for (const outlined of name === 'title' ? [false, true, 'bevel'] : [false, true]) {
    const r = await page.evaluate(([n, s, o]) => window.fontCheck(n, s, o), [name, k, outlined]);
    console.log(`     ${name} k=${r.k}${outlined === 'bevel' ? ' bevel' : outlined ? ' outlined' : ''}: ${r.glyphs} glyphs, ${r.checked} px, ${r.mismatch} wrong, ${r.other} off-palette, ${r.draws} draw`);
    assert.equal(r.k, k);
    assert.equal(r.mismatch, 0, r.bad.join('; '));
    assert.equal(r.other, 0);
    if (name === 'title' && k === 3 && outlined === 'bevel') await page.screenshot({ path: path.join(SHOTS, 'font-title-bevel.png') });
    if (name === 'title' && k === 3 && outlined === true) await page.screenshot({ path: path.join(SHOTS, 'font-title.png') });
    if (name === 'word' && k === 3 && !outlined) await page.screenshot({ path: path.join(SHOTS, 'font-words.png') });
  }
});

await ok('panel, button, bar and cooldown sweep in at most 2 draw calls; 16 clockwise steps; frame edges', async () => {
  const r = await page.evaluate(() => window.widgetCheck());
  console.log(`     widgets: ${r.draws} draw call(s), ${r.quads} quads; 17 sweeps: ${r.sweepDraws} draw call(s)`);
  console.log('     shaded px by step: ' + r.shaded.join(' '));
  assert.ok(r.draws >= 1 && r.draws <= 2, 'draws ' + r.draws);
  assert.ok(r.sweepDraws <= 2, 'sweep draws ' + r.sweepDraws);
  assert.equal(r.shaded[0], 0, 'no shade at 0');
  assert.equal(r.shaded[16], 24 * 24, 'full shade at 16/16');
  for (let s = 1; s <= 16; s++) assert.ok(r.shaded[s] > r.shaded[s - 1], `step ${s} shades more than step ${s - 1}`);
  assert.equal(new Set(r.shaded).size, 17, '17 distinct shade states (0 to 16)');
  // Clockwise from 12: with 4 of 16 steps left only the top-left quadrant is shaded; with 8 the left half.
  const [tr4, br4, bl4, tl4] = r.quads4[4];
  assert.deepEqual([tr4, br4, bl4], [0, 0, 0], 'step 4 shade only in the top-left quadrant');
  assert.equal(tl4, 144);
  assert.deepEqual(r.quads4[8], [0, 0, 144, 144], 'step 8 shades the left half');
  assert.deepEqual(r.quads4[12].slice(0, 1), [0], 'step 12 clears the top-right quadrant first');
  console.log('     frame: ' + JSON.stringify(r.frame));
  // title.webp panel: dark line, 2 px tan, dark line, navy fill.
  const edge = ['#0b0e24', '#979779', '#979779', '#0b0e24', '#192737'];
  assert.deepEqual(r.frame.left, edge, 'left edge');
  assert.deepEqual(r.frame.top, edge, 'top edge');
  assert.deepEqual(r.frame.bottom, edge, 'bottom edge');
  // Corner: tan plate (11..14) with a 2 x 2 rivet (12..13), then the fill.
  assert.deepEqual(r.frame.corner, ['#979779', '#3a2a20', '#3a2a20', '#979779', '#192737'], 'corner plate and rivet');
  await page.evaluate(() => window.widgetCheck());
});

await ok('title style: palette-only UI colors, 48 colors or fewer, panel and title close to title.webp', async () => {
  const r = await page.evaluate(() => window.styleCheck());
  await page.screenshot({ path: path.join(SHOTS, 'title-style.png') });
  const { DEFAULT_PALETTE } = await import(path.join(ROOT, 'public/hollow-crown/engine/render/palette.js'));
  const { UI_COLORS, UI_RESERVED } = await import(path.join(ROOT, 'public/hollow-crown/engine/ui/frames.js'));
  const pal = new Set(DEFAULT_PALETTE.map((c) => c.toLowerCase()));
  const reserved = new Set(UI_RESERVED.map((k) => UI_COLORS[k]));
  // Every UI color but the reserved slots is a palette color.
  const notPal = Object.entries(UI_COLORS).filter(([k, c]) => !pal.has(c) && !UI_RESERVED.includes(k));
  assert.deepEqual(notPal, [], 'UI colors outside the palette');
  const screen = r.colors.map(([c]) => c);
  const off = r.colors.filter(([c]) => !pal.has(c) && !reserved.has(c));
  const blends = r.colors.filter(([c]) => !pal.has(c));
  console.log(`     full screen: ${screen.length} colors, ${blends.length} not in the palette (${blends.map(([c, n]) => c + ' x' + n).join(', ')})`);
  assert.deepEqual(off, [], 'screen colors that are neither palette nor reserved');
  assert.ok(screen.length <= 48, 'colors ' + screen.length);
  // OKLab distance to the title.webp samples.
  const lin = (v) => { v /= 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; };
  const lab = (h) => {
    const [r_, g_, b_] = [1, 3, 5].map((i) => lin(parseInt(h.slice(i, i + 2), 16)));
    const l = Math.cbrt(0.4122214708 * r_ + 0.5363325363 * g_ + 0.0514459929 * b_), m = Math.cbrt(0.2119034982 * r_ + 0.6806995451 * g_ + 0.1073969566 * b_), s_ = Math.cbrt(0.0883024619 * r_ + 0.2817188376 * g_ + 0.6299787005 * b_);
    return [0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s_, 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s_, 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s_];
  };
  const dist = (a, b) => Math.hypot(...lab(a).map((v, i) => v - lab(b)[i]));
  const dFill = dist(r.panel.fill, '#182441'), dBorder = Math.max(...r.panel.border.map((c) => dist(c, '#a58575')));
  const stem = Math.min(...r.stemRuns) / r.cap;
  console.log(`     panel fill ${r.panel.fill} (OKLab ${dFill.toFixed(3)} from #182441), border ${r.panel.border.join(' ')} (${dBorder.toFixed(3)} from #a58575); title stem ${r.stemRuns.join('/')} px, cap ${r.cap} px, stem/cap ${stem.toFixed(2)}`);
  assert.ok(dFill < 0.06, 'panel fill');
  assert.ok(dBorder < 0.06, 'panel border');
  assert.ok(stem >= 0.27, 'title stem / cap ' + stem);
  // One arrow cursor (18 UI px of #e8a15a) beside the focused row.
  const cur = (r.colors.find(([c]) => c === '#e8a15a') || [0, 0])[1];
  assert.equal(cur, 18 * r.k * r.k, 'menu cursor pixels');
});

await ok('keyboard focus moves with arrows; Enter and Space activate; mouse click focuses', async () => {
  await page.click('canvas', { position: { x: 1200, y: 700 } });
  await page.evaluate(() => window.focusFrame());
  const steps = [['ArrowDown', 'A'], ['ArrowDown', 'B'], ['ArrowRight', 'D'], ['ArrowLeft', 'B'], ['ArrowDown', 'C'], ['ArrowUp', 'B'], ['ArrowUp', 'A']];
  for (const [key, want] of steps) {
    await page.keyboard.press(key);
    const r = await page.evaluate(() => window.focusFrame());
    assert.equal(r.focus, want, key + ' -> ' + want + ' (got ' + r.focus + ')');
  }
  await page.keyboard.press('Enter');
  let r = await page.evaluate(() => window.focusFrame());
  assert.deepEqual(r.clicked, ['A'], 'Enter activates the focused button');
  await page.keyboard.press('ArrowDown');
  await page.evaluate(() => window.focusFrame());
  await page.keyboard.press('Space');
  r = await page.evaluate(() => window.focusFrame());
  assert.deepEqual(r.clicked, ['B'], 'Space activates');
  // Mouse: click on D (UI px 80..130 x 30..44 at k=3).
  await page.mouse.click(105 * r.k, 37 * r.k);
  r = await page.evaluate(() => window.focusFrame());
  assert.deepEqual([r.clicked, r.focus], [['D'], 'D'], 'mouse click clicks and focuses');
  await page.screenshot({ path: path.join(SHOTS, 'focus.png') });
});
await ok('context lose and restore: the UI draws the same frame without a manual rebuild', async () => {
  const r = await page.evaluate(() => window.loseCheck());
  console.log(`     before ink ${r.before.ink} hash ${r.before.h}; after ink ${r.after.ink} hash ${r.after.h}; gl error ${r.err}; rebuild calls ${r.calls}`);
  assert.equal(r.lost, false);
  assert.equal(r.calls, 0, 'batch.rebuild() was called');
  assert.ok(r.before.ink > 500, 'frame has UI ink');
  assert.equal(r.err, 0, 'GL error after restore');
  assert.equal(r.after.h, r.before.h, 'same pixels after restore');
  await page.screenshot({ path: path.join(SHOTS, 'lose-restore.png') });
});
await ctx.close();

const SIZES = [
  { name: 'desktop', vp: { width: 1280, height: 720 }, dpr: 1, safe: {} },
  { name: 'portrait-phone', vp: { width: 390, height: 844 }, dpr: 2, safe: { top: 47, bottom: 34 } },
  { name: 'landscape-phone', vp: { width: 844, height: 390 }, dpr: 2, safe: { left: 47, right: 47, bottom: 21 } },
];
for (const sz of SIZES) {
  await ok(`layout ${sz.vp.width}x${sz.vp.height}: widgets inside the safe area, touch buttons at least 44 css px`, async () => {
    const { ctx: c, page: p } = await open(sz.vp, sz.dpr);
    const r = await p.evaluate((safe) => window.layoutCheck(safe), sz.safe);
    console.log(`     ${r.name}: k=${r.k} dpr=${r.dpr} ui=${r.ui.join('x')} safe=${JSON.stringify(r.safe)} (page safe-area insets ${JSON.stringify(r.readSafe)})`);
    assert.equal(r.name, sz.name);
    assert.deepEqual(r.outside, [], 'widgets outside the safe area');
    assert.deepEqual(r.scoreHits, [], 'touch controls over the score');
    for (const t of r.touch) {
      assert.ok(t.short >= 44, `${t.id} ${t.short} css px`);
      assert.ok(t.inside, `${t.id} outside the css safe area`);
    }
    if (r.name !== 'desktop') {
      assert.ok(r.drawnTouch.length >= 14, 'touch controls drawn: ' + r.drawnTouch.length);
      const min = Math.min(...r.drawnTouch);
      console.log(`     touch: ${r.touch.length} controls, smallest ${Math.min(...r.touch.map((t) => t.short))} css px; drawn smallest ${min.toFixed(1)} css px`);
      assert.ok(min >= 44, 'drawn touch button ' + min);
    }
    await p.screenshot({ path: path.join(SHOTS, `layout-${sz.vp.width}x${sz.vp.height}.png`) });
    await c.close();
  });
}

await ok('no console errors', async () => { assert.deepEqual(errors, []); });
await browser.close();
console.log(`\n${passed}/${passed + failed} passed` + (skipped ? ` (${skipped} skipped by ONLY)` : ''));
process.exit(failed ? 1 : 0);
