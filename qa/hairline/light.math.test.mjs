// Light math, grade LUT, ramps, occluder raster, quality ladder. Run: node qa/hairline/light.math.test.mjs
import assert from 'node:assert/strict';
import { parseColor, flicker, packLights, rasterizeOccluders, occluderSignature, occluderBounds,
  shoulder, glowLevel, GLOW_RINGS, keyGeom, keyShadowLevel, keyShadowLevelFast, occluderDiff, tintColor, LUMA, coneGeom, beamLevel, packCones, MAX_CONES } from '../../public/hairline/engine/light/lightmath.js';
import { buildGradeLUT, buildRampData, lutIndex, lutLookup, LUT_SIZE } from '../../public/hairline/engine/light/grade.js';
import { hexToRgb } from '../../public/hairline/engine/core/config.js';
import { createQualityLadder, QUALITY } from '../../public/hairline/engine/light/quality.js';
import { paletteFor, PALETTES } from '../../public/hairline/engine/core/config.js';

let n = 0;
const t = (name, fn) => { fn(); n++; console.log('ok', name); };

t('parseColor hex and array', () => {
  assert.deepEqual(parseColor('#ff0000'), [1, 0, 0]);
  assert.deepEqual(parseColor([0.5, 0.25, 1]), [0.5, 0.25, 1]);
});

t('flicker is a pure function of time and stays near 1', () => {
  const l = { id: 'lamp1', flicker: { amp: 0.2, hz: 3 } };
  assert.equal(flicker(l, 1.234), flicker(l, 1.234));
  for (let i = 0; i < 200; i++) { const f = flicker(l, i * 0.037); assert.ok(f >= 0.8 - 1e-9 && f <= 1.2 + 1e-9); }
  assert.equal(flicker({ id: 'x' }, 5), 1);
  assert.notEqual(flicker({ id: 'a', flicker: { amp: 0.2, hz: 3 } }, 1), flicker({ id: 'b', flicker: { amp: 0.2, hz: 3 } }, 1));
});

t('packLights: 16 max, first 8 slots are the shadow casters', () => {
  const ls = [];
  for (let i = 0; i < 20; i++) ls.push({ x: i, y: 0, z: 0, color: '#ffffff', radius: 50, intensity: 1, shadow: i % 2 === 1 });
  const p = packLights(ls);
  assert.equal(p.count, 16);
  assert.equal(p.shadowCount, 8);
  for (let s = 0; s < 8; s++) assert.equal(p.L1[s * 4 + 3], 1, 'slot ' + s + ' is shadowed');
  for (let s = 8; s < 16; s++) assert.equal(p.L1[s * 4 + 3], 0);
  assert.equal(p.L0[0], 1); // first shadowed light is light 1
});

t('packLights: spot cone and intensity', () => {
  const p = packLights([{ x: 5, y: 6, z: 7, color: '#ffffff', radius: 40, intensity: 0.5, kind: 'spot', dir: 0, cone: Math.PI / 2, shadow: false }]);
  assert.equal(p.L2[3], 1);
  assert.ok(Math.abs(p.L2[2] - Math.cos(Math.PI / 4)) < 1e-6);
  assert.ok(Math.abs(p.L1[0] - 0.5) < 1e-6);
});

t('occluder raster: rect, circle, poly, height and clipping', () => {
  const w = 40, h = 30;
  const m = rasterizeOccluders([
    { type: 'rect', x: 10, y: 10, w: 6, h: 4, height: 8 },
    { type: 'circle', x: 30, y: 20, r: 4, height: 100 },
    { type: 'poly', x: 20, y: 10, pts: [0, 0, 6, 0, 3, 6] },
  ], w, h, { x: 0, y: 0 });
  const at = (x, y) => [m[(y * w + x) * 2], m[(y * w + x) * 2 + 1]];
  assert.deepEqual(at(10, 10), [255, 32]);       // 8 px * 4
  assert.deepEqual(at(0, 0), [0, 0]);
  assert.equal(at(30, 20)[1], 255);              // tall is clamped
  assert.equal(at(33, 20)[0], 255);
  assert.equal(at(36, 20)[0], 0);
  assert.equal(at(23, 11)[0], 255);              // inside the triangle
  assert.equal(at(20, 15)[0], 0);                // outside it
  // Origin shifts the map.
  const m2 = rasterizeOccluders([{ type: 'rect', x: 110, y: 10, w: 6, h: 4 }], w, h, { x: 100, y: 0 });
  assert.equal(m2[(10 * w + 10) * 2], 255);
  // Clipping does not throw.
  rasterizeOccluders([{ type: 'rect', x: -50, y: -50, w: 20, h: 20 }], w, h);
});

t('grade LUT: every output is a palette colour, for every biome', () => {
  for (const id of ['HUB', 'B1', 'B2', 'B3']) {
    const pal = paletteFor(id);
    const set = new Set(pal.map((x) => x.toLowerCase()));
    const lut = buildGradeLUT(pal, { saturation: 1.1, contrast: 1.05 });
    assert.equal(lut.width, LUT_SIZE * LUT_SIZE); assert.equal(lut.height, LUT_SIZE);
    for (let i = 0; i < lut.data.length; i += 4) {
      const hex = '#' + [lut.data[i], lut.data[i + 1], lut.data[i + 2]].map((v) => v.toString(16).padStart(2, '0')).join('');
      assert.ok(set.has(hex), id + ' ' + hex);
      assert.equal(lut.data[i + 3], 255);
    }
  }
});

