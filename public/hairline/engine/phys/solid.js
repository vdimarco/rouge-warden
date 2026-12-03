// Solid controller (tier C, 3D). Axis aligned boxes, exact axis sweeps, two sub steps per tick (1/120 s).
// World y grows DOWN, so "up" is -y. The surface normal n is always one of the six axes.
// The hero is pulled toward the surface it stands on. A walkable wall turns the pull toward it.

import { createEvents } from '../core/events.js';
import { planRollTable } from './plan.js';

// Round 3 (audit A2): the tier C hero is 10 nm wide. At 0.4167 nm per px that is 24 px, so the box is a 24 px cube.
// A cube keeps the same size on a floor and on a fin wall. Speeds, pull, jump and roll are round 2 times 1.4.
export const SOLID = Object.freeze({
  half: [12, 12, 12], run: 126, accel: 1512, stop: 1890,
  pull: 1890, maxFall: 336, jump: 252, airGrace: 12,   // airGrace in sub steps before the pull goes back to the floor
  rollFrames: 18, rollDist: 67, iframeFrom: 3, iframeTo: 14, rollCool: 9, hurtFrames: 30,
  sub: 2, eps: 1e-6,
});
const UP = [0, -1, 0];

// Solid world: boxes { x, y, z, w, h, d, walk } (min corner and size). walk:true lets a hero walk on its faces.
export function createSolidWorld(room) {
  const src = Array.isArray(room) ? room : room.boxes || [];
  const boxes = src.map((b) => ({
    min: [b.x, b.y, b.z], max: [b.x + b.w, b.y + b.h, b.z + b.d], walk: !!b.walk,
  }));
  const EPS = 1e-6;
  // Move a body (centre p, half h) along axis a by d. Returns { moved, hit } where hit is the box or null.
  function sweepAxis(p, half, a, d) {
    if (d === 0) return { moved: 0, hit: null };
    const o1 = (a + 1) % 3, o2 = (a + 2) % 3;
    let allowed = Math.abs(d), hit = null;
    const s = Math.sign(d);
    for (const b of boxes) {
      if (p[o1] + half[o1] <= b.min[o1] + EPS || p[o1] - half[o1] >= b.max[o1] - EPS) continue;
      if (p[o2] + half[o2] <= b.min[o2] + EPS || p[o2] - half[o2] >= b.max[o2] - EPS) continue;
      const gap = s > 0 ? b.min[a] - (p[a] + half[a]) : (p[a] - half[a]) - b.max[a];
      if (gap < -EPS) continue;                    // already past this box
      if (gap < allowed) { allowed = Math.max(gap, 0); hit = b; }
    }
    return { moved: s * allowed, hit };
  }
  // Lift a body out of any box it overlaps, along axis a in direction s (1 or -1). Returns the distance moved.
  function liftOut(p, half, a, s) {
    const o1 = (a + 1) % 3, o2 = (a + 2) % 3;
    let moved = 0;
    for (let pass = 0; pass < 8; pass++) {
      let push = 0;
      for (const b of boxes) {
        if (p[o1] + half[o1] <= b.min[o1] + EPS || p[o1] - half[o1] >= b.max[o1] - EPS) continue;
        if (p[o2] + half[o2] <= b.min[o2] + EPS || p[o2] - half[o2] >= b.max[o2] - EPS) continue;
        if (p[a] + half[a] <= b.min[a] + EPS || p[a] - half[a] >= b.max[a] - EPS) continue;
        const d = s > 0 ? b.max[a] - (p[a] - half[a]) : (p[a] + half[a]) - b.min[a];
        if (d > push) push = d;
      }
      if (push === 0) break;
      p[a] += s * push; moved += push;
    }
    return moved;
  }
  return { boxes, sweepAxis, liftOut };
}

