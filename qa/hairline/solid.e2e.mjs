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
  const page = await open('high', 6);
  const moves = [['spawn', []], ['right', [[14, { right: true }], [20]]], ['down', [[14, { down: true }], [20]]], ['left', [[14, { left: true }], [20]]], ['up', [[14, { up: true }], [20]]]];
  const want = { spawn: 0, right: 0, down: 1, left: 2, up: 3 };
  const seen = {};
  for (const [name, script] of moves) {
    const f = await grab(page, [[5], ...script], true);
    const [fx, fy] = f.feet;
    assert.equal(f.hero.facing, want[name], `${name}: facing`);
    const c = f.count(fx - 13, fy - 34, fx + 13, fy);
    const g = (k) => c.get(k) || 0;
    // A top face (cream), a lit side face, and the outline, in every facing.
    assert.ok(g('#fff3c8') >= 60, `${name}: top face px ${g('#fff3c8')}`);
    assert.ok(g('#f2e6d0') >= 90, `${name}: lit side face px ${g('#f2e6d0')}`);
    assert.ok(g('#3a1d10') >= 70, `${name}: outline px ${g('#3a1d10')}`);
    // The top face is above the side faces: its px lie in the upper rows of the head.
    let topRows = 0, sideRows = 0, tn = 0, sn = 0;
    for (let y = fy - 34; y <= fy; y++) for (let x = fx - 13; x <= fx + 13; x++) { const k = f.at(x, y); if (k === '#fff3c8') { topRows += y; tn++; } else if (k === '#f2e6d0') { sideRows += y; sn++; } }
    assert.ok(topRows / tn < sideRows / sn - 5, `${name}: the top face is above the side face (${(topRows / tn - fy).toFixed(1)} against ${(sideRows / sn - fy).toFixed(1)})`);
    // The lit face is the left one: its px are left of the feet centre on average. The right face is the shade tone.
    let lx = 0; for (let y = fy - 26; y <= fy - 8; y++) for (let x = fx - 13; x <= fx + 13; x++) if (f.at(x, y) === '#f2e6d0') lx += x - fx;
    assert.ok(lx / sn < -1, `${name}: the lit face is on the left`);
    // The visor core ('#e8ffff' is used by nothing else in the room) shows when the face is toward the camera.
    seen[name] = g('#e8ffff');
    if (want[name] < 2) assert.ok(g('#e8ffff') >= 8 && g('#5ff3ff') >= 40, `${name}: visor px ${g('#5ff3ff')}, core ${g('#e8ffff')}`);
    else assert.equal(g('#e8ffff'), 0, `${name}: no visor from behind`);
    // Where the visor is: right of the centre in facing 0, left of it in facing 1.
    if (want[name] < 2) { let vx = 0; for (let y = fy - 34; y <= fy; y++) for (let x = fx - 13; x <= fx + 13; x++) if (f.at(x, y) === '#e8ffff') vx += x - fx; assert.ok(want[name] === 0 ? vx > 0 : vx < 0, `${name}: the visor is on the ${want[name] === 0 ? 'right' : 'left'} face`); }
    // The whole figure is in the outline 22 to 26 px apart at the head.
    const row = []; for (let x = fx - 16; x <= fx + 16; x++) row.push(f.at(x, fy - 20));
    const span = row.lastIndexOf('#3a1d10') - row.indexOf('#3a1d10');
    assert.ok(span >= 22 && span <= 26, `${name}: head ${span} px wide`);
    await clip(page, `solid_hero_${name}_6x.png`, fx - 32, fy - 46, 64, 64, 6);
  }
  ok(`hero: three-quarter with a top and a lit side face in four facings; spawn faces the camera (visor core px: ${JSON.stringify(seen)})`);

  // The roll is a box that turns; the jump keeps the figure and leaves the shadow on the deck.
  const r = await grab(page, [[5], [8, { right: true, roll: true }]], true);
  assert.ok(r.hero.rolling, 'rolling');
  const rc = r.count(r.feet[0] - 14, r.feet[1] - 28, r.feet[0] + 14, r.feet[1]);
  assert.ok((rc.get('#fff3c8') || 0) + (rc.get('#f2e6d0') || 0) >= 150 && (rc.get('#3a1d10') || 0) >= 50, 'roll: a box in the shell tones with an outline');
  let above = 0; for (let y = r.feet[1] - 44; y < r.feet[1] - 28; y++) for (let x = r.feet[0] - 10; x <= r.feet[0] + 10; x++) if (r.at(x, y) === '#fff3c8' || r.at(x, y) === '#f2e6d0') above++;
  assert.ok(above <= 12, `roll: the ball is low (${above} shell px above 28 px; the standing figure is 26 px to the top of its head and 34 with the antenna)`);
  await clip(page, 'solid_roll_6x.png', r.feet[0] - 32, r.feet[1] - 46, 64, 64, 6);
  const j = await grab(page, [[5], [12, { jump: true }]], true);
  assert.ok(!j.hero.ground && j.hero.y < -20, 'in the air');
  const [gx, gy] = j.scr(j.hero.x, 0, j.hero.z);
  let sh = 0; for (let y = gy - 7; y <= gy + 7; y++) for (let x = gx - 13; x <= gx + 13; x++) if (j.at(x, y) === '#4a555c' || j.at(x, y) === '#1596b8') sh++;
  assert.ok(sh >= 110, `jump: the whole shadow shows on the deck (${sh} px)`);
  ok(`hero: the roll is a low box, the jump leaves a ${sh} px shadow on the deck`);
  await page.close();
}

