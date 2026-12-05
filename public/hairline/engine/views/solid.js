// Solid view (tier C, 3D). A nanosheet transistor stack on a metal slab, seen in orthographic 2:1 dimetric.
// Look target: games/hairline/refs/locked/transistor3d.jpg.
//
// Draw method (a decision of the integrator): boxes are projected on the CPU into polygons (top face, two side
// faces), so they go through the same shape batch and light pass as the other views. Each face has its own
// brightness step, so the box reads as 3D with no mesh pass. The sort key is the box centre (x + z, then height).
// The light pass runs in plan mode (screen position and a height) because no matrices go to the lighting module.
//
// The slab, the stack and the backdrop are built once (buildStatic). A frame adds the hero, its shadow, the motes
// and the shell extras.
//
// Round 5 (critic review of round 4; see API.md, "Round 5: solid view"):
//   - Hero: a three-quarter figure made of boxes with a top face and two side faces, in four facings
//     (anim/rig_hero_3d.js). It starts with its visor toward the camera.
//   - Slab: the top is the light olive-gold step with a glossy streak. The sides are navy panels under a light lip.
//   - Stack: plates with cut corners, a highlight on the near top edges, rivets, and taller glass gaps with a core line.
//   - Wires: a raised tube with a white-cyan core. The deck beside it has a flat cool tint. Two wires drop over the edge.
//   - Light on the deck: every step is a flat shape. The pool in front of the stack is a clean ellipse, and the key
//     light cuts the shadow of the stack out of it as one hard shape. The hero's shadow is as wide as its body.
//   - Backdrop: four flat teal steps and a field of motes. The far beams (diagonal stripes) are gone.
// Round 4 rules that still hold: the camera frames the whole stack and the hero, the light is flat (ambient plus
// the key light show each face at its authored ramp step), and the room has no round point light.

import { parseRoom, createSolidWorld, createSolidController } from '../phys/index.js';
import { loadBuiltinRig, createAnimator } from '../anim/index.js';
import { createHero3D, hero3dFacing, polyCentre } from '../anim/rig_hero_3d.js';
import { ROOMS, LOOK } from '../content/index.js';

const W = 480, H = 270;
const B = (i) => i * 32 + 16;            // ramp entry (0..7) to the step field
const CYAN = '#3fe0ff';
const PLATE_MASK = Object.freeze(['outline', 'noglow', 'noshadow']);   // a halo never covers a plate of the stack
const LAMP_MASK = Object.freeze(['noshadow']);
const DECK = LOOK.deck, LIT = LOOK.deckLit;
// World (x, y down, z) to screen. Orthographic 2:1.
const sx = (x, z) => x - z;
const sy = (x, y, z) => (x + z) / 2 + y;

// Stack layers from the bottom: [height, kind, grow]. grow widens the footprint (px a side; negative insets).
// On screen a face that stands d px in front of another hides d px of it, so the overhangs are small.
// The sum is the height of the physics box (78). Order as in the reference: base plate, copper block,
// teal sheet, then gold plates with glowing glass between them, then the wide gold cap.
// Round 5: each glass gap is 2 px taller (7, 7, 9). The copper block gave the 6 px.
// Round 6: the plates over the teal sheet and the cap are gold (LOOK.stackGold: the top is #ffb23d with a
// #ffd36b rim, where round 5 had the orange #f2a24a). The teal sheet shows 6 px of bright teal with a core line.
export const SOLID_STACK = Object.freeze([
  [4, 'brass', 7], [12, 'copper', 0], [9, 'teal', 3], [7, 'glow', -1], [8, 'copper', 1], [7, 'glow', -1],
  [8, 'copper', 1], [9, 'glow', 0], [14, 'cap', 3],
]);
const STACK = SOLID_STACK;
const STACK_BOX = { x0: -32, x1: 32, z0: -102, z1: -38 };
const SLAB = { x0: -50, x1: 50, z0: -220, z1: 220, h: 20 };
const KEY = -1900;                        // the slab is behind every other piece
const CUT = 3;                            // px cut from each corner of a plate of the stack

// The side of the slab (round 6): under a 2 px light lip a navy face 16 px tall and a 2 px dark foot. The face
// has a panel seam every `seam` px along the slab and one rivet in the middle of each panel.
export const SOLID_SIDE = Object.freeze({ lip: 2, face: 16, foot: 2, seam: 60 });
// The pool of light on the deck in front of the stack (the glow of the glass on the metal). A circle on the deck,
// so an ellipse twice as wide as it is high on the screen. One flat step (#ffd08a on #c9b79a), a flat shape.
// Round 6: it is smaller (radius 36, was 50) and no longer reaches the edges of the deck.
export const SOLID_POOL = Object.freeze({ x: 0, z: -8, r: 36, sides: 28 });
// The glossy streak on the deck (round 6): one band that runs the length of the deck, from the left edge near
// the camera to the right edge behind the stack. z is where it meets the left edge, skew how far it moves in z on
// its way to the right edge. bands: [offset, width] in z. The first is the band (#ffd08a), the second its core
// (#f2e6d0), so the streak has two steps. Round 5 had two short bands that crossed the deck.
export const SOLID_STREAK = Object.freeze({ z: 138, skew: -300, bands: [[0, 40], [15, 10]] });
// The backdrop (round 6): a vertical ramp of four flat teal steps, darkest at the top. `bands` are the screen
// rows (for the camera at the spawn point) where the next step begins. Each step edge is broken by a checker of
// cells `dither` px square, two rows high (records id `backDither`). `rings` is the same ramp as very wide
// ellipses, for the far layer of the descent (descent/world.js draws SOLID_BACK.rings).
const BACK_BANDS = [84, 164, 232];
export const SOLID_BACK = Object.freeze({
  steps: ['#0c1c26', '#12303a', '#1a4350', '#1f5a66'], bands: BACK_BANDS, dither: 2,
  rings: BACK_BANDS.map((y) => [240, y + 4000, 12000, 4000]), follow: 0.15,
});
export const SOLID_MOTES = 44;
// Signal wires on the deck (world x, z), as polylines. The descent draws the same list (descent/target.js).
// Round 6: no wire runs on the deck in front of the stack (x -34 to 34, z -38 to 6). That place is the boss's.
export const SOLID_WIRES = Object.freeze([[[-22, 216], [-22, 74], [20, 74], [20, 14], [-14, 14]], [[26, 216], [26, 150], [-6, 150], [-6, 110]],
  [[-14, -110], [-14, -160], [30, -160], [30, -216]], [[10, -110], [10, -130], [40, -130]]]);
// The two leads that run to the edge of the slab: [z, ...]. Each goes from x 20 to the edge and drops down the side.
export const SOLID_LEADS = Object.freeze([14, 74]);
// Two contact pads on the right face of the stack: [z, ...]. Each has a short lead that drops over the edge.
export const SOLID_PADS = Object.freeze([-82, -54]);
// The deck in front of the stack that the room keeps free of wires and pads (world x, z): the boss stands there.
export const SOLID_BOSS_ROOM = Object.freeze({ x0: -34, x1: 34, z0: -38, z1: 6 });

// The key light. dir is the way the light travels on the screen (y down). atan2(1, -2) is the screen line of
// world +z, so shadows fall along the slab toward the camera: the lamp is high behind the stack.
// length 0.5: the stack (a 63 px caster, the most the height buffer holds) throws about 31 px.
// intensity: ambient (0.5) plus this (0.5) is 1, the light level at which a face shows its authored ramp step.
export const SOLID_KEY = Object.freeze({ dir: Math.atan2(1, -2), length: 0.5, maxLength: 32, steps: 2, tip: 3, bias: 1, color: '#ffd08a', intensity: 0.65 });

