// Node checks for the Hollow Crown renderer (package E2): low-res size, pixel camera snap, palette LUT
// with ramps and its build time for all places, world UI rects without per-frame allocation.
// Run: node qa/hollow-crown/render.test.mjs
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { lowResSize, MAX_DPR, canvasDpr } from '../../public/hollow-crown/engine/render/size.js';
import { createPixelCamera } from '../../public/hollow-crown/engine/render/camera.js';
import { buildPaletteLUT, lookupPalette, nearestPalette, DEFAULT_PALETTE, packAtlasTile, rampOf, autoRamps } from '../../public/hollow-crown/engine/render/palette.js';
import { buildWorldUI, lastLabels, lastNumbers } from '../../public/hollow-crown/engine/render/worldui.js';
import { toOklab } from '../../public/hollow-crown/engine/core/color.js';
import { hex } from '../../public/hollow-crown/engine/core/color.js';

let passed = 0, failed = 0;
const check = (name, fn) => {
  try { fn(); passed++; console.log('ok   ' + name); }
  catch (e) { failed++; console.log('FAIL ' + name + '\n     ' + (e && e.message)); }
};

// ---- lowResSize ----
check('1280x720 gives 427x240 plus a 1-texel margin, scale 3', () => {
  const r = lowResSize(1280, 720);
  assert.equal(r.scale, 3);
  assert.deepEqual(r.view, [427, 240]);
  assert.deepEqual(r.low, [429, 242]);
});
check('390x844 at DPR 2 gives 262x565 (with margin), scale 3', () => {
  const r = lowResSize(780, 1688);
  assert.equal(r.scale, 3);
  assert.deepEqual(r.low, [262, 565]);
});
check('844x390 at DPR 2 gives 565x262 (with margin), scale 3', () => {
  const r = lowResSize(1688, 780);
  assert.equal(r.scale, 3);
  assert.deepEqual(r.low, [565, 262]);
});
check('scale is always a whole number and the short side stays near the range', () => {
  for (let w = 200; w <= 4000; w += 37) for (const asp of [0.4, 0.75, 1, 1.33, 1.78, 2.2]) {
    const h = Math.max(120, Math.round(w / asp));
    const r = lowResSize(w, h);
    assert.ok(Number.isInteger(r.scale) && r.scale >= 1, `scale ${r.scale} at ${w}x${h}`);
    assert.equal(r.view[0], Math.ceil(w / r.scale));
    assert.equal(r.view[1], Math.ceil(h / r.scale));
    assert.ok(r.low[0] * r.low[1] <= 160000 || r.scale === 1, `area ${r.low} at ${w}x${h}`);
    const short = Math.min(w, h);
    // inside 200..270 whenever some whole scale can reach it and the area allows it
    let reachable = false;
    for (let s = 1; s <= 20; s++) {
      const v = short / s;
      if (v >= 200 && v <= 270 && (Math.ceil(w / s) + 2) * (Math.ceil(h / s) + 2) <= 160000) reachable = true;
    }
    if (reachable) {
      const v = Math.min(r.view[0], r.view[1]);
      assert.ok(v >= 200 && v <= 271, `short ${v} at ${w}x${h} (scale ${r.scale})`);
    }
  }
});
check('pixelSize small/medium/large aims at 300/240/180 rows', () => {
  const m = lowResSize(1920, 1080, { pixelSize: 'medium' }); // round(1080 / 240) = 5
  assert.equal(m.scale, 5); assert.equal(m.view[1], 216);
  const s = lowResSize(1800, 900, { pixelSize: 'small' });
  assert.equal(s.view[1], 300);
  const l = lowResSize(1800, 900, { pixelSize: 'large' });
  assert.equal(l.view[1], 180);
});

