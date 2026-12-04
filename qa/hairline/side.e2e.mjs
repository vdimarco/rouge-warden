// Side view in the browser, rounds 4 to 6: the picture is checked, pixel by pixel. Needs the site on 8765.
//   NODE_PATH=qa/browser/node_modules node qa/hairline/side.e2e.mjs
// Env: SITE_URL, CHROME, SHOTS (a folder: keeps side_*.png pictures at 3x and a hero picture at 8x).
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import zlib from 'node:zlib';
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
const W = 480, H = 270;
const OUT = '#1a1220', WALL = '#12303a';
const SHELL = ['#f2e6d0', '#c9b79a', '#6e5f52'];
const BEAM = ['#1f5a66', '#2b7b86', '#1596b8'];   // round 8: one step brighter, over the teal wall
const COPPER = new Set(['#3a1d10', '#6b3216', '#a2501f', '#d9772c', '#f2a24a', '#ffd08a', '#ffd36b']);
// Round 5: the wall ramp, the far layer colours, the mid layer colours, the under-deck colours, the hero's line and trim.
const WALLS = ['#0c1c26', '#12303a', '#1a4350', '#1f5a66'];   // round 8: the teal wall of anchor.jpg
const FAR = new Set(['#1a1220', '#2b2536', '#3a1d10', '#6b3216', '#1f5a66', '#2b7b86']);   // round 8: copper columns in shade
const MIDC = new Set(['#2b2536', '#3a1d10', '#6b3216', '#a2501f']);
// Round 6: the hero's outline is the shared warm grey (it is in every biome palette). It was the B1 brown #3a1d10.
const LINE = '#6e5f52', BROWN = '#6b3216';
const allowed = new Set(paletteFor('B1'));
const lum = (h) => parseInt(h.slice(1, 3), 16) * 0.299 + parseInt(h.slice(3, 5), 16) * 0.587 + parseInt(h.slice(5, 7), 16) * 0.114;

// A PNG writer for the pictures (no libraries).
function png(w, h, rgba) {
  const tab = []; for (let i = 0; i < 256; i++) { let c = i; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; tab[i] = c >>> 0; }
  const crc = (b) => { let c = 0xffffffff; for (const x of b) c = tab[(c ^ x) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
  const chunk = (t, d) => { const l = Buffer.alloc(4); l.writeUInt32BE(d.length); const td = Buffer.concat([Buffer.from(t), d]); const c = Buffer.alloc(4); c.writeUInt32BE(crc(td)); return Buffer.concat([l, td, c]); };
  const ih = Buffer.alloc(13); ih.writeUInt32BE(w, 0); ih.writeUInt32BE(h, 4); ih[8] = 8; ih[9] = 6;
  const raw = Buffer.alloc((w * 4 + 1) * h);
  for (let y = 0; y < h; y++) Buffer.from(rgba.buffer, y * w * 4, w * 4).copy(raw, y * (w * 4 + 1) + 1);
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ih), chunk('IDAT', zlib.deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]);
}
function save(name, px, x0, y0, w, h, k) {
  if (!SHOTS) return;
  const o = new Uint8Array(w * k * h * k * 4);
  for (let y = 0; y < h * k; y++) for (let x = 0; x < w * k; x++) {
    const sx = Math.min(W - 1, Math.max(0, x0 + ((x / k) | 0))), sy = Math.min(H - 1, Math.max(0, y0 + ((y / k) | 0)));
    const i = (sy * W + sx) * 4, j = (y * w * k + x) * 4;
    o[j] = px[i]; o[j + 1] = px[i + 1]; o[j + 2] = px[i + 2]; o[j + 3] = 255;
  }
  writeFileSync(`${SHOTS}/${name}.png`, png(w * k, h * k, o));
}

const browser = await chromium.launch({
  executablePath: exe,
  args: ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'],
});
const page = await browser.newPage({ viewport: { width: 1440, height: 810 } });
page.on('pageerror', (e) => errors.push(e.message));
page.on('console', (msg) => { if (msg.type() === 'error') errors.push(msg.text()); });
await page.goto(`${SITE}/hairline/?test&scale=3&view=side&quality=high`);
await page.evaluate(() => window.__hl.ready);

// One frame with the hero at a place. Returns the pixels and a reader in WORLD px.
async function shot(x, y, steps = 40) {
  const r = await page.evaluate(({ x, y, steps }) => {
    const h = window.__hl;
    h.setSeed(11);
    h.goto('side', null, { x, y });
    h.step(steps);
    h.frame();
    return { px: Array.from(h.pixels(0, 0, 480, 270)), s: h.state() };
  }, { x, y, steps });
  const px = Uint8Array.from(r.px);
  const cx = Math.round(r.s.camera.x), cy = Math.round(r.s.camera.y);
  const at = (wx, wy) => { const sx = wx - cx, sy = wy - cy; if (sx < 0 || sy < 0 || sx >= W || sy >= H) return null; const i = (sy * W + sx) * 4; return '#' + [px[i], px[i + 1], px[i + 2]].map((v) => v.toString(16).padStart(2, '0')).join(''); };
  for (let i = 0; i < px.length; i += 4) { const hx = '#' + [px[i], px[i + 1], px[i + 2]].map((v) => v.toString(16).padStart(2, '0')).join(''); assert.ok(allowed.has(hx), `colour ${hx} is not in the B1 palette`); }
  // The main colour of a 5 x 5 block (a mote may cross one pixel).
  const main = (wx, wy) => { const c = new Map(); for (let y = -2; y <= 2; y++) for (let x = -2; x <= 2; x++) { const h = at(wx + x, wy + y); c.set(h, (c.get(h) || 0) + 1); } return [...c].sort((a, b) => b[1] - a[1])[0][0]; };
  return { px, at, main, cx, cy, hero: r.s.hero, state: r.s };
}

const SY = 208, LX = 320, LY = 64;

