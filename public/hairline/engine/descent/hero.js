// The hero in screen space. It never scales with the zoom. Width is 12 px (14 px in tier C).
// One body morphs from side (12 x 24) to plan (12 x 12): k = sin(pitch).
import { SH } from './colors.js';

const box = (x, y, w, h, c, r = 1, extra = {}) => ({ type: 'rbox', x, y, w, h, r, rot: 0, palette: c, ramp: [c, c, c], normalMode: extra.nm || 'sdf',
  bevel: extra.bevel ?? 1, emissive: extra.em || null, z: 0, mask: extra.mask || 'outline' });

// Returns { shapes, bbox:{x,y,w,h} }. cx = hero centre x. fy = feet y (side) = anchor.
export function heroShapes(st) {
  const k = Math.sin(st.pitch);                    // 0 side, 1 plan
  const W = Math.round(st.heroW);
  const cx = st.ax, fy = st.ay;
  const bodyH = Math.round(14 - 2 * k);            // 14 -> 12
  const headH = Math.round(10 * (1 - k));          // 10 -> 0
  const total = bodyH + headH;
  // feet sit on the anchor in side view; in plan view the body is centred on it.
  const bottom = fy + Math.round(6 * k);
  const bodyCy = bottom - bodyH / 2;
  const headCy = bottom - bodyH - headH / 2;
  const top = bottom - total;
  const out = [];
  // shadow under the hero (a dark ellipse), drawn first
  out.push(box(cx, fy + 1, W + 2, 3, SH.outline, 1, { nm: 'flat', mask: 'none' }));
  // two pad feet (side view)
  if (k < 0.7) {
    out.push(box(cx - 3, bottom - 1, 3, 2, SH.shellDark, 0, { nm: 'flat' }));
    out.push(box(cx + 3, bottom - 1, 3, 2, SH.shellDark, 0, { nm: 'flat' }));
  }
  out.push(box(cx, bodyCy, W, bodyH, SH.shellMid, 2));
  out.push(box(cx - W / 2 + 2, bodyCy, 2, bodyH - 2, SH.shellLight, 0, { nm: 'flat', mask: 'none' }));
  if (headH >= 3) out.push(box(cx, headCy, W, headH, SH.shellLight, 2));
  // visor: in the head (side) or a strip on the front of the body (plan)
  const vy = headH >= 3 ? headCy + 0.5 : bodyCy - 1;
  const vx = cx + Math.round(3 * k);
  const vw = Math.round(8 - 2 * k);
  out.push(box(vx, vy, vw, 3 - Math.round(k), SH.visor, 0, { nm: 'flat', em: { color: SH.visor, k: 0.9 }, mask: 'none' }));
  out.push(box(vx + 1, vy, 2, 1, SH.visorCore, 0, { nm: 'flat', mask: 'none' }));
  // antenna: a 1 px stem and a 2 x 2 amber tip
  const stem = Math.round(5 * (1 - k));
  const tipY = top - stem - 1;
  if (stem > 0) out.push(box(cx + 2, top - stem / 2, 1, stem, SH.antenna, 0, { nm: 'flat', mask: 'none' }));
  out.push(box(cx + 2, k > 0.5 ? bodyCy : tipY, 2, 2, SH.antennaCore, 0, { nm: 'flat', em: { color: SH.antenna, k: 0.8 }, mask: 'none' }));
  const bb = { x: cx - W / 2, y: top - stem - 2, w: W, h: bottom - (top - stem - 2) };
  return { shapes: out, bbox: bb, width: W };
}
