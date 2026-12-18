// In Full Swing: the body and the two plunger ropes (spec §4.3).
// Pure: plain {x, y, z}, no three, no DOM. main.js calls step(P, h, inp) a few times a frame with a small h.
// Deterministic, and step allocates nothing except the event objects it pushes.
import { SWING, GAME, COMFORT } from "./config.js";
import { bidOf } from "./target.js";

// Targets you pump instead of swing on: a yank there counts as a pump and moves nothing.
const SPECIAL = { clog: true, pipe: true, crack: true };
const FOOT_R = 0.25; // the feet stand on anything under a disc this wide
const CATCH_MIN = 1.5; // outward m/s at the moment a slack rope goes taut that counts as a jolt to soften
const STRETCH = 1; // a taut catch lets the rope give this much, then pulls it back at lenRate
const TENSION_G = 2.5; // rope tension reads 1 at this many g of pull

const v3 = (x = 0, y = 0, z = 0) => ({ x, y, z });
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
// Math.hypot boxes its arguments in V8; these do not allocate
const len3 = (x, y, z) => Math.sqrt(x * x + y * y + z * z);
const len2 = (x, z) => Math.sqrt(x * x + z * z);
const sideIndex = (side) => (side === 1 || side === "right" ? 1 : 0);

// scratch, shared by every player (step never runs twice at once)
const V = v3(), W = v3(), C = v3(), SPH = { x: 0, y: 0, z: 0, nx: 0, ny: 0, nz: 0 }, HIT = { t: 0, x: 0, y: 0, z: 0, nx: 0, ny: 0, nz: 0, collider: null };

function makeRope(i) {
  return {
    side: i, state: "idle", from: v3(), anchor: v3(), normal: v3(0, 1, 0), target: null,
    len: 0, lenTarget: 0, flyT: 0, flyDur: 0, taut: false, tension: 0, sticky: false, blockedT: 0, reeling: false,
    rate: 0, // when above 0, the length moves toward lenTarget this fast instead of cfg.lenRate (a phone rope that pulls you up)
    // internal: the catch, the stretch it leaves, how fast the rope pulls in, last step's state
    stretch: 0, catchT: 0, catchV: 0, catchLen: 0, pull: 0, L0: 0, wasTaut: false, acc: 0, _t: { tag: "", id: null },
    // easy swing: the line catches immediately, respects street clearance and pumps once at the bottom.
    easy: false, easyH: 0, pumped: false, prevY: 0,
  };
}
function idle(r) {
  r.state = "idle"; r.target = null; r.len = r.lenTarget = 0; r.flyT = r.flyDur = 0; r.rate = 0;
  r.taut = r.wasTaut = false; r.tension = 0; r.sticky = false; r.blockedT = 0; r.reeling = false;
  r.stretch = r.catchT = r.catchV = r.pull = r.acc = 0;
  r.easy = false; r.easyH = 0; r.pumped = false; r.prevY = 0;
}

/* ---------------- API ---------------- */
export function createPlayer(city, cfg = SWING) {
  const s = city.start, pre = COMFORT.presets[COMFORT.defaultPreset];
  const P = {
    city, cfg,
    pos: v3(s.x, s.y, s.z), vel: v3(), onGround: false, ground: null, lastSafe: v3(s.x, s.y, s.z),
    chest: cfg.chestH, // a constant scaled by the calibrated height (main sets it), never tracked
    speedCap: pre.speedCap, fallCap: pre.fallCap,
    frozen: false, dead: null,
    ropes: [makeRope(0), makeRope(1)], events: [], yankCool: [0, 0],
    // internal: the part of vel the rope winch adds this step, time since the last reel/yank/stick input,
    // time in the air, bump cooldown, and the speed of the last step's move (for the tests)
    pullVel: v3(), quietT: 0, airT: 0, bumpCool: 0, stepSpeed: 0,
    // wall climbing (only with cfg.climb): the wall you hold { nx, nz } or null, the time before you can grab again,
    // and this step's chest contact with a wall
    wall: null, wallCool: 0, wallRun: null, wallHit: null, gliding: false, touch: { on: false, impact: false, nx: 0, nz: 0, into: 0, speed: 0 },
  };
  settle(P);
  return P;
}

// Put the body somewhere new: no speed, no ropes, alive again.
export function teleport(P, x, y, z) {
  P.pos.x = x; P.pos.y = y; P.pos.z = z;
  P.vel.x = P.vel.y = P.vel.z = 0;
  P.pullVel.x = P.pullVel.y = P.pullVel.z = 0;
  for (const r of P.ropes) idle(r);
  P.dead = null; P.quietT = 0; P.airT = 0; P.stepSpeed = 0; P.wall = null; P.wallCool = 0; P.wallHit = null; P.bumpCool = 0; P.roll = 0; P.wallRun = null; P.gliding = false;
  settle(P);
  P.events.push({ type: "respawn" });
}

// Stand on whatever is right under the feet (within 5 cm), or be in the air.
function settle(P) {
  const { city, pos } = P;
  const tb = city.topBelow(pos.x, pos.y + 0.05, pos.z, FOOT_R);
  let top = tb ? tb.y : -Infinity, col = tb ? tb.collider : null;
  if (!city.isWater(pos.x, pos.z)) { const g = city.groundY(pos.x, pos.z); if (g > top) { top = g; col = null; } }
  P.onGround = top >= pos.y - 0.05;
  P.ground = P.onGround ? col : null;
  if (P.onGround) { pos.y = top; if (col) { P.lastSafe.x = pos.x; P.lastSafe.y = pos.y; P.lastSafe.z = pos.z; } }
}

// A short line aimed at a structure that is in rope range but past 16 body-heights.
// Chase view on the start roof uses it so the gold-ring lesson still swings. The
// anchor stays inside that cap. Open water and the empty sky above the city do not.
export function swingAssist(P, dx, dz, from) {
  if (!P || !P.city || P.city.isWater(P.pos.x, P.pos.z)) return null;
  const H = (P.cfg && P.cfg.bodyH) || SWING.bodyH, cap = 16 * H;
  const hl = len2(dx, dz) || 1;
  dx /= hl; dz /= hl;
  const cx = P.pos.x, cy = P.pos.y + (P.chest || 0), cz = P.pos.z;
  const range = P.cfg.ropeRange * P.cfg.rangeGrace;
  // The roof under the chest counts. Open water and the sky above the city do not.
  if (!(P.city.nearestSurface(cx, cy, cz, range) <= range)) return null;
  const fx = from && Number.isFinite(from.x) ? from.x : cx;
  const fy = from && Number.isFinite(from.y) ? from.y : cy;
  const fz = from && Number.isFinite(from.z) ? from.z : cz;
  const vx = dx * 10 * H, vy = 12 * H - (P.chest || 0), vz = dz * 10 * H;
  const span = len3(vx, vy, vz), reach = cap - len3(fx - cx, fy - cy, fz - cz);
  if (!(span > 0) || !(reach > 1.2)) return null;
  const k = Math.min(1, reach / span);
  const x = cx + vx * k, y = cy + vy * k, z = cz + vz * k;
  // Name the tower the lesson faces when it is in range, so the line is not anonymous.
  const toward = P.city.goldRing;
  const hit = toward ? P.city.raycast(cx, cy, cz, toward.x - cx, toward.y - cy, toward.z - cz, range, {}) : null;
  const piece = hit && hit.collider;
  return {
    x, y, z, nx: 0, ny: -1, nz: 0,
    tag: piece && piece.tag || "building", id: piece ? piece.id : -1, bid: piece ? bidOf(piece) : -1,
    assist: true, easy: true, easyH: H, valid: true, same: false, special: false,
  };
}

