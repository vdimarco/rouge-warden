// Movement: desired velocity (point with path, chase, or lane flow field), predictive avoidance,
// sampled headings for heroes, turn rate, integration with wall slide, then a positional overlap fix
// split by inverse mass, and a stuck check. Knockback, dash, pull and leap are scripted motions.
// Sources: Craig Reynolds, "Steering Behaviors For Autonomous Characters" (GDC 1999);
// Ioannis Karamouzas et al., "A Predictive Collision Avoidance Model for Pedestrian Simulation" (2009)
// for the time-to-collision force; Jur van den Berg et al., RVO (2008) for the sampled-heading idea;
// research/engine.md 6 and 14.
import { MASK, FLAG } from './world.js';
import { land } from './ability.js';
import { sinT, cosT } from '../core/index.js';
import { sinQ, cosQ, atan2Q, wrapQ } from './trig.js';
import { EV, takeEvent } from './evpool.js';

export const MOVE = Object.freeze({ none: 0, point: 1, chase: 2, flow: 3 });
const HORIZON = 1.0; // seconds of look-ahead for avoidance
const MAX_NEIGH = 6;
const SIDE = 1, GAIN = 0.6; // side bias keeps head-on pairs from locking; gain of the avoidance push
const RESOLVE_ITERS = 4;
const ARRIVE = 0.1;
// sampled heading offsets for heroes (radians)
const OFFS = [0, 0.35, -0.35, 0.7, -0.7, 1.05, -1.05];

// Why the scratch arrays: V8 passes call arguments and return values as tagged values, so a fractional
// number that crosses a call it did not inline becomes a new heap number. The hot paths here pass
// numbers through Float64Array scratch (S, ctx.xz, hash.q, the trig.js forms) and keep each unit's work
// in its own function (moveUnit, resolveUnit), so each gets its own inlining budget. Same math, same
// order: stateHash is unchanged. Found with the V8 sampling heap profiler and --trace-turbo-inlining.
export function createMoveState(cap) {
  return {
    out: new Int32Array(cap),
    nT: new Float64Array(MAX_NEIGH), nJ: new Int32Array(MAX_NEIGH),
    flow: new Float64Array(2),
    paths: new Float64Array(cap * 64), // up to 32 waypoints per unit
    im: new Float64Array(cap), // inverse mass for the overlap fix, set once per tick
    s: new Float64Array(8), // scratch: see S_ names
    a: new Float64Array(2), // angle scratch for trig.js
  };
}

// Scratch slots in M.s.
const S_PX = 0, S_PZ = 1, S_VX = 2, S_VZ = 3, S_R = 4, S_T = 5; // ttc input and result
const S_DX = 6, S_DZ = 7; // sampleHeading input; S_R carries speed, S_T the crowd arrival distance

// Cosine and sine of the hero heading offsets, from the core tables (same values as ctx.cos, ctx.sin).
const OFF_C = Float64Array.from(OFFS, (a) => cosT(a));
const OFF_S = Float64Array.from(OFFS, (a) => sinT(a));

// Time until two discs touch, or Infinity. p = pi - pj, v = vi - vj, R = ri + rj.
// Input in S[S_PX..S_R], result in S[S_T].
function ttc(S) {
  const px = S[S_PX], pz = S[S_PZ], vx = S[S_VX], vz = S[S_VZ], R = S[S_R];
  const a = vx * vx + vz * vz;
  if (a < 1e-12) { S[S_T] = Infinity; return; }
  const b = px * vx + pz * vz;
  if (b >= 0) { S[S_T] = Infinity; return; } // moving apart
  const c = px * px + pz * pz - R * R;
  if (c < 0) { S[S_T] = 0; return; }
  const disc = b * b - a * c;
  if (disc <= 0) { S[S_T] = Infinity; return; }
  S[S_T] = (-b - Math.sqrt(disc)) / a;
}

