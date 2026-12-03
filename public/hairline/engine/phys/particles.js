// Particle pool. Typed arrays, no allocation per frame. Oldest slot is reused first.
// Colours are palette hex strings or palette row numbers. Pixels only, no alpha.

import { CONFIG } from '../core/config.js';
import { createRng } from '../core/rng.js';

export function createParticles(max = CONFIG.maxParticles, seed = 1) {
  let rng = createRng(seed);
  const x = new Float32Array(max), y = new Float32Array(max);
  const vx = new Float32Array(max), vy = new Float32Array(max);
  const life = new Float32Array(max), maxLife = new Float32Array(max);
  const size = new Float32Array(max), grav = new Float32Array(max), drag = new Float32Array(max);
  const alive = new Uint8Array(max), flags = new Uint8Array(max);   // 1 shrink, 2 collide
  const col = new Uint16Array(max), zs = new Int16Array(max);
  const colors = [], colorIdx = new Map();
  let head = 0, count = 0;
  const recs = new Array(max);
  for (let i = 0; i < max; i++) {
    recs[i] = {
      type: 'rbox', x: 0, y: 0, w: 1, h: 1, r: 0, rot: 0, palette: 0, ramp: null,
      normalMode: 'flat', bevel: 0, emissive: null, z: 0, mask: 'noshadow',
    };
  }
  function colorId(c) {
    const key = typeof c === 'object' && c ? `${c.color}|${c.k}` : String(c);
    let i = colorIdx.get(key);
    if (i === undefined) { i = colors.length; colors.push(c); colorIdx.set(key, i); }
    return i;
  }

  // o: n, x, y, vx, vy, angle, arc, speed (n or [min,max]), life (n or [min,max]), size, color,
  //    gravity, drag, shrink, collide, z, emissive {color,k}. Returns the number made.
  function emit(o) {
    const n = o.n ?? 1;
    const cid = colorId(o.color ?? '#ffffff');
    const emi = o.emissive ? colorId(o.emissive) : -1;
    const [s0, s1] = Array.isArray(o.speed) ? o.speed : [o.speed ?? 0, o.speed ?? 0];
    const [l0, l1] = Array.isArray(o.life) ? o.life : [o.life ?? 0.5, o.life ?? 0.5];
    const arc = o.arc ?? Math.PI * 2, ang = o.angle ?? 0;
    for (let k = 0; k < n; k++) {
      const i = head; head = (head + 1) % max;
      if (!alive[i]) count++;
      alive[i] = 1;
      const a = ang + (rng.float() - 0.5) * arc;
      const sp = s0 + (s1 - s0) * rng.float();
      x[i] = o.x ?? 0; y[i] = o.y ?? 0;
      vx[i] = (o.vx ?? 0) + Math.cos(a) * sp; vy[i] = (o.vy ?? 0) + Math.sin(a) * sp;
      maxLife[i] = life[i] = l0 + (l1 - l0) * rng.float();
      size[i] = o.size ?? 1; grav[i] = o.gravity ?? 0; drag[i] = o.drag ?? 0;
      flags[i] = (o.shrink ? 1 : 0) | (o.collide ? 2 : 0);
      col[i] = cid; zs[i] = o.z ?? 50;
      emiOf[i] = emi;
    }
    return n;
  }
  const emiOf = new Int16Array(max).fill(-1);

  // Advance one fixed tick. world is optional: particles with collide stop on solid tiles.
  function step(dt, world) {
    for (let i = 0; i < max; i++) {
      if (!alive[i]) continue;
      life[i] -= dt;
      if (life[i] <= 0) { alive[i] = 0; count--; continue; }
      vy[i] += grav[i] * dt;
      if (drag[i]) { const d = 1 - drag[i] * dt; vx[i] *= d; vy[i] *= d; }
      const nx = x[i] + vx[i] * dt, ny = y[i] + vy[i] * dt;
      if (world && (flags[i] & 2)) {
        const T = world.tileSize;
        if (world.solidAt(Math.floor(nx / T), Math.floor(ny / T))) {
          if (!world.solidAt(Math.floor(nx / T), Math.floor(y[i] / T))) { vx[i] *= 0.6; vy[i] *= -0.4; x[i] = nx; }
          else if (!world.solidAt(Math.floor(x[i] / T), Math.floor(ny / T))) { vx[i] *= -0.4; vy[i] *= 0.6; y[i] = ny; }
          else { vx[i] = 0; vy[i] = 0; }
          continue;
        }
      }
      x[i] = nx; y[i] = ny;
    }
  }

  // Fill out[] with ShapeRecords (reused objects). Returns the count.
  function draw(out) {
    out.length = 0;
    for (let i = 0; i < max; i++) {
      if (!alive[i]) continue;
      let s = size[i];
      if (flags[i] & 1) s = Math.round(s * (life[i] / maxLife[i]));
      if (s < 1) continue;
      const r = recs[i];
      r.x = x[i]; r.y = y[i]; r.w = s; r.h = s; r.z = zs[i];
      const c = colors[col[i]];
      r.palette = c;
      r.emissive = emiOf[i] >= 0 ? colors[emiOf[i]] : null;
      out.push(r);
    }
    return out.length;
  }
  function clear() { alive.fill(0); count = 0; head = 0; }
  // Start again from a seed: empty pool, new stream. After this a replay gives the same particles.
  function reseed(s = seed) { clear(); rng = createRng(s); }
  return { max, emit, step, draw, clear, reseed, get count() { return count; } };
}
