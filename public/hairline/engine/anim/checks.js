// Rig checks from RIG.md section 7. Called by loadRig. Pure code: runs in node.
// Check 1 (parents) is in fk.js. Checks 5 (hero 6x6 read) and 8 (compare tool) are image
// tests and belong to the tools builder. They are not run here.

import { isInPalette, PALETTES } from '../core/config.js';
import { newLocal, clampLimits } from './fk.js';
import { wrap180 } from './math.js';
import { sampleClip } from './clips.js';
import { buildShapes, recordBounds } from './shapes.js';
import { rasterize, coverStats } from './raster.js';

function fail(check, msg) {
  const e = new Error('rig check ' + check + ': ' + msg);
  e.check = check;
  throw e;
}

// Rest pose, stowed (params at default), facing 0 or 1.
function restRecords(rig, rest) {
  return buildShapes(rig, rest, { x: 0, y: 0 }, { zBase: 0 });
}

export function runChecks(rig, src, opts = {}) {
  const rest = rig.restPose();

  // 2. Hero silhouette sizes (audit A2). Side: 20 x 34. Top (plan view, round 4): a standing three-quarter
  // figure 20 wide and 29 to 31 tall. 3d: 24 x 41.
  if (rig.role === 'hero') {
    const b = recordBounds(restRecords(rig, rest));
    const near = (a, v, tol = 0.51) => Math.abs(a - v) <= tol;
    const is = b.w.toFixed(2) + ' x ' + b.h.toFixed(2);
    if (rig.id === 'hero_side') {
      if (!near(b.w, 20) || !near(b.h, 34)) fail(2, 'hero_side silhouette is ' + is + ', must be 20 x 34');
    } else if (rig.id === 'hero_top') {
      // Round 4: a three-quarter figure that stands on the floor. 20 px wide. 29 px tall with the antenna (31 seen from the back).
      if (!near(b.w, 20) || b.h < 28.49 || b.h > 31.01) fail(2, 'hero_top figure is ' + is + ', must be 20 wide and 29 to 31 tall');
    } else if (rig.id === 'hero_3d') {
      if (!near(b.w, 24) || !near(b.h, 41)) fail(2, 'hero_3d silhouette is ' + is + ', must be 24 x 41');
    }
  }

  // 3. Colours: every palette colour is in the shared palette or a listed biome. Parts use palette slots only.
  const allowed = new Set(PALETTES.SHARED);
  for (const id of rig.biomes) { if (!PALETTES[id]) fail(3, 'unknown biome ' + id); for (const h of PALETTES[id]) allowed.add(h); }
  for (const [slot, hex] of Object.entries(rig.palette)) {
    if (!allowed.has(hex.toLowerCase())) fail(3, 'colour ' + slot + ' ' + hex + ' is not in the shared palette or biome ' + (rig.biomes.join(',') || '(none)'));
  }
  for (const [biome, v] of Object.entries(rig.variants)) {
    for (const [slot, hex] of Object.entries(v)) {
      if (!rig.palette[slot]) fail(3, 'variant ' + biome + ' sets slot ' + slot + ' that the base palette does not have');
      if (!isInPalette(biome, hex)) fail(3, 'variant ' + biome + ' colour ' + slot + ' ' + hex + ' is not in that palette');
    }
  }
  for (const p of rig.parts) {
    const slots = [...p.mat.ramp];
    if (p.emissive) slots.push(p.emissive.slot, ...(p.emissive.light ? [p.emissive.light.color] : []));
    if (p.outline && !['inherit', 'none'].includes(p.outline)) slots.push(p.outline);
    for (const s of slots) if (!rig.palette[s]) fail(3, 'part ' + p.id + ' uses slot ' + s + ' that is not in the palette block');
  }

  // 4. No pose in a clip leaves the limits. Every frame and every key is sampled.
  for (const clip of rig.clips.values()) {
    for (let f = 0; f <= clip.frames; f++) {
      const local = newLocal(rig.bones.length);
      sampleClip(clip, f / clip.fps, local, {}, {});
      const bad = [];
      clampLimits(rig, local, (id, ch, v, lim) => bad.push(id + '.' + ch + '=' + v.toFixed(1) + ' limit ' + lim.join('..')));
      if (bad.length) fail(4, 'clip ' + clip.id + ' frame ' + f + ' leaves limits: ' + bad.slice(0, 3).join('; '));
    }
  }

  // 6. Enemy silhouette: no part named antenna, fill at or below 85 percent (bosses are boxes and are skipped).
  if (rig.role === 'enemy') {
    for (const p of rig.parts) if (/antenna/i.test(p.id)) fail(6, 'enemy part ' + p.id + ' looks like an antenna');
    const recs = restRecords(rig, rest);
    const bb = recordBounds(recs);
    const ox = Math.floor(bb.x0) - 1, oy = Math.floor(bb.y0) - 1;
    const rs = rasterize(recs, ox, oy, Math.ceil(bb.w) + 3, Math.ceil(bb.h) + 3);
    const st = coverStats(rs);
    if (st.fill > 0.85) fail(6, 'enemy fill ' + st.fill.toFixed(2) + ' is above 0.85');
  }

  // 7. Loops: last pose equals the first within 1 degree (0.25 px for offsets, 0.05 for params).
  for (const clip of rig.clips.values()) {
    if (!clip.loop) continue;
    const a = newLocal(rig.bones.length), b = newLocal(rig.bones.length);
    const pa = {}, pb = {}, ia = {}, ib = {};
    sampleClip(clip, 0, a, pa, ia);
    sampleClip(clip, clip.duration, b, pb, ib);
    for (let i = 0; i < a.length; i++) {
      for (const ch of ['rx', 'ry', 'rz']) if (Math.abs(wrap180(a[i][ch] - b[i][ch])) > 1) fail(7, 'clip ' + clip.id + ' bone ' + rig.bones[i].id + ' ' + ch + ' differs by ' + Math.abs(wrap180(a[i][ch] - b[i][ch])).toFixed(2) + ' degrees');
      for (const ch of ['x', 'y', 'z']) if (Math.abs(a[i][ch] - b[i][ch]) > 0.25) fail(7, 'clip ' + clip.id + ' bone ' + rig.bones[i].id + ' ' + ch + ' differs');
    }
    for (const id of Object.keys(pa)) if (Math.abs(pa[id] - pb[id]) > 0.05) fail(7, 'clip ' + clip.id + ' param ' + id + ' differs');
    for (const id of Object.keys(ia)) for (let c = 0; c < 3; c++) if (Math.abs(ia[id][c] - ib[id][c]) > 0.25) fail(7, 'clip ' + clip.id + ' ik ' + id + ' differs');
  }

  // 9. Draw order: z is unique per rig in the side and top views. Pieces that carry the same `join`
  // tag may share a z: the renderer then draws no line between them, so they read as one block.
  if (rig.view !== '3d') {
    const seen = new Map();
    for (const p of rig.parts) {
      const o = seen.get(p.z);
      if (o && !(p.join && o.join === p.join)) fail(9, 'parts ' + o.id + ' and ' + p.id + ' share z ' + p.z);
      if (!o) seen.set(p.z, p);
    }
  }
  void opts;
}