export function stepMovement(ctx) {
  const w = ctx.world, f = w.f, live = w.live, n = w.count, M = ctx.move;
  const hash = ctx.ensureHash();
  for (let k = 0; k < n; k++) {
    const i = live[k];
    if (!(f.mask[i] & MASK.MOVER) || f.dead[i] || !w.isLive(i)) continue;
    // scripted motion
    if (f.mvT[i] > 0) { scripted(ctx, i); continue; }
    moveUnit(ctx, hash, i);
  }
  // overlap fix on fresh cells
  hash.rebuild(w);
  ctx.hashTick = ctx.tick; ctx.hashVersion = w.version;
  const im = M.im;
  for (let k = 0; k < n; k++) { const i = live[k]; im[i] = invMass(f, i); }
  for (let it = 0; it < RESOLVE_ITERS; it++) resolve(ctx, hash, M.out);
}

// One unit's steering and step (not scripted).
function moveUnit(ctx, hash, i) {
  const f = ctx.world.f, dt = ctx.dt, M = ctx.move, S = M.s, out = M.out;
  const fl = f.flags[i];
  let mode = f.moveMode[i];
  if ((fl & (FLAG.STUN | FLAG.ROOT)) || f.castPhase[i] !== 0) mode = MOVE.none;
  if (mode === MOVE.none) { f.vx[i] = 0; f.vz[i] = 0; trackStuck(ctx, i, false); return; }
  const x = f.x[i], z = f.z[i];
  let dx, dz, dist = Infinity, final = true;
  if (mode === MOVE.flow) {
    const v = ctx.flow ? ctx.flow.sample(f.ordField[i], x, z, M.flow) : null;
    if (!v) { f.vx[i] = 0; f.vz[i] = 0; return; }
    dx = v[0]; dz = v[1];
  } else {
    let tx = f.gx[i], tz = f.gz[i];
    if (mode === MOVE.point && f.pathN[i] > 0) {
      // follow waypoints; skip one when close
      let p = f.pathI[i];
      while (p < f.pathN[i]) {
        const wx = M.paths[i * 64 + p * 2], wz = M.paths[i * 64 + p * 2 + 1];
        const ex = wx - x, ez = wz - z;
        if (ex * ex + ez * ez < 0.36 && p < f.pathN[i] - 1) { p++; continue; }
        tx = wx; tz = wz; final = p === f.pathN[i] - 1;
        break;
      }
      f.pathI[i] = p;
    }
    dx = tx - x; dz = tz - z;
    dist = Math.sqrt(dx * dx + dz * dz);
    if (mode === MOVE.point && final && dist <= ARRIVE) { arrive(ctx, i); return; }
  }
  const l = Math.sqrt(dx * dx + dz * dz);
  if (l < 1e-9) { f.vx[i] = 0; f.vz[i] = 0; return; }
  dx /= l; dz /= l;
  const speed = f.speed[i];
  let step = speed * dt;
  if (mode === MOVE.point && final && dist < step) step = dist;
  // neighbours for avoidance and the crowd arrival rule
  const ri = f.radius[i];
  const hq = hash.q;
  hq[0] = x; hq[1] = z; hq[2] = ri + speed * HORIZON + 1;
  const m = hash.queryCircleQ(MASK.UNIT, out);
  if (mode === MOVE.point && final && dist < 6) {
    S[S_T] = dist;
    if (crowdArrived(ctx, i, m, out)) { arrive(ctx, i); return; }
  }
  let vx = dx * speed, vz = dz * speed;
  if (f.mask[i] & MASK.HERO) {
    S[S_DX] = dx; S[S_DZ] = dz; S[S_R] = speed;
    const best = sampleHeading(ctx, i, m, out);
    const c = OFF_C[best], s = OFF_S[best];
    vx = (dx * c - dz * s) * speed; vz = (dx * s + dz * c) * speed;
  } else {
    // time-to-collision steering against moving neighbours
    let sx = 0, sz = 0;
    for (let q = 0; q < m; q++) {
      const j = out[q];
      if (j === i || f.dead[j]) continue;
      const moving = f.vx[j] !== 0 || f.vz[j] !== 0;
      if (!moving) continue;
      const px = x - f.x[j], pz = z - f.z[j];
      S[S_PX] = px; S[S_PZ] = pz; S[S_VX] = vx - f.vx[j]; S[S_VZ] = vz - f.vz[j]; S[S_R] = ri + f.radius[j];
      ttc(S);
      const t = S[S_T];
      if (!(t > 0 && t < HORIZON)) continue;
      let nx = px + (vx - f.vx[j]) * t, nz = pz + (vz - f.vz[j]) * t;
      const nl = Math.sqrt(nx * nx + nz * nz);
      if (nl < 1e-9) continue;
      nx /= nl; nz /= nl;
      const wgt = (HORIZON - t) / (t + 0.1);
      // keep to one side so head-on pairs do not lock
      sx += (nx - dz * SIDE) * wgt; sz += (nz + dx * SIDE) * wgt;
    }
    vx += sx * speed * GAIN; vz += sz * speed * GAIN;
    const vl = Math.sqrt(vx * vx + vz * vz);
    if (vl > speed) { vx = vx / vl * speed; vz = vz / vl * speed; }
  }
  S[S_VX] = vx; S[S_VZ] = vz; S[S_R] = step;
  if (!turnAndStep(ctx, i)) return;
  f.vx[i] = (f.x[i] - x) / dt; f.vz[i] = (f.z[i] - z) / dt;
  trackStuck(ctx, i, true);
}

