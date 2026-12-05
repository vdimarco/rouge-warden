// art/clip.js: pose-to-pose clips. Lane G. The full format is in docs/log/G.md.
//
// Time is in ticks (1/60 s). A key says "this pose is reached at tick t and then held for `hold`
// ticks". The move from one key to the next starts when the hold ends and uses the NEXT key's
// `ease` and `spin`. `ease: "STEP"` means no in-betweens at all: the old pose stays until the
// next key's tick (anticipation to contact).
//
// poseRate quantization: an in-between only changes every `60 / poseRate` ticks, counted from the
// start of its move. Key poses always appear exactly on their own tick and a held key is
// bit-identical for the whole hold. Events are not quantized: they fire on their tick.
//
// A clip is rig-independent until it is sampled: bone names are bound to a rig the first time
// the clip meets that rig (bindClip), so one clip drives every rig of the same topology.

import { ANIMATION, TICK_RATE } from '../config.js';
import { ANIM, EASE, CLIP_EVENT, CANCEL } from '../contracts.js';
import { angleScale, rigBoneIndex, rigChainIndex } from './rig.js';
import { createPose, blendData, POSE_SQUASH, POSE_ROOT_X, POSE_ROOT_Y, POSE_ROOT_ANGLE } from './pose.js';

export const DRIVE_TIME = 0, DRIVE_DISTANCE = 1;

const num = (v, d) => (typeof v === 'number' && Number.isFinite(v) ? v : d);

function enumId(table, v, what) {
  if (typeof v === 'number') return v;
  if (typeof v === 'string') {
    const id = table[v.toUpperCase()];
    if (id !== undefined) return id;
  }
  throw new Error(`loadClip: unknown ${what} ${JSON.stringify(v)}`);
}

function cancelMask(v) {
  if (typeof v === 'number') return v | 0;
  const names = Array.isArray(v) ? v : String(v || '').split(/[|,\s]+/);
  let m = 0;
  for (const s of names) {
    if (!s) continue;
    if (String(s).toUpperCase() === 'ALL') { m |= 63; continue; }
    m |= enumId(CANCEL, s, 'cancel bit');
  }
  return m;
}

/** Easing curve for EASE ids, u in 0..1. */
export function ease(id, u) {
  switch (id) {
    case EASE.STEP: return u >= 1 ? 1 : 0;
    case EASE.IN: return u * u;
    case EASE.OUT: return 1 - (1 - u) * (1 - u);
    case EASE.IN_OUT: return u * u * (3 - 2 * u);
    case EASE.BACK_OUT: { const s = 1.70158, v = u - 1; return 1 + v * v * ((s + 1) * v + s); }
    default: return u;
  }
}

/**
 * @typedef {object} Clip
 * @property {string} name
 * @property {number} ticks length in ticks
 * @property {boolean} loop
 * @property {number} poseRate Hz
 * @property {number} poseStep ticks between in-between updates (60 / poseRate)
 * @property {number} blendIn ticks of cross-fade from the previous state's pose
 * @property {number} next ANIM id played when this clip ends, or -1
 * @property {number} drive DRIVE_TIME or DRIVE_DISTANCE
 * @property {number} stride px travelled per full cycle (distance-driven clips)
 * @property {{t:number, hold:number, ease:number, pose:object, spin:object|number|null}[]} keys
 * @property {{t:number, type:number, name:string}[]} events sorted by t
 * @property {{chain:string, from:number, to:number}[]} stance foot-lock windows, clip ticks
 * @property {{bone:string, x:number, y:number, w:number, h:number}[]} boxes attack rects in bone space
 * @property {string[]} warnings
 */

/**
 * @param {object} json clip JSON (docs/log/G.md)
 * @param {object} [rig] bind to this rig now instead of at the first sampleClip
 * @returns {Clip}
 */
