// Procedural layers on top of the clips (research/engine.md 12.3). Render time only, never the sim.
// spring: damped spring for lean, recoil and look lag.
// createFootPlanter: foot planting (Johansen, "Automated Semi-Procedural Animation for Character
//   Locomotion", 2009): while a foot is in stance its point is locked in the world and the leg is solved
//   by two-bone IK; after lift-off the lock blends out.
// createChain: verlet strip (wings, antennae, coats, robe, moss, tails, banners), T. Jakobsen,
//   "Advanced Character Physics" (GDC 2001).
// createRagdoll: 6 verlet points with stiff links for the last fall of a death.
import { twoBone } from './ik.js';

export function spring(k = 120, d = 14) {
  const s = {
    x: 0, v: 0, target: 0,
    kick(v) { s.v += v; },
    update(dt) {
      // semi-implicit Euler, sub-stepped so large frames stay stable
      const n = Math.max(1, Math.ceil(dt / 0.01)), h = dt / n;
      for (let i = 0; i < n; i++) { s.v += (k * (s.target - s.x) - d * s.v) * h; s.x += s.v * h; }
      return s.x;
    },
  };
  return s;
}

// legs: [{ upper, lower, end }] joint indices (e.g. thighL, shinL, footL).
// place: { x, z, yaw, scale } maps model space to the world: world = pos + Ry(yaw) * (scale * p).
// update(dt, place, drive?):
//   without drive: a foot counts as planted while its keyed height is under its contact height
//     (setContact, from the animator's study of the playing clip; else the rest height + eps).
//   with drive (the animator's gait, one entry per leg): planted while drive.stance. At touchdown the
//     foot is locked in the world where the gait puts it (hip + dir * (half - 2 * half * u)); in swing it
//     moves from its lift-off point to the next footfall (hip + dir * half) on a smoothstep path with a
//     sine lift. Footfall after Raibert ("Legged Robots That Balance", 1986).
// When a planted leg cannot reach, the hips drop (at most maxDrop of the rest height).
// update(dt, place, drive, step): with drive, the swing foot target moves only when step is true (pose-step
//   frames) and is held in model space between steps, like the rest of the held pose. The swing path runs
//   in the world from the lift-off point to the footfall predicted at touchdown, so the foot leaves and
//   lands with zero speed; the lift rises fast (sqrt of a sine). While the swing foot is still under
//   0.6 low-res px high it stays where it lifted off (the low part of the swing counts as stance).
// handover(time): on a clip change each foot blends from where it is (in the world) to the new clip's
//   target over `time`, instead of jumping.
export function createFootPlanter(rig, legs, opts = {}) {
  const eps = opts.eps ?? 0.03 * rig.height, blend = opts.blend ?? 0.1, maxDrop = opts.maxDrop ?? 0.15;
  const pxPerTile = opts.pxPerTile ?? 14, lowPx = opts.lowPx ?? 0.6;
  const P = new Float32Array(3), Q = new Float32Array(3), M = new Float32Array(3), Hp = new Float32Array(3);
  const state = legs.map((l) => {
    const r = rig.rest, u = l.upper * 12, m = l.lower * 12, e = l.end * 12;
    const reach = Math.hypot(r[m + 3] - r[u + 3], r[m + 7] - r[u + 7], r[m + 11] - r[u + 11]) +
      Math.hypot(r[e + 3] - r[m + 3], r[e + 7] - r[m + 7], r[e + 11] - r[m + 11]);
    return { ...l, ground: r[e + 7], reach, planted: false, wx: 0, wz: 0, offX: 0, offZ: 0, fade: 0, keyX: 0, keyY: 0, keyZ: 0,
      tx: 0, ty: 0, tz: 0, started: false, swing: 0, hx: 0, hy: 0, hz: 0,
      hoX: 0, hoY: 0, hoZ: 0, lastX: 0, lastY: 0, lastZ: 0 };
  });
  let drop = 0, riseDt = 0, ho = 0, hoT = 0, hoW = 0, seen = false;
  const last = { x: 0, z: 0, yaw: 0, scale: 1 };
  const planter = {
    legs: state, enabled: true, maxDrop,
    get drop() { return drop; },
    // Contact heights per leg for the playing clip (animator footStudy); else the rest height + eps.
    setContact(info) { for (let i = 0; i < state.length; i++) { const s = state[i]; s.contact = info && info[i] ? info[i].contact : s.ground + eps; } },
    reset() { for (const s of state) { s.planted = false; s.fade = 0; s.started = false; s.swing = 0; } drop = 0; ho = 0; seen = false; },
    handover(time) {
      if (!seen) { planter.reset(); return; }
      for (const s of state) {
        toWorld(last, s.lastX, s.lastZ, Q); s.hoX = Q[0]; s.hoZ = Q[1]; s.hoY = s.lastY;
        s.planted = false; s.fade = 0; s.started = false; s.swing = 0;
      }
      ho = time; hoT = 0; hoW = 0;
    },
    update(dt, place, drive = null, step = true) {
      if (!planter.enabled) return;
      rig.fk();
      for (const s of state) {
        rig.jointPos(s.end, P);
        s.keyX = P[0]; s.keyY = P[1]; s.keyZ = P[2];
      }
      if (drive) stepDriven(place, drive, step);
      else stepKeyed(dt, place);
      if (ho > 0) { // blend from the old feet (fixed in the world) to the new targets
        hoT += dt;
        const u = Math.min(1, hoT / ho);
        if (step || u >= 1) hoW = u * u * (3 - 2 * u); // the blend moves on pose steps too
        const w = hoW;
        for (const s of state) {
          toModel(place, s.hoX, s.hoZ, Q);
          s.tx = Q[0] + (s.tx - Q[0]) * w; s.tz = Q[1] + (s.tz - Q[1]) * w; s.ty = s.hoY + (s.ty - s.hoY) * w;
          if (u < 1) { s.planted = false; s.started = false; s.swing = 0; }
        }
        if (u >= 1) ho = 0;
      }
      // lower the hips when a planted leg cannot reach (smoothed, capped)
      let need = 0;
      for (const s of state) {
        if (!s.planted) continue;
        rig.jointPos(s.upper, Hp);
        const ex = s.tx - Hp[0], ey = s.ty - Hp[1], ez = s.tz - Hp[2], d = Math.sqrt(ex * ex + ey * ey + ez * ez) - 0.98 * s.reach;
        if (d > need) need = d;
      }
      need = Math.min(need, maxDrop * rig.height);
      // drop at once when a leg needs it (a lag is slide), rise back smoothly; frame-rate independent
      // (critic R0a motion 10: the old dt * 60 blend lagged at 144 fps)
      // a held swing foot waits for the pose step before the hips rise, so it does not bob (critic R0a motion 8)
      let held = false;
      if (drive && !step) for (const s of state) if (!s.planted && s.swing === 2) held = true;
      riseDt += dt;
      if (need >= drop) { drop = need; riseDt = 0; }
      else if (!held) { drop += (need - drop) * (1 - Math.exp(-30 * riseDt)); riseDt = 0; }
      if (drop > 1e-5) { // every joint hangs from the root: move the fresh matrices down instead of a new FK
        rig.rootPos[1] -= drop;
        const W = rig.world;
        for (let j = 0; j < rig.count; j++) W[j * 12 + 7] -= drop;
      }
      for (const s of state) {
        if (!drive && !s.planted && s.fade <= 0 && drop <= 1e-5 && ho <= 0) continue;
        M[0] = s.tx; M[1] = s.ty; M[2] = s.tz;
        rig.jointPos(s.lower, Q); // keep the keyed knee side as the pole
        Q[2] += 0.05 * rig.height;
        twoBone(rig, s.upper, s.lower, s.end, M, Q, true);
      }
      for (const s of state) { rig.jointPos(s.end, P); s.lastX = P[0]; s.lastY = P[1]; s.lastZ = P[2]; }
      last.x = place.x; last.z = place.z; last.yaw = place.yaw || 0; last.scale = place.scale || 1; seen = true;
    },
  };

  // touch down and lift off on the keyed height
  function stepKeyed(dt, place) {
    for (const s of state) {
      s.started = false;
      const down = s.keyY <= (s.contact ?? s.ground + eps);
      if (down && !s.planted) { toWorld(place, s.keyX, s.keyZ, Q); s.wx = Q[0]; s.wz = Q[1]; s.planted = true; }
      else if (!down && s.planted) {
        toModel(place, s.wx, s.wz, Q);
        s.offX = Q[0] - s.keyX; s.offZ = Q[1] - s.keyZ; s.fade = blend; s.planted = false;
      }
      s.ty = s.keyY;
      if (s.planted) { toModel(place, s.wx, s.wz, Q); s.tx = Q[0]; s.tz = Q[1]; }
      else {
        s.fade = Math.max(0, s.fade - dt);
        const k = blend > 0 ? s.fade / blend : 0;
        s.tx = s.keyX + s.offX * k; s.tz = s.keyZ + s.offZ * k;
      }
    }
  }

  // stance and swing from the animator's gait
  const L = new Float32Array(2), F = new Float32Array(2);
  function stepDriven(place, drive, step) {
    const k = place.scale || 1, c = Math.cos(place.yaw || 0), sn = Math.sin(place.yaw || 0);
    const lowY = lowPx / (pxPerTile * k);
    for (let i = 0; i < state.length; i++) {
      const s = state[i], d = drive[i];
      rig.jointPos(s.upper, Hp);
      const bx = Hp[0] + d.side, bz = Hp[2];
      if (d.stance) {
        if (!s.planted) { // touchdown
          if (s.swing === 1) { Q[0] = s.wx; Q[1] = s.wz; } // never left the ground
          else { const a = d.half * (1 - 2 * d.u); toWorld(place, bx + d.dirX * a, bz + d.dirZ * a, Q); }
          s.wx = Q[0]; s.wz = Q[1]; s.planted = true; s.swing = 0;
        }
        toModel(place, s.wx, s.wz, Q); s.tx = Q[0]; s.tz = Q[1]; s.ty = d.ground;
      } else {
        if (s.planted || !s.started) { // lift-off (or the first frame mid-swing): start on the ground
          if (!s.planted) toWorld(place, bx - d.dirX * d.half, bz - d.dirZ * d.half, Q), s.wx = Q[0], s.wz = Q[1];
          s.planted = false; s.swing = 1;
        }
        if (step || s.swing === 0) {
          // footfall at touchdown in the world: the hip's footfall point now, plus the body's travel until then
          const left = (1 - d.u) * (1 - d.beta) / Math.max(1e-3, d.f);
          toWorld(place, bx + d.dirX * d.half, bz + d.dirZ * d.half, F);
          F[0] += (c * d.vx + sn * d.vz) * k * left; F[1] += (-sn * d.vx + c * d.vz) * k * left;
          const w = d.u * d.u * (3 - 2 * d.u);
          const lift = Math.max(d.lift, 0.04 * rig.height), h = lift * Math.sqrt(Math.max(0, Math.sin(Math.PI * d.u)));
          if (h < lowY && d.u < 0.5) s.swing = 1; // still low: stays where it lifted off
          else {
            L[0] = s.wx + (F[0] - s.wx) * w; L[1] = s.wz + (F[1] - s.wz) * w;
            toModel(place, L[0], L[1], Q); s.hx = Q[0]; s.hz = Q[1]; s.hy = d.ground + h; s.swing = 2;
            // keep the held target inside reach, so a later hip drop does not drag the foot (critic R0a motion 8)
            const ex = s.hx - Hp[0], ey = s.hy - Hp[1], ez = s.hz - Hp[2], e = Math.sqrt(ex * ex + ey * ey + ez * ez), r = 0.98 * s.reach;
            if (e > r) { s.hx = Hp[0] + ex * r / e; s.hy = Hp[1] + ey * r / e; s.hz = Hp[2] + ez * r / e; }
          }
        }
        if (s.swing === 1) { toModel(place, s.wx, s.wz, Q); s.tx = Q[0]; s.tz = Q[1]; s.ty = d.ground; }
        else { s.tx = s.hx; s.tz = s.hz; s.ty = s.hy; }
      }
      s.started = true;
      s.fade = 0;
    }
  }
  return planter;
}

