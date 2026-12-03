// Bones, forward kinematics and two-bone IK application. Pure code: runs in node.
//
// Local channels per bone: { x, y, z, rx, ry, rz }. x,y,z are offsets added to the rest `pos`
// (in the parent frame). Angles are degrees, deltas from rest.
//   side: y up. rz is counter-clockwise. top: +x forward, +y right. rz turns from +x toward +y.
//   3d: right-hand rule. Euler order is yaw (ry), then pitch (rx), then roll (rz).
// World bone: { x, y, z, rot, m } where rot is the world angle (rz for 2D views, yaw for 3d)
// and m is the 3x3 matrix (3d only).

import { DEG, clamp, m3euler, m3mul, m3vec, M3_ID } from './math.js';
import { twoBone } from './ik.js';

export const CH = ['x', 'y', 'z', 'rx', 'ry', 'rz'];

export function newLocal(nb) {
  const a = new Array(nb);
  for (let i = 0; i < nb; i++) a[i] = { x: 0, y: 0, z: 0, rx: 0, ry: 0, rz: 0 };
  return a;
}

// Bone list prepared for solving. Throws with check 1 on a bad parent or order.
export function prepareBones(json) {
  const index = new Map();
  const bones = [];
  for (let i = 0; i < json.bones.length; i++) {
    const b = json.bones[i];
    if (index.has(b.id)) throw new Error('rig check 1: duplicate bone ' + b.id);
    let pi = -1;
    if (b.parent !== null && b.parent !== undefined) {
      if (!index.has(b.parent)) throw new Error('rig check 1: bone ' + b.id + ' has parent ' + b.parent + ' that is missing or after it');
      pi = index.get(b.parent);
    }
    const pos = [b.pos[0] || 0, b.pos[1] || 0, b.pos[2] || 0];
    // Top view pads: `lim` is how far the pad can slide (px), not an angle.
    const padSlide = json.view === 'top' && /^foot[FB][LR]$/.test(b.id) && b.lim;
    const nb = { id: b.id, i, parent: b.parent ?? null, pi, pos, len: b.len || 0, dir: b.dir || null, limT: padSlide ? b.lim : null, lim: padSlide ? null : (b.lim || null), lim3: b.lim3 || null, ik: b.ik || 'none', bend: b.bend || 1, mount: b.mount || null, children: [] };
    index.set(b.id, i);
    bones.push(nb);
    if (pi >= 0) bones[pi].children.push(i);
  }
  return { bones, index };
}

export function solveFK(rig, local, world) {
  const is3 = rig.view === '3d';
  const bones = rig.bones;
  for (let i = 0; i < bones.length; i++) {
    const b = bones[i], l = local[i];
    const lx = b.pos[0] + l.x, ly = b.pos[1] + l.y, lz = b.pos[2] + l.z;
    let w = world[i];
    if (!w) w = world[i] = { x: 0, y: 0, z: 0, rot: 0, m: null };
    if (is3) {
      const lm = m3euler(l.rx, l.ry, l.rz);
      if (b.pi < 0) { w.x = lx; w.y = ly; w.z = lz; w.m = lm; } else {
        const p = world[b.pi];
        const o = m3vec(p.m, lx, ly, lz);
        w.x = p.x + o[0]; w.y = p.y + o[1]; w.z = p.z + o[2];
        w.m = m3mul(p.m, lm);
      }
      // Yaw as seen from above: the angle of the local +x axis in the x-z plane.
      w.rot = Math.atan2(-w.m[6], w.m[0]) / DEG;
    } else if (b.pi < 0) {
      w.x = lx; w.y = ly; w.z = lz; w.rot = l.rz;
    } else {
      const p = world[b.pi];
      const c = Math.cos(p.rot * DEG), s = Math.sin(p.rot * DEG);
      w.x = p.x + c * lx - s * ly; w.y = p.y + s * lx + c * ly; w.z = p.z + lz;
      w.rot = p.rot + l.rz;
    }
  }
  return world;
}

// A point given in a bone's own frame, to the rig frame.
export function toWorld(rig, w, px, py, pz = 0) {
  if (rig.view === '3d') {
    const o = m3vec(w.m, px, py, pz);
    return [w.x + o[0], w.y + o[1], w.z + o[2]];
  }
  const c = Math.cos(w.rot * DEG), s = Math.sin(w.rot * DEG);
  return [w.x + c * px - s * py, w.y + s * px + c * py, w.z + pz];
}

