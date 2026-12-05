// Three-quarter hero for the plan view (round 4). Pure code: runs in node.
//
// The plan view looks down at the floor, but the hero stands on it as in topdown.jpg: we see the top and one
// side of the head, the torso, two arms and two legs. The figure is not a turned raster. Each of the 8
// facings is its own pose, built from boxes that stay square to the pixel grid (no record has a `rot`).
// What changes with the facing: where the visor sits on the head, which ear or back slots show, which arm is
// in front of the torso, where the feet stand and where the antenna bends.
// Source: the 8 way character sheets of top-down pixel games (one drawing per facing, three-quarter view).
// No single sheet was adapted. The design is refs/locked/hero_sheet.jpg.
//
// A rig asks for this draw with `draw: 'tq'` (rig_hero_top.js). shapes.js calls buildTQ and lightsTQ.
// The rig keeps its bones, clips, chains and boxes. This file reads the pose like this:
//   footL, footR   x - rest x = how far the foot is ahead (px). Drawn 1.5 times wider when seen from the side.
//   upperArmL/R    armed 0: the angle is the swing of a hanging arm (positive = forward).
//                  armed 1: the angle is the yaw of a raised arm (0 = forward, positive = to the right hand side).
//   torso          twist. The head shifts 1 px for each 18 degrees.
//   hip            rot is the tumble of the roll: a quarter turn is one pose (stand, back, top, face up).
//   params.bob     the body above the feet rises by this many px (whole px).
// Origin: the feet, on the floor. y is down on the screen. The figure is 20 px wide and about 29 px tall.

import { poolOf, blankRecord, blankLight } from './pool.js';

const C8 = [1, Math.SQRT1_2, 0, -Math.SQRT1_2, -1, -Math.SQRT1_2, 0, Math.SQRT1_2];
const S8 = [0, Math.SQRT1_2, 1, Math.SQRT1_2, 0, -Math.SQRT1_2, -1, -Math.SQRT1_2];
const DEG = Math.PI / 180;

// The visor on the front face of the head, by how far the hero is turned from the camera.
// Index: 0 = faces the camera (S), 1 = diagonal toward the camera, 2 = side, 3 = diagonal away, 4 = back.
// x values are for a turn to the right; a turn to the left mirrors them. [x0, x1] in px from the centre.
// Round 6: the two rows that show the back. A vent is a thin tall slit near an edge of the head (two square dots
// in the middle read as eyes). On a back diagonal the side face shows the ear slot, the back shows one vent,
// and the visor is a 1 px cyan strip in a 3 px bezel at the edge.
const VISOR = [
  { bezel: [-8, 8], cyan: [-6, 6], core: [-3, 3], ear: null, vents: null },
  { bezel: [-4, 9], cyan: [-2, 8], core: [1, 6], ear: [-8, -7], vents: null },
  { bezel: [-1, 9], cyan: [1, 8], core: [4, 8], ear: [-6, -4], vents: null },
  { bezel: [7, 10], cyan: [8, 9], core: null, ear: [2, 4], vents: [[-7, -6]] },
  { bezel: null, cyan: null, core: null, ear: null, vents: [[-8, -7], [7, 8]] },
];
// Facing (0 = east, 2 = south, toward the camera) to the VISOR row and the mirror flag.
const TURN = [2, 1, 0, 1, 2, 3, 4, 3];
const MIRROR = [false, false, false, true, true, true, false, false];

export const TQ_SIZE = Object.freeze({ w: 20, head: 15, top: 25, antenna: 29 });

// The pose numbers the draw uses. One object, reused.
const Q = { f: 0, c: 0, s: 0, sL: 0, sR: 0, aL: 0, aR: 0, armed: false, twist: 0, bob: 0, quarter: 0, crouch: 0, lag: 0 };
const wrap = (d) => { let a = d % 360; if (a < 0) a += 360; return a; };

export function readPose(rig, pose, facing, out = Q) {
  const b = pose.bones;
  const f = ((Math.round(facing || 0) % 8) + 8) % 8;
  out.f = f; out.c = C8[f]; out.s = S8[f];
  const restL = rig.bones[rig.index.get('footL')].pos[0], restR = rig.bones[rig.index.get('footR')].pos[0];
  out.sL = b.footL.x - restL; out.sR = b.footR.x - restR;
  const tr = b.torso.rot, hr = b.hip.rot;
  out.aL = b.upperArmL.rot - tr; out.aR = b.upperArmR.rot - tr;
  out.armed = (pose.params.armed || 0) > 0.5;
  out.twist = tr - hr;
  out.bob = Math.round(pose.params.bob || 0);
  const a = wrap(-hr);
  out.quarter = Math.floor((a + 45) / 90) % 4;
  out.crouch = out.quarter === 0 && a > 8 && a < 352 ? 2 : 0;
  out.lag = Math.max(-1, Math.min(1, Math.round((b.antenna.rot - b.head.rot) / 12)));
  return out;
}