const SIN = Math.sin, COS = Math.cos;
// model (x, z) -> world (x, z) into out[0], out[1]
export function toWorld(place, x, z, out) {
  const c = COS(place.yaw || 0), s = SIN(place.yaw || 0), k = place.scale || 1;
  out[0] = place.x + (c * x + s * z) * k; out[1] = place.z + (-s * x + c * z) * k; return out;
}
export function toModel(place, wx, wz, out) {
  const c = COS(place.yaw || 0), s = SIN(place.yaw || 0), k = place.scale || 1;
  const x = (wx - place.x) / k, z = (wz - place.z) / k;
  out[0] = c * x - s * z; out[1] = s * x + c * z; return out;
}

// Verlet strip of n points hanging from an anchor. update(dt, anchor[3], rest[3] direction).
// damping and stiffness are per 1/60 s step.
export function createChain(n, segLen, opts = {}) {
  const g = opts.gravity ?? -9.8, damp = opts.damping ?? 0.9, stiff = opts.stiffness ?? 0.2, iters = opts.iters ?? 4;
  const p = new Float32Array(n * 3), o = new Float32Array(n * 3);
  const H = 1 / 60, A0 = new Float32Array(3), AN = new Float32Array(3), prevA = new Float32Array(3);
  let acc = 0, R = [0, -1, 0];
  // one 1/60 s verlet step with the anchor at a
  function sub(a) {
    for (let i = 1; i < n; i++) {
      for (let k = 0; k < 3; k++) {
        const c = p[i * 3 + k], v = (c - o[i * 3 + k]) * damp;
        o[i * 3 + k] = c;
        // pull toward the rest shape, plus gravity
        const goal = a[k] + R[k] * segLen * i;
        p[i * 3 + k] = c + v + (goal - c) * stiff + (k === 1 ? g * H * H : 0);
      }
    }
    for (let k = 0; k < 3; k++) p[k] = o[k] = a[k];
    for (let it = 0; it < iters; it++) {
      for (let i = 1; i < n; i++) {
        const a3 = (i - 1) * 3, b = i * 3;
        const dx = p[b] - p[a3], dy = p[b + 1] - p[a3 + 1], dz = p[b + 2] - p[a3 + 2];
        const d = Math.hypot(dx, dy, dz) || 1e-9, k = (d - segLen) / d;
        const wa = i === 1 ? 0 : 0.5, wb = i === 1 ? 1 : 0.5;
        p[a3] += dx * k * wa; p[a3 + 1] += dy * k * wa; p[a3 + 2] += dz * k * wa;
        p[b] -= dx * k * wb; p[b + 1] -= dy * k * wb; p[b + 2] -= dz * k * wb;
      }
    }
  }
  const chain = {
    points: p, inited: false,
    update(dt, anchor, rest = [0, -1, 0]) {
      R = rest;
      if (!chain.inited) {
        for (let i = 0; i < n; i++) for (let k = 0; k < 3; k++) p[i * 3 + k] = o[i * 3 + k] = anchor[k] + rest[k] * segLen * i;
        for (let k = 0; k < 3; k++) prevA[k] = anchor[k];
        chain.inited = true;
      }
      // fixed 1/60 s substeps with the anchor moved in even parts, so the motion and the settle time do
      // not depend on the frame rate (critic R0a motion 12); at most 8 substeps (a hitch skips ahead)
      acc += Math.min(dt, 8 * H);
      const steps = Math.floor(acc / H + 1e-9);
      acc -= steps * H;
      for (let k = 0; k < 3; k++) { A0[k] = prevA[k]; prevA[k] = anchor[k]; }
      for (let st = 1; st <= steps; st++) {
        const f = st / steps;
        for (let k = 0; k < 3; k++) AN[k] = A0[k] + (anchor[k] - A0[k]) * f;
        sub(AN);
      }
      if (!steps) for (let k = 0; k < 3; k++) { p[k] = o[k] = anchor[k]; prevA[k] = A0[k]; }
      return p;
    },
  };
  return chain;
}