// 2. The room: backdrop, deck, pool, streak, stack shadow, wires.
{
  const page = await open('high', 3);
  const f = await grab(page, [[45]]);
  const all = f.all();
  for (const [h, c] of all) assert.ok(allowed.has(h), `colour ${h} (${c} px) is not in the B1 palette`);
  // Backdrop: four flat teal steps, each there, and nothing else behind the slab but motes.
  for (const c of BACK) assert.ok((all.get(c) || 0) >= 1500, `backdrop step ${c}: ${all.get(c) || 0} px`);
  // Flat steps: 12 x 12 patches of open backdrop are one colour (a mote or its halo may cross one; most are clean).
  let clean = 0, patches = 0, three = 0;
  for (let y = 6; y < 258; y += 14) for (let x = 6; x < 468; x += 14) {
    const m = f.count(x, y, x + 11, y + 11); if (![...m.keys()].every((k) => BACK.includes(k))) continue;
    patches++; if (m.size === 1) clean++; else if (m.size === 3) three++; else assert.ok(m.size === 2, `a backdrop patch holds more than two step edges (${x},${y}: ${[...m].map((e) => e.join(':')).join(' ')})`);
  }
  // Two ring edges come within 12 px of each other at the top of the frame, so a few patches hold three steps.
  assert.ok(three <= 4, `${three} backdrop patches hold three steps`);
  assert.ok(patches >= 120 && clean / patches > 0.6, `backdrop: ${clean} of ${patches} patches are one flat colour`);
  // A step edge is hard: along a row from the frame edge to the first non-backdrop px the colour changes a few times
  // only (three ring edges, and a mote's halo in a teal step may add two). A dithered band would change it tens of times.
  for (const y of [20, 60, 100, 250]) { let flips = 0, prev = f.at(0, y); for (let x = 1; x < 480 && BACK.includes(f.at(x, y)); x++) { if (f.at(x, y) !== prev) flips++; prev = f.at(x, y); } assert.ok(flips <= 7, `backdrop row ${y}: ${flips} colour changes (flat steps)`); }
  // Motes: small bright specks with backdrop all round them. 20 or more show.
  const BRIGHT = new Set(['#5ff3ff', '#bff8ff', '#3fe0ff', '#e8ffff']), HALO = new Set(['#1596b8', '#2b7b86', '#0b5a73', ...BACK]);
  const mark = new Uint8Array(480 * 270);
  let motes = 0;
  for (let y = 2; y < 268; y++) for (let x = 2; x < 478; x++) {
    if (mark[y * 480 + x] || !BRIGHT.has(f.at(x, y))) continue;
    const stack = [[x, y]], cells = []; mark[y * 480 + x] = 1;
    while (stack.length && cells.length < 40) { const [cx, cy] = stack.pop(); cells.push([cx, cy]); for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const nx = cx + dx, ny = cy + dy; if (nx < 0 || ny < 0 || nx >= 480 || ny >= 270 || mark[ny * 480 + nx] || !BRIGHT.has(f.at(nx, ny))) continue; mark[ny * 480 + nx] = 1; stack.push([nx, ny]); } }
    if (cells.length > 9) continue;
    const x0 = Math.min(...cells.map((c) => c[0])), x1 = Math.max(...cells.map((c) => c[0])), y0 = Math.min(...cells.map((c) => c[1])), y1 = Math.max(...cells.map((c) => c[1]));
    let ring = true;
    for (let yy = y0 - 2; yy <= y1 + 2 && ring; yy++) for (let xx = x0 - 2; xx <= x1 + 2; xx++) { const k = f.at(xx, yy); if (k !== 'out' && !BRIGHT.has(k) && !HALO.has(k)) { ring = false; break; } }
    if (ring) motes++;
  }
  assert.ok(motes >= 20, `${motes} motes show on the backdrop`);
  ok(`backdrop: four flat teal steps (${BACK.map((c) => all.get(c)).join(', ')} px), ${clean} of ${patches} patches clean, ${motes} motes in view`);

  // Deck: the light step, flat. The pool: one lighter flat step with a hard edge; no dithered band and no brown stain.
  const flat = (x, z, r, hex, what) => { const [sx, sy] = f.scr(x, 0, z); const m = f.count(sx - r, sy - r, sx + r - 1, sy + r - 1); assert.ok(m.size === 1 && m.has(hex), `${what}: ${[...m].map((e) => e.join(':')).join(' ')}`); };
  flat(22, 106, 8, '#c9b79a', 'deck patch'); flat(-10, -188, 8, '#c9b79a', 'deck patch behind the stack');
  flat(-22, 20, 8, '#ffd08a', 'pool patch'); flat(-2, 30, 5, '#ffd08a', 'pool patch');
  // Across the pool's front edge (world z 22 to 50 at x -14, short of the next wire): pool, then deck, one change, no checker.
  { const cols = []; for (let z = 22; z <= 50; z++) { const [sx, sy] = f.scr(-14, 0, z); cols.push(f.at(sx, sy)); }
    const kinds = new Set(cols); let flips = 0; for (let i = 1; i < cols.length; i++) if (cols[i] !== cols[i - 1]) flips++;
    assert.ok(kinds.has('#ffd08a') && kinds.has('#c9b79a') && kinds.size === 2 && flips === 1, `pool edge: ${flips} changes, colours ${[...kinds].join(' ')}`); }
  // The round 4 stain was a tan half-disc with a dithered rim: '#6e5f52' and '#a2501f' mixed into the deck in front
  // of the stack. In the pool region outside the stack shadow there is none of either.
  { let stain = 0, total = 0; for (let z = 4; z <= 40; z += 2) for (let x = -36; x <= 36; x += 2) { const [sx, sy] = f.scr(x, 0, z); const k = f.at(sx, sy); total++; if (k === '#6e5f52' || k === '#a2501f' || k === '#d9772c') stain++; }
    assert.ok(stain <= total * 0.02, `pool: ${stain} of ${total} samples are brown`); }
  // The glossy streak: a lighter band across the deck near the hero, lighter than the deck on both of its sides.
  // Along world z at x 0 it is: deck, a wide band, deck, a thin band, deck.
  { const cols = []; for (let z = 67; z <= 108; z++) { const [sx, sy] = f.scr(0, 0, z); cols.push(f.at(sx, sy)); }
    const runs = []; for (const k of cols) { if (runs.length && runs[runs.length - 1][0] === k) runs[runs.length - 1][1]++; else runs.push([k, 1]); }
    assert.deepEqual(runs.map((r) => r[0]), ['#c9b79a', '#ffd08a', '#c9b79a', '#ffd08a', '#c9b79a'], `streak across z at x 0: ${runs.map((r) => r.join(':')).join(' ')}`);
    assert.ok(runs[1][1] >= 10 && runs[3][1] >= 3 && runs[3][1] < runs[1][1] && runs[2][1] >= 3, `streak bands ${runs[1][1]} and ${runs[3][1]} px, ${runs[2][1]} px apart`); }
  ok('deck: flat light step, a flat pool with a hard edge, no brown stain, a lighter streak band');

  // The stack's shadow: one hard shape in one flat step, on the pool in front of the stack.
  { const line = []; for (let z = -30; z <= 20; z++) { const [sx, sy] = f.scr(-27, 0, z); line.push(f.at(sx, sy)); }
    assert.equal(line[2], '#4a555c', 'shadow step next to the base plate');
    const dark = line.filter((k) => k === '#4a555c').length;
    let flips = 0; for (let i = 1; i < line.length; i++) if (line[i] !== line[i - 1]) flips++;
    assert.ok(dark >= 10 && flips <= 3 && line[line.length - 1] === '#ffd08a', `shadow line: ${dark} px of the shadow step, ${flips} changes: ${line.join(' ')}`);
    // The body of the shadow is one colour: a 10 x 6 patch inside it.
    const [sx, sy] = f.scr(-2, 0, -20); const m = f.count(sx - 5, sy - 3, sx + 4, sy + 2);
    assert.ok(m.size === 1 && m.has('#4a555c'), `shadow body: ${[...m].map((e) => e.join(':')).join(' ')}`); }
  ok('stack shadow: one hard shape in one flat step, cut out of the pool');

  // The stack: gold cap with a lighter centre patch, cyan glass with a white-cyan line, dark outline; rivets on the cap.
  { const [cx, cy] = f.scr(0, -78, -70);
    assert.equal(f.at(cx, cy), '#ffd08a', 'cap centre patch'); assert.equal(f.at(cx - 50, cy), '#f2a24a', 'cap plate around the patch');
    const col = []; for (let y = cy + 30; y < cy + 110; y++) col.push(f.at(cx - 30, y));
    const runs = col.join(' ').split(/#(?:d9772c|a2501f|f2a24a|ffd08a|1a1220|3a1d10)\b/).filter((s) => /#(5ff3ff|bff8ff|3fe0ff)/.test(s)).length;
    assert.ok(runs >= 3, `three glass gaps down the left face (${runs}): ${col.join(' ')}`);
    assert.ok(col.filter((k) => k === '#bff8ff').length >= 3, 'a white-cyan line in the glass');
    // Rivets: 3 px discs of the dark copper with a light px, on the cap's top face.
    let rivets = 0; for (let y = cy - 36; y <= cy + 36; y++) for (let x = cx - 70; x <= cx + 70; x++) if (f.at(x, y) === '#ffd08a' && f.at(x - 1, y) === '#d9772c' && f.at(x + 1, y) === '#d9772c' && f.at(x, y - 1) === '#d9772c') rivets++;
    assert.ok(rivets >= 8, `${rivets} rivets on the cap`);
    // Cut corners: the left corner of the cap is 3 px or more high at its outer edge (a point would be 1 px).
    const lx = f.scr(-36, -78, -34)[0]; let edge = -1;
    for (let x = cx - 80; x < cx && edge < 0; x++) for (let y = cy - 10; y <= cy + 10; y++) if (['#f2a24a', '#ffd08a'].includes(f.at(x, y))) { edge = x; break; }
    let hgt = 0; for (let y = cy - 12; y <= cy + 12; y++) if (['#f2a24a', '#ffd08a'].includes(f.at(edge + 1, y))) hgt++;
    assert.ok(edge > 0 && Math.abs(edge - lx) < 8 && hgt >= 3, `cap left corner is cut: ${hgt} px high at its edge (x ${edge})`);
    ok(`stack: gold cap with centre patch, ${runs} cyan rows down the face (three glass gaps and the teal plate's rim) with a white-cyan line, ${rivets} rivets, cut corner ${hgt} px`); }

  // A wire drops over the slab edge: under the edge of the deck there is a vertical run of bright cyan.
  { let best = 0;
    for (let x = 150; x < 300; x++) { let run = 0, top = -1; for (let y = 150; y < 260; y++) { if (BRIGHT.has(f.at(x, y)) && BRIGHT.has(f.at(x, y + 1)) && !BRIGHT.has(f.at(x - 3, y)) && !BRIGHT.has(f.at(x + 3, y))) { run++; if (top < 0) top = y; } else if (run) break; } best = Math.max(best, run); }
    assert.ok(best >= 8, `a vertical wire run of ${best} px on the slab side`);
    ok(`wires: a drop of ${best} px down the slab side`); }
  if (SHOTS) await page.locator('#screen').screenshot({ path: `${SHOTS}/solid_3x.png` });
  await clip(page, 'solid_stack_shadow_3x.png', 150, 60, 240, 150, 3);

  // On the stack: the hero stands on the cap with its shadow on the cap, and the frame keeps both.
  const up = await grab(page, [[5], [50, { up: true }], [10, { right: true }]], true);
  if (SHOTS) await page.locator('#screen').screenshot({ path: `${SHOTS}/solid_walk_up_3x.png` });
  for (const [h, c] of up.all()) assert.ok(allowed.has(h), `walk: colour ${h} (${c} px)`);
  // Same seed, same inputs, same frame.
  const run = () => page.evaluate(() => { window.__hl.goto('solid'); window.__hl.setSeed(5); window.__hl.step(20, { right: true }); window.__hl.step(20, { down: true }); window.__hl.step(20, { left: true, roll: true }); window.__hl.step(20, { up: true, jump: true }); return window.__hl.frame().hash; });
  assert.equal(await run(), await run(), 'frame hash differs between two identical runs');
  ok('solid: palette only while walking, deterministic frame hash over walk, roll and jump in four directions');
  await page.close();
}

// 3. Low and Medium quality draw the same room without errors, in palette colours, with the hero's faces.
for (const q of ['low', 'medium']) {
  const page = await open(q, 3);
  const f = await grab(page, [[20]]);
  const all = f.all();
  for (const [h, c] of all) assert.ok(allowed.has(h), `${q}: colour ${h} (${c} px)`);
  assert.ok((all.get('#c9b79a') || 0) > 8000 && (all.get('#fff3c8') || 0) >= 60 && (all.get('#e8ffff') || 0) >= 8, `${q}: deck, hero top face and visor are drawn`);
  if (SHOTS) await page.locator('#screen').screenshot({ path: `${SHOTS}/solid_${q}_3x.png` });
  ok(`${q}: the room and the hero draw in palette colours`);
  await page.close();
}

await browser.close();
assert.deepEqual(errors, [], 'page errors: ' + errors.join('\n'));
console.log(`solid.e2e: ${n} checks passed`);
