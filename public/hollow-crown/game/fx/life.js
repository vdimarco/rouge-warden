// Ambient life (BIBLE 11), package G6: crows, fireflies, frogs, silver fish, moths, rabbits, glow
// beetles and chimney smoke. No gameplay effect. Every critter that has `flee` runs from a unit within
// that many tiles. Critters are a few held pixels each (pen.js), redrawn each frame, with poses that
// step at 8 to 12 frames a second like the units.
//
// createLife({ rng, pen, particles, rules }) -> { update(dt, view, units, sink), flock(x, z, r), count, lights }
//   rules: content LIFE. view = { rect, mood, placeAt(x, z), water(x, z), heightAt(x, z),
//   perches: [{ x, y, z }] (ruins and tower tops), warm: [{ x, y, z }] (warm lights for moths),
//   smokers: [{ x, y, z }] (chimneys, kilns) }. units = { n, xz } (flat x, z pairs) of live units.
import { LIFE } from '../content/weather.js';
import { SPECS } from './specs.js';
import { rgbOf } from './rgb.js';

const MAX = 96, MAX_LIGHTS = 12;
const NONE = () => null, ZERO = () => 0, NO = () => false;
const S_IDLE = 0, S_FLEE = 1;

// Tiny sprites, top row first ('.' empty). Two frames each where they move.
const ART = {
  crow: [['.k.', 'kkk', '.y.'], ['k.k', '.k.', '...']],          // perched, wings up
  crowFly: [['k...k', '.k.k.', '..k..'], ['.....', 'kk.kk', '..k..']],
  frog: [['g.g', 'ggg'], ['...', 'g.g']],
  rabbit: [['w.', 'ww', 'ww'], ['w..', '.ww', 'w.w']],
  fish: [['ss'], ['s.', '.s']],
};
const PAL = { k: '#10131f', y: '#ffd27a', g: '#4f8a48', w: '#bdb6a8', s: '#e8fbff' };
// Sprites compiled once into flat lists (dx, dy, color): no string work a frame (CR-perf R1 finding 8).
function compile(rows) {
  const h = rows.length, w = rows[0].length, ox = Math.floor((w - 1) / 2), out = [];
  for (let r = 0; r < h; r++) for (let c = 0; c < w; c++) { const ch = rows[r][c]; if (ch !== '.') out.push(c - ox, h - 1 - r, PAL_KEYS.indexOf(ch)); }
  return out;
}
const PAL_KEYS = Object.keys(PAL);
// Draw palette (indices): the sprite colors, then the moth, beetle and light colors.
const DRAW_PAL = PAL_KEYS.map((k) => rgbOf(PAL[k]));
const SPR = {};
for (const k of Object.keys(ART)) SPR[k] = ART[k].map(compile);
const I_DARK = PAL_KEYS.indexOf('k'), I_MOTH0 = DRAW_PAL.push(rgbOf('#e8e0d0')) - 1, I_MOTH1 = DRAW_PAL.push(rgbOf('#8d74b8')) - 1;
const BATCH = 1200; // critter pixels a frame at most