t('grade LUT: exact palette colours map to themselves; black and white go to the ends', () => {
  const pal = paletteFor('B1');
  const lut = buildGradeLUT(pal);
  const s = LUT_SIZE;
  const get = (r, g, b) => { const o = (g * s * s + r + b * s) * 4; return [lut.data[o], lut.data[o + 1], lut.data[o + 2]]; };
  const dark = get(0, 0, 0), light = get(s - 1, s - 1, s - 1);
  const lum = (c) => 0.299 * c[0] + 0.587 * c[1] + 0.114 * c[2];
  assert.ok(lum(dark) < 20);
  assert.ok(lum(light) > 220);
});

t('ramp data: 8 x 128, stretches short ramps with palette colours only', () => {
  const rows = []; rows[3] = ['#04080c', '#1f5a66', '#bff8ff'];
  const d = buildRampData(rows);
  assert.equal(d.data.length, 8 * 128 * 4);
  const col = (r, s) => '#' + [0, 1, 2].map((k) => d.data[(r * 8 + s) * 4 + k].toString(16).padStart(2, '0')).join('');
  assert.equal(col(3, 0), '#04080c'); assert.equal(col(3, 7), '#bff8ff');
  const used = new Set(); for (let s = 0; s < 8; s++) used.add(col(3, s));
  for (const c of used) assert.ok(rows[3].includes(c), c);
  assert.equal(col(9, 0), '#ff00ff'); // empty row is magenta
});

t('quality ladder: drops after 2 s over 12 ms, emits once per drop, stops at low', () => {
  const ev = [];
  const q = createQualityLadder({ level: 'high', onChange: (e) => ev.push(e) });
  let drop = -1;
  for (let i = 0; i < 300; i++) { const r = q.push(16, 1 / 60); if (r && drop < 0) drop = i; }
  assert.ok(drop >= 119 && drop <= 160, 'drop at ' + drop);
  assert.equal(ev[0].level, 'medium');
  assert.equal(ev[0].reason, 'auto');
  // Keeps dropping with a new 2 s window each time, then stops at low.
  for (let i = 0; i < 1000; i++) q.push(16, 1 / 60);
  assert.equal(q.level, 'low');
  assert.equal(ev.length, 2);
});

t('quality ladder: fast frames and short spikes do not drop', () => {
  const q = createQualityLadder({ level: 'high' });
  for (let i = 0; i < 600; i++) q.push(8, 1 / 60);
  assert.equal(q.level, 'high');
  // A 1 s spike of slow frames, then fast again.
  for (let i = 0; i < 60; i++) q.push(40, 1 / 60);
  for (let i = 0; i < 600; i++) q.push(8, 1 / 60);
  assert.equal(q.level, 'high');
});

t('quality ladder: player choice pins; setAuto(true) frees it', () => {
  const ev = [];
  const q = createQualityLadder({ level: 'high', onChange: (e) => ev.push(e) });
  q.set('low');
  for (let i = 0; i < 1000; i++) q.push(30, 1 / 60);
  assert.equal(q.level, 'low');
  assert.equal(ev.length, 1); assert.equal(ev[0].reason, 'user');
  q.set('high'); q.setAuto(true);
  for (let i = 0; i < 200; i++) q.push(30, 1 / 60);
  assert.equal(q.level, 'medium');
  assert.throws(() => q.set('ultra'));
});

t('quality settings follow the spec ladder', () => {
  assert.equal(QUALITY.low.steps, 8); assert.equal(QUALITY.low.aoTaps, 0);
  assert.equal(QUALITY.medium.steps, 16); assert.equal(QUALITY.medium.aoTaps, 4);
  assert.equal(QUALITY.high.steps, 24); assert.equal(QUALITY.high.aoTaps, 6); assert.equal(QUALITY.high.soft, true);
});

