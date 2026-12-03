// Solid view (tier C, 3D). A nanosheet transistor stack on a metal slab, seen in orthographic 2:1 dimetric.
// Look target: games/hairline/refs/locked/transistor3d.jpg.
//
// Draw method (a decision of the integrator): boxes are projected on the CPU into polygons (top face, two side
// faces), so they go through the same shape batch and light pass as the other views. Each face has its own
// brightness step, so the box reads as 3D with no mesh pass. The sort key is the box centre (x + z, then height).
// The light pass runs in plan mode (screen position and a height) because no matrices go to the lighting module.

import { parseRoom, createSolidWorld, createSolidController, createParticles } from '../phys/index.js';
import { loadBuiltinRig, createAnimator } from '../anim/index.js';
import { ROOMS } from '../content/index.js';
import { RAMP } from './common.js';

const W = 480, H = 270;
// World (x, y down, z) to screen. Orthographic 2:1.
const sx = (x, z) => x - z;
const sy = (x, y, z) => (x + z) / 2 + y;

// Stack layers from the bottom: [height, ramp, kind]. The sum is the height of the physics box (78).
const STACK = [
  [20, 'warm', 'solid'], [12, RAMP.dielectric, 'solid'], [10, 'warm', 'solid'], [3, 'cool', 'glow'],
  [10, 'warm', 'solid'], [3, 'cool', 'glow'], [8, RAMP.dielectric, 'solid'], [12, RAMP.gold, 'cap'],
];
const STACK_BOX = { x0: -32, x1: 32, z0: -102, z1: -38 };

