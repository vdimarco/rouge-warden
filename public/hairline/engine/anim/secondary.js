// Secondary motion: damped springs and Verlet chains. Pure code: runs in node.
// Verlet chains: Jakobsen, "Advanced Character Physics", GDC 2001.
// Both use a fixed inner step of 1/120 s so the result does not depend on frame time.

export const INNER_DT = 1 / 120;

// Damped spring. k is stiffness, zeta is the damping ratio.
// zeta below 1 overshoots. zeta of 1 or more does not (small tiers use 1 or more).
export function createSpring({ k = 200, zeta = 0.6, x = 0, v = 0 } = {}) {
  const s = {
    k, zeta, x, v, acc: 0,
    reset(nx = 0) { s.x = nx; s.v = 0; s.acc = 0; },
    // Move toward target. Semi-implicit Euler, fixed inner step.
    step(dt, target = 0) {
      s.acc += dt;
      const c = 2 * s.zeta * Math.sqrt(s.k);
      let guard = 0;
      while (s.acc >= INNER_DT && guard++ < 240) {
        s.acc -= INNER_DT;
        const a = -s.k * (s.x - target) - c * s.v;
        s.v += a * INNER_DT;
        s.x += s.v * INNER_DT;
      }
      return s.x;
    },
  };
  return s;
}

// Verlet chain in a plane (x,y) with optional z. Point 0 is pinned to the root.
// stiff pulls each point toward its rest place on the root frame (0..1 per inner step).
export function createChain({ n = 4, stick = 1, iters = 4, damp = 0.985, gravity = 0, stiff = 0.1, inertia = 0.15, zeta = 0.5 } = {}) {
  const pts = [];
  for (let i = 0; i < n; i++) pts.push({ x: 0, y: 0, px: 0, py: 0 });
  const c = {
    n, stick, iters, damp, gravity, stiff, inertia, zeta, pts, acc: 0, lowQuality: false,
    // Lay the chain straight from (x,y) along unit (dx,dy).
    reset(x, y, dx, dy) {
      for (let i = 0; i < n; i++) {
        const p = pts[i];
        p.x = p.px = x + dx * stick * i;
        p.y = p.py = y + dy * stick * i;
      }
      c.acc = 0;
    },
    // root = {x,y,dx,dy}: pin place and rest direction. move = {x,y}: how far the whole body moved
    // this frame (rig units). A fraction (inertia) of it is left behind, so the chain trails the body.
    // A full lag would be wrong: a 1 px stick on a body that moves 2 px a frame would snap. g = gravity in units/s^2, y up is negative.
    step(dt, root, move, g = 0) {
      // Body motion first: shift all points except the root by -move. Same for old places.
      if (move) {
        for (let i = 1; i < n; i++) { pts[i].x -= move.x * c.inertia; pts[i].y -= move.y * c.inertia; pts[i].px -= move.x * c.inertia; pts[i].py -= move.y * c.inertia; }
      }
      c.acc += dt;
      const it = c.lowQuality ? 1 : c.iters;
      let guard = 0;
      const dts = INNER_DT;
      const damp2 = Math.pow(c.damp, 60 * dts); // damp is per 1/60 s
      while (c.acc >= dts && guard++ < 240) {
        c.acc -= dts;
        pts[0].x = pts[0].px = root.x; pts[0].y = pts[0].py = root.y;
        for (let i = 1; i < n; i++) {
          const p = pts[i];
          // Velocity loses a share to the rest spring's damper (ratio zeta), so it does not ring.
          const keep = damp2 * Math.max(0, 1 - 2 * c.zeta * Math.sqrt(c.stiff));
          const vx = (p.x - p.px) * keep, vy = (p.y - p.py) * keep;
          p.px = p.x; p.py = p.y;
          // Soft pull to the rest shape (gives the standing antenna its shape).
          const rx = root.x + root.dx * c.stick * i, ry = root.y + root.dy * c.stick * i;
          p.x += vx + (rx - p.x) * c.stiff; p.y += vy + (ry - p.y) * c.stiff + g * c.gravity * dts * dts;
        }
        for (let k = 0; k < it; k++) {
          for (let i = 0; i < n - 1; i++) {
            const a = pts[i], b = pts[i + 1];
            const dx = b.x - a.x, dy = b.y - a.y;
            const d = Math.hypot(dx, dy) || 1e-9;
            const diff = (d - c.stick) / d;
            if (i === 0) { b.x -= dx * diff; b.y -= dy * diff; } else {
              a.x += dx * diff * 0.5; a.y += dy * diff * 0.5; b.x -= dx * diff * 0.5; b.y -= dy * diff * 0.5;
            }
          }
        }
      }
      return pts;
    },
  };
  c.reset(0, 0, 0, 1);
  return c;
}