// The camera. The stack is fixed in the frame while the hero is in reach of it: its top is STACK_TOP_MARGIN px
// under the top edge. The camera moves only to keep the hero inside the frame (HERO_BOX, screen px).
const STACK_SCREEN = { x: 70, top: -151 };       // screen centre x of the stack and its highest pixel (cap studs)
const STACK_TOP_MARGIN = 20;
const HERO_BOX = { left: 48, right: 432, top: 76, bottom: 256 };   // limits for the feet point
const CAM_HERO = 0.45;                            // how much of the hero's x move the camera follows

// Where the camera wants to be for a hero feet point on screen (world px). Pure. out = {x, y}.
export function solidCamera(hx, hy, out = { x: 0, y: 0 }) {
  let tx = CAM_HERO * hx + (1 - CAM_HERO) * STACK_SCREEN.x - 215;
  tx = Math.min(hx - HERO_BOX.left, Math.max(hx - HERO_BOX.right, tx));
  let ty = STACK_SCREEN.top - STACK_TOP_MARGIN;
  ty = Math.min(hy - HERO_BOX.top, Math.max(hy - HERO_BOX.bottom, ty));
  out.x = Math.round(tx); out.y = Math.round(ty);
  return out;
}

// World px below the slab top (y is down) at which a fallen hero goes back to the spawn point.
export const FALL_LIMIT = 240;

// The hero's line and trim in B1 are the B1 browns (hero_sheet.jpg has a brown line and brown trim, and the shared
// set has no brown). views/side.js makes the same choice for the side rig.
const HERO_COLORS = Object.freeze({ line: '#3a1d10', brown: '#6b3216', pipeD: '#a2501f' });
const HERO_CAST = 34;                     // the height of the hero's caster for the key light (px)

// Clip a convex polygon [[x, z], ...] to a box. Sutherland and Hodgman, one edge of the box at a time.
function clipBox(pts, x0, z0, x1, z1) {
  const cut = (src, ax, lim, keepLess) => {
    const res = [];
    for (let i = 0; i < src.length; i++) {
      const a = src[i], b = src[(i + 1) % src.length];
      const ina = keepLess ? a[ax] <= lim : a[ax] >= lim, inb = keepLess ? b[ax] <= lim : b[ax] >= lim;
      if (ina) res.push(a);
      if (ina !== inb) { const t = (lim - a[ax]) / (b[ax] - a[ax]); res.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]); }
    }
    return res;
  };
  return cut(cut(cut(cut(pts, 0, x0, false), 0, x1, true), 1, z0, false), 1, z1, true);
}