check('pixelSize fine: twice the texels of medium at the same framing, sharp-bilinear scale, capped area', () => {
  const f = lowResSize(1280, 720, { pixelSize: 'fine' });
  assert.equal(f.base, 3); assert.equal(f.detail, 2); assert.equal(f.scale, 1.5);
  assert.deepEqual(f.view, [854, 480]);
  const hd = lowResSize(1920, 1080, { pixelSize: 'fine' });
  assert.equal(hd.base, 5); assert.equal(hd.scale, 2.5); assert.equal(hd.view[1], 432);
  const low = lowResSize(1280, 720, { pixelSize: 'fine', quality: 'low' });
  assert.equal(low.detail, 1, 'Low graphics keeps the classic grid'); assert.equal(low.scale, 3);
  for (let w = 200; w <= 4000; w += 53) for (const asp of [0.46, 0.75, 1.78, 2.2]) {
    const h = Math.max(120, Math.round(w / asp)), r = lowResSize(w, h, { pixelSize: 'fine' }), m = lowResSize(w, h);
    assert.equal(r.base, m.scale, 'the base scale is the medium scale');
    assert.ok(r.scale >= 1 && r.detail >= 1 && r.detail <= 2 && Number.isInteger(r.detail * 4), `detail ${r.detail} at ${w}x${h}`);
    assert.ok(r.low[0] * r.low[1] <= 440000 || r.detail === 1, `area ${r.low} at ${w}x${h}`);
    assert.equal(r.view[1], Math.ceil((h * r.detail) / r.base - 1e-9));
  }
});

check('pixelSize high: about 540 texel rows, whole scale down when it fits, never fewer rows, capped area, 1-texel lines', () => {
  const hd = lowResSize(1920, 1080, { pixelSize: 'high' });
  assert.equal(hd.base, 5); assert.equal(hd.detail, 2.5); assert.equal(hd.scale, 2); assert.deepEqual(hd.view, [960, 540]);
  assert.equal(hd.line, 1);
  const m = lowResSize(1280, 720, { pixelSize: 'high' });
  assert.equal(m.base, 3); assert.equal(m.detail, 2.25); assert.deepEqual(m.view, [960, 540]);
  // graphics round 2 fix: no snap up to a coarser whole scale (2560x1440 keeps 960x540 at 2.67, not 854x480 at 3)
  const q = lowResSize(2560, 1440, { pixelSize: 'high' });
  assert.deepEqual(q.view, [960, 540]);
  // phones keep the rows they had before the DPR cap went to 3 (critic: iPhone 13 457, Pixel 7 466, iPhone SE 502)
  const rows = (w, h, dpr, quality) => lowResSize(Math.round(w * dpr), Math.round(h * dpr), { pixelSize: 'high', quality }).view[1];
  for (const quality of ['medium', 'high']) {
    assert.ok(rows(844, 390, 3, quality) >= 455, `iPhone 13 DPR 3 ${quality}: ${rows(844, 390, 3, quality)} rows`);
    assert.ok(rows(915, 412, 2.625, quality) >= 464, `Pixel 7 ${quality}: ${rows(915, 412, 2.625, quality)} rows`);
    assert.ok(rows(667, 375, 2, quality) >= 500, `iPhone SE ${quality}: ${rows(667, 375, 2, quality)} rows`);
    assert.ok(rows(740, 360, 3, quality) >= 480, `740x360 DPR 3 ${quality}: ${rows(740, 360, 3, quality)} rows`);
  }
  // one cap for Medium and High graphics (a High-only cap cost +38% frame time on DPR 3 phones)
  assert.deepEqual(lowResSize(2532, 1170, { pixelSize: 'high', quality: 'high' }).view, lowResSize(2532, 1170, { pixelSize: 'high', quality: 'medium' }).view);
  assert.equal(MAX_DPR, 3);
  const low = lowResSize(1280, 720, { pixelSize: 'high', quality: 'low' });
  assert.equal(low.detail, 1, 'Low graphics keeps the classic grid'); assert.equal(low.scale, 3);
  assert.equal(lowResSize(1920, 1080, { pixelSize: 'fine' }).line, 2, 'fine keeps round(D) lines');
  for (const quality of ['medium', 'high']) for (let w = 200; w <= 4000; w += 53) for (const asp of [0.46, 0.75, 1.78, 2.2]) {
    const h = Math.max(120, Math.round(w / asp)), r = lowResSize(w, h, { pixelSize: 'high', quality }), f = lowResSize(w, h, { pixelSize: 'fine' });
    assert.ok(r.scale >= 1 && r.detail >= 1 && r.detail <= r.base + 1e-9, `detail ${r.detail} at ${w}x${h}`);
    if (r.scale >= 1.5 && Math.abs(r.scale - Math.round(r.scale)) > 1e-6) {
      // a fractional scale only when the whole scale below it does not fit the cap
      const fl = Math.floor(r.scale), area = (Math.ceil(w / fl) + 2) * (Math.ceil(h / fl) + 2);
      assert.ok(area > 560000 * 1.05 || r.base / fl > r.base, `scale ${r.scale} at ${w}x${h} could be ${fl}`);
    }
    assert.ok(r.low[0] * r.low[1] <= 560000 * 1.05 || r.detail === 1, `area ${r.low} at ${w}x${h}`);
    assert.ok(r.view[0] * r.view[1] >= f.view[0] * f.view[1] * 0.65 || r.detail === 1, `high has far fewer texels than fine at ${w}x${h}`);
  }
});