// ---------------------------------------------------------------------------------------------
// Records. `D` is the draw state of one call.

const D = { out: null, pool: null, n: 0, parts: null, ox: 0, oy: 0, zBase: 0, flash: false, occ: false };

function part(id) {
  const pp = D.parts.get(id);
  if (!pp) throw new Error('tq: the rig has no part ' + id);
  return pp;
}

// A box from its left and top edge (whole px, relative to the origin). dz is added to the part z.
function box(id, x0, y0, w, h, r = 0, dz = 0) {
  if (w <= 0 || h <= 0) return;
  const pp = part(id);
  const L = D.flash ? pp.flash : pp.look;
  if (D.pool) {
    // Pooled record (round 6): every field is set, nothing is made once the pool has grown.
    const i = D.n++;
    const o = D.pool[i] || (D.pool[i] = blankRecord());
    D.out[i] = o;
    o.type = 'rbox'; o.x = D.ox + x0 + w / 2; o.y = D.oy + y0 + h / 2; o.w = w; o.h = h; o.r = r; o.rot = undefined; o.pts = undefined;
    if (L.palette) { o.palette = L.palette; o.ramp = undefined; } else { o.ramp = L.ramp; o.palette = undefined; }
    o.step = L.step;
    o.normalMode = 'flat'; o.bevel = pp.bevel; o.id = id;
    o.emissive = !D.flash && pp.emis ? pp.emis.fixed : undefined;
    o.mask = D.occ && pp.masks ? pp.masks : L.mask;
    o.z = D.zBase + pp.z + dz;
    o.height = undefined; o.material = undefined; o.flip = undefined;
    return;
  }
  const o = { type: 'rbox', x: D.ox + x0 + w / 2, y: D.oy + y0 + h / 2, w, h, r };
  if (L.palette) o.palette = L.palette; else o.ramp = L.ramp;
  if (L.step !== undefined) o.step = L.step;
  o.normalMode = 'flat'; o.bevel = pp.bevel; o.id = id;
  if (!D.flash && pp.emis) o.emissive = pp.emis.fixed;
  o.mask = D.occ && pp.masks ? pp.masks : L.mask;
  o.z = D.zBase + pp.z + dz;
  D.out.push(o);
}
function partsOf(P) {
  if (!P.byId) { P.byId = new Map(); for (const pp of P.parts) P.byId.set(pp.id, pp); }
  return P.byId;
}

// out (optional, round 6): an array to fill; its records are reused by the next call with the same array.
export function buildTQ(P, rig, pose, origin, opts = {}, out = null) {
  const q = readPose(rig, pose, opts.facing ?? pose.facing ?? 0);
  D.pool = out ? poolOf(out) : null; D.n = 0;
  D.out = out || []; D.parts = partsOf(P); D.ox = Math.round(origin.x); D.oy = Math.round(origin.y);
  D.zBase = opts.zBase ?? 100; D.flash = !!opts.flash; D.occ = !!opts.occluder;
  if (q.quarter === 0) stand(q); else ball(q);
  out = D.out;
  if (D.pool) out.length = D.n;
  D.out = null; D.pool = null; D.parts = null;
  return out;
}

function stand(q) {
  const up = -q.bob + q.crouch;                       // y shift of everything above the feet
  // Feet. A point of the body is (forward, right). On the screen: x = fwd * c - right * s,
  // depth toward the camera = fwd * s + right * c.
  foot('footL', q, -3.5, q.sL, q.sR);
  foot('footR', q, 3.5, q.sR, q.sL);
  // Torso: 12 wide seen from the front or the back, 10 from the side.
  const tw = Math.abs(q.s) > 0.5 ? 12 : 10;
  const side = Math.abs(q.s) < 0.5;
  box('torso', -tw / 2, -11 + up, tw, 7 - q.crouch, 1);
  if (q.s > 0.5) box('slot', -2, -7 + up, 4, 1);                                          // chest slot, seen from the front
  else if (side) box('slot', q.c > 0 ? 2 : -4, -7 + up, 2, 1);
  // Round 6: the port on the back is 4 x 2 px (hero_sheet.jpg, back view). On a back diagonal it sits toward
  // the side we look past.
  else if (q.s < -0.5) box('slot', -2 - Math.round(q.c * 2), -8 + up, 4, 2);
  arm('L', q, -7.5, q.aL, up);
  arm('R', q, 7.5, q.aR, up);
  // Head. The box is the same at every facing. A twist shifts it 1 px.
  const hx = Math.max(-2, Math.min(2, Math.round(q.twist / 18))) * (q.s >= 0 ? -1 : 1);
  head(q, hx, up, TURN[q.f], MIRROR[q.f]);
  antenna(q, hx, -25 + up);
}