// Shoot a cup from `from` at a target { x, y, z, nx, ny, nz, tag, id } (from ropes.aim). It lands after flyDur.
export function fire(P, side, from, target) {
  // A miss must not release the other grip, dismount a wall or arm a kick.
  if (!target || target.valid === false || target.sky || target.tag === "sky" || target.id === "sky" ||
      !Number.isFinite(target.x) || !Number.isFinite(target.y) || !Number.isFinite(target.z)) return null;
  // assist is the short lesson line: it is aimed at a real structure, not lying on one.
  if (!target.assist && (target.easy != null || target.pad) && !onStructure(P, target)) return null;
  const i = sideIndex(side), r = P.ropes[i], c = P.cfg;
  if (P.wall) leaveWall(P, c.climb.ropeOff, "rope");
  if (r.state !== "idle") release(P, i);
  r.state = "flying";
  r.from.x = from.x; r.from.y = from.y; r.from.z = from.z;
  r.anchor.x = target.x; r.anchor.y = target.y; r.anchor.z = target.z;
  r.normal.x = target.nx ?? 0; r.normal.y = target.ny ?? 1; r.normal.z = target.nz ?? 0;
  r._t.tag = target.tag || "building"; r._t.id = target.id ?? null;
  r.target = r._t;
  const d = len3(target.x - from.x, target.y - from.y, target.z - from.z);
  r.flyT = 0;
  r.flyDur = Math.min(d / c.cupSpeed, c.flyMax);
  return r;
}

// Easy swing lands on this step. hgt is the hero's height, the unit of ground clearance.
export function armEasy(r, hgt) {
  r.easy = true; r.easyH = hgt > 0 ? hgt : SWING.bodyH; r.pumped = false; r.prevY = 0; r.flyDur = 0;
  return r;
}

// A point ahead of the rider guides the search, but only a surface or
// an explicit mission target can be returned. Callers copy this scratch result.
const EASY_OUT = { x: 0, y: 0, z: 0, nx: 0, ny: -1, nz: 0, tag: "building", id: -1, bid: -1, easy: true, easyH: 1.8, valid: true, same: false, special: false };
// Closest point on a collider, and the outward normal. d is 0 when the query is inside. Null when farther than R.
function faceOf(c, x, y, z, R) {
  if (c.type === "box") {
    const qx = x < c.minX ? c.minX : x > c.maxX ? c.maxX : x;
    const qy = y < c.minY ? c.minY : y > c.maxY ? c.maxY : y;
    const qz = z < c.minZ ? c.minZ : z > c.maxZ ? c.maxZ : z;
    const dx = x - qx, dy = y - qy, dz = z - qz, d2 = dx * dx + dy * dy + dz * dz;
    if (d2 > 1e-8) {
      const d = Math.sqrt(d2);
      if (d > R) return null;
      return { d, x: qx, y: qy, z: qz, nx: dx / d, ny: dy / d, nz: dz / d };
    }
    const faces = [
      [x - c.minX, c.minX, y, z, -1, 0, 0], [c.maxX - x, c.maxX, y, z, 1, 0, 0],
      [y - c.minY, x, c.minY, z, 0, -1, 0], [c.maxY - y, x, c.maxY, z, 0, 1, 0],
      [z - c.minZ, x, y, c.minZ, 0, 0, -1], [c.maxZ - z, x, y, c.maxZ, 0, 0, 1],
    ];
    let b = 0;
    for (let i = 1; i < 6; i++) if (faces[i][0] < faces[b][0]) b = i;
    const f = faces[b];
    return { d: 0, x: f[1], y: f[2], z: f[3], nx: f[4], ny: f[5], nz: f[6] };
  }
  const ex = x - c.x, ez = z - c.z, horiz = Math.hypot(ex, ez);
  const yTop = y > c.y1, yBot = y < c.y0;
  if (horiz > c.r || yTop || yBot) {
    const ux = horiz > 1e-8 ? ex / horiz : 1, uz = horiz > 1e-8 ? ez / horiz : 0;
    const px = c.x + ux * Math.min(horiz, c.r), pz = c.z + uz * Math.min(horiz, c.r);
    const py = yTop ? c.y1 : yBot ? c.y0 : y;
    const vx = x - px, vy = y - py, vz = z - pz, d = Math.hypot(vx, vy, vz);
    if (d > R) return null;
    const n = d > 1e-8 ? d : 1;
    return { d, x: px, y: py, z: pz, nx: vx / n, ny: vy / n, nz: vz / n };
  }
  const side = c.r - horiz, up = c.y1 - y, down = y - c.y0;
  if (side <= up && side <= down) {
    const ux = horiz > 1e-8 ? ex / horiz : 1, uz = horiz > 1e-8 ? ez / horiz : 0;
    return { d: 0, x: c.x + ux * c.r, y, z: c.z + uz * c.r, nx: ux, ny: 0, nz: uz };
  }
  if (up <= down) return { d: 0, x, y: c.y1, z, nx: 0, ny: 1, nz: 0 };
  return { d: 0, x, y: c.y0, z, nx: 0, ny: -1, nz: 0 };
}
// Merely naming a building does not make an air point a valid catch.
// Compare to the surface itself, including points inside the solid.
function onStructure(P, p) {
  const c = P.city.colliders[p.id];
  if (!c || p.sky || p.tag === "sky") return false;
  const f = faceOf(c, p.x, p.y, p.z, .01);
  return !!f && len3(f.x - p.x, f.y - p.y, f.z - p.z) <= .01;
}
function reachableMark(P, p, limit, avoid) {
  if (!p || !onStructure(P, p) || bidOf(P.city.colliders[p.id]) === avoid) return false;
  const x = P.pos.x, y = P.pos.y + P.chest, z = P.pos.z;
  const dx = p.x - x, dy = p.y - y, dz = p.z - z, d = len3(dx, dy, dz);
  return d <= limit && !P.city.raycast(x, y, z, dx, dy, dz, d - .01, HIT);
}
function takeFace(o, p) {
  o.x = p.x; o.y = p.y; o.z = p.z;
  o.nx = p.nx || 0; o.ny = p.ny || 0; o.nz = p.nz || 0;
  o.tag = p.tag || "building"; o.id = p.id; o.bid = p.bid != null ? p.bid : -1;
}
export function easyAnchor(P, dx, dz, opt) {
  const H = (P.cfg && P.cfg.bodyH) || SWING.bodyH;
  const hl = len2(dx, dz) || 1;
  dx /= hl; dz /= hl;
  const ahead = opt && opt.ahead != null ? opt.ahead : 10, up = opt && opt.up != null ? opt.up : 12, reach = opt && opt.reach != null ? opt.reach : 6;
  const avoid = opt && opt.avoid != null ? opt.avoid : undefined;
  const ax = P.pos.x + dx * ahead * H, ay = P.pos.y + up * H, az = P.pos.z + dz * ahead * H, R = reach * H;
  const o = EASY_OUT;
  o.easyH = H;
  // A nearby mission marker takes priority.
  const marked = opt && opt.marked;
  if (reachableMark(P, marked, 16 * H, avoid)) { takeFace(o, marked); return o; }
  const range = P.cfg.ropeRange * P.cfg.rangeGrace;
  // The search centre may lie inside a building, behind it or above its roof.
  // Trace from the rider to the candidate so the line stops at the near wall.
  const city = P.city;
  const eligible = avoid == null ? null : c => bidOf(c) !== avoid;
  if (city.nearestSurface(ax, ay, az, R, eligible, HIT) <= R) {
    const c = HIT.collider;
    const face = faceOf(c, ax, ay, az, R);
    if (face) {
      const x = P.pos.x, y = P.pos.y + P.chest, z = P.pos.z;
      const vx = face.x - x, vy = face.y - y, vz = face.z - z;
      const d = len3(vx, vy, vz);
      const hit = city.raycast(x, y, z, vx, vy, vz, d, HIT);
      const piece = hit ? hit.collider : c;
      const t = hit ? hit.t : d;
      if (t > 1.2 && t <= range && bidOf(piece) !== avoid) {
        takeFace(o, hit || face);
        o.id = piece.id; o.bid = bidOf(piece); o.tag = piece.tag || "building";
        return o;
      }
    }
  }
  const lesson = opt?.lesson;
  if (!reachableMark(P, lesson, range, avoid)) return null;
  takeFace(o, lesson);
  return o;
}