check('drawing-buffer DPR: Medium and Low at most 2, High at most 3; a DPR 3 phone on Medium keeps the rows of 2bd31949', () => {
  assert.equal(canvasDpr(3, 'medium'), 2); assert.equal(canvasDpr(3, 'low'), 2); assert.equal(canvasDpr(3, 'high'), 3);
  assert.equal(canvasDpr(4, 'high'), MAX_DPR); assert.equal(canvasDpr(1.5, 'medium'), 1.5); assert.equal(canvasDpr(undefined, 'medium'), 1);
  assert.equal(canvasDpr(2.625, 'medium'), 2);
  const at = (w, h, dpr, quality) => { const d = canvasDpr(dpr, quality); return lowResSize(Math.round(w * d), Math.round(h * d), { pixelSize: 'high', quality }); };
  // iPhone 13 landscape: 2bd31949 drew 987x457 (with margin), e39a7f91 1015x470 at DPR 3
  assert.ok(at(844, 390, 3, 'medium').view[1] >= 455, `iPhone 13 Medium ${at(844, 390, 3, 'medium').view}`);
  assert.ok(at(390, 844, 3, 'medium').view[0] >= 455, `iPhone 13 portrait Medium ${at(390, 844, 3, 'medium').view}`);
  assert.ok(at(915, 412, 2.625, 'medium').view[1] >= 455, `Pixel 7 Medium ${at(915, 412, 2.625, 'medium').view}`);
  // High keeps the DPR 3 buffer and its sizes
  assert.deepEqual(at(844, 390, 3, 'high').view, lowResSize(2532, 1170, { pixelSize: 'high', quality: 'high' }).view);
  // desktop (DPR 1) is the same on every quality
  assert.deepEqual(at(1920, 1080, 1, 'medium').view, at(1920, 1080, 1, 'high').view);
});

