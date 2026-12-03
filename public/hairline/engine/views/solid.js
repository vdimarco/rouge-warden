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

import { parseRoom, createSolidWorld, createSolidController, createParticles } from '../phys/index.js';
import { loadBuiltinRig, createAnimator } from '../anim/index.js';
import { ROOMS, LOOK } from '../content/index.js';

const W = 480, H = 270;
const B = (i) => i * 32 + 16;            // ramp entry (0..7) to the step field
const CYAN = '#3fe0ff';
const HERO_MASK = Object.freeze(['outline', 'noglow']);
const HERO_MASK_OCC = Object.freeze(['outline', 'occluder', 'noglow']);
const PLATE_MASK = Object.freeze(['outline', 'noglow']);   // a halo never covers a plate of the stack
const TEAL = ['#12303a', '#1a4350', '#1f5a66', '#2b7b86', '#3fe0ff'];
// World (x, y down, z) to screen. Orthographic 2:1.
const sx = (x, z) => x - z;
const sy = (x, y, z) => (x + z) / 2 + y;

// Stack layers from the bottom: [height, kind, grow]. grow widens the footprint (px a side; negative insets).
// On screen a face that stands d px in front of another hides d px of it, so the overhangs are small.
// The sum is the height of the physics box (78). Order as in the reference: base plate, copper block,
// teal plate, then copper plates with glowing gaps, then the wide gold cap.
const STACK = [
  [4, 'steel', 7], [18, 'copper', 0], [9, 'teal', 3], [5, 'glow', -1], [8, 'copper', 1], [5, 'glow', -1],
  [8, 'copper', 1], [7, 'glow', 0], [14, 'cap', 3],
];
const STACK_BOX = { x0: -32, x1: 32, z0: -102, z1: -38 };
const SLAB = { x0: -50, x1: 50, z0: -220, z1: 220, h: 20 };
const KEY = -1900;                        // the slab is behind every other piece