// Let go of an easy swing: the speed stays, and 10% of it is added forward and up.
export function easyBoost(P) {
  const v = P.vel, sp = len3(v.x, v.y, v.z);
  if (!(sp > 0.01)) return;
  const hs = len2(v.x, v.z), add = 0.1 * sp;
  if (hs > 0.05) { v.x += (v.x / hs) * add; v.z += (v.z / hs) * add; }
  v.y += add;
}

// Let go of a rope. Always works, even on a sticky one (the portal calls it at the burst).
export function release(P, side) {
  const r = P.ropes[sideIndex(side)], was = r.state, easy = r.easy;
  idle(r);
  if (was === "attached") P.events.push({ type: "detach", side: r.side, speed: len3(P.vel.x, P.vel.y, P.vel.z), easy });
}

/* ---------------- wall climbing ---------------- */
// Wall coordinates are outward, up and along (-nz, nx). Only the inward
// component is lost to the collision. Keep the other two on the contact step.
const approach = (v, target, delta) => v + clamp(target - v, -delta, delta);
function grab(P, vx, vy, vz, lateral, strafe) {
  const t = P.touch, cc = P.cfg.climb, rn = cc.run, l = len2(t.nx, t.nz);
  if (l < 1e-6) return;
  for (const r of P.ropes) if (r.state !== "idle") release(P, r.side);
  const w = P.wall = { nx: t.nx / l, nz: t.nz / l, into: t.into, settle: 0 };
  w.collider = P.city.raycast(P.pos.x, P.pos.y + P.chest, P.pos.z, -w.nx, 0, -w.nz,
    P.cfg.chestRadius + cc.reach, HIT)?.collider;
  const side = (-w.nz * vx + w.nx * vz) * cc.slideKeep;
  const slide = rn && vy < -rn.down;
  // Do not turn sideways speed into vertical thrust. A descending catch
  // brakes against the wall instead of redirecting the fall straight up.
  const speed = !rn ? 0 : Math.min(rn.max, slide ? -vy * .85 : len2(t.into, Math.max(0, vy)) * rn.keep);
  const moving = !P.onGround && rn && (slide || len2(t.into, Math.max(0, vy)) >= rn.min);
  P.wallRun = moving ? { speed, dir: slide ? -1 : 1, side } : null;
  if (!moving && !P.onGround) w.settle = .10;
  const carry = P.onGround ? 0 : side;
  P.vel.x = -w.nz * carry; P.vel.z = w.nx * carry;
  P.vel.y = moving ? P.wallRun.dir * speed : P.onGround ? 0 : vy;
  P.gliding = false;
  P.pullVel.x = P.pullVel.y = P.pullVel.z = 0;
  P.onGround = false; P.ground = null; P.airT = 0;
  P.events.push({ type: "cling", nx: w.nx, nz: w.nz, impact: t.impact });
  if (lateral && canTraverse(w)) {
    P.vel.y = vy;
    startTraverse(P, -w.nz * vx + w.nx * vz, strafe);
  } else if (moving) P.events.push({ type: "wallrun", speed, dir: P.wallRun.dir, side });
}
// Let go of the wall with a push out from it and up (m/s).
function leaveWall(P, push, why) {
  const w = P.wall, run = P.wallRun;
  const side = run ? run.side : 0;
  P.wall = null; P.wallRun = null;
  P.wallCool = P.cfg.climb.regrab;
  // During a corner the actual direction of travel can differ from the
  // wall frame. Carry that velocity into the cast, even midway through.
  if (run?.lateral) {
    const turn = run.corner;
    if (turn && turn.t >= .5 && P.vel.x * turn.tx + P.vel.z * turn.tz < 0) {
      // The last half of the stride curves back *toward* the next wall.
      // On a cast or jump spend that return speed along the new face.
      P.vel.x = -turn.nx * Math.abs(side) + turn.tx * push.out;
      P.vel.z = -turn.nz * Math.abs(side) + turn.tz * push.out;
    } else {
      P.vel.x += w.nx * push.out; P.vel.z += w.nz * push.out;
    }
  } else {
    P.vel.x = w.nx * push.out - w.nz * side; P.vel.z = w.nz * push.out + w.nx * side;
  }
  P.vel.y = why === "rope" && run ? Math.max(push.up, P.vel.y * (run.lateral ? 1 : .8)) : push.up;
  P.pullVel.x = P.pullVel.y = P.pullVel.z = 0;
  P.events.push({ type: "unclimb", why });
}
function canTraverse(w) {
  return w.collider?.type === "box" && w.collider.tag === "building" && Math.abs(w.nx * w.nz) < .0001;
}

// A held lateral input is local to the wall. Lock the stick sign on entry
// so that following the runner with the camera cannot reverse the controls.
function startTraverse(P, signedSpeed, strafe) {
  const w = P.wall, sign = Math.sign(signedSpeed);
  w.settle = 0;
  P.wallRun = { lateral:true, side:signedSpeed, speed:0, dir:0, corner:null,
    axis:strafe ? Math.sign(strafe) * sign : -1, coast:0 };
  P.vel.x = -w.nz * signedSpeed; P.vel.z = w.nx * signedSpeed;
  P.events.push({ type:"wallrun", dir:0, speed:Math.abs(signedSpeed), side:signedSpeed });
}

// One outside stride, measured in metres. Push away from the first face,
// pass outside the corner, then plant on the second face. Mirror the first
// cubic for the second half. Sample by travelled distance, not by curve time.
function planCorner(P, box, sign, lead) {
  const { pos, wall:w, cfg:c, city } = P, { nx, nz } = w;
  const tx = -nz * sign, tz = nx * sign;
  const x = nx > 0 || tx > 0 ? box.maxX : box.minX;
  const z = nz > 0 || tz > 0 ? box.maxZ : box.minZ;
  const r = c.chestRadius + c.climb.gap;
  const length = nx ? box.maxX - box.minX : box.maxZ - box.minZ;
  if (length < 2 * lead + .1 || lead < -.001) return null;
  // Verify the second face belongs to this building. A street gap, an
  // end panel or an obstructing neighbour cannot provide the next step.
  const face = city.raycast(x - nx * lead + tx * r, pos.y + P.chest, z - nz * lead + tz * r,
    -tx, 0, -tz, r + .05, HIT);
  if (face?.collider !== box || face.nx * tx + face.nz * tz < .99) return null;
  const path = [];
  let distance = 0, px = pos.x, pz = pos.z;
  const gap = (pos.x - x) * nx + (pos.z - z) * nz;
  const count = 32;
  for (let i = 0; i <= count; i++) {
    const back = i > count / 2, t = 2 * Math.min(i, count - i) / count, u = 1 - t;
    const a = (back ? r : gap) * u * u * (1 + 2 * t) + 3 * u * t * t * 1.48 + .74 * t * t * t;
    const b = -lead * u * u * (u + 1.35 * t) - .3 * u * t * t + .74 * t * t * t;
    const ax = x + nx * (back ? b : a) + tx * (back ? a : b);
    const az = z + nz * (back ? b : a) + tz * (back ? a : b);
    if (city.collideSphere(ax, pos.y + P.chest, az, c.chestRadius - .001)) return null;
    distance += len2(ax - px, az - pz);
    path.push({ x:ax, z:az, distance });
    px = ax; pz = az;
  }
  return { x, z, nx, nz, sign, tx, tz, path, length:distance, distance:0, i:1, t:0 };
}

