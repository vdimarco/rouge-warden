// The hero in screen space. It is the same rig the views draw (AUDIT A2, A3):
// hero_side (20 x 34) in the side view, hero_top (20 wide) in the plan view, hero_3d (24 wide) in the solid view.
// Inside a hop it never scales with the zoom. In the lead-in it is drawn to scale (2.0 um), so it grows.
//
// Round 4: the rig change is shown. It is a re-print, part by part, from the feet up (st.swapQ, hops.js):
//   legs at 0.1, torso at 0.3, arms at 0.5, head at 0.7, antenna at 0.9.
// Both rigs stand on the same anchor and are pressed to the same height while the swap runs, so the outline of the
// hero is one shape that changes its parts (a matched silhouette). A cyan print line marks the height reached.
// There is no blend: a ShapeRecord has no alpha, and every pixel must be a palette colour.
import { SH } from './colors.js';
import { rect } from './project.js';
import { loadBuiltinRig, createAnimator, recordBounds, HERO_RIGS } from '../anim/index.js';

const RIG_OF = { side: HERO_RIGS.side, plan: HERO_RIGS.top, solid: HERO_RIGS['3d'], lattice: HERO_RIGS['3d'] };
const WIDTH_OF = { side: 20, plan: 20, solid: 24, lattice: 24 };
// Where the rig origin sits under the anchor (st.ay), per view. The plan rig is centred a little below it.
const DROP_OF = { side: 0, plan: 2, solid: 14, lattice: 14 };

// Part groups of the re-print, from the feet up. A part id that matches no group belongs to the torso.
export const SWAP_GROUPS = Object.freeze([
  { id: 'legs', re: /^(thigh|shin|sole|foot)/, at: 0.1 },
  { id: 'torso', re: /^(torso|slot|port)/, at: 0.3 },
  { id: 'arms', re: /^(arm|fore|hand|cuff|grip|cap)/, at: 0.5 },
  { id: 'head', re: /^(head|ear|bezel|visor)/, at: 0.7 },
  { id: 'antenna', re: /^(collar|antenna|tip)/, at: 0.9 },
]);
const groupCache = new Map();
export function groupOf(id) {
  let g = groupCache.get(id);
  if (g === undefined) {
    g = 1;
    for (let i = 0; i < SWAP_GROUPS.length; i++) if (SWAP_GROUPS[i].re.test(id)) { g = i; break; }
    groupCache.set(id, g);
  }
  return g;
}
// How many groups are already the new rig at swap progress q.
export function groupsDone(q) { let n = 0; for (const g of SWAP_GROUPS) if (q >= g.at) n++; return n; }

const rigs = new Map();
function rigOf(view) {
  let r = rigs.get(view);
  if (!r) {
    const a = createAnimator(loadBuiltinRig(RIG_OF[view])); a.setFacing(view === 'plan' ? 2 : 1);   // plan: facing 2 is toward the camera, the pose that shows the whole visor
    const b = recordBounds(a.toShapes(a.pose(), { x: 0, y: 0 }, { biome: 'B1', squash: { x: 1, y: 1 }, zBase: 0 }));
    r = { a, h: Math.round(b.y1 - b.y0), top: b.y0 };
    rigs.set(view, r);
  }
  return r;
}
const squash = { x: 1, y: 1 };
const org = { x: 0, y: 0 };
const byZ = (p, q) => p.z - q.z;
const sm = (x) => x * x * (3 - 2 * x);