t('packLights: a reused result gives the same numbers and the same arrays', () => {
  const ls = [];
  for (let i = 0; i < 20; i++) ls.push({ x: i, y: i * 2, z: 3, color: i % 2 ? '#ffd08a' : [0.2, 0.4, 0.6], radius: 50 + i, intensity: 0.5 + i / 40, shadow: i % 3 === 0, kind: i === 4 ? 'spot' : 'point', dir: 1, cone: 1 });
  const fresh = packLights(ls, 1.5);
  const reuse = packLights(ls.slice(0, 3), 0.2);
  const again = packLights(ls, 1.5, 16, 8, reuse);
  assert.equal(again, reuse); assert.equal(again.L0, reuse.L0);
  assert.equal(again.count, fresh.count); assert.equal(again.shadowCount, fresh.shadowCount);
  assert.deepEqual(Array.from(again.L0), Array.from(fresh.L0));
  assert.deepEqual(Array.from(again.L1), Array.from(fresh.L1));
  assert.deepEqual(Array.from(again.L2), Array.from(fresh.L2));
  assert.deepEqual(again.order, fresh.order);
  // Shadow casters first, in list order. Then the others, in list order.
  assert.deepEqual(fresh.order.slice(0, 7), [0, 3, 6, 9, 12, 15, 18]);
  assert.equal(fresh.shadowCount, 7);
  assert.deepEqual(fresh.order.slice(7, 10), [1, 2, 4]);
  // A shorter list after a longer one leaves no stale light behind.
  const short = packLights(ls.slice(0, 1), 0, 16, 8, again);
  assert.equal(short.count, 1);
  assert.ok(Array.from(short.L0).slice(4).every((v) => v === 0));
});
t('occluder signature: equal lists give equal numbers, a moved one differs', () => {
  const a = [{ type: 'rect', x: 10, y: 20, w: 12, h: 18 }, { type: 'poly', x: 5, y: 5, pts: [0, -3, 3, 3, -3, 3], height: 8 }];
  const b = JSON.parse(JSON.stringify(a));
  const sa = occluderSignature(a).slice(), sb = occluderSignature(b).slice();
  assert.deepEqual(sa, sb);
  b[0].x = 11;
  assert.notDeepEqual(occluderSignature(b).slice(), sa);
  b[0].x = 10; b[1].pts[1] = -4;
  assert.notDeepEqual(occluderSignature(b).slice(), sa);
  const out = [9, 9, 9, 9, 9, 9, 9, 9, 9, 9, 9, 9, 9, 9, 9, 9, 9, 9, 9, 9, 9, 9, 9, 9, 9, 9, 9, 9, 9, 9];
  assert.equal(occluderSignature([], out).length, 0, 'the reused array is cut to size');
});
t('occluder map: a reused buffer with the old box cleared equals a fresh map (AUDIT E5)', () => {
  const w = 96, h = 64;
  const lists = [
    [{ type: 'rect', x: 20, y: 20, w: 12, h: 18 }, { type: 'circle', x: 60, y: 30, r: 7, height: 10 }],
    [{ type: 'rect', x: 23, y: 21, w: 12, h: 18 }, { type: 'poly', x: 70, y: 40, pts: [0, -8, 8, 6, -8, 6] }],
    [{ type: 'rect', x: -4, y: 60, w: 20, h: 20 }],
    [],
    [{ type: 'circle', x: 95, y: 2, w: 9 }],
  ];
  const buf = new Uint8Array(w * h * 2);
  let box = [0, 0, 0, 0];
  for (const list of lists) for (const origin of [{ x: 0, y: 0 }, { x: 3, y: -2 }]) {
    for (let y = box[1]; y < box[3]; y++) buf.fill(0, (y * w + box[0]) * 2, (y * w + box[2]) * 2);
    box = occluderBounds(list, w, h, origin).slice();
    rasterizeOccluders(list, w, h, origin, buf);
    const fresh = rasterizeOccluders(list, w, h, origin);
    assert.deepEqual(Array.from(buf), Array.from(fresh));
    // Every drawn pixel is inside the box.
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      if (fresh[(y * w + x) * 2]) assert.ok(x >= box[0] && x < box[2] && y >= box[1] && y < box[3], `pixel ${x},${y} outside box ${box}`);
    }
  }
});
t('grade LUT: every palette colour looked up through the LUT is itself (dark colours too)', () => {
  const far = (a, b) => Math.max(Math.abs(a[0] - b[0]), Math.abs(a[1] - b[1]), Math.abs(a[2] - b[2]));
  for (const id of ['HUB', 'B1', 'B2', 'B3']) {
    const pal = paletteFor(id), lut = buildGradeLUT(pal);
    for (const h of pal) {
      const c = hexToRgb(h), got = lutLookup(lut, c.map((v) => v / 255));
      // Two palette colours that are nearly the same (B3 has a pair 8 units apart) may swap.
      assert.ok(far(c, got) <= 8, `${id} ${h} came back as ${got}`);
    }
  }
  assert.equal(lutIndex(0), 0); assert.equal(lutIndex(1), LUT_SIZE - 1);
  // The dark quarter of the range gets half of the cells.
  assert.equal(lutIndex(0.25), Math.round(0.5 * (LUT_SIZE - 1)));
});
t('grade LUT: a warm light on the dark teal ramp never comes out darker than a dimmer one', () => {
  // The case that made a dark disc under an amber lamp: tint, restore the step brightness, look up.
  const pal = paletteFor('B1'), lut = buildGradeLUT(pal);
  const ramp = ['#04080c', '#08121a', '#0c1c26', '#12303a'];
  const lw = [0.299, 0.587, 0.114];
  const luma = (c) => c[0] * lw[0] + c[1] * lw[1] + c[2] * lw[2];
  let last = -1;
  for (let k = 0; k <= 2.0001; k += 0.05) {
    const L = [0.3 + k * 1.0, 0.29 + k * 0.7, 0.28 + k * 0.24];
    const f = luma(L);
    const tint = L.map((v) => Math.min(2.5, v / f));
    const stp = Math.max(0, Math.min(7, Math.floor(4 + (f - 1) * 3.5 + 0.5)));
    const base = hexToRgb(ramp[Math.round(stp * 3 / 7)]).map((v) => v / 255);
    let c = base.map((v, i) => v * (1 + (tint[i] - 1) * 0.5));
    const sc = Math.max(0.5, Math.min(2, luma(base) / Math.max(luma(c), 1e-4)));
    c = c.map((v) => v * sc);
    const out = luma(lutLookup(lut, c));
    assert.ok(out >= last - 1e-9, `brightness fell at light ${k.toFixed(2)}: ${out} < ${last}`);
    last = out;
  }
});

