// Plan view (tier B). Top down room in B1: a chunky copper frame with cyan slits, a grey floor with copper traces.
// Look targets: games/hairline/refs/locked/topdown.jpg (form) and topdown_mood.jpg (light).
// Light (round 4): one warm key light from the upper right (frame.key, API.md "Round 4: render and light").
// The frame, the bays, the block and the hero throw short hard shadows to the lower left. No point light
// touches the floor, so the floor is one flat colour with shadows on it and no light pools.
// The hero is a three-quarter figure that stands on the floor (anim/tq.js). Its origin is at its feet.
// The room art is built once (buildStatic). A frame adds only the hero, the particles and the shell extras.

import { parseRoom, createTileWorld, createPlanController, createParticles, TILE } from '../phys/index.js';
import { loadBuiltinRig, createAnimator } from '../anim/index.js';
import { ROOMS, LOOK } from '../content/index.js';
import { mergeRects } from './common.js';

const T = 8;
const W = 480;
const WALL_H = 24;
const B = (i) => i * 32 + 16;            // ramp entry (0..7) to the step field
// The hero neither casts nor takes the key shadow through its own pixels (noshadow): it is a figure that stands
// up from the floor, and a screen pixel of its head is not over the floor it would shade. Its shadow comes
// from one occluder at its feet (HERO_OCC), so the shadow starts at the feet and lies on the floor.
const HERO_MASK = Object.freeze(['outline', 'noglow', 'noshadow']);
const HERO_FLAT = Object.freeze(['noglow', 'noshadow']);
const HERO_H = 16;                       // px: the height its pixels report to the light pass
// The key light. dir is the way the light travels on the screen (y down): to the lower left.
// A 24 px wall throws about 14 px along that line, which is 10 px left and 10 px down.
export const PLAN_KEY = Object.freeze({ dir: 0.75 * Math.PI, length: 0.6, maxLength: 16, steps: 2, tip: 2, bias: 1, color: '#ffd08a', intensity: 0.5 });
const CYAN = '#3fe0ff';

// Copper traces on the floor, in px. Each is a polyline with 0, 45 or 90 degree runs, as in the reference.
const TRACES = [
  [[30, 100], [86, 100], [108, 78], [300, 78]], [[300, 78], [300, 60], [212, 60]], [[330, 78], [420, 78], [442, 100], [452, 100]],
  [[330, 96], [330, 120], [300, 120]], [[40, 200], [120, 200], [130, 190], [200, 190], [214, 176]],
  [[190, 176], [190, 208]], [[240, 150], [180, 150], [160, 170]], [[200, 196], [330, 196], [336, 190], [440, 190]],
  [[230, 210], [230, 232], [140, 232]], [[270, 210], [270, 232], [300, 232]], [[300, 210], [300, 222]],
  [[360, 210], [360, 232]], [[40, 170], [110, 170], [120, 160]], [[400, 150], [452, 150]],
  [[60, 48], [60, 70], [150, 70]], [[250, 36], [250, 50]], [[396, 44], [396, 62], [430, 62]],
];