export function createSolidView() {
  let ctx = null, room = null, world = null, ctrl = null, anim = null, parts = null;
  let tick = 0, curClip = '', yawDeg = 180;
  const camera = { x: 0, y: 0, zoom: 1, view: 'solid', shake: { x: 0, y: 0 }, target: { x: 0, y: 0 } };
  const view = { id: 'solid', camera };
  const partRecs = [];
  const yaw = 0;
  let stBack = [], stWorld = [], moving = [], roomLights = [];
  const dyn = [], lights = [];
  const fill = { x: 0, y: 0, z: 18, color: '#ffd08a', radius: 80, intensity: 1.1, shadow: false, id: 'fill' };
  const shadowRec = { type: 'poly', x: 0, y: 0, pts: [-16, 0, -9, -6, 9, -6, 16, 0, 9, 6, -9, 6], ramp: LOOK.steel, step: B(1), normalMode: 'flat', z: 0, height: 0 };
  const occluders = [];
  const frame = {
    camera: { x: 0, y: 0, zoom: 1, view: 'solid' }, time: 0, dt: 1 / 60, palette: 'B1',
    ambient: [0.34, 0.38, 0.42], lights, occluders, clear: '#12303a',
  };

  function setup() {
    tick = 0; curClip = ''; yawDeg = 180;
    room = parseRoom(ROOMS.demo_solid);
    world = createSolidWorld(room);
    ctrl = createSolidController({});
    anim = createAnimator(loadBuiltinRig('hero_3d'));
    parts = createParticles(512, 13);
    const sp = room.entities.find((e) => e.type === 'spawn').args.px;
    ctrl.spawn(sp[0], sp[1], sp[2]);
    ctrl.setYaw(yaw);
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
  function heroScreen(alpha = 1) {
    const s = ctrl.state;
    const x = s.px + (s.x - s.px) * alpha, y = s.py + (s.y - s.py) * alpha, z = s.pz + (s.z - s.pz) * alpha;
    const fy = y + ctrl.half[1];
    return { x: sx(x, z), y: sy(x, fy, z), wx: x, wy: fy, wz: z };
  }
  function follow(snap) {
    const h = heroScreen(1);
    const tx = Math.round(h.x - 160), ty = Math.round(h.y - 198);
    camera.target.x = tx; camera.target.y = ty;
    camera.x = snap ? tx : camera.x + (tx - camera.x) * 0.1;
    camera.y = snap ? ty : camera.y + (ty - camera.y) * 0.1;
  }

  view.update = (dt) => {
    tick++;
    ctrl.step(ctx.core.input, world, dt);
    chooseClip();
    // Turn the rig to the way it moves on screen. yaw 180 shows the face, 0 the back.
    const s = ctrl.state;
    const mvx = s.vx - s.vz, mvy = (s.vx + s.vz) / 2;
    if (Math.hypot(mvx, mvy) > 12) {
      const away = mvy < -4;
      const side = Math.abs(mvx) > 12 ? Math.sign(mvx) : 0;
      yawDeg = away ? (side * 40) : (180 - side * 40);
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

  const LOOKS = {
    //        ramp           top  rim  left right
    copper: [LOOK.copper, 4, 6, 4, 3],
    cap: [LOOK.copper, 5, 7, 4, 3],
    steel: [LOOK.steel, 5, 7, 4, 3],
    teal: [TEAL, 3, 5, 2, 1],
  };

  // A box with a bevelled rim. y0 is the top (smaller y), h the height. All faces share z and material,
  // so the outline goes round the box and the bevel strips have no line of their own.
  function box(out, b, o) {
    const { x0, x1, y0, z0, z1 } = b, y1 = y0 + b.h;
    const key = Math.round(4 * ((x0 + x1) / 2 + (z0 + z1) / 2) - 2 * (y0 + y1) / 2) + (o.zOff || 0);
    const hgt = Math.min(63, Math.max(0, -y0));
    const [ramp, top, rim, left, right] = LOOKS[o.look];
    const ex = { mask: o.mask || 'outline', material: o.material ?? 1, height: hgt };
    const rm = o.rim ?? 3;
    // Top face: a lit frame (the bevel) round a flat middle.
    ground(out, x0, z0, x1, z1, y0, ramp, rim, key, ex);
    if (x1 - x0 > rm * 2 + 2) ground(out, x0 + rm, z0 + rm, x1 - rm, z1 - rm, y0, ramp, top, key, ex);
    // +z face (left on screen) and +x face (right on screen).
    poly(out, [P(x0, y0, z1), P(x1, y0, z1), P(x1, y1, z1), P(x0, y1, z1)], ramp, left, key, ex);
    poly(out, [P(x1, y0, z0), P(x1, y0, z1), P(x1, y1, z1), P(x1, y1, z0)], ramp, right, key, ex);
    if (b.h >= 6) {
      // Bevel under the rim (lit) and a shaded foot.
      poly(out, [P(x0, y0, z1), P(x1, y0, z1), P(x1, y0 + 2, z1), P(x0, y0 + 2, z1)], ramp, left + 2, key, ex);
      poly(out, [P(x1, y0, z0), P(x1, y0, z1), P(x1, y0 + 2, z1), P(x1, y0 + 2, z0)], ramp, right + 2, key, ex);
      poly(out, [P(x0, y1 - 2, z1), P(x1, y1 - 2, z1), P(x1, y1, z1), P(x0, y1, z1)], ramp, left - 1, key, ex);
      poly(out, [P(x1, y1 - 2, z0), P(x1, y1 - 2, z1), P(x1, y1, z1), P(x1, y1, z0)], ramp, right - 1, key, ex);
    }
    return key;
  }

  // A stud on a level plane: a 3 px head with a shade under it.
  function stud(out, x, y, z, ramp, base, zz, height) {
    const px = sx(x, z), py = Math.round(sy(x, y, z));
    out.push({ type: 'rbox', x: px, y: py + 1, w: 4, h: 2, r: 1, ramp: LOOK.copperLo, step: B(5), normalMode: 'flat', z: zz, height });
    out.push({ type: 'rbox', x: px, y: py, w: 4, h: 2, r: 1, ramp, step: B(base), normalMode: 'flat', z: zz, height });
  }

  // A glowing line on a level plane, 2 px wide, in world x and z.
  function wire(out, ax, az, bx, bz, y, z, k = 0.8) {
    const p0 = P(ax, y, az), p1 = P(bx, y, bz);
    poly(out, [[p0[0], p0[1] - 1], [p1[0], p1[1] - 1], [p1[0], p1[1] + 1], [p0[0], p0[1] + 1]], LOOK.cyan, 5, z, { emissive: { color: CYAN, k }, height: Math.max(0, -y) });
  }

  function buildSlab(out) {
    const { x0, x1, z0, z1, h } = SLAB;
    const ex = { mask: 'outline', material: 1, height: 0 };
    // Top: a lit rim round a steel plate.
    ground(out, x0, z0, x1, z1, 0, LOOK.steel, 7, KEY, ex);
    ground(out, x0 + 4, z0 + 4, x1 - 4, z1 - 4, 0, LOOK.steel, 5, KEY, ex);
    // Plate seams: a dark groove with a lit far edge.
    for (let z = -165; z < 220; z += 110) {
      ground(out, x0 + 4, z, x1 - 4, z + 1.5, 0, LOOK.steel, 3, KEY, ex);
      ground(out, x0 + 4, z - 1.5, x1 - 4, z, 0, LOOK.steel, 7, KEY, ex);
    }
    // Side faces: a steel frame with dark inset panels and rivets (the reference has navy panels).
    poly(out, [P(x0, 0, z1), P(x1, 0, z1), P(x1, h, z1), P(x0, h, z1)], LOOK.steel, 3, KEY, ex);
    poly(out, [P(x1, 0, z0), P(x1, 0, z1), P(x1, h, z1), P(x1, h, z0)], LOOK.steel, 2, KEY, ex);
    poly(out, [P(x0, 0, z1), P(x1, 0, z1), P(x1, 2, z1), P(x0, 2, z1)], LOOK.steel, 5, KEY, ex);
    poly(out, [P(x1, 0, z0), P(x1, 0, z1), P(x1, 2, z1), P(x1, 2, z0)], LOOK.steel, 4, KEY, ex);
    for (let z = -220; z < 220; z += 110) {
      const a = z + 8, b = z + 102;
      poly(out, [P(x1, 5, a), P(x1, 5, b), P(x1, h - 4, b), P(x1, h - 4, a)], LOOK.panel, 5, KEY, ex);
      poly(out, [P(x1, 5, a), P(x1, 5, b), P(x1, 6, b), P(x1, 6, a)], LOOK.panel, 1, KEY, ex);
      poly(out, [P(x1, h - 4, a), P(x1, h - 4, b), P(x1, h - 3, b), P(x1, h - 3, a)], LOOK.steel, 5, KEY, ex);
      for (const zz of [z + 3, z + 106]) {
        const [px, py] = P(x1, h / 2, zz);
        out.push({ type: 'rbox', x: px, y: Math.round(py), w: 2, h: 2, r: 0, ramp: LOOK.steel, step: B(6), normalMode: 'flat', z: KEY + 1 });
      }
    }
    poly(out, [P(x0 + 8, 5, z1), P(x1 - 8, 5, z1), P(x1 - 8, h - 4, z1), P(x0 + 8, h - 4, z1)], LOOK.panel, 5, KEY, ex);
    // The stack throws a shadow along the slab, toward the camera (the key lamp is high behind the stack).
    ground(out, STACK_BOX.x0 - 9, STACK_BOX.z1 + 7, STACK_BOX.x1 + 3, STACK_BOX.z1 + 40, 0, LOOK.steel, 2, KEY + 1, { height: 0 });
    // Glowing signal wires on the top plane, as in the reference.
    const wires = [[[-22, 216], [-22, 60], [20, 60], [20, 8]], [[26, 216], [26, 150], [-6, 150], [-6, 110]], [[-14, -110], [-14, -160], [30, -160], [30, -216]], [[10, -110], [10, -130], [40, -130]]];
    for (const w of wires) for (let i = 0; i < w.length - 1; i++) wire(out, w[i][0], w[i][1], w[i + 1][0], w[i + 1][1], 0, KEY + 3);
    // Copper studs along both long edges.
    for (let z = -200; z <= 200; z += 40) for (const x of [-44, 44]) stud(out, x, 0, z, LOOK.copper, 6, KEY + 4, 0);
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
        const ex = { emissive: { color: CYAN, k: 0.9 }, height: Math.min(63, -y0) };
        poly(out, [P(b.x0, y0, b.z1), P(b.x1, y0, b.z1), P(b.x1, top, b.z1), P(b.x0, top, b.z1)], LOOK.cyan, 6, k, ex);
        poly(out, [P(b.x1, y0, b.z0), P(b.x1, y0, b.z1), P(b.x1, top, b.z1), P(b.x1, top, b.z0)], LOOK.cyan, 4, k, ex);
      } else {
        box(out, b, { look: kind, material: 10 + i, rim: kind === 'cap' ? 4 : 3, mask: PLATE_MASK });
      }
      top = y0; i++;
    }
    // Studs on the cap, as in the reference.
    for (const [x, z] of [[-24, -94], [0, -94], [24, -94], [-12, -70], [12, -70], [-24, -46], [0, -46], [24, -46]]) stud(out, x, -78, z, LOOK.copper, 7, 4 * (x + z) + 600, 63);
    // Two contact pads on the copper block, each with a lit window and a lead that runs out on the slab.
    for (const x of [-14, 14]) {
      box(out, { x0: x - 7, x1: x + 7, z0: -38, z1: -29, y0: -14, h: 10 }, { look: 'steel', material: 30, zOff: 8, rim: 2 });
      const [px, py] = P(x, -9, -29);
      out.push({ type: 'rbox', x: px, y: Math.round(py), w: 6, h: 3, r: 1, ramp: LOOK.cyan, step: B(6), normalMode: 'flat', z: 4 * (x - 33) + 40, emissive: { color: CYAN, k: 0.9 } });
      wire(out, x, -22, x, 8, 0, KEY + 3, 0.9);
    }
    wire(out, -14, 8, 20, 8, 0, KEY + 3, 0.9);
  }

  // Far beams: other lines of the same metal layer, deep behind the slab. Flat dark colours (palette fog).
  function buildBack(out, tag) {
    const cx = -108 - 160 + W / 2, cy = 36 - 198 + H / 2;      // screen centre at the spawn point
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
  let cam0x = 0, cam0y = 0;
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

  view.draw = (r, alpha) => {
    if (!cam0x && !cam0y) { cam0x = -108 - 160; cam0y = 36 - 198; }
    placeLayers();
    dyn.length = 0;
    const h = heroScreen(alpha);
    const org = { x: Math.round(h.x), y: Math.round(h.y) };
    const key = Math.round(4 * (h.wx + h.wz) - 2 * h.wy) + 3;
    const pose = anim.pose();
    const hero = anim.toShapes(pose, org, { zBase: key, biome: 'B1', squash: ctrl.state.squash });
    for (let i = 0; i < hero.length; i++) {
      const s = hero[i];
      if (s.mask === 'outline') s.mask = HERO_MASK; else if (Array.isArray(s.mask) && s.mask.length === 2 && s.mask[1] === 'occluder') s.mask = HERO_MASK_OCC;
      dyn.push(s);
    }
    // Drop shadow on the surface under the hero, pushed toward the camera (away from the key lamp).
    const gy = surfaceUnder(h.wx, h.wz, h.wy);
    if (gy !== null && gy - h.wy < 90) {
      const lift = gy - h.wy;
      shadowRec.x = Math.round(sx(h.wx, h.wz + 5 + lift * 0.3)); shadowRec.y = Math.round(sy(h.wx, gy, h.wz + 5 + lift * 0.3));
      shadowRec.z = key - 2; shadowRec.height = Math.min(63, Math.max(0, -gy));
      dyn.push(shadowRec);
    }
    parts.draw(partRecs);
    for (let i = 0; i < partRecs.length; i++) dyn.push(partRecs[i]);
    partRecs.length = 0;
    lights.length = 0;
    for (let i = 0; i < roomLights.length; i++) lights.push(roomLights[i]);
    // The hero's own lamp: a warm pool on the slab round it.
    fill.x = org.x; fill.y = org.y - 4;
    lights.push(fill);
    const hl = anim.toLights(pose, org, { biome: 'B1' });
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
      camera: { x: camera.x, y: camera.y }, lights: room.lights.length + 1, particles: 0, entities: [], doors: [], biome: 'B1',
    };
  };
  view.reset = () => { const sp = room.entities.find((e) => e.type === 'spawn').args.px; ctrl.spawn(sp[0], sp[1], sp[2]); };
  view.spawnAt = (x, y, z) => ctrl.spawn(x, y, z);
  view.hero = () => ctrl.state;
  view.staticCount = () => stBack.length + stWorld.length;
  return view;
}