function traverse(P, h, up, drive) {
  const { wall:w, wallRun:run, city, pos, cfg:c } = P;
  const cc = c.climb, pace = cc.traverse, sign = Math.sign(run.side);
  const box = w.collider, r = c.chestRadius + cc.gap;
  if (drive > .32) run.coast = 0;
  else run.coast += h;
  let speed = Math.abs(run.side);
  if (!run.corner && (run.coast > pace.coast || drive < -.3 || Math.abs(up) > .85 && drive < .25)) {
    speed = Math.max(0, speed - (drive < -.3 ? 44 : 27) * h);
    if (speed <= cc.speed) {
      P.wallRun = null; w.settle = .14; w.drive = 0;
      return false;
    }
  } else if (drive > .32 && speed < pace.cruise) {
    speed = Math.min(pace.cruise, speed + pace.accel * h);
  }
  run.side = sign * speed;
  const step = speed * h;
  const vy = approach(P.vel.y, up * cc.speed, 24 * h);
  const y = pos.y + vy * h;
  let x = pos.x - w.nz * sign * step, z = pos.z + w.nx * sign * step;
  if (!run.corner) {
    const tx = -w.nz * sign, tz = w.nx * sign;
    const left = tx ? (tx > 0 ? box.maxX - pos.x : pos.x - box.minX)
      : (tz > 0 ? box.maxZ - pos.z : pos.z - box.minZ);
    if (left <= pace.lead && !run.blocked) {
      run.corner = planCorner(P, box, sign, left);
      run.blocked = !run.corner;
    }
  }
  const turn = run.corner;
  let nx = w.nx, nz = w.nz;
  if (turn) {
    const d = turn.distance += step;
    const { path, length } = turn;
    while (turn.i < path.length - 1 && path[turn.i].distance < d) turn.i++;
    const a = path[turn.i - 1], b = path[turn.i], k = (d - a.distance) / (b.distance - a.distance);
    x = a.x + (b.x - a.x) * k; z = a.z + (b.z - a.z) * k;
    const t = turn.t = Math.min(1, d / length);
    const angle = t * t * (3 - 2 * t) * Math.PI / 2;
    nx = turn.nx * Math.cos(angle) + turn.tx * Math.sin(angle);
    nz = turn.nz * Math.cos(angle) + turn.tz * Math.sin(angle);
    if (d >= length) {
      nx = turn.tx; nz = turn.tz;
      x = b.x - turn.nx * (d - length); z = b.z - turn.nz * (d - length);
      run.corner = null;
      P.events.push({ type:"wallcorner", nx, nz, speed });
    }
  } else {
    const hit = city.raycast(x, y + P.chest, z, -nx, 0, -nz, r + .05, HIT);
    if (hit?.collider !== box || hit.nx * nx + hit.nz * nz < .99) {
      leaveWall(P, { out:0, up:vy }, "edge");
      return true;
    }
    const adjust = clamp(r - hit.t, -.8 * h, .8 * h);
    x += nx * adjust; z += nz * adjust;
  }
  if (y + P.chest > box.maxY || y + P.chest < box.minY || y < city.groundY(x,z) ||
      city.collideSphere(x, y + P.chest, z, c.chestRadius - .001) ||
      city.collideSphere(x, y + .5, z, c.kneeRadius - .001) ||
      city.collideSphere(x, y + cc.head, z, cc.headR)) {
    leaveWall(P, { out:0, up:vy }, "edge");
    return true;
  }
  w.nx = nx; w.nz = nz;
  const dx = x - pos.x, dz = z - pos.z;
  const scale = speed / Math.max(.00001, len2(dx, dz));
  P.vel.x = dx * scale; P.vel.z = dz * scale; P.vel.y = vy;
  pos.x = x; pos.y = y; pos.z = z;
  P.stepSpeed = len2(speed, vy); P.airT = 0;
  return true;
}

// Resolve a free climb, a vertical run or a sideways run in the wall frame.
function climb(P, h, inp) {
  const cc = P.cfg.climb, w = P.wall, pos = P.pos, city = P.city, rad = P.cfg.chestRadius;
  const RN = cc.run;
  let run = P.wallRun;
  if (inp && inp.jump) {
    // off a wall run: a big leap, more the faster the run
    if (run) {
      const lift = run.dir > 0 ? RN.jump.k * run.speed : 0;
      leaveWall(P, { out: RN.jump.out, up: Math.min(RN.jump.max, cc.jump.up + lift) }, "leap");
    }
    else leaveWall(P, cc.jump, "jump");
    P.stepSpeed = 0; return;
  }
  const cl = inp && inp.climb;
  let up = cl ? clamp(cl.up || 0, -1, 1) : 0, side = cl ? clamp((cl.x || 0) * -w.nz + (cl.z || 0) * w.nx, -1, 1) : 0;
  const strafe = cl?.strafe || 0;
  if (run?.lateral) {
    const wish = cl?.strafe != null ? strafe * run.axis : side;
    if (traverse(P, h, up, wish * Math.sign(run.side))) return;
    run = null;
  }
  if ((!run || run.dir > 0) && cc.traverse && canTraverse(w)) {
    const wish = Math.abs(strafe) > Math.abs(side) ? (side ? Math.sign(side) * Math.abs(strafe) : -strafe) : side;
    if (Math.abs(wish) > .82 && Math.abs(up) < .4) {
      w.drive = (Math.sign(w.drive) === Math.sign(wish) ? w.drive : 0) + Math.sign(wish) * h;
      if (Math.abs(w.drive) > cc.traverse.hold + 1e-6) {
        // A runner can bank sideways before the upward stride ends.
        // Keep the rising velocity and any speed already in that direction.
        const direction = Math.sign(wish);
        const along = -w.nz * P.vel.x + w.nx * P.vel.z;
        startTraverse(P, direction * Math.max(cc.speed, direction * along), strafe);
        traverse(P, h, up, Math.abs(wish));
        return;
      }
    } else w.drive = 0;
  }
  const l = len2(up, side);
  const scale = cc.speed / Math.max(1, l);
  up *= scale; side *= scale;
  if (run) {
    // Gradually hand control to the climb input. Opposing input plants
    // the feet early. A downward slide is much shorter than a run up.
    const brake = up * run.dir < -2 ? RN.brake * 2 : run.dir < 0 ? RN.brake : RN.decay;
    run.speed = Math.max(0, run.speed - brake * h);
    run.side = approach(run.side, side, RN.steer * h);
    if (run.speed > cc.speed || Math.abs(run.side) > cc.speed) {
      side = run.side;
      up = run.dir * run.speed;
    } else {
      P.wallRun = null;
      w.settle = .14;
    }
  }
  if (w.settle > 0) {
    const mix = Math.min(1, h / w.settle);
    const along = -w.nz * P.vel.x + w.nx * P.vel.z;
    up = P.vel.y + (up - P.vel.y) * mix;
    side = along + (side - along) * mix;
    w.settle = Math.max(0, w.settle - h);
    if (w.settle < 1e-6) w.settle = 0;
  }
  const x0 = pos.x, y0 = pos.y, z0 = pos.z;
  let nx = x0 - w.nz * side * h, ny = y0 + up * h, nz = z0 + w.nx * side * h;
  // a ceiling over the head on the way up (a deck, a ledge, a collar): swing out on to its outer face and climb on
  if (up > 0 && city.collideSphere(nx, ny + cc.head, nz, cc.headR, SPH) && SPH.ny < -0.5) {
    if (!aroundLip(P, nx, ny, nz)) { ny = y0; nx = x0; nz = z0; } else { P.stepSpeed = len3(pos.x - x0, pos.y - y0, pos.z - z0) / h; return; }
  }
  // the wall at the new chest height, straight in
  const hit = city.raycast(nx, ny + P.chest, nz, -w.nx, 0, -w.nz, rad + cc.reach, HIT);
  if (hit && Math.abs(hit.ny) < cc.wallY) {
    w.collider = hit.collider;
    // At a corner the inward ray can hit either adjoining plane. Follow
    // the closest point of the rounded body instead of snapping by one radius.
    const radius = rad + cc.gap, probe = radius + .02;
    let distance = hit.t;
    if (hit.nx * w.nx + hit.nz * w.nz < .999 &&
        city.collideSphere(nx, ny + P.chest, nz, probe, SPH) && Math.abs(SPH.ny) < cc.wallY) {
      distance = probe - len2(SPH.x - nx, SPH.z - nz);
      const hl = len2(SPH.nx, SPH.nz);
      w.nx = SPH.nx / hl; w.nz = SPH.nz / hl;
    } else {
      const hl = len2(hit.nx, hit.nz);
      w.nx = hit.nx / hl; w.nz = hit.nz / hl;
      distance *= hl;
    }
    const adjust = Math.max(rad - distance, clamp(radius - distance, -.8 * h, .8 * h));
    nx += w.nx * adjust; nz += w.nz * adjust;
  } else if (P.wallRun && Math.abs(side) > cc.speed &&
      city.raycast(x0, ny + P.chest, z0, -w.nx, 0, -w.nz, rad + cc.reach, HIT)) {
    // The face ends beside us. Run clear of its edge instead of pinning
    // the rider to the last centimetre of an imaginary continuing wall.
    leaveWall(P, { out: 0, up }, "edge");
    pos.x = nx; pos.y = ny; pos.z = nz;
    P.stepSpeed = len2(side, up);
    return;
  } else if (up > 0) {
    // past the top edge: step on to the roof if there is one close over the chest
    const fx = nx - w.nx * (rad + cc.inset), fz = nz - w.nz * (rad + cc.inset);
    const tb = city.topBelow(fx, ny + P.chest + cc.mantle, fz, FOOT_R);
    if (tb && tb.y > ny - 0.5 && P.wallRun && P.wallRun.speed >= RN.top) {
      // a fast run off the top of a wall (a spire, a parapet): up into the air, a little over the roof
      const sp = P.wallRun.speed;
      P.wall = null; P.wallRun = null; P.wallCool = cc.regrab;
      pos.x = x0; pos.y = y0; pos.z = z0; // (no step this frame: the leap starts from where the run reached)
      P.vel.x = -w.nx * 2.5 - w.nz * side; P.vel.y = sp * RN.leap; P.vel.z = -w.nz * 2.5 + w.nx * side;
      P.pullVel.x = P.pullVel.y = P.pullVel.z = 0;
      P.stepSpeed = sp; P.airT = 0;
      P.events.push({ type: "leap", speed: P.vel.y });
      return;
    }
    if (tb && tb.y > ny - 0.5) {
      pos.x = fx; pos.y = tb.y; pos.z = fz;
      P.wallRun = null;
      const col = tb.collider;
      P.wall = null; P.wallCool = cc.regrab;
      P.vel.x = P.vel.y = P.vel.z = 0;
      P.onGround = true; P.ground = col;
      P.lastSafe.x = pos.x; P.lastSafe.y = pos.y; P.lastSafe.z = pos.z;
      P.stepSpeed = len3(pos.x - x0, pos.y - y0, pos.z - z0) / h;
      P.events.push({ type: "mantle" });
      return;
    }
    nx = x0; ny = y0; nz = z0; // an overhang: hold still
  } else { nx = x0; nz = z0; } // a corner: no further sideways (down still works)
  // climbing down, the feet reach a roof or the street below: stand there
  const tb = city.topBelow(nx, y0 + 0.05, nz, FOOT_R);
  let top = tb ? tb.y : -Infinity, col = tb ? tb.collider : null;
  if (!city.isWater(nx, nz)) { const g = city.groundY(nx, nz); if (g > top) { top = g; col = null; } }
  if (ny < top) ny = top;
  if (up < 0 && ny <= top) {
    ny = top;
    P.wall = null; P.wallRun = null; P.wallCool = cc.regrab;
    P.onGround = true; P.ground = col;
    P.events.push({ type: "unclimb", why: "ground" });
  }
  P.vel.x = (nx - x0) / h; P.vel.y = (ny - y0) / h; P.vel.z = (nz - z0) / h;
  P.pullVel.x = P.pullVel.y = P.pullVel.z = 0;
  pos.x = nx; pos.y = ny; pos.z = nz;
  P.stepSpeed = len3(P.vel.x, P.vel.y, P.vel.z);
  P.airT = 0;
}

