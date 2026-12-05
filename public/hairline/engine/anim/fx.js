// Game feel: hit stop, screen shake (trauma), squash and stretch, and the whip chain.
// Pure code: runs in node. Numbers are from research/physics-animation.md section 13 [PROPOSED].
//
// Hit stop freezes the attacker and the victim for a few ticks. Particles and the camera keep running.
// Shake is a decaying trauma value. Offset = trauma^2 times max px times smooth noise, in whole pixels, never rotated.

import { clamp, lerp } from './math.js';
import { mulberry32 } from '../core/rng.js';
import { createChain } from './secondary.js';

export const HIT_STOP_TICKS = { tiny: 1, light: 3, heavy: 6, kill: 8 };
// One hit adds at most 0.6 (cheat sheet). Two hits close together stack toward 1.
export const TRAUMA = { light: 0.3, heavy: 0.5, kill: 0.6 };

// trigger(kind or ticks). step() is called once per sim tick by the owner of the entities.
// While frozen() is true the attacker and the victim do not advance.
export function createHitStop(ticks = HIT_STOP_TICKS) {
  let left = 0, total = 0, tick = 0;
  const h = {
    trigger(kind) {
      const n = typeof kind === 'number' ? kind : ticks[kind];
      if (n === undefined) throw new Error('hit stop: unknown kind ' + kind);
      if (n > left) { left = n; total = n; }
      return h;
    },
    // Advance one tick. Returns true when this tick is frozen.
    step() { tick++; if (left > 0) { left--; return true; } return false; },
    get frozen() { return left > 0; },
    get remaining() { return left; },
    // Time scale for the owner: 0 while frozen, else 1.
    get scale() { return left > 0 ? 0 : 1; },
    // A 1 px jitter on sprites while frozen. Returns [x, y] in whole px.
    jitter() { return left > 0 && total >= 3 ? [(tick & 1) ? 1 : -1, 0] : [0, 0]; },
    clear() { left = 0; total = 0; },
  };
  return h;
}

// The shake follows smooth value noise (gamedev-cheatsheet.com "screen shake": trauma 0 to 1, each hit adds 0.3 to
// 0.6, offset = max x trauma^2 x smooth noise). A new random number each tick read as jitter. NOISE_HZ: noise cells a
// second, so the picture sways at about that rate. The lattice is seeded, so a run is the same each time.
export const SHAKE_MAX_PX = 6, NOISE_HZ = 12;
export function createTrauma({ decay = 1.5, max = SHAKE_MAX_PX, enabled = true, seed = 7 } = {}) {
  let v = 0, dir = null, time = 0;
  const salt = (mulberry32(seed)() * 4294967296) >>> 0;
  const hashN = (i, ch) => {
    let h = (Math.imul(i, 374761393) + Math.imul(ch, 668265263) + salt) | 0;
    h = Math.imul(h ^ (h >>> 13), 1274126177); h ^= h >>> 16;
    return ((h >>> 0) / 4294967296) * 2 - 1;
  };
  const noise = (x, ch) => { const i = Math.floor(x), f = x - i, u = f * f * (3 - 2 * f); return lerp(hashN(i, ch), hashN(i + 1, ch), u); };
  const t = {
    decay, max, enabled,
    add(amount, direction) {
      const a = typeof amount === 'number' ? amount : TRAUMA[amount];
      if (a === undefined) throw new Error('trauma: unknown kind ' + amount);
      v = clamp(v + a, 0, 1);
      if (direction) { const l = Math.hypot(direction.x, direction.y) || 1; dir = { x: direction.x / l, y: direction.y / l }; }
      return t;
    },
    setEnabled(e) { t.enabled = !!e; },
    step(dt) { v = Math.max(0, v - t.decay * dt); if (v === 0) dir = null; },
    get trauma() { return v; },
    // Offset in whole px for this tick. Call once per tick: each read moves the noise on by one tick.
    get shake() {
      time += 1 / 60;
      if (!t.enabled || v <= 0) return { x: 0, y: 0 };
      const amp = v * v * t.max, nx = noise(time * NOISE_HZ, 1), ny = noise(time * NOISE_HZ, 2);
      let x, y;
      if (dir) {
        // Along the hit direction, with a little sideways sway.
        x = (dir.x * nx - dir.y * ny * 0.35) * amp; y = (dir.y * nx + dir.x * ny * 0.35) * amp;
      } else { x = nx * amp; y = ny * amp; }
      return { x: Math.round(x), y: Math.round(y) };
    },
  };
  return t;
}

// Squash and stretch about the feet. Volume stays near 1 (sx * sy). Returns to 1 in `dur` seconds.
export function createSquash() {
  let sx = 1, sy = 1, t = 0, dur = 0.25, s0x = 1, s0y = 1;
  const s = {
    trigger(x, y, d = 0.25) { s0x = x; s0y = y; sx = x; sy = y; t = 0; dur = d; return s; },
    land() { return s.trigger(1.25, 0.75, 0.25); },
    jump() { return s.trigger(0.75, 1.25, 0.2); },
    step(dt) {
      if (sx === 1 && sy === 1) return s;
      t += dt;
      const u = clamp(t / dur, 0, 1);
      const k = (1 - u) * (1 - u);
      sx = 1 + (s0x - 1) * k; sy = 1 + (s0y - 1) * k;
      if (u >= 1) { sx = 1; sy = 1; }
      return s;
    },
    get x() { return sx; },
    get y() { return sy; },
    get volume() { return sx * sy; },
  };
  return s;
}

// A wire that bends along its length while it swings and snaps straight at the end of the swing.
// Use: each tick, step(dt, root, move). At the end of the swing call snap().
export function createWhip({ n = 8, stick = 3, damp = 0.97, stiff = 0.015 } = {}) {
  const chain = createChain({ n, stick, iters: 6, damp, gravity: 0, stiff });
  let snapT = 0;
  const w = {
    chain, get pts() { return chain.pts; },
    reset(x, y, dx, dy) { chain.reset(x, y, dx, dy); snapT = 0; chain.stiff = stiff; },
    snap(seconds = 4 / 60) { snapT = seconds; },
    step(dt, root, move) {
      if (snapT > 0) { snapT -= dt; chain.stiff = 1; } else chain.stiff = stiff;
      return chain.step(dt, root, move, 0);
    },
    // Largest distance of any point from the straight line root -> tip.
    bend() {
      const p = chain.pts, a = p[0], b = p[p.length - 1];
      const dx = b.x - a.x, dy = b.y - a.y, l = Math.hypot(dx, dy) || 1;
      let m = 0;
      for (const q of p) m = Math.max(m, Math.abs((q.x - a.x) * dy - (q.y - a.y) * dx) / l);
      return m;
    },
  };
  return w;
}
void lerp;
