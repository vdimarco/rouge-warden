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
import { losQ } from '../nav/smooth.js';

export const MOVE = Object.freeze({ none: 0, point: 1, chase: 2, flow: 3 });
const HORIZON = 1.0; // seconds of look-ahead for avoidance
const MAX_NEIGH = 6;
const SIDE = 1, GAIN = 0.6; // side bias keeps head-on pairs from locking; gain of the avoidance push
const RESOLVE_ITERS = 4;
const ARRIVE = 0.1;
// sampled heading offsets for heroes (radians)
const OFFS = [0, 0.35, -0.35, 0.7, -0.7, 1.05, -1.05];
// Body steering (P3D): a unit heading into a body that will not give way (a building or a boss,
// mass 0) turns the part of its step that points into that body and walks along it.
const CONTACT = 0.15; // tiles of gap kept from the body
const LOOK = 2; // tiles from the body's edge where steering round it starts
const SIDE_KEEP = 30; // ticks a unit keeps its side after it leaves the body
const SIDE_CLEAR = 0.5; // sine of the angle past head-on at which the wanted side wins over the kept one
const HEADWAY_T = 15; // ticks: the window over which a unit at a body must make headway
const FORCE_TICKS = 20; // after a flip the unit walks round the body on the new side this long
// Pathed chase (P3D): a chaser with no clear line to its target walks a path. The line is checked
// every LOS_EVERY ticks; a new path is asked for when the target moved REPATH tiles from the path end.
const LOS_EVERY = 6, REPATH2 = 4, PATH_WAIT = 15;
const YIELD = 0.2; // a walker's share of an overlap with a standing ally (P3D)
// Bold walk (P3D fix round): a unit that wants to move but covered under BOLD_MIN tiles in the last
// BOLD_T ticks stops avoiding moving units for BOLD_FOR ticks. It walks its own way and the overlap
// fix sorts out the contact. Avoidance alone kept a creep merging back into its lane, or a hero in a
// crowd, stepping back and forth on the spot for 3 to 5 s while traffic passed.
const BOLD_T = 30, BOLD_MIN2 = 0.3 * 0.3, BOLD_FOR = 45;
// A unit that made no headway for BOLD_T ticks within SETTLE tiles of its point goal settles there: the
// spot is taken (an ally hero stands on it). Bots re-issue a move every second or so, which reset the
// sim's own stuck check, so a hero pushed into an ally for 8 s.
const SETTLE2 = 1.5 * 1.5;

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
    s: new Float64Array(10), // scratch: see S_ names
    a: new Float64Array(2), // angle scratch for trig.js
    mb: new Float64Array(2), // moveBy: the step
    lq: new Float64Array(5), // pathed chase: line test input for losQ
    side: new Int8Array(cap), // contact slide: the side a unit goes round a body (1 or -1, 0 none yet)
    touch: new Uint8Array(cap), // contact slide: the unit is at a body this tick
    force: new Int32Array(cap), // contact slide: walk round the body on its side until this tick
    sideT: new Int32Array(cap), // body steering: keep the side until this tick
    hT: new Int32Array(cap), hx: new Float64Array(cap), hz: new Float64Array(cap), // body steering: headway window start
    losT: new Int32Array(cap), los: new Uint8Array(cap), // pathed chase: next line check tick, clear line
    chase: new Uint8Array(cap), pathT: new Int32Array(cap), // pathed chase: path is a chase path, next request tick
    pgx: new Float64Array(cap), pgz: new Float64Array(cap), // pathed chase: target point the path was asked for
    wT: new Int32Array(cap), wx: new Float64Array(cap), wz: new Float64Array(cap), // bold walk: window start
    bold: new Int32Array(cap), // bold walk: no avoidance of moving units until this tick
  };
}

// Scratch slots in M.s.
const S_PX = 0, S_PZ = 1, S_VX = 2, S_VZ = 3, S_R = 4, S_T = 5; // ttc input and result
const S_DX = 6, S_DZ = 7; // sampleHeading input; S_R carries speed, S_T the crowd arrival distance
const S_CX = 8, S_CZ = 9; // pathed chase: the point to walk to this tick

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
  const touch = M.touch;
  for (let k = 0; k < n; k++) { const i = live[k]; if (touch[i]) noHeadway(ctx, i); }
}