// Under an overhang: find its outer face straight out from the wall, a little over the chest, and hold on there.
// False when there is none in reach or no room beside it.
function aroundLip(P, x, y, z) {
  const cc = P.cfg.climb, w = P.wall, city = P.city, rad = P.cfg.chestRadius, yc = y + P.chest + cc.lip;
  const far = cc.lipReach;
  const hit = city.raycast(x + w.nx * far, yc, z + w.nz * far, -w.nx, 0, -w.nz, far, HIT);
  // the face must stand out past the wall you hold (which is rad + gap in from the body)
  if (!hit || Math.abs(hit.ny) > cc.wallY || far - hit.t + rad + cc.gap < 0.1) return false;
  const hl = len2(hit.nx, hit.nz), nx = hit.nx / hl, nz = hit.nz / hl;
  const px = hit.x + nx * (rad + cc.gap), pz = hit.z + nz * (rad + cc.gap), py = yc - P.chest;
  if (city.collideSphere(px, yc, pz, rad - 0.02) || city.collideSphere(px, py + cc.head, pz, cc.headR)) return false;
  P.pos.x = px; P.pos.y = py; P.pos.z = pz;
  w.nx = nx; w.nz = nz;
  P.vel.x = P.vel.y = P.vel.z = 0;
  P.events.push({ type: "lip" });
  return true;
}

/* ---------------- ropes ---------------- */
function attach(P, r) {
  const c = P.cfg, d = len3(r.anchor.x - C.x, r.anchor.y - C.y, r.anchor.z - C.z);
  r.state = "attached";
  // the rope starts at the distance and settles 3 % shorter: a small tug, never a pop.
  // An easy swing starts at the actual distance. If the bottom of the
  // arc would put the feet under 1.5 body-heights, the rope shortens until the bottom sits on that line.
  let L = Math.max(c.minRopeLen, d), target = Math.max(c.minRopeLen, d * c.attachLengthFactor);
  if (r.easy) {
    const H = r.easyH || c.bodyH || SWING.bodyH;
    const gy = P.city.isWater(P.pos.x, P.pos.z) ? 0 : P.city.groundY(P.pos.x, P.pos.z);
    const maxL = r.anchor.y - P.chest - (gy + 1.5 * H);
    L = Math.max(c.minRopeLen, Math.min(d, maxL));
    target = L;
    r.pumped = false;
  }
  r.len = L;
  r.lenTarget = target;
  r.stretch = r.catchT = r.pull = r.acc = 0; r.taut = r.wasTaut = false; r.tension = 0; r.blockedT = 0;
  if (r.target.tag === "crack") r.sticky = true;
  P.events.push({ type: "attach", side: r.side, target: { tag: r.target.tag, id: r.target.id } });
}

// Lower lenTarget. A slack rope first takes in its slack, so a reel acts at once.
function shorten(P, r, amount) {
  if (!(amount > 0)) return;
  const min = P.cfg.minRopeLen, d = len3(C.x - r.anchor.x, C.y - r.anchor.y, C.z - r.anchor.z);
  if (d < r.len + r.stretch - 0.01) { r.len = Math.max(min, d); r.stretch = 0; r.lenTarget = Math.min(r.lenTarget, r.len); }
  r.lenTarget = Math.max(min, r.lenTarget - amount);
}