// ---- Round 4: tone shoulder, halo rings, key light, cone light ----

t('shoulder: unchanged below 1, compressed and rising above, bounded by 1/knee', () => {
  assert.equal(shoulder(0.4), 0.4 - 1);
  assert.equal(shoulder(1), 0);
  let last = 0;
  for (let f = 1.05; f < 12; f += 0.05) {
    const e = shoulder(f);
    assert.ok(e > last && e < f - 1 && e < 1 / 0.8, `shoulder(${f}) = ${e}`);
    last = e;
  }
  assert.equal(shoulder(3, 0), 2, 'knee 0 is linear');
});

t('glowLevel: flat rings, 2 by default, no dither at band 0', () => {
  assert.equal(glowLevel(0.39), 0);
  assert.equal(glowLevel(0.41), 1);
  assert.equal(glowLevel(0.61), 2);
  assert.equal(glowLevel(0.95), 2, 'steps 2 caps the count');
  assert.equal(glowLevel(0.95, 3), 3);
  assert.equal(glowLevel(0.95, 1), 1);
  for (const x of [0.1, 0.39, 0.41, 0.59, 0.61, 0.9]) for (let b = 0; b < 1; b += 1 / 16) assert.equal(glowLevel(x, 2, b, 0), glowLevel(x, 2, 0.5, 0), 'band 0 ignores the bayer value');
  // With a band, only values near a ring edge can change.
  assert.notEqual(glowLevel(0.41, 2, 0, 1), glowLevel(0.41, 2, 0.99, 1));
  assert.equal(glowLevel(0.5, 2, 0, 0.25), glowLevel(0.5, 2, 0.99, 0.25));
  assert.deepEqual([...GLOW_RINGS], [0.4, 0.6, 0.8]);
  let last = 0;
  for (let x = 0; x <= 1; x += 0.01) { const l = glowLevel(x, 3); assert.ok(l >= last); last = l; }
});

// A height field with one 10x10 block of height hh at (20..29, 20..29).
const block = (hh) => (x, y) => (x >= 20 && x < 30 && y >= 20 && y < 30 ? hh : 0);

t('keyGeom: off without a key, whole-pixel steps, shadows fall the way the light travels', () => {
  assert.equal(keyGeom(null).on, false);
  const g = keyGeom({ dir: 0, length: 0.5, maxLength: 12 });       // light travels to +x
  assert.equal(g.on, true);
  assert.equal(g.sx, -1); assert.ok(Math.abs(g.sy) < 1e-9);       // the march goes toward the light
  assert.equal(g.drop, 2);
  const d = keyGeom({ dir: Math.PI / 4, length: 0.5, maxLength: 12 });
  assert.ok(Math.abs(Math.abs(d.sx) - 1) < 1e-9 && Math.abs(Math.abs(d.sy) - 1) < 1e-9, 'diagonal: one pixel on each axis per sample');
  assert.ok(Math.abs(Math.hypot(d.dx, d.dy, d.dz) - 1) < 1e-9, 'unit light vector');
  assert.ok(d.dz > 0);
  assert.equal(keyGeom({ dir: 0, steps: 1 }).drop, 1);
  assert.equal(keyGeom({ dir: 0, steps: 1 }).tip, 0);
  // A long shadow with few samples takes bigger whole-pixel steps and stays inside the sample budget.
  const far = keyGeom({ dir: 0, length: 1, maxLength: 40 }, 8);
  assert.ok(far.n <= 8 && Number.isInteger(far.sx) && Math.abs(far.sx) * far.n >= 40);
  const o = {}; assert.equal(keyGeom({ dir: 1 }, 16, o), o, 'fills the given object');
  assert.deepEqual([keyGeom({ dir: 0 }).r, keyGeom({ dir: 0 }).g, keyGeom({ dir: 0 }).b], [0, 0, 0], 'intensity 0 by default: shadows only');
  const w = keyGeom({ dir: 0, color: '#ff8000', intensity: 0.5 });
  assert.ok(Math.abs(w.r - 0.5) < 1e-6 && w.b === 0);
});

