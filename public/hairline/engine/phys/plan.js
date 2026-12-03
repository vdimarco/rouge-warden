// Plan controller (top down). 8 directions, circle against tiles. No gravity.
// Numbers: docs/DEADCELLS.md section 5. World y grows down.

import { createEvents } from '../core/events.js';

// Round 3 (audit A2): the hero footprint is 20 px wide. The circle radius is 8, so the art overhangs by 2 px a side.
// Speeds and the roll are the round 2 values times 1.4. Frame counts did not change.
export const PLAN = Object.freeze({
  radius: 8, run: 126, accel: 1512, stop: 1890,      // 5 frames to full speed, 4 to stop
  rollFrames: 18, rollDist: 67, iframeFrom: 3, iframeTo: 14, rollCool: 9, hurtFrames: 30,
  maxStep: 2,                                        // px per collision sub step
});

// Roll px per tick. Shape (1 - t^2), scaled so the sum is exactly rollDist.
export function planRollTable(frames = PLAN.rollFrames, dist = PLAN.rollDist) {
  const w = [];
  for (let i = 0; i < frames; i++) { const t = (i + 0.5) / frames; w.push(1 - t * t); }
  const sum = w.reduce((a, b) => a + b, 0);
  return w.map((v) => (dist * v) / sum);
}

// Push a circle out of solid tiles. Returns { x, y, nx, ny } (ny, nx: summed push direction).
// A face that touches another solid tile is skipped, so the circle does not catch on seams.
// out (optional, round 6): an object to fill and return, so a caller in the sim loop makes no garbage.
// Without it a new object is returned, as before.
export function resolveCircle(world, x, y, r, out) {
  const T = world.tileSize;
  let nx = 0, ny = 0;
  for (let iter = 0; iter < 4; iter++) {
    let moved = false;
    const tx0 = Math.floor((x - r) / T), tx1 = Math.floor((x + r) / T);
    const ty0 = Math.floor((y - r) / T), ty1 = Math.floor((y + r) / T);
    for (let ty = ty0; ty <= ty1; ty++) {
      for (let tx = tx0; tx <= tx1; tx++) {
        if (!world.solidAt(tx, ty)) continue;
        const l = tx * T, t = ty * T;
        const qx = Math.min(Math.max(x, l), l + T);
        const qy = Math.min(Math.max(y, t), t + T);
        const dx = x - qx, dy = y - qy;
        const d2 = dx * dx + dy * dy;
        if (d2 >= r * r - 1e-9) continue;
        if (d2 > 1e-12) {
          const sx = Math.sign(dx), sy = Math.sign(dy);
          if (dx === 0) { if (world.solidAt(tx, ty + sy)) continue; }
          else if (dy === 0) { if (world.solidAt(tx + sx, ty)) continue; }
          else if (world.solidAt(tx + sx, ty) || world.solidAt(tx, ty + sy)) continue;
          const d = Math.sqrt(d2), push = r - d;
          x += (dx / d) * push; y += (dy / d) * push;
          nx += dx / d; ny += dy / d;
        } else {
          // Centre is inside the tile: leave by the nearest side.
          const dl = x - l, dr = l + T - x, dtp = y - t, db = t + T - y;
          const m = Math.min(dl, dr, dtp, db);
          if (m === dl) { x = l - r; nx -= 1; }
          else if (m === dr) { x = l + T + r; nx += 1; }
          else if (m === dtp) { y = t - r; ny -= 1; }
          else { y = t + T + r; ny += 1; }
        }
        moved = true;
      }
    }
    if (!moved) break;
  }
  if (!out) return { x, y, nx, ny };
  out.x = x; out.y = y; out.nx = nx; out.ny = ny;
  return out;
}

const RC = { x: 0, y: 0, nx: 0, ny: 0 };   // scratch of the controller's own resolveCircle calls