// One unit's steering and step (not scripted).
function moveUnit(ctx, hash, i) {
  const f = ctx.world.f, dt = ctx.dt, M = ctx.move, S = M.s, out = M.out;
  const fl = f.flags[i];
  let mode = f.moveMode[i];
  if ((fl & (FLAG.STUN | FLAG.ROOT)) || f.castPhase[i] !== 0) mode = MOVE.none;
  if (mode === MOVE.none) { f.vx[i] = 0; f.vz[i] = 0; trackStuck(ctx, i, false); M.wT[i] = -1; return; }
  const x = f.x[i], z = f.z[i];
  if (watchBold(ctx, i) === 2) { arrive(ctx, i); return; }
  const bold = ctx.tick < M.bold[i];
  let dx, dz, dist = Infinity, final = true;
  if (mode === MOVE.flow) {
    const v = ctx.flow ? ctx.flow.sample(f.ordField[i], x, z, M.flow) : null;
    if (!v) { f.vx[i] = 0; f.vz[i] = 0; return; }
    dx = v[0]; dz = v[1];
  } else {
    let tx = f.gx[i], tz = f.gz[i];
    if (mode === MOVE.chase) {
      final = false;
      if (chaseRoute(ctx, i) === 1) { tx = S[S_CX]; tz = S[S_CZ]; }
    } else M.chase[i] = 0;
    if (mode === MOVE.point && f.pathN[i] > 0) {
      // follow waypoints; skip one when close
      let p = f.pathI[i];
      while (p < f.pathN[i]) {
        const wx = M.paths[i * 64 + p * 2], wz = M.paths[i * 64 + p * 2 + 1];
        const ex = wx - x, ez = wz - z;
        if (ex * ex + ez * ez < 0.36 && p < f.pathN[i] - 1 && (ex * ex + ez * ez < 0.04 || openToward(ctx, i, p + 1))) { p++; continue; }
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
  if (bold) {
    // walk straight: the overlap fix handles the contact
  } else if (f.mask[i] & MASK.HERO) {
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
  S[S_VX] = vx; S[S_VZ] = vz; S[S_R] = speed;
  const touch = slideContacts(ctx, i, m, out);
  if (touch === 2) { arrive(ctx, i); return; }
  M.touch[i] = touch;
  S[S_R] = step;
  if (!turnAndStep(ctx, i)) return;
  f.vx[i] = (f.x[i] - x) / dt; f.vz[i] = (f.z[i] - z) / dt;
  trackStuck(ctx, i, true);
}

// Body steering. Velocity in s[S_VX], s[S_VZ], speed in s[S_R]; neighbours in out[0..m).
// A body that will not give way: a building or boss (mass 0). Pushing into one only gets the mover
// pushed back by the overlap fix. So within LOOK tiles of such a body, a step whose line passes
// through the body (grown by the mover's radius and CONTACT) is turned to the edge of that cone,
// at full speed: the mover heads for the tangent and walks round. Touching, the edge is the tangent
// itself. The side is the one nearer the wanted direction, kept while the unit stays at the body
// (and SIDE_KEEP ticks after) so it does not flip each tick. When the unit makes no headway the side
// flips (noHeadway), for a body that stands against a wall on one side (a gate in a narrow lane).
// Returns 1 when the unit is at a body (touching, or within 0.3 tiles of it, and heading into it),
// 2 when it touches a body that holds its point goal (it has arrived: it can get no closer).
function slideContacts(ctx, i, m, out) {
  const f = ctx.world.f, M = ctx.move, S = M.s;
  let vx = S[S_VX], vz = S[S_VZ];
  const speed = S[S_R], x = f.x[i], z = f.z[i], ri = f.radius[i];
  let hit = 0, orbit = 0;
  const forced = ctx.tick < M.force[i];
  const goal = f.moveMode[i] === MOVE.point || f.moveMode[i] === MOVE.chase;
  const gx = f.gx[i], gz = f.gz[i], g2 = (gx - x) * (gx - x) + (gz - z) * (gz - z);
  for (let q = 0; q < m; q++) {
    const j = out[q];
    if (j === i || f.dead[j] || f.mass[j] > 0) continue; // a body that gives way: avoidance and the overlap fix
    const ex = f.x[j] - x, ez = f.z[j] - z, R = ri + f.radius[j] + CONTACT;
    const d2 = ex * ex + ez * ez, far = R + LOOK;
    if (d2 >= far * far || d2 < 1e-12) continue;
    const d = Math.sqrt(d2), nx = ex / d, nz = ez / d;
    if (goal) {
      // the goal is at the body (a creep walking to the tower it attacks) or before it: go straight
      const bx = gx - f.x[j], bz = gz - f.z[j], br = f.radius[j] + ri + 1;
      orbit = 0;
      if (bx * bx + bz * bz < br * br) {
        // a point goal in or at the body: touching it on the goal's side is as close as the unit can
        // get. R6 P6B (problem 4): touching it on another side, walk round toward the goal (the hero
        // stopped at the first touch, 3 to 4 tiles from a click by the Crownstone).
        const bl = Math.sqrt(bx * bx + bz * bz);
        if (f.moveMode[i] === MOVE.point) {
          if (bl < 1e-6 || g2 < 0.36 || -(nx * bx + nz * bz) / bl > 1 - 0.18 / (R * R)) { if (d <= R + 0.1) return 2; continue; }
        } else if (bl < 1e-6 || -(nx * bx + nz * bz) / bl > 0.5) continue;
        // a chased unit at the body: go straight when on its side of the body, else walk round
        // toward it (a creep behind a gate chases a monster on the gate's far side)
        orbit = (-nx * bz + nz * bx) > 0 ? -1 : 1;
      } else if (g2 < (d - f.radius[j]) * (d - f.radius[j])) continue;
    }
    const vl = Math.sqrt(vx * vx + vz * vz);
    if (vl < 1e-9) continue;
    const ux = vx / vl, uz = vz / vl;
    // half angle of the cone the body fills, as cos and sin (touching: 90 degrees)
    const sh = d > R ? R / d : 1, ch = d > R ? Math.sqrt(1 - sh * sh) : 0;
    const un = ux * nx + uz * nz;
    if (forced ? un <= -0.5 : un <= ch) continue; // the step misses the body (forced: points away from it)
    if (d <= R + 0.3) hit = 1;
    const cr = nx * uz - nz * ux; // > 0: the wanted direction is counter-clockwise of the body
    // a new side when none is kept, or when the wanted direction is clearly on the other side;
    // near head-on (|cr| small) the kept side holds, so the unit does not dither
    if (M.side[i] === 0 || ctx.tick > M.sideT[i] || (!forced && (orbit !== 0 || cr > SIDE_CLEAR || cr < -SIDE_CLEAR))) {
      const geo = orbit !== 0 ? orbit : cr > 1e-9 ? 1 : cr < -1e-9 ? -1 : (i & 1) ? 1 : -1;
      // a side that a wall closes (a gate in a narrow lane): take the other one
      M.side[i] = !sideOpen(ctx, i, j, d, geo) && sideOpen(ctx, i, j, d, -geo) ? -geo : geo;
    }
    const sd = M.side[i];
    // n turned by the half angle toward the side
    vx = (nx * ch - nz * sh * sd) * speed; vz = (nx * sh * sd + nz * ch) * speed;
    M.sideT[i] = ctx.tick + SIDE_KEEP;
  }
  S[S_VX] = vx; S[S_VZ] = vz;
  return hit;
}

// Is the way round body j on side sd open? Two points 1 and 2 tiles along the tangent from unit i,
// put back on the circle the unit walks round (at distance d, at least touching), must be clear
// of walls for the unit's radius.
function sideOpen(ctx, i, j, d, sd) {
  const f = ctx.world.f, xz = ctx.xz;
  const cx = f.x[j], cz = f.z[j], x = f.x[i], z = f.z[i];
  const rr = Math.max(d, f.radius[i] + f.radius[j] + CONTACT);
  const nx = (cx - x) / d, nz = (cz - z) / d, tx = -nz * sd, tz = nx * sd;
  for (let k = 1; k <= 2; k++) {
    const qx = x + tx * k - cx, qz = z + tz * k - cz, ql = Math.sqrt(qx * qx + qz * qz);
    xz[0] = cx + qx / ql * rr; xz[1] = cz + qz / ql * rr;
    if (ctx.blockedI(i)) return false;
  }
  return true;
}

// Pathed chase. Returns 1 when the unit should walk to a waypoint, written into ctx.move.s[S_CX],
// s[S_CZ], and 0 when it walks straight at its target: while the straight line to the target is
// clear for the unit's radius. The sim chased in a straight line before, so a target behind a wall
// or a cliff held the chaser pressed into the wall for as long as the target stayed there (M-STUCK).
// The line is tested every LOS_EVERY ticks only; between tests this reads no float, so it costs
// nothing before V8 optimizes it (sim.test counts the bytes a tick allocates early in a fight).
function chaseRoute(ctx, i) {
  const M = ctx.move, nav = ctx.nav;
  if (!ctx.requestPath || !nav || nav.clearance === undefined) return 0;
  const f = ctx.world.f;
  if (ctx.tick >= M.losT[i]) {
    M.losT[i] = ctx.tick + LOS_EVERY;
    const P = M.lq;
    P[0] = f.x[i]; P[1] = f.z[i]; P[2] = f.gx[i]; P[3] = f.gz[i]; P[4] = f.radius[i];
    M.los[i] = losQ(nav, P) ? 1 : 0;
    if (M.los[i] === 0) chasePath(ctx, i);
  }
  if (M.los[i]) {
    if (M.chase[i]) { M.chase[i] = 0; f.pathN[i] = 0; }
    return 0;
  }
  if (!M.chase[i] || f.pathN[i] === 0) return 0;
  return nextWaypoint(ctx, i);
}

// Ask for a path to the target when there is none, or when the target moved REPATH tiles from
// the end the path was asked for.
function chasePath(ctx, i) {
  const f = ctx.world.f, M = ctx.move;
  const gx = f.gx[i], gz = f.gz[i];
  const ex = M.pgx[i] - gx, ez = M.pgz[i] - gz;
  if ((M.chase[i] === 0 || ex * ex + ez * ez > REPATH2) && f.pathH[i] < 0 && ctx.tick >= M.pathT[i]) {
    ctx.requestPath(i, gx, gz);
    M.chase[i] = 1; M.pgx[i] = gx; M.pgz[i] = gz; M.pathT[i] = ctx.tick + PATH_WAIT;
  }
}

// The first waypoint of a chase path further than 0.6 tiles, in s[S_CX], s[S_CZ]. 0 past the end.
function nextWaypoint(ctx, i) {
  const f = ctx.world.f, M = ctx.move, S = M.s;
  const x = f.x[i], z = f.z[i];
  let p = f.pathI[i];
  while (p < f.pathN[i]) {
    const wx = M.paths[i * 64 + p * 2], wz = M.paths[i * 64 + p * 2 + 1];
    const dx = wx - x, dz = wz - z;
    if (dx * dx + dz * dz < 0.36 && (dx * dx + dz * dz < 0.04 || p === f.pathN[i] - 1 || openToward(ctx, i, p + 1))) { p++; continue; }
    S[S_CX] = wx; S[S_CZ] = wz;
    f.pathI[i] = p;
    return 1;
  }
  f.pathI[i] = p;
  return 0;
}

// Is the way from unit i to waypoint p of its path clear for its radius? A waypoint near a wall
// corner is only passed early when the next leg does not cut the corner (P3D). With a nav grid the
// whole line is tested: a unit a little to the side of its waypoint at the foot of a narrow stair
// passed it early on a half-tile test, then slid along the wall below the stair, away from it.
function openToward(ctx, i, p) {
  const f = ctx.world.f, M = ctx.move, xz = ctx.xz, nav = ctx.nav;
  const x = f.x[i], z = f.z[i];
  if (nav && nav.clearance !== undefined) {
    const P = M.lq;
    P[0] = x; P[1] = z; P[2] = M.paths[i * 64 + p * 2]; P[3] = M.paths[i * 64 + p * 2 + 1]; P[4] = f.radius[i];
    return losQ(nav, P);
  }
  const dx = M.paths[i * 64 + p * 2] - x, dz = M.paths[i * 64 + p * 2 + 1] - z;
  const l = Math.sqrt(dx * dx + dz * dz);
  if (l < 1e-6) return true;
  const k = Math.min(0.5, l) / l;
  xz[0] = x + dx * k; xz[1] = z + dz * k;
  return !ctx.blockedI(i);
}

// Bold walk window: every BOLD_T ticks of wanting to move, a unit that covered under 0.3 tiles walks
// bold (no avoidance of moving units) for BOLD_FOR ticks. Orders do not reset the window.
// Returns 2 when the unit should settle (no headway, near its point goal), else 0.
function watchBold(ctx, i) {
  const f = ctx.world.f, M = ctx.move;
  if (M.wT[i] < 0 || ctx.tick - M.wT[i] > BOLD_T + 1) { M.wT[i] = ctx.tick; M.wx[i] = f.x[i]; M.wz[i] = f.z[i]; return 0; }
  if (ctx.tick - M.wT[i] < BOLD_T) return 0;
  const dx = f.x[i] - M.wx[i], dz = f.z[i] - M.wz[i];
  M.wT[i] = ctx.tick; M.wx[i] = f.x[i]; M.wz[i] = f.z[i];
  if (dx * dx + dz * dz >= BOLD_MIN2) return 0;
  M.bold[i] = ctx.tick + BOLD_FOR;
  const gx = f.gx[i] - f.x[i], gz = f.gz[i] - f.z[i];
  return f.moveMode[i] === MOVE.point && gx * gx + gz * gz < SETTLE2 ? 2 : 0;
}

// At a body: a unit that covers under a quarter of its expected distance in HEADWAY_T ticks (the
// overlap fix included) flips its side and walks round on it for FORCE_TICKS. This is for a body
// that stands against a wall on one side (a gate in a narrow lane), or a unit dithering at a body.
function noHeadway(ctx, i) {
  const f = ctx.world.f, M = ctx.move;
  M.touch[i] = 0;
  if (ctx.tick < M.force[i]) { M.hT[i] = ctx.tick; M.hx[i] = f.x[i]; M.hz[i] = f.z[i]; return; } // give the new side its time
  if (ctx.tick - M.hT[i] > HEADWAY_T + 1) { M.hT[i] = ctx.tick; M.hx[i] = f.x[i]; M.hz[i] = f.z[i]; return; } // a new stay at a body
  if (ctx.tick - M.hT[i] < HEADWAY_T) return;
  const dx = f.x[i] - M.hx[i], dz = f.z[i] - M.hz[i], st = f.speed[i] * ctx.dt * HEADWAY_T * 0.25;
  M.hT[i] = ctx.tick; M.hx[i] = f.x[i]; M.hz[i] = f.z[i];
  if (dx * dx + dz * dz >= st * st) return;
  M.side[i] = M.side[i] === 0 ? ((i & 1) ? -1 : 1) : -M.side[i];
  M.force[i] = ctx.tick + FORCE_TICKS;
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

// Heroes test 7 headings and keep the best mix of progress and safety. A heading whose step runs
// into a wall scores WALL_COST less (P3D fix round): a hero dodging a unit at the foot of a narrow
// way took a heading into the wall and slid away from the way along it.
// Input: direction in ctx.move.s[S_DX], s[S_DZ], speed in s[S_R].
const WALL_COST = 2;
function sampleHeading(ctx, i, m, out) {
  const f = ctx.world.f, S = ctx.move.s, xz = ctx.xz;
  const x = f.x[i], z = f.z[i], ri = f.radius[i];
  const dx = S[S_DX], dz = S[S_DZ], speed = S[S_R], st = speed * ctx.dt;
  let best = 0, bestScore = -Infinity;
  for (let h = 0; h < OFFS.length; h++) {
    const c = OFF_C[h], s = OFF_S[h];
    const vx = (dx * c - dz * s) * speed, vz = (dx * s + dz * c) * speed;
    xz[0] = x + (dx * c - dz * s) * st; xz[1] = z + (dx * s + dz * c) * st;
    const wall = ctx.blockedI(i) ? WALL_COST : 0;
    let tmin = HORIZON;
    for (let q = 0; q < m; q++) {
      const j = out[q];
      if (j === i || f.dead[j]) continue;
      S[S_PX] = x - f.x[j]; S[S_PZ] = z - f.z[j]; S[S_VX] = vx - f.vx[j]; S[S_VZ] = vz - f.vz[j]; S[S_R] = ri + f.radius[j];
      ttc(S);
      const t = S[S_T];
      if (t < tmin) tmin = t;
    }
    const score = c - (HORIZON - tmin) * 1.5 - wall;
    if (score > bestScore + 1e-12) { bestScore = score; best = h; }
  }
  return best;
}

// Move unit i by (ctx.xz[0], ctx.xz[1]), sliding along walls.
function moveBy(ctx, i) {
  const f = ctx.world.f, xz = ctx.xz, B = ctx.move.mb;
  B[0] = xz[0]; B[1] = xz[1];
  xz[0] = f.x[i] + B[0]; xz[1] = f.z[i] + B[1];
  if (!ctx.blockedI(i)) { f.x[i] = xz[0]; f.z[i] = xz[1]; return true; }
  // a unit that stands in a wall (spawned there, or put there) may walk out, but not deeper in (P3D)
  xz[0] = f.x[i]; xz[1] = f.z[i];
  if (ctx.blockedI(i) && !deeper(ctx, i)) { f.x[i] += B[0]; f.z[i] += B[1]; return true; }
  // slide along the wall: each axis alone, the longer one first as it is, the shorter one at least
  // half the step long, so a unit that walks nearly straight at a wall corner still gets round it
  // (a vanishing slide froze units, P3D)
  const onX = Math.abs(B[0]) >= Math.abs(B[1]);
  if (slideAxis(ctx, i, onX, false) || slideAxis(ctx, i, !onX, true)) return false;
  // a diagonal way one cell wide (a stair of open cells): the step would clip a closed corner,
  // so hop over it with a longer step (two or three steps, about 0.3 tiles, once)
  for (let k = 2; k <= 3; k++) {
    xz[0] = f.x[i] + B[0] * k; xz[1] = f.z[i] + B[1] * k;
    if (!ctx.blockedI(i)) { f.x[i] = xz[0]; f.z[i] = xz[1]; return false; }
  }
  return false;
}

function slideAxis(ctx, i, onX, widen) {
  const f = ctx.world.f, xz = ctx.xz, B = ctx.move.mb;
  let c = onX ? B[0] : B[1];
  if (c === 0) return false;
  if (widen) {
    const h = 0.5 * Math.sqrt(B[0] * B[0] + B[1] * B[1]);
    c = c > 0 ? Math.max(c, h) : Math.min(c, -h);
  }
  xz[0] = onX ? f.x[i] + c : f.x[i]; xz[1] = onX ? f.z[i] : f.z[i] + c;
  if (ctx.blockedI(i)) return false;
  f.x[i] = xz[0]; f.z[i] = xz[1];
  return true;
}

// Would unit i's step (ctx.move.mb) take it closer to a wall? Reads the grid's clearance layer.
function deeper(ctx, i) {
  const nav = ctx.nav, f = ctx.world.f, B = ctx.move.mb;
  if (!nav || nav.clearance === undefined) return false;
  const s = nav.navCell, w = nav.w, h = nav.h;
  const acx = Math.floor(f.x[i] / s), acz = Math.floor(f.z[i] / s);
  const bcx = Math.floor((f.x[i] + B[0]) / s), bcz = Math.floor((f.z[i] + B[1]) / s);
  if (bcx < 0 || bcz < 0 || bcx >= w || bcz >= h) return true;
  if (acx < 0 || acz < 0 || acx >= w || acz >= h) return false;
  return nav.clearance[bcz * w + bcx] < nav.clearance[acz * w + acx];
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
  } else if (f.moveMode[i] === MOVE.chase) {
    // a chase path that leads into a corner from here: ask for a new one from where the unit stands
    const M = ctx.move;
    M.chase[i] = 0; M.pathT[i] = 0; M.losT[i] = 0;
  }
  const ev = takeEvent(ctx.evp, EV.stuck);
  ev.unit = ctx.world.id(i); ev.ticks = f.stuck[i];
  ctx.events.emit('stuck', ev);
}

// Between two lane creeps of a team: 1: walker i gives way less (j stands); 2: walker j does; 0: neither.
function yieldOf(f, i, j) {
  if (!(f.mask[i] & f.mask[j] & MASK.CREEP)) return 0; // lane creeps only
  const wi = f.moveMode[i] !== MOVE.none, wj = f.moveMode[j] !== MOVE.none;
  if (wi && !wj && !f.arrived[j] && f.mass[j] > 0) return 1;
  if (wj && !wi && !f.arrived[i] && f.mass[i] > 0) return 2;
  return 0;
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
    // an ally that stands gives way to one that walks (a creep through its own ranged line); one
    // that arrived at its own goal holds its place
    const y = f.team[i] === f.team[j] ? yieldOf(f, i, j) : 0;
    const a = y === 1 ? im[i] * YIELD : im[i], b = y === 2 ? im[j] * YIELD : im[j];
    const s = a + b;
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