// ---- pixel camera ----
check('camera snap: remainder in [-0.5, 0.5] texels and snapped is whole texels', () => {
  const cam = createPixelCamera({ pitchDeg: 50, pxPerTile: 14 });
  let seed = 7;
  const rnd = () => ((seed = (seed * 1103515245 + 12345) >>> 0) / 4294967296);
  for (let i = 0; i < 5000; i++) {
    const x = rnd() * 128, z = rnd() * 128;
    cam.setTarget(x, z, rnd() * 4);
    const c = cam.update(429, 242);
    assert.ok(c.frac[0] >= -0.5 && c.frac[0] <= 0.5, 'fx ' + c.frac[0]);
    assert.ok(c.frac[1] >= -0.5 && c.frac[1] <= 0.5, 'fy ' + c.frac[1]);
    assert.ok(Number.isInteger(c.texel[0]) && Number.isInteger(c.texel[1]));
    assert.ok(Math.abs(c.texelWorld - 1 / 14) < 1e-12);
  }
});
check('camera: a static world point moves by whole texels only between snapped frames', () => {
  const cam = createPixelCamera({ pitchDeg: 50, pxPerTile: 14 });
  const P = [[10.3, 0, 20.7], [33.1, 2.5, 41.9], [64, 0, 64]];
  let prev = null;
  for (let i = 0; i < 300; i++) {
    cam.setTarget(30 + i * 0.1, 40 + i * 0.037, 0);
    const c = cam.update(429, 242);
    const px = P.map((p) => project(c.viewProj, p, 429, 242));
    if (prev) {
      const dx = px[0][0] - prev[0][0], dy = px[0][1] - prev[0][1];
      for (let k = 1; k < P.length; k++) {
        assert.ok(Math.abs(px[k][0] - prev[k][0] - dx) < 1e-3 && Math.abs(px[k][1] - prev[k][1] - dy) < 1e-3);
      }
      assert.ok(Math.abs(dx - Math.round(dx)) < 1e-3 && Math.abs(dy - Math.round(dy)) < 1e-3, `shift ${dx},${dy}`);
    }
    prev = px;
  }
});
check('camera: 14 px per tile on the ground, a vertical metre is 14*cos(50) px, zoom steps 14/11/9', () => {
  const cam = createPixelCamera({ pitchDeg: 50, pxPerTile: 14 });
  cam.setTarget(64, 64, 0);
  const c = cam.update(429, 242);
  const a = project(c.viewProj, [64, 0, 64], 429, 242), b = project(c.viewProj, [65, 0, 64], 429, 242), u = project(c.viewProj, [64, 1, 64], 429, 242);
  assert.ok(Math.abs(b[0] - a[0] - 14) < 1e-3);
  assert.ok(Math.abs(u[1] - a[1] - 14 * Math.cos(50 * Math.PI / 180)) < 1e-3);
  cam.setZoom(0); assert.equal(cam.update(429, 242).pxPerTile, 14);
  cam.setZoom(2); assert.equal(cam.update(429, 242).pxPerTile, 9);
});
check('camera: worldToScreen and screenToWorld round-trip on a height field', () => {
  const cam = createPixelCamera({ pitchDeg: 50, pxPerTile: 14 });
  cam.setTarget(50.37, 61.81, 0);
  cam.update(429, 242);
  const heightAt = (x, z) => 0.5 * Math.sin(x * 0.3) + 0.2 * z * 0.01;
  for (const [x, z] of [[50, 60], [55.5, 58.2], [44.1, 66.6]]) {
    const y = heightAt(x, z);
    const s = cam.worldToScreen(x, y, z);
    const w = cam.screenToWorld(s[0], s[1], heightAt);
    assert.ok(Math.abs(w[0] - x) < 0.02 && Math.abs(w[2] - z) < 0.02, `${x},${z} -> ${w}`);
  }
  const c = cam.update(429, 242);
  const ctr = cam.screenToWorld(427 / 2, 240 / 2, () => 0);
  assert.ok(Math.abs(ctr[0] - 50.37) < 1e-3 && Math.abs(ctr[2] - 61.81) < 1e-3, 'center ' + ctr);
  assert.ok(c.rect[0] < 50.37 && c.rect[2] > 50.37 && c.rect[1] < 61.81 && c.rect[3] > 61.81);
});