export function createSolidView() {
  let ctx = null, room = null, world = null, ctrl = null, anim = null, parts = null;
  let tick = 0, curClip = '';
  const camera = { x: 0, y: 0, zoom: 1, view: 'solid', shake: { x: 0, y: 0 }, target: { x: 0, y: 0 } };
  const view = { id: 'solid', camera };
  const partRecs = [];
  let yaw = 0;

  function setup() {
    tick = 0; curClip = '';
    room = parseRoom(ROOMS.demo_solid);
    world = createSolidWorld(room);
    ctrl = createSolidController({});
    anim = createAnimator(loadBuiltinRig('hero_3d'));
    parts = createParticles(512, 13);
    const sp = room.entities.find((e) => e.type === 'spawn').args.px;
    ctrl.spawn(sp[0], sp[1], sp[2]);
    ctrl.setYaw(yaw);
  }

  function chooseClip() {
    const s = ctrl.state;
    const moving = Math.hypot(s.vx, s.vz) > 12 || Math.abs(s.vy) > 40;
    const want = s.rolling ? 'roll' : (moving ? 'walk' : 'idle');
    if (want !== curClip) { anim.play(want, { blend: 0.06 }); curClip = want; }
  }

  view.init = (c) => { ctx = c; setup(); };
  view.enter = () => { ctx.renderer.setRoomSDF(null); curClip = ''; chooseClip(); follow(true); };
  view.exit = () => {};
  view.world = null;

  function heroScreen(alpha = 1) {
    const s = ctrl.state;
    const x = s.px + (s.x - s.px) * alpha, y = s.py + (s.y - s.py) * alpha, z = s.pz + (s.z - s.pz) * alpha;
    return { x: sx(x, z), y: sy(x, y + 4, z), wx: x, wy: y, wz: z };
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
    anim.setFacing(1);
    anim.setOrigin(ctrl.state.x, -ctrl.state.y);
    anim.update(dt);
    const rng = ctx.core.rng;
    if (tick % 4 === 0) {
      parts.emit({ n: 1, x: camera.x + rng.float() * W, y: camera.y + 40 + rng.float() * 200, vx: (rng.float() - 0.5) * 4, vy: -(3 + rng.float() * 8), life: [2, 4], size: rng.chance(0.3) ? 2 : 1, color: rng.chance(0.4) ? '#bff8ff' : '#3fe0ff', z: -1500, emissive: { color: '#3fe0ff', k: 0.8 } });
    }
    parts.step(dt, null);
    follow(false);
  };

  // A box as three polygons. y0 is the top (smaller y), h the height. Returns records.
  function box(out, b, o) {
    const { x0, x1, y0, z0, z1 } = b, y1 = y0 + b.h;
    const key = Math.round(4 * ((x0 + x1) / 2 + (z0 + z1) / 2) - 2 * (y0 + y1) / 2) + (o.zOff || 0);
    const P = (x, y, z) => [sx(x, z), sy(x, y, z)];
    const quad = (pts, ramp, step, z, extra) => {
      let mnx = Infinity, mny = Infinity, mxx = -Infinity, mxy = -Infinity;
      for (const [px, py] of pts) { mnx = Math.min(mnx, px); mny = Math.min(mny, py); mxx = Math.max(mxx, px); mxy = Math.max(mxy, py); }
      const cx = Math.round((mnx + mxx) / 2), cy = Math.round((mny + mxy) / 2);
      const rel = [];
      for (const [px, py] of pts) rel.push(px - cx, py - cy);
      out.push({ type: 'poly', x: cx, y: cy, pts: rel, ramp, step, normalMode: 'flat', z, height: Math.min(63, Math.max(0, -y0)), mask: o.mask || 'outline', ...extra });
    };
    const em = o.emissive ? { emissive: o.emissive } : {};
    // Top face (nearest, brightest), +z face (left on screen), +x face (right on screen).
    quad([P(x0, y0, z0), P(x1, y0, z0), P(x1, y0, z1), P(x0, y0, z1)], o.ramp, o.top ?? 200, key + 1, em);
    quad([P(x0, y0, z1), P(x1, y0, z1), P(x1, y1, z1), P(x0, y1, z1)], o.ramp, o.left ?? 120, key, em);
    quad([P(x1, y0, z0), P(x1, y0, z1), P(x1, y1, z1), P(x1, y1, z0)], o.ramp, o.right ?? 66, key, em);
    return key;
  }

  // A line on the slab top plane (y = 0), width 2 px, in world x,z.
  function groundLine(out, ax, az, bx, bz, ramp, z, extra) {
    const p0 = [sx(ax, az), sy(ax, 0, az)], p1 = [sx(bx, bz), sy(bx, 0, bz)];
    const cx = Math.round((p0[0] + p1[0]) / 2), cy = Math.round((p0[1] + p1[1]) / 2);
    out.push({ type: 'poly', x: cx, y: cy, pts: [p0[0] - cx, p0[1] - cy - 1, p1[0] - cx, p1[1] - cy - 1, p1[0] - cx, p1[1] - cy + 1, p0[0] - cx, p0[1] - cy + 1], ramp, normalMode: 'flat', step: 200, z, ...extra });
  }

  function slab(out) {
    const x0 = -50, x1 = 50, z0 = -220, z1 = 220, y0 = 0, h = 20;
    const KEY = -1900;
    const P = (x, y, z) => [sx(x, z), sy(x, y, z)];
    const poly = (pts, ramp, step, z, extra) => {
      let mnx = Infinity, mny = Infinity, mxx = -Infinity, mxy = -Infinity;
      for (const [px, py] of pts) { mnx = Math.min(mnx, px); mny = Math.min(mny, py); mxx = Math.max(mxx, px); mxy = Math.max(mxy, py); }
      const cx = Math.round((mnx + mxx) / 2), cy = Math.round((mny + mxy) / 2);
      const rel = [];
      for (const [px, py] of pts) rel.push(px - cx, py - cy);
      out.push({ type: 'poly', x: cx, y: cy, pts: rel, ramp, step, normalMode: 'flat', z, ...extra });
    };
    poly([P(x0, y0, z0), P(x1, y0, z0), P(x1, y0, z1), P(x0, y0, z1)], 'steel', 118, KEY + 1, { mask: 'outline', height: 0 });
    poly([P(x0, y0, z1), P(x1, y0, z1), P(x1, y0 + h, z1), P(x0, y0 + h, z1)], RAMP.panel, 170, KEY, { mask: 'outline' });
    poly([P(x1, y0, z0), P(x1, y0, z1), P(x1, y0 + h, z1), P(x1, y0 + h, z0)], [ '#04080c', '#08121a', '#0c1c26', '#12303a' ], 100, KEY, { mask: 'outline' });
    // Rails and seams on the top plane.
    for (let z = -200; z < 220; z += 110) groundLine(out, -50, z, 50, z, RAMP.panel, KEY + 2);
    groundLine(out, -44, -220, -44, 220, 'steel', KEY + 2, { step: 240 });
    groundLine(out, 44, -220, 44, 220, 'steel', KEY + 2, { step: 150 });
    // Glowing signal wires, as in the reference.
    const wires = [[[-20, 220], [-20, 20], [26, 20], [26, -30]], [[22, 220], [22, 130], [-8, 130], [-8, 60]], [[-14, -38], [-14, -150], [30, -150], [30, -220]], [[10, -38], [10, -90], [40, -90]]];
    for (const w of wires) for (let i = 0; i < w.length - 1; i++) {
      const [ax, az] = w[i], [bx, bz] = w[i + 1];
      groundLine(out, ax, az, bx, bz, 'cool', KEY + 3, { emissive: { color: '#3fe0ff', k: 0.8 } });
    }
    // Rivets on the slab.
    for (let z = -200; z <= 200; z += 40) for (const x of [-46, 46]) {
      out.push({ type: 'rbox', x: sx(x, z), y: Math.round(sy(x, 0, z)), w: 4, h: 3, r: 1.5, ramp: 'warm', step: 200, z: KEY + 4 });
    }
  }

  function stack(out) {
    let top = 0, k = 0;
    const { x0, x1, z0, z1 } = STACK_BOX;
    for (const [h, ramp, kind] of STACK) {
      const y1 = top, y0 = top - h;
      const grow = kind === 'solid' && ramp !== 'warm' ? 2 : kind === 'cap' ? 3 : 0;
      const b = { x0: x0 - grow, x1: x1 + grow, z0: z0 - grow, z1: z1 + grow, y0, h };
      if (kind === 'glow') {
        const inset = 4;
        box(out, { ...b, x0: x0 + inset, x1: x1 - inset, z0: z0 + inset, z1: z1 - inset }, { ramp, top: 230, left: 200, right: 170, emissive: { color: '#3fe0ff', k: 0.9 }, mask: 'none', zOff: -1 });
      } else {
        box(out, b, { ramp, top: kind === 'cap' ? 210 : 200 });
      }
      top = y0; k++;
      void y1;
    }
    // Rivets on the cap.
    for (const [x, z] of [[-18, -88], [0, -70], [18, -52], [-18, -52], [18, -88]]) {
      out.push({ type: 'rbox', x: sx(x, z), y: Math.round(sy(x, -78 - 0, z)) - 12, w: 5, h: 3, r: 1.5, ramp: RAMP.gold, step: 230, z: 4 * (x + z) + 400, normalMode: 'flat' });
    }
    // Contact pads on the base block, with a cyan lead.
    for (const [x, z] of [[-14, -38], [14, -38]]) {
      box(out, { x0: x - 6, x1: x + 6, z0: z, z1: z + 8, y0: -8, h: 8 }, { ramp: 'steel', top: 210, mask: 'outline', zOff: 6 });
      groundLine(out, x, z + 8, x, z + 60, 'cool', -1800, { emissive: { color: '#3fe0ff', k: 0.9 } });
    }
  }

  function lightsFor() {
    const out = [];
    const toScreen = (l) => ({ x: sx(l.x, l.z), y: Math.round((l.x + l.z) / 2), z: Math.max(8, -l.y) });
    for (const l of room.lights) out.push({ ...l, ...toScreen(l) });
    return out;
  }

  view.draw = (r, alpha) => {
    const out = [];
    const cx = camera.x, cy = camera.y;
    // Backdrop: dark teal, with a faint lit wash.
    out.push({ type: 'rbox', x: cx + W / 2, y: cy + H / 2, w: W + 4, h: H + 4, r: 0, ramp: 'bg', normalMode: 'flat', step: 110, z: -2000 });
    slab(out);
    stack(out);
    const h = heroScreen(alpha);
    const org = { x: Math.round(h.x), y: Math.round(h.y) };
    const key = Math.round(4 * (h.wx + h.wz) - 2 * h.wy) + 3;
    const pose = anim.pose();
    out.push(...anim.toShapes(pose, org, { zBase: key, biome: 'B1', squash: ctrl.state.squash }));
    parts.draw(partRecs);
    for (const rec of partRecs) out.push(rec);
    partRecs.length = 0;
    const fill = { x: org.x, y: org.y - 10, z: 16, color: '#f2e6d0', radius: 64, intensity: 0.9, shadow: false, id: 'fill' };
    const lights = lightsFor().concat([fill],anim.toLights(pose, org, { biome: 'B1' }).map((l) => ({ ...l, z: Math.max(l.z || 0, 20) })));
    // Occluders in screen space: the stack and the hero. They cast shadows away from the key light.
    const sb = { x0: sx(STACK_BOX.x0, STACK_BOX.z1), x1: sx(STACK_BOX.x1, STACK_BOX.z0) };
    const occ = [
      { type: 'rect', x: Math.round((sb.x0 + sb.x1) / 2), y: Math.round(sy(0, 0, -70)), w: sb.x1 - sb.x0 - 20, h: 36, height: 30 },
      { type: 'rect', x: org.x, y: org.y - 8, w: 8, h: 14, height: 14 },
    ];
    if (view.extras) view.extras(out, lights);   // shell hook: ports, caches, messages (game.js)
    r.begin({
      camera: { x: cx, y: cy, zoom: 1, view: 'solid' }, time: tick / 60, dt: 1 / 60, palette: 'B1',
      ambient: [0.26, 0.32, 0.38], lights, occluders: occ, clear: '#04080c',
    });
    r.drawShape(out);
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
  return view;
}