export function createPlanController(opts = {}) {
  const P = { ...PLAN, ...(opts.params || {}) };
  const ROLL = planRollTable(P.rollFrames, P.rollDist);
  const events = createEvents();
  const state = {
    x: 0, y: 0, vx: 0, vy: 0, facing: 1, facing8: 0, ground: true,
    coyote: 0, jumpBuf: 0, rolling: false, rollT: 0, iframes: false,
    hopsLeft: 0, squash: { x: 1, y: 1 }, dropT: 0, hp: opts.hp ?? 100,
    px: 0, py: 0, hurtT: 0, rollCool: 0, rdx: 1, rdy: 0, hazard: false,
  };
  const ctrl = { state, events, moveMul: 1 };

  ctrl.spawn = (x, y) => {
    state.x = x; state.y = y; state.px = x; state.py = y; state.vx = 0; state.vy = 0;
    state.rolling = false; state.rollT = 0; state.iframes = false; state.hurtT = 0; state.rollCool = 0;
  };
  ctrl.hurt = (amount) => {
    if (state.iframes) return false;
    state.hp -= amount; state.hurtT = P.hurtFrames; state.iframes = true;
    return true;
  };

  ctrl.step = (input, world, dt = 1 / 60) => {
    state.px = state.x; state.py = state.y;
    const ax = input.axis('left', 'right');
    const ay = input.axis('up', 'down');
    const len = Math.hypot(ax, ay);
    const dirx = len ? ax / len : 0, diry = len ? ay / len : 0;

    if (len) {
      state.facing8 = (((Math.round(Math.atan2(ay, ax) / (Math.PI / 4)) % 8) + 8) % 8);
      if (ax) state.facing = Math.sign(ax);
    }
    if (state.rollCool > 0 && !state.rolling) state.rollCool--;
    if (!state.rolling && state.rollCool === 0 && input.buffered('roll')) {
      input.consume('roll');
      state.rolling = true; state.rollT = 0;
      if (len) { state.rdx = dirx; state.rdy = diry; }
      else { const a = (state.facing8 * Math.PI) / 4; state.rdx = Math.cos(a); state.rdy = Math.sin(a); }
      events.emit('roll', { x: state.x, y: state.y });
    }

    let mx, my;
    if (state.rolling) {
      state.rollT++;
      if (state.rollT > P.rollFrames) {
        state.rolling = false; state.rollT = 0; state.rollCool = P.rollCool;
        state.vx = 0; state.vy = 0; mx = 0; my = 0;
      } else {
        const px = ROLL[state.rollT - 1];
        state.vx = state.rdx * px / dt; state.vy = state.rdy * px / dt;
        mx = state.rdx * px; my = state.rdy * px;
      }
    }
    if (!state.rolling && mx === undefined) {
      const sp = P.run * ctrl.moveMul;
      const tx = dirx * sp, ty = diry * sp;
      const a = (len ? P.accel : P.stop) * dt;
      const ex = tx - state.vx, ey = ty - state.vy, d = Math.hypot(ex, ey);
      if (d <= a) { state.vx = tx; state.vy = ty; }
      else { state.vx += (ex / d) * a; state.vy += (ey / d) * a; }
      mx = state.vx * dt; my = state.vy * dt;
    }

    // Move in sub steps of at most maxStep px.
    const steps = Math.max(1, Math.ceil(Math.max(Math.abs(mx), Math.abs(my)) / P.maxStep));
    let x = state.x, y = state.y, pnx = 0, pny = 0;
    for (let i = 0; i < steps; i++) {
      x += mx / steps; y += my / steps;
      const r = resolveCircle(world, x, y, P.radius, RC);
      x = r.x; y = r.y; pnx += r.nx; pny += r.ny;
    }
    state.x = x; state.y = y;
    // Remove the velocity that points into a wall.
    const pl = Math.hypot(pnx, pny);
    if (pl > 1e-9 && !state.rolling) {
      const nx = pnx / pl, ny = pny / pl, vn = state.vx * nx + state.vy * ny;
      if (vn < 0) { state.vx -= vn * nx; state.vy -= vn * ny; }
    }
    if (state.hurtT > 0) state.hurtT--;
    state.iframes = (state.rolling && state.rollT >= P.iframeFrom && state.rollT <= P.iframeTo) || state.hurtT > 0;
    state.hazard = world.hazardHits(Math.floor(x - 1), Math.floor(y - 1), 2, 2);
  };
  return ctrl;
}
