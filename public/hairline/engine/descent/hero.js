// The hero in screen space. It is the same rig the views draw (AUDIT A2, A3):
// hero_side (20 x 34) in the side view, hero_top (20 wide) in the plan view, hero_3d (24 wide) in the solid view.
// Inside a hop it never scales with the zoom. In the lead-in it is drawn to scale (2.0 um), so it grows.
//
// Round 4: the rig change is shown. It is a re-print, part by part, from the feet up (st.swapQ, hops.js):
//   legs at 0.1, torso at 0.3, arms at 0.5, head at 0.7, antenna at 0.9.
// Both rigs stand on the same anchor and are pressed to the same height while the swap runs, so the outline of the
// hero is one shape that changes its parts (a matched silhouette). A cyan print line marks the height reached.
// There is no blend: a ShapeRecord has no alpha, and every pixel must be a palette colour.
//
// Round 5: the records keep the z of the rig (zBase + the rig's own z), as the views draw them. The renderer puts
// an outline where a neighbour is 0.25 z nearer, so parts that share a z in the rig (thigh, shin and sole) are one
// outlined shape again. Round 4 gave every record its own z, and each part got a line round it: the stripes.
// The solid rig is the box rig of the solid view (anim/rig_hero_3d.js createHero3D), facing 0.
// Records are copies from the arena the caller gives, so a pooled arena makes no garbage here.
import { SH } from './colors.js';
import { emis, Arena } from './project.js';
import { loadBuiltinRig, createAnimator, recordBounds, HERO_RIGS } from '../anim/index.js';
import { createHero3D, hero3dBounds } from '../anim/rig_hero_3d.js';

const RIG_OF = { side: HERO_RIGS.side, plan: HERO_RIGS.top, solid: HERO_RIGS['3d'], lattice: HERO_RIGS['3d'] };
const WIDTH_OF = { side: 20, plan: 20, solid: 24, lattice: 24 };
// Where the rig origin sits under the anchor (st.ay), per view. The plan rig is centred a little below it.
const DROP_OF = { side: 0, plan: 2, solid: 0, lattice: 0 };
// The z band of the hero in a frame: the rigs use z 0 to 61.
export const HERO_Z = 64;