// ------------------------------------------------------------------ the lamp beam and the pool (hero away)
{
  const f = await shot(88, 224);
  save('side_spawn_3x', f.px, 0, 0, W, H, 3);
  // Round 6 (changed): one cone. Its three ramp colours are three flat steps along its length: the lightest
  // under the lamp, the darkest ends on the stage. A row of the cone is one colour, so there is one cone and not
  // three nested ones. (Round 5: steps went across the cone, with a glow disc round it.)
  const rowAt = (y) => { const r = []; for (let x = LX - 90; x <= LX + 90; x++) r.push(f.at(x, y)); return r; };
  // The share of each of the two lighter steps in the 120 px round the axis. The renderer may put one pixel of
  // the next step on each side edge of the cone, so a row holds at most 2 px that are not its own step.
  const cnt = (y, c) => rowAt(y).slice(30, 151).filter((q) => q === c).length;
  assert.ok(cnt(100, BEAM[2]) >= 30 && cnt(100, BEAM[1]) <= 2, `row 100 of the cone is the light step: ${cnt(100, BEAM[2])} px, ${cnt(100, BEAM[1])} px of the middle step`);
  assert.ok(cnt(140, BEAM[1]) >= 50 && cnt(140, BEAM[2]) === 0, `row 140 of the cone is the middle step: ${cnt(140, BEAM[1])} px`);
  assert.ok(cnt(185, BEAM[0]) >= 80 && cnt(185, BEAM[1]) <= 2 && cnt(185, BEAM[2]) === 0, `row 185 of the cone is the dim step: ${cnt(185, BEAM[0])} px`);
  assert.deepEqual([f.main(LX - 10, 80), f.main(LX - 10, 130), f.main(LX - 10, 185)], [BEAM[2], BEAM[1], BEAM[0]], 'three steps down the axis');
  const beamPx = rowAt(140).filter((c) => c === BEAM[1]).length, w100 = rowAt(100).filter((c) => c === BEAM[2]).length, w185 = rowAt(185).filter((c) => c === BEAM[0]).length;
  assert.ok(beamPx >= 40 && beamPx <= 110, `the cone is ${beamPx} px wide at y 140`);
  assert.ok(w100 < beamPx && beamPx < w185, `the cone widens toward the stage: ${w100}, ${beamPx}, ${w185} px`);
  // The cone stands in the vertical band of the wall: the band's core shows on both sides of it at y 100, the
  // band outside the core, then the wall.
  assert.equal(f.main(LX + 25, 100), WALLS[3], 'the core of the band beside the cone');
  assert.equal(f.main(LX - 80, 100), WALLS[2], 'the band beside its core');
  // Steps go up toward the axis: the level never drops on the way in.
  const level = (c) => BEAM.indexOf(c);
  let peak = -1;
  for (let x = LX - 90; x <= LX; x++) { const l = level(f.at(x, 100)); if (l < 0) continue; assert.ok(l >= peak, `beam level drops toward the axis at x ${x}`); peak = Math.max(peak, l); }
  assert.equal(peak, 2, 'the axis has the brightest step');
  // Outside the cone and its glow the wall is not lit: far left and far right of the lamp at the same height.
  assert.ok(!BEAM.includes(f.main(LX - 100, 140)) && !BEAM.includes(f.main(LX + 100, 140)), 'no beam outside the cone');
  // Flat steps (decision A4): in a 16 x 16 block on the beam axis at most a quarter of the pixels differ from the main colour.
  for (const [bx, by] of [[LX - 8, 90], [LX - 8, 135], [LX - 8, 172]]) {
    const cnt = new Map();
    for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) { const c = f.at(bx + x, by + y); cnt.set(c, (cnt.get(c) || 0) + 1); }
    const main = Math.max(...cnt.values());
    assert.ok(main >= 192, `beam block at ${bx},${by}: ${256 - main} of 256 px differ from the main colour (${[...cnt]})`);
  }
  // The beam is brightest near the lamp: the top step reaches the lamp, the dim step is the edge near the floor.
  assert.equal(f.at(LX, LY + 12), BEAM[2]);
  ok(`lamp beam: one cone in 3 flat steps along its length, ${w100}, ${beamPx} and ${w185} px wide, no full-area dither`);

  // The lamp itself: a bright warm bulb pixel at the cone mouth and a dark outline round the shade.
  const bulb = f.at(LX, LY - 1);
  assert.ok(lum(bulb) > 170 && parseInt(bulb.slice(1, 3), 16) > parseInt(bulb.slice(5, 7), 16), `bulb colour ${bulb}`);
  ok('lamp: a warm bulb at the mouth of the beam');

  // The top face of the stage, on the row 2 px over the walk line. Warm, bright in the middle, falling in steps.
  const y = SY - 2;
  const mid = f.at(LX, y), side = f.at(LX - 70, y), edge = f.at(LX - 92, SY - 1);
  assert.ok(lum(mid) >= 190, `the pool centre is bright: ${mid}`);
  assert.ok(COPPER.has(mid) && COPPER.has(side) && COPPER.has(edge), `the face is copper and gold: ${mid} ${side} ${edge}`);
  assert.ok(lum(mid) > lum(edge) + 40, `the pool is brighter than the face edge: ${mid} against ${edge}`);
  // Round 6 (changed): the face is three flat rings with a darker groove between them (anchor.jpg). The rings
  // get lighter toward the middle. Round 5 measured a pool that fell in steps with no groove.
  const ring = (dx) => f.at(LX - dx, y), seen = [];
  for (let x = LX; x >= LX - 85; x--) { const c = f.at(x, SY - 1); if (seen[seen.length - 1] !== c) seen.push(c); }
  const steps = seen.length;
  assert.ok(steps >= 5 && steps <= 7, `the face from the middle to the rim: ${seen}`);
  assert.ok(lum(ring(20)) > lum(ring(72)) && lum(ring(72)) > lum(ring(84)), `inner disc ${ring(20)}, mid ring ${ring(72)}, rim ring ${ring(84)}`);
  for (let i = 1; i + 1 < seen.length; i++) if (lum(seen[i]) < lum(seen[i - 1]) && lum(seen[i]) < lum(seen[i + 1])) assert.equal(seen[i], '#a2501f', 'a groove is the dark copper step');
  assert.ok(seen.filter((c, i) => i > 0 && i + 1 < seen.length && lum(c) < lum(seen[i - 1]) && lum(c) < lum(seen[i + 1])).length === 2, 'two grooves part the three rings');
  for (let dx = 1; dx <= 90; dx++) assert.equal(f.at(LX - dx, SY - 1), f.at(LX + dx - 1, SY - 1), `the face is the same on both sides of the lamp at ${dx}`);
  // The face is lit more than the front of the drum under it, and more than the deck beside the stage.
  const mean = (x0, x1, yy) => { let s = 0, k = 0; for (let x = x0; x < x1; x++) { s += lum(f.at(x, yy)); k++; } return s / k; };
  const faceL = mean(LX - 60, LX + 60, SY - 2), drumL = mean(LX - 60, LX + 60, SY + 16), deckL = mean(150, 200, 226);
  assert.ok(faceL > drumL + 40 && faceL > deckL + 40, `face ${faceL.toFixed(0)}, drum ${drumL.toFixed(0)}, deck ${deckL.toFixed(0)}`);
  // The face has height: lit copper from 5 px over the walk line to 3 px under it.
  for (const dy of [-5, -3, 0, 3]) assert.ok(COPPER.has(f.at(LX + 30, SY + dy)), `the face covers y ${SY + dy}: ${f.at(LX + 30, SY + dy)}`);
  ok(`stage: lit top face (${faceL.toFixed(0)}) over a darker drum (${drumL.toFixed(0)}); three rings and two grooves`);

  // Outlines on level pieces: the pixel just outside the top edge of the deck, the stage face and a platform,
  // and beside the pillar and the stage drum, is the one outline colour.
  // Each entry: a piece, a world x, and the world y of its top row (from the room tiles and the stage numbers).
  // Round 6: the face is an ellipse 14 px high; its top row over the middle is FACE_TOP (it was SY - 7).
  let FACE_TOP = SY; while (COPPER.has(f.at(LX - 50, FACE_TOP - 1))) FACE_TOP--;
  let faceBottom = SY; while (f.at(LX - 50, faceBottom + 1) !== OUT && f.at(LX - 50, faceBottom + 1) !== '#a2501f') faceBottom++;
  assert.ok(SY - FACE_TOP >= 5 && SY - FACE_TOP <= 10, `the face starts ${SY - FACE_TOP} px over the walk line`);
  for (const [name, x, top] of [['deck', 180, 224], ['deck right', 470, 224], ['stage face', LX - 50, FACE_TOP], ['stage face', LX + 40, FACE_TOP], ['platform', 120, 160], ['small platform', 448, 160], ['top platform', 190, 112]]) {
    assert.ok(COPPER.has(f.at(x, top)), `${name}: its top row at ${x},${top} is copper (${f.at(x, top)})`);
    assert.equal(f.at(x, top - 1), OUT, `${name} at x ${x}: the pixel over its top edge (y ${top - 1}) is ${f.at(x, top - 1)}`);
  }
  // Side edges: the left pillar ends at x 31. Round 6: the drum is 188 px wide (x 226 to 413; it was 230 to 409).
  for (const [name, y, edge, dx] of [['left pillar', 60, 31, 1], ['stage drum', SY + 12, 226, -1], ['stage drum right', SY + 12, 413, 1]]) {
    assert.ok(COPPER.has(f.at(edge, y)), `${name}: edge pixel ${f.at(edge, y)}`);
    assert.equal(f.at(edge + dx, y), OUT, `${name}: the pixel beside its edge is ${f.at(edge + dx, y)}`);
  }
  ok('outlines: 1 px in one dark colour on the deck, the stage, the platforms and the pillar');

  // The back wall is not only teal: between the level pieces, the machines of the far and mid layers show.
  let wallPx = 0, machinePx = 0, brightPx = 0;
  for (let yy = 30; yy < 150; yy++) for (let x = 40; x < 480; x++) {
    const c = f.at(x, yy);
    if (WALLS.includes(c) || BEAM.includes(c)) wallPx++; else if (COPPER.has(c) || c === OUT || FAR.has(c) || MIDC.has(c)) machinePx++;
    if (c === '#f2a24a' || c === '#ffd08a') brightPx++;
  }
  const share = machinePx / (wallPx + machinePx);
  assert.ok(share > 0.3 && share < 0.75, `machines are ${(share * 100).toFixed(0)}% of the back area (wall ${wallPx}, machines ${machinePx})`);
  ok(`back wall: far and mid machines and pipes cover ${(share * 100).toFixed(0)}% of the area over the deck`);

  // ---- round 5: depth by colour. The camera is at 0 here, so the layers sit at their base places.
  assert.equal(f.cx, 0);
  const farC = f.main(408, 150), farC2 = f.main(152, 150), midC = f.main(126, 120), midPipe = f.main(478, 80), deckC = f.main(150, 232), wallC = f.main(440, 100);
  assert.ok(farC === '#2b2536' && farC2 === '#2b2536', `far column body: ${farC} ${farC2}`);   // round 8: copper in shade
  assert.ok(MIDC.has(midC) && MIDC.has(midPipe), `mid tank ${midC}, mid pipe ${midPipe}`);
  assert.equal(wallC, WALLS[1], 'wall beside the far column');   // round 6: the wall outside the band is step 1 (the radial glow of round 5 made it step 2 here)
  // Round 8 (anchor.jpg): the far columns are dark against the teal wall; mid and deck stay brighter.
  assert.ok(lum(farC) <= lum(wallC) + 4 && lum(farC) + 10 < lum(midC) && lum(midC) + 25 < lum(deckC), `value order wall ${lum(wallC).toFixed(0)}, far ${lum(farC).toFixed(0)}, mid ${lum(midC).toFixed(0)}, deck ${lum(deckC).toFixed(0)}`);
  // Round 6 (changed, was under 16): the wall outside the light band is one step darker, so the far column is
  // 23 over it. It stays far under the mid layer and the deck (the order above).
  assert.ok(Math.abs(lum(farC) - lum(wallC)) < 26, 'the far column stays near the wall');
  // In the back area (over the platforms' height, away from the pillar) the two brightest coppers belong to the
  // level only: the columns x 370 to 440 and 500 to 560 between y 30 and 150 hold far and mid shapes only.
  for (let yy = 30; yy < 150; yy += 2) for (const [x0, x1] of [[372, 436], [504, 560]]) for (let x = x0; x < x1; x += 2) {
    const c = f.at(x, yy);
    assert.ok(c !== '#f2a24a' && c !== '#ffd08a' && c !== '#d9772c', `bright copper ${c} in a back layer at ${x},${yy}`);
  }
  ok(`depth: wall ${wallC}, far ${farC}, mid ${midC}, deck ${deckC}: four values in order`);

  // Round 9 (the tile look): the wall is a grid of 32 px panels. The panels near the lamp are lighter, in whole
  // panels: core, band, wall. A panel has a light top and left edge and a dark bottom and right seam. No dither.
  assert.equal(f.main(LX + 25, 100), WALLS[3], 'the core panels');
  assert.equal(f.main(LX - 80, 100), WALLS[2], 'the band panels');
  assert.equal(f.main(80, 100), WALLS[1], 'the wall is a step darker at the side of the room');
  // Round 10: the tile ceiling covers the top 32 px, so the dark band of the wall shows only behind it.
  assert.ok(['#3a1d10', '#6b3216', '#04080c'].includes(f.main(300, 6)), 'the tile ceiling at the top: ' + f.main(300, 6));
  const wallSeen = new Set(); for (let i = 0; i < f.px.length; i += 4) { const h = '#' + [f.px[i], f.px[i + 1], f.px[i + 2]].map((v) => v.toString(16).padStart(2, '0')).join(''); if (WALLS.includes(h)) wallSeen.add(h); }
  assert.equal(wallSeen.size, 4, 'all four wall steps are in the picture');
  // The light is vertical: the same step down a column of panels, at three places.
  for (const [x, want] of [[LX - 80, WALLS[2]], [LX - 72, WALLS[2]], [LX - 40, WALLS[3]]]) for (const yy of [40, 60, 90]) assert.equal(f.main(x, yy), want, `column ${x} at y ${yy}`);
  // Panels are flat: inside one, a 16 x 16 block is mostly one colour (a vent or a bolt may cross it).
  for (const [bx, by] of [[LX - 60, 84], [436, 84]]) {
    const cnt = new Map();
    for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) { const c = f.at(bx + x, by + y); cnt.set(c, (cnt.get(c) || 0) + 1); }
    assert.ok(Math.max(...cnt.values()) >= 200, `wall block at ${bx},${by}: ${[...cnt]}`);
  }
  // The grid: at x 223 the dark seam of a wall panel, at 224 the light edge of a band panel, then flat band. Rows
  // where a trace or a mote crosses are skipped. No checker: the edge is hard.
  {
    let rows = 0;
    for (let yy = 46; yy < 74; yy++) {
      const a = f.at(221, yy), seam = f.at(223, yy), edge = f.at(224, yy), in2 = f.at(227, yy);
      if (a !== WALLS[1] || in2 !== WALLS[2]) continue;
      rows++;
      assert.equal(seam, WALLS[0], `the seam at row ${yy}`);
      assert.equal(edge, WALLS[3], `the light edge at row ${yy}`);
    }
    assert.ok(rows >= 20, `${rows} rows across the panel edge`);
  }
  ok('back wall: panels in three steps, with a light edge and a dark seam, no dither');

  // Glow clusters behind the deck edge on both sides of the stage, and motes in the air.
  const ORB = new Set(['#0b5a73', '#1596b8', '#1f5a66', '#2b7b86', '#3fe0ff']);   // round 6: three orb tones
  let orbL = 0, orbR = 0;
  for (let yy = 206; yy < 224; yy++) { for (let x = 36; x < 222; x++) if (ORB.has(f.at(x, yy))) orbL++; for (let x = 418; x < 480; x++) if (ORB.has(f.at(x, yy))) orbR++; }
  assert.ok(orbL >= 400 && orbR >= 250, `orb pixels over the deck line: ${orbL} left, ${orbR} right`);
  assert.ok(f.state.particles >= 60, `${f.state.particles} motes alive in the room`);
  // Motes in the picture: bright cyan pixels on the wall, away from lamps and platforms. Count groups by row and column.
  const MOTE = new Set(['#3fe0ff', '#bff8ff', '#ffb23d', '#1596b8', '#ffd36b']);
  let motes = 0, plus3 = 0, plus5 = 0;
  const seenAt = new Set();
  for (let yy = 20; yy < 205; yy++) for (let x = 60; x < 480; x++) {
    if (!MOTE.has(f.at(x, yy)) || seenAt.has(yy * 1000 + x)) continue;
    // Flood the group. Round 6: a mote is a point or a plus 3 or 5 px across (it was a square of 1 to 3 px). Larger groups are lamps.
    const stack = [[x, yy]]; let size = 0, x0 = x, x1 = x, y0 = yy, y1 = yy;
    while (stack.length) { const [a, b] = stack.pop(); if (a < 60 || a >= 480 || b < 20 || b >= 205 || seenAt.has(b * 1000 + a) || !MOTE.has(f.at(a, b))) continue; seenAt.add(b * 1000 + a); size++; x0 = Math.min(x0, a); x1 = Math.max(x1, a); y0 = Math.min(y0, b); y1 = Math.max(y1, b); stack.push([a + 1, b], [a - 1, b], [a, b + 1], [a, b - 1]); }
    if (x1 - x0 < 5 && y1 - y0 < 5 && size <= 9) { motes++; if (size === 5 && x1 - x0 === 2 && y1 - y0 === 2 && MOTE.has(f.at(x0 + 1, y0 + 1)) && !MOTE.has(f.at(x0, y0)) && !MOTE.has(f.at(x1, y1))) plus3++; if (size === 9 && x1 - x0 === 4 && y1 - y0 === 4 && !MOTE.has(f.at(x0, y0)) && !MOTE.has(f.at(x0 + 1, y0 + 1))) plus5++; }
  }
  assert.ok(motes >= 40, `${motes} motes in the picture`);
  assert.ok(plus3 >= 4 && plus5 >= 1, `plus-shaped motes in the picture: ${plus3} of 3 px, ${plus5} of 5 px`);
  ok(`glow: ${orbL} + ${orbR} orb pixels along the deck line, ${motes} motes in the picture`);

  // Under the deck: the ground, tiles in the two darkest copper steps and the void. No teal window panel.
  const underSeen = new Map();
  for (let yy = 224 + 18 + 1; yy < H; yy++) for (let x = 40; x < 216; x++) { const c = f.at(x, yy); underSeen.set(c, (underSeen.get(c) || 0) + 1); }
  for (const c of underSeen.keys()) assert.ok(['#04080c', '#3a1d10', '#6b3216', OUT].includes(c), `under the deck: colour ${c}`);
  const uAll = [...underSeen.values()].reduce((a, b) => a + b, 0);
  // Round 10: the ground is a mass of tiles. Most of it is the dark step; seams and pits are the void, edges the lit step.
  assert.ok(underSeen.get('#3a1d10') > uAll * 0.6 && underSeen.get('#04080c') > uAll * 0.05 && underSeen.get('#6b3216') > uAll * 0.05, `under the deck: ${[...underSeen]}`);
  // A seam every 16 px along the ground (x 48, 64, ...), and the dark step inside the tiles.
  for (const x of [48, 64, 96, 128]) assert.equal(f.at(x - 1, 250), '#04080c', 'a ground seam at ' + x);
  assert.equal(f.at(56, 252), '#3a1d10', 'the dark step inside a ground tile');
  // The slab over it is lit copper down to its shaded underside.
  assert.ok(lum(f.main(150, 232)) > 90 && lum(f.at(150, 240)) < 60, 'the slab: a lit face and a shaded underside');
  ok(`under the deck: void ${underSeen.get('#04080c')}, dark copper ${underSeen.get('#3a1d10')}, lit ${underSeen.get('#6b3216')} px`);

  // Round 6 (changed): the stage is a round drum. Its side is flat bands that get darker toward the ends, the
  // same on both sides; its top edge and its bottom edge curve. Round 5 measured a lit spill band on a box.
  const yb = SY + 12, band = [10, 50, 75, 90].map((dx) => f.at(LX + dx, yb));
  for (let i = 1; i < band.length; i++) assert.ok(lum(band[i]) < lum(band[i - 1]), `drum side bands get darker toward the end: ${band}`);
  assert.deepEqual([10, 50, 75, 90].map((dx) => f.at(LX - dx - 1, yb)), band, 'the same bands on the left half');
  const topOf = (x) => { let yy = SY + 4; while (COPPER.has(f.at(x, yy - 1))) yy--; return yy; };
  // Round 10: the drum stands on the tile ground, so its bottom is its outline (it was the void).
  const botOf = (x) => { let yy = 238; while (![OUT, '#04080c'].includes(f.at(x, yy + 1)) && yy < H - 1) yy++; return yy; };
  assert.ok(topOf(LX - 90) - topOf(LX - 30) >= 2, `the top face curves down at its end: ${topOf(LX - 30)} in the middle, ${topOf(LX - 90)} at the end`);
  assert.ok(botOf(LX - 60) - botOf(LX - 92) >= 3, `the bottom of the drum curves up at its end: ${botOf(LX - 60)} and ${botOf(LX - 92)}`);
  assert.equal(f.at(LX - 20, SY + 24), '#0c1c26', 'a dark panel in the side');
  // Lamp spill: the pillar is at its lightest copper round the window, and the far column has a cyan step round its lamp.
  // (At camera 0 the right pillar is off screen; the far column at 404 is clear of the level.)
  assert.equal(f.main(404 + 5, 84), '#1f5a66', 'teal spill round the far column window');   // round 8
  // The cyan window light tints the top copper step toward a pale tone, so the spill is a pale or light copper.
  assert.ok(['#ffd08a', '#c9b79a', '#f2e6d0', '#bff8ff'].includes(f.at(6, 72)), `a light step round the pillar window: ${f.at(6, 72)}`);
  assert.ok(lum(f.at(6, 72)) > lum(f.at(12, 126)), `the spill is lighter than the pillar away from the lamp: ${f.at(6, 72)} against ${f.at(12, 126)}`);
  ok('drum: flat bands darker toward the ends, curved top and bottom; light round the pillar window, a cyan step round the far lamp');
}