export function loadClip(json, rig) {
  if (!json || !Array.isArray(json.keys) || json.keys.length === 0) throw new Error('loadClip: clip needs a non-empty "keys" array');
  const name = String(json.name || 'clip');
  const warnings = [];
  const ticks = Math.round(num(json.ticks, 0));
  if (!(ticks >= 1)) throw new Error(`loadClip(${name}): "ticks" must be a whole number >= 1`);
  const loop = json.loop === true;
  let poseRate = num(json.poseRate, ANIMATION.poseRate);
  if (!ANIMATION.poseRates.includes(poseRate)) {
    const near = ANIMATION.poseRates.reduce((a, b) => (Math.abs(b - poseRate) < Math.abs(a - poseRate) ? b : a));
    warnings.push(`poseRate ${poseRate} is not one of ${ANIMATION.poseRates.join('/')}; using ${near}`);
    poseRate = near;
  }
  const unit = angleScale(json);
  const poses = json.poses && typeof json.poses === 'object' ? json.poses : {};

  const keys = json.keys.map((k, i) => {
    const t = Math.round(num(k.t, NaN));
    if (!(t >= 0 && t < ticks)) throw new Error(`loadClip(${name}): key ${i} needs 0 <= t < ticks, got ${k.t}`);
    let pose = k.pose;
    if (typeof pose === 'string') {
      if (!poses[pose]) throw new Error(`loadClip(${name}): key ${i} names unknown pose "${pose}"`);
    } else if (!pose || typeof pose !== 'object') pose = {};
    return {
      t, hold: Math.max(0, Math.round(num(k.hold, 0))),
      ease: k.ease === undefined ? EASE.LINEAR : enumId(EASE, k.ease, 'ease'),
      pose, spin: k.spin === undefined ? null : k.spin,
    };
  });
  for (let i = 1; i < keys.length; i++) {
    if (keys[i].t <= keys[i - 1].t) throw new Error(`loadClip(${name}): keys must be in rising t order (key ${i})`);
  }
  if (keys[0].t !== 0) throw new Error(`loadClip(${name}): the first key must be at t = 0`);
  if (keys.length > 6) warnings.push(`${keys.length} keys; pose-to-pose clips use 3 to 6`);

  const events = (json.events || []).map((e, i) => {
    const t = Math.round(num(e.t, NaN));
    if (!(t >= 0 && t < ticks)) throw new Error(`loadClip(${name}): event ${i} needs 0 <= t < ticks, got ${e.t}`);
    const type = enumId(CLIP_EVENT, e.type, 'event type');
    const ev = { ...e, t, type, name: typeof e.type === 'string' ? e.type.toUpperCase() : String(e.type) };
    if (type === CLIP_EVENT.CANCEL_OPEN) ev.mask = e.mask === undefined ? 63 : cancelMask(e.mask);
    return ev;
  });
  if (!loop && !events.some((e) => e.type === CLIP_EVENT.DONE)) events.push({ t: ticks - 1, type: CLIP_EVENT.DONE, name: 'DONE' });
  events.sort((a, b) => a.t - b.t);
  for (const e of events) Object.freeze(e);

  const drive = json.drive === 'distance' ? DRIVE_DISTANCE : DRIVE_TIME;
  const stride = num(json.stride, 0);
  if (drive === DRIVE_DISTANCE && !(stride > 0)) throw new Error(`loadClip(${name}): drive "distance" needs "stride" > 0 (px per full cycle)`);
  if (drive === DRIVE_DISTANCE && !loop) warnings.push('drive "distance" on a non-looping clip');

  const stance = (json.stance || []).map((s, i) => {
    const from = Math.round(num(s.from, NaN)), to = Math.round(num(s.to, NaN));
    if (!(from >= 0 && from < ticks && to >= 0 && to <= ticks)) throw new Error(`loadClip(${name}): stance ${i} needs from/to inside 0..ticks`);
    return { chain: String(s.chain), from, to };
  });

  const boxes = (json.boxes || []).map((b) => ({ bone: String(b.bone), x: num(b.x, 0), y: num(b.y, 0), w: num(b.w, 0), h: num(b.h, 0) }));

  const clip = {
    name, ticks, loop, poseRate,
    poseStep: Math.max(1, Math.round(TICK_RATE / poseRate)),
    blendIn: Math.max(0, Math.round(num(json.blendIn, loop ? ANIMATION.blendLocoMin + 1 : ANIMATION.blendAttack))),
    next: json.next === undefined || json.next === null ? -1 : enumId(ANIM, json.next, 'next state'),
    drive, stride, keys, events, stance, boxes, warnings,
    _unit: unit, _poses: poses, _bound: null, _bindings: new Map(),
  };
  if (rig) bindClip(clip, rig);
  return clip;
}

function applyPoseJson(clip, rig, pj, tmp, depth) {
  if (typeof pj === 'string') pj = clip._poses[pj];
  if (!pj) return;
  if (depth > 8) throw new Error(`loadClip(${clip.name}): pose "from" chain is too deep (a cycle?)`);
  if (pj.from !== undefined) {
    if (!clip._poses[pj.from]) throw new Error(`loadClip(${clip.name}): pose "from" names unknown pose "${pj.from}"`);
    applyPoseJson(clip, rig, pj.from, tmp, depth + 1);
  }
  const d = tmp.data, k = clip._unit, warn = clip.warnings;
  if (Array.isArray(pj.root)) { d[POSE_ROOT_X] = num(pj.root[0], 0); d[POSE_ROOT_Y] = num(pj.root[1], 0); }
  if (pj.rootAngle !== undefined) d[POSE_ROOT_ANGLE] = num(pj.rootAngle, 0) * k;
  if (pj.squash !== undefined) d[POSE_SQUASH] = num(pj.squash, 1);
  for (const [b, v] of Object.entries(pj.bones || {})) {
    const i = rigBoneIndex(rig, b);
    if (i < 0) { warn.push(`rig "${rig.id}" has no bone "${b}"`); continue; }
    d[tmp.oAngle + i] = num(v, 0) * k;
  }
  for (const [b, v] of Object.entries(pj.length || {})) {
    const i = rigBoneIndex(rig, b);
    if (i < 0) { warn.push(`rig "${rig.id}" has no bone "${b}"`); continue; }
    d[tmp.oLen + i] = num(v, 1);
  }
  for (const [c, v] of Object.entries(pj.ik || {})) {
    const i = rigChainIndex(rig, c);
    if (i < 0) { warn.push(`rig "${rig.id}" has no ikChain "${c}"`); continue; }
    const o = tmp.oIk + i * 3;
    d[o] = num(v[0], 0); d[o + 1] = num(v[1], 0); d[o + 2] = v[2] === undefined ? 1 : num(v[2], 1);
  }
}