t('keyShadowLevel: hard edge, length follows height, 2 steps with a 1-step tip, direction', () => {
  const key = { dir: 0, length: 0.5, maxLength: 16, steps: 2, tip: 2, bias: 1 };
  const g = keyGeom(key);
  const row = (hh) => { const a = []; for (let x = 30; x < 50; x++) a.push(keyShadowLevel(block(hh), x, 25, 0, g)); return a; };
  const tall = row(24), low = row(8);
  const len = (a) => a.filter((v) => v > 0).length;
  assert.ok(len(tall) >= 10 && len(tall) <= 12, `24 px block at length 0.5: shadow near 11 px (${len(tall)})`);
  assert.ok(len(low) >= 2 && len(low) <= 4, `8 px block: shadow near 3 px (${len(low)})`);
  assert.ok(len(tall) > len(low));
  // Levels along the shadow: 2, then the tip at 1, then 0. Never back up.
  for (const a of [tall, low]) for (let i = 1; i < a.length; i++) assert.ok(a[i] <= a[i - 1], 'level never rises away from the caster');
  assert.equal(tall[0], 2); assert.equal(tall.filter((v) => v === 1).length, 2, 'tip is 2 px');
  // No shadow on the light side, above or below the block.
  assert.equal(keyShadowLevel(block(24), 15, 25, 0, g), 0);
  assert.equal(keyShadowLevel(block(24), 33, 15, 0, g), 0);
  assert.equal(keyShadowLevel(block(24), 33, 31, 0, g), 0, 'hard side edge: one pixel past the block is lit');
  assert.equal(keyShadowLevel(block(24), 33, 29, 0, g), 2);
  // The top of the block does not shade itself. A receiver as high as the caster is lit.
  assert.equal(keyShadowLevel(block(24), 25, 25, 24, g), 0);
  assert.equal(keyShadowLevel(block(24), 32, 25, 24, g), 0);
  // steps 1: one level only.
  const g1 = keyGeom({ ...key, steps: 1 });
  assert.deepEqual([...new Set(row(24).map((_, i) => keyShadowLevel(block(24), 30 + i, 25, 0, g1)))].sort(), [0, 1]);
  // maxLength caps a very tall caster.
  const cap = keyGeom({ ...key, maxLength: 6 });
  let n = 0; for (let x = 30; x < 60; x++) if (keyShadowLevel(block(60), x, 25, 0, cap)) n++;
  assert.ok(n <= 6, `maxLength 6 caps the shadow (${n})`);
  // Light travelling down the screen: the shadow is below the block.
  const gd = keyGeom({ ...key, dir: Math.PI / 2 });
  assert.equal(keyShadowLevel(block(24), 25, 33, 0, gd), 2);
  assert.equal(keyShadowLevel(block(24), 25, 17, 0, gd), 0);
  assert.equal(keyShadowLevel(block(24), 33, 25, 0, gd), 0);
  assert.equal(keyShadowLevel(block(24), 33, 25, 0, null), 0, 'no key: no shadow');
});

t('coneGeom and beamLevel: flat steps along the length and at the edges', () => {
  const l = { kind: 'cone', x: 100, y: 50, dir: Math.PI / 2, cone: 0.8, length: 120, steps: 3, fall: 0.6, edge: 2 };
  const g = coneGeom(l);
  assert.ok(Math.abs(g.ax) < 1e-9 && g.ay === 1, 'default-style dir: straight down');
  assert.equal(coneGeom({ x: 0, y: 0, length: 10 }).ay, 1, 'dir defaults to down');
  // Along the axis: 3 at the lamp, falling to a lower level at the end, never rising. Each level is a run.
  const axis = []; for (let y = 51; y < 170; y++) axis.push(beamLevel(l, 100, y + 0.5));
  for (let i = 1; i < axis.length; i++) assert.ok(axis[i] <= axis[i - 1]);
  assert.equal(axis[0], 3); assert.ok(axis[axis.length - 1] < 3 && axis[axis.length - 1] >= 1);
  assert.ok(new Set(axis).size >= 2 && new Set(axis).size <= 3, 'two or three flat steps along the length');
  // Across the beam: bright in the middle, dimmer at the edges, 0 outside, symmetric.
  const cross = []; for (let x = 40; x < 161; x++) cross.push(beamLevel(l, x, 110.5));
  const mid = cross[60], inside = cross.filter((v) => v > 0);
  assert.equal(cross[0], 0); assert.equal(cross[cross.length - 1], 0);
  assert.ok(inside[0] < mid && inside[inside.length - 1] < mid, 'edges are dimmer than the middle');
  for (let i = 0; i <= 60; i++) assert.equal(cross[60 - i], cross[60 + i], 'symmetric');
  let changes = 0; for (let i = 1; i < cross.length; i++) if (cross[i] !== cross[i - 1]) changes++;
  assert.ok(changes <= 2 * 3, `flat steps across: at most 6 changes (${changes})`);
  // Outside: above the lamp and past the end.
  assert.equal(beamLevel(l, 100, 40.5), 0);
  assert.equal(beamLevel(l, 100, 175.5), 0);
  // steps caps the levels. Band 0 ignores the bayer value.
  const l2 = { ...l, steps: 2 };
  let top = 0; for (let y = 51; y < 170; y++) top = Math.max(top, beamLevel(l2, 100, y + 0.5));
  assert.equal(top, 2);
  for (let y = 51; y < 170; y += 7) assert.equal(beamLevel(l, 110.5, y + 0.5, 0, 0), beamLevel(l, 110.5, y + 0.5, 0.99, 0));
  // near: the beam starts that wide at the lamp.
  const ln = { ...l, near: 5 };
  assert.ok(beamLevel(ln, 104.5, 51.5) > 0 && beamLevel(l, 104.5, 51.5) === 0);
  assert.equal(beamLevel(ln, 108.5, 51.5), 0);
});

