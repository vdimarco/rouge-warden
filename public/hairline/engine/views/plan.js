// Plan view (tier B). Top down room in B1: copper walls with cyan slits, dark floor with copper traces.
// Look target: games/hairline/refs/locked/topdown.jpg. Lamp at the upper right throws shadows to the lower left.

import { parseRoom, createTileWorld, createPlanController, createParticles, TILE } from '../phys/index.js';
import { buildRoomSDF } from '../light/index.js';
import { loadBuiltinRig, createAnimator } from '../anim/index.js';
import { ROOMS } from '../content/index.js';
import { RAMP, mergeRects, solidMask } from './common.js';

const T = 8;
const W = 480, H = 270;
const WALL_H = 24;

// Copper traces on the floor, in px. Each is a polyline.
const TRACES = [
  [[30, 100], [90, 100], [110, 78], [300, 78]], [[300, 78], [300, 60], [210, 60]], [[330, 78], [420, 78], [440, 100], [452, 100]],
  [[330, 96], [330, 120], [300, 120], [300, 124]], [[40, 200], [120, 200], [130, 190], [200, 190], [230, 176]],
  [[190, 176], [190, 208]], [[240, 150], [180, 150], [160, 190]], [[200, 196], [330, 196], [380, 190], [440, 190]],
  [[230, 210], [230, 232], [140, 232]], [[270, 210], [270, 232], [300, 232]], [[300, 210], [300, 232]],
  [[360, 210], [360, 232]], [[40, 170], [110, 170], [118, 160]], [[400, 150], [452, 150]],
];