// Round 6: a leg is a post 3 px wide and 4 px tall, and its bottom row is the brown sole (hero_sheet.jpg).
// Seen from the front or the back the two posts stand 4 px apart. Seen from the side the legs would hide each
// other, so each stands `side` px off the middle: the leg whose stride leads goes forward, and at rest the far
// leg does. `other` is the stride of the other foot.
export const TQ_LEG = Object.freeze({ w: 3, h: 4, side: 2 });
function foot(id, q, right, stride, other) {
  const depth = right * q.c + stride * q.s;
  const lead = stride - other;
  const ahead = lead > 0.01 ? 1 : (lead < -0.01 ? -1 : -Math.sign(right * q.c));
  const x = -right * q.s + stride * q.c * 1.5 + ahead * q.c * Math.abs(q.c) * TQ_LEG.side;
  const lift = stride > 0.75 ? 1 : 0;                  // the foot that swings forward is off the floor
  const y = Math.round(depth * 0.3) - lift;
  const dz = depth > 0.01 ? 4 : 0;
  const x0 = Math.round(x - 1.5);
  box(id, x0, -4 + y, TQ_LEG.w, TQ_LEG.h, 0, dz);
  box(id === 'footL' ? 'soleL' : 'soleR', x0, -1 + y, TQ_LEG.w, 1, 0, dz);
}

function arm(side, q, right, ang, up) {
  let fwd, lat, raise = 0;
  if (q.armed) { fwd = Math.cos(ang * DEG) * 6; lat = Math.sin(ang * DEG) * 6; raise = 3; } else { fwd = Math.sin(ang * DEG) * 5; lat = 0; }
  const depth = right * q.c;
  const sx = -right * q.s, sy = Math.round(depth * 0.2) + up;
  const hx = fwd * q.c - lat * q.s, hy = (fwd * q.s + lat * q.c) * 0.5;
  // In front of the torso when the arm is nearer the camera than the body, else behind it.
  const dz = depth > 0.01 ? 10 : (depth < -0.01 ? -20 : 0);
  // Seen from the side the near arm hangs a little behind the middle of the body, so the chest shows.
  const x0 = Math.round(sx - 1.5 - (Math.abs(q.s) < 0.5 ? q.c * 2 : 0));
  box('arm' + side, x0, -11 + sy, 3, 4, 1, dz);
  // Round 5: a 1 px dark gap where an arm lies on the torso, so the arm reads as its own tube.
  const tw = Math.abs(q.s) > 0.5 ? 6 : 5;
  const gx = x0 + 1 >= 0 ? x0 - 1 : x0 + 3;
  if (dz >= 0 && gx >= -tw && gx < tw) box('gap' + side, gx, -10 + sy, 1, 5, 0, dz);
  const fx = x0 + Math.round(hx / 2), fy = -8 + sy + Math.round(hy / 2) - (raise ? 2 : 0);
  box('fore' + side, fx, fy, 3, 3, 0, dz);
  box('cuff' + side, fx, fy + 1, 3, 2, 0, dz);         // the cuff band: the lower 2 px of the fore arm, darker
  const ex = x0 + Math.round(hx), ey = -5 + sy + Math.round(hy) - raise;
  box('hand' + side, ex, ey, 3, 2, 0, dz);
  box('grip' + side, ex + 1, ey + 1, 1, 1, 0, dz);     // the gap between the two gripper fingers
}

function head(q, hx, up, turn, mir) {
  const y = -25 + up;
  box('head', hx - 10, y, 20, 15, 3);
  box('headTop', hx - 9, y + 1, 18, 5, 2);            // the top face is the light tone, the front face the mid tone
  const v = VISOR[turn];
  // Round 6: a 1 px light rim down the right edge of the face, toward the key light of the plan room. The
  // visor bezel takes its place when it reaches that edge.
  if (!v.bezel || (mir ? -v.bezel[0] : v.bezel[1]) < 9) box('rim', hx + 9, y + 6, 1, 6, 0);
  // A turn to the left mirrors the table about the head centre.
  const sp = (id, xs, y0, h, r) => {
    if (!xs) return;
    const a = mir ? -xs[1] : xs[0], b = mir ? -xs[0] : xs[1];
    box(id, hx + a, y0, b - a, h, r);
  };
  sp('bezel', v.bezel, y + 6, 8, 1);
  sp('visor', v.cyan, y + 8, 4, 0);
  sp('visorCore', v.core, y + 9, 2, 0);
  sp('ear', v.ear, y + 9, 3, 0);
  if (v.vents) { sp('ventL', v.vents[0], y + 8, 5, 0); if (v.vents[1]) sp('ventR', v.vents[1], y + 8, 5, 0); }
}