export function createLife(opts = {}) {
  const rules = opts.rules || LIFE;
  const rng = opts.rng && opts.rng.float ? opts.rng : { float: (() => { let s = 777; return () => ((s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296); })() };
  let pen = opts.pen || null;
  const ps = opts.particles || null;
  const species = rules.filter((r) => r.species !== 'smoke');
  const smoke = rules.find((r) => r.species === 'smoke');
  // critter pool
  const C = [];
  for (let k = 0; k < MAX; k++) C.push({ under: true, rgb: null, on: false, sp: null, kind: '', x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, t: 0, s: S_IDLE, ph: 0, home: null, ang: 0, rad: 0, gs: -1, gy: 0.5 });
  const lights = [];
  for (let k = 0; k < MAX_LIGHTS; k++) lights.push({ x: 0, y: 0, z: 0, color: [0.85, 1, 0.48], intensity: 0.6, radius: 0.8, steps: 3, flicker: 0, pulse: 0, seed: k, castsPool: true, fx: true });
  const at = [0, 0, 0], up = [0, 1, 0];
  const buf = new Float32Array(BATCH * 5);
  let bn = 0;
  // the light color of a species as a draw palette index
  const lightIdx = (S) => { if (S._li === undefined) S._li = DRAW_PAL.push(rgbOf(S.light)) - 1; return S._li; };
  let smokeAcc = 0, spawnAcc = 1;
  const inView = [];
  const L = {
    count: 0, lights: 0, critters: C,
    setPen(p) { pen = p; },
    // A tower was hit at (x, z): crows within r lift off as a flock.
    flock(x, z, r = 12) {
      for (let i = 0; i < MAX; i++) { const c = C[i]; if (c.on && c.kind === 'crow' && c.s === S_IDLE && (c.x - x) ** 2 + (c.z - z) ** 2 < r * r) flee(c, x, z); }
    },
    update(dt, view, units, sink) {
      if (!view || !view.rect) return;
      const r = view.rect, mood = view.mood || 'day', hAt = view.heightAt || ZERO, water = view.water || NO, placeAt = view.placeAt || NONE;
      // ---- spawn up to each species' count in view, 8 rounds a second (a new view fills in a second or so) ----
      spawnAcc += dt * 6;
      if (spawnAcc >= 1) {
        spawnAcc = 0;
        // the places in view, from 9 sample points: species that live elsewhere are not tried
        inView.length = 0;
        for (let gx = 0; gx < 3; gx++) for (let gz = 0; gz < 3; gz++) {
          const p = placeAt(r[0] + (r[2] - r[0]) * (0.15 + 0.35 * gx), r[1] + (r[3] - r[1]) * (0.15 + 0.35 * gz));
          if (inView.indexOf(p) < 0) inView.push(p);
        }
        const np = inView.length;
        for (let si = 0; si < species.length; si++) {
          const S = species[si];
          if (S.moods.indexOf(mood) < 0) continue;
          let near = S.species === 'moth' || !S.places;
          for (let k = 0; k < np && !near; k++) if (S.places.indexOf(inView[k]) >= 0) near = true;
          if (!near) continue;
          let have = 0;
          for (let k = 0; k < MAX; k++) if (C[k].on && C[k].sp === S) have++;
          let tries = 4;
          while (have < S.count && tries-- > 0) {
            let c = null;
            for (let k = 0; k < MAX; k++) if (!C[k].on) { c = C[k]; break; }
            if (!c) break;
            if (spawn(c, S, r, view, hAt, water, placeAt)) have++;
          }
        }
      }
      // ---- move and draw ----
      let n = 0, ln = 0;
      bn = 0;
      for (let i = 0; i < MAX; i++) { // indexed loops: no iterator objects a frame
        const c = C[i];
        if (!c.on) continue;
        if (c.sp.moods.indexOf(mood) < 0 && c.s === S_IDLE) { c.on = false; continue; }
        if (c.x < r[0] - 4 || c.x > r[2] + 4 || c.z < r[1] - 4 || c.z > r[3] + 4) { c.on = false; continue; }
        c.t += dt;
        // flee from units
        const f = c.sp.flee || 0;
        if (f > 0 && c.s === S_IDLE && units && units.n) {
          for (let u = 0; u < units.n; u++) {
            const dx = c.x - units.xz[u * 2], dz = c.z - units.xz[u * 2 + 1];
            if (dx * dx + dz * dz < f * f) { flee(c, units.xz[u * 2], units.xz[u * 2 + 1]); break; }
          }
        }
        step(c, dt, view, hAt, water);
        if (!c.on) continue;
        n++;
        if (pen) draw(c);
        if (c.sp.light && ln < MAX_LIGHTS && sink && sink.lights && glowing(c)) {
          const o = lights[ln++];
          o.x = c.x; o.y = c.y + 0.2; o.z = c.z; o.color = c.rgb || (c.rgb = rgbOf(c.sp.light));
          sink.lights.push(o);
        }
      }
      L.count = n; L.lights = ln;
      if (pen && bn) pen.batch(buf, bn, DRAW_PAL);
      // ---- chimney smoke ----
      if (smoke && ps && view.smokers && view.smokers.length) {
        smokeAcc += dt * 1.5;
        const k = Math.floor(smokeAcc);
        smokeAcc -= k;
        for (let j = 0; j < k; j++) for (let si = 0; si < view.smokers.length; si++) {
          const s = view.smokers[si];
          if (s.x < r[0] || s.x > r[2] || s.z < r[1] || s.z > r[3]) continue;
          if (!room(1)) break;
          at[0] = s.x; at[1] = s.y; at[2] = s.z;
          ps.emit(SPECS.smokeSquare, 1, at, up);
        }
      }
    },
  };

  function spawn(c, S, r, view, hAt, water, placeAt) {
    let x = 0, z = 0, y = 0, ok = false, home = null;
    const kind = S.species;
    for (let k = 0; k < 6 && !ok; k++) {
      if (kind === 'moth' && view.warm && view.warm.length) {
        home = view.warm[Math.floor(rng.float() * view.warm.length)];
        x = home.x; z = home.z; ok = x >= r[0] && x <= r[2] && z >= r[1] && z <= r[3];
        continue;
      }
      if (kind === 'crow' && view.perches && view.perches.length) {
        home = view.perches[Math.floor(rng.float() * view.perches.length)];
        x = home.x + (rng.float() - 0.5) * 0.6; z = home.z + (rng.float() - 0.5) * 0.4; y = home.y;
        ok = x >= r[0] && x <= r[2] && z >= r[1] && z <= r[3] && S.places.indexOf(placeAt(x, z)) >= 0;
        continue;
      }
      x = r[0] + rng.float() * (r[2] - r[0]); z = r[1] + rng.float() * (r[3] - r[1]);
      if (S.places.indexOf(placeAt(x, z)) < 0) continue;
      const wet = water(x, z);
      if ((kind === 'frog' || kind === 'silver-fish') !== wet) continue;
      ok = true;
    }
    if (!ok || (kind === 'moth' && !home)) return false;
    c.on = true; c.sp = S; c.kind = kind; c.s = S_IDLE; c.t = rng.float() * 3; c.ph = rng.float() * 6.28;
    c.x = x; c.z = z; c.home = home; c.vx = c.vy = c.vz = 0; c.rgb = null;
    c.ang = rng.float() * 6.28; c.rad = 0.5 + rng.float() * 0.6; c.under = true; c.gs = -1;
    const g = hAt(x, z);
    c.y = kind === 'crow' ? (home ? y : g) : kind === 'firefly' ? g + 0.5 + rng.float() : kind === 'moth' ? home.y : g;
    return true;
  }

  function flee(c, fx, fz) {
    c.s = S_FLEE; c.t = 0;
    let dx = c.x - fx, dz = c.z - fz;
    const l = Math.hypot(dx, dz) || 1; dx /= l; dz /= l;
    const sp = c.kind === 'crow' ? 3.5 : c.kind === 'rabbit' ? 5 : 2.5;
    c.vx = dx * sp; c.vz = dz * sp; c.vy = c.kind === 'crow' ? 2.2 : 0;
  }

  // Ground height under a critter, read again 4 times a second (it moves slowly).
  function ground(c, hAt) {
    const s = Math.floor(c.t * 4);
    if (s !== c.gs) { c.gs = s; c.gy = hAt(c.x, c.z); }
    return c.gy;
  }
  function step(c, dt, view, hAt, water) {
    const k = c.kind;
    if (c.s === S_FLEE) {
      c.x += c.vx * dt; c.z += c.vz * dt; c.y += c.vy * dt;
      if (k === 'frog' || k === 'silver-fish') { if (c.t > 0.3) { splash(c); c.on = false; } return; }
      if (k === 'rabbit' || k === 'glow-beetle') c.y = ground(c, hAt) + (k === 'rabbit' ? Math.abs(Math.sin(c.t * 12)) * 0.25 : 0);
      if (c.t > (k === 'crow' ? 3 : 1.6)) c.on = false;
      return;
    }
    if (k === 'firefly') { c.x += Math.sin(c.t * 0.9 + c.ph) * 0.4 * dt; c.z += Math.cos(c.t * 0.7 + c.ph) * 0.4 * dt; c.y += Math.sin(c.t * 1.3 + c.ph) * 0.2 * dt; }
    else if (k === 'moth' && c.home) { c.ang += dt * 3.2; c.x = c.home.x + Math.cos(c.ang) * c.rad; c.z = c.home.z + Math.sin(c.ang) * c.rad * 0.7; c.y = c.home.y + Math.sin(c.ang * 2) * 0.15; }
    else if (k === 'rabbit') { const hop = Math.floor(c.t / 1.4) % 3 === 0; if (hop) { c.x += Math.cos(c.ph) * 1.6 * dt; c.z += Math.sin(c.ph) * 1.6 * dt; } else if (c.t % 1.4 < dt) c.ph += 1.3; c.y = ground(c, hAt) + (hop ? Math.abs(Math.sin(c.t * 10)) * 0.2 : 0); }
    else if (k === 'glow-beetle') { c.x += Math.cos(c.ph) * 0.15 * dt; c.z += Math.sin(c.ph) * 0.15 * dt; if (c.t % 3 < dt) c.ph += 1.1; c.y = ground(c, hAt); }
    else if (k === 'silver-fish') {
      // a jump every 4 s: a 0.6 s arc out of the water and a splash on the way back in
      const j = (c.t + c.ph) % 4;
      const g = ground(c, hAt);
      if (j < 0.6) { c.y = g + Math.sin((j / 0.6) * Math.PI) * 0.7; c.x += 0.9 * dt; c.under = false; }
      else { if (!c.under) splash(c); c.y = g; c.under = true; }
    } else if (k === 'frog') { c.y = ground(c, hAt); }
  }

  function splash(c) { if (ps && room(3)) { at[0] = c.x; at[1] = c.y; at[2] = c.z; ps.emit(SPECS.splash, 3, at, up); } }
  // n more flying particles fit under the ambient ceiling; they also take room from the held pixels
  function room(n) {
    if (opts.budget && opts.budget() < n) return false;
    if (pen && pen.took) pen.took(n);
    return true;
  }
  const glowing = (c) => (c.kind === 'firefly' ? Math.floor(c.t * 2 + c.ph) % 3 !== 0 : true);

  // Queue one billboard pixel (dx, dy texels from a world point) for this frame's batch.
  function put(c, dx, dy, ci, glow) {
    if (bn >= BATCH) return;
    const q = bn * 5; bn++;
    buf[q] = c.x + dx * pen.tw; buf[q + 1] = c.y + dy * pen.tv; buf[q + 2] = c.z; buf[q + 3] = ci; buf[q + 4] = glow;
  }
  function sprite(c, spr, flip) {
    const tw = pen.tw, tv = pen.tv, x = c.x, y = c.y, z = c.z;
    for (let k = 0; k < spr.length && bn < BATCH; k += 3) {
      const q = bn * 5; bn++;
      buf[q] = x + (flip ? -spr[k] : spr[k]) * tw; buf[q + 1] = y + spr[k + 1] * tv; buf[q + 2] = z; buf[q + 3] = spr[k + 2]; buf[q + 4] = 0;
    }
  }
  function draw(c) {
    const k = c.kind, f = Math.floor(c.t * 8) & 1;
    if (k === 'firefly') { if (glowing(c)) put(c, 0, 0, lightIdx(c.sp), 1); return; }
    if (k === 'glow-beetle') { put(c, 0, 0, I_DARK, 0); put(c, 1, 0, lightIdx(c.sp), 1); return; }
    if (k === 'moth') { put(c, 0, 0, f ? I_MOTH0 : I_MOTH1, 0); if (f) put(c, 1, 0, I_MOTH1, 0); return; }
    if (k === 'silver-fish') { if (!c.under) sprite(c, SPR.fish[(c.t + c.ph) % 4 < 0.3 ? 0 : 1], false); return; }
    if (k === 'crow') { sprite(c, c.s === S_FLEE ? SPR.crowFly[f] : SPR.crow[Math.floor(c.t * 0.7 + c.ph) % 5 === 0 ? 1 : 0], c.vx < 0); return; }
    if (k === 'frog') { sprite(c, SPR.frog[c.s === S_FLEE ? 1 : 0], false); return; }
    if (k === 'rabbit') sprite(c, SPR.rabbit[c.s === S_FLEE ? f : Math.floor(c.t / 1.4) % 3 === 0 ? 1 : 0], Math.cos(c.ph) < 0);
  }
  return L;
}
