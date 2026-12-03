// Solid view (tier C, 3D). A nanosheet transistor stack on a metal slab, seen in orthographic 2:1 dimetric.
// Look target: games/hairline/refs/locked/transistor3d.jpg.
//
// Draw method (a decision of the integrator): boxes are projected on the CPU into polygons (top face, two side
// faces), so they go through the same shape batch and light pass as the other views. Each face has its own
// brightness step, so the box reads as 3D with no mesh pass. The sort key is the box centre (x + z, then height).
// The light pass runs in plan mode (screen position and a height) because no matrices go to the lighting module.
//
// A box has a bevelled rim: the top face has a lit frame, each side face has a lit top strip and a shaded foot.
// The slab, the stack and the far beams are built once (buildStatic). A frame adds the hero, its shadow,
// the particles and the shell extras.
//
// Round 4 (see API.md, "Round 4: solid view"):
//   - The slab is warm brass with dark teal wells in its side, as in the reference. It was cold steel.
//   - The camera frames the whole stack and the hero. It only moves when the hero would leave the frame.
//   - Light is flat: ambient plus the key light give every face its authored ramp step. The key light
//     (frame.key) throws the hard two colour shadow of the stack and of the hero along the slab. Two pool
//     lights (cone lights with a pool and no beam) draw a flat warm ellipse on the slab: one in front of the
//     stack, one under the hero. There is no round point light pool.
//   - A signal channel is a dark groove with a 3 px lamp strip, so the light pass draws its flat halo rings.

import { parseRoom, createSolidWorld, createSolidController, createParticles } from '../phys/index.js';
import { loadBuiltinRig, createAnimator } from '../anim/index.js';
import { ROOMS, LOOK } from '../content/index.js';

const W = 480, H = 270;
const B = (i) => i * 32 + 16;            // ramp entry (0..7) to the step field
const CYAN = '#3fe0ff';
// The hero and the stack take no key shadow and throw none from their own pixels (noshadow). They cast from
// the two occluders of the frame (a footprint with a height), as the hero of the plan view does.
const HERO_MASK = Object.freeze(['outline', 'noglow', 'noshadow']);
const HERO_MASK_OCC = Object.freeze(['outline', 'occluder', 'noglow', 'noshadow']);
const HERO_FLAT = Object.freeze(['noglow', 'noshadow']);
const PLATE_MASK = Object.freeze(['outline', 'noglow', 'noshadow']);   // a halo never covers a plate of the stack
const TEAL = ['#12303a', '#1a4350', '#1f5a66', '#2b7b86', '#3fe0ff'];
const BRASS = LOOK.brass, WELL = LOOK.well;
// World (x, y down, z) to screen. Orthographic 2:1.
const sx = (x, z) => x - z;
const sy = (x, y, z) => (x + z) / 2 + y;

// Stack layers from the bottom: [height, kind, grow]. grow widens the footprint (px a side; negative insets).
// On screen a face that stands d px in front of another hides d px of it, so the overhangs are small.
// The sum is the height of the physics box (78). Order as in the reference: base plate, copper block,
// teal plate, then copper plates with glowing gaps, then the wide gold cap.
const STACK = [
  [4, 'brass', 7], [18, 'copper', 0], [9, 'teal', 3], [5, 'glow', -1], [8, 'copper', 1], [5, 'glow', -1],
  [8, 'copper', 1], [7, 'glow', 0], [14, 'cap', 3],
];
const STACK_BOX = { x0: -32, x1: 32, z0: -102, z1: -38 };
const SLAB = { x0: -50, x1: 50, z0: -220, z1: 220, h: 20 };
const KEY = -1900;                        // the slab is behind every other piece
const TURN = 20;                          // degrees the rig turns toward a sideways move
const LIMB_DEPTH = 0.5, LIMB_MAX = 3;     // screen px a limb moves down for each px it swings toward the camera, and the most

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