// The antenna stands on the top face: a dark collar, a 2 px pipe that rises 4 px, then a bend of 4 px toward
// the facing (round 6; 2 px on the screen toward the camera or away from it). The amber tip is its last 2 x 2 px.
function antenna(q, hx, top) {
  box('collar', hx - 2, top - 1, 4, 3, 1);
  box('antenna', hx - 1, top - 4, 2, 4, 0);
  const bx = Math.round(q.c * 4), by = Math.round(q.s * 2);
  const px = hx - 1, py = top - 4;                     // the top of the pipe
  if (bx !== 0) box('antennaArm', bx > 0 ? px : px + bx, py + by, Math.abs(bx) + 2, 2, 0);
  else if (by < 0) box('antennaArm', px, py + by, 2, -by, 0);
  // Round 5: toward the camera the bend is seen end on, a 4 px pipe mouth with the tip in its middle.
  else if (by > 0) box('antennaArm', px - 1, py + by - 1, 4, 4, 1);
  box('tip', px + bx + q.lag, py + by, 2, 2, 0);
}

// The roll: the hero tucks into a ball on the floor. One pose per quarter turn.
//   1 = the back of the head is up and the feet are in the air, 2 = the top of the head faces the camera,
//   3 = the face is up and the feet are back on the floor.
function ball(q) {
  const y = -17;
  if (q.quarter === 1) {
    box('footL', -7, y - 3, 5, 4, 1); box('footR', 2, y - 3, 5, 4, 1);
    box('head', -10, y, 20, 15, 3);
    box('ventL', -6, y + 5, 2, 3, 0); box('ventR', 4, y + 5, 2, 3, 0);
    box('handL', -12, y + 9, 3, 3, 0); box('handR', 9, y + 9, 3, 3, 0);
  } else if (q.quarter === 2) {
    box('head', -10, y, 20, 15, 3);
    box('headTop', -9, y + 1, 18, 13, 2);
    box('collar', -2, y + 5, 4, 4, 1);
    box('tip', -1 + Math.round(q.c * 3), y + 6 + Math.round(q.s * 3), 2, 2, 0);
    box('handL', -12, y + 6, 3, 3, 0); box('handR', 9, y + 6, 3, 3, 0);
  } else {
    box('footL', -7, -4, 5, 4, 1, 62); box('footR', 2, -4, 5, 4, 1, 62);
    box('head', -10, y, 20, 15, 3);
    box('headTop', -9, y + 9, 18, 5, 2);
    box('bezel', -8, y + 1, 16, 7, 1);
    box('visor', -6, y + 2, 12, 4, 0);
    box('visorCore', -3, y + 3, 6, 2, 0);
    box('handL', -12, y + 6, 3, 3, 0); box('handR', 9, y + 6, 3, 3, 0);
  }
}

// Lights of the emissive parts: the visor throws a small pool on the floor ahead of the hero, the tip glows.
export function lightsTQ(P, rig, pose, origin, opts = {}, out = null) {
  const q = readPose(rig, pose, opts.facing ?? pose.facing ?? 0);
  const pool = out ? poolOf(out) : null;
  let n = 0;
  if (!out) out = [];
  if (q.quarter !== 0) { if (pool) out.length = 0; return out; }
  const ox = Math.round(origin.x), oy = Math.round(origin.y);
  for (const pp of P.parts) {
    const L = pp.light;
    if (!L) continue;
    let x = ox, y = oy, z = 12;
    if (pp.id === 'tip') { x = ox + Math.round(q.c * 3); y = oy - 29 - q.bob + Math.round(q.s * 2); z = 28; } else { x = ox + Math.round(q.c * 11); y = oy - 13 + Math.round(q.s * 9); }
    if (!pool) { out.push({ x, y, z, color: L.color, radius: L.radius, intensity: L.k, shadow: L.shadow, kind: 'point', id: L.id }); continue; }
    const o = pool[n] || (pool[n] = blankLight());
    o.x = x; o.y = y; o.z = z; o.color = L.color; o.radius = L.radius; o.intensity = L.k; o.shadow = L.shadow; o.kind = 'point'; o.id = L.id;
    out[n++] = o;
  }
  if (pool) out.length = n;
  return out;
}