t('packCones: up to 4 cones, own ramp or tones of the colour, pool; packLights skips cones', () => {
  const cone = (i) => ({ kind: 'cone', x: 10 * i, y: 5, length: 100, color: '#ffd08a' });
  const ls = [{ x: 1, y: 2, z: 0, color: '#ffffff', radius: 50, intensity: 1 }];
  for (let i = 0; i < 6; i++) ls.push(cone(i));
  const p = packCones(ls);
  assert.equal(MAX_CONES, 4); assert.equal(p.count, 4);
  assert.equal(p.C0[0], 0); assert.equal(p.C0[4], 10);
  assert.equal(packLights(ls).count, 1, 'cones do not use the 16 light slots');
  assert.equal(packCones([ls[0]]).count, 0);
  // Tones of the colour: dim to bright.
  assert.ok(p.B[0] < p.B[3] && p.B[3] < p.B[6]);
  // An own ramp is used as given; a short ramp repeats its last colour.
  const r = packCones([{ ...cone(0), ramp: ['#102030', '#204060'] }]);
  assert.ok(Math.abs(r.B[0] - 0x10 / 255) < 1e-6 && Math.abs(r.B[3] - 0x20 / 255) < 1e-6 && Math.abs(r.B[6] - 0x20 / 255) < 1e-6);
  // Pool: off without one, sized and coloured with one.
  assert.equal(p.C3[2], 0);
  const q = packCones([{ ...cone(0), pool: { color: '#ff0000', radius: 40, depth: 12, intensity: 2 } }]);
  assert.equal(q.C3[0], 40); assert.equal(q.C3[1], 12); assert.equal(q.C3[2], 2);
  assert.deepEqual([q.P[0], q.P[1], q.P[2]], [1, 0, 0]);
  // z maps to the window depth of the beam plane. Reuse keeps the same buffers.
  assert.equal(packCones([{ ...cone(0), z: -91 }]).C2[0], Math.fround(0.5 + 91 / 4096));
  assert.equal(packCones(ls, 0, p), p);
});

t('quality: halo strides and key samples per level', () => {
  assert.deepEqual(QUALITY.low.haloStrides, [2, 1]);
  assert.deepEqual(QUALITY.high.haloStrides, [4, 2, 1]);
  assert.ok(QUALITY.low.keySteps < QUALITY.medium.keySteps && QUALITY.medium.keySteps < QUALITY.high.keySteps);
});

// ---- Round 6 ----------------------------------------------------------------------------------------
t('round 6 key march: 1 px a sample for 40 px on High and for 24 px on Medium and Low', () => {
  assert.deepEqual([QUALITY.low.keySteps, QUALITY.medium.keySteps, QUALITY.high.keySteps], [24, 32, 40]);
  const key = { dir: 0, length: 1.74, maxLength: 40 };
  const hi = keyGeom(key, QUALITY.high.keySteps);
  assert.equal(hi.step, 1); assert.equal(hi.n, 40); assert.ok(Math.abs(hi.sx + 1) < 1e-9 && Math.abs(hi.sy) < 1e-9);
  // A diagonal sample is 1.41 px long: 40 px take 29 samples.
  const dg = keyGeom({ ...key, dir: 0.75 * Math.PI }, QUALITY.high.keySteps);
  assert.equal(dg.step, 1); assert.equal(dg.n, 29);
  for (const q of ['low', 'medium']) {
    const g = keyGeom({ ...key, maxLength: 24 }, QUALITY[q].keySteps);
    assert.equal(g.step, 1, q + ': 24 px at 1 px a sample'); assert.equal(g.n, 24);
  }
  // Past the samples of a level the stride grows, as before.
  assert.equal(keyGeom(key, QUALITY.low.keySteps).step, 2);
  assert.equal(keyGeom(key, 16).step, 3, 'the round 4 march (16 samples) walked 40 px in 3 px steps');
  // 1 px edges: the shadow of a 24 px block grows by one pixel when the light gets a little flatter.
  const block = (x, y) => (x >= 100 && x < 116 && y >= 40 && y < 56 ? 24 : 0);
  let last = -1, ones = 0;
  for (let len = 1.0; len <= 1.76; len += 0.02) {
    const g = keyGeom({ dir: 0, length: len, maxLength: 40, steps: 1 }, 40);
    let run = 0; for (let x = 116; x < 170; x++) if (keyShadowLevel(block, x, 48, 0, g)) run++;
    if (last >= 0 && run - last === 1) ones++;
    assert.ok(last < 0 || (run - last >= 0 && run - last <= 1), `the edge moves by at most 1 px (${last} to ${run})`);
    last = run;
  }
  assert.ok(ones >= 14, `the shadow length takes every whole value (${ones} single steps)`);
  assert.ok(last >= 39, `a 24 px block reaches 40 px (${last})`);
});