/**
 * Compile the clip's key poses for one rig. Called by sampleClip on first use and by
 * createAnimator up front. Bones a key does not list stay at that rig's bind angle.
 */
export function bindClip(clip, rig) {
  let b = clip._bindings.get(rig);
  if (b) { clip._bound = b; return b; }
  const tmp = createPose(rig), n = rig.boneCount;
  const data = [], spin = [];
  for (const key of clip.keys) {
    tmp.data.fill(0); tmp.data[POSE_SQUASH] = 1;
    for (let i = 0; i < n; i++) { tmp.data[tmp.oAngle + i] = rig.restAngle[i]; tmp.data[tmp.oLen + i] = 1; }
    applyPoseJson(clip, rig, key.pose, tmp, 0);
    data.push(Float32Array.from(tmp.data));
    let sp = null;
    if (typeof key.spin === 'number' && key.spin !== 0) { sp = new Float32Array(1 + n); sp[0] = key.spin; }
    else if (key.spin && typeof key.spin === 'object') {
      sp = new Float32Array(1 + n);
      for (const [name, turns] of Object.entries(key.spin)) {
        if (name === 'root') { sp[0] = num(turns, 0); continue; }
        const i = rigBoneIndex(rig, name);
        if (i < 0) { clip.warnings.push(`rig "${rig.id}" has no bone "${name}"`); continue; }
        sp[1 + i] = num(turns, 0);
      }
    }
    spin.push(sp);
  }
  const stanceChain = Int16Array.from(clip.stance.map((s) => {
    const i = rigChainIndex(rig, s.chain);
    if (i < 0) clip.warnings.push(`rig "${rig.id}" has no ikChain "${s.chain}"`);
    return i;
  }));
  b = { rig, data, spin, stanceChain, oAngle: tmp.oAngle, n };
  clip._bindings.set(rig, b);
  clip._bound = b;
  return b;
}

/**
 * Pose of the clip at `tick` into `out` (a Pose of the rig to drive). Fractions of a tick are
 * dropped. Looping clips wrap; others hold the last key. No allocation once the clip has met
 * the rig.
 */
export function sampleClip(clip, tick, out) {
  let b = clip._bound;
  if (b === null || b.rig !== out.rig) b = bindClip(clip, out.rig);
  const keys = clip.keys, T = clip.ticks, last = keys.length - 1;
  let t = Math.floor(tick);
  if (clip.loop) { t %= T; if (t < 0) t += T; } else if (t < 0) t = 0; else if (t > T - 1) t = T - 1;
  let i = last;
  while (i > 0 && keys[i].t > t) i--;
  const k = keys[i], o = out.data;
  let j = -1, segEnd = 0;
  if (i < last) { j = i + 1; segEnd = keys[j].t; } else if (clip.loop && last > 0) { j = 0; segEnd = T; }
  const segStart = k.t + k.hold;
  if (j < 0 || t <= segStart || segStart >= segEnd || keys[j].ease === EASE.STEP) { o.set(b.data[i]); return; }
  const local = t - segStart;
  const q = local - (local % clip.poseStep);
  if (q === 0) { o.set(b.data[i]); return; }
  blendData(b.data[i], b.data[j], ease(keys[j].ease, q / (segEnd - segStart)), b.spin[j], o, b.oAngle, b.n, false);
}

/**
 * Call fn(type, ev) for every event with fromTick <= ev.t < toTick, in order. Looping clips
 * wrap, so (ticks - 1, ticks + 2) fires the last tick's events and then ticks 0 and 1.
 * Fractional bounds are fine (slow motion): each event still fires exactly once as long as the
 * caller's ranges tile the timeline.
 */
export function clipEvents(clip, fromTick, toTick, fn) {
  if (!(toTick > fromTick)) return;
  const ev = clip.events, n = ev.length;
  if (n === 0) return;
  if (!clip.loop) {
    for (let i = 0; i < n; i++) { const t = ev[i].t; if (t >= fromTick && t < toTick) fn(ev[i].type, ev[i]); }
    return;
  }
  const T = clip.ticks;
  for (let base = Math.floor(fromTick / T) * T; base < toTick; base += T) {
    for (let i = 0; i < n; i++) { const t = base + ev[i].t; if (t >= fromTick && t < toTick) fn(ev[i].type, ev[i]); }
  }
}