export function createSolidController(opts = {}) {
  const P = { ...SOLID, ...(opts.params || {}) };
  const ROLL = planRollTable(P.rollFrames, P.rollDist);
  const events = createEvents();
  const state = {
    x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, facing: 1, yawMove: 0, ground: false,
    n: [0, -1, 0], coyote: 0, jumpBuf: 0, rolling: false, rollT: 0, iframes: false,
    hopsLeft: 0, squash: { x: 1, y: 1 }, dropT: 0, hp: opts.hp ?? 100,
    px: 0, py: 0, pz: 0, hurtT: 0, rollCool: 0, airT: 0, rdir: [0, 0, 0],
  };
  const half = [P.half[0], P.half[1], P.half[2]];
  const ctrl = { state, events, moveMul: 1, yaw: 0, half };
  const p = [0, 0, 0], v = [0, 0, 0];
  let fresh = false;
  const sync = () => { state.x = p[0]; state.y = p[1]; state.z = p[2]; state.vx = v[0]; state.vy = v[1]; state.vz = v[2]; };

  ctrl.setYaw = (yaw) => { ctrl.yaw = yaw; };
  ctrl.spawn = (x, y, z = 0) => {
    p[0] = x; p[1] = y; p[2] = z; v[0] = v[1] = v[2] = 0;
    state.n = [0, -1, 0]; state.rolling = false; state.rollT = 0; state.airT = 0;
    state.px = x; state.py = y; state.pz = z; sync();
    fresh = true;
  };
  ctrl.hurt = (amount) => {
    if (state.iframes) return false;
    state.hp -= amount; state.hurtT = P.hurtFrames; state.iframes = true;
    return true;
  };

  // Tangent frame for normal n and camera yaw: forward and right vectors in the surface plane.
  function frame(n, yaw) {
    let f = [Math.sin(yaw), 0, -Math.cos(yaw)];
    const dot = f[0] * n[0] + f[1] * n[1] + f[2] * n[2];
    f = [f[0] - n[0] * dot, f[1] - n[1] * dot, f[2] - n[2] * dot];
    let l = Math.hypot(f[0], f[1], f[2]);
    if (l < 0.5) {                            // the view looks straight at the surface: forward is world up
      const du = UP[0] * n[0] + UP[1] * n[1] + UP[2] * n[2];
      f = [UP[0] - n[0] * du, UP[1] - n[1] * du, UP[2] - n[2] * du];
      l = Math.hypot(f[0], f[1], f[2]);
    }
    f = [f[0] / l, f[1] / l, f[2] / l];
    // right = n x f
    const r = [n[1] * f[2] - n[2] * f[1], n[2] * f[0] - n[0] * f[2], n[0] * f[1] - n[1] * f[0]];
    return { f, r };
  }
  const axisOf = (n) => (n[0] !== 0 ? 0 : n[1] !== 0 ? 1 : 2);

  ctrl.step = (input, world, dt = 1 / 60) => {
    // First tick after a spawn: a spawn point inside the floor is lifted onto it (a room may still use an old height).
    if (fresh) {
      fresh = false;
      if (world.liftOut && world.liftOut(p, half, 1, -1) > 0) sync();
    }
    state.px = state.x; state.py = state.y; state.pz = state.z;
    const ix = input.axis('left', 'right'), iy = input.axis('down', 'up');
    if (input.pressed('jump')) state.jumpBuf = 6;
    if (state.rollCool > 0 && !state.rolling) state.rollCool--;

    const sdt = dt / P.sub;
    for (let s = 0; s < P.sub; s++) {
      const n = state.n;
      const { f, r } = frame(n, ctrl.yaw);
      let wx = f[0] * iy + r[0] * ix, wy = f[1] * iy + r[1] * ix, wz = f[2] * iy + r[2] * ix;
      const wl = Math.hypot(wx, wy, wz);
      if (wl > 1) { wx /= wl; wy /= wl; wz /= wl; }
      const hasInput = wl > 1e-6;
      if (hasInput) state.yawMove = Math.atan2(wx, -wz);

      // Roll starts once per tick on the first sub step.
      if (s === 0) {
        if (!state.rolling && state.rollCool === 0 && state.ground && input.buffered('roll')) {
          input.consume('roll');
          state.rolling = true; state.rollT = 0;
          const d = hasInput ? [wx / wl, wy / wl, wz / wl] : (state.rdir[0] || state.rdir[1] || state.rdir[2] ? state.rdir : f);
          state.rdir = [d[0], d[1], d[2]];
          events.emit('roll', { x: p[0], y: p[1], z: p[2] });
        }
        if (state.rolling) {
          state.rollT++;
          if (state.rollT > P.rollFrames) { state.rolling = false; state.rollT = 0; state.rollCool = P.rollCool; }
        }
      }

      const ai = axisOf(n), ns = n[ai];
      let vn = v[ai] * ns;                                  // speed along the normal
      // Tangent velocity.
      const vt = [v[0], v[1], v[2]];
      vt[ai] = 0;
      if (state.rolling && state.rollT <= P.rollFrames) {
        const sp = ROLL[state.rollT - 1] * 60;
        vt[0] = state.rdir[0] * sp; vt[1] = state.rdir[1] * sp; vt[2] = state.rdir[2] * sp; vt[ai] = 0;
      } else {
        const sp = P.run * ctrl.moveMul;
        const tx = wx * sp, ty = wy * sp, tz = wz * sp;
        const a = (hasInput ? P.accel : P.stop) * sdt;
        const ex = tx - vt[0], ey = ty - vt[1], ez = tz - vt[2], d = Math.hypot(ex, ey, ez);
        if (d <= a) { vt[0] = tx; vt[1] = ty; vt[2] = tz; }
        else { vt[0] += (ex / d) * a; vt[1] += (ey / d) * a; vt[2] += (ez / d) * a; }
        vt[ai] = 0;
      }
      // Normal velocity: pull toward the surface, jump away from it.
      if (state.ground && vn <= 0) vn = 0;
      else vn = Math.max(vn - P.pull * sdt, -P.maxFall);
      if (s === 0 && state.jumpBuf > 0 && state.ground && !state.rolling) {
        input.consume('jump'); state.jumpBuf = 0; vn = P.jump; state.ground = false;
        events.emit('jump', { x: p[0], y: p[1], z: p[2] });
      }
      v[0] = vt[0]; v[1] = vt[1]; v[2] = vt[2];
      v[ai] = vn * ns;

      // Move one axis at a time. Collect the contact normals.
      const hits = [];
      for (let a = 0; a < 3; a++) {
        const d = v[a] * sdt;
        const res = world.sweepAxis(p, half, a, d);
        p[a] += res.moved;
        if (res.hit && Math.abs(res.moved) < Math.abs(d)) {
          const nn = [0, 0, 0]; nn[a] = -Math.sign(d);
          hits.push({ n: nn, box: res.hit, a });
          v[a] = 0;
        }
      }

      // Surface switch. A wall you push into turns the pull toward it. The floor always works.
      for (const h of hits) {
        const dotn = h.n[0] * n[0] + h.n[1] * n[1] + h.n[2] * n[2];
        if (Math.abs(dotn) > 0.1) continue;
        const into = -(h.n[0] * wx + h.n[1] * wy + h.n[2] * wz);
        const isFloor = h.n[1] === -1;
        if (into > 0.3 && (isFloor || h.box.walk)) {
          const old = state.n;
          state.n = h.n;
          events.emit('surface', { from: old, to: h.n });
          break;
        }
      }

      // Ground test: is there a box right under the feet (along -n)?
      const n2 = state.n, a2 = axisOf(n2), s2 = n2[a2];
      const probe = world.sweepAxis(p, half, a2, -s2 * 0.05);
      const wasGround = state.ground;
      state.ground = !!probe.hit && v[a2] * s2 <= 0;
      if (state.ground) { state.airT = 0; if (!wasGround) events.emit('land', { n: n2 }); }
      else {
        state.airT++;
        if (state.airT > P.airGrace && (state.n[1] !== -1)) state.n = [0, -1, 0];
      }
    }

    state.hopsLeft = 0;
    if (state.jumpBuf > 0) state.jumpBuf--;
    if (state.hurtT > 0) state.hurtT--;
    state.iframes = (state.rolling && state.rollT >= P.iframeFrom && state.rollT <= P.iframeTo) || state.hurtT > 0;
    const sq = state.squash;
    sq.x += (1 - sq.x) * Math.min(1, 4 * dt); sq.y += (1 - sq.y) * Math.min(1, 4 * dt);
    sync();
  };
  return ctrl;
}