export function createPlanView() {
  let ctx = null, room = null, world = null, ctrl = null, anim = null, parts = null;
  let tick = 0, curClip = '';
  const camera = { x: 0, y: 1, zoom: 1, view: 'plan', shake: { x: 0, y: 0 }, target: { x: 0, y: 0 } };
  const view = { id: 'plan', camera };
  const partRecs = [];
  let stFloor = [], stWalls = [];
  const dyn = [], lights = [];
  // The hero's shadow caster: a low slab under its feet, as wide as the body. The key light sweeps it to the
  // lower left. It is hidden by the feet, so only its shadow shows.
  const heroOcc = { type: 'rect', x: 0, y: 0, w: 12, h: 4, height: 14 };
  const occluders = [heroOcc];
  const frame = {
    camera: { x: 0, y: 1, zoom: 1, view: 'plan' }, time: 0, dt: 1 / 60, palette: 'B1',
    ambient: [0.56, 0.54, 0.6], lights, occluders, key: PLAN_KEY, clear: '#08121a',
  };

  function setup() {
    tick = 0; curClip = '';
    room = parseRoom(ROOMS.demo_plan);
    world = createTileWorld(room, { outside: { left: 'solid', right: 'solid', top: 'solid', bottom: 'solid' } });
    ctrl = createPlanController({});
    anim = createAnimator(loadBuiltinRig('hero_top'));
    parts = createParticles(512, 11);
    buildStatic();
    const sp = room.entities.find((e) => e.type === 'spawn');
    ctrl.spawn(sp.x * T + T / 2, sp.y * T + T / 2);
  }

  function chooseClip() {
    const s = ctrl.state;
    const want = s.rolling ? 'roll' : (Math.hypot(s.vx, s.vy) > 12 ? 'walk' : 'idle');
    if (want !== curClip) { anim.play(want, { blend: 0.06 }); curClip = want; }
  }

  view.init = (c) => { ctx = c; setup(); };
  // No room SDF: it fed the point light shadows and the ambient occlusion, which drew ragged dark blobs along
  // the walls. The key light reads heights from the G-buffer and needs none.
  view.enter = () => { ctx.renderer.setRoomSDF(null); curClip = ''; chooseClip(); };
  view.exit = () => {};
  view.world = null;

  view.update = (dt) => {
    tick++;
    ctrl.step(ctx.core.input, world, dt);
    const s = ctrl.state;
    anim.setFacing(s.facing8);
    chooseClip();
    anim.setOrigin(s.x, -s.y);
    anim.update(dt);
    const rng = ctx.core.rng;
    if (tick % 6 === 0) {
      parts.emit({ n: 1, x: 30 + rng.float() * 420, y: 30 + rng.float() * 210, vx: (rng.float() - 0.5) * 4, vy: (rng.float() - 0.5) * 4, life: [1.5, 3], size: 1, color: CYAN, z: -20, emissive: { color: CYAN, k: 0.7 } });
    }
    parts.step(dt, null);
  };

  // ------------------------------------------------------------------ static art

  function rect(out, x0, y0, w, h, ramp, base, z, extra) {
    const r = { type: 'rbox', x: x0 + w / 2, y: y0 + h / 2, w, h, r: 0, ramp, step: B(base), normalMode: 'flat', z };
    if (extra) Object.assign(r, extra);
    out.push(r);
    return r;
  }

  function buildFloor(out) {
    const FL = { height: 0 };
    rect(out, -2, -2, W + 4, 276, LOOK.floor, 4, -50, FL);
    // Plate seams: one dark line and one lit line, so a seam reads as a shallow groove.
    for (const x of [96, 192, 288, 384]) {
      rect(out, x, 24, 1, 224, LOOK.floor, 2, -48, FL);
      rect(out, x + 1, 24, 1, 224, LOOK.floor, 5, -48, FL);
    }
    for (const y of [136]) {
      rect(out, 24, y, 432, 1, LOOK.floor, 2, -48, FL);
      rect(out, 24, y + 1, 432, 1, LOOK.floor, 5, -48, FL);
    }
    // Floor rivets at the plate corners.
    for (const x of [96, 192, 288, 384]) for (const y of [40, 130, 143, 232]) {
      for (const dx of [-5, 6]) rect(out, x + dx, y, 2, 2, LOOK.floor, 2, -47, FL);
    }
    // Traces: a 3 px copper line with a lit edge on the side of the key lamp (up and right).
    const TR = { height: 1 };
    for (const pl of TRACES) {
      for (let i = 0; i < pl.length - 1; i++) {
        const [x0, y0] = pl[i], [x1, y1] = pl[i + 1];
        const dx = x1 - x0, dy = y1 - y0;
        const len = Math.hypot(dx, dy);
        const ang = Math.atan2(dy, dx);
        const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2;
        out.push({ type: 'capsule', x: cx, y: cy, w: len + 3, h: 3, rot: ang, ramp: LOOK.copperLo, step: B(7), normalMode: 'flat', z: -42, ...TR });
        // The lit edge is 1 px toward the lamp: up for a flat run, right for an upright run.
        let ox = 0, oy = -1;
        if (Math.abs(dx) < 0.5) { ox = 1; oy = 0; } else if (dx * dy > 0) { ox = 1; oy = -1; } else if (dx * dy < 0) { ox = -0.5; oy = -1; }
        out.push({ type: 'capsule', x: cx + ox, y: cy + oy, w: len + 1, h: 1, rot: ang, ramp: LOOK.copper, step: B(5), normalMode: 'flat', z: -41, ...TR });
      }
      for (const [x, y] of [pl[0], pl[pl.length - 1]]) {
        out.push({ type: 'circle', x, y, w: 6, ramp: LOOK.copper, step: B(4), normalMode: 'flat', mask: 'outline', material: 2, z: -40, height: 2 });
        out.push({ type: 'circle', x, y, w: 2, ramp: LOOK.gold, step: B(6), normalMode: 'flat', z: -39, height: 2 });
      }
    }
  }

  // Edges of the wall mass that face open floor, as runs. side: 'n' (faces up), 's', 'w', 'e'.
  function wallEdges() {
    const solid = (x, y) => x < 0 || y < 0 || x >= room.w || y >= room.h || room.tiles[y * room.w + x] === TILE.SOLID;
    const runs = [];
    for (const [side, ox, oy, horiz] of [['n', 0, -1, true], ['s', 0, 1, true], ['w', -1, 0, false], ['e', 1, 0, false]]) {
      const A = horiz ? room.h : room.w, Bn = horiz ? room.w : room.h;
      for (let a = 0; a < A; a++) {
        let start = -1;
        for (let b = 0; b <= Bn; b++) {
          const x = horiz ? b : a, y = horiz ? a : b;
          const open = b < Bn && solid(x, y) && !solid(x + ox, y + oy);
          if (open && start < 0) start = b;
          if (!open && start >= 0) { runs.push({ side, a, b0: start, b1: b }); start = -1; }
        }
      }
    }
    return runs;
  }

  function buildWalls(out) {
    const Z = 10, BODY = 3, LIP = 3;          // BODY: the ramp entry of the frame top (mid copper)
    const WL = { height: WALL_H, mask: 'outline', material: 1 };
    const rects = mergeRects(room.w, room.h, (x, y) => room.tiles[y * room.w + x] === TILE.SOLID);
    for (const r of rects) rect(out, r.x * T, r.y * T, r.w * T, r.h * T, LOOK.copper, BODY, Z, WL);
    // Chamfers. The tiles are steps; the art is a 45 degree face through the step corners.
    const CH = 56;
    const corners = [[24, 24, 1, 1], [456, 24, -1, 1], [24, 248, 1, -1], [456, 248, -1, -1]];
    for (const [cx, cy, sx, sy] of corners) {
      out.push({ type: 'poly', x: cx, y: cy, pts: [0, 0, sx * CH, 0, 0, sy * CH], ramp: LOOK.copper, step: B(BODY), normalMode: 'flat', z: Z, ...WL });
    }
    // The lip: LIP px on each open edge. Edges that face the key light (up, right) are bright; the others are in shade.
    const lit = { n: true, e: true, s: false, w: false };
    for (const e of wallEdges()) {
      const L = lit[e.side];
      const ramp = L ? LOOK.copper : LOOK.copperLo, base = L ? 6 : 5;
      // Runs on a chamfer step are short. The chamfer face hides them, so skip them.
      if ((e.b1 - e.b0) * T <= 8 && !(e.a > 8 && e.a < room.h - 9 && e.b0 > 8 && e.b0 < room.w - 9)) continue;
      if (e.side === 'n') rect(out, e.b0 * T, e.a * T, (e.b1 - e.b0) * T, LIP, ramp, base, Z, WL);
      else if (e.side === 's') rect(out, e.b0 * T, e.a * T + T - LIP, (e.b1 - e.b0) * T, LIP, ramp, base, Z, WL);
      else if (e.side === 'w') rect(out, e.a * T, e.b0 * T, LIP, (e.b1 - e.b0) * T, ramp, base, Z, WL);
      else rect(out, e.a * T + T - LIP, e.b0 * T, LIP, (e.b1 - e.b0) * T, ramp, base, Z, WL);
    }
    // Chamfer bevels: a 3 px band along each 45 degree face.
    for (const [cx, cy, sx, sy] of corners) {
      const L = sy < 0;            // the two lower chamfers face up, toward the lamp
      out.push({ type: 'poly', x: cx, y: cy, pts: [sx * CH, 0, 0, sy * CH, 0, sy * (CH - 4), sx * (CH - 4), 0], ramp: L ? LOOK.copper : LOOK.copperLo, step: B(L ? 6 : 5), normalMode: 'flat', z: Z, ...WL });
    }
    // The frame top: seams, inset panels, bolt plates and cyan slits (topdown.jpg).
    const P = { height: WALL_H - 2 };
    const panelH = (x0, y0, w) => {
      rect(out, x0, y0, w, 10, LOOK.copperLo, 6, Z + 1, P);
      rect(out, x0, y0, w, 1, LOOK.copperLo, 3, Z + 1, P);
      rect(out, x0, y0 + 10, w, 1, LOOK.copper, 7, Z + 1, P);
    };
    const panelV = (x0, y0, h) => {
      rect(out, x0, y0, 10, h, LOOK.copperLo, 6, Z + 1, P);
      rect(out, x0, y0, 1, h, LOOK.copperLo, 3, Z + 1, P);
      rect(out, x0 + 10, y0, 1, h, LOOK.copper, 7, Z + 1, P);
    };
    const slit = (x, y, w, h, rot = 0) => {
      out.push({ type: 'rbox', x, y, w: w + 6, h: h + 6, r: 2, rot, ramp: LOOK.steel, step: B(3), normalMode: 'flat', mask: 'outline', material: 3, z: Z + 2, ...P });
      out.push({ type: 'rbox', x, y, w, h, r: 1, rot, ramp: LOOK.cyan, step: B(5), normalMode: 'flat', z: Z + 3, ...P, emissive: { color: CYAN, k: 0.9 } });
    };
    const bolt = (x, y) => {
      rect(out, x - 5, y - 5, 10, 10, LOOK.copper, 6, Z + 2, { ...P, r: 2, mask: 'outline', material: 4 });
      rect(out, x - 5, y - 5, 10, 2, LOOK.copper, 7, Z + 2, { ...P, mask: 'outline', material: 4 });
      rect(out, x - 1, y - 1, 3, 3, LOOK.copperLo, 5, Z + 3, P);
    };
    for (const y of [5, 255]) {
      for (const [x0, w] of [[150, 80], [262, 80]]) panelH(x0, y, w);
      for (const x of [98, 382]) slit(x, y + 6, 22, 4);
      for (const x of [240, 138, 354]) bolt(x, y + 6);
      for (const x of [60, 420]) rect(out, x, y - 5, 1, 24, LOOK.copperLo, 4, Z + 1, P);
    }
    for (const x of [5, 465]) {
      for (const y0 of [88, 146]) panelV(x, y0, 38);
      bolt(x + 5, 136);
      for (const y of [72, 200]) rect(out, x - 5, y, 24, 1, LOOK.copperLo, 4, Z + 1, P);
    }
    // Slits on the chamfers, turned 45 degrees, and a bolt in each outer corner.
    for (const [cx, cy, sx, sy] of corners) {
      slit(cx + sx * 16, cy + sy * 16, 20, 4, sx * sy > 0 ? -Math.PI / 4 : Math.PI / 4);
      out.push({ type: 'circle', x: cx - sx * 12, y: cy - sy * 12, w: 11, ramp: LOOK.copper, step: B(6), normalMode: 'flat', mask: 'outline', material: 4, z: Z + 2, ...P });
      out.push({ type: 'circle', x: cx - sx * 12 + 1, y: cy - sy * 12 - 1, w: 5, ramp: LOOK.copper, step: B(7), normalMode: 'flat', z: Z + 3, ...P });
    }
    // Tops of the bays and of the free block: a recessed plate with rivets.
    for (const r of rects) {
      const pw = r.w * T, ph = r.h * T, px = r.x * T, py = r.y * T;
      if (pw !== 32 || ph > 32 || ph < 24) continue;
      const free = ph === 32;
      const y0 = free ? py + 6 : (py < 100 ? py + 2 : py + 6), hh = free ? 20 : 16;
      rect(out, px + 6, y0, 20, hh, LOOK.copperLo, 6, Z + 1, P);
      rect(out, px + 6, y0, 20, 1, LOOK.copperLo, 3, Z + 1, P);
      rect(out, px + 6, y0 + hh, 20, 1, LOOK.copper, 7, Z + 1, P);
      for (const [dx, dy] of [[8, 2], [22, 2], [8, hh - 4], [22, hh - 4]]) rect(out, px + dx, y0 + dy, 2, 2, LOOK.copper, 6, Z + 2, P);
    }
  }

  function buildStatic() {
    stFloor = []; stWalls = [];
    buildFloor(stFloor);
    buildWalls(stWalls);
  }

  view.draw = (r, alpha) => {
    const s = ctrl.state;
    dyn.length = 0;
    const x = Math.round(s.px + (s.x - s.px) * alpha), y = Math.round(s.py + (s.y - s.py) * alpha);
    const pose = anim.pose();
    const org = { x, y };
    const hero = anim.toShapes(pose, org, { facing: s.facing8, zBase: 100, biome: 'B1' });
    for (let i = 0; i < hero.length; i++) {
      const h = hero[i];
      h.mask = h.mask === 'outline' ? HERO_MASK : HERO_FLAT;
      h.height = HERO_H;
      dyn.push(h);
    }
    // The shadow caster follows the feet. In the roll the body is off the floor for a moment: a smaller shadow.
    const sc = pose.params && pose.params.shadowScale ? pose.params.shadowScale : 1;
    heroOcc.x = x; heroOcc.y = y - 1; heroOcc.w = Math.round(12 * sc);
    parts.draw(partRecs);
    for (let i = 0; i < partRecs.length; i++) dyn.push(partRecs[i]);
    partRecs.length = 0;
    lights.length = 0;
    for (let i = 0; i < room.lights.length; i++) lights.push(room.lights[i]);
    const hl = anim.toLights(pose, org, { facing: s.facing8, biome: 'B1' });
    for (let i = 0; i < hl.length; i++) lights.push(hl[i]);
    if (view.extras) view.extras(dyn, lights);   // shell hook: ports, caches, messages (game.js)
    frame.time = tick / 60;
    r.begin(frame);
    r.drawShape(stFloor);
    r.drawShape(stWalls);
    r.drawShape(dyn);
    r.end();
  };

  view.state = () => {
    const s = ctrl.state;
    return {
      view: 'plan', room: room.id, tick, seed: ctx.core.rng.seed,
      hero: { x: s.x, y: s.y, vx: Math.round(s.vx * 100) / 100, vy: Math.round(s.vy * 100) / 100, hp: s.hp, ground: true, rolling: s.rolling, facing8: s.facing8, clip: curClip },
      camera: { x: 0, y: 1 }, lights: lights.length, particles: 0, entities: [], doors: [], biome: 'B1',
    };
  };
  view.reset = () => { const sp = room.entities.find((e) => e.type === 'spawn'); ctrl.spawn(sp.x * T + T / 2, sp.y * T + T / 2); };
  view.spawnAt = (x, y) => ctrl.spawn(x, y);
  view.hero = () => ctrl.state;
  view.staticCount = () => stFloor.length + stWalls.length;
  return view;
}