// One rig as copied records, in draw order. keep(group) says which part groups are drawn.
function rigRecords(view, cx, oy, sx, syy, keep, small, out) {
  const r = rigOf(view);
  org.x = cx; org.y = oy; squash.x = sx; squash.y = syy;
  const recs = r.a.toShapes(r.a.pose(), org, { biome: 'B1', squash, zBase: 0 });
  const list = [];
  for (let i = 0; i < recs.length; i++) {
    const rec = recs[i];
    if (!keep(groupOf(rec.id))) continue;
    // Copies: the caller renumbers z. palette names the flat colour of the part, as the other descent records do.
    const c = { ...rec, palette: rec.palette || rec.ramp[Math.min(2, rec.ramp.length - 1)], zi: i };
    if (small && c.mask === 'outline') c.mask = 'none';      // a 5 px carrier is a speck: an outline would eat it
    list.push(c);
  }
  // The caller numbers z by array order, so the rig's own z order has to be the array order. The 3D rig is the
  // exception: its 2D records give the face parts a z behind the head (the solid view draws it by real depth),
  // and its array order is the paint order that shows the visor, as the solid view does.
  if (RIG_OF[view] !== HERO_RIGS['3d']) list.sort((p, q) => byZ(p, q) || p.zi - q.zi);
  for (const c of list) { delete c.zi; out.push(c); }
  return recs;
}

// st.heroView is the view that owns the hero box (hops.js). st.ax = hero centre x, st.ay = the anchor (feet).
// Returns { shapes, bbox:{x,y,w,h}, width, swap:{ q, done, from, to } | null }.
export function heroShapes(st) {
  const view = RIG_OF[st.heroView] ? st.heroView : 'side';
  const from = RIG_OF[st.heroFrom] ? st.heroFrom : view, to = RIG_OF[st.heroTo] ? st.heroTo : view;
  const q = st.swapQ ?? (view === to ? 1 : 0);
  const swapping = q > 0 && q < 1 && RIG_OF[from] !== RIG_OF[to];
  const k = st.heroScale ?? 1;
  const W = WIDTH_OF[view] * k;
  const cx = st.ax;
  const out = [];
  const rf = rigOf(from), rt = rigOf(to);
  // Common height and anchor drop while both rigs are on the screen.
  const e = RIG_OF[from] === RIG_OF[to] ? (view === to ? 1 : 0) : sm(q);
  const H = (rf.h + (rt.h - rf.h) * e) * k;
  const oy = st.ay + Math.round((DROP_OF[from] + (DROP_OF[to] - DROP_OF[from]) * e) * k);
  const done = swapping ? groupsDone(q) : (q >= 1 ? SWAP_GROUPS.length : 0);
  // shadow under the hero (a dark slab), drawn first
  if (view !== 'plan' && k >= 0.5) out.push({ type: 'rbox', x: cx, y: oy + 1, w: W + 2, h: 3, r: 1, rot: 0, palette: SH.outline, ramp: [SH.outline, SH.outline, SH.outline],
    normalMode: 'flat', bevel: 0, emissive: null, z: 0, mask: 'none' });
  let y0 = oy, y1 = oy;
  const small = k < 0.6;
  if (done < SWAP_GROUPS.length) {
    const recs = rigRecords(from, cx, oy, k, (H / rf.h), (g) => g >= done, small, out);
    const b = recordBounds(recs); y0 = Math.min(y0, b.y0); y1 = Math.max(y1, b.y1);
  }
  if (done > 0) {
    const recs = rigRecords(to, cx, oy, k, (H / rt.h), (g) => g < done, small, out);
    const b = recordBounds(recs); y0 = Math.min(y0, b.y0); y1 = Math.max(y1, b.y1);
  }
  if (swapping) {
    // The print line: where the new rig has reached. Two short side marks keep it readable over the body.
    const ly = Math.round(oy - H * q);
    const em = { emissive: { color: SH.visor, k: 0.7 } };
    out.push(rect(Math.round(cx - W / 2 - 5), ly, W + 10, 1, SH.visor, em));
    out.push(rect(Math.round(cx - W / 2 - 7), ly - 1, 2, 3, SH.visorCore));
    out.push(rect(Math.round(cx + W / 2 + 5), ly - 1, 2, 3, SH.visorCore));
  }
  y0 = Math.floor(y0); y1 = Math.ceil(y1);
  return { shapes: out, bbox: { x: cx - W / 2, y: y0, w: W, h: y1 - y0 }, width: W,
    swap: swapping ? { q, done, from, to } : null };
}