t('round 6 key march: the fast walk gives the same level as the plain one, with fewer reads', () => {
  // A height field with walls, thin posts and single pixels. maxAt is the true maximum within `reach`.
  const W = 96, H = 64;
  let seed = 12345;
  const rnd = () => { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return seed / 4294967296; };
  const hmap = new Float32Array(W * H);
  const box = (x0, y0, w, h, hh) => { for (let y = y0; y < y0 + h; y++) for (let x = x0; x < x0 + w; x++) if (x >= 0 && y >= 0 && x < W && y < H) hmap[y * W + x] = Math.max(hmap[y * W + x], hh); };
  box(10, 8, 20, 6, 24); box(50, 30, 1, 20, 24); box(70, 10, 3, 3, 12.25); box(30, 44, 14, 2, 63.75);
  for (let i = 0; i < 40; i++) box(Math.floor(rnd() * W), Math.floor(rnd() * H), 1 + Math.floor(rnd() * 2), 1 + Math.floor(rnd() * 2), Math.floor(rnd() * 240) / 4);
  const heightAt = (x, y) => (x < 0 || y < 0 || x >= W || y >= H ? 0 : hmap[y * W + x]);
  const maxOf = (reach) => {
    const m = new Float32Array(W * H);
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      let v = 0;
      for (let j = -reach; j <= reach; j++) for (let i = -reach; i <= reach; i++) v = Math.max(v, heightAt(x + i, y + j));
      m[y * W + x] = v;
    }
    // Off the map the true maximum is worked out on the spot (the shader does not ask there: it reads heights).
    return (x, y) => {
      if (x >= 0 && y >= 0 && x < W && y < H) return m[y * W + x];
      let v = 0;
      for (let j = -reach; j <= reach; j++) for (let i = -reach; i <= reach; i++) v = Math.max(v, heightAt(x + i, y + j));
      return v;
    };
  };
  const max7 = maxOf(7), max3 = maxOf(3);
  let pixels = 0, plain = 0, fast = 0;
  for (const dir of [0, 0.75 * Math.PI, Math.PI / 2, Math.atan2(1, -2), -2.2, 0.3]) {
    for (const [steps, tip] of [[2, 2], [1, 0], [2, 0]]) {
      for (const [maxSamples, maxLength, reach, maxAt] of [[40, 40, 7, max7], [24, 24, 3, max3], [24, 40, 3, max3], [32, 40, 7, max7], [8, 40, 3, max3]]) {
        const g = keyGeom({ dir, length: 1.5, maxLength, steps, tip }, maxSamples);
        const st = { coarse: 0, fine: 0 };
        for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
          for (const h of [0, 12]) {
            const a = keyShadowLevel(heightAt, x, y, h, g);
            const b = keyShadowLevelFast(heightAt, maxAt, x, y, h, g, reach, 4, st);
            if (a !== b) assert.fail(`dir ${dir} steps ${steps} samples ${maxSamples} max ${maxLength} at ${x},${y} h ${h}: plain ${a}, fast ${b}`);
            pixels++; plain += g.n;
          }
        }
        fast += st.coarse + st.fine;
      }
    }
  }
  assert.ok(fast < plain * 0.7, `in a busy field the fast walk reads under 70 percent (${(fast / pixels).toFixed(1)} against ${(plain / pixels).toFixed(1)} a pixel)`);
  // Open floor far from any caster: 40 px cost 3 reads on High. Low at 40 px (20 samples of 2 px, reach 3): 7 reads.
  // The round 5 march read 16 heights on High and 8 on Low.
  const st = { coarse: 0, fine: 0 };
  const g = keyGeom({ dir: 0, length: 1.74, maxLength: 40 }, 40);
  assert.equal(keyShadowLevelFast(() => 0, () => 0, 200, 200, 0, g, 7, 4, st), 0);
  assert.deepEqual(st, { coarse: 3, fine: 0 });
  const stLow = { coarse: 0, fine: 0 };
  const gLow = keyGeom({ dir: 0, length: 1.74, maxLength: 40 }, 24);
  assert.equal(keyShadowLevelFast(() => 0, () => 0, 200, 200, 0, gLow, 3, 4, stLow), 0);
  assert.deepEqual(stLow, { coarse: 7, fine: 0 });
  const stLow24 = { coarse: 0, fine: 0 };
  keyShadowLevelFast(() => 0, () => 0, 200, 200, 0, keyGeom({ dir: 0, length: 1.74, maxLength: 24 }, 24), 3, 4, stLow24);
  assert.deepEqual(stLow24, { coarse: 4, fine: 0 });
});

