// Node checks for Hollow Crown lighting (package E3). No DOM, no GL.
// Run: node qa/hollow-crown/light.test.mjs
// Checks: moods (BIBLE 9.1 values and 20 s blends), tiled light lists (exact tiles, cap 32 keeping the
// brightest), flicker and pulse (deterministic per seed), toon ramps (3 bands, 4 on shiny materials).
import assert from 'node:assert/strict';
import { createMoods, MOOD_TABLE, sunDirection } from '../../public/hollow-crown/engine/light/moods.js';
import { buildTiles, createTileBuilder, TILE_PX, TILE_CAP, TILE_ROW, POOL_DROP, POOL_FIT, FLOOR_MIN, FLOOR_MAX } from '../../public/hollow-crown/engine/light/tiles.js';
import { flicker, pulse, lightLevel } from '../../public/hollow-crown/engine/light/flicker.js';
import { buildRamps, MATERIALS, RAMP_W, RAMP_H, SHINY } from '../../public/hollow-crown/engine/light/ramps.js';
import { hex, m4 } from '../../public/hollow-crown/engine/core/index.js';

let passed = 0, failed = 0;
function check(name, fn) {
  try { fn(); passed++; console.log('ok   ' + name); }
  catch (e) { failed++; console.log('FAIL ' + name + '\n     ' + (e && e.stack ? e.stack.split('\n').slice(0, 3).join('\n     ') : e)); }
}
const near = (a, b, eps, msg) => assert.ok(Math.abs(a - b) <= eps, `${msg}: ${a} vs ${b}`);
const nearV = (a, b, eps, msg) => { for (let i = 0; i < b.length; i++) near(a[i], b[i], eps, `${msg}[${i}]`); };

// ---------- moods ----------
const BIBLE = {
  dawn: { t: 15, key: '#ffc9a1', k: 0.8, sky: '#8fa7d6', ground: '#5a4a52', tint: '#3b3a6b', haze: '#e8b8a8', az: 22.5, el: 18 },
  day: { t: 60, key: '#fff2d8', k: 1.0, sky: '#9cc8ff', ground: '#6a7a4a', tint: '#34406e', haze: '#cfe2f0', az: 45, el: 50 },
  dusk: { t: 165, key: '#ff9a5a', k: 0.75, sky: '#7b5fa8', ground: '#4a3040', tint: '#2b1f4a', haze: '#c07a8a', az: 157.5, el: 15 },
  night: { t: 240, key: '#a8d8cc', k: 0.5, sky: '#2c4a5a', ground: '#22383a', tint: '#18283a', haze: '#26404a', az: 135, el: 40 }, // user 2026-12-11: brighter navy-green
};
const moods = createMoods();

check('moods: BIBLE 9.1 values at 0:15, 1:00, 2:45, 4:00', () => {
  for (const name of Object.keys(BIBLE)) {
    const b = BIBLE[name];
    const m = moods.sample(b.t);
    assert.equal(m.name, name, `name at ${b.t}`);
    nearV(m.keyColor, hex(b.key), 1e-6, name + ' key');
    near(m.keyIntensity, b.k, 1e-6, name + ' intensity');
    nearV(m.sky, hex(b.sky), 1e-6, name + ' sky');
    nearV(m.ground, hex(b.ground), 1e-6, name + ' ground');
    nearV(m.shadowTint, hex(b.tint), 1e-6, name + ' shadow tint');
    nearV(m.haze, hex(b.haze), 1e-6, name + ' haze');
    // Direction "from": elevation and compass bearing (east 0, south 90).
    const d = m.sunDir;
    near(Math.hypot(d[0], d[1], d[2]), 1, 1e-6, name + ' unit dir');
    near(Math.asin(d[1]) * 180 / Math.PI, b.el, 1e-4, name + ' elevation');
    near(((Math.atan2(d[2], d[0]) * 180 / Math.PI) + 360) % 360, b.az, 1e-4, name + ' bearing');
    assert.equal(m.weights[name], 1, name + ' pure weight');
  }
  assert.equal(moods.sample(240).isNight, true);
  assert.equal(moods.sample(60).isNight, false);
  assert.equal(moods.sample(60).torchesOn, false);
  assert.equal(moods.sample(165).torchesOn, true);
  assert.ok(moods.sample(60).cloudShadow > 0.99 && moods.sample(240).cloudShadow === 0, 'clouds day only');
});

