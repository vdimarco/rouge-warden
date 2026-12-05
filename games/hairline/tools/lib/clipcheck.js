// Clip checks for the clip viewer and the CLI. Pure code: runs in node and in the browser.
// RIG.md check 7: for a looping clip the last pose equals the first within 1 degree per joint.
// The engine loader throws on the first bad loop. This module reports every clip with the numbers.

import { loadRig } from '../../../../public/hairline/engine/anim/rig.js';
import { sampleClip } from '../../../../public/hairline/engine/anim/clips.js';
import { newLocal } from '../../../../public/hairline/engine/anim/fk.js';

export const LOOP_DEG = 1;
export const LOOP_PX = 0.25;
export const LOOP_PARAM = 0.05;

// Load a rig without the loop check, so a bad loop does not stop the report.
// Returns { rig } or { fatal: { check, message } }.
export function loadLenient(rigJson, load = loadRig) {
  const lenient = { ...rigJson, clips: (rigJson.clips || []).map((c) => ({ ...c, loop: false })) };
  try { return { rig: load(lenient) }; } catch (e) { return { fatal: { check: e.check ?? 0, message: e.message } }; }
}

// Loop error of one clip. Angles in degrees, offsets in px.
export function loopError(rig, clip) {
  const nb = rig.bones.length;
  const a = newLocal(nb), b = newLocal(nb);
  const pa = {}, pb = {}, ia = {}, ib = {};
  sampleClip(clip, 0, a, pa, ia);
  sampleClip(clip, clip.duration, b, pb, ib);
  let maxDeg = 0, worstBone = null, worstChannel = null, maxPx = 0, maxParam = 0, worstParam = null;
  for (let i = 0; i < nb; i++) {
    for (const ch of ['rx', 'ry', 'rz']) {
      const d = Math.abs(a[i][ch] - b[i][ch]);
      if (d > maxDeg) { maxDeg = d; worstBone = rig.bones[i].id; worstChannel = ch; }
    }
    for (const ch of ['x', 'y', 'z']) maxPx = Math.max(maxPx, Math.abs(a[i][ch] - b[i][ch]));
  }
  for (const id of Object.keys(pa)) { const d = Math.abs(pa[id] - (pb[id] ?? pa[id])); if (d > maxParam) { maxParam = d; worstParam = id; } }
  for (const id of Object.keys(ia)) for (let c = 0; c < 3; c++) maxPx = Math.max(maxPx, Math.abs(ia[id][c] - (ib[id] ? ib[id][c] : ia[id][c])));
  return { maxDeg, worstBone, worstChannel, maxPx, maxParam, worstParam };
}

// Report for every clip of a rig JSON.
// -> { rig, fatal?, clips: [{ id, loop, frames, fps, events, maxDeg, worstBone, worstChannel, maxPx, maxParam, pass, reason }], pass }
export function clipReport(rigJson, load = loadRig) {
  const r = loadLenient(rigJson, load);
  if (r.fatal) return { rig: rigJson.id, fatal: r.fatal, clips: [], pass: false };
  const rig = r.rig;
  const clips = [];
  for (const src of rigJson.clips || []) {
    const clip = rig.clips.get(src.id);
    const e = loopError(rig, clip);
    let pass = true, reason = '';
    if (src.loop) {
      if (e.maxDeg > LOOP_DEG) { pass = false; reason = `bone ${e.worstBone} ${e.worstChannel} jumps ${e.maxDeg.toFixed(2)} degrees at the loop point`; }
      else if (e.maxPx > LOOP_PX) { pass = false; reason = `an offset jumps ${e.maxPx.toFixed(2)} px at the loop point`; }
      else if (e.maxParam > LOOP_PARAM) { pass = false; reason = `param ${e.worstParam} jumps ${e.maxParam.toFixed(2)} at the loop point`; }
    }
    clips.push({ id: src.id, loop: !!src.loop, frames: src.frames, fps: src.fps, events: (src.events || []).length, ...e, pass, reason });
  }
  return { rig: rigJson.id, clips, pass: clips.every((c) => c.pass) };
}

// Samples of one bone channel over the clip, one value per frame (0..frames). For the timing curves.
export function curve(rig, clipId, boneId, ch = 'rz') {
  const clip = rig.clips.get(clipId);
  const bi = rig.index.get(boneId);
  if (!clip || bi === undefined) return [];
  const out = [];
  for (let f = 0; f <= clip.frames; f++) {
    const local = newLocal(rig.bones.length);
    sampleClip(clip, f / clip.fps, local, {}, {});
    out.push(local[bi][ch]);
  }
  return out;
}

// Bones that a clip moves (a track exists).
export function movedBones(rig, clipId) {
  const clip = rig.clips.get(clipId);
  return clip ? [...clip.tracks.keys()].map((i) => rig.bones[i].id) : [];
}