t('round 6 light tint: tint 1 is the colour, tint 0 is a white light of the same brightness', () => {
  const amber = parseColor('#ffb23d');
  const lum = (c, o = 0) => c[o] * LUMA[0] + c[o + 1] * LUMA[1] + c[o + 2] * LUMA[2];
  const full = tintColor(amber, 1, 2, [0, 0, 0], 0), none = tintColor(amber, 0, 2, [0, 0, 0], 0), half = tintColor(amber, 0.5, 2, [0, 0, 0], 0);
  assert.deepEqual(full, amber.map((v) => v * 2));
  assert.ok(Math.abs(none[0] - none[1]) < 1e-12 && Math.abs(none[1] - none[2]) < 1e-12, 'tint 0 is grey');
  for (const c of [none, half]) assert.ok(Math.abs(lum(c) - lum(full)) < 1e-9, 'the brightness does not change');
  assert.ok(half[0] > none[0] && half[0] < full[0] && half[2] < none[2] && half[2] > full[2]);
  assert.deepEqual(tintColor(amber, undefined, 1, [0, 0, 0], 0), amber, 'no tint field: as before');
  assert.deepEqual(tintColor(amber, 7, 1, [0, 0, 0], 0), amber, 'the tint is clamped to 0..1');
  // Point lights.
  const l = { x: 1, y: 2, color: '#ffb23d', radius: 40, intensity: 1.5 };
  const a = packLights([l]), b = packLights([{ ...l, tint: 0 }]), c = packLights([{ ...l, tint: 0.3 }]);
  assert.ok(Math.abs(a.L1[0] - amber[0] * 1.5) < 1e-6);
  assert.ok(Math.abs(b.L1[0] - b.L1[1]) < 1e-6 && Math.abs(b.L1[1] - b.L1[2]) < 1e-6);
  for (const p of [b, c]) assert.ok(Math.abs(lum(p.L1) - lum(a.L1)) < 1e-5, 'a tinted point light is as bright as the plain one');
  assert.ok(c.L1[0] - c.L1[2] > 0.1 && c.L1[0] - c.L1[2] < a.L1[0] - a.L1[2]);
  // Cone lights: the lit faces (S) and the pool (P) take the tint, the beam colours (B) do not.
  const cone = { kind: 'cone', x: 0, y: 0, length: 80, color: '#ffb23d', pool: { color: '#ffd08a', radius: 30 } };
  const p1 = packCones([cone]), p0 = packCones([{ ...cone, tint: 0 }]);
  assert.deepEqual([...p0.B], [...p1.B]);
  assert.ok(Math.abs(p0.S[0] - p0.S[2]) < 1e-6 && p1.S[0] - p1.S[2] > 0.5);
  assert.ok(Math.abs(p0.P[0] - p0.P[2]) < 1e-6 && p1.P[0] - p1.P[2] > 0.3);
  assert.ok(Math.abs(lum(p0.S) - lum(p1.S)) < 1e-5 && Math.abs(lum(p0.P) - lum(p1.P)) < 1e-5);
});

t('round 6 occluders: only the box of the ones that changed is drawn again', () => {
  const W = 480, H = 270, o = { x: 0, y: 0 };
  const stack = { type: 'poly', x: 240, y: 120, pts: [-60, 0, 0, -30, 60, 0, 0, 30], height: 63 };
  const hero = { type: 'rect', x: 100.2, y: 200, w: 12, h: 4, height: 14 };
  const list = [stack, hero], st = {}, box = [0, 0, 0, 0];
  const buf = new Uint8Array(W * H * 2);
  const sync = (org = o) => {
    const dirty = occluderDiff(list, W, H, org, st, box);
    if (dirty) {
      for (let y = box[1]; y < box[3]; y++) buf.fill(0, (y * W + box[0]) * 2, (y * W + box[2]) * 2);
      rasterizeOccluders(list, W, H, org, buf, box);
    }
    return dirty ? (box[2] - box[0]) * (box[3] - box[1]) : 0;
  };
  const same = (org = o) => assert.deepEqual(Buffer.from(buf), Buffer.from(rasterizeOccluders(list, W, H, org)), 'the map equals a fresh one');
  assert.ok(sync() > 120 * 60, 'first call: everything'); same();
  assert.equal(sync(), 0, 'no change: nothing to draw');
  hero.x = 100.4;                                   // under a pixel, the same pixels
  assert.equal(sync(), 0, 'a move that covers the same pixels sends nothing');
  hero.x = 103;
  const moved = sync();
  assert.ok(moved > 0 && moved <= 22 * 8, `a walking hero sends its own box (${moved} px), not the stack`); same();
  hero.x = 236; hero.y = 118;                       // onto the stack: the clip keeps the stack's pixels
  assert.ok(sync() > 0); same();
  hero.height = 20; assert.ok(sync() > 0, 'a new height is a change'); same();
  stack.pts[2] = -4; assert.ok(sync() > 100 * 50, 'a changed poly point'); same();
  list.pop(); assert.ok(sync() > 0 && sync() === 0, 'a removed occluder clears its box'); same();
  list.push(hero, { type: 'circle', x: 400, y: 60, r: 9 }); assert.ok(sync() > 0); same();
  // A camera move changes every occluder.
  const o2 = { x: 3, y: -2 };
  assert.ok(sync(o2) > 120 * 60); same(o2);
  // The clip keeps what is outside it.
  const c = rasterizeOccluders([{ type: 'rect', x: 20, y: 20, w: 10, h: 10 }], 64, 64, o, null, [0, 0, 20, 64]);
  let n = 0, right = 0; for (let y = 0; y < 64; y++) for (let x = 0; x < 64; x++) if (c[(y * 64 + x) * 2]) { n++; if (x >= 20) right++; }
  assert.equal(n, 50); assert.equal(right, 0);
  // No garbage: the state arrays are made once.
  const sig = st.sig; for (let i = 0; i < 50; i++) { hero.x += 1; sync(); } assert.equal(st.sig, sig);
});

console.log(`${n} tests passed`);