// ---- palette LUT ----
const lut = buildPaletteLUT(DEFAULT_PALETTE);
check('default palette has at most 48 colors', () => {
  assert.ok(DEFAULT_PALETTE.length <= 48 && DEFAULT_PALETTE.length >= 32, 'count ' + DEFAULT_PALETTE.length);
});
check('palette LUT maps each palette color to itself', () => {
  for (let i = 0; i < DEFAULT_PALETTE.length; i++) {
    const c = hex(DEFAULT_PALETTE[i]);
    assert.equal(lookupPalette(lut, c), i, DEFAULT_PALETTE[i]);
  }
});
check('palette LUT maps any color to its OKLab-nearest palette color (20000 random colors)', () => {
  let seed = 99, exact = 0, worst = 0;
  const rnd = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296);
  const N = 20000;
  for (let i = 0; i < N; i++) {
    const c = [rnd(), rnd(), rnd()];
    const got = lookupPalette(lut, c), want = nearestPalette(lut, c);
    if (got === want.index) exact++;
    else worst = Math.max(worst, lut.distTo(c, got) - want.dist);
  }
  console.log(`     exact ${exact}/${N}, worst extra OKLab distance ${worst.toFixed(4)}`);
  assert.ok(exact === N, `exact ${exact}/${N}`);
});
check('palette LUT also exact for a second palette (random 48 colors)', () => {
  let seed = 5;
  const rnd = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296);
  const pal = Array.from({ length: 48 }, () => '#' + Math.floor(rnd() * 0xffffff).toString(16).padStart(6, '0'));
  const l2 = buildPaletteLUT(pal);
  for (let i = 0; i < 48; i++) assert.equal(pal[lookupPalette(l2, hex(pal[i]))], pal[i]);
  let exact = 0;
  for (let i = 0; i < 5000; i++) { const c = [rnd(), rnd(), rnd()]; if (lookupPalette(l2, c) === nearestPalette(l2, c).index) exact++; }
  assert.equal(exact, 5000);
});
check('atlas tile packs 32 slices of 32x32 into 256x128', () => {
  const tile = packAtlasTile(lut);
  assert.equal(tile.length, 256 * 128 * 4);
  // cell (r,g,b) = (3, 7, 12): x = (12 % 8) * 32 + 3, y = floor(12 / 8) * 32 + 7
  const cell = (12 * 32 + 7) * 32 + 3;
  const x = (12 % 8) * 32 + 3, y = 32 + 7;
  for (let k = 0; k < 4; k++) assert.equal(tile[(y * 256 + x) * 4 + k], lut.cells[cell * 4 + k]);
});