// The rope state machine for one hand: fly, attach, release, yank, hand over hand, reel. Frozen runs only
// the first four and changes no speed or length.
function ropeInput(P, i, hand, h) {
  const r = P.ropes[i], c = P.cfg;
  r.reeling = false;
  if (r.state === "idle") return;
  if (!(hand && hand.holding) && !r.sticky) { release(P, i); return; }
  if (r.state === "flying") {
    r.flyT += h;
    if (r.flyT < r.flyDur) return;
    attach(P, r);
  }
  if (!hand) return;
  // u: unit vector from the hand to the anchor. Pulling the hand back (away from the anchor) is a positive pull.
  const hp = hand.pos || C;
  let ux = r.anchor.x - hp.x, uy = r.anchor.y - hp.y, uz = r.anchor.z - hp.z;
  const ul = len3(ux, uy, uz);
  if (ul < 1e-6) return;
  ux /= ul; uy /= ul; uz /= ul;
  const vr = hand.velRel;
  const pull = hand.yank > 0 ? hand.yank : vr ? -(vr.x * ux + vr.y * uy + vr.z * uz) : 0;
  const special = SPECIAL[r.target.tag] === true;
  if (pull > c.yank.threshold && P.yankCool[i] <= 0) {
    const strength = pull - c.yank.threshold;
    P.yankCool[i] = c.yank.cooldown;
    P.quietT = 0;
    P.events.push({ type: "yank", side: i, strength, target: { tag: r.target.tag, id: r.target.id }, pump: special && strength >= GAME.pumpMin });
    if (!special && !P.frozen) {
      const dv = Math.min(c.yank.maxDV, c.yank.gain * strength);
      V.x += ux * dv; V.y += uy * dv; V.z += uz * dv;
      shorten(P, r, c.yank.shorten);
    }
  }
  if (P.frozen) return;
  if (!special && pull > 0) shorten(P, r, pull * h * c.handOverHandGain);
  // the grip reels; a resting finger (grip up to 0.2) does nothing
  const k = clamp(((hand.grip || 0) - 0.2) / 0.7, 0, 1);
  if (k > 0) { shorten(P, r, c.reelSpeedMax * k * h); r.reeling = true; P.quietT = 0; }
}

// The rope constraint on the chest, on velocities, so the body only ever moves by vel × h.
// - Static part (on the momentum V): keep the chest inside the sphere of last step's length. The correction
//   points along the current rope direction, which keeps a pendulum's energy (research: 0.2 % over 5 swings).
// - Winch part (in W): when the rope shortens (the attach tug, a reel, a yank's shorten, hand over hand, a
//   stretch coming back) it pulls the chest in at that speed. W is not momentum: it is gone next step, so
//   the body stops moving in when the rope stops shortening (no yo-yo).
// - Catch: a slack rope that goes taut with a jolt removes the outward speed over catchTime and gives up to 1 m.
// While an easy rope holds, the feet stay at least 1.5 body-heights off the ground. Shortening is immediate:
// a lenTarget that trails the length would let one arc scrape before the winch caught up.
function keepClear(P, r) {
  if (!r.easy) return;
  const H = r.easyH || SWING.bodyH;
  const gy = P.city.isWater(P.pos.x, P.pos.z) ? 0 : P.city.groundY(P.pos.x, P.pos.z);
  const cap = Math.min(r.len, r.anchor.y - P.chest - (gy + 1.5 * H));
  const L = Math.max(P.cfg.minRopeLen, cap);
  if (r.len > L) { r.len = L; r.lenTarget = Math.min(r.lenTarget, L); r.stretch = 0; }
}
function constrain(P, h) {
  const c = P.cfg;
  for (const r of P.ropes) {
    if (r.state !== "attached") continue;
    keepClear(P, r);
    const L0 = r.len + r.stretch;
    // the length holds still while a catch lasts, so the stretch it measures stays within 1 m
    if (r.catchT <= 0 && r.len > r.lenTarget) r.len = Math.max(r.lenTarget, r.len - (r.rate > 0 ? r.rate : c.lenRate) * h);
    if (r.rate > 0 && r.len <= r.lenTarget) r.rate = 0; // the fast pull ends where it arrives: a later reel or yank moves at lenRate
    if (r.catchT <= 0 && r.stretch > 0) r.stretch = Math.max(0, r.stretch - c.lenRate * h);
    r.pull = Math.max(0, L0 - r.len - r.stretch) / h;
    r.L0 = L0;
    r.wasTaut = r.taut;
    r.taut = false;
    r.acc = 0;
  }
  for (let it = 0; it < 2; it++) {
    for (const r of P.ropes) {
      if (r.state !== "attached") continue;
      const A = r.anchor;
      const ex = C.x - A.x, ey = C.y - A.y, ez = C.z - A.z, d = len3(ex, ey, ez);
      if (d < 1e-6) continue;
      const nx = ex / d, ny = ey / d, nz = ez / d;
      const Le = r.len + r.stretch;
      // where the momentum and the winch would take the chest
      const qx = ex + (V.x + W.x) * h, qy = ey + (V.y + W.y) * h, qz = ez + (V.z + W.z) * h;
      if (len3(qx, qy, qz) <= Le) continue;
      r.taut = true;
      const vr = V.x * nx + V.y * ny + V.z * nz;
      if (it === 0 && !r.wasTaut && r.catchT <= 0 && vr > CATCH_MIN) { r.catchT = c.catchTime; r.catchV = vr; r.catchLen = r.len; }
      if (r.catchT > 0) {
        // the outward speed fades to zero over catchTime; the rope never gives more than STRETCH
        const vmax = Math.min(r.catchV * (r.catchT / c.catchTime), (r.catchLen + STRETCH - d) / h);
        if (vr > vmax) { const k = vr - vmax; V.x -= nx * k; V.y -= ny * k; V.z -= nz * k; r.acc += k / h; }
        const dn = d + Math.min(vr, vmax) * h;
        r.stretch = clamp(dn - r.len, 0, STRETCH);
        continue;
      }
      // static: the momentum keeps the chest on last step's sphere
      const px = ex + V.x * h, py = ey + V.y * h, pz = ez + V.z * h, dp = len3(px, py, pz);
      if (dp > r.L0) { const k = (dp - r.L0) / h; V.x -= nx * k; V.y -= ny * k; V.z -= nz * k; r.acc += k / h; }
      // winch: pull the rest of the way to the new length (it carries the body; the static part holds its weight)
      const wx = ex + (V.x + W.x) * h, wy = ey + (V.y + W.y) * h, wz = ez + (V.z + W.z) * h, dw = len3(wx, wy, wz);
      if (dw > Le) { const k = (dw - Le) / h; W.x -= nx * k; W.y -= ny * k; W.z -= nz * k; }
    }
  }
  for (const r of P.ropes) if (r.catchT > 0) r.catchT = Math.max(0, r.catchT - h);
}