function arrive(ctx, i) {
  const f = ctx.world.f;
  f.arrived[i] = 1; f.moveMode[i] = MOVE.none; f.vx[i] = 0; f.vz[i] = 0; f.stuck[i] = 0; f.pathN[i] = 0;
}

// Turn toward the velocity in s[S_VX], s[S_VZ] and step s[S_R] along it, slower while facing away.
// Returns false (and stops the unit) when the velocity is zero.
function turnAndStep(ctx, i) {
  const f = ctx.world.f, dt = ctx.dt, M = ctx.move, S = M.s;
  let vx = S[S_VX], vz = S[S_VZ];
  const step = S[S_R];
  const vl = Math.sqrt(vx * vx + vz * vz);
  if (vl < 1e-9) { f.vx[i] = 0; f.vz[i] = 0; return false; }
  // angle math through the A scratch (trig.js): same values as ctx.atan2, ctx.wrap and ctx.cos
  const A = M.a;
  A[0] = vx; A[1] = vz; atan2Q(A, 0);
  const want = A[0];
  A[0] = want - f.yaw[i]; wrapQ(A, 0);
  let diff = A[0];
  const tr = f.turnRate[i];
  if (tr > 0) {
    const mt = tr * dt;
    if (diff > mt) diff = mt; else if (diff < -mt) diff = -mt;
    A[0] = f.yaw[i] + diff; wrapQ(A, 0);
    f.yaw[i] = A[0];
  } else f.yaw[i] = want;
  A[0] = want - f.yaw[i]; wrapQ(A, 0);
  cosQ(A, 0);
  let fac = A[0];
  if (fac < 0) fac = 0;
  const sc = (step / dt) / vl * fac;
  vx *= sc; vz *= sc;
  const xz = ctx.xz;
  xz[0] = vx * dt; xz[1] = vz * dt;
  moveBy(ctx, i);
  return true;
}

// A unit near its goal stops when it touches a settled unit that is closer to that goal.
// The distance to the goal comes in ctx.move.s[S_T].
function crowdArrived(ctx, i, m, out) {
  const f = ctx.world.f, dist = ctx.move.s[S_T];
  const gx = f.gx[i], gz = f.gz[i];
  for (let q = 0; q < m; q++) {
    const j = out[q];
    if (j === i || f.dead[j] || !(f.mask[j] & MASK.MOVER)) continue;
    if (f.moveMode[j] !== MOVE.none || !f.arrived[j]) continue;
    // only a unit that took (nearly) the same goal: distinct goals in a formation do not stop each other
    const hx = f.gx[j] - gx, hz = f.gz[j] - gz, hr = f.radius[i] + f.radius[j];
    if (hx * hx + hz * hz >= hr * hr) continue;
    const dx = f.x[j] - f.x[i], dz = f.z[j] - f.z[i];
    const R = f.radius[i] + f.radius[j] + 0.1;
    if (dx * dx + dz * dz > R * R) continue;
    const ex = f.x[j] - gx, ez = f.z[j] - gz;
    if (Math.sqrt(ex * ex + ez * ez) < dist) return true;
  }
  return false;
}