export function createPlanView() {
  let ctx = null, room = null, world = null, ctrl = null, anim = null, parts = null, sdf = null;
  let tick = 0, curClip = '';
  let rects = [];
  const camera = { x: 0, y: 1, zoom: 1, view: 'plan', shake: { x: 0, y: 0 }, target: { x: 0, y: 0 } };
  const view = { id: 'plan', camera };
  const partRecs = [];

  function setup() {
    tick = 0; curClip = '';
    room = parseRoom(ROOMS.demo_plan);
    world = createTileWorld(room, { outside: { left: 'solid', right: 'solid', top: 'solid', bottom: 'solid' } });
    ctrl = createPlanController({});
    anim = createAnimator(loadBuiltinRig('hero_top'));
    parts = createParticles(512, 11);
    sdf = buildRoomSDF(solidMask(room), room.w, room.h, T, { scale: 2, wallHeight: WALL_H });
    rects = mergeRects(room.w, room.h, (x, y) => room.tiles[y * room.w + x] === TILE.SOLID);
    const sp = room.entities.find((e) => e.type === 'spawn');
    ctrl.spawn(sp.x * T + T / 2, sp.y * T + T / 2);
    ctrl.events.on('roll', (e) => { /* the roll clip does the work */ void e; });
  }

  function chooseClip() {
    const s = ctrl.state;
    const want = s.rolling ? 'roll' : (Math.hypot(s.vx, s.vy) > 12 ? 'walk' : 'idle');
    if (want !== curClip) { anim.play(want, { blend: 0.06 }); curClip = want; }
  }

  view.init = (c) => { ctx = c; setup(); };
  view.enter = () => { ctx.renderer.setRoomSDF(sdf); curClip = ''; chooseClip(); };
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
    if (tick % 5 === 0) {
      parts.emit({ n: 1, x: 30 + rng.float() * 420, y: 30 + rng.float() * 210, vx: (rng.float() - 0.5) * 4, vy: (rng.float() - 0.5) * 4, life: [1.5, 3], size: 1, color: '#3fe0ff', z: -20, emissive: { color: '#3fe0ff', k: 0.7 } });
    }
    parts.step(dt, null);
  };

  function floor(out) {
    out.push({ type: 'rbox', x: W / 2, y: 136, w: W + 4, h: 276, r: 0, ramp: RAMP.floorPlan, normalMode: 'flat', step: 150, z: -50 });
    // A faint tile seam grid. Dark lines only.
    for (let x = 64; x < 440; x += 56) out.push({ type: 'rbox', x, y: 136, w: 1, h: 220, r: 0, ramp: RAMP.panel, normalMode: 'flat', z: -48 });
    for (const pl of TRACES) {
      for (let i = 0; i < pl.length - 1; i++) {
        const [x0, y0] = pl[i], [x1, y1] = pl[i + 1];
        const dx = x1 - x0, dy = y1 - y0;
        const len = Math.hypot(dx, dy);
        const ang = Math.round(Math.atan2(dy, dx) / (Math.PI / 12)) * (Math.PI / 12);
        out.push({ type: 'capsule', x: (x0 + x1) / 2, y: (y0 + y1) / 2, w: len + 1, h: 2, rot: ang, ramp: RAMP.trace, normalMode: 'flat', step: 190, z: -40 });
      }
      const a = pl[0], b = pl[pl.length - 1];
      out.push({ type: 'circle', x: a[0], y: a[1], w: 3, ramp: 'warm', normalMode: 'flat', step: 200, z: -39 });
      out.push({ type: 'circle', x: b[0], y: b[1], w: 3, ramp: 'warm', normalMode: 'flat', step: 200, z: -39 });
    }
  }

  function walls(out) {
    for (const r of rects) {
      const px = r.x * T, py = r.y * T, pw = r.w * T, ph = r.h * T;
      out.push({ type: 'rbox', x: px + pw / 2, y: py + ph / 2, w: pw, h: ph, r: 2, ramp: 'warm', height: WALL_H, bevel: 4, normalMode: 'sdf', mask: ['outline'], z: 10 });
    }
    // Panel inlays along the walls, and the cyan slits.
    const slitsH = [70, 150, 250, 340, 410];
    for (const x of slitsH) {
      out.push({ type: 'rbox', x, y: 10, w: 26, h: 6, r: 2, ramp: RAMP.panel, normalMode: 'edge', height: 10, bevel: 1, z: 12 });
      out.push({ type: 'rbox', x, y: 10, w: 18, h: 3, r: 1, ramp: 'cool', normalMode: 'flat', height: 12, z: 13, emissive: { color: '#3fe0ff', k: 0.9 } });
      out.push({ type: 'rbox', x, y: 262, w: 26, h: 6, r: 2, ramp: RAMP.panel, normalMode: 'edge', height: 10, bevel: 1, z: 12 });
      out.push({ type: 'rbox', x, y: 262, w: 18, h: 3, r: 1, ramp: 'cool', normalMode: 'flat', height: 12, z: 13, emissive: { color: '#3fe0ff', k: 0.9 } });
    }
    for (const y of [90, 140, 190]) {
      out.push({ type: 'rbox', x: 10, y, w: 6, h: 26, r: 2, ramp: RAMP.panel, normalMode: 'edge', height: 10, bevel: 1, z: 12 });
      out.push({ type: 'rbox', x: 470, y, w: 6, h: 26, r: 2, ramp: RAMP.panel, normalMode: 'edge', height: 10, bevel: 1, z: 12 });
    }
    for (const [x, y] of [[34, 36], [446, 36], [34, 234], [446, 234]]) {
      out.push({ type: 'rbox', x, y, w: 16, h: 5, r: 2, ramp: 'cool', normalMode: 'flat', rot: Math.PI / 4 * (x < 240 ? (y < 135 ? 3 : 1) : (y < 135 ? 1 : 3)), height: 14, z: 13, emissive: { color: '#3fe0ff', k: 0.9 } });
    }
    // Corner bolts.
    for (const [x, y] of [[14, 14], [466, 14], [14, 256], [466, 256]]) out.push({ type: 'circle', x, y, w: 10, ramp: 'warm', step: 150, height: 26, bevel: 4, mask: 'outline', z: 14 });
  }

  view.draw = (r, alpha) => {
    const s = ctrl.state;
    const out = [];
    floor(out);
    walls(out);
    const x = Math.round(s.px + (s.x - s.px) * alpha), y = Math.round(s.py + (s.y - s.py) * alpha);
    const pose = anim.pose();
    const org = { x, y };
    out.push(...anim.toShapes(pose, org, { facing: s.facing8, zBase: 100, biome: 'B1' }));
    parts.draw(partRecs);
    for (const rec of partRecs) out.push(rec);
    partRecs.length = 0;
    const lights = room.lights.map((l) => ({ ...l })).concat(anim.toLights(pose, org, { facing: s.facing8, biome: 'B1' }));
    lights.push({ x, y, z: 14, color: '#f2e6d0', radius: 56, intensity: 0.9, shadow: false, id: 'fill' });
    if (view.extras) view.extras(out, lights);   // shell hook: ports, caches, messages (game.js)
    r.begin({
      camera: { x: 0, y: 1, zoom: 1, view: 'plan' }, time: tick / 60, dt: 1 / 60, palette: 'B1',
      ambient: [0.3, 0.3, 0.36], lights, occluders: [{ type: 'rect', x, y, w: 8, h: 8, height: 24 }], clear: '#08121a',
    });
    r.drawShape(out);
    r.end();
  };

  view.state = () => {
    const s = ctrl.state;
    return {
      view: 'plan', room: room.id, tick, seed: ctx.core.rng.seed,
      hero: { x: s.x, y: s.y, vx: Math.round(s.vx * 100) / 100, vy: Math.round(s.vy * 100) / 100, hp: s.hp, ground: true, rolling: s.rolling, facing8: s.facing8, clip: curClip },
      camera: { x: 0, y: 1 }, lights: room.lights.length + 2, particles: 0, entities: [], doors: [], biome: 'B1',
    };
  };
  view.reset = () => { const sp = room.entities.find((e) => e.type === 'spawn'); ctrl.spawn(sp.x * T + T / 2, sp.y * T + T / 2); };
  view.spawnAt = (x, y) => ctrl.spawn(x, y);
  view.hero = () => ctrl.state;
  return view;
}
