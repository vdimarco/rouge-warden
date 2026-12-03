// Clip data: compile, sample, events. Pure code: runs in node.
//
// Clip source:
//   { id, frames, fps, loop, events:[{f,e}], keys:[ { f, e?, b?, p?, ik? } ] }
//   f      frame number at the clip fps (0..frames).
//   e      ease INTO this key from the one before it (see math.js EASE). Default 'lin'.
//   b      bone channels: { boneId: number | [x,y(,z)] | { r, rx, ry, rz, x, y, z } }
//          A number is a rotation. Side and top: rz. 3d: ry (yaw). A bone that a key does not
//          name keeps its last value (the track holds). A bone no key names stays at rest.
//   p      param values { paramId: number }
//   ik     foot targets in the rig frame { thighId: [x,y(,z)] }
// Events fire when the clip time passes frame f. Frame 0 fires at the start.
// A looping clip has a last key at f = frames that equals the first key (check 7).

import { ease } from './math.js';
import { CH } from './fk.js';

const ROT_DEFAULT = (view) => (view === '3d' ? 'ry' : 'rz');

function normBone(v, view) {
  if (typeof v === 'number') return { [ROT_DEFAULT(view)]: v };
  if (Array.isArray(v)) return { x: v[0] || 0, y: v[1] || 0, z: v[2] || 0 };
  const o = {};
  for (const k of Object.keys(v)) {
    if (k === 'r') o[ROT_DEFAULT(view)] = v[k];
    else if (CH.includes(k)) o[k] = v[k];
    else throw new Error('clip: unknown channel ' + k);
  }
  return o;
}

export function compileClip(rig, src) {
  const where = rig.id + '/' + src.id;
  if (!(src.frames > 0) || !(src.fps > 0)) throw new Error('clip ' + where + ': frames and fps must be positive');
  const keys = (src.keys || []).slice().sort((a, b) => a.f - b.f);
  const tracks = new Map();   // bone index -> { ch: [{f,v,e}] }
  const ptracks = new Map();  // param id -> [{f,v,e}]
  const itracks = new Map();  // thigh id -> [{f,v:[x,y,z],e}]
  const push = (map, k, rec) => { if (!map.has(k)) map.set(k, []); map.get(k).push(rec); };
  for (const k of keys) {
    if (k.f < 0 || k.f > src.frames) throw new Error('clip ' + where + ': key frame ' + k.f + ' is outside 0..' + src.frames);
    const e = k.e || 'lin';
    ease(e, 0.5);
    if (k.b) {
      for (const id of Object.keys(k.b)) {
        const bi = rig.index.get(id);
        if (bi === undefined) throw new Error('clip ' + where + ': bone ' + id + ' does not exist');
        const ch = normBone(k.b[id], rig.view);
        let tr = tracks.get(bi);
        if (!tr) { tr = {}; tracks.set(bi, tr); }
        for (const c of Object.keys(ch)) (tr[c] || (tr[c] = [])).push({ f: k.f, v: ch[c], e });
      }
    }
    if (k.p) {
      for (const id of Object.keys(k.p)) {
        if (!rig.paramDefs.has(id)) throw new Error('clip ' + where + ': param ' + id + ' does not exist');
        push(ptracks, id, { f: k.f, v: k.p[id], e });
      }
    }
    if (k.ik) {
      for (const id of Object.keys(k.ik)) {
        const bi = rig.index.get(id);
        if (bi === undefined || rig.bones[bi].ik !== 'two-bone') throw new Error('clip ' + where + ': ' + id + ' is not a two-bone chain');
        const v = k.ik[id];
        push(itracks, id, { f: k.f, v: [v[0], v[1], v[2] || 0], e });
      }
    }
  }
  const events = (src.events || []).map((x) => {
    if (!(x.f >= 0 && x.f <= src.frames)) throw new Error('clip ' + where + ': event ' + x.e + ' at frame ' + x.f + ' is outside the clip');
    return { f: x.f, e: x.e, t: x.f / src.fps };
  }).sort((a, b) => a.f - b.f);
  return { id: src.id, state: src.state || src.id, frames: src.frames, fps: src.fps, loop: !!src.loop, duration: src.frames / src.fps, events, tracks, ptracks, itracks, note: src.note || '' };
}

function seg(list, f) {
  // Value at frame f on a sparse track. Holds before the first and after the last key.
  const n = list.length;
  if (f <= list[0].f) return list[0].v;
  if (f >= list[n - 1].f) return list[n - 1].v;
  let i = 1;
  while (list[i].f < f) i++;
  const a = list[i - 1], b = list[i];
  const u = (f - a.f) / (b.f - a.f);
  const w = ease(b.e, u);
  return a.v + (b.v - a.v) * w;
}

function segVec(list, f) {
  const n = list.length;
  if (f <= list[0].f) return list[0].v.slice();
  if (f >= list[n - 1].f) return list[n - 1].v.slice();
  let i = 1;
  while (list[i].f < f) i++;
  const a = list[i - 1], b = list[i];
  const w = ease(b.e, (f - a.f) / (b.f - a.f));
  return [0, 1, 2].map((c) => a.v[c] + (b.v[c] - a.v[c]) * w);
}

// Sample at time t (seconds). Adds channels to `local` (array from newLocal, zeroed by the caller),
// writes params into `params` (object) and IK targets into `ik` (object). Time is clamped to the clip.
export function sampleClip(clip, t, local, params, ik) {
  const f = Math.min(Math.max(t * clip.fps, 0), clip.frames);
  for (const [bi, tr] of clip.tracks) {
    const l = local[bi];
    for (const c of Object.keys(tr)) l[c] = seg(tr[c], f);
  }
  if (params) for (const [id, list] of clip.ptracks) params[id] = seg(list, f);
  if (ik) for (const [id, list] of clip.itracks) ik[id] = segVec(list, f);
}

// Events with time in (t0, t1]. Pass t0 < 0 to include frame 0.
export function eventsBetween(clip, t0, t1, out = []) {
  for (const ev of clip.events) if (ev.t > t0 + 1e-9 && ev.t <= t1 + 1e-9) out.push(ev);
  return out;
}
