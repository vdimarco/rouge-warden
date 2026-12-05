// Solid view in the browser (round 6 rules): the three-quarter hero in four facings (37 px, two legs, antenna with
// an amber tip), the deck with its pool and one streak, the navy slab side, the stack shadow, the gold stack, the
// wires, the banded backdrop and its motes. Needs the site on 8765.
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
  // The keys follow the screen (a straight move on the screen is a diagonal on the floor), so the four facings
  // come from right, up, left, and left then up (each grab starts at the spawn) (anim/rig_hero_3d.js hero3dFacing).
  const moves = [['spawn', []], ['right', [[14, { right: true }], [20]]], ['up', [[14, { up: true }], [20]]], ['left', [[14, { left: true }], [20]]], ['up2', [[6, { left: true }], [20], [14, { up: true }], [20]]]];
  const want = { spawn: 0, right: 0, up: 3, left: 1, up2: 2 };
  const seen = {}, tall = {};
  for (const [name, script] of moves) {
    const f = await grab(page, [[5], ...script], true);
    const [fx, fy] = f.feet;
    assert.equal(f.hero.facing, want[name], `${name}: facing`);
    const c = f.count(fx - 14, fy - 42, fx + 14, fy + 2);
    const g = (k) => c.get(k) || 0;
    // A top face (cream), a lit side face, and the outline, in every facing.
    assert.ok(g('#fff3c8') >= 60, `${name}: top face px ${g('#fff3c8')}`);
    assert.ok(g('#f2e6d0') >= 90, `${name}: lit side face px ${g('#f2e6d0')}`);
    assert.ok(g('#3a1d10') >= 70, `${name}: outline px ${g('#3a1d10')}`);
    // The top face is above the side faces: its px lie in the upper rows of the head.
    let topRows = 0, sideRows = 0, tn = 0, sn = 0;
    for (let y = fy - 42; y <= fy + 2; y++) for (let x = fx - 14; x <= fx + 14; x++) { const k = f.at(x, y); if (k === '#fff3c8') { topRows += y; tn++; } else if (k === '#f2e6d0') { sideRows += y; sn++; } }
    assert.ok(topRows / tn < sideRows / sn - 5, `${name}: the top face is above the side face (${(topRows / tn - fy).toFixed(1)} against ${(sideRows / sn - fy).toFixed(1)})`);
    // The lit face is the left one: its px are left of the feet centre on average. The right face is the shade tone.
    let lx = 0; for (let y = fy - 28; y <= fy - 4; y++) for (let x = fx - 14; x <= fx + 14; x++) if (f.at(x, y) === '#f2e6d0') lx += x - fx;
    assert.ok(lx / sn < -1, `${name}: the lit face is on the left`);
    // The visor core ('#e8ffff' is used by nothing else in the room) shows when the face is toward the camera.
    seen[name] = g('#e8ffff');
    if (want[name] < 2) assert.ok(g('#e8ffff') >= 8 && g('#5ff3ff') >= 40, `${name}: visor px ${g('#5ff3ff')}, core ${g('#e8ffff')}`);
    else assert.equal(g('#e8ffff'), 0, `${name}: no visor from behind`);
    // Where the visor is: right of the centre in facing 0, left of it in facing 1.
    if (want[name] < 2) { let vx = 0; for (let y = fy - 42; y <= fy; y++) for (let x = fx - 14; x <= fx + 14; x++) if (f.at(x, y) === '#e8ffff') vx += x - fx; assert.ok(want[name] === 0 ? vx > 0 : vx < 0, `${name}: the visor is on the ${want[name] === 0 ? 'right' : 'left'} face`); }
    // The whole figure is in the outline 22 to 26 px apart at the head.
    const row = []; for (let x = fx - 16; x <= fx + 16; x++) row.push(f.at(x, fy - 22));
    const span = row.lastIndexOf('#3a1d10') - row.indexOf('#3a1d10');
    assert.ok(span >= 22 && span <= 26, `${name}: head ${span} px wide`);
    // Round 6: the antenna ends in a 2 x 2 amber tip in every facing; the figure is 36 px or more from the tip to
    // the outline under the soles (round 5: 26 px to the top of the head, 34 with the antenna).
    const tip = []; for (let y = fy - 42; y <= fy - 28; y++) for (let x = fx - 14; x <= fx + 14; x++) if (f.at(x, y) === '#ffb23d') tip.push([x, y]);
    assert.equal(tip.length, 4, `${name}: ${tip.length} amber tip px`);
    const tx = tip.map((t) => t[0]), ty = tip.map((t) => t[1]);
    assert.ok(Math.max(...tx) - Math.min(...tx) === 1 && Math.max(...ty) - Math.min(...ty) === 1, `${name}: the tip is 2 by 2`);
    let sole = -99; for (let y = fy - 4; y <= fy + 5; y++) for (let x = fx - 8; x <= fx + 8; x++) if (f.at(x, y) === '#3a1d10') sole = Math.max(sole, y);
    tall[name] = sole - Math.min(...ty) + 1;
    assert.ok(tall[name] >= 36 && tall[name] <= 42, `${name}: ${tall[name]} px from the tip to the outline under the soles`);
    await clip(page, `solid_hero_${name}_6x.png`, fx - 32, fy - 50, 64, 64, 6);
  }
  ok(`hero: three-quarter with a top and a lit side face in four facings; spawn faces the camera (visor core px: ${JSON.stringify(seen)}); amber tip 2 by 2 in each; height ${JSON.stringify(tall)}`);

  // The roll is a box that turns; the jump keeps the figure and leaves the shadow on the deck.
  const r = await grab(page, [[5], [8, { right: true, roll: true }]], true);
  assert.ok(r.hero.rolling, 'rolling');
  // The frame draws the ball where the hero was a tick ago (4.6 px at roll speed), so the window reaches further back.
  const rc = r.count(r.feet[0] - 20, r.feet[1] - 28, r.feet[0] + 14, r.feet[1] + 3);
  assert.ok((rc.get('#fff3c8') || 0) + (rc.get('#f2e6d0') || 0) >= 150 && (rc.get('#3a1d10') || 0) >= 50, 'roll: a box in the shell tones with an outline');
  let above = 0; for (let y = r.feet[1] - 44; y < r.feet[1] - 28; y++) for (let x = r.feet[0] - 10; x <= r.feet[0] + 10; x++) if (r.at(x, y) === '#fff3c8') above++;      // the top-face tone only: the streak's core on the deck is the side-face tone
  assert.ok(above === 0, `roll: the ball is low (${above} top-face px above 28 px; the standing figure is 28 px to the top of its head and 37 with the antenna)`);
  await clip(page, 'solid_roll_6x.png', r.feet[0] - 32, r.feet[1] - 50, 64, 64, 6);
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
  // The steps are level bands 68 px or more apart, so no patch holds three of them.
  let clean = 0, patches = 0;
  for (let y = 6; y < 258; y += 14) for (let x = 6; x < 468; x += 14) {
    const m = f.count(x, y, x + 11, y + 11); if (![...m.keys()].every((k) => BACK.includes(k))) continue;
    patches++; if (m.size === 1) clean++; else assert.ok(m.size === 2, `a backdrop patch holds more than one step edge (${x},${y}: ${[...m].map((e) => e.join(':')).join(' ')})`);
  }
  assert.ok(patches >= 120 && clean / patches > 0.6, `backdrop: ${clean} of ${patches} patches are one flat colour`);
  // Round 6: a vertical ramp. Down a column the steps come in order, dark at the top. Inside a band a row is one
  // colour (a mote's halo may add two changes); round 5 had ellipses, so a row crossed several steps.
  for (const y of [20, 60, 120, 200]) { let flips = 0, prev = f.at(0, y); for (let x = 1; x < 480 && BACK.includes(f.at(x, y)); x++) { if (f.at(x, y) !== prev) flips++; prev = f.at(x, y); } assert.ok(flips <= 4, `backdrop row ${y}: ${flips} colour changes (flat bands)`); }
  // The dither is a narrow band: at a step edge, 4 rows hold a 2 px checker of the two steps, and no other row does.
  let ditherRows = [];
  { const rows = []; let prevStep = -1;
    for (let y = 0; y < 226; y++) {                    // the slab's corner begins under row 228 at the left edge
      const seg = []; for (let x = 0; x < 24; x++) seg.push(f.at(x, y));
      if (!seg.every((k) => BACK.includes(k))) continue;   // a mote
      const kinds = new Set(seg); let flips = 0; for (let i = 1; i < seg.length; i++) if (seg[i] !== seg[i - 1]) flips++;
      if (kinds.size === 2 && flips >= 8) { rows.push(y); const idx = [...kinds].map((k) => BACK.indexOf(k)).sort(); assert.equal(idx[1] - idx[0], 1, `row ${y} mixes two neighbouring steps`); assert.ok(flips <= 12, `row ${y}: 2 px cells`); continue; }
      if (kinds.size === 1) { const st = BACK.indexOf(seg[0]); assert.ok(st >= prevStep, `row ${y}: the steps get lighter down the frame`); prevStep = st; }
    }
    const groups = []; for (const y of rows) { if (groups.length && y - groups[groups.length - 1][1] === 1) groups[groups.length - 1][1] = y; else groups.push([y, y]); }
    assert.ok(groups.length === 2 && groups.every((g) => g[1] - g[0] + 1 === 4), `dither bands at the left edge: ${groups.map((g) => g.join('-')).join(' ')}`);
    assert.ok(prevStep >= 2, 'three steps or more show down the left edge');
    ditherRows = groups; }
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
  ok(`backdrop: a vertical ramp of four flat teal bands (${BACK.map((c) => all.get(c)).join(', ')} px), ${clean} of ${patches} patches clean, 4 px checker at rows ${ditherRows.map((g) => g.join('-')).join(', ')}, ${motes} motes in view`);

  // Deck: the light step, flat. The pool: one lighter flat step with a hard edge; no dithered band and no brown stain.
  const flat = (x, z, r, hex, what) => { const [sx, sy] = f.scr(x, 0, z); const m = f.count(sx - r, sy - r, sx + r - 1, sy + r - 1); assert.ok(m.size === 1 && m.has(hex), `${what}: ${[...m].map((e) => e.join(':')).join(' ')}`); };
  flat(22, 106, 8, '#c9b79a', 'deck patch'); flat(-10, -188, 8, '#c9b79a', 'deck patch behind the stack');
  // Round 6: the pool is smaller (r 36 at z -8) and lies in front of the stack.
  flat(-24, 0, 4, '#ffd08a', 'pool patch'); flat(22, 1, 4, '#ffd08a', 'pool patch');
  flat(-27, 36, 4, '#c9b79a', 'deck where the round 5 pool was');
  // Across the pool's front edge (world z -6 to 40 at x -27): pool, then deck, one change, no checker.
  { const cols = []; for (let z = -6; z <= 40; z++) { const [sx, sy] = f.scr(-27, 0, z); cols.push(f.at(sx, sy)); }
    const kinds = new Set(cols); let flips = 0; for (let i = 1; i < cols.length; i++) if (cols[i] !== cols[i - 1]) flips++;
    assert.ok(kinds.has('#ffd08a') && kinds.has('#c9b79a') && kinds.size === 2 && flips === 1 && cols[0] === '#ffd08a', `pool edge: ${flips} changes, colours ${[...kinds].join(' ')}`); }
  // The round 4 stain was a tan half-disc with a dithered rim: '#6e5f52' and '#a2501f' mixed into the deck in front
  // of the stack. In the pool region outside the stack shadow there is none of either.
  { let stain = 0, total = 0; for (let z = 4; z <= 40; z += 2) for (let x = -36; x <= 36; x += 2) { const [sx, sy] = f.scr(x, 0, z); const k = f.at(sx, sy); total++; if (k === '#6e5f52' || k === '#a2501f' || k === '#d9772c') stain++; }
    assert.ok(stain <= total * 0.02, `pool: ${stain} of ${total} samples are brown`); }
  // The glossy streak (round 6: one band in two steps; round 5 had a wide and a thin band). Along world z at
  // x -40, inside one deck plate, it is: deck, the band, its lighter core, the band, deck. Nothing else.
  { const cols = []; for (let z = 100; z <= 162; z++) { const [sx, sy] = f.scr(-40, 0, z); cols.push(f.at(sx, sy)); }      // from z 100: nearer the stack the hero and the shell's markers stand in front of the line
    const DECKC = '#c9b79a', BAND = '#ffd08a', CORE = '#f2e6d0';
    assert.ok(cols.every((k) => k === DECKC || k === BAND || k === CORE), `streak line colours: ${[...new Set(cols)].join(' ')}`);
    // The slanted edge steps by a px along this line, so a lone px next to the edge is not a second band.
    const on = cols.map((k, i) => k !== DECKC && (cols[i - 1] !== DECKC && i > 0 || cols[i + 1] !== DECKC && i < cols.length - 1));
    const lone = cols.filter((k, i) => k !== DECKC && !on[i]).length;
    assert.ok(lone <= 2, `${lone} lone px beside the band`);
    let enters = 0, leaves = 0; for (let i = 1; i < on.length; i++) { if (!on[i - 1] && on[i]) enters++; if (on[i - 1] && !on[i]) leaves++; }
    assert.ok(enters === 1 && leaves === 1 && cols[0] === DECKC && cols[cols.length - 1] === DECKC, `one streak on the line (${enters} in, ${leaves} out)`);
    const first = on.indexOf(true), last = on.lastIndexOf(true);
    const core = cols.filter((k) => k === CORE).length, band = last - first + 1;
    assert.ok(cols[first] === BAND && cols[last] === BAND && core >= 6 && core * 2.5 <= band && band >= 30 && band <= 46, `streak ${band} px along z with a core of ${core}`);
    const c0 = cols.indexOf(CORE), c1 = cols.lastIndexOf(CORE);
    assert.ok(c0 - first >= 8 && last - c1 >= 8, 'the core is inside the band');
    // It slants along the deck: the core is found far apart in z at two places across the deck.
    const hit = (x) => { for (let z = 210; z >= -30; z--) { const [sx, sy] = f.scr(x, 0, z); if (f.at(sx, sy) === CORE) return z; } return null; };
    const zl = hit(-44), zr = hit(-12);
    assert.ok(zl !== null && zr !== null && zl - zr >= 80, `the streak slants along the deck: core at z ${zl} by the left edge, z ${zr} at x -12`); }
  // The slab's side (round 6): a navy face under the deck edge, 14 to 16 px tall, with a lit lower row, a foot rail,
  // panel seams (a dark line and a lit line) and a brass rivet.
  let sideFace = 0;
  { const [sx, sy] = f.scr(48, 0, 84); const col = []; for (let i = 0; i < 26; i++) col.push(f.at(sx, sy + i));
    const n0 = col.indexOf('#2b2536'), n1 = col.lastIndexOf('#2b2536');
    assert.ok(n0 >= 2 && n0 <= 5 && col.slice(n0, n1 + 1).every((k) => k === '#2b2536'), `navy under the lip: ${col.join(' ')}`);
    const face = n1 - n0 + 1 + (col[n0 - 1] === '#1a1220' ? 1 : 0) + (col[n1 + 1] === '#433c50' ? 1 : 0);
    assert.ok(face >= 14 && face <= 16, `the navy face is ${face} px tall`);
    assert.ok(col[n1 + 1] === '#433c50' && col[n1 + 2] === '#4a555c', `a lit row and the foot rail under it: ${col.slice(n1 + 1, n1 + 4).join(' ')}`);
    const row = []; for (let z = 62; z <= 126; z++) { const [rx, ry] = f.scr(48, 10, z); row.push(f.at(rx, ry)); }
    const seam = row.findIndex((k, i) => k === '#08121a' && row[i + 1] === '#433c50');
    assert.ok(seam >= 0, `a panel seam on the side: ${row.join(' ')}`);
    assert.ok(row.filter((k) => k === '#2b2536').length >= row.length * 0.6, 'the side is navy between the seams');
    let brass = 0; for (let z = 62; z <= 126; z++) for (const y of [9, 10, 11]) { const [rx, ry] = f.scr(48, y, z); if (['#c9b79a', '#ffd08a'].includes(f.at(rx, ry))) brass++; }
    assert.ok(brass >= 2 && brass <= 12, `a brass rivet on the panel (${brass} px)`);
    sideFace = face; }
  ok(`deck: flat light step, a smaller flat pool with a hard edge, no brown stain, one streak with a core; navy side ${sideFace} px with seam and rivet`);

  // The stack's shadow: one hard shape in one flat step, on the pool in front of the stack.
  { const line = []; for (let z = -30; z <= 10; z++) { const [sx, sy] = f.scr(-27, 0, z); line.push(f.at(sx, sy)); }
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
    // Round 6: gold. The patch is #ffd36b and the plate #ffb23d (round 5: #ffd08a and #f2a24a).
    assert.equal(f.at(cx, cy), '#ffd36b', 'cap centre patch'); assert.equal(f.at(cx - 50, cy), '#ffb23d', 'cap plate around the patch');
    const col = []; for (let y = cy + 30; y < cy + 110; y++) col.push(f.at(cx - 30, y));
    const runs = col.join(' ').split(/#(?:d9772c|a2501f|f2a24a|ffd08a|ffb23d|ffd36b|1a1220|3a1d10)\b/).filter((s) => /#(5ff3ff|bff8ff|3fe0ff)/.test(s)).length;
    assert.ok(runs >= 3, `three glass gaps down the left face (${runs}): ${col.join(' ')}`);
    assert.ok(col.filter((k) => k === '#bff8ff').length >= 3, 'a white-cyan line in the glass');
    // The teal sheet: 5 px or more of #2b7b86 down the lit face with a bright core line in it.
    { const t0 = col.indexOf('#2b7b86'), t1 = col.lastIndexOf('#2b7b86'); const sheet = col.slice(t0, t1 + 1);
      assert.ok(t0 > 0 && sheet.filter((k) => k === '#2b7b86').length >= 5 && sheet.includes('#bff8ff'), `teal sheet: ${sheet.join(' ')}`); }
    // Rivets: 3 px discs of the dark copper with a light px, on the cap's top face.
    let rivets = 0; for (let y = cy - 36; y <= cy + 36; y++) for (let x = cx - 70; x <= cx + 70; x++) if (f.at(x, y) === '#ffd08a' && f.at(x - 1, y) === '#d9772c' && f.at(x + 1, y) === '#d9772c' && f.at(x, y - 1) === '#d9772c') rivets++;
    assert.ok(rivets >= 8, `${rivets} rivets on the cap`);
    // Cut corners: the left corner of the cap is 3 px or more high at its outer edge (a point would be 1 px).
    const lx = f.scr(-36, -78, -34)[0]; let edge = -1;
    for (let x = cx - 80; x < cx && edge < 0; x++) for (let y = cy - 10; y <= cy + 10; y++) if (['#ffb23d', '#ffd36b'].includes(f.at(x, y))) { edge = x; break; }
    let hgt = 0; for (let y = cy - 12; y <= cy + 12; y++) if (['#ffb23d', '#ffd36b'].includes(f.at(edge + 1, y))) hgt++;
    assert.ok(edge > 0 && Math.abs(edge - lx) < 8 && hgt >= 3, `cap left corner is cut: ${hgt} px high at its edge (x ${edge})`);
    ok(`stack: gold cap with centre patch, ${runs} cyan rows down the face (three glass gaps and the teal plate's rim) with a white-cyan line, ${rivets} rivets, cut corner ${hgt} px`); }

  // A wire drops over the slab edge: under the edge of the deck there is a vertical run of bright cyan.
  { let best = 0;
    for (let x = 150; x < 380; x++) { let run = 0, top = -1; for (let y = 150; y < 260; y++) { if (BRIGHT.has(f.at(x, y)) && BRIGHT.has(f.at(x, y + 1)) && !BRIGHT.has(f.at(x - 5, y)) && !BRIGHT.has(f.at(x + 5, y))) { run++; if (top < 0) top = y; } else if (run) break; } best = Math.max(best, run); }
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