// ------------------------------------------------------------------ parallax in the picture
{
  // The same far column and the same mid tank sit at different screen places against the level when the camera moves.
  const a = await shot(88, 224), b = await shot(560, 224);
  assert.ok(b.cx - a.cx >= 150, 'the camera moved');
  save('side_right_3x', b.px, 0, 0, W, H, 3);
  // The beam stays whole at the right end: its axis is beam colour from the platform down to the stage.
  for (const yy of [140, 160, 180, 196]) assert.ok(BEAM.includes(b.at(LX, yy)), `beam axis at y ${yy} with the camera at ${b.cx}: ${b.at(LX, yy)}`);
  for (const yy of [140, 160, 180, 196]) assert.ok(BEAM.includes(a.at(LX, yy)), `beam axis at y ${yy} with the camera at ${a.cx}`);
  ok('parallax: the beam bay stays open at both ends of the room');
}

// ------------------------------------------------------------------ the hero under the lamp
{
  const f = await shot(LX, SY);
  save('side_stage_3x', f.px, 0, 0, W, H, 3);
  const hx = f.hero.x, hy = f.hero.y;
  save('side_hero_8x', f.px, hx - f.cx - 30, hy - f.cy - 46, 60, 56, 8);
  assert.equal(hy, SY, 'the hero stands on the stage');
  // Count the shell tones in the hero box. Under the lamp the body keeps its tones: it does not clip to one.
  // Round 6 (changed): the outline is the shared grey #6e5f52, which is also the thin grey bands of the shell, so
  // grey is counted as line. Round 5 had a brown outline and limited grey to 12 % of the shell.
  const cnt = { '#f2e6d0': 0, '#c9b79a': 0 };
  let other = 0, brown = 0, line = 0, black = 0, oldLine = 0;
  for (let y = hy - 34; y < hy; y++) for (let x = hx - 11; x <= hx + 11; x++) { const c = f.at(x, y); if (c in cnt) cnt[c]++; else if (c === '#ffffff' || c === '#fff4d0') other++; if (c === BROWN) brown++; if (c === LINE) line++; if (c === OUT) black++; if (c === '#3a1d10') oldLine++; }
  const total = cnt[SHELL[0]] + cnt[SHELL[1]];
  assert.ok(total >= 230, `cream shell pixels: ${total}`);
  for (const c of SHELL.slice(0, 2)) assert.ok(cnt[c] >= total * 0.12, `tone ${c} has ${cnt[c]} of ${total} px under the lamp`);
  assert.ok(brown >= 16, `${brown} brown trim pixels`);
  // The outline is the shared grey, not near-black (near-black is only the bezel, the slots and the gripper notch)
  // and not the B1 brown (only the contact shadow under the feet may be that brown).
  assert.ok(line >= 120 && line > black, `outline: ${line} grey px against ${black} near-black px`);
  assert.ok(oldLine <= 24, `${oldLine} px of the old brown line in the hero box`);
  let top = hy - 34; while (f.at(hx - 8, top) !== LINE) top++;     // the outline row over the head, behind the antenna
  for (const [x, y] of [[hx - 11, hy - 22], [hx + 10, hy - 22], [hx - 8, top]]) assert.equal(f.at(x, y), LINE, `outline pixel at ${x - hx},${y - hy}`);
  assert.ok(top >= hy - 32 && top <= hy - 30);
  assert.ok(cnt[SHELL[0]] < total * 0.5, `the light tone is ${cnt[SHELL[0]]} of ${total} px: the body is not clipped to white`);
  assert.ok(cnt[SHELL[1]] > cnt[SHELL[0]], 'the mid tone is still the main tone under the lamp');
  assert.ok(other === 0, `${other} white pixels on the hero`);
  ok(`hero under the lamp: light ${cnt[SHELL[0]]}, mid ${cnt[SHELL[1]]}, brown ${brown} px, grey outline ${line} px, no clipping`);

  // Warm rim under the lamp: the top row of the head is the lamp colour.
  let rim = 0; for (let x = hx - 9; x <= hx + 9; x++) if (f.at(x, top + 1) === '#ffd08a' || f.at(x, top + 1) === '#ffd36b') rim++;
  assert.ok(rim >= 8, `${rim} warm rim pixels on the top of the head`);
  ok(`hero rim: ${rim} px of the lamp colour on the top of the head`);

  // Visor: the cyan panel has the dark bezel on all four sides.
  let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9, cyan = 0;
  const isVisor = (c) => c === '#5ff3ff' || c === '#e8ffff' || c === '#3fe0ff' || c === '#bff8ff';
  for (let y = hy - 30; y < hy - 16; y++) for (let x = hx - 10; x <= hx + 10; x++) if (isVisor(f.at(x, y))) { cyan++; x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
  assert.ok(cyan === 77 && x1 - x0 + 1 === 11 && y1 - y0 + 1 === 7, `visor panel ${x1 - x0 + 1} x ${y1 - y0 + 1}, ${cyan} px (11 x 7)`);
  assert.ok(x0 >= hx - 3 && (x0 + x1) / 2 > hx, 'the panel is toward the front of the head');
  // The core bar: 2 rows of the lightest visor colour, 6 px or more wide, with cyan all round it.
  const coreRows = [];
  for (let y = y0; y <= y1; y++) { let k = 0; for (let x = x0; x <= x1; x++) if (f.at(x, y) === '#e8ffff') k++; if (k) coreRows.push([y, k]); }
  assert.ok(coreRows.length === 2 && coreRows.every((r) => r[1] >= 6 && r[1] <= 9) && coreRows[0][0] > y0 && coreRows[1][0] < y1, `core bar rows: ${coreRows}`);
  for (let x = x0; x <= x1; x++) { assert.equal(f.at(x, y0 - 1), OUT, `bezel over the panel at x ${x}`); assert.equal(f.at(x, y1 + 1), OUT, `bezel under the panel at x ${x}`); }
  for (let y = y0; y <= y1; y++) { assert.equal(f.at(x0 - 1, y), OUT, `bezel behind the panel at y ${y}`); assert.equal(f.at(x1 + 1, y), OUT, `bezel in front of the panel at y ${y}`); }
  // Cream shell shows between the bezel and the front edge of the head, and no glow leaks in front of the face.
  assert.ok(SHELL.includes(f.at(x1 + 2, y0)), `shell in front of the bezel: ${f.at(x1 + 2, y0)}`);
  for (let y = y0 - 2; y <= y1 + 2; y++) for (let x = hx + 12; x <= hx + 16; x++) assert.ok(!isVisor(f.at(x, y)) && !SHELL.includes(f.at(x, y)) && f.at(x, y) !== '#7d8a90', `stray glow pixel ${f.at(x, y)} in front of the face at ${x - hx},${y - hy}`);
  ok(`hero visor: a ${x1 - x0 + 1} x ${y1 - y0 + 1} cyan panel in a closed dark bezel, no halo in front of the face`);

  // Antenna: copper pixels over the head form a bend, with the amber tip at the front end.
  const cop = [], tip = [];
  for (let y = hy - 36; y < hy - 29; y++) for (let x = hx - 8; x <= hx + 8; x++) { const c = f.at(x, y); if (c === '#d9772c') cop.push([x, y]); else if (c === '#ffb23d' || c === '#fff3c8' || c === '#ffd08a' || c === '#ffd36b') tip.push([x, y]); }
  // The lighting module adds a dim ring of glow round the tip in the copper colour (the corners of the plus).
  // Those pixels are glow, not pipe: the pipe is the copper behind the halo.
  const haloX0 = Math.min(...tip.map((p) => p[0]));
  const ring = cop.filter((p) => p[0] >= haloX0);
  for (let i = cop.length - 1; i >= 0; i--) if (cop[i][0] >= haloX0) cop.splice(i, 1);
  assert.ok(ring.length <= 6, `${ring.length} glow pixels round the tip`);
  assert.ok(cop.length >= 6 && cop.length <= 16, `${cop.length} copper pixels in the antenna`);
  // Round 5: an amber-white core 2 x 2 in a 1 px amber halo (a plus 4 x 4 without its corners).
  const coreT = tip.filter((p) => f.at(p[0], p[1]) === '#fff3c8'), halo = tip.filter((p) => f.at(p[0], p[1]) === '#ffb23d');
  assert.ok(coreT.length === 4 && halo.length === 8 && tip.length === 12, `tip: ${coreT.length} core px, ${halo.length} halo px`);
  const tx0 = Math.min(...coreT.map((p) => p[0])), ty0 = Math.min(...coreT.map((p) => p[1]));
  for (const [dx, dy] of [[-1, 0], [-1, 1], [2, 0], [2, 1], [0, -1], [1, -1], [0, 2], [1, 2]]) assert.equal(f.at(tx0 + dx, ty0 + dy), '#ffb23d', `halo pixel ${dx},${dy}`);
  const cx0 = Math.min(...cop.map((p) => p[0])), cx1 = Math.max(...cop.map((p) => p[0])), cy0 = Math.min(...cop.map((p) => p[1])), cy1 = Math.max(...cop.map((p) => p[1]));
  assert.ok(cx1 - cx0 >= 2 && cy1 - cy0 >= 2, `the pipe is ${cx1 - cx0 + 1} wide and ${cy1 - cy0 + 1} high: an L, not a ball`);
  assert.ok(!cop.some((p) => p[0] === cx1 && p[1] === cy1), 'the corner under the bend is empty (the pipe is bent, not a block)');
  assert.ok(Math.min(...tip.map((p) => p[0])) > cx0 + 1 && Math.max(...tip.map((p) => p[1])) <= cy0 + 2, 'the tip is at the front end of the bend, at the top');
  ok(`hero antenna: an L of ${cop.length} copper px with an amber-white tip in a 1 px amber halo at its front end`);

  // Legs: on the two rows over the sole, at least one pixel between the legs is not body and not outline.
  for (const dy of [3, 4]) {
    const y = hy - dy;
    const body = (c) => c === SHELL[0] || c === SHELL[1];   // round 6: the grey is the outline, so cream only
    let l = null, r = null;
    for (let x = hx - 9; x <= hx + 9; x++) if (body(f.at(x, y))) { if (l === null) l = x; r = x; }
    let gap = 0, floor = 0;
    for (let x = l; x <= r; x++) { const c = f.at(x, y); if (!body(c)) { gap++; if (c !== OUT && c !== LINE) floor++; } }
    assert.ok(gap >= 3 && floor >= 1, `row ${dy} px over the feet: ${gap} px between the legs, ${floor} of them show the stage`);
  }
  ok('hero legs: a gap between the legs shows the stage behind');

  // Arm (round 5): a light sleeve, a brown cuff band 2 px high, a mid hand with a dark 2 x 2 notch. A 1 px line
  // of the outline colour lies between the arm and the torso.
  const col = [];
  for (let y = hy - 16; y < hy - 4; y++) col.push(f.at(hx - 8, y));
  const iCuff = col.indexOf(BROWN);
  assert.ok(iCuff > 2 && col[iCuff + 1] === BROWN && col[iCuff + 2] !== BROWN, `brown cuff 2 px high on the near arm: ${col}`);
  assert.ok(col.slice(0, iCuff).filter((c) => c === '#f2e6d0').length >= 4, 'a light sleeve over the cuff');
  assert.equal(col[iCuff + 2], '#c9b79a', 'a mid tone hand under the cuff');
  const hand = [];
  for (let x = hx - 10; x <= hx - 5; x++) hand.push(f.at(x, hy - 6));
  assert.ok(/#c9b79a,#1a1220,#1a1220,#c9b79a/.test(hand.join(',')), `two fingers with a dark notch 2 px wide between them: ${hand}`);
  const gap = [];
  for (let y = hy - 13; y < hy - 7; y++) gap.push(f.at(hx - 5, y));
  assert.ok(gap.every((c) => c === LINE), `a 1 px dark gap between the arm and the torso: ${gap}`);
  assert.ok(SHELL.includes(f.at(hx - 4, hy - 11)) && SHELL.includes(f.at(hx - 6, hy - 11)), 'torso on one side of the gap, arm on the other');
  // The front of the torso has a 1 px line, not 2 (the far arm is behind the torso at rest).
  assert.ok(f.at(hx + 7, hy - 11) === LINE && f.at(hx + 8, hy - 11) !== LINE && f.at(hx + 8, hy - 11) !== OUT, `front edge of the torso: ${f.at(hx + 7, hy - 11)} then ${f.at(hx + 8, hy - 11)}`);
  // Legs: cream with a brown sole in the bottom row.
  let sole = 0, cream = 0;
  for (let x = hx - 8; x <= hx + 8; x++) { if (f.at(x, hy - 1) === BROWN) sole++; for (const dy of [3, 4, 5]) if (f.at(x, hy - dy) === '#c9b79a' || f.at(x, hy - dy) === '#f2e6d0') cream++; else assert.ok(!(f.at(x, hy - dy) === '#6e5f52' && f.at(x + 1, hy - dy) === '#6e5f52' && f.at(x + 2, hy - dy) === '#6e5f52'), 'no grey leg (round 6: grey is the 1 px outline; two legs side by side give at most 2 px)'); }
  assert.ok(sole >= 9 && cream >= 24, `soles ${sole} brown px, legs ${cream} cream px`);
  ok(`hero arm and legs: light sleeve, brown cuff, gripper notch, a dark gap to the torso; cream legs, ${sole} px of brown sole`);
}

// ------------------------------------------------------------------ round 6: swing, hurt and stun in the picture
{
  // Frames of the hero on the stage, with fields of the side view set as the shell sets them.
  const frames = async (set, ticks, facing = 1) => {
    const r = await page.evaluate(({ set, ticks, facing }) => {
      const h = window.__hl; h.setSeed(11); h.goto('side', null, { x: 300, y: 208 }); h.step(40);
      const v = h.views.side; v.hero().facing = facing; Object.assign(v, set);
      const out = [];
      for (const t of ticks) { h.step(t); h.frame(); out.push({ px: Array.from(h.pixels(0, 0, 480, 270)), s: h.state() }); }
      return out;
    }, { set, ticks, facing });
    return r.map((q) => { const px = q.px, cx = Math.round(q.s.camera.x), cy = Math.round(q.s.camera.y); return { hero: q.s.hero, at: (wx, wy) => { const i = ((wy - cy) * W + (wx - cx)) * 4; return '#' + [px[i], px[i + 1], px[i + 2]].map((v) => v.toString(16).padStart(2, '0')).join(''); } }; });
  };
  const count = (f, x0, x1, y0, y1, set) => { let k = 0; for (let y = y0; y < y1; y++) for (let x = x0; x <= x1; x++) if (set.includes(f.at(x, y))) k++; return k; };
  const ARC = ['#e8ffff', '#5ff3ff', '#3fe0ff'];
  // The arc lies outside the body: count its colours in the air in front of and over the hero (the visor is
  // inside x -4..8, y -30..-18 of the feet and is left out).
  const arcPx = (f) => { const hx = f.hero.x, hy = f.hero.y; let k = 0; for (let y = hy - 52; y < hy + 16; y++) for (let x = hx - 34; x <= hx + 40; x++) { if (x >= hx - 6 && x <= hx + 12 && y >= hy - 32 && y <= hy - 16) continue; if (ARC.includes(f.at(x, y))) k++; } return k; };
  const quiet = (await frames({}, [1]))[0], base = arcPx(quiet);
  assert.ok(base <= 12, `${base} arc-coloured px with no swing (motes)`);
  const peak = {};
  for (const clip of ['attack1', 'attack3']) {
    const fs = await frames({ clip }, [8, 2, 2, 2, 8]);
    const n = fs.map(arcPx);
    peak[clip] = Math.max(...n);
    assert.ok(peak[clip] >= base + 40, `${clip}: the arc is ${peak[clip]} px at its largest (${n})`);
    assert.ok(n[n.length - 1] <= base + 12, `${clip}: the arc is gone after the swing (${n})`);
    const top = fs[n.indexOf(peak[clip])];
    const white = count(top, top.hero.x - 34, top.hero.x + 40, top.hero.y - 52, top.hero.y - 33, ['#e8ffff']) + count(top, top.hero.x + 14, top.hero.x + 40, top.hero.y - 33, top.hero.y + 16, ['#e8ffff']);
    const cyan = count(top, top.hero.x - 34, top.hero.x + 40, top.hero.y - 52, top.hero.y - 33, ['#5ff3ff', '#3fe0ff']) + count(top, top.hero.x + 14, top.hero.x + 40, top.hero.y - 33, top.hero.y + 16, ['#5ff3ff', '#3fe0ff']);
    assert.ok(white >= 12 && cyan >= 8, `${clip}: the arc is white (${white} px) and cyan (${cyan} px)`);
  }
  assert.ok(peak.attack3 >= peak.attack1 * 1.3, `the third hit is larger: ${peak.attack3} px against ${peak.attack1} px`);
  ok(`swing: a white-cyan arc of ${peak.attack1} px, ${peak.attack3} px on the third hit`);

  // Hurt: all of the hero is white for two ticks, then its colours are back and it leans away from the hit.
  const hu = await frames({ flash: true, hitDir: -1 }, [1, 1, 1]);
  const body = (f) => count(f, f.hero.x - 16, f.hero.x + 12, f.hero.y - 34, f.hero.y - 1, ['#f2e6d0', '#c9b79a', '#6e5f52', '#5ff3ff']);
  const whiteN = (f) => count(f, f.hero.x - 16, f.hero.x + 12, f.hero.y - 36, f.hero.y, ['#ffffff']);
  assert.ok(whiteN(hu[0]) >= 400 && body(hu[0]) <= 6, `tick 1: ${whiteN(hu[0])} white px, ${body(hu[0])} px of body colour`);
  assert.ok(whiteN(hu[1]) >= 400, `tick 2: ${whiteN(hu[1])} white px`);
  assert.ok(whiteN(hu[2]) === 0 && body(hu[2]) >= 300, `tick 3: the colours are back (${whiteN(hu[2])} white, ${body(hu[2])} body px)`);
  const headLeft = (f) => { for (let x = f.hero.x - 20; x < f.hero.x; x++) if (f.at(x, f.hero.y - 24) === '#6e5f52') return x - f.hero.x; return 0; };
  assert.ok(headLeft(hu[2]) <= headLeft(quiet) - 2, `knock-back: the head is ${headLeft(quiet) - headLeft(hu[2])} px back`);
  ok(`hurt: ${whiteN(hu[0])} white px for 2 ticks, then a knock-back of ${headLeft(quiet) - headLeft(hu[2])} px at the head`);

  // Stun: the visor is dark most of the time and blinks on; amber marks circle over the head.
  const st = await frames({ stun: 90 }, [2, 2, 2, 2, 2, 2, 2, 2]);
  const visor = (f) => count(f, f.hero.x - 4, f.hero.x + 10, f.hero.y - 32, f.hero.y - 14, ['#5ff3ff']);
  const lit = st.filter((f) => visor(f) >= 30).length, darkF = st.filter((f) => visor(f) === 0);
  assert.ok(lit >= 1 && lit <= 3 && darkF.length === st.length - lit, `the visor is lit in ${lit} of ${st.length} frames 2 ticks apart`);
  for (const f of darkF) {
    assert.ok(count(f, f.hero.x - 4, f.hero.x + 10, f.hero.y - 32, f.hero.y - 14, [OUT]) >= 100, 'a dark panel');
    const marks = count(f, f.hero.x - 14, f.hero.x + 14, f.hero.y - 48, f.hero.y - 36, ['#ffb23d', '#fff3c8']) - count(quiet, quiet.hero.x - 14, quiet.hero.x + 14, quiet.hero.y - 48, quiet.hero.y - 36, ['#ffb23d', '#fff3c8']);
    assert.ok(marks >= 4, `${marks} px of stun marks over the head`);   // two plus marks of 5 px; the one behind the antenna is partly hidden
  }
  ok(`stun: the visor is dark and blinks (${lit} of ${st.length} frames lit), marks over the head`);
}

// ------------------------------------------------------------------ cost
{
  const st = await page.evaluate(() => window.__hl.frame().stats);
  assert.equal(st.drawCalls, 8, 'draw calls on High stay at 8');
  // Round 6 (changed, was 900): the checker at the four edges of the wall band is 372 small shapes, the drum and
  // the orb piles add the rest. They are in the cached static batches; the draw calls stay at 8.
  assert.ok(st.shapes <= 1400, `${st.shapes} shapes`);
  ok(`cost: ${st.drawCalls} draw calls, ${st.shapes} shapes`);
}

await browser.close();
assert.deepEqual(errors, [], 'page errors: ' + errors.join(' | '));
console.log(`side.e2e: ${n} passed`);