// Part groups of the re-print, from the feet up. A part id that matches no group belongs to the torso.
export const SWAP_GROUPS = Object.freeze([
  { id: 'legs', re: /^(thigh|shin|sole|foot|leg)/, at: 0.1 },
  { id: 'torso', re: /^(torso|slot|port)/, at: 0.3 },
  { id: 'arms', re: /^(arm|fore|hand|cuff|grip|cap|gap)/, at: 0.5 },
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
export function groupsDone(q) { let n = 0; for (let i = 0; i < SWAP_GROUPS.length; i++) if (q >= SWAP_GROUPS[i].at) n++; return n; }

const squash = { x: 1, y: 1 };
const org = { x: 0, y: 0 };
const OPT = { biome: 'B1', squash, zBase: 0, facing: 0 };
const BB = { x0: 0, y0: 0, x1: 0, y1: 0 };
const rigs = new Map();
function rigOf(view) {
  let r = rigs.get(view);
  if (!r) {
    const is3d = RIG_OF[view] === HERO_RIGS['3d'];
    // The facing is the one the view starts in: the side rig looks right (1), the plan rig and the box rig have facing 0.
    const facing = view === 'side' ? 1 : 0;
    const a = createAnimator(loadBuiltinRig(RIG_OF[view])); a.setFacing(facing);
    r = { a, is3d, facing, h3: is3d ? createHero3D() : null, h: 0, top: 0 };
    org.x = 0; org.y = 0; squash.x = 1; squash.y = 1;
    const b = bounds(r, shapesOf(r));
    r.h = Math.round(b.y1 - b.y0); r.top = b.y0;
    rigs.set(view, r);
    if (is3d) { rigs.set('solid', r); rigs.set('lattice', r); }
  }
  return r;
}
function shapesOf(r) { OPT.facing = r.facing; return r.is3d ? r.h3.build(r.a.pose(), org, OPT) : r.a.toShapes(r.a.pose(), org, OPT); }
function bounds(r, recs) { return r.is3d ? hero3dBounds(recs, org, BB) : recordBounds(recs); }
const sm = (x) => x * x * (3 - 2 * x);
const FRESH = new Arena(false);
const EM_LINE = emis(SH.visor, 0.7);

// One rig as copied records, in the rig's order. done: the number of part groups that are the new rig; the old rig
// draws groups >= done (old true), the new one groups < done.
let Y0 = 0, Y1 = 0;
function rigRecords(view, cx, oy, sx, syy, done, old, small, zBase, arena, out) {
  const r = rigOf(view);
  org.x = cx; org.y = oy; squash.x = sx; squash.y = syy;
  const recs = shapesOf(r), fresh = !arena.pooled;
  for (let i = 0; i < recs.length; i++) {
    const rec = recs[i], g = groupOf(rec.id);
    if (old ? g < done : g >= done) continue;
    const c = arena.rec();
    c.type = rec.type; c.x = rec.x; c.y = rec.y; c.r = rec.r || 0; c.rot = rec.rot || 0;
    if (rec.w !== undefined) { c.w = rec.w; c.h = rec.h; }
    else {                                                     // a polygon of the box rig: its box from its points
      let a0 = 0, a1 = 0, b0 = 0, b1 = 0; const p = rec.pts;
      for (let j = 0; j < p.length; j += 2) { if (p[j] < a0) a0 = p[j]; if (p[j] > a1) a1 = p[j]; if (p[j + 1] < b0) b0 = p[j + 1]; if (p[j + 1] > b1) b1 = p[j + 1]; }
      c.w = a1 - a0; c.h = b1 - b0;
    }
    // A snapshot frame owns its points. A pooled frame is drawn before the rig is built again, so it can share them.
    c.pts = rec.pts ? (fresh ? rec.pts.slice() : rec.pts) : undefined;
    c.ramp = rec.ramp; c.palette = rec.palette || rec.ramp[Math.min(2, rec.ramp.length - 1)];
    c.step = rec.step; c.normalMode = rec.normalMode || 'flat'; c.bevel = rec.bevel || 0; c.emissive = rec.emissive || null;
    c.z = zBase + rec.z; c.id = rec.id; c.height = rec.height; c.material = rec.material;
    c.mask = small && rec.mask === 'outline' ? 'none' : rec.mask;      // a 5 px carrier is a speck: an outline would eat it
    out.push(c);
  }
  const b = bounds(r, recs), o = r.is3d ? oy : 0;      // hero3dBounds is relative to the origin
  if (b.y0 + o < Y0) Y0 = b.y0 + o; if (b.y1 + o > Y1) Y1 = b.y1 + o;
}

// st.heroView is the view that owns the hero box (hops.js). st.ax = hero centre x, st.ay = the anchor (feet).
// The records go into `out` with z from zBase to zBase + HERO_Z. Returns the shared object
// { bbox:{x,y,w,h}, width, swapping, q, done, from, to } (read it before the next call).
const RES = { bbox: { x: 0, y: 0, w: 0, h: 0 }, width: 0, swapping: false, q: 0, done: 0, from: '', to: '' };
export function heroInto(arena, out, st, zBase = 0) {
  const view = RIG_OF[st.heroView] ? st.heroView : 'side';
  const from = RIG_OF[st.heroFrom] ? st.heroFrom : view, to = RIG_OF[st.heroTo] ? st.heroTo : view;
  const q = st.swapQ ?? (view === to ? 1 : 0);
  const swapping = q > 0 && q < 1 && RIG_OF[from] !== RIG_OF[to];
  const k = st.heroScale ?? 1;
  const W = WIDTH_OF[view] * k;
  const cx = st.ax;
  const rf = rigOf(from), rt = rigOf(to);
  // Common height and anchor drop while both rigs are on the screen. Outside the swap each rig has its own size:
  // no squash, so no row of a part is doubled or dropped.
  const e = RIG_OF[from] === RIG_OF[to] ? (view === to ? 1 : 0) : (swapping ? sm(q) : (q >= 1 ? 1 : 0));
  const H = Math.round((rf.h + (rt.h - rf.h) * e) * k);
  const oy = st.ay + Math.round((DROP_OF[from] + (DROP_OF[to] - DROP_OF[from]) * e) * k);
  const done = swapping ? groupsDone(q) : (q >= 1 ? SWAP_GROUPS.length : 0);
  // shadow under the hero (a dark slab), drawn first
  if (view === 'side' && k >= 0.5) { const s = arena.rect(cx - (W + 2) / 2, oy - 0.5, W + 2, 3, SH.outline, 1); s.z = zBase; out.push(s); }
  Y0 = oy; Y1 = oy;
  const small = k < 0.6;
  const sqf = swapping ? H / (rf.h * k) : 1, sqt = swapping ? H / (rt.h * k) : 1;
  if (done < SWAP_GROUPS.length) rigRecords(from, cx, oy, k, k * sqf, done, true, small, zBase, arena, out);
  if (done > 0) rigRecords(to, cx, oy, k, k * sqt, done, false, small, zBase, arena, out);
  if (swapping) {
    // The print line: where the new rig has reached. Two short side marks keep it readable over the body.
    const ly = Math.round(oy - H * q), z = zBase + HERO_Z - 1;
    let s = arena.rect(Math.round(cx - W / 2 - 5), ly, W + 10, 1, SH.visor, 0, EM_LINE); s.z = z; out.push(s);
    s = arena.rect(Math.round(cx - W / 2 - 7), ly - 1, 2, 3, SH.visorCore); s.z = z; out.push(s);
    s = arena.rect(Math.round(cx + W / 2 + 5), ly - 1, 2, 3, SH.visorCore); s.z = z; out.push(s);
  }
  const y0 = Math.floor(Y0), y1 = Math.ceil(Y1);
  RES.bbox.x = cx - W / 2; RES.bbox.y = y0; RES.bbox.w = W; RES.bbox.h = y1 - y0; RES.width = W;
  RES.swapping = swapping; RES.q = q; RES.done = done; RES.from = from; RES.to = to;
  return RES;
}

// Old entry point: new records and a new result object.
export function heroShapes(st, zBase = 0) {
  const shapes = [];
  const r = heroInto(FRESH, shapes, st, zBase);
  return { shapes, bbox: { ...r.bbox }, width: r.width, swap: r.swapping ? { q: r.q, done: r.done, from: r.from, to: r.to } : null };
}