// ---- ramps (CR-style R0a 1: no hue jumps between neighbouring shades) ----
const hueDeg = (h) => { const L = toOklab(hex(h)); return { h: (Math.atan2(L[2], L[1]) * 180 / Math.PI + 360) % 360, c: Math.hypot(L[1], L[2]), L: L[0] }; };
const hueGap = (a, b) => { const d = Math.abs(a - b) % 360; return d > 180 ? 360 - d : d; };
check('every palette color is in a ramp; ramps end in ink (green does not) and hold their home colors', () => {
  const seen = new Set(lut.ramps.flatMap((r) => r.members));
  assert.equal(seen.size, DEFAULT_PALETTE.length);
  for (const r of lut.ramps) assert.ok(r.members.includes(lut.ink) === r.tail, r.name);
  for (let i = 0; i < DEFAULT_PALETTE.length; i++) assert.ok(lut.ramps[lut.home[i]].members.includes(i), DEFAULT_PALETTE[i]);
  assert.equal(lut.ramps[lut.water].name, 'river');
  console.log('     ' + lut.ramps.map((r) => `${r.name} ${r.members.length}`).join(', '));
});
check('ramp lookup: a palette color maps to itself in its home ramp; random colors to the ramp nearest', () => {
  for (let i = 0; i < DEFAULT_PALETTE.length; i++) {
    const c = hex(DEFAULT_PALETTE[i]);
    assert.equal(lookupPalette(lut, c, rampOf(lut, c)), i, DEFAULT_PALETTE[i]);
  }
  let seed = 7, exact = 0, worst = 0;
  const rnd = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296);
  const N = 20000;
  for (let k = 0; k < N; k++) {
    const c = [rnd(), rnd(), rnd()], f = k % lut.ramps.length;
    const got = lookupPalette(lut, c, f), want = nearestPalette(lut, c, f);
    assert.ok(lut.ramps[f].members.includes(got), 'pick outside the ramp');
    if (got === want.index) exact++; else worst = Math.max(worst, lut.distTo(c, got) - want.dist);
  }
  console.log(`     exact ${exact}/${N}, worst extra OKLab distance ${worst.toFixed(4)}`);
  assert.ok(exact >= N * 0.998 && worst < 0.01, `exact ${exact}, worst ${worst}`);
});
check('a green plane under amber light keeps to green and amber colors (no brown, grey or violet)', () => {
  const allowed = new Set(['#21372c', '#2d5837', '#406d48', '#4f8a48', '#86b641', '#9cca43', '#d4e17d', '#e8a15a', '#ffb347', '#ffd27a', '#fff1c9']);
  const g = hex('#406d48'), f = rampOf(lut, g), used = new Set();
  for (let k = 0; k <= 60; k++) for (const warm of [[1.3, 0.95, 0.55], [1.6, 1.1, 0.5], [1, 1, 1]]) {
    const s = k / 30;
    const lit = g.map((v, j) => Math.min(1, v * s * warm[j]));
    used.add(DEFAULT_PALETTE[lookupPalette(lut, lit, f)]);
  }
  for (const h of used) assert.ok(allowed.has(h), 'off-ramp color ' + h);
  // Steps between neighbouring shades never jump more than 90 deg of hue (chroma over 0.03);
  // ink, the shared shadow end of every ramp, is left out.
  const seq = [...used].filter((h) => h !== '#0b0e24').map(hueDeg).filter((x) => x.c > 0.03).sort((a, b) => a.L - b.L);
  for (let k = 1; k < seq.length; k++) assert.ok(hueGap(seq[k].h, seq[k - 1].h) < 90, 'hue jump');
  console.log('     ' + [...used].join(' '));
});
check('auto ramps group a place palette by hue, greys apart', () => {
  const pal = ['#2b1d1a', '#5a2e22', '#9c4a2f', '#c8703f', '#e8a15a', '#ffd27a', '#7a1f24', '#6a6458', '#a59a86', '#10131f', '#2f5a3a', '#4f8a48', '#1f3a5a', '#5fa8c0'];
  const l3 = buildPaletteLUT(pal);
  for (const r of l3.ramps) {
    const hs = r.members.filter((i) => i !== l3.ink).map((i) => hueDeg(pal[i])).filter((x) => x.c >= 0.04);
    for (let a = 0; a < hs.length; a++) for (let b = 0; b < hs.length; b++) assert.ok(hueGap(hs[a].h, hs[b].h) < 100, 'mixed ramp');
  }
  assert.equal(pal[l3.ramps[l3.water].members.find((i) => i !== l3.ink)], '#1f3a5a');
  assert.ok(autoRamps(pal.map((h) => toOklab(hex(h)))).length >= 4);
});

// ---- world UI ----
check('world UI: bars and numbers as rects, digits without strings, no allocation per frame', () => {
  const proj = (x, y, z, out) => { out[0] = x * 10; out[1] = z * 10; return out; };
  const bars = [{ x: 5, y: 0, z: 5, hp: 0.5, mana: 0.25, team: 'enemy', level: 12 }];
  const nums = [{ x: 2, y: 0, z: 2, text: 305, color: '#ff4b4b' }, { x: 3, y: 0, z: 3, text: '-7' }];
  const r = buildWorldUI(bars, nums, proj);
  // bar: frame, empty, fill, mana empty, mana fill, level "12" (1: 8 px, 2: 11 px) = 5 + 19;
  // "305": 2 * (10 + 12 + 11) px; "-7": 2 * (3 + 7) px
  const first = r.count;
  assert.equal(first, 5 + 19 + 2 * 33 + 2 * 10);
  const fill = r.data.subarray(2 * 8, 3 * 8);
  assert.deepEqual(Array.from(fill.subarray(0, 4)), [43, 50, 7, 2]);
  // Many bars grow the buffer; then a warm frame allocates nothing.
  const many = Array.from({ length: 400 }, (_, i) => ({ x: i, y: 0, z: 1, hp: 1, level: i }));
  for (let k = 0; k < 500; k++) buildWorldUI(many, nums, proj); // warm up (JIT)
  if (global.gc) global.gc();
  const before = process.memoryUsage().heapUsed;
  for (let k = 0; k < 2000; k++) buildWorldUI(many, nums, proj);
  const grew = process.memoryUsage().heapUsed - before;
  console.log(`     ${first} rects; 2000 frames of 400 bars: heap +${(grew / 1024).toFixed(1)} KB (${(grew / 2000).toFixed(0)} B a frame)`);
  assert.ok(grew / 2000 < 32, 'heap grew ' + grew);
});