check('moods: sun direction points up toward the sun (+X east, +Z south)', () => {
  const se = sunDirection(45, 50);
  assert.ok(se[0] > 0 && se[2] > 0 && se[1] > 0, 'south-east is +X +Z');
  const wsw = sunDirection(157.5, 15);
  assert.ok(wsw[0] < 0 && wsw[2] > 0, 'west-south-west is -X +Z');
});

check('moods: each boundary blends over 20 s (pure at +-10 s, half at the boundary)', () => {
  const pairs = [[0, 'night', 'dawn'], [30, 'dawn', 'day'], [150, 'day', 'dusk'], [180, 'dusk', 'night']];
  for (const [b, from, to] of pairs) {
    const before = moods.sample((b - 10 + 300) % 300), after = moods.sample(b + 10), mid = moods.sample(b);
    assert.equal(before.weights[from], 1, `${from} pure at ${b}-10`);
    assert.equal(after.weights[to], 1, `${to} pure at ${b}+10`);
    near(mid.weights[from], 0.5, 1e-9, `half ${from} at ${b}`);
    near(mid.weights[to], 0.5, 1e-9, `half ${to} at ${b}`);
    near(mid.keyIntensity, (BIBLE[from].k + BIBLE[to].k) / 2, 1e-9, `intensity mid ${b}`);
    // Inside the window the weight of `to` rises without a jump.
    let last = -1;
    for (let s = -10; s <= 10; s += 0.5) {
      const w = moods.sample((b + s + 300) % 300).weights[to];
      assert.ok(w >= last - 1e-12, `monotonic at ${b}${s}`);
      assert.ok(w - last <= 0.12 || last < 0, `no jump at ${b}${s}`);
      last = w;
    }
    // Sun direction stays a unit vector while blending.
    near(Math.hypot(...mid.sunDir), 1, 1e-6, 'unit dir mid blend');
  }
  // The cycle wraps: 300 s is the same as 0 s.
  assert.deepEqual(moods.sample(300).weights, moods.sample(0).weights);
  assert.deepEqual(moods.sample(-5).weights, moods.sample(295).weights);
});

check('moods: sample(t, out) reuses the object', () => {
  const out = moods.sample(10);
  const again = moods.sample(200, out);
  assert.equal(again, out);
  assert.equal(out.name, 'night');
  assert.equal(MOOD_TABLE.length, 4);
});

// ---------- tiles ----------
// A camera like the game's: ortho, pitched 50 deg, 14 px per tile, low-res 427 x 240.
function orthoCamera(lowW, lowH, cx, cz, ppu = 14) {
  const pitch = 50 * Math.PI / 180;
  const eye = [cx, Math.sin(pitch) * 60, cz + Math.cos(pitch) * 60];
  const view = m4.lookAt(m4.create(), eye, [cx, 0, cz], [0, 1, 0]);
  const hw = lowW / ppu / 2, hh = lowH / ppu / 2;
  const proj = m4.ortho(m4.create(), -hw, hw, -hh, hh, 1, 200);
  return { view, proj, viewProj: m4.mul(m4.create(), proj, view) };
}
// Screen reach of a light for one list, worked out here from the camera on its own (tiles.js has its
// own copy): list 0 is the sphere (a circle on the ortho screen), list 1 the ground disc of floors
// between FLOOR_MIN and FLOOR_MAX (an ellipse swept along that height span).
function screenOf(cam, l, W, H, list) {
  const m = cam.viewProj;
  const px = (x, y, z) => (((m[0] * x + m[4] * y + m[8] * z + m[12]) * 0.5 + 0.5) * W);
  const py = (x, y, z) => (((m[1] * x + m[5] * y + m[9] * z + m[13]) * 0.5 + 0.5) * H);
  if (list === 0) {
    return { cx: px(l.x, l.y, l.z), cy: py(l.x, l.y, l.z), rx: l.radius * Math.hypot(m[0], m[4], m[8]) * W / 2, ry: l.radius * Math.hypot(m[1], m[5], m[9]) * H / 2, hx: 0, hy: 0 };
  }
  const rf = l.radius * POOL_FIT;   // floor pools end at POOL_FIT of the radius
  const h0 = Math.max(FLOOR_MIN, l.y - POOL_DROP - rf), h1 = Math.min(FLOOR_MAX, l.y + POOL_DROP + rf);
  if (h0 > h1) return null;
  const hm = (h0 + h1) / 2;
  return {
    cx: px(l.x, hm, l.z), cy: py(l.x, hm, l.z), rx: rf * Math.hypot(m[0], m[8]) * W / 2, ry: rf * Math.hypot(m[1], m[9]) * H / 2,
    hx: Math.abs(m[4]) * (h1 - h0) / 2 * W / 2, hy: Math.abs(m[5]) * (h1 - h0) / 2 * H / 2,
  };
}
// Is screen point (x, y) inside the swept ellipse? (distance from the span box in ellipse units)
function inReach(sc, x, y, lim) {
  const gx = Math.max(0, Math.abs(x - sc.cx) - sc.hx), gy = Math.max(0, Math.abs(y - sc.cy) - sc.hy);
  return (gx / sc.rx) ** 2 + (gy / sc.ry) ** 2 < lim;
}
function randLights(n, seed, around = [0, 0], spread = 14) {
  let s = seed >>> 0;
  const r = () => ((s = (Math.imul(s ^ (s >>> 15), 2246822519) + 0x9e3779b9) >>> 0) / 4294967296);
  const out = [];
  for (let i = 0; i < n; i++) {
    out.push({ x: around[0] + (r() - 0.5) * spread * 2, y: r() * 2, z: around[1] + (r() - 0.5) * spread, color: [1, 0.7, 0.3], intensity: 0.2 + r(), radius: 0.5 + r() * 4, steps: 4 });
  }
  return out;
}
// Count and slots of list `list` of tile t.
const listAt = (res, t, list) => (t * 2 + list) * TILE_ROW;