/* ---------------- step ---------------- */
// inp = { move: { x, z }, jump, hands: [{ pos, velRel, yank, grip, holding }, …] } (spec §4.3)
export function step(P, h, inp) {
  if (P.dead || !(h > 0)) return;
  const c = P.cfg, city = P.city, pos = P.pos;
  // the momentum is last step's velocity without the winch
  V.x = P.vel.x - P.pullVel.x; V.y = P.vel.y - P.pullVel.y; V.z = P.vel.z - P.pullVel.z;
  W.x = W.y = W.z = 0;
  C.x = pos.x; C.y = pos.y + P.chest; C.z = pos.z;
  P.yankCool[0] = Math.max(0, P.yankCool[0] - h);
  P.yankCool[1] = Math.max(0, P.yankCool[1] - h);
  P.bumpCool = Math.max(0, P.bumpCool - h);
  P.wallCool = Math.max(0, P.wallCool - h);
  P.touch.on = P.touch.impact = false;
  if (P.wallHit && (P.wallHit.age += h) >= .25) P.wallHit = null;
  P.quietT += h;
  const mv = inp && inp.move, mx = mv ? mv.x || 0 : 0, mz = mv ? mv.z || 0 : 0, ml = len2(mx, mz);
  if (ml > 0.15) P.quietT = 0;
  const hands = inp && inp.hands;
  ropeInput(P, 0, hands ? hands[0] : null, h);
  ropeInput(P, 1, hands ? hands[1] : null, h);
  if (P.frozen) { P.pullVel.x = P.pullVel.y = P.pullVel.z = 0; P.stepSpeed = 0; return; }
  if (P.wall) { climb(P, h, inp); return; }
  const attached = P.ropes[0].state === "attached" || P.ropes[1].state === "attached";

  /* ---- forces ---- */
  if (P.onGround) {
    // walk toward the wish at run speed; friction takes the rest away
    const mvs = c.moves;
    if (mvs && P.roll > 0) {
      // the landing roll: no walking, only a little friction, never slower than the roll's own speed
      P.roll = Math.max(0, P.roll - h);
      const f = Math.exp(-mvs.roll.friction * h), hs = len2(V.x, V.z);
      V.x *= f; V.z *= f;
      const want = mvs.roll.minSpeed * (P.roll > 0 ? 1 : 0);
      if (hs > 1e-3 && hs * f < want) { const k = want / (hs * f); V.x *= k; V.z *= k; }
    } else {
      // A swing with no stick walks toward the web at run speed. The first swing was built as a walk off the
      // start roof; friction used to eat a press that did not also hold forward, so the lesson asked for both.
      let wx = mx, wz = mz;
      if (ml <= 0.15) {
        let best = 0, bx = 0, bz = 0;
        for (const r of P.ropes) {
          if ((r.state !== "attached" && r.state !== "flying") || r.sticky || (r.target && SPECIAL[r.target.tag])) continue;
          const dx = r.anchor.x - pos.x, dz = r.anchor.z - pos.z, d = len2(dx, dz);
          if (d > best) { best = d; bx = dx / d; bz = dz / d; }
        }
        // already faster than a walk toward the web: leave that speed alone (a phone launch, a running start)
        if (best > 4 && V.x * bx + V.z * bz < c.ground.run) { wx = bx; wz = bz; }
      }
      const k = 1 - Math.exp(-c.ground.friction * h), run = c.ground.run * (mvs && inp && inp.sprint && ml > 0.15 ? mvs.sprint : 1);
      V.x += (wx * run - V.x) * k;
      V.z += (wz * run - V.z) * k;
    }
    V.y = 0;
    if (inp && inp.jump) { V.y = c.ground.jump; P.onGround = false; P.ground = null; }
  } else {
    V.y -= c.gravity * h;
    const s = len3(V.x, V.y, V.z), f = Math.max(0, 1 - c.quadDragC * s * h);
    V.x *= f; V.y *= f; V.z *= f;
    const G = c.moves && c.moves.glide;
    P.gliding = !!(G && inp && inp.glide && !attached && P.airT > G.minAir && V.y < 0.5);
    if (P.gliding) {
      // the glide: the fall eases to the sink rate, and what it stops turns into speed along the ground
      V.y += c.gravity * h; // the wings hold the weight: the fall eases to the sink rate, not past it
      const vy0 = V.y;
      V.y += (-G.sink - V.y) * (1 - Math.exp(-4 * h));
      const stopped = Math.max(0, V.y - vy0);
      let hs = len2(V.x, V.z), dx, dz;
      if (hs > 0.5) { dx = V.x / hs; dz = V.z / hs; } else if (ml > 0.1) { dx = mx / ml; dz = mz / ml; } else { dx = 0; dz = -1; }
      // the move input turns the glide
      if (ml > 0.1) {
        const cr = dx * (mz / ml) - dz * (mx / ml), dt = dx * (mx / ml) + dz * (mz / ml), ang = Math.atan2(cr, dt);
        const a = clamp(ang, -G.turn * h, G.turn * h), ca = Math.cos(a), sa = Math.sin(a);
        const ndx = dx * ca - dz * sa, ndz = dx * sa + dz * ca; dx = ndx; dz = ndz;
      }
      hs = clamp(hs + stopped * G.lift, 0, G.max);
      if (hs < G.min) hs = Math.min(G.min, hs + G.grow * h);
      V.x = dx * hs; V.z = dz * hs;
    } else if (ml > 0.01) {
      const a = attached ? c.airAccelAttached : c.airAccel;
      if ((V.x * mx + V.z * mz) / ml < c.airControlMaxSpeed) { V.x += mx * a * h; V.z += mz * a * h; }
    }
  }

  /* ---- ropes ---- */
  if (attached) constrain(P, h);
  // Easy swing: holding forward adds 15% speed once, as the arc passes its bottom (falling, then rising).
  if (attached && inp && inp.forward) {
    let once = false;
    for (const r of P.ropes) {
      if (once || r.state !== "attached" || !r.easy || r.pumped) continue;
      const ex = C.x - r.anchor.x, ey = C.y - r.anchor.y, ez = C.z - r.anchor.z, d = len3(ex, ey, ez);
      // under the anchor, and the fall has turned into a rise: the bottom, not the tug of the catch
      if (r.prevY < -1 && V.y + W.y >= 0 && len2(V.x, V.z) > 2 && d > 1 && -ey / d > 0.75) {
        V.x *= 1.15; V.y *= 1.15; V.z *= 1.15; W.x *= 1.15; W.y *= 1.15; W.z *= 1.15;
        r.pumped = true; once = true;
      }
    }
  }
  if (P.onGround) {
    // a rope that pulls up hard enough lifts you off; otherwise it only drags you along the roof
    if (V.y + W.y > 0.5) { P.onGround = false; P.ground = null; } else { V.y = 0; W.y = 0; }
  }

  // Dangle damping: a slow or short pendulum with no input sways in the sickness band, so calm it down.
  const dd = c.dangleDamp;
  if (attached && !P.onGround && P.quietT >= dd.after) {
    let r = null;
    for (const q of P.ropes) if (q.state === "attached" && (!r || q.len < r.len)) r = q;
    if (len3(V.x, V.y, V.z) < dd.speedBelow || r.len < dd.lenBelow) {
      const ex = C.x - r.anchor.x, ey = C.y - r.anchor.y, ez = C.z - r.anchor.z, d = len3(ex, ey, ez);
      if (d > 1e-6) {
        const nx = ex / d, ny = ey / d, nz = ez / d, vr = V.x * nx + V.y * ny + V.z * nz, f = Math.exp(-dd.perSec * h);
        V.x = nx * vr + (V.x - nx * vr) * f; V.y = ny * vr + (V.y - ny * vr) * f; V.z = nz * vr + (V.z - nz * vr) * f;
      }
    }
  }

  /* ---- caps ---- */
  const sp = len3(V.x + W.x, V.y + W.y, V.z + W.z);
  if (sp > P.speedCap) { const k = P.speedCap / sp; V.x *= k; V.y *= k; V.z *= k; W.x *= k; W.y *= k; W.z *= k; }
  if (V.y + W.y < -P.fallCap) V.y = -P.fallCap - W.y;

  /* ---- move ---- */
  const vx = V.x + W.x, vy = V.y + W.y, vz = V.z + W.z, y0 = pos.y;
  P.stepSpeed = len3(vx, vy, vz);
  pos.x += vx * h; pos.y += vy * h; pos.z += vz * h;

  /* ---- ground ---- */
  const water = city.isWater(pos.x, pos.z);
  if (!P.onGround) {
    if (vy <= 0) {
      // feet crossing down through a top (a roof, the deck, the expressway) or the street: land
      const tb = city.topBelow(pos.x, y0 + 0.02, pos.z, FOOT_R);
      let top = tb ? tb.y : -Infinity, col = tb ? tb.collider : null;
      if (!water) { const g = city.groundY(pos.x, pos.z); if (g > top) { top = g; col = null; } }
      if (pos.y <= top) land(P, top, col, -vy);
    }
  } else {
    const tb = city.topBelow(pos.x, pos.y + 0.05, pos.z, FOOT_R);
    let top = tb ? tb.y : -Infinity, col = tb ? tb.collider : null;
    if (!water) { const g = city.groundY(pos.x, pos.z); if (g > top) { top = g; col = null; } }
    if (top >= pos.y - 0.05) { pos.y = top; P.ground = col; } else { P.onGround = false; P.ground = null; } // walked off an edge
  }

  /* ---- walls: a chest sphere and a knee sphere ---- */
  wall(P, P.chest, c.chestRadius, vy);
  wall(P, 0.5, c.kneeRadius, vy);

  /* ---- wall contact in flat play ---- */
  if (c.climb && P.touch.on && !P.dead) {
    const t = P.touch, cc = c.climb;
    const direct = t.into >= cc.headOn * t.speed;
    const steer = -(mx * t.nx + mz * t.nz);
    const live = P.ropes.some((r, i) => r.state !== "idle" && hands?.[i]?.holding);
    if (t.into > 2 && !P.wallHit) P.wallHit = { nx:t.nx, nz:t.nz, into:t.into, age:0 };
    const along = -t.nz * vx + t.nx * vz, strafe = inp?.climb?.strafe || 0;
    const drive = -t.nz * mx + t.nx * mz;
    const lateral = cc.traverse && !P.onGround && Math.abs(along) >= cc.traverse.enter &&
      vy > -12 && drive * Math.sign(along) > .4 && (Math.abs(strafe) > .35 || !direct);
    if (!live && P.wallCool <= 0 && (P.onGround ? steer > .5 : lateral || t.speed < cc.brushSpeed || direct || steer > .6)) {
      grab(P, vx, vy, vz, lateral, strafe);
      return;
    }
  }

  /* ---- a rope that runs through a wall snaps only after the hand has let go ---- */
  // A held rope has no snap. The line is tested when it fires; a corner it clips later stays until the button lifts.
  C.x = pos.x; C.y = pos.y + P.chest; C.z = pos.z;
  for (const r of P.ropes) {
    if (r.state !== "attached") continue;
    const hand = inp && inp.hands && inp.hands[r.side];
    // pressed is the button or the finger. A phone tap latches holding so the rope stays out, and that is not a held rope.
    const down = hand && (hand.pressed != null ? hand.pressed : hand.holding);
    if (down) { r.blockedT = 0; continue; }
    const ex = r.anchor.x - C.x, ey = r.anchor.y - C.y, ez = r.anchor.z - C.z, d = len3(ex, ey, ez);
    if (d > 1.2 && city.raycast(C.x, C.y, C.z, ex, ey, ez, d - 0.6, HIT)) r.blockedT += h;
    else r.blockedT = 0;
    if (r.blockedT > c.snapBlocked) { idle(r); P.events.push({ type: "snap", side: r.side }); }
  }

  /* ---- rope tension (0..1) for the haptics and the look ---- */
  const kt = 1 - Math.exp(-h / 0.05);
  for (const r of P.ropes) {
    if (r.state !== "attached") continue;
    const want = r.taut ? clamp(r.acc / (TENSION_G * c.gravity), 0, 1) : 0;
    r.tension += (want - r.tension) * kt;
  }

  P.vel.x = V.x + W.x; P.vel.y = V.y + W.y; P.vel.z = V.z + W.z;
  for (const r of P.ropes) if (r.easy && r.state === "attached") r.prevY = P.vel.y;
  P.pullVel.x = W.x; P.pullVel.y = W.y; P.pullVel.z = W.z;
  P.airT = P.onGround ? 0 : P.airT + h;
  if (P.onGround && P.ground) { P.lastSafe.x = pos.x; P.lastSafe.y = pos.y; P.lastSafe.z = pos.z; }

  /* ---- the lake and the edge of the world ---- */
  const b = city.bounds;
  if (pos.y < 0 && water) { P.dead = "splash"; P.events.push({ type: "splash" }); }
  else if (pos.x < b.minX - 200 || pos.x > b.maxX + 200 || pos.z < b.minZ - 200 || pos.z > b.maxZ + 200) { P.dead = "oob"; P.events.push({ type: "oob" }); }
}

