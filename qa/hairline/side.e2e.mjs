// Side view in the browser, round 4: the picture is checked, pixel by pixel. Needs the site on 8765.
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
const BEAM = ['#1a4350', '#1f5a66', '#2b7b86'];
const COPPER = new Set(['#3a1d10', '#6b3216', '#a2501f', '#d9772c', '#f2a24a', '#ffd08a', '#ffd36b']);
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
  return { px, at, cx, cy, hero: r.s.hero, state: r.s };
}

const SY = 208, LX = 320, LY = 64;

// ------------------------------------------------------------------ the lamp beam and the pool (hero away)
{
  const f = await shot(88, 224);
  save('side_spawn_3x', f.px, 0, 0, W, H, 3);
  // The beam on the back wall: the three ramp colours, in flat steps. It is 3 steps at y 140 (under the top
  // platform) and has faded to 2 steps at y 180 (fall 0.6).
  const rowAt = (y) => { const r = []; for (let x = LX - 90; x <= LX + 90; x++) r.push(f.at(x, y)); return r; };
  const row = rowAt(180), rowHi = rowAt(140);
  const beamPx = row.filter((c) => BEAM.includes(c)).length;
  assert.ok(beamPx >= 80 && beamPx <= 140, `the beam is ${beamPx} px wide at y 180`);
  assert.ok(BEAM.every((c) => rowHi.includes(c)), `the beam shows its 3 steps at y 140: ${[...new Set(rowHi)]}`);
  assert.ok(row.includes(BEAM[0]) && row.includes(BEAM[1]) && !row.includes(BEAM[2]), `the beam has faded by one step at y 180: ${[...new Set(row)]}`);
  // Steps go up toward the axis: the level never drops on the way in.
  const level = (c) => BEAM.indexOf(c);
  let peak = -1;
  for (let x = LX - 90; x <= LX; x++) { const l = level(f.at(x, 140)); if (l < 0) continue; assert.ok(l >= peak, `beam level drops toward the axis at x ${x}`); peak = Math.max(peak, l); }
  assert.equal(peak, 2, 'the axis has the brightest step');
  // Outside the cone the wall is not lit: far left and far right of the lamp at the same height.
  assert.ok(!BEAM.includes(f.at(LX - 100, 140)) && !BEAM.includes(f.at(LX + 100, 140)), 'no beam outside the cone');
  // Flat steps (decision A4): in a 16 x 16 block on the beam axis at most a quarter of the pixels differ from the main colour.
  for (const [bx, by] of [[LX - 8, 124], [LX - 8, 150], [LX - 8, 180]]) {
    const cnt = new Map();
    for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) { const c = f.at(bx + x, by + y); cnt.set(c, (cnt.get(c) || 0) + 1); }
    const main = Math.max(...cnt.values());
    assert.ok(main >= 192, `beam block at ${bx},${by}: ${256 - main} of 256 px differ from the main colour (${[...cnt]})`);
  }
  // The beam is brightest near the lamp: the top step reaches the lamp, the dim step is the edge near the floor.
  assert.equal(f.at(LX, LY + 12), BEAM[2]);
  ok(`lamp beam: 3 flat steps on the wall, ${beamPx} px wide at y 180, no full-area dither`);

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
  let last = 1e9, steps = 0;
  for (let x = LX; x >= LX - 72; x -= 4) { const l = lum(f.at(x, y)); assert.ok(l <= last + 1, `pool brightness rises away from the lamp at x ${x}`); if (l < last - 1 && last < 1e9) steps++; last = l; }
  assert.ok(steps >= 1 && steps <= 4, `the pool falls in ${steps} flat steps on the face`);
  // The face is lit more than the front of the drum under it, and more than the deck beside the stage.
  const mean = (x0, x1, yy) => { let s = 0, k = 0; for (let x = x0; x < x1; x++) { s += lum(f.at(x, yy)); k++; } return s / k; };
  const faceL = mean(LX - 60, LX + 60, SY - 2), drumL = mean(LX - 60, LX + 60, SY + 16), deckL = mean(150, 200, 226);
  assert.ok(faceL > drumL + 40 && faceL > deckL + 40, `face ${faceL.toFixed(0)}, drum ${drumL.toFixed(0)}, deck ${deckL.toFixed(0)}`);
  // The face has height: lit copper from 5 px over the walk line to 3 px under it.
  for (const dy of [-5, -3, 0, 3]) assert.ok(COPPER.has(f.at(LX + 30, SY + dy)), `the face covers y ${SY + dy}: ${f.at(LX + 30, SY + dy)}`);
  ok(`stage: lit top face (${faceL.toFixed(0)}) over a darker drum (${drumL.toFixed(0)}); the warm pool falls in ${steps} steps`);

  // Outlines on level pieces: the pixel just outside the top edge of the deck, the stage face and a platform,
  // and beside the pillar and the stage drum, is the one outline colour.
  // Each entry: a piece, a world x, and the world y of its top row (from the room tiles and the stage numbers).
  for (const [name, x, top] of [['deck', 180, 224], ['deck right', 470, 224], ['stage face', LX - 50, SY - 6], ['stage face', LX + 60, SY - 6], ['platform', 120, 160], ['small platform', 448, 160], ['top platform', 190, 112]]) {
    assert.ok(COPPER.has(f.at(x, top)), `${name}: its top row at ${x},${top} is copper (${f.at(x, top)})`);
    assert.equal(f.at(x, top - 1), OUT, `${name} at x ${x}: the pixel over its top edge (y ${top - 1}) is ${f.at(x, top - 1)}`);
  }
  // Side edges: the left pillar ends at x 31, the stage drum starts at x 230.
  for (const [name, y, edge, dx] of [['left pillar', 60, 31, 1], ['stage drum', SY + 12, 230, -1], ['stage drum right', SY + 12, 409, 1]]) {
    assert.ok(COPPER.has(f.at(edge, y)), `${name}: edge pixel ${f.at(edge, y)}`);
    assert.equal(f.at(edge + dx, y), OUT, `${name}: the pixel beside its edge is ${f.at(edge + dx, y)}`);
  }
  ok('outlines: 1 px in one dark colour on the deck, the stage, the platforms and the pillar');

  // The back wall is not only teal: between the level pieces, copper of the far and mid layers shows.
  let wallPx = 0, copperPx = 0;
  for (let yy = 30; yy < 150; yy++) for (let x = 40; x < 480; x++) {
    const c = f.at(x, yy);
    if (c === WALL || c === '#0c1c26' || BEAM.includes(c)) wallPx++; else if (COPPER.has(c) || c === OUT) copperPx++;
  }
  const share = copperPx / (wallPx + copperPx);
  assert.ok(share > 0.3 && share < 0.75, `copper is ${(share * 100).toFixed(0)}% of the back area (wall ${wallPx}, copper ${copperPx})`);
  ok(`back wall: copper machines and pipes cover ${(share * 100).toFixed(0)}% of the area over the deck`);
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
  // Count the shell tones in the hero box. Under the lamp the body keeps three tones: it does not clip to one.
  const cnt = { '#f2e6d0': 0, '#c9b79a': 0, '#6e5f52': 0 };
  let other = 0;
  for (let y = hy - 34; y < hy; y++) for (let x = hx - 11; x <= hx + 11; x++) { const c = f.at(x, y); if (c in cnt) cnt[c]++; else if (c === '#ffffff' || c === '#fff3c8' || c === '#fff4d0') other++; }
  const total = cnt[SHELL[0]] + cnt[SHELL[1]] + cnt[SHELL[2]];
  assert.ok(total >= 260, `shell pixels: ${total}`);
  for (const c of SHELL) assert.ok(cnt[c] >= total * 0.12, `tone ${c} has ${cnt[c]} of ${total} px under the lamp`);
  assert.ok(cnt[SHELL[0]] < total * 0.45, `the light tone is ${cnt[SHELL[0]]} of ${total} px: the body is not clipped to white`);
  assert.ok(cnt[SHELL[1]] > cnt[SHELL[0]], 'the mid tone is still the main tone under the lamp');
  assert.ok(other <= 4, `${other} white pixels on the hero (only the antenna tip core may be near white)`);
  ok(`hero under the lamp: light ${cnt[SHELL[0]]}, mid ${cnt[SHELL[1]]}, dark ${cnt[SHELL[2]]} px, no clipping`);

  // Visor: the cyan panel has the dark bezel on all four sides.
  let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9, cyan = 0;
  const isVisor = (c) => c === '#5ff3ff' || c === '#e8ffff' || c === '#3fe0ff' || c === '#bff8ff';
  for (let y = hy - 30; y < hy - 16; y++) for (let x = hx - 10; x <= hx + 10; x++) if (isVisor(f.at(x, y))) { cyan++; x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
  assert.ok(cyan >= 28 && x1 - x0 + 1 >= 7 && y1 - y0 + 1 >= 4, `visor panel ${x1 - x0 + 1} x ${y1 - y0 + 1}, ${cyan} px`);
  assert.ok(x0 >= hx, 'the panel is on the front half of the head');
  for (let x = x0; x <= x1; x++) { assert.equal(f.at(x, y0 - 1), OUT, `bezel over the panel at x ${x}`); assert.equal(f.at(x, y1 + 1), OUT, `bezel under the panel at x ${x}`); }
  for (let y = y0; y <= y1; y++) { assert.equal(f.at(x0 - 1, y), OUT, `bezel behind the panel at y ${y}`); assert.equal(f.at(x1 + 1, y), OUT, `bezel in front of the panel at y ${y}`); }
  // Cream shell shows between the bezel and the front edge of the head, and no glow leaks in front of the face.
  assert.ok(SHELL.includes(f.at(x1 + 2, y0)), `shell in front of the bezel: ${f.at(x1 + 2, y0)}`);
  for (let y = y0 - 2; y <= y1 + 2; y++) for (let x = hx + 12; x <= hx + 16; x++) assert.ok(!isVisor(f.at(x, y)) && !SHELL.includes(f.at(x, y)) && f.at(x, y) !== '#7d8a90', `stray glow pixel ${f.at(x, y)} in front of the face at ${x - hx},${y - hy}`);
  ok(`hero visor: a ${x1 - x0 + 1} x ${y1 - y0 + 1} cyan panel in a closed dark bezel, no halo in front of the face`);

  // Antenna: copper pixels over the head form a bend, with the amber tip at the front end.
  const cop = [], tip = [];
  for (let y = hy - 36; y < hy - 29; y++) for (let x = hx - 8; x <= hx + 8; x++) { const c = f.at(x, y); if (c === '#d9772c') cop.push([x, y]); else if (c === '#ffb23d' || c === '#fff3c8' || c === '#ffd08a' || c === '#ffd36b') tip.push([x, y]); }
  assert.ok(cop.length >= 6 && cop.length <= 16, `${cop.length} copper pixels in the antenna`);
  assert.ok(tip.length >= 2 && tip.length <= 6, `${tip.length} tip pixels`);
  const cx0 = Math.min(...cop.map((p) => p[0])), cx1 = Math.max(...cop.map((p) => p[0])), cy0 = Math.min(...cop.map((p) => p[1])), cy1 = Math.max(...cop.map((p) => p[1]));
  assert.ok(cx1 - cx0 >= 2 && cy1 - cy0 >= 2, `the pipe is ${cx1 - cx0 + 1} wide and ${cy1 - cy0 + 1} high: an L, not a ball`);
  assert.ok(!cop.some((p) => p[0] === cx1 && p[1] === cy1), 'the corner under the bend is empty (the pipe is bent, not a block)');
  assert.ok(Math.min(...tip.map((p) => p[0])) > cx0 + 1 && Math.max(...tip.map((p) => p[1])) <= cy0 + 2, 'the tip is at the front end of the bend, at the top');
  ok(`hero antenna: an L of ${cop.length} copper px with ${tip.length} amber px at its front end`);

  // Legs: on the two rows over the sole, at least one pixel between the legs is not body and not outline.
  for (const dy of [3, 4]) {
    const y = hy - dy;
    const body = (c) => SHELL.includes(c);
    let l = null, r = null;
    for (let x = hx - 9; x <= hx + 9; x++) if (body(f.at(x, y))) { if (l === null) l = x; r = x; }
    let gap = 0, floor = 0;
    for (let x = l; x <= r; x++) { const c = f.at(x, y); if (!body(c)) { gap++; if (c !== OUT) floor++; } }
    assert.ok(gap >= 3 && floor >= 1, `row ${dy} px over the feet: ${gap} px between the legs, ${floor} of them show the stage`);
  }
  ok('hero legs: a gap between the legs shows the stage behind');

  // Arm: the near arm has the dark cuff band with a light line over it, and a light gripper under it.
  const col = [];
  for (let y = hy - 16; y < hy - 4; y++) col.push(f.at(hx - 8, y));
  const iCuff = col.indexOf('#6e5f52');
  assert.ok(iCuff > 0, `dark cuff on the near arm: ${col}`);
  assert.equal(col[iCuff - 1], '#f2e6d0', 'a light line over the cuff');
  assert.ok(col.slice(iCuff + 1).includes('#f2e6d0'), 'a light hand under the cuff');
  const hand = [];
  for (let x = hx - 10; x <= hx - 5; x++) hand.push(f.at(x, hy - 6));
  assert.ok(/#f2e6d0,(#1a1220,)+#f2e6d0/.test(hand.join(',')), `two fingers with a dark notch between them: ${hand}`);
  ok('hero arm: cuff band, cuff line and a two finger gripper');
}

// ------------------------------------------------------------------ cost
{
  const st = await page.evaluate(() => window.__hl.frame().stats);
  assert.equal(st.drawCalls, 8, 'draw calls on High stay at 8');
  assert.ok(st.shapes <= 900, `${st.shapes} shapes`);
  ok(`cost: ${st.drawCalls} draw calls, ${st.shapes} shapes`);
}

await browser.close();
assert.deepEqual(errors, [], 'page errors: ' + errors.join(' | '));
console.log(`side.e2e: ${n} passed`);