// Mini ragdoll: points [head, chest, hip, kneeL, kneeR, ...] from the rig at the moment of the switch.
export function createRagdoll(rig, jointIdx, opts = {}) {
  const n = jointIdx.length, p = new Float32Array(n * 3), o = new Float32Array(n * 3), P = new Float32Array(3);
  jointIdx.forEach((j, i) => { rig.jointPos(j, P); p.set(P, i * 3); o.set(P, i * 3); });
  const links = [];
  for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) {
    const d = Math.hypot(p[i * 3] - p[j * 3], p[i * 3 + 1] - p[j * 3 + 1], p[i * 3 + 2] - p[j * 3 + 2]);
    if (d < (opts.linkMax ?? rig.height * 0.8)) links.push([i, j, d]);
  }
  const g = opts.gravity ?? -9.8;
  return {
    points: p,
    kick(vx, vy, vz, dt = 1 / 30) { for (let i = 0; i < n; i++) { o[i * 3] -= vx * dt; o[i * 3 + 1] -= vy * dt; o[i * 3 + 2] -= vz * dt; } },
    update(dt) {
      const h = Math.min(dt, 1 / 20);
      for (let i = 0; i < n * 3; i++) {
        const c = p[i], v = (c - o[i]) * 0.98; o[i] = c; p[i] = c + v + (i % 3 === 1 ? g * h * h : 0);
      }
      for (let it = 0; it < 4; it++) {
        for (const [a, b, l] of links) {
          const dx = p[b * 3] - p[a * 3], dy = p[b * 3 + 1] - p[a * 3 + 1], dz = p[b * 3 + 2] - p[a * 3 + 2];
          const d = Math.hypot(dx, dy, dz) || 1e-9, k = (d - l) / d * 0.5;
          p[a * 3] += dx * k; p[a * 3 + 1] += dy * k; p[a * 3 + 2] += dz * k;
          p[b * 3] -= dx * k; p[b * 3 + 1] -= dy * k; p[b * 3 + 2] -= dz * k;
        }
        for (let i = 0; i < n; i++) if (p[i * 3 + 1] < 0) { p[i * 3 + 1] = 0; o[i * 3] = p[i * 3]; o[i * 3 + 2] = p[i * 3 + 2]; }
      }
      return p;
    },
  };
}