// CR-perf R0b 9 / CR-code R0b 7: the frame path as the renderer runs it (index.js): a camera object
// with the pixel camera's real view-projection, 200 bars in the shape game/view/scene.js pools them
// ({ x, y, z, hp, team, w }) and 20 numbers. Garbage collections are counted with a
// PerformanceObserver on 'gc' entries; none may come from 20000 frames. It runs in a fresh node process:
// the check above feeds buildWorldUI other object shapes, and polymorphic loads of double fields
// allocate (one bar shape per frame is the contract; scene.js keeps it).
const WORLDUI_CHILD = `
import { PerformanceObserver } from 'node:perf_hooks';
import { buildWorldUI } from ${JSON.stringify(new URL('../../public/hollow-crown/engine/render/worldui.js', import.meta.url).href)};
import { createPixelCamera } from ${JSON.stringify(new URL('../../public/hollow-crown/engine/render/camera.js', import.meta.url).href)};
const pc = createPixelCamera();
pc.setTarget(12, 7);
const info = pc.update(429, 242);
const uiCam = { m: info.viewProj, w: 429, h: 242 };
const bars = Array.from({ length: 200 }, (_, i) => ({ x: (i % 20) * 1.2 + 0.37, y: 0.2, z: ((i / 20) | 0) * 1.5 + 0.61, hp: (i % 7) / 7, team: i & 1 ? 'enemy' : 'ally', w: 10 }));
const nums = Array.from({ length: 20 }, (_, i) => ({ x: i * 1.1 + 0.5, y: 1.2, z: 6.3, text: 10 + i * 37, color: i & 1 ? '#ff4b4b' : '#ffd24a' }));
const r = buildWorldUI(bars, nums, uiCam);
let bad = 0, inView = 0;
for (let i = 0; i < r.count; i++) {
  for (let k = 0; k < 8; k++) if (!Number.isFinite(r.data[i * 8 + k])) bad++;
  if (r.data[i * 8] >= 0 && r.data[i * 8] < 429 && r.data[i * 8 + 1] >= 0 && r.data[i * 8 + 1] < 242) inView++;
}
for (let k = 0; k < 3000; k++) buildWorldUI(bars, nums, uiCam); // warm up (JIT)
let gcs = 0;
const obs = new PerformanceObserver((list) => { gcs += list.getEntries().length; });
obs.observe({ entryTypes: ['gc'] });
const before = process.memoryUsage().heapUsed;
for (let k = 0; k < 20000; k++) buildWorldUI(bars, nums, uiCam);
const grew = process.memoryUsage().heapUsed - before;
await new Promise((res) => setTimeout(res, 50)); // gc entries arrive async
obs.disconnect();
console.log(JSON.stringify({ count: r.count, bad, inView, gcs, grew }));
`;
check('world UI: real projection, 200 bars and 20 numbers, no garbage collection in 20000 frames', () => {
  const out = spawnSync(process.execPath, ['--input-type=module', '-e', WORLDUI_CHILD], { encoding: 'utf8' });
  assert.equal(out.status, 0, out.stderr);
  const r = JSON.parse(out.stdout.trim().split('\n').pop());
  console.log(`     ${r.count} rects a frame (${r.inView} start inside the 429x242 target); 20000 frames: ${r.gcs} garbage collections, heap +${(r.grew / 1024).toFixed(1)} KB`);
  assert.ok(r.count > 200 * 3 && r.bad === 0, `rects ${r.count}, non-finite values ${r.bad}`);
  assert.ok(r.inView > r.count / 2, `rects in view ${r.inView} of ${r.count}`);
  assert.equal(r.gcs, 0, r.gcs + ' garbage collections');
});

