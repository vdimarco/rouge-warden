// Small part helpers shared by the unit recipes in this folder (not a recipe).
// limb(name, a, b, r, extra): a capsule from point a to point b (model space, rest pose), radius r.
// The capsule axis is Y; rot turns Y onto (b - a) with the engine's Y-X-Z Euler order (Ry * Rx).
export function limb(name, a, b, r, extra = {}) {
  const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], L = Math.hypot(d[0], d[1], d[2]) || 1e-6;
  const th = Math.acos(Math.max(-1, Math.min(1, d[1] / L))) * 180 / Math.PI, ph = Math.atan2(d[0], d[2]) * 180 / Math.PI;
  const r3 = (v) => Math.round(v * 1000) / 1000;
  return { name, op: 'capsule', r, h: r3(Math.max(0.001, L)), seg: 6, at: a.map((v, i) => r3((v + b[i]) / 2)), rot: [r3(th), r3(ph), 0], ...extra };
}
// mirrorX(p): the same point on the other side.
export const mirrorX = (p) => [-p[0], p[1], p[2]];
// LINE: the viewer's ink (tools/model.js INK). A recipe whose own ink is lighter than OKLab L 0.25 adds
// it to its palette, so the outline snaps to it and stays darker than every pixel inside (R1 CR-style 16).
export const LINE = '#0b0e24';