export function createSolidView() {
  let ctx = null, room = null, world = null, ctrl = null, anim = null, parts = null;
  let tick = 0, curClip = '', yawDeg = 180;
  const camera = { x: 0, y: 0, zoom: 1, view: 'solid', shake: { x: 0, y: 0 }, target: { x: 0, y: 0 } };
  const view = { id: 'solid', camera };
  const partRecs = [];
  const yaw = 0;
  let stBack = [], stWorld = [], moving = [], roomLights = [];
  const dyn = [], lights = [];
  // Pool lights: a cone light with no beam (1 px long, behind every shape) and a pool. The pool is an ellipse
  // twice as wide as it is high, which is a circle on the slab in this projection. It is one flat step.
  const pool = (id, radius, k) => ({ kind: 'cone', x: 0, y: 0, dir: Math.PI / 2, cone: 0.1, length: 1, z: -2000, color: '#ffd08a', intensity: 1, steps: 1, light: 0, beam: 0,
    pool: { color: '#ffd08a', radius, depth: radius / 2, intensity: k }, shadow: false, id });
  const stackPool = pool('stackPool', 78, 0.75);
  // The contact shadow under the feet: a flat hexagon two colours under the slab top. The key light adds the
  // long shadow from the hero's occluder.
  const shadowRec = { type: 'poly', x: 0, y: 0, pts: [-11, 0, -6, -4, 6, -4, 11, 0, 6, 4, -6, 4], ramp: BRASS, step: B(1), normalMode: 'flat', mask: 'noshadow', z: 0, height: 0 };
  // Casters for the key light, in screen px: the footprint of the stack and of the hero, each with a height.
  const stackOcc = { type: 'poly', x: 0, y: 0, pts: [0, 0, 0, 0, 0, 0, 0, 0], height: 63 };
  const heroOcc = { type: 'poly', x: 0, y: 0, pts: [-7, 0, 0, -3.5, 7, 0, 0, 3.5], height: 30 };
  const occluders = [stackOcc, heroOcc];
  const frame = {
    camera: { x: 0, y: 0, zoom: 1, view: 'solid' }, time: 0, dt: 1 / 60, palette: 'B1',
    ambient: [0.48, 0.5, 0.56], lights, occluders, key: SOLID_KEY, clear: '#12303a',
  };
  // Limb parts of the rig and their draw order bias. A limb that swings toward the camera is drawn lower on the
  // screen and one that swings away is drawn higher, as depth does in this projection (see draw).
  const LIMB = /^(thigh|shin|sole|arm|fore|hand|cuff)[LR]$/;
  const limbZb = new Map();
  const camT = { x: 0, y: 0 };
  let cam0x = 0, cam0y = 0;               // the camera at the spawn point: the far layers are placed for it

  function setup() {
    tick = 0; curClip = ''; yawDeg = 180;
    room = parseRoom(ROOMS.demo_solid);
    world = createSolidWorld(room);
    ctrl = createSolidController({});
    const rig = loadBuiltinRig('hero_3d');
    anim = createAnimator(rig);
    limbZb.clear();
    for (const p of rig.parts) if (LIMB.test(p.id)) limbZb.set(p.id, p.zb || 0);
    parts = createParticles(512, 13);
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
    const want = s.rolling ? 'roll' : (moving2 ? 'walk' : 'idle');
    if (want !== curClip) { anim.play(want, { blend: 0.06 }); curClip = want; }
  }

  view.init = (c) => { ctx = c; setup(); };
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
    ctrl.step(ctx.core.input, world, dt);
    // Off the slab there is nothing under the hero. After FALL_LIMIT px of fall it is printed again at the spawn point
    // (before the integration pass of round 4 it fell for ever).
    if (ctrl.state.y > FALL_LIMIT) view.reset();
    chooseClip();
    // Turn the rig to the way it moves on screen. yaw 180 shows the face, 0 the back.
    const s = ctrl.state;
    const mvx = s.vx - s.vz, mvy = (s.vx + s.vz) / 2;
    if (Math.hypot(mvx, mvy) > 12) {
      const away = mvy < -4;
      const side = Math.abs(mvx) > 12 ? Math.sign(mvx) : 0;
      // A small turn: at 20 degrees both arms and both legs stay clear of the torso. At 40 the far ones hid behind it.
      yawDeg = away ? (side * TURN) : (180 - side * TURN);
    }
    anim.setYaw(yawDeg);
    anim.setFacing(1);
    anim.setOrigin(s.x, -s.y);
    anim.update(dt);
    const rng = ctx.core.rng;
    if (tick % 4 === 0) {
      parts.emit({ n: 1, x: camera.x + rng.float() * W, y: camera.y + 40 + rng.float() * 200, vx: (rng.float() - 0.5) * 4, vy: -(3 + rng.float() * 8), life: [2, 4], size: rng.chance(0.3) ? 2 : 1, color: rng.chance(0.4) ? '#bff8ff' : CYAN, z: -1500, emissive: { color: CYAN, k: 0.8 } });
    }
    parts.step(dt, null);
    follow(false);
  };

  // ------------------------------------------------------------------ static art

  const P = (x, y, z) => [sx(x, z), sy(x, y, z)];
  // A polygon from screen points. Centred on its bounds, as the renderer wants.
  function poly(out, pts, ramp, base, z, extra) {
    let mnx = Infinity, mny = Infinity, mxx = -Infinity, mxy = -Infinity;
    for (const [px, py] of pts) { mnx = Math.min(mnx, px); mny = Math.min(mny, py); mxx = Math.max(mxx, px); mxy = Math.max(mxy, py); }
    const cx = Math.round((mnx + mxx) / 2), cy = Math.round((mny + mxy) / 2);
    const rel = [];
    for (const [px, py] of pts) rel.push(px - cx, py - cy);
    const r = { type: 'poly', x: cx, y: cy, pts: rel, normalMode: 'flat', z };
    if (typeof ramp === 'string' && ramp[0] === '#') r.palette = ramp; else { r.ramp = ramp; r.step = B(base); }
    if (extra) Object.assign(r, extra);
    out.push(r);
    return r;
  }
  // A quad on a level plane (y), in world x and z.
  const ground = (out, x0, z0, x1, z1, y, ramp, base, z, extra) => poly(out, [P(x0, y, z0), P(x1, y, z0), P(x1, y, z1), P(x0, y, z1)], ramp, base, z, extra);
  // Quads on the two faces we see: the +z face (left on screen) and the +x face (right on screen).
  const faceZ = (out, x0, x1, y0, y1, z, ramp, base, key, extra) => poly(out, [P(x0, y0, z), P(x1, y0, z), P(x1, y1, z), P(x0, y1, z)], ramp, base, key, extra);
  const faceX = (out, x, z0, z1, y0, y1, ramp, base, key, extra) => poly(out, [P(x, y0, z0), P(x, y0, z1), P(x, y1, z1), P(x, y1, z0)], ramp, base, key, extra);

  // Ramp steps of a material. With the light of this view at level 1 a face shows exactly its step.
  // brass (8 steps): 0 outline, 1-2 #2a3238, 3 #4a555c, 4 #6e5f52, 5-6 #c9b79a, 7 #ffd08a.
  const LOOKS = {
    //        ramp           top  rim  left right
    copper: [LOOK.copper, 4, 6, 4, 3],
    cap: [LOOK.copper, 5, 7, 4, 3],
    brass: [BRASS, 4, 5, 4, 3],
    pad: [LOOK.steel, 4, 5, 3, 1],
    teal: [TEAL, 5, 7, 5, 3],
  };

  // A box with a bevelled rim. y0 is the top (smaller y), h the height. All faces share z and material,
  // so the outline goes round the box and the bevel strips have no line of their own.
  function box(out, b, o) {
    const { x0, x1, y0, z0, z1 } = b, y1 = y0 + b.h;
    const key = Math.round(4 * ((x0 + x1) / 2 + (z0 + z1) / 2) - 2 * (y0 + y1) / 2) + (o.zOff || 0);
    const hgt = Math.min(63, Math.max(0, -y0));
    const [ramp, top, rim, left, right] = LOOKS[o.look];
    const ex = { mask: o.mask || PLATE_MASK, material: o.material ?? 1, height: hgt };
    const rm = o.rim ?? 3;
    // Top face: a lit frame (the bevel) round a flat middle.
    ground(out, x0, z0, x1, z1, y0, ramp, rim, key, ex);
    if (x1 - x0 > rm * 2 + 2) ground(out, x0 + rm, z0 + rm, x1 - rm, z1 - rm, y0, ramp, top, key, ex);
    // +z face (left on screen) and +x face (right on screen).
    faceZ(out, x0, x1, y0, y1, z1, ramp, left, key, ex);
    faceX(out, x1, z0, z1, y0, y1, ramp, right, key, ex);
    if (b.h >= 6) {
      // Bevel under the rim (lit) and a shaded foot.
      faceZ(out, x0, x1, y0, y0 + 2, z1, ramp, left + 2, key, ex);
      faceX(out, x1, z0, z1, y0, y0 + 2, ramp, right + 2, key, ex);
      faceZ(out, x0, x1, y1 - 2, y1, z1, ramp, left - 1, key, ex);
      faceX(out, x1, z0, z1, y1 - 2, y1, ramp, right - 1, key, ex);
    }
    return key;
  }

  // A stud on a level plane: a 4 px head with a shade under it.
  function stud(out, x, y, z, ramp, base, zz, height) {
    const px = sx(x, z), py = Math.round(sy(x, y, z));
    out.push({ type: 'rbox', x: px, y: py + 1, w: 4, h: 2, r: 1, ramp: LOOK.copperLo, step: B(5), normalMode: 'flat', z: zz, height, mask: 'noshadow' });
    out.push({ type: 'rbox', x: px, y: py, w: 4, h: 2, r: 1, ramp, step: B(base), normalMode: 'flat', z: zz, height, mask: 'noshadow' });
  }

  // A signal channel on a level plane, in world x and z: a dark groove 5 px wide with a 3 px lamp strip in it.
  // The strip is 3 px wide so the light pass gives it its full halo: two flat rings (API.md, round 4, item 11).
  function wire(out, ax, az, bx, bz, y, z, k = 0.9) {
    const p0 = P(ax, y, az), p1 = P(bx, y, bz);
    const h = Math.max(0, -y);
    const strip = (half, ramp, base, zz, extra) => poly(out, [[p0[0], p0[1] - half], [p1[0], p1[1] - half], [p1[0], p1[1] + half], [p0[0], p0[1] + half]], ramp, base, zz, extra);
    strip(2.5, BRASS, 1, z, { height: h, mask: 'noshadow' });
    strip(1.5, LOOK.cyan, 5, z + 1, { emissive: { color: CYAN, k }, height: h });
  }

  function buildSlab(out) {
    const { x0, x1, z0, z1, h } = SLAB;
    const ex = { mask: 'outline', material: 1, height: 0 };
    // Top: a lit rim round a brass plate.
    ground(out, x0, z0, x1, z1, 0, BRASS, 5, KEY, ex);
    ground(out, x0 + 3, z0 + 3, x1 - 3, z1 - 3, 0, BRASS, 4, KEY, ex);
    // The far end plate is in shade: one step down, to the cool grey (palette fog, as the reference fades).
    ground(out, x0 + 3, z0 + 3, x1 - 3, -165, 0, BRASS, 3, KEY, ex);
    // Plate seams: a dark groove with a lit far edge. Each plate has a thin inset line, as the reference plates.
    const seams = [-165, -55, 55, 165];
    for (const z of seams) {
      ground(out, x0 + 3, z, x1 - 3, z + 1.5, 0, BRASS, 2, KEY, ex);
      ground(out, x0 + 3, z - 1.5, x1 - 3, z, 0, BRASS, 5, KEY, ex);
    }
    const ends = [z0 + 3, ...seams, z1 - 3];
    for (let i = 0; i < ends.length - 1; i++) {
      const a = ends[i] + 9, b = ends[i + 1] - 9, base = i === 0 ? 3 : 4;
      if (b - a < 20) continue;
      ground(out, x0 + 12, a, x1 - 12, b, 0, BRASS, base - 1, KEY, ex);
      ground(out, x0 + 13.5, a + 1.5, x1 - 12, b, 0, BRASS, base, KEY, ex);
    }
    // Side faces: a brass frame with dark teal wells and rivets (the reference has navy panels in a brass frame).
    faceZ(out, x0, x1, 0, h, z1, BRASS, 4, KEY, ex);
    faceX(out, x1, z0, z1, 0, h, BRASS, 3, KEY, ex);
    faceZ(out, x0, x1, 0, 2, z1, BRASS, 5, KEY, ex);
    faceX(out, x1, z0, z1, 0, 2, BRASS, 5, KEY, ex);
    faceX(out, x1, z0, z1, h - 2, h, BRASS, 2, KEY, ex);
    faceZ(out, x0, x1, h - 2, h, z1, BRASS, 3, KEY, ex);
    for (let z = -220; z < 220; z += 110) {
      const a = z + 9, b = z + 101;
      faceX(out, x1, a, b, 5, h - 4, WELL, 4, KEY, ex);
      faceX(out, x1, a, b, 5, 7, WELL, 1, KEY, ex);                 // the shade under the upper lip
      faceX(out, x1, a, b, h - 5, h - 4, WELL, 6, KEY, ex);         // the lit lower lip
      for (const zz of [z + 4, z + 106]) {
        const [px, py] = P(x1, h / 2, zz);
        out.push({ type: 'rbox', x: px, y: Math.round(py), w: 2, h: 2, r: 0, ramp: BRASS, step: B(5), normalMode: 'flat', z: KEY + 1 });
      }
    }
    faceZ(out, x0 + 8, x1 - 8, 5, h - 4, z1, WELL, 4, KEY, ex);
    faceZ(out, x0 + 8, x1 - 8, 5, 7, z1, WELL, 1, KEY, ex);
    // Signal channels on the top plane, as in the reference. The two near ones start at the contact pads.
    const wires = [[[-14, -24], [-14, 8], [20, 8], [20, 60], [-22, 60], [-22, 216]], [[14, -24], [14, 8]], [[26, 216], [26, 150], [-6, 150], [-6, 110]],
      [[-14, -110], [-14, -160], [30, -160], [30, -216]], [[10, -110], [10, -130], [40, -130]]];
    for (const w of wires) for (let i = 0; i < w.length - 1; i++) wire(out, w[i][0], w[i][1], w[i + 1][0], w[i + 1][1], 0, KEY + 3);
    // One lead also runs to the edge and down the side of the slab, as in the reference: a lamp strip on the +x face.
    wire(out, 20, 8, x1, 8, 0, KEY + 3);
    faceX(out, x1, 6.5, 9.5, 0, h - 3, LOOK.cyan, 5, KEY + 5, { emissive: { color: CYAN, k: 0.9 }, height: 0 });
    // Copper studs along both long edges.
    for (let z = -200; z <= 200; z += 40) for (const x of [-45, 45]) stud(out, x, 0, z, LOOK.copper, 6, KEY + 6, 0);
  }

  function buildStack(out) {
    let top = 0;
    const { x0, x1, z0, z1 } = STACK_BOX;
    let i = 0;
    for (const [h, kind, grow] of STACK) {
      const y0 = top - h;
      const b = { x0: x0 - grow, x1: x1 + grow, z0: z0 - grow, z1: z1 + grow, y0, h };
      if (kind === 'glow') {
        // A glowing gap between two plates. It is inset, so the plates overhang it.
        const k = Math.round(4 * (-70) - 2 * (y0 + h / 2));
        const ex = { emissive: { color: CYAN, k: 0.9 }, height: Math.min(63, -y0), mask: 'noshadow' };
        faceZ(out, b.x0, b.x1, y0, top, b.z1, LOOK.cyan, 6, k, ex);
        faceX(out, b.x1, b.z0, b.z1, y0, top, LOOK.cyan, 4, k, ex);
      } else {
        box(out, b, { look: kind, material: 10 + i, rim: kind === 'cap' ? 4 : 3 });
      }
      top = y0; i++;
    }
    // Studs on the cap, as in the reference.
    for (const [x, z] of [[-24, -94], [0, -94], [24, -94], [-12, -70], [12, -70], [-24, -46], [0, -46], [24, -46]]) stud(out, x, -78, z, LOOK.copper, 7, 4 * (x + z) + 600, 63);
    // Two contact pads on the copper block: a dark housing with a lit window. Each feeds a channel on the slab.
    for (const x of [-14, 14]) {
      box(out, { x0: x - 7, x1: x + 7, z0: -38, z1: -29, y0: -14, h: 10 }, { look: 'pad', material: 30, zOff: 8, rim: 2 });
      const [px, py] = P(x, -9, -29);
      out.push({ type: 'rbox', x: px, y: Math.round(py), w: 6, h: 3, r: 1, ramp: LOOK.cyan, step: B(6), normalMode: 'flat', mask: 'noshadow', z: 4 * (x - 33) + 40, emissive: { color: CYAN, k: 0.9 } });
    }
    // The caster of the key light: the footprint of the stack body on the slab, in screen px.
    const g = 3, c = P((x0 + x1) / 2, 0, (z0 + z1) / 2);
    const q = [P(x0 - g, 0, z0 - g), P(x1 + g, 0, z0 - g), P(x1 + g, 0, z1 + g), P(x0 - g, 0, z1 + g)];
    stackOcc.x = c[0]; stackOcc.y = c[1];
    for (let j = 0; j < 4; j++) { stackOcc.pts[j * 2] = q[j][0] - c[0]; stackOcc.pts[j * 2 + 1] = q[j][1] - c[1]; }
    // The pool of light in front of the stack (the glow of its gaps on the slab).
    const f = P(0, 0, z1 + 34);
    stackPool.x = f[0]; stackPool.y = f[1] - 1;
  }

  // Far beams: other lines of the same metal layer, deep behind the slab. Flat dark colours (palette fog).
  function buildBack(out, tag) {
    const cx = cam0x + W / 2, cy = cam0y + H / 2;      // screen centre at the spawn point
    const r0 = { type: 'rbox', x: cx, y: cy, w: W * 3, h: H * 3, r: 0, palette: '#12303a', normalMode: 'flat', z: -2000 };
    out.push(r0); tag(r0, 0);
    const beam = (ox, oy, wdt, f, top, side, lit) => {
      const a = out.length;
      const q = (x, y, z) => [sx(x, z) + ox, sy(x, y, z) + oy];
      poly(out, [q(-wdt, 0, -700), q(wdt, 0, -700), q(wdt, 0, 700), q(-wdt, 0, 700)], top, 0, -1990);
      poly(out, [q(wdt, 0, -700), q(wdt, 0, 700), q(wdt, 14, 700), q(wdt, 14, -700)], side, 0, -1990);
      poly(out, [q(wdt - 2, 0, -700), q(wdt, 0, -700), q(wdt, 0, 700), q(wdt - 2, 0, 700)], lit, 0, -1989);
      for (let i = a; i < out.length; i++) tag(out[i], f);
    };
    beam(-300, 30, 16, 0.3, '#0c1c26', '#08121a', '#1a4350');
    beam(-190, 110, 22, 0.4, '#0c1c26', '#08121a', '#1a4350');
    beam(-60, 190, 14, 0.5, '#0c1c26', '#08121a', '#1f5a66');
    beam(190, -70, 20, 0.3, '#0c1c26', '#08121a', '#1a4350');
    beam(300, 40, 26, 0.4, '#0c1c26', '#08121a', '#1a4350');
    beam(400, 150, 18, 0.55, '#0c1c26', '#08121a', '#1f5a66');
  }

  function buildStatic() {
    stBack = []; stWorld = []; moving = [];
    const tag = (r, f) => { r._bx = r.x; r._by = r.y; r._f = f; moving.push(r); };
    buildBack(stBack, tag);
    buildSlab(stWorld);
    buildStack(stWorld);
    // Room lights, moved to screen space once. The light pass works in plan mode here.
    roomLights = room.lights.map((l) => ({ ...l, x: sx(l.x, l.z), y: Math.round((l.x + l.z) / 2), z: Math.max(8, -l.y) }));
  }

  // Far layers follow only a part (f) of the camera move.
  function placeLayers() {
    const dx = Math.round(camera.x) - cam0x, dy = Math.round(camera.y) - cam0y;
    for (let i = 0; i < moving.length; i++) { const r = moving[i]; r.x = r._bx + Math.round(dx * (1 - r._f)); r.y = r._by + Math.round(dy * (1 - r._f)); }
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
  const toOpts = { zBase: 0, biome: 'B1', squash: null };
  const lightOpts = { biome: 'B1' };
  view.draw = (r, alpha) => {
    placeLayers();
    dyn.length = 0;
    const h = heroScreen(alpha);
    org.x = Math.round(h.x); org.y = Math.round(h.y);
    const key = Math.round(4 * (h.wx + h.wz) - 2 * h.wy) + 3;
    const pose = anim.pose();
    toOpts.zBase = key; toOpts.squash = ctrl.state.squash;
    const hero = anim.toShapes(pose, org, toOpts);
    for (let i = 0; i < hero.length; i++) {
      const s = hero[i];
      if (s.mask === 'outline') s.mask = HERO_MASK; else if (s.mask === 'none' || s.mask == null) s.mask = HERO_FLAT;
      else if (Array.isArray(s.mask) && s.mask.length === 2 && s.mask[1] === 'occluder') s.mask = HERO_MASK_OCC;
      // The rig is drawn as a flat elevation. In this projection 1 px of depth is half a px down the screen.
      // Only the limbs get it, and at most LIMB_MAX px, so a step and an arm swing show from the front and the back.
      const zb = limbZb.get(s.id);
      if (zb !== undefined) s.y += Math.max(-LIMB_MAX, Math.min(LIMB_MAX, Math.round((s.z - key - zb) * 0.5 * LIMB_DEPTH)));
      dyn.push(s);
    }
    // The surface under the hero takes its shadows and its pool of light.
    const gy = surfaceUnder(h.wx, h.wz, h.wy);
    const onGround = gy !== null && gy - h.wy < 90;
    lights.length = 0;
    for (let i = 0; i < roomLights.length; i++) lights.push(roomLights[i]);
    lights.push(stackPool);
    if (onGround) {
      const lift = gy - h.wy;
      const gx = Math.round(sx(h.wx, h.wz)), gsy = Math.round(sy(h.wx, gy, h.wz));
      // Contact shadow: under the feet, 1 px toward the camera.
      shadowRec.x = gx - 1; shadowRec.y = gsy + 1;
      shadowRec.z = key - 2; shadowRec.height = Math.min(63, Math.max(0, -gy));
      dyn.push(shadowRec);
      // The caster of the key light follows the feet. Only on the slab: the stack is noshadow.
      heroOcc.x = gx; heroOcc.y = gsy; heroOcc.height = gy > -1 ? Math.max(0, 30 - lift) : 0;
    } else heroOcc.height = 0;
    parts.draw(partRecs);
    for (let i = 0; i < partRecs.length; i++) dyn.push(partRecs[i]);
    partRecs.length = 0;
    const hl = anim.toLights(pose, org, lightOpts);
    for (let i = 0; i < hl.length; i++) { const l = hl[i]; l.z = Math.max(l.z || 0, 20); lights.push(l); }
    if (view.extras) view.extras(dyn, lights);   // shell hook: ports, caches, messages (game.js)
    frame.camera.x = camera.x; frame.camera.y = camera.y; frame.time = tick / 60;
    r.begin(frame);
    r.drawShape(stBack);
    r.drawShape(stWorld);
    r.drawShape(dyn);
    r.end();
  };

  view.state = () => {
    const s = ctrl.state;
    return {
      view: 'solid', room: room.id, tick, seed: ctx.core.rng.seed,
      hero: { x: Math.round(s.x * 100) / 100, y: Math.round(s.y * 100) / 100, z: Math.round(s.z * 100) / 100, vx: s.vx, vy: s.vy, hp: s.hp, ground: s.ground, rolling: s.rolling, clip: curClip },
      camera: { x: camera.x, y: camera.y }, lights: room.lights.length + 2, particles: 0, entities: [], doors: [], biome: 'B1',
    };
  };
  view.reset = () => { const sp = room.entities.find((e) => e.type === 'spawn').args.px; ctrl.spawn(sp[0], sp[1], sp[2]); };
  view.spawnAt = (x, y, z) => ctrl.spawn(x, y, z);
  view.hero = () => ctrl.state;
  view.staticCount = () => stBack.length + stWorld.length;
  return view;
}
