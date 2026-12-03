// Springs, Verlet chains, hit stop, shake. Fixed tick only (dt = 1/60).

import { createRng } from '../core/rng.js';
import { approach } from './util.js';

// Damped spring. k = stiffness, zeta = damping ratio. Sub steps keep it stable.
export function createSpring({ k = 200, zeta = 0.6, x = 0, v = 0 } = {}) {
  const c = 2 * zeta * Math.sqrt(k);
  const s = { x, v, k, zeta };
  s.step = (target, dt = 1 / 60) => {
    const n = Math.max(1, Math.ceil((Math.sqrt(k) * dt) / 0.5));
    const h = dt / n;
    for (let i = 0; i < n; i++) {
      s.v += (k * (target - s.x) - c * s.v) * h;
      s.x += s.v * h;
    }
    return s.x;
  };
  s.set = (nx) => { s.x = nx; s.v = 0; };
  return s;
}

// Verlet chain (Jakobsen 2001). Point 0 is the root and follows setRoot().
// The tail defaults follow research/physics-animation.md: stick 3, 6 iterations, damp 0.985.
// The order of work is fixed, so the result is the same on every run.
export function createVerletChain({ n = 10, stick = 3, iters = 6, damp = 0.985, gravity = 540, pinEnd = false } = {}) {
  const x = new Float64Array(n), y = new Float64Array(n);
  const px = new Float64Array(n), py = new Float64Array(n);
  const sx_ = new Float64Array(n), sy_ = new Float64Array(n);   // last position outside solid tiles
  let rootX = 0, rootY = 0, endX = 0, endY = 0, hasEnd = pinEnd;
  const chain = { n, stick, x, y };

  chain.reset = (rx, ry, dx = 0, dy = 1) => {
    rootX = rx; rootY = ry;
    for (let i = 0; i < n; i++) {
      x[i] = px[i] = sx_[i] = rx + dx * stick * i; y[i] = py[i] = sy_[i] = ry + dy * stick * i;
    }
  };
  chain.setRoot = (rx, ry) => { rootX = rx; rootY = ry; };
  chain.setEnd = (ex, ey) => { endX = ex; endY = ey; hasEnd = ex !== null; };

  function pushOut(world, i) {
    const T = world.tileSize;
    const tx = Math.floor(x[i] / T), ty = Math.floor(y[i] / T);
    if (!world.solidAt(tx, ty)) { sx_[i] = x[i]; sy_[i] = y[i]; return; }
    const l = tx * T, t = ty * T;
    // Leave by the side the point came from. If it started inside, leave by the nearest free side.
    const ptx = Math.floor(sx_[i] / T), pty = Math.floor(sy_[i] / T);
    if (ptx !== tx || pty !== ty) {
      const sx = Math.sign(ptx - tx), sy = Math.sign(pty - ty);
      if (sy !== 0 && sx === 0 && !world.solidAt(tx, ty + sy)) { y[i] = sy < 0 ? t - 0.01 : t + T + 0.01; return; }
      if (sx !== 0 && sy === 0 && !world.solidAt(tx + sx, ty)) { x[i] = sx < 0 ? l - 0.01 : l + T + 0.01; return; }
    }
    let best = Infinity, bx = x[i], by = y[i];
    const tryD = (d, nx, ny, free) => { if (free && d < best) { best = d; bx = nx; by = ny; } };
    tryD(x[i] - l, l - 0.01, y[i], !world.solidAt(tx - 1, ty));
    tryD(l + T - x[i], l + T + 0.01, y[i], !world.solidAt(tx + 1, ty));
    tryD(y[i] - t, x[i], t - 0.01, !world.solidAt(tx, ty - 1));
    tryD(t + T - y[i], x[i], t + T + 0.01, !world.solidAt(tx, ty + 1));
    x[i] = bx; y[i] = by;
  }

  // wind: px/s^2 along x. world is optional.
  chain.step = (dt = 1 / 60, world = null, wind = 0) => {
    x[0] = rootX; y[0] = rootY; px[0] = rootX; py[0] = rootY;
    const last = n - 1;
    if (hasEnd) { x[last] = endX; y[last] = endY; px[last] = endX; py[last] = endY; }
    for (let i = 1; i < n; i++) {
      if (hasEnd && i === last) continue;
      const tx = x[i], ty = y[i];
      x[i] += (x[i] - px[i]) * damp + wind * dt * dt;
      y[i] += (y[i] - py[i]) * damp + gravity * dt * dt;
      px[i] = tx; py[i] = ty;
    }
    for (let k = 0; k < iters; k++) {
      for (let i = 0; i < n - 1; i++) {
        const dx = x[i + 1] - x[i], dy = y[i + 1] - y[i];
        const d = Math.hypot(dx, dy) || 1e-9;
        const diff = (d - stick) / d;
        const aFixed = i === 0, bFixed = hasEnd && i + 1 === last;
        const wa = aFixed ? 0 : bFixed ? 1 : 0.5, wb = bFixed ? 0 : aFixed ? 1 : 0.5;
        x[i] += dx * diff * wa; y[i] += dy * diff * wa;
        x[i + 1] -= dx * diff * wb; y[i + 1] -= dy * diff * wb;
      }
      if (world) for (let i = 1; i < n; i++) pushOut(world, i);
      x[0] = rootX; y[0] = rootY;
      if (hasEnd) { x[last] = endX; y[last] = endY; }
    }
  };
  return chain;
}

// Hit stop. kind: 'light' 3, 'heavy' 6, 'kill' 8 frames, or a number.
export const HITSTOP = Object.freeze({ light: 3, heavy: 6, kill: 8 });
export function createHitStop() {
  const h = { left: 0 };
  h.trigger = (kind) => { h.left = Math.max(h.left, typeof kind === 'number' ? kind : HITSTOP[kind] || 0); };
  // Call once per tick. Returns true while the attacker and target must stay frozen.
  h.tick = () => { if (h.left > 0) { h.left--; return true; } return false; };
  Object.defineProperty(h, 'frozen', { get: () => h.left > 0 });
  return h;
}

// Shake: trauma 0.3 light, 0.5 heavy, 0.8 kill. Decay 1.5 per s. Offset is whole px, max 4. Can be off.
export const TRAUMA = Object.freeze({ light: 0.3, heavy: 0.5, kill: 0.8 });
export function createTrauma({ max = 4, decay = 1.5, enabled = true, seed = 7 } = {}) {
  const rng = createRng(seed);
  const t = { value: 0, max, decay, enabled };
  t.add = (a) => { t.value = Math.min(1, t.value + (typeof a === 'string' ? TRAUMA[a] || 0 : a)); };
  t.step = (dt = 1 / 60) => { t.value = approach(t.value, 0, t.decay * dt); };
  t.offset = () => {
    if (!t.enabled || t.value <= 0) return { x: 0, y: 0 };
    const m = t.max * t.value * t.value;
    return { x: Math.round((rng.float() * 2 - 1) * m), y: Math.round((rng.float() * 2 - 1) * m) };
  };
  return t;
}