export function createSolidView() {
  let ctx = null, room = null, world = null, ctrl = null, anim = null;
  let tick = 0, curClip = '', facing = 0;
  let driver = null, dox = 0, doz = 0;    // the shell's game moves the hero on the deck (setDriver)
  const hero3d = createHero3D(HERO_COLORS);
  const camera = { x: 0, y: 0, zoom: 1, view: 'solid', shake: { x: 0, y: 0 }, target: { x: 0, y: 0 } };
  const view = { id: 'solid', camera };
  // The deck is drawn turned 45 degrees (sx = x - z). A yaw of -45 degrees makes up move up the screen and right move right.
  const yaw = -Math.PI / 4;
  let stBack = [], stWorld = [], moving = [], roomLights = [];
  // Round 15: the stack sleeps until its core fits (views/game.js). A sleeping stack has dark glass with no glow,
  // plates two steps darker, dark pad windows, and no pool of light at its foot. setAsleep rebuilds the static art.
  let asleep = false;
  // Round 15 c: the room on the deck (content/rooms.js: demo_solid, the Stack Deck, or solid_gate, the Gate Deck)
  // and whether the Gate Deck's gate is open. setRoom and setGate rebuild the static art.
  let roomId = 'demo_solid', gateOpen = false;
  const hasStack = () => room.boxes.some((b) => b.id === 'stack');
  const dimmed = new Map();
  // A ramp two steps darker: each colour moves down two places, and the darkest is kept.
  const dim = (r) => { if (!dimmed.has(r)) dimmed.set(r, Object.freeze([r[0], r[0], r[0], ...r.slice(1, -2)])); return dimmed.get(r); };
  const dyn = [], lights = [];
  // The contact shadow under the hero: a flat diamond as wide as the body, in the colour of the core of a key
  // shadow on the deck (#4a555c), so it joins the long shadow the key light throws from the hero's occluder.
  const shadowRec = { type: 'poly', x: 0, y: 0, pts: [-13, 0, 0, -6.5, 13, 0, 0, 6.5], ramp: DECK, step: B(2), normalMode: 'flat', mask: 'noshadow', z: 0, height: 0, id: 'heroShadow' };
  // Casters for the key light, in screen px: the footprint of the stack and of the hero, each with a height.
  // The hero's footprint is 12 px square on the deck: a diamond 24 px wide, the width of the body.
  const stackOcc = { type: 'poly', x: 0, y: 0, pts: [0, 0, 0, 0, 0, 0, 0, 0], height: 63 };
  const heroOcc = { type: 'poly', x: 0, y: 0, pts: [-12, 0, 0, -6, 12, 0, 0, 6], height: HERO_CAST };
  const occluders = [stackOcc, heroOcc];
  const frame = {
    camera: { x: 0, y: 0, zoom: 1, view: 'solid' }, time: 0, dt: 1 / 60, palette: 'B1',
    ambient: [0.48, 0.5, 0.56], lights, occluders, key: SOLID_KEY, clear: SOLID_BACK.steps[0],
  };
  const camT = { x: 0, y: 0 };
  let cam0x = 0, cam0y = 0;               // the camera at the spawn point: the backdrop is placed for it
  // Motes: a fixed field of specks that drift up. Records are made once (buildMotes) and moved each frame.
  const motes = [];

  function setup() {
    tick = 0; curClip = ''; facing = 0;
    room = parseRoom(ROOMS[roomId]);
    world = createSolidWorld(room);
    ctrl = createSolidController({});
    anim = createAnimator(loadBuiltinRig('hero_3d'));
    const sp = room.entities.find((e) => e.type === 'spawn').args.px;
    ctrl.spawn(sp[0], sp[1], sp[2]);
    ctrl.setYaw(yaw);
    solidCamera(sx(sp[0], sp[2]), sy(sp[0], sp[1] + ctrl.half[1], sp[2]), camT);
    cam0x = camT.x; cam0y = camT.y;
    buildStatic();
  }

  function chooseClip() {
    const s = ctrl.state;
    const moving2 = Math.hypot(s.vx, s.vz) > 12 || Math.abs(s.vy) > 40;
    const want = view.clip || (s.rolling ? 'roll' : (moving2 ? 'walk' : 'idle'));
    if (want !== curClip) { anim.play(want, { blend: 0.06 }); curClip = want; }
  }
  // The shell's game runs this room on the floor plane (a plan controller: x, y). Its x is world x + ox and its y
  // is world z + oz. The view copies that place into its own controller state each tick and does not step it:
  // the hero stays on the deck. view.clip is a clip id for a combat pose, or ''.
  view.clip = '';
  view.flash = false;                    // the shell sets it for the white frames of a hit (as views/side.js)
  view.stun = false;                     // the shell sets it while the hero is stunned: dark visor, marks over the head
  view.shakeX = 0; view.shakeY = 0;
  view.setDriver = (c, ox = 0, oz = 0) => {
    driver = c || null; dox = ox; doz = oz; view.clip = ''; view.flash = false; view.stun = false; curClip = '';
    if (driver) { const s = ctrl.state, d = driver.state; ctrl.spawn(d.x - dox, -ctrl.half[1], d.y - doz); s.px = s.x; s.pz = s.z; }
  };
  function drive() {
    const s = ctrl.state, d = driver.state;
    s.px = d.px - dox; s.pz = d.py - doz; s.py = s.y = -ctrl.half[1];
    s.x = d.x - dox; s.z = d.y - doz; s.vx = d.vx; s.vz = d.vy; s.vy = 0;
    s.rolling = d.rolling; s.ground = true; s.hp = d.hp;
  }

  view.init = (c) => { ctx = c; setup(); };
  view.setRoom = (id) => {
    if (!ROOMS[id] || ROOMS[id].view !== 'solid' || (id === roomId && room)) return;
    roomId = id; gateOpen = false;
    if (ctx) { room = parseRoom(ROOMS[id]); world = createSolidWorld(room); buildStatic(); }
  };
  view.roomId = () => roomId;
  view.setGate = (open) => { open = !!open; if (open === gateOpen) return; gateOpen = open; if (room) buildStatic(); };
  view.setAsleep = (on) => { on = !!on; if (on === asleep) return; asleep = on; if (room) buildStatic(); };
  view.asleep = () => asleep;
  view.enter = () => { ctx.renderer.setRoomSDF(null); curClip = ''; chooseClip(); follow(true); };
  view.exit = () => {};
  view.world = null;

  // The hero's feet on screen. The controller position is the centre of its box; the feet are half a box lower.
  const hs = { x: 0, y: 0, wx: 0, wy: 0, wz: 0 };
  function heroScreen(alpha = 1) {
    const s = ctrl.state;
    const x = s.px + (s.x - s.px) * alpha, y = s.py + (s.y - s.py) * alpha, z = s.pz + (s.z - s.pz) * alpha;
    const fy = y + ctrl.half[1];
    hs.x = sx(x, z); hs.y = sy(x, fy, z); hs.wx = x; hs.wy = fy; hs.wz = z;
    return hs;
  }
  function follow(snap) {
    const h = heroScreen(1);
    solidCamera(h.x, h.y, camT);
    camera.target.x = camT.x; camera.target.y = camT.y;
    camera.x = snap ? camT.x : camera.x + (camT.x - camera.x) * 0.1;
    camera.y = snap ? camT.y : camera.y + (camT.y - camera.y) * 0.1;
  }

  view.update = (dt) => {
    tick++;
    if (driver) drive(); else ctrl.step(ctx.core.input, world, dt);
    // Off the slab there is nothing under the hero. After FALL_LIMIT px of fall it is printed again at the spawn point
    // (before the integration pass of round 4 it fell for ever).
    if (ctrl.state.y > FALL_LIMIT) view.reset();
    chooseClip();
    // The hero looks the way it moves: one of four facings along the world axes (anim/rig_hero_3d.js).
    const s = ctrl.state;
    facing = hero3dFacing(s.vx, s.vz, facing);
    anim.setYaw(0);
    anim.setFacing(1);
    anim.setOrigin(s.x, -s.y);
    anim.update(dt);
    follow(false);
  };

  // ------------------------------------------------------------------ static art

  const P = (x, y, z) => [sx(x, z), sy(x, y, z)];
  // A polygon from screen points. polyCentre picks the centre, so the renderer draws the points where they are.
  const pcx = [], pcy = [], pcc = { x: 0, y: 0 };
  function poly(out, pts, ramp, base, z, extra) {
    pcx.length = 0; pcy.length = 0;
    for (const [px, py] of pts) { pcx.push(px); pcy.push(py); }
    const { x: cx, y: cy } = polyCentre(pcx, pcy, pts.length, pcc);
    const rel = [];
    for (const [px, py] of pts) rel.push(px - cx, py - cy);
    const r = { type: 'poly', x: cx, y: cy, pts: rel, normalMode: 'flat', z };
    if (typeof ramp === 'string' && ramp[0] === '#') r.palette = ramp; else { r.ramp = ramp; r.step = B(base); }
    if (extra) Object.assign(r, extra);
    out.push(r);
    return r;
  }
  // A convex polygon with any number of points, as records of at most 8 points: slices round the centre that
  // overlap by one edge, so no seam shows between two slices.
  function convex(out, pts, ramp, base, z, extra) {
    const n = pts.length;
    if (n < 3) return;
    if (n <= 8) { poly(out, pts, ramp, base, z, extra); return; }
    let cx = 0, cy = 0;
    for (const p of pts) { cx += p[0]; cy += p[1]; }
    const c = [cx / n, cy / n];
    for (let i = 0; i < n; i += 5) {
      const piece = [c];
      for (let j = 0; j <= 6; j++) piece.push(pts[(i + j) % n]);
      poly(out, piece, ramp, base, z, extra);
    }
  }
  // A circle on a level plane (world x, z, radius), cut to a box in x and z. On the screen it is an ellipse.
  function disc(out, cx, cz, r, sides, box, y, ramp, base, z, extra) {
    const ring = [];
    for (let i = 0; i < sides; i++) { const a = (i / sides) * Math.PI * 2; ring.push([cx + Math.cos(a) * r, cz + Math.sin(a) * r]); }
    convex(out, clipBox(ring, box.x0, box.z0, box.x1, box.z1).map(([x, z]) => P(x, y, z)), ramp, base, z, extra);
  }
  // An ellipse in screen px.
  function ellipse(out, cx, cy, rx, ry, sides, ramp, base, z, extra) {
    const ring = [];
    for (let i = 0; i < sides; i++) { const a = (i / sides) * Math.PI * 2; ring.push([cx + Math.cos(a) * rx, cy + Math.sin(a) * ry]); }
    const a = out.length;
    convex(out, ring, ramp, base, z, extra);
    return a;
  }
  // A quad on a level plane (y), in world x and z.
  const ground = (out, x0, z0, x1, z1, y, ramp, base, z, extra) => poly(out, [P(x0, y, z0), P(x1, y, z0), P(x1, y, z1), P(x0, y, z1)], ramp, base, z, extra);
  // Quads on the two faces we see: the +z face (left on screen) and the +x face (right on screen).
  const faceZ = (out, x0, x1, y0, y1, z, ramp, base, key, extra) => poly(out, [P(x0, y0, z), P(x1, y0, z), P(x1, y1, z), P(x0, y1, z)], ramp, base, key, extra);
  const faceX = (out, x, z0, z1, y0, y1, ramp, base, key, extra) => poly(out, [P(x, y0, z0), P(x, y0, z1), P(x, y1, z1), P(x, y1, z0)], ramp, base, key, extra);

  // Ramp steps of a material. With the light of this view at level 1 a face shows exactly its step.
  // copper (8 steps): 0 line, 1-2 #6b3216, 3 #a2501f, 4 #d9772c, 5-6 #f2a24a, 7 #ffd08a.
  // stackGold (8 steps): 0 line, 1-2 #a2501f, 3 #d9772c, 4 #f2a24a, 5-6 #ffb23d, 7 #ffd36b.
  // tealSheet (8 steps): 0 #12303a, 1-2 #1a4350, 3 #1f5a66, 4 #2b7b86, 5-6 #3fe0ff, 7 #bff8ff.
  // deck (8 steps): 0 line, 1-2 #4a555c, 3 #6e5f52, 4 #c9b79a, 5-6 #ffd08a, 7 #f2e6d0.
  const LOOKS = {
    //        ramp        top rim left right corner
    block: [LOOK.copper, 5, 7, 4, 3, 5],
    copper: [LOOK.stackGold, 5, 7, 4, 3, 5],
    cap: [LOOK.stackGold, 5, 7, 4, 3, 5],
    brass: [DECK, 4, 5, 3, 2, 4],
    pad: [LOOK.steel, 4, 5, 3, 1, 4],
    teal: [LOOK.tealSheet, 4, 5, 4, 3, 4],
  };

  // The three faces we see of a plate with cut corners, between two heights: the +z face, the cut corner that
  // looks at the camera (6 px wide for a 3 px cut) and the +x face. steps = [left, corner, right].
  function sides(out, b, c, ya, yb, ramp, steps, key, ex) {
    const { x0, x1, z0, z1 } = b;
    faceZ(out, x0 + c, x1 - c, ya, yb, z1, ramp, steps[0], key, ex);
    poly(out, [P(x1 - c, ya, z1), P(x1, ya, z1 - c), P(x1, yb, z1 - c), P(x1 - c, yb, z1)], ramp, steps[1], key, ex);
    faceX(out, x1, z0 + c, z1 - c, ya, yb, ramp, steps[2], key, ex);
  }
  // The top of a plate with cut corners, g px inside its edge: 8 points.
  const octagon = (b, c, g, y) => [P(b.x0 + g + c, y, b.z0 + g), P(b.x1 - g - c, y, b.z0 + g), P(b.x1 - g, y, b.z0 + g + c), P(b.x1 - g, y, b.z1 - g - c),
    P(b.x1 - g - c, y, b.z1 - g), P(b.x0 + g + c, y, b.z1 - g), P(b.x0 + g, y, b.z1 - g - c), P(b.x0 + g, y, b.z0 + g + c)];

  // A plate: a box with cut corners. y0 is the top (smaller y), h the height. All faces share z and material, so
  // the outline goes round the plate. The top has a lit rim. Each face has a 1 px highlight along its top edge
  // and, on a tall plate, a shaded foot. The cut corner is one step lighter than the +z face: it looks at the camera.
  function plate(out, b, o) {
    const { x0, x1, y0, z0, z1 } = b, y1 = y0 + b.h, c = o.cut ?? CUT;
    const key = Math.round(4 * ((x0 + x1) / 2 + (z0 + z1) / 2) - 2 * (y0 + y1) / 2) + (o.zOff || 0);
    const hgt = Math.min(63, Math.max(0, -y0));
    const [ramp0, top, rim, left, right, corner] = LOOKS[o.look];
    const ramp = o.dim ? dim(ramp0) : ramp0;
    const ex = { mask: o.mask || PLATE_MASK, material: o.material ?? 1, height: hgt };
    const rm = o.rim ?? 2;
    poly(out, octagon(b, c, 0, y0), ramp, rim, key, ex);
    if (x1 - x0 > rm * 2 + c * 2 + 2) poly(out, octagon(b, c, rm, y0), ramp, top, key, ex);
    if (o.patch) poly(out, octagon(b, c + 3, o.patch, y0), ramp, rim, key, ex);       // the lighter middle of the cap
    sides(out, b, c, y0, y1, ramp, [left, corner, right], key, ex);
    sides(out, b, c, y0, y0 + 1, ramp, [rim, rim, left + 1], key, ex);
    if (b.h >= 8) sides(out, b, c, y1 - 2, y1, ramp, [left - 1, left, right - 1], key, ex);
    return key;
  }

  // A rivet on a level plane: a 3 px disc with a light middle and a shadow pixel under it, toward the camera.
  function rivet(out, x, y, z, zz, height, ramp = LOOK.copper, body = 4, lit = 7, shade = 2) {
    const px = Math.round(sx(x, z)), py = Math.round(sy(x, y, z));
    const ex = { normalMode: 'flat', height, mask: 'noshadow' };
    out.push({ type: 'rbox', x: px + 0.5, y: py + 2.5, w: 3, h: 1, r: 0, ramp, step: B(shade), z: zz, ...ex });
    out.push({ type: 'circle', x: px + 0.5, y: py + 0.5, w: 3, ramp, step: B(body), z: zz + 1, ...ex });
    out.push({ type: 'rbox', x: px + 0.5, y: py + 0.5, w: 1, h: 1, r: 0, ramp, step: B(lit), z: zz + 2, ...ex });
  }

  // A signal wire on a level plane, in world x and z. Rows on the screen from the top: 2 px of tinted deck, a
  // 3 px tube (cyan, a white-cyan core, cyan), 1 px of shade under the tube, 2 px of
  // tinted deck. The tint is flat, one cyan step (LOOK.deckTint; round 5 had a grey that did not read as light
  // from the wire). The tube and its core are lamps for the halo pass.
  // The row under the tube is the shade tone of the deck: the tube stands on the deck.
  function wire(out, ax, az, bx, bz, y, z, k = 0.9) {
    // Each run is 2 px longer at both ends, so two runs close their corner.
    const len = Math.hypot(bx - ax, bz - az), ux = (bx - ax) / len, uz = (bz - az) / len;
    const p0 = P(ax - ux * 2, y, az - uz * 2), p1 = P(bx + ux * 2, y, bz + uz * 2);
    const h = Math.max(0, -y);
    const strip = (ya, yb, ramp, base, zz, extra) => poly(out, [[p0[0], p0[1] + ya], [p1[0], p1[1] + ya], [p1[0], p1[1] + yb], [p0[0], p0[1] + yb]], ramp, base, zz, extra);
    strip(-4, 4, LOOK.deckTint, 4, z, { height: h, id: 'wireTint' });
    strip(1, 2, DECK, 3, z + 1, { height: h, id: 'wireFoot' });
    strip(-2, 1, LOOK.cyan, 5, z + 1, { emissive: { color: CYAN, k }, height: h, mask: LAMP_MASK, id: 'wire' });
    strip(-1, 0, LOOK.cyan, 7, z + 2, { emissive: { color: CYAN, k }, height: h, mask: LAMP_MASK, id: 'wireCore' });
  }
  // The drop of a wire over the edge of the slab: the tube runs down the +x face to a socket. The face beside
  // it is tinted one step (teal on the navy panel).
  function drop(out, x, z, y1, key) {
    faceX(out, x, z - 3.5, z + 3.5, 2, y1 + 1, LOOK.slabSide, 7, key, { id: 'dropTint' });
    faceX(out, x, z - 1.5, z + 1.5, 0, y1, LOOK.cyan, 5, key + 1, { emissive: { color: CYAN, k: 0.9 }, height: 0, mask: LAMP_MASK, id: 'drop' });
    faceX(out, x, z - 0.5, z + 0.5, 0, y1, LOOK.cyan, 7, key + 2, { emissive: { color: CYAN, k: 0.9 }, height: 0, mask: LAMP_MASK, id: 'dropCore' });
    faceX(out, x, z - 2.5, z + 2.5, y1, y1 + 2, LOOK.steel, 5, key + 2, { id: 'dropSocket' });
    // The bend at the edge: a bright node where the tube turns down.
    const [px, py] = P(x, 0, z);
    out.push({ type: 'rbox', x: px, y: Math.round(py), w: 4, h: 3, r: 1, ramp: LOOK.cyan, step: B(7), normalMode: 'flat', z: key + 3, mask: LAMP_MASK, emissive: { color: CYAN, k: 0.9 }, id: 'dropNode' });
  }

  function buildSlab(out) {
    const { x0, x1, z0, z1, h } = SLAB;
    const ex = { mask: 'outline', material: 1, height: 0 };
    const top = { x0: x0 + 2, z0: z0 + 2, x1: x1 - 2, z1: z1 - 2 };
    // Top: a lit lip round the deck plate. The deck is the light olive-gold step.
    ground(out, x0, z0, x1, z1, 0, DECK, 5, KEY, ex);
    ground(out, top.x0, top.z0, top.x1, top.z1, 0, DECK, 4, KEY, ex);
    // Plate seams: a dark groove with a lit far edge. Each plate has a thin inset line, as the reference plates.
    const seams = [-165, -55, 55, 165];
    for (const z of seams) {
      ground(out, top.x0, z, top.x1, z + 1.5, 0, DECK, 3, KEY, ex);
      ground(out, top.x0, z - 1.5, top.x1, z, 0, DECK, 5, KEY, ex);
    }
    const ends = [top.z0, ...seams, top.z1];
    for (let i = 0; i < ends.length - 1; i++) {
      const a = ends[i] + 9, b = ends[i + 1] - 9, base = 4;
      if (b - a < 20) continue;
      ground(out, x0 + 12, a, x1 - 12, b, 0, DECK, base - 1, KEY, ex);
      ground(out, x0 + 13.5, a + 1.5, x1 - 12, b, 0, DECK, base, KEY, ex);
    }
    // Light on the deck: flat shapes with hard edges. The pool in front of the stack, then the glossy streak:
    // one band with a lighter core that runs the length of the deck. They use the lit ramps, whose shadow
    // colours are the deck's, so a key shadow cuts through them as one shape.
    const lit = { height: 0, material: 2 };
    if (!asleep && hasStack()) disc(out, SOLID_POOL.x, SOLID_POOL.z, SOLID_POOL.r, SOLID_POOL.sides, top, 0, LIT, 5, KEY + 1, { ...lit, id: 'stackPool' });
    SOLID_STREAK.bands.forEach(([dz, wd], i) => {
      const a = SOLID_STREAK.z + dz, b = a + SOLID_STREAK.skew;
      const quad = clipBox([[top.x0, a], [top.x1, b], [top.x1, b + wd], [top.x0, a + wd]], top.x0, top.z0, top.x1, top.z1);
      convex(out, quad.map(([x, z]) => P(x, 0, z)), i ? LOOK.deckGloss : LIT, 5, KEY + 1, { ...lit, id: i ? 'streakCore' : 'streak' });
    });
    // Side faces (round 6): a navy face under a light lip, with a dark foot. The +z end (left on the screen) is
    // one step lighter than the long +x side. Under the lip a 1 px shade row, over the foot a 1 px lit row.
    const SD = LOOK.slabSide, y0 = SOLID_SIDE.lip, y1 = y0 + SOLID_SIDE.face;
    faceZ(out, x0, x1, 0, h, z1, SD, 5, KEY, ex);
    faceX(out, x1, z0, z1, 0, h, SD, 4, KEY, ex);
    faceZ(out, x0, x1, 0, y0, z1, DECK, 6, KEY, ex);                // the lip
    faceX(out, x1, z0, z1, 0, y0, DECK, 4, KEY, ex);
    faceZ(out, x0, x1, y0, y0 + 1, z1, SD, 4, KEY, ex);             // the shade under the lip
    faceX(out, x1, z0, z1, y0, y0 + 1, SD, 3, KEY, ex);
    faceZ(out, x0, x1, y1 - 1, y1, z1, SD, 7, KEY, ex);             // the lit lower edge of the face
    faceX(out, x1, z0, z1, y1 - 1, y1, SD, 5, KEY, ex);
    faceZ(out, x0, x1, y1, h, z1, DECK, 3, KEY, ex);                // the foot: a rail in the shade tone of the deck
    faceX(out, x1, z0, z1, y1, h, DECK, 2, KEY, ex);
    // Panel seams: a dark line with a lit line beside it. One brass rivet in the middle of each panel.
    const sideRivet = (px, py, id) => {
      out.push({ type: 'rbox', x: px, y: py + 1, w: 2, h: 2, r: 0, ramp: SD, step: B(1), normalMode: 'flat', z: KEY + 1, id });
      out.push({ type: 'rbox', x: px, y: py, w: 2, h: 2, r: 0, ramp: DECK, step: B(4), normalMode: 'flat', z: KEY + 2, id });
      out.push({ type: 'rbox', x: px - 0.5, y: py - 0.5, w: 1, h: 1, r: 0, ramp: DECK, step: B(6), normalMode: 'flat', z: KEY + 3, id });
    };
    const first = Math.ceil((z0 + 1) / SOLID_SIDE.seam) * SOLID_SIDE.seam;
    let prev = z0;
    for (let z = first; z <= z1; z += SOLID_SIDE.seam) {
      const end = z >= z1;
      if (!end) {
        faceX(out, x1, z, z + 1, y0 + 1, y1 - 1, SD, 1, KEY, { ...ex, id: 'sideSeam' });
        faceX(out, x1, z + 1, z + 2, y0 + 1, y1 - 1, SD, 5, KEY, { ...ex, id: 'sideSeamLit' });
      }
      const mid = (prev + Math.min(z, z1)) / 2, [px, py] = P(x1, (y0 + y1) / 2, mid);
      sideRivet(Math.round(px), Math.round(py), 'sideRivet');
      prev = z;
    }
    if (prev < z1 - 8) { const [px, py] = P(x1, (y0 + y1) / 2, (prev + z1) / 2); sideRivet(Math.round(px), Math.round(py), 'sideRivet'); }
    { const [px, py] = P(-24, (y0 + y1) / 2, z1); sideRivet(Math.round(px), Math.round(py), 'sideRivet'); const [qx, qy] = P(24, (y0 + y1) / 2, z1); sideRivet(Math.round(qx), Math.round(qy), 'sideRivet'); }
    // Signal wires on the deck, as in the reference. The near one ends in a socket short of the boss's place.
    // Rivets along both long edges.
    for (let z = -200; z <= 200; z += 40) for (const x of [-44, 44]) rivet(out, x, 0, z, KEY + 8, 0);
    if (!hasStack()) return;
    const wires = SOLID_WIRES;
    for (const w of wires) for (let i = 0; i < w.length - 1; i++) wire(out, w[i][0], w[i][1], w[i + 1][0], w[i + 1][1], 0, KEY + 2);
    { const e = wires[0][wires[0].length - 1], [px, py] = P(e[0], 0, e[1]);
      out.push({ type: 'rbox', x: Math.round(px), y: Math.round(py), w: 8, h: 5, r: 1, ramp: LOOK.steel, step: B(3), normalMode: 'flat', z: KEY + 6, mask: 'outline', id: 'wireSocket' });
      out.push({ type: 'rbox', x: Math.round(px), y: Math.round(py) - 0.5, w: 4, h: 2, r: 0, ramp: LOOK.cyan, step: B(7), normalMode: 'flat', z: KEY + 7, mask: LAMP_MASK, emissive: { color: CYAN, k: 0.9 }, id: 'wireSocket' }); }
    // Leads run to the edge and drop down the side of the slab, as in the reference: two from the near wire and
    // one from each contact pad on the right face of the stack.
    for (const z of SOLID_LEADS) { wire(out, 20, z, x1 - 2, z, 0, KEY + 2); drop(out, x1, z, h - 5, KEY + 5); }
    for (const z of SOLID_PADS) { wire(out, 42, z, x1 - 2, z, 0, KEY + 2); drop(out, x1, z, h - 5, KEY + 5); }
  }

  // The Gate Deck's fence: steel plates across the deck, and the gate in its middle. A shut gate is a dark teal plate
  // with a red lamp on its near face. An open gate has sunk: a dark slot in the deck with cyan edges.
  // Round 15 c (review): a long, thin plate (the fence and the gate) is cut into x slices of at most SLICE px, each
  // with its own depth key. One key for a 36 x 12 plate draws it over a hero who stands in front of its ends. A slice
  // shorter than the plate's depth sorts right: over a hero behind it, under a hero in front of it. The shape is
  // the same plate: its top is clipped, so no seam or notch shows between two slices.
  const SLICE = 8;
  // Clip a convex polygon of [x, z] points to a <= x <= b (two passes of Sutherland-Hodgman).
  function clipX(pts, a, b) {
    let p = pts;
    for (const [lim, keep] of [[a, (x) => x >= a - 1e-6], [b, (x) => x <= b + 1e-6]]) {
      const o = [];
      for (let i = 0; i < p.length; i++) {
        const u = p[i], v = p[(i + 1) % p.length];
        if (keep(u[0])) o.push(u);
        if (keep(u[0]) !== keep(v[0])) { const t = (lim - u[0]) / (v[0] - u[0]); o.push([lim, u[1] + t * (v[1] - u[1])]); }
      }
      p = o;
    }
    return p;
  }
  function stripPlate(out, b, o) {
    const { x0, x1, y0, z0, z1 } = b, y1 = y0 + b.h, c = o.cut ?? CUT, rm = o.rim ?? 2;
    const [ramp0, top, rim, left, right, corner] = LOOKS[o.look];
    const ramp = o.dim ? dim(ramp0) : ramp0;
    const ex = { mask: o.mask || PLATE_MASK, material: o.material ?? 1, height: Math.min(63, Math.max(0, -y0)) };
    const oct = (g) => [[x0 + g + c, z0 + g], [x1 - g - c, z0 + g], [x1 - g, z0 + g + c], [x1 - g, z1 - g - c],
      [x1 - g - c, z1 - g], [x0 + g + c, z1 - g], [x0 + g, z1 - g - c], [x0 + g, z0 + g + c]];
    const n = Math.max(1, Math.ceil((x1 - x0) / SLICE)), L = (x1 - x0) / n, keys = [];
    for (let i = 0; i < n; i++) {
      const a = x0 + i * L, e = a + L, key = Math.round(4 * ((a + e) / 2 + (z0 + z1) / 2));
      keys.push(key);
      const cap = (g, step) => { const q = clipX(oct(g), a, e); if (q.length >= 3) convex(out, q.map(([x, z]) => P(x, y0, z)), ramp, step, key, ex); };
      cap(0, rim);
      if (x1 - x0 > rm * 2 + c * 2 + 2) cap(rm, top);
      const fa = Math.max(a, x0 + c), fb = Math.min(e, x1 - c), last = i === n - 1;
      const bands = [[y0, y1, [left, corner, right]], [y0, y0 + 1, [rim, rim, left + 1]]];
      if (b.h >= 8) bands.push([y1 - 2, y1, [left - 1, left, right - 1]]);
      for (const [ya, yb, st] of bands) {
        if (fb > fa) faceZ(out, fa, fb, ya, yb, z1, ramp, st[0], key, ex);
        if (last) {
          poly(out, [P(x1 - c, ya, z1), P(x1, ya, z1 - c), P(x1, yb, z1 - c), P(x1 - c, yb, z1)], ramp, st[1], key, ex);
          faceX(out, x1, z0 + c, z1 - c, ya, yb, ramp, st[2], key, ex);
        }
      }
    }
    return (x) => keys[Math.min(n - 1, Math.max(0, Math.floor((x - x0) / L)))];
  }

  function buildFence(out) {
    for (const b of room.boxes) {
      const box = { x0: b.x, x1: b.x + b.w, z0: b.z, z1: b.z + b.d, y0: b.y, h: b.h };
      if (b.id.startsWith('fence')) stripPlate(out, box, { look: 'pad', material: 40, cut: 2 });
      else if (b.id === 'gate') {
        if (!gateOpen) {
          const keyAt = stripPlate(out, box, { look: 'teal', material: 41, cut: 2, dim: true });
          const key = keyAt((box.x0 + box.x1) / 2);
          const [px, py] = P((box.x0 + box.x1) / 2, box.y0 + 7, box.z1);
          out.push({ type: 'rbox', x: Math.round(px), y: Math.round(py), w: 6, h: 3, r: 1, ramp: ['#3a1d10', '#6b3216', '#ff5a2a', '#ffd36b'], step: B(5), normalMode: 'flat', mask: 'noshadow', z: key + 2, emissive: { color: '#ff5a2a', k: 0.6 }, id: 'gateLamp' });
        } else {
          const key = Math.round(4 * ((box.x0 + box.x1) / 2 + (box.z0 + box.z1) / 2)) - 60, ex = { mask: LAMP_MASK, material: 41, height: 0 };
          ground(out, box.x0, box.z0, box.x1, box.z1, -0.5, LOOK.steel, 1, key, ex);
          ground(out, box.x0, box.z0, box.x1, box.z0 + 1.5, -0.5, LOOK.cyan, 6, key + 1, { ...ex, emissive: { color: CYAN, k: 0.6 } });
          ground(out, box.x0, box.z1 - 1.5, box.x1, box.z1, -0.5, LOOK.cyan, 6, key + 1, { ...ex, emissive: { color: CYAN, k: 0.6 } });
        }
      }
    }
  }

  function buildStack(out) {
    let top = 0;
    const { x0, x1, z0, z1 } = STACK_BOX;
    let i = 0;
    for (const [h, kind, grow] of STACK) {
      const y0 = top - h;
      const b = { x0: x0 - grow, x1: x1 + grow, z0: z0 - grow, z1: z1 + grow, y0, h };
      if (kind === 'glow') {
        // Glowing glass between two plates. It is inset, so the plates overhang it: cyan, with a dark row under
        // the plate above it and a bright core line in the middle.
        const k = Math.round(4 * (-70) - 2 * (y0 + h / 2));
        const ex = { emissive: asleep ? null : { color: CYAN, k: 0.9 }, height: Math.min(63, -y0), mask: LAMP_MASK, id: 'glass' };
        const mid = y0 + Math.floor(h / 2);
        // Asleep: the glass is the dark teal of the sheet, with a dim core line and no glow.
        const gr = asleep ? LOOK.tealSheet : LOOK.cyan;
        sides(out, b, CUT, y0, top, gr, asleep ? [1, 2, 0] : [4, 5, 2], k, ex);
        sides(out, b, CUT, y0, y0 + 1, gr, asleep ? [0, 1, 0] : [2, 4, 0], k, { ...ex, emissive: null, id: 'glassShade' });
        sides(out, b, CUT, mid - 1, mid + 1, gr, asleep ? [3, 3, 2] : [7, 7, 5], k, { ...ex, id: 'glassCore' });
      } else {
        // The block under the teal sheet stays copper. The plates over it and the cap are gold.
        const key = plate(out, b, { look: kind === 'copper' && i === 1 ? 'block' : kind, material: 10 + i, patch: kind === 'cap' ? 14 : 0, dim: asleep });
        // The teal sheet: 6 px of bright teal between its lit top row and its 2 px foot, with a core line.
        if (kind === 'teal') sides(out, b, CUT, y0 + 3, y0 + 4, asleep ? LOOK.tealSheet : LOOK.cyan, asleep ? [3, 3, 2] : [7, 7, 5], key, { mask: LAMP_MASK, material: 10 + i, height: Math.min(63, -y0), emissive: asleep ? null : { color: CYAN, k: 0.6 }, id: 'tealCore' });
      }
      top = y0; i++;
    }
    // Rivets on the cap, as in the reference: a ring of 8 round the lighter middle.
    for (const [x, z] of [[-24, -94], [0, -98], [24, -94], [-28, -70], [28, -70], [-24, -46], [0, -42], [24, -46]]) rivet(out, x, -78, z, 4 * (x + z) + 600, 63, LOOK.copper, 4, 7, 3);
    // Two contact pads on the right face of the copper block: a dark housing with a lit window. Each feeds a
    // lead that drops over the edge of the slab. (Round 5 had them on the near face, where the boss stands now.)
    for (const z of SOLID_PADS) {
      plate(out, { x0: x1, x1: x1 + 9, z0: z - 7, z1: z + 7, y0: -12, h: 8 }, { look: 'pad', material: 30, zOff: 8, rim: 2, cut: 1 });
      const [px, py] = P(x1 + 9, -8, z);
      out.push({ type: 'rbox', x: px, y: Math.round(py), w: 6, h: 3, r: 1, ramp: asleep ? LOOK.steel : LOOK.cyan, step: B(asleep ? 2 : 6), normalMode: 'flat', mask: 'noshadow', z: 4 * (x1 + 9 + z) + 40, emissive: asleep ? null : { color: CYAN, k: 0.9 }, id: 'padWindow' });
    }
    // The caster of the key light: the footprint of the stack body on the slab, in screen px.
    const g = 3, c = P((x0 + x1) / 2, 0, (z0 + z1) / 2);
    const q = [P(x0 - g, 0, z0 - g), P(x1 + g, 0, z0 - g), P(x1 + g, 0, z1 + g), P(x0 - g, 0, z1 + g)];
    stackOcc.x = c[0]; stackOcc.y = c[1];
    for (let j = 0; j < 4; j++) { stackOcc.pts[j * 2] = q[j][0] - c[0]; stackOcc.pts[j * 2 + 1] = q[j][1] - c[1]; }
  }

  // The backdrop (round 6): a vertical ramp of four flat teal steps, darkest at the top. Each step is a flat
  // band. A step edge is broken by a narrow band of ordered dither: a checker of cells SOLID_BACK.dither px
  // square, one row of the lighter step over the edge and one row of the darker step under it. Nowhere else is
  // there dither. The bands follow a part of the camera move in y (SOLID_BACK.follow). The cells follow it too and
  // stay where they are on the screen in x (the bands are level, so nothing else moves in x).
  function buildBack(out, tag) {
    const cx = cam0x + W / 2, cy = cam0y + H / 2;      // screen centre at the spawn point
    const add = (r, fx) => { out.push(r); tag(r, SOLID_BACK.follow, fx); };
    add({ type: 'rbox', x: cx, y: cy, w: W * 3, h: H * 3, r: 0, palette: SOLID_BACK.steps[0], normalMode: 'flat', z: -2000, id: 'back0' });
    const d = SOLID_BACK.dither;
    SOLID_BACK.bands.forEach((y, i) => {
      const hgt = H * 1.5 + H / 2 - y;                 // from the band's first row to the lower edge of back0
      add({ type: 'rbox', x: cx, y: cam0y + y + hgt / 2, w: W * 3, h: hgt, r: 0, palette: SOLID_BACK.steps[i + 1], normalMode: 'flat', z: -1999 + i, id: 'back' + (i + 1) });
      for (let x = -2 * d; x < W + 2 * d; x += 2 * d) {
        add({ type: 'rbox', x: cam0x + x + d / 2, y: cam0y + y - d / 2, w: d, h: d, r: 0, palette: SOLID_BACK.steps[i + 1], normalMode: 'flat', z: -1996 + i, id: 'backDither' }, 0);
        add({ type: 'rbox', x: cam0x + x + d + d / 2, y: cam0y + y + d / 2, w: d, h: d, r: 0, palette: SOLID_BACK.steps[i], normalMode: 'flat', z: -1996 + i, id: 'backDither' }, 0);
      }
    });
  }

  // Motes: SOLID_MOTES specks at fixed places (a small generator of their own, not the sim rng). 1, 2 and 3 px.
  function buildMotes() {
    motes.length = 0;
    let s = 0x2545f491;
    const rnd = () => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 4294967296; };
    for (let i = 0; i < SOLID_MOTES; i++) {
      const size = i % 7 === 0 ? 3 : (i % 3 === 0 ? 2 : 1);
      const rec = size === 3
        ? { type: 'circle', x: 0, y: 0, w: 3, palette: '#bff8ff', normalMode: 'flat', z: -1500, mask: 'noshadow', emissive: { color: CYAN, k: 0.9 }, id: 'mote' }
        : { type: 'rbox', x: 0, y: 0, w: size, h: size, r: 0, palette: i % 4 === 0 ? '#bff8ff' : CYAN, normalMode: 'flat', z: -1500, mask: 'noshadow', emissive: { color: CYAN, k: size === 2 ? 0.9 : 0.6 }, id: 'mote' };
      motes.push({ rec, bx: rnd() * (W + 20), by: rnd() * (H + 20), sp: 2 + rnd() * 5, ph: rnd() * 6.283, amp: 1 + rnd() * 3 });
    }
  }
  // Move the motes: a slow rise with a small sway. They follow 30 percent of the camera move.
  function placeMotes(out) {
    const cx = Math.round(camera.x), cy = Math.round(camera.y), t = tick / 60;
    const px = (cx - cam0x) * 0.3, py = (cy - cam0y) * 0.3;
    for (let i = 0; i < motes.length; i++) {
      const m = motes[i];
      let x = (m.bx + Math.sin(t * 0.4 + m.ph) * m.amp - px) % (W + 20), y = (m.by - t * m.sp - py) % (H + 20);
      if (x < 0) x += W + 20;
      if (y < 0) y += H + 20;
      m.rec.x = cx + Math.round(x) - 10; m.rec.y = cy + Math.round(y) - 10;
      out.push(m.rec);
    }
  }

  function buildStatic() {
    stBack = []; stWorld = []; moving = [];
    const tag = (r, f, fx = f) => { r._bx = r.x; r._by = r.y; r._f = f; r._fx = fx; moving.push(r); };
    buildBack(stBack, tag);
    buildSlab(stWorld);
    if (hasStack()) { stackOcc.height = 63; buildStack(stWorld); } else { stackOcc.height = 0; buildFence(stWorld); }
    buildMotes();
    // Room lights, moved to screen space once. The light pass works in plan mode here.
    roomLights = room.lights.map((l) => ({ ...l, x: sx(l.x, l.z), y: Math.round((l.x + l.z) / 2), z: Math.max(8, -l.y) }));
  }

  // Far layers follow only a part (f) of the camera move.
  function placeLayers() {
    const dx = Math.round(camera.x) - cam0x, dy = Math.round(camera.y) - cam0y;
    for (let i = 0; i < moving.length; i++) { const r = moving[i]; r.x = r._bx + Math.round(dx * (1 - r._fx)); r.y = r._by + Math.round(dy * (1 - r._f)); }
  }

  // The top of the highest box under a point, at or below a height. Returns world y, or null.
  function surfaceUnder(x, z, y) {
    let best = null;
    for (const b of room.boxes) {
      if (x < b.x || x > b.x + b.w || z < b.z || z > b.z + b.d) continue;
      if (b.y >= y - 2 && (best === null || b.y < best)) best = b.y;
    }
    return best;
  }

  const org = { x: 0, y: 0 };
  // The hero of the last frame: its shapes (valid until the next build) and its depth key, for the x-ray below.
  let lastHero = [], lastKey = 0;
  const heroOpts = { zBase: 0, facing: 0, squash: null, flash: false, stun: false, time: 0 };
  view.draw = (r, alpha) => {
    placeLayers();
    dyn.length = 0;
    placeMotes(dyn);
    const h = heroScreen(alpha);
    org.x = Math.round(h.x); org.y = Math.round(h.y);
    const key = Math.round(4 * (h.wx + h.wz) - 2 * h.wy) + 3;
    const pose = anim.pose();
    heroOpts.zBase = key; heroOpts.facing = facing; heroOpts.squash = ctrl.state.squash;
    heroOpts.flash = !!view.flash; heroOpts.stun = !!view.stun; heroOpts.time = tick;
    const hero = hero3d.build(pose, org, heroOpts);
    for (let i = 0; i < hero.length; i++) dyn.push(hero[i]);
    lastHero = hero; lastKey = key;
    // The surface under the hero takes its shadows.
    const gy = surfaceUnder(h.wx, h.wz, h.wy);
    const onGround = gy !== null && gy - h.wy < 90;
    lights.length = 0;
    for (let i = 0; i < roomLights.length; i++) lights.push(roomLights[i]);
    if (onGround) {
      const lift = gy - h.wy;
      const gx = Math.round(sx(h.wx, h.wz)), gsy = Math.round(sy(h.wx, gy, h.wz));
      const onDeck = gy > -1;
      // Contact shadow: under the feet, as wide as the body. On the cap of the stack it is the dark copper.
      shadowRec.x = gx; shadowRec.y = gsy;
      shadowRec.ramp = onDeck ? DECK : LOOK.copper; shadowRec.step = onDeck ? B(2) : B(3);
      shadowRec.z = key - 6; shadowRec.height = Math.min(63, Math.max(0, -gy));
      dyn.push(shadowRec);
      // The caster of the key light follows the feet. Only on the slab: the stack is noshadow.
      heroOcc.x = gx; heroOcc.y = gsy; heroOcc.height = onDeck ? Math.max(0, HERO_CAST - lift) : 0;
    } else heroOcc.height = 0;
    const hl = hero3d.lights(pose, org, heroOpts);
    for (let i = 0; i < hl.length; i++) lights.push(hl[i]);
    if (view.extras) view.extras(dyn, lights);   // shell hook: ports, caches, messages (game.js)
    frame.camera.x = camera.x + view.shakeX; frame.camera.y = camera.y + view.shakeY; frame.time = tick / 60;
    r.begin(frame);
    r.drawShape(stBack);
    r.drawShape(stWorld);
    r.drawShape(dyn);
    r.end();
  };

  // ------------------------------------------------------------------ round 15: the core (views/game.js, content/scale.js)
  // A cube of side s px on the deck, its footprint centred on world (x, z): the top and the two faces we see.
  // look 'rest' (where it lies) or 'held' (where the hero's sight holds it: one step brighter). flash > 0.5 lights the top.
  const CORE_MASK = Object.freeze(['outline', 'noshadow']);
  view.cubeShapes = (out, x, z, s, look, t, flash = 0) => {
    const h = s / 2, x0 = x - h, x1 = x + h, z0 = z - h, z1 = z + h, y0 = -s;
    const key = Math.round(4 * (x + z) + s) + 2;
    const ex = { mask: CORE_MASK, material: 1, height: Math.min(63, Math.round(s)) };
    const ramp = LOOK.tealSheet, up = look === 'held' ? 1 : 0;
    // A core at rest pulses, so the eye finds it on the deck.
    ground(out, x0, z0, x1, z1, y0, ramp, flash > 0.5 || (!up && ((t >> 4) & 1)) ? 7 : 5 + up, key, ex);
    faceZ(out, x0, x1, y0, 0, z1, ramp, 3 + up, key, ex);
    faceX(out, x1, z0, z1, y0, 0, ramp, 2 + up, key, ex);
    // The core line: a bright band round the middle of the two faces, as the glass of the stack.
    const ym = -s / 2, b = Math.max(1, s / 12);
    faceZ(out, x0, x1, ym - b / 2, ym + b / 2, z1, ramp, 7, key + 1, ex);
    faceX(out, x1, z0, z1, ym - b / 2, ym + b / 2, ramp, 6, key + 1, ex);
  };
  // The socket: a square ring on the deck, side s px, centred on world (x, z). state 'dark' | 'ready' | 'live'.
  const SOCKET_RAMP = { dark: LOOK.steel, ready: LOOK.stackGold, live: LOOK.tealSheet };
  view.socketShapes = (out, x, z, s, state, t) => {
    const h = s / 2, w = 2, y = -0.5, key = Math.round(4 * (x + z)) - 60;
    const ramp = SOCKET_RAMP[state], step = state === 'dark' ? 2 : state === 'ready' ? 5 + ((t >> 3) & 1) : 5;
    const ex = { mask: LAMP_MASK, material: 1, height: 0 };
    ground(out, x - h, z - h, x + h, z - h + w, y, ramp, step, key, ex);
    ground(out, x - h, z + h - w, x + h, z + h, y, ramp, step, key, ex);
    ground(out, x - h, z - h + w, x - h + w, z + h - w, y, ramp, step, key, ex);
    ground(out, x + h - w, z - h + w, x + h, z + h - w, y, ramp, step, key, ex);
    // The pins: a dark square inside the ring.
    ground(out, x - h + 5, z - h + 5, x + h - 5, z + h - 5, y, state === 'live' ? LOOK.tealSheet : LOOK.steel, state === 'live' ? 4 : 1, key, ex);
  };
  // Lamps at the four corners of a socket that waits for its core: they blink amber, so the eye finds the slot on the
  // deck (user: "I don't see the machine"). Not on a live socket.
  view.socketLamps = (out, x, z, s, t) => {
    const h = s / 2 + 2, on = ((t >> 4) & 1) === 0, key = Math.round(4 * (x + z)) - 59;
    for (const [dx, dz] of [[-h, -h], [h, -h], [h, h], [-h, h]]) {
      const [px, py] = P(x + dx, -0.5, z + dz);
      out.push({ type: 'rbox', x: Math.round(px), y: Math.round(py), w: 3, h: 2, r: 0, ramp: LOOK.stackGold, step: B(on ? 7 : 5), normalMode: 'flat', z: key, mask: LAMP_MASK, emissive: { color: '#ffb23d', k: on ? 0.9 : 0.5 }, id: 'socketLamp' });
    }
  };
  // Screen box of a cube of side s on the deck at world (x, z): { x0, y0, x1, y1 } in draw px, and its depth key.
  view.cubeBox = (x, z, s) => {
    const h = s / 2, sx0 = x - z - s, sx1 = x - z + s;
    return { x0: sx0, x1: sx1, y0: Math.round((x + z) / 2 - h - s), y1: Math.round((x + z) / 2 + h), key: Math.round(4 * (x + z) + s) + 2 };
  };
  view.heroKey = () => lastKey;
  view.heroOrigin = () => org;
  // The hero behind a big block (the Gate Deck's core): its last frame again over the block, as a dark teal
  // silhouette with a cyan outline, so the player never loses the hero. z: over the block's depth key.
  const XRAY = Object.freeze([CYAN, '#12303a', '#12303a', '#12303a']);
  const XRAY_MASK = Object.freeze(['outline', 'noglow', 'noshadow']);
  view.xrayShapes = (out, z) => {
    for (let i = 0; i < lastHero.length; i++) {
      const c = Object.assign({}, lastHero[i]);
      delete c.palette;
      c.ramp = XRAY; c.step = 128; c.emissive = null; c.normalMode = 'flat'; c.mask = XRAY_MASK; c.material = 9; c.z = z; c.id = 'xray';
      out.push(c);
    }
  };
  // The two lines of sight from the eye (world ex, ey, ez) to the corners of a cube that make its edges on the screen.
  // Dashed, so they read as sight and not as wire.
  view.sightShapes = (out, ex, ey, ez, x, z, s) => {
    const h = s / 2;
    for (const [cx, cz] of [[x - h, z + h], [x + h, z - h]]) {
      const [ax, ay] = P(ex, ey, ez), [bx, by] = P(cx, -s, cz);
      const len = Math.hypot(bx - ax, by - ay);
      if (len < 4) continue;
      const ux = (bx - ax) / len, uy = (by - ay) / len;
      for (let d = 2; d < len - 1; d += 7) {
        const e = Math.min(len, d + 4);
        const p0 = [ax + ux * d, ay + uy * d], p1 = [ax + ux * e, ay + uy * e];
        poly(out, [[p0[0] + uy, p0[1] - ux], [p1[0] + uy, p1[1] - ux], [p1[0] - uy, p1[1] + ux], [p0[0] - uy, p0[1] + ux]], CYAN, 0, 3500, { mask: LAMP_MASK, height: 40 });
      }
    }
  };

  view.state = () => {
    const s = ctrl.state;
    return {
      view: 'solid', room: room.id, tick, seed: ctx.core.rng.seed,
      hero: { x: Math.round(s.x * 100) / 100, y: Math.round(s.y * 100) / 100, z: Math.round(s.z * 100) / 100, vx: s.vx, vy: s.vy, hp: s.hp, ground: s.ground, rolling: s.rolling, clip: curClip, facing },
      camera: { x: camera.x, y: camera.y }, lights: room.lights.length + 2, particles: motes.length, entities: [], doors: [], biome: 'B1',
    };
  };
  // Back to the spawn point, facing the camera again.
  view.reset = () => { const sp = room.entities.find((e) => e.type === 'spawn').args.px; ctrl.spawn(sp[0], sp[1], sp[2]); facing = 0; };
  view.spawnAt = (x, y, z) => ctrl.spawn(x, y, z);
  view.roomData = () => room;
  view.hero = () => ctrl.state;
  view.facing = () => facing;
  view.staticCount = () => stBack.length + stWorld.length;
  return view;
}