// Heroes test 7 headings and keep the best mix of progress and safety.
// Input: direction in ctx.move.s[S_DX], s[S_DZ], speed in s[S_R].
function sampleHeading(ctx, i, m, out) {
  const f = ctx.world.f, S = ctx.move.s;
  const x = f.x[i], z = f.z[i], ri = f.radius[i];
  const dx = S[S_DX], dz = S[S_DZ], speed = S[S_R];
  let best = 0, bestScore = -Infinity;
  for (let h = 0; h < OFFS.length; h++) {
    const c = OFF_C[h], s = OFF_S[h];
    const vx = (dx * c - dz * s) * speed, vz = (dx * s + dz * c) * speed;
    let tmin = HORIZON;
    for (let q = 0; q < m; q++) {
      const j = out[q];
      if (j === i || f.dead[j]) continue;
      S[S_PX] = x - f.x[j]; S[S_PZ] = z - f.z[j]; S[S_VX] = vx - f.vx[j]; S[S_VZ] = vz - f.vz[j]; S[S_R] = ri + f.radius[j];
      ttc(S);
      const t = S[S_T];
      if (t < tmin) tmin = t;
    }
    const score = c - (HORIZON - tmin) * 1.5;
    if (score > bestScore + 1e-12) { bestScore = score; best = h; }
  }
  return best;
}

// Move unit i by (ctx.xz[0], ctx.xz[1]), sliding along walls.
function moveBy(ctx, i) {
  const f = ctx.world.f, xz = ctx.xz;
  const ox = f.x[i], oz = f.z[i];
  const nx = ox + xz[0], nz = oz + xz[1];
  xz[0] = nx; xz[1] = nz;
  if (!ctx.blockedI(i)) { f.x[i] = nx; f.z[i] = nz; return true; }
  // slide along the wall: try each axis alone
  xz[0] = nx; xz[1] = oz;
  if (!ctx.blockedI(i)) { f.x[i] = nx; return false; }
  xz[0] = ox; xz[1] = nz;
  if (!ctx.blockedI(i)) { f.z[i] = nz; return false; }
  return false;
}

function scripted(ctx, i) {
  const f = ctx.world.f;
  const x = f.x[i], z = f.z[i];
  if (f.mvKind[i] === 4) { // leap: flies over walls, lands on the target point
    f.x[i] += f.mvVx[i]; f.z[i] += f.mvVz[i];
    if (--f.mvT[i] === 0) {
      const xz = ctx.xz;
      xz[0] = f.mvTx[i]; xz[1] = f.mvTz[i];
      if (!ctx.blockedI(i)) { f.x[i] = f.mvTx[i]; f.z[i] = f.mvTz[i]; }
      else { xz[0] = f.x[i]; xz[1] = f.z[i]; if (ctx.blockedI(i)) { f.x[i] = x; f.z[i] = z; } }
      f.mvKind[i] = 0;
      land(ctx, i);
    }
  } else {
    const nx = x + f.mvVx[i], nz = z + f.mvVz[i];
    ctx.xz[0] = nx; ctx.xz[1] = nz;
    if (ctx.blockedI(i)) { f.mvT[i] = 0; f.mvKind[i] = 0; } // wall stop
    else { f.x[i] = nx; f.z[i] = nz; if (--f.mvT[i] === 0) f.mvKind[i] = 0; }
  }
  f.vx[i] = (f.x[i] - x) / ctx.dt; f.vz[i] = (f.z[i] - z) / ctx.dt;
}

// Every second a moving unit must cover 10% of its expected distance, or it counts as stuck.
// A stuck unit near its point goal settles there; others ask for a new path.
// The check runs for every unit every tick, so V8 optimizes it early. The stuck branch runs late in
// a match, and a branch that has never run when the code is optimized throws the optimized code away
// when it first runs (then the unit loop boxes numbers until V8 optimizes it again). So all float
// math runs at every progress check, and the branch is a call that takes whole numbers only, made at
// every check, so the call site always has feedback and the call itself reads no float.
function trackStuck(ctx, i, moving) {
  const f = ctx.world.f;
  if (!moving) { f.stuck[i] = 0; f.progT[i] = 0; f.progX[i] = f.x[i]; f.progZ[i] = f.z[i]; return; }
  if (++f.progT[i] < 30) return;
  const dx = f.x[i] - f.progX[i], dz = f.z[i] - f.progZ[i];
  const moved = Math.sqrt(dx * dx + dz * dz);
  f.progT[i] = 0; f.progX[i] = f.x[i]; f.progZ[i] = f.z[i];
  const gx = f.gx[i] - f.x[i], gz = f.gz[i] - f.z[i];
  const g2 = gx * gx + gz * gz;
  progress(ctx, i, moved >= f.speed[i] * 0.1 ? 1 : 0, g2 < 4 ? 2 : g2 < 25 ? 1 : 0);
}

