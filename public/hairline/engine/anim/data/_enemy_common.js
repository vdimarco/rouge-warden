// Small builders for the enemy and boss rig data (hairline.rig/1). Plain data comes out; nothing here runs in a frame.

export const bone = (id, parent, pos, extra) => ({ id, parent, pos, len: 0, ...(extra || {}) });

// One part. `ramp` is a list of palette slots, dark to light. One slot is one flat step: it is written three times,
// so the renderer keeps that exact colour in any light (a single colour would be shaded through its nearest ramp).
// o: { at, bevel (px, 0 = flat), glow (k), glowSlot, light, outline ('none' | a slot), scale (param), when (param), join }
export function part(id, boneId, prim, z, ramp, o = {}) {
  const p = { id, bone: boneId, prim, z, mat: { ramp: ramp.length === 1 ? [ramp[0], ramp[0], ramp[0]] : ramp }, bevel: o.bevel ? { mode: 'sdf', px: o.bevel } : { mode: 'flat' }, outline: o.outline || 'none' };
  if (o.at) p.at = o.at;
  if (o.glow) p.emissive = { slot: o.glowSlot || ramp[ramp.length - 1], k: o.glow, ...(o.light ? { light: o.light } : {}) };
  if (o.scale) p.paramScale = o.scale;
  if (o.when) p.when = o.when;
  if (o.join) p.join = o.join;
  return p;
}

export const circle = (r) => ({ t: 'ellipse', r: [r, r] });
export const oval = (rx, ry) => ({ t: 'ellipse', r: [rx, ry] });
export const box = (w, h, r = 0) => ({ t: 'rbox', size: [w, h], r });
export const ring = (r, w) => ({ t: 'ring', r, w });
export const seg = (ax, ay, bx, by, r = 0.5) => ({ t: 'capsule', a: [ax, ay], b: [bx, by], r });
export const poly = (...pts) => ({ t: 'poly', pts });

// A 2:1 oval as an 8 corner shape (the renderer takes 8 points at most). rx is the half width.
export function oct(rx, ry = rx / 2) {
  const pts = [];
  for (let i = 0; i < 8; i++) { const a = (i + 0.5) * Math.PI / 4; pts.push(Math.round(Math.cos(a) * rx * 1.08 * 2) / 2, Math.round(Math.sin(a) * ry * 1.08 * 2) / 2); }
  return { t: 'poly', pts };
}

// A copy of a rig with another id and some parts moved, swapped or added. `edit(parts, rig)` may change the copy.
export function variant(base, id, edit) {
  const r = JSON.parse(JSON.stringify(base));
  r.id = id;
  if (edit) edit(r.parts, r);
  return r;
}
export const partOf = (parts, id) => parts.find((p) => p.id === id);