check('tiles: each light lands in exactly the tiles its reach touches, in both lists', () => {
  const W = 429, H = 242;
  const cam = orthoCamera(W, H, 10, 20);
  const lights = randLights(40, 7, [10, 20]);
  lights.push({ x: 12, y: 6, z: 20, color: [1, 1, 1], intensity: 0.5, radius: 1, steps: 3 });   // too high for floors
  const res = buildTiles(lights, cam, W, H);
  const tx = Math.ceil(W / TILE_PX), ty = Math.ceil(H / TILE_PX);
  assert.equal(res.tilesX, tx); assert.equal(res.tilesY, ty);
  assert.equal(res.tileData.length, tx * ty * 2 * TILE_ROW);
  assert.ok(res.maxPerTile <= TILE_CAP);
  // Map uploaded slots back to input lights by position.
  const slotOf = new Map();
  for (let i = 0; i < res.count; i++) slotOf.set(res.lightData[i * 8] + ',' + res.lightData[i * 8 + 2], i);
  let checkedTiles = 0, inFloor = 0, inSphere = 0;
  for (let li = 0; li < lights.length; li++) {
    const l = lights[li];
    const slot = slotOf.get(Math.fround(l.x) + ',' + Math.fround(l.z));
    for (let list = 0; list < 2; list++) {
      const sc = screenOf(cam, l, W, H, list);
      for (let t = 0; t < tx * ty; t++) {
        const x0 = (t % tx) * TILE_PX, y0 = Math.floor(t / tx) * TILE_PX;
        // Sample the tile densely: does any point of it fall inside the light's screen reach?
        let touched = false;
        for (let yy = 0; sc && yy <= TILE_PX && !touched; yy += 0.25) {
          for (let xx = 0; xx <= TILE_PX && !touched; xx += 0.25) {
            if (inReach(sc, x0 + xx, y0 + yy, 0.999)) touched = true;
          }
        }
        let listed = false;
        const base = listAt(res, t, list), n = res.tileData[base];
        for (let k = 0; k < n; k++) if (res.tileData[base + 1 + k] === slot) listed = true;
        if (touched) assert.ok(listed, `light ${li} missing from tile ${t} list ${list}`);
        if (listed) { if (list) inFloor++; else inSphere++; }
        // A listed tile must at least touch the reach edge (sampling may miss a sliver).
        if (listed && !touched) {
          assert.ok(sc, `light ${li} listed in list ${list} it cannot reach`);
          const qx = Math.max(x0, Math.min(sc.cx, x0 + TILE_PX)), qy = Math.max(y0, Math.min(sc.cy, y0 + TILE_PX));
          const qx2 = Math.max(x0, Math.min(Math.max(sc.cx - sc.hx, Math.min(qx, sc.cx + sc.hx)), x0 + TILE_PX));
          const qy2 = Math.max(y0, Math.min(Math.max(sc.cy - sc.hy, Math.min(qy, sc.cy + sc.hy)), y0 + TILE_PX));
          assert.ok(inReach(sc, qx2, qy2, 1.0001), `light ${li} in untouched tile ${t} list ${list}`);
        }
        checkedTiles++;
      }
    }
  }
  assert.ok(checkedTiles > 1000);
  assert.ok(inFloor > 0 && inSphere > inFloor * 0.5, `floor list ${inFloor}, sphere list ${inSphere}`);
});