// Limits. Returns the number of channels that were clamped. Used by the animator and by check 4.
export function clampLimits(rig, local, report) {
  let n = 0;
  for (let i = 0; i < rig.bones.length; i++) {
    const b = rig.bones[i], l = local[i];
    if (rig.view === '3d') {
      if (!b.lim3) continue;
      for (const ax of ['x', 'y', 'z']) {
        const lim = b.lim3[ax];
        if (!lim) continue;
        const k = 'r' + ax;
        const v = clamp(l[k], lim[0], lim[1]);
        if (v !== l[k]) { n++; if (report) report(b.id, k, l[k], lim); l[k] = v; }
      }
    } else if (b.limT) {
      const d = Math.hypot(l.x, l.y);
      if (d > b.limT[1] + 1e-9) {
        n++; if (report) report(b.id, 'slide', d, b.limT);
        const k = b.limT[1] / d; l.x *= k; l.y *= k;
      }
    } else if (b.lim) {
      const v = clamp(l.rz, b.lim[0], b.lim[1]);
      if (v !== l.rz) { n++; if (report) report(b.id, 'rz', l.rz, b.lim); l.rz = v; }
    }
  }
  return n;
}

// The shin and foot of a two-bone leg: thigh -> first child -> first child.
export function legOf(rig, thighId) {
  const t = rig.bones[rig.index.get(thighId)];
  if (!t || t.ik !== 'two-bone') throw new Error('bone ' + thighId + ' is not a two-bone chain');
  const s = rig.bones[t.children[0]];
  const f = rig.bones[s.children[0]];
  return { thigh: t, shin: s, foot: f };
}

// Apply two-bone IK to local channels. `world` must hold a solved FK (pass one).
// target is in the rig frame: [x,y] (side, top) or [x,y,z] (3d). weight 0..1.
// The target is where the foot bone pivot should be. Returns { reached, end:[...] }.
export function applyTwoBone(rig, local, world, thighId, target, weight = 1) {
  const { thigh, shin, foot } = legOf(rig, thighId);
  const is3 = rig.view === '3d';
  const pw = thigh.pi >= 0 ? world[thigh.pi] : null;
  // Pivot of the thigh in the rig frame (its own rotation does not move it).
  const lx = thigh.pos[0] + local[thigh.i].x, ly = thigh.pos[1] + local[thigh.i].y, lz = thigh.pos[2] + local[thigh.i].z;
  let P, parentAng;
  if (is3) {
    const o = pw ? m3vec(pw.m, lx, ly, lz) : [lx, ly, lz];
    P = pw ? [pw.x + o[0], pw.y + o[1], pw.z + o[2]] : [lx, ly, lz];
    const m = pw ? pw.m : M3_ID();
    parentAng = Math.atan2(m[7], m[4]);
  } else {
    const c = pw ? Math.cos(pw.rot * DEG) : 1, s = pw ? Math.sin(pw.rot * DEG) : 0;
    P = pw ? [pw.x + c * lx - s * ly, pw.y + s * lx + c * ly] : [lx, ly];
    parentAng = pw ? pw.rot * DEG : 0;
  }
  // Planar coordinates. 3d: u = -z (forward), v = y. Others: u = x, v = y.
  const tu = is3 ? -(target[2] - P[2]) : target[0] - P[0];
  const tv = target[1] - P[1];
  const s1 = shin.pos, s2 = foot.pos;
  const pl = (p) => (is3 ? [-p[2], p[1]] : [p[0], p[1]]);
  const v1 = pl(s1), v2 = pl(s2);
  const l1 = Math.hypot(v1[0], v1[1]), l2 = Math.hypot(v2[0], v2[1]);
  const a1r = Math.atan2(v1[1], v1[0]), a2r = Math.atan2(v2[1], v2[0]);
  const key = is3 ? 'rx' : 'rz';
  const limOf = (b) => (is3 ? (b.lim3 && b.lim3.x) : b.lim);
  const shinLim = limOf(shin), thLim = limOf(thigh);
  let best = null;
  for (const side of [-thigh.bend, thigh.bend]) {
    const r = twoBone(l1, l2, tu, tv, side);
    const th = r.a1 - a1r - parentAng; // thigh local angle (rad)
    const sh = r.a2 - a2r - (r.a1 - a1r); // shin local angle (rad)
    const shDeg = sh / DEG;
    const over = shinLim ? Math.max(0, shinLim[0] - shDeg, shDeg - shinLim[1]) : 0;
    if (!best || over < best.over - 1e-6) best = { th, sh, over, r };
    if (over < 1e-6) break;
  }
  const w = clamp(weight, 0, 1);
  let thDeg = best.th / DEG, shDeg = best.sh / DEG;
  thDeg = ((thDeg + 180) % 360 + 360) % 360 - 180;
  if (thLim) thDeg = clamp(thDeg, thLim[0], thLim[1]);
  if (shinLim) shDeg = clamp(shDeg, shinLim[0], shinLim[1]);
  local[thigh.i][key] += (thDeg - local[thigh.i][key]) * w;
  local[shin.i][key] += (shDeg - local[shin.i][key]) * w;
  return { reached: best.r.reached, end: best.r.end };
}