function land(P, top, col, speed) {
  P.pos.y = top;
  V.y = 0; W.y = 0;
  P.onGround = true; P.ground = col;
  // flat play: a landing from a dive, or a hard one, is a forward roll that keeps the speed along the ground
  const mvs = P.cfg.moves;
  if (mvs && P.airT > 0.3 && (P.rollReady || speed >= mvs.roll.fall)) {
    let hx = V.x, hz = V.z, hs = len2(hx, hz);
    if (hs < 0.5) { hx = P.face ? P.face.x : 0; hz = P.face ? P.face.z : -1; hs = len2(hx, hz) || 1; }
    const sp = Math.max(len2(V.x, V.z), mvs.roll.minSpeed);
    V.x = (hx / hs) * sp; V.z = (hz / hs) * sp;
    P.roll = mvs.roll.time;
    P.events.push({ type: "roll", speed, dive: !!P.rollReady });
  }
  // a hop of a few centimetres on a taut rope is not a landing worth a sound
  if (P.airT > 0.15 || speed > 2) P.events.push({ type: "land", speed, roll: P.roll > 0 });
}

// Resolve the body spheres against the city. Flat wall hits slide along the plane.
function wall(P, off, rad, vyMove) {
  const pos = P.pos;
  if (!P.city.collideSphere(pos.x, pos.y + off, pos.z, rad, SPH)) return;
  pos.x = SPH.x; pos.y = SPH.y - off; pos.z = SPH.z;
  const nx = SPH.nx, ny = SPH.ny, nz = SPH.nz;
  // the chest against a wall: climbing may grab it (how hard you came at it, and how fast you were going, decide)
  if (off === P.chest && P.cfg.climb && Math.abs(ny) < P.cfg.climb.wallY) {
    const t = P.touch, vx = V.x + W.x, vy = V.y + W.y, vz = V.z + W.z;
    // the speed that counts against a grab leaves out falling: a fall steered into a wall still catches it
    t.on = true; t.nx = nx; t.nz = nz; t.into = -(vx * nx + vz * nz); t.speed = len3(vx, Math.max(vy, 0), vz);
  }
  const into = -((V.x + W.x) * nx + (V.y + W.y) * ny + (V.z + W.z) * nz);
  if (into > 0) {
    const flatWall = P.cfg.climb && Math.abs(ny) < P.cfg.climb.wallY;
    const vm = V.x * nx + V.y * ny + V.z * nz;
    if (vm < 0) { const k = vm * (flatWall ? 1 : 1 + P.cfg.bounce); V.x -= nx * k; V.y -= ny * k; V.z -= nz * k; }
    const wm = W.x * nx + W.y * ny + W.z * nz;
    if (wm < 0) { W.x -= nx * wm; W.y -= ny * wm; W.z -= nz * wm; }
    if (into > 4 && P.bumpCool <= 0) {
      const skim = flatWall && P.touch.on && P.touch.into < P.cfg.climb.headOn * P.touch.speed;
      // A high line lets the rider plant and push up the facade. Use only
      // the incoming momentum lost to the wall, never the reel's speed.
      if (flatWall && !skim && !P.onGround && off === P.chest && vm < -P.cfg.climb.run.min &&
          V.y > -P.cfg.climb.run.down && P.ropes.some(r => r.state === "attached" && !r.sticky &&
            !SPECIAL[r.target.tag] && r.anchor.y > pos.y + P.chest + 2)) {
        const lift = -vm * P.cfg.climb.lineLift;
        V.y = Math.max(V.y, Math.min(lift, len2(vm, V.y + W.y) - W.y));
      }
      P.touch.impact = true;
      P.events.push({ type: "bump", speed: into, nx, ny, nz, skim: !!skim });
      P.bumpCool = 0.3;
    }
  }
  // the knee caught the lip of a roof on the way down: stand on it
  if (ny > 0.7 && !P.onGround && vyMove <= 0) {
    const tb = P.city.topBelow(pos.x, pos.y + off, pos.z, FOOT_R);
    if (tb && tb.y <= pos.y + off && tb.y >= pos.y - 0.05) land(P, tb.y, tb.collider, -vyMove);
  }
}