// Playtest follow-up ("who the heroes are"): in a tight clump every name keeps at least 3 letters and no plate
// overlaps another; hit numbers on the same spot never overlap each other or a whole plate.
check('world UI: a clump of 10 named bars and 8 hit numbers on one spot: names 3+ letters, nothing overlaps', () => {
  const pc = createPixelCamera();
  pc.setTarget(12, 7);
  const info = pc.update(429, 242);
  const cam = { m: info.viewProj, w: 429, h: 242, px: 1, lpx: 1 };
  const names = ['BRANNOC', 'SELA', 'ORIEL', 'MIRROW', 'GORRUM', 'WREN', 'PELL', 'HESPER', 'FENNA', 'OSSERY'];
  const bars = names.map((name, i) => ({ x: 12 + (i % 4) * 0.3, y: 1.8, z: 7 + ((i / 4) | 0) * 0.3, hp: 1, team: i & 1 ? 'enemy' : 'ally', w: 14, name, nameColor: '#5fd85f', prio: i === 0 ? 10 : 1, self: i === 0 }));
  const nums = Array.from({ length: 8 }, (_, i) => ({ x: 12.2, y: 2.4, z: 7.2, text: [568, 278, 31, 1204, 9, 77, 450, 12][i], color: '#ffd24a' }));
  buildWorldUI(bars, nums, cam);
  const L = lastLabels(), N = lastNumbers();
  const ov = (a, b) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
  assert.equal(L.length, names.length, 'labels ' + L.length);
  for (const l of L) assert.ok(l.n >= 3, `${l.text} cut to ${l.n} letters`);
  for (let i = 0; i < L.length; i++) for (let j = i + 1; j < L.length; j++) assert.ok(!ov(L[i], L[j]), `${L[i].text} overlaps ${L[j].text}`);
  for (let i = 0; i < N.length; i++) for (let j = i + 1; j < N.length; j++) assert.ok(!ov(N[i], N[j]), `numbers ${i} and ${j} overlap`);
  for (const n of N) for (const l of L) if (l.alpha === 1) assert.ok(!ov(n, l), `a number over ${l.text}`);
  console.log(`     ${L.length} labels (${L.filter((l) => l.n < l.text.length).length} short, ${L.filter((l) => l.alpha < 1).length} faded), ${N.length} numbers apart`);
});

// CR-perf R0b 4: the palette LUTs of all places (games/hollow-crown/tools/palette/build.mjs reads
// design/BIBLE.md) build in under 300 ms in total.
await (async () => {
  const name = 'palette LUT build for every place takes under 300 ms in total';
  try {
    const B = await import('../../games/hollow-crown/tools/palette/build.mjs');
    const pals = B.buildPalettes().palettes;
    const names = Object.keys(pals);
    assert.ok(names.length >= 13, names.length + ' places');
    buildPaletteLUT(DEFAULT_PALETTE, {}); // warm up (JIT)
    const per = [];
    let total = 0;
    for (const n of names) {
      const cols = pals[n].colors || pals[n];
      const t = performance.now();
      buildPaletteLUT(cols, {});
      const d = performance.now() - t;
      per.push(d.toFixed(0)); total += d;
    }
    console.log(`     ${names.length} places, ms each: ${per.join(' ')}; total ${total.toFixed(0)} ms`);
    assert.ok(total < 300, 'total ' + total.toFixed(0) + ' ms');
    passed++; console.log('ok   ' + name);
  } catch (e) { failed++; console.log('FAIL ' + name + '\n     ' + (e && e.message)); }
})();

function project(vp, p, w, h) {
  const x = vp[0] * p[0] + vp[4] * p[1] + vp[8] * p[2] + vp[12];
  const y = vp[1] * p[0] + vp[5] * p[1] + vp[9] * p[2] + vp[13];
  const ww = vp[3] * p[0] + vp[7] * p[1] + vp[11] * p[2] + vp[15];
  return [(x / ww * 0.5 + 0.5) * w, (y / ww * 0.5 + 0.5) * h];
}

console.log(`\n${passed} passed, ${failed} failed`);
if (failed) process.exitCode = 1;