check('tiles: the screen reach holds every point the light reaches (sphere; floors with the drop)', () => {
  const W = 429, H = 242;
  const cam = orthoCamera(W, H, 10, 20), m = cam.viewProj;
  let s = 3, worst = [0, 0];
  const r = () => ((s = (s * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff);
  const scr = (p) => [((m[0] * p[0] + m[4] * p[1] + m[8] * p[2] + m[12]) * 0.5 + 0.5) * W, ((m[1] * p[0] + m[5] * p[1] + m[9] * p[2] + m[13]) * 0.5 + 0.5) * H];
  const gap = (sc, q) => {
    const gx = Math.max(0, Math.abs(q[0] - sc.cx) - sc.hx), gy = Math.max(0, Math.abs(q[1] - sc.cy) - sc.hy);
    return (gx / sc.rx) ** 2 + (gy / sc.ry) ** 2;
  };
  for (const l of randLights(20, 5, [10, 20])) {
    const s0 = screenOf(cam, l, W, H, 0), s1 = screenOf(cam, l, W, H, 1);
    for (let k = 0; k < 400; k++) {
      // Sphere: a point on |p - l| = radius (walls, units, high floors).
      let a = r() * 2 - 1, b = r() * 2 - 1, c = r() * 2 - 1;
      const len = Math.hypot(a, b, c) || 1; a /= len; b /= len; c /= len;
      worst[0] = Math.max(worst[0], gap(s0, scr([l.x + a * l.radius, l.y + b * l.radius, l.z + c * l.radius])));
      // Low floor at height h: |(dx, max(|ly - h| - drop, 0), dz)| < radius * POOL_FIT.
      const rf = l.radius * POOL_FIT;
      const h = FLOOR_MIN + r() * (FLOOR_MAX - FLOOR_MIN), dy = Math.max(Math.abs(l.y - h) - POOL_DROP, 0);
      if (dy >= rf) continue;
      assert.ok(s1, 'a light that reaches a floor has a floor reach');
      const rho = Math.sqrt(rf * rf - dy * dy) * 0.9999, t = r() * Math.PI * 2;
      worst[1] = Math.max(worst[1], gap(s1, scr([l.x + Math.cos(t) * rho, h, l.z + Math.sin(t) * rho])));
    }
  }
  assert.ok(worst[0] <= 1.0001, `sphere point outside the tile reach: ${worst[0]}`);
  assert.ok(worst[1] <= 1.0001, `floor point outside the tile reach: ${worst[1]}`);
});

check('tiles: cap 32 per tile keeps the brightest', () => {
  const W = 429, H = 242;
  const cam = orthoCamera(W, H, 0, 0);
  const lights = [];
  for (let i = 0; i < 50; i++) lights.push({ x: 0, y: 0.5, z: 0, color: [1, 1, 1], intensity: (i * 37 % 50) / 10 + 0.05, radius: 0.3, steps: 3 });
  const res = buildTiles(lights, cam, W, H);
  assert.equal(res.maxPerTile, 32);
  const want = lights.map((l) => l.intensity).sort((a, b) => b - a).slice(0, 32);
  let tiles = 0;
  for (let t = 0; t < res.tilesX * res.tilesY; t++) {
    for (let list = 0; list < 2; list++) {
      const base = listAt(res, t, list), n = res.tileData[base];
      if (!n) continue;
      tiles++;
      assert.equal(n, 32);
      // The builder keeps each uploaded light's intensity in `intensity` (slot order).
      const gotI = [];
      for (let k = 0; k < n; k++) gotI.push(res.intensity[res.tileData[base + 1 + k]]);
      gotI.sort((a, b) => b - a);
      for (let k = 0; k < 32; k++) near(gotI[k], want[k], 1e-6, 'brightest kept');
    }
  }
  assert.ok(tiles >= 2);
});

check('tiles: off-screen lights are dropped, maxLights keeps the brightest, builder does not allocate', () => {
  const W = 429, H = 242;
  const cam = orthoCamera(W, H, 0, 0);
  const lights = randLights(300, 3, [0, 0], 12);
  lights.push({ x: 500, y: 0, z: 500, color: [1, 1, 1], intensity: 9, radius: 2, steps: 4 });
  const b = createTileBuilder(64);
  const res = b.build(lights, cam, W, H);
  assert.equal(res.count, 64);
  const kept = Array.from(res.intensity.subarray(0, 64)).sort((a, b2) => b2 - a);
  const onScreen = lights.slice(0, 300).map((l) => l.intensity).sort((a, b2) => b2 - a);
  near(kept[63], onScreen[63], 1e-6, 'brightest 64 kept');
  const ld = res.lightData, td = res.tileData;
  const res2 = b.build(lights, cam, W, H);
  assert.equal(res2.lightData, ld); assert.equal(res2.tileData, td);
  const big = createTileBuilder(256).build(randLights(256, 11, [0, 0], 13), cam, W, H);
  assert.ok(big.count > 200 && big.maxPerTile <= 32);
});

check('tiles: light data packs position, radius, color x intensity and steps', () => {
  const W = 429, H = 242;
  const cam = orthoCamera(W, H, 0, 0);
  const res = buildTiles([{ x: 1, y: 2, z: 3, color: [1, 0.5, 0.25], intensity: 2, radius: 5, steps: 3 }], cam, W, H);
  assert.deepEqual(Array.from(res.lightData.subarray(0, 8)), [1, 2, 3, 5, 2, 1, 0.5, 3]);
});

// ---------- flicker ----------
check('flicker: deterministic per seed, within its amount, different seeds differ', () => {
  const a = [], b = [], c = [];
  for (let i = 0; i < 300; i++) { const t = i / 30; a.push(flicker(17, t, 0.08)); b.push(flicker(17, t, 0.08)); c.push(flicker(18, t, 0.08)); }
  assert.deepEqual(a, b);
  assert.notDeepEqual(a, c);
  for (const v of a) assert.ok(v >= 0.92 - 1e-9 && v <= 1.08 + 1e-9, 'range ' + v);
  const mean = a.reduce((s, v) => s + v, 0) / a.length;
  near(mean, 1, 0.03, 'mean near 1');
  assert.ok(Math.max(...a) - Math.min(...a) > 0.06, 'it moves');
  // Pulse: 4 s period.
  near(pulse(0, 4, 0.3), pulse(4, 4, 0.3), 1e-9, 'period');
  assert.ok(pulse(1, 4, 0.3) > pulse(3, 4, 0.3));
  // lightLevel: fire flickers 6 to 10%, fungus pulses, plain lights stay put.
  const fire = { intensity: 1, flicker: true, seed: 5 };
  for (let i = 0; i < 100; i++) { const v = lightLevel(fire, i * 0.07); assert.ok(v >= 0.9 - 1e-9 && v <= 1.1 + 1e-9); }
  assert.equal(lightLevel({ intensity: 1.5 }, 3), 1.5);
  assert.equal(lightLevel(fire, 2.5), lightLevel({ ...fire }, 2.5));
});

// ---------- ramps ----------
check('ramps: 256 x 32, 3 bands per material, 4 on metal, glass, crystal, water', () => {
  const data = buildRamps();
  assert.equal(RAMP_W, 256); assert.equal(RAMP_H, 32);
  assert.equal(data.length, 256 * 32 * 4);
  for (const name of Object.keys(MATERIALS)) {
    const row = MATERIALS[name];
    const bands = new Set();
    let lastLevel = -1, lastBand = -1;
    for (let x = 0; x < 256; x++) {
      const i = (row * 256 + x) * 4;
      bands.add(data[i + 1]);
      assert.ok(data[i] >= lastLevel, `${name} level rises`);
      assert.ok(data[i + 1] >= lastBand, `${name} band rises`);
      lastLevel = data[i]; lastBand = data[i + 1];
    }
    const want = SHINY.includes(name) ? 4 : 3;
    assert.equal(bands.size, want, `${name} bands`);
  }
  assert.equal(Object.keys(MATERIALS).length, 15);
});

console.log(`\n${passed} passed, ${failed} failed`);
if (failed) process.exitCode = 1;
