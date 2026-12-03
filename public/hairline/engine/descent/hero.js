// The hero in screen space. It never scales with the zoom. It is the same rig the views draw (AUDIT A2, A3):
// hero_side (20 x 34) in the side view, hero_top (20 wide) in the plan view, hero_3d (24 wide) in the solid view.
// The rig changes under the exposure flash, so the swap is not seen. Before the flash of the first hop the side
// rig is pressed flat as the camera tilts toward the plan view.
import { SH } from './colors.js';
import { loadBuiltinRig, createAnimator, recordBounds, HERO_RIGS } from '../anim/index.js';

const RIG_OF = { side: HERO_RIGS.side, plan: HERO_RIGS.top, solid: HERO_RIGS['3d'], lattice: HERO_RIGS['3d'] };
const WIDTH_OF = { side: 20, plan: 20, solid: 24, lattice: 24 };
const anims = new Map();
function animOf(view) {
  let a = anims.get(view);
  if (!a) { a = createAnimator(loadBuiltinRig(RIG_OF[view])); a.setFacing(view === 'plan' ? 0 : 1); anims.set(view, a); }
  return a;
}
const squash = { x: 1, y: 1 };
const org = { x: 0, y: 0 };

// st.heroView is the view the hero is drawn for (hops.js). cx = hero centre x. st.ay = feet y in the side view.
// Returns { shapes, bbox:{x,y,w,h}, width }.
export function heroShapes(st) {
  const view = RIG_OF[st.heroView] ? st.heroView : 'side';
  const k = Math.sin(st.pitch);                    // 0 side, 1 plan
  const W = WIDTH_OF[view];
  const cx = st.ax;
  const a = animOf(view);
  // Side and solid rigs stand on the anchor. The plan rig is centred a little below it, as the old body was.
  org.x = cx; org.y = view === 'plan' ? st.ay + 2 : view === 'side' ? st.ay + Math.round(6 * k) : st.ay + 14;
  squash.x = 1; squash.y = view === 'side' ? 1 - 0.5 * k : 1;
  const recs = a.toShapes(a.pose(), org, { biome: 'B1', squash, zBase: 0 });
  const out = [];
  // shadow under the hero (a dark slab), drawn first
  if (view !== 'plan') out.push({ type: 'rbox', x: cx, y: org.y + 1, w: W + 2, h: 3, r: 1, rot: 0, palette: SH.outline, ramp: [SH.outline, SH.outline, SH.outline],
    normalMode: 'flat', bevel: 0, emissive: null, z: 0, mask: 'none' });
  // Copies: the caller renumbers z. palette names the flat colour of the part, as the other descent records do.
  for (let i = 0; i < recs.length; i++) { const r = recs[i]; out.push({ ...r, palette: r.palette || r.ramp[Math.min(2, r.ramp.length - 1)] }); }
  const b = recordBounds(recs);
  const y0 = Math.floor(b.y0), y1 = Math.ceil(Math.max(b.y1, org.y));
  return { shapes: out, bbox: { x: cx - W / 2, y: y0, w: W, h: y1 - y0 }, width: W };
}