// ok: the unit covered its distance. near: 2 within 2 tiles of its point goal, 1 within 5, else 0.
function progress(ctx, i, ok, near) {
  const f = ctx.world.f;
  if (ok) { f.stuck[i] = 0; return; }
  f.stuck[i] += 30;
  if (f.moveMode[i] === MOVE.point) {
    // near the goal, or blocked for two seconds close to it: settle where it is
    if (near === 2 || (f.stuck[i] >= 60 && near === 1)) { arrive(ctx, i); return; }
    if (ctx.requestPath) ctx.requestPath(i, f.gx[i], f.gz[i]);
  }
  const ev = takeEvent(ctx.evp, EV.stuck);
  ev.unit = ctx.world.id(i); ev.ticks = f.stuck[i];
  ctx.events.emit('stuck', ev);
}

function invMass(f, i) {
  const m = f.mass[i];
  if (!(m > 0)) return 0;
  if (f.mvKind[i] === 4 && f.mvT[i] > 0) return 0; // in the air
  return (f.atkWind[i] >= 0 || f.castPhase[i] !== 0) ? 0.25 / m : 1 / m;
}

function resolve(ctx, hash, out) {
  const w = ctx.world, f = w.f, live = w.live, n = w.count;
  for (let k = 0; k < n; k++) {
    const i = live[k];
    if (!(f.mask[i] & MASK.UNIT) || f.dead[i] || !w.isLive(i)) continue;
    if (f.mvKind[i] === 4 && f.mvT[i] > 0) continue;
    resolveUnit(ctx, hash, out, i);
  }
}

// Push unit i and each overlapping unit j > i apart, split by inverse mass (ctx.move.im).
function resolveUnit(ctx, hash, out, i) {
  const f = ctx.world.f, im = ctx.move.im, xz = ctx.xz;
  const ri = f.radius[i];
  const hq = hash.q;
  hq[0] = f.x[i]; hq[1] = f.z[i]; hq[2] = ri;
  const m = hash.queryCircleQ(MASK.UNIT, out);
  for (let q = 0; q < m; q++) {
    const j = out[q];
    if (j <= i || f.dead[j] || (f.mvKind[j] === 4 && f.mvT[j] > 0)) continue;
    const dx = f.x[i] - f.x[j], dz = f.z[i] - f.z[j];
    const R = ri + f.radius[j];
    const d2 = dx * dx + dz * dz;
    if (d2 >= R * R) continue;
    const a = im[i], b = im[j], s = a + b;
    if (s <= 0) continue;
    let d = Math.sqrt(d2), nx, nz;
    if (d < 1e-9) {
      const A = ctx.move.a, ang = (i * 0.618034 + j * 0.414214) * 6.283185307179586;
      A[0] = ang; cosQ(A, 0); nx = A[0];
      A[0] = ang; sinQ(A, 0); nz = A[0];
      d = 0;
    }
    else { nx = dx / d; nz = dz / d; }
    const o = R - d;
    xz[0] = f.x[i] + nx * o * a / s; xz[1] = f.z[i] + nz * o * a / s;
    pushTo(ctx, i);
    xz[0] = f.x[j] - nx * o * b / s; xz[1] = f.z[j] - nz * o * b / s;
    pushTo(ctx, j);
  }
}

// Move unit i to (ctx.xz[0], ctx.xz[1]), or along one axis if that spot is blocked.
function pushTo(ctx, i) {
  const f = ctx.world.f, xz = ctx.xz;
  const x = xz[0], z = xz[1];
  if (!ctx.blockedI(i)) { f.x[i] = x; f.z[i] = z; return; }
  xz[0] = x; xz[1] = f.z[i];
  if (!ctx.blockedI(i)) { f.x[i] = x; return; }
  xz[0] = f.x[i]; xz[1] = z;
  if (!ctx.blockedI(i)) f.z[i] = z;
}
