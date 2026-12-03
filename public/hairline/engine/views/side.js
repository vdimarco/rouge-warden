// Side view (tier A). Hero on a B1 hall: copper platforms, teal dielectric, cyan sparks.
// Look target: games/hairline/refs/locked/anchor.jpg. Views only fill the G-buffer and the light list.

import { parseRoom, createTileWorld, createSideController, createParticles, renderPos, TILE } from '../phys/index.js';
import { buildRoomSDF } from '../light/index.js';
import { loadBuiltinRig, createAnimator } from '../anim/index.js';
import { ROOMS } from '../content/index.js';
import { RAMP, mergeRects, rowRuns, solidMask } from './common.js';

const T = 16;
const W = 480, H = 270;

export function createSideView() {
  let ctx = null, room = null, world = null, ctrl = null, anim = null, parts = null, sdf = null;
  let tick = 0, landT = 0, hopT = 0, curClip = '', rects = [], oneways = [], slopes = [];
  const camera = { x: 0, y: 1, zoom: 1, view: 'side', shake: { x: 0, y: 0 }, target: { x: 0, y: 0 } };
  const view = { id: 'side', camera };
  const partRecs = [];
  let lookAhead = 0;

  function setup() {
    tick = 0; curClip = ''; landT = 0; hopT = 0; lookAhead = 0;
    room = parseRoom(ROOMS.demo_side);
    world = createTileWorld(room);
    ctrl = createSideController({});
    const rig = loadBuiltinRig('hero_side');
    anim = createAnimator(rig);
    parts = createParticles(768, 7);
    sdf = buildRoomSDF(solidMask(room), room.w, room.h, T, { scale: 2 });
    rects = mergeRects(room.w, room.h, (x, y) => room.tiles[y * room.w + x] === TILE.SOLID);
    oneways = rowRuns(room.w, room.h, (x, y) => room.tiles[y * room.w + x] === TILE.ONEWAY);
    slopes = [];
    for (let y = 0; y < room.h; y++) for (let x = 0; x < room.w; x++) {
      const k = room.tiles[y * room.w + x];
      if (k === TILE.SLOPE_R || k === TILE.SLOPE_L) slopes.push({ x, y, k });
    }
    const sp = room.entities.find((e) => e.type === 'spawn');
    ctrl.spawn(sp.x * T + T / 2, sp.y * T);
    ctrl.events.on('land', (e) => { landT = 6; dust(e.x, e.y, 5); });
    ctrl.events.on('jump', (e) => dust(e.x, e.y, 3));
    ctrl.events.on('hop', (e) => { hopT = 14; spark(e.x, e.y - 4, 6); });
    ctrl.events.on('roll', (e) => dust(e.x, e.y, 4));
  }

  function dust(x, y, n) {
    parts.emit({ n, x, y: y - 1, vx: 0, vy: -8, angle: -Math.PI / 2, arc: Math.PI * 0.9, speed: [10, 34], life: [0.25, 0.5], size: 2, color: '#7d8a90', gravity: 20, drag: 2, shrink: true, z: 60 });
  }
  function spark(x, y, n) {
    parts.emit({ n, x, y, speed: [20, 60], life: [0.2, 0.45], size: 2, color: '#bff8ff', gravity: 60, drag: 1, shrink: true, z: 62, emissive: { color: '#3fe0ff', k: 0.9 } });
  }

  function chooseClip() {
    const s = ctrl.state;
    let want;
    if (s.rolling) want = 'roll';
    else if (!s.ground) want = hopT > 0 ? 'air_hop' : s.vy < -45 ? 'jump_up' : s.vy < 45 ? 'jump_apex' : 'fall';
    else if (landT > 0) want = 'land';
    else want = Math.abs(s.vx) > 15 ? 'run' : 'idle';
    if (want !== curClip) { anim.play(want, { blend: want === 'roll' ? 0.03 : 0.07 }); curClip = want; }
  }

  view.init = (c) => { ctx = c; setup(); };
  view.enter = (from) => {
    ctx.renderer.setRoomSDF(sdf);
    curClip = '';
    chooseClip();
    followCamera(true);
  };
  view.exit = () => {};
  view.world = null;

  function followCamera(snap) {
    const s = ctrl.state;
    lookAhead += ((s.facing * 36) - lookAhead) * 0.05;
    const tx = Math.max(0, Math.min(room.widthPx - W, s.x + lookAhead - W / 2));
    camera.target.x = tx; camera.target.y = 1;
    camera.x = snap ? tx : camera.x + (tx - camera.x) * 0.12;
    camera.y = 1;
  }

  view.update = (dt) => {
    tick++;
    const input = ctx.core.input;
    ctrl.step(input, world, dt);
    const s = ctrl.state;
    if (landT > 0) landT--;
    if (hopT > 0) hopT--;
    anim.setFacing(s.facing);
    chooseClip();
    anim.setOrigin(s.x, -s.y);
    anim.update(dt);
    // Ambient sparks drift up through the hall.
    const rng = ctx.core.rng;
    if (tick % 3 === 0) {
      const px = camera.x + rng.float() * W;
      parts.emit({ n: 1, x: px, y: 150 + rng.float() * 90, vx: (rng.float() - 0.5) * 6, vy: -(6 + rng.float() * 12), life: [2, 4.5], size: rng.chance(0.3) ? 2 : 1, color: rng.chance(0.4) ? '#bff8ff' : '#3fe0ff', z: -30, emissive: { color: '#3fe0ff', k: 0.8 } });
    }
    parts.step(dt, null);
    followCamera(false);
  };

  // Parallax: a layer at factor f moves by f of the camera. Returns the world x to draw a base x.
  const par = (base, f) => Math.round(base + camera.x * (1 - f) - camera.x * 0 );

  function background(out) {
    const cx = camera.x, cy = camera.y;
    out.push({ type: 'rbox', x: cx + W / 2, y: cy + H / 2, w: W + 4, h: H + 4, r: 0, ramp: 'bg', normalMode: 'flat', z: -90 });
    // Far pillars, dark, with steel bands.
    for (const bx of [110, 290, 470, 650]) {
      const x = par(bx, 0.5) ;
      out.push({ type: 'rbox', x, y: 130, w: 46, h: 300, r: 2, ramp: RAMP.pillar, bevel: 4, normalMode: 'sdf', z: -60 });
      for (const by of [50, 120, 196]) out.push({ type: 'rbox', x, y: by, w: 54, h: 10, r: 2, ramp: 'steel', bevel: 2, step: 90, z: -58 });
      out.push({ type: 'rbox', x, y: 120, w: 6, h: 14, r: 2, ramp: 'cool', normalMode: 'flat', z: -57, emissive: { color: '#1596b8', k: 0.5 } });
    }
    // Circuit traces on the back wall.
    const trace = [[40, 60, 130, 60], [130, 60, 130, 20], [40, 150, 150, 150], [150, 150, 150, 190], [420, 40, 520, 40], [520, 40, 520, 110], [500, 170, 600, 170]];
    for (const [x0, y0, x1, y1] of trace) {
      const vx = par((x0 + x1) / 2 + 30, 0.7);
      const len = Math.hypot(x1 - x0, y1 - y0);
      out.push({ type: 'capsule', x: vx, y: (y0 + y1) / 2, w: len, h: 2, rot: x0 === x1 ? Math.PI / 2 : 0, ramp: RAMP.tealLine, normalMode: 'flat', z: -70 });
    }
    // Hanging pipe at the top, centre.
    const hx = par(330, 0.8);
    out.push({ type: 'capsule', x: hx, y: 34, w: 68, h: 7, rot: Math.PI / 2, ramp: RAMP.deepCopper, bevel: 3, mask: 'outline', z: -45 });
    out.push({ type: 'circle', x: hx, y: 72, w: 10, ramp: 'warm', bevel: 4, mask: 'outline', z: -44 });
    out.push({ type: 'rbox', x: hx, y: 66, w: 12, h: 4, r: 1, ramp: 'warm', step: 150, bevel: 1, mask: 'outline', z: -44 });
  }

  function level(out) {
    const wallL = (r) => r.x === 0 || r.x + r.w === room.w;
    for (const r of rects) {
      const px = r.x * T, py = r.y * T, pw = r.w * T, ph = r.h * T;
      const cx = px + pw / 2, cy = py + ph / 2;
      if (wallL(r) && r.h >= 8) {
        // A copper pillar with collars and a cyan window.
        out.push({ type: 'rbox', x: cx, y: cy, w: pw, h: ph, r: 4, ramp: 'warm', bevel: 5, normalMode: 'sdf', mask: ['outline', 'occluder'], z: 0 });
        const inner = px === 0 ? pw - 3 : 3;
        for (const by of [24, 118, 206]) out.push({ type: 'rbox', x: cx, y: by, w: pw + 8, h: 12, r: 3, ramp: 'warm', step: 120, bevel: 3, mask: 'outline', z: 3 });
        out.push({ type: 'rbox', x: px + inner, y: 76, w: 10, h: 34, r: 4, ramp: 'cool', normalMode: 'flat', mask: 'outline', z: 4, emissive: { color: '#3fe0ff', k: 0.9 } });
        out.push({ type: 'capsule', x: px === 0 ? px + 6 : px + pw - 6, y: 150, w: 90, h: 4, rot: Math.PI / 2, ramp: RAMP.deepCopper, bevel: 2, z: 4 });
      } else {
        // Floor and dais blocks.
        out.push({ type: 'rbox', x: cx, y: cy, w: pw, h: ph, r: 3, ramp: ph > 20 ? 'warm' : 'warm', bevel: 4, normalMode: 'sdf', mask: ['outline', 'occluder'], z: 0 });
        if (ph > 20) {
          // Dark inset panels along the floor, with rivets.
          for (let x = px + 24; x < px + pw - 24; x += 64) out.push({ type: 'rbox', x: x + 20, y: py + 22, w: 40, h: 12, r: 2, ramp: RAMP.panel, normalMode: 'edge', bevel: 1, z: 2 });
          for (let x = px + 8; x < px + pw; x += 32) out.push({ type: 'circle', x, y: py + 8, w: 3, ramp: 'warm', step: 170, bevel: 1, z: 2 });
        }
      }
    }
    // The dais: a round copper plate with a glowing amber disc (the anchor's centre piece).
    out.push({ type: 'rbox', x: 320, y: 207, w: 200, h: 10, r: 5, ramp: 'warm', step: 150, bevel: 4, mask: 'outline', z: 3 });
    out.push({ type: 'rbox', x: 320, y: 205, w: 120, h: 5, r: 2.5, ramp: RAMP.gold, step: 190, normalMode: 'flat', z: 4, emissive: { color: '#ffd08a', k: 0.35 } });
    out.push({ type: 'rbox', x: 320, y: 203, w: 168, h: 2, r: 1, ramp: 'warm', step: 220, normalMode: 'flat', z: 4 });
    // Ramps.
    for (const s of slopes) {
      const cx = s.x * T + T / 2, cy = s.y * T + T / 2;
      const r = s.k === TILE.SLOPE_R ? [-8, 8, 8, 8, 8, -8] : [-8, -8, -8, 8, 8, 8];
      out.push({ type: 'poly', x: cx, y: cy, pts: r, ramp: 'warm', bevel: 3, mask: 'outline', z: 1 });
    }
    // One way platforms: copper plates with a cyan strip under them.
    for (const o of oneways) {
      const pw = o.w * T, cx = o.x * T + pw / 2, py = o.y * T;
      out.push({ type: 'rbox', x: cx, y: py + 3, w: pw, h: 7, r: 3, ramp: 'warm', bevel: 3, mask: ['outline', 'occluder'], z: 5 });
      out.push({ type: 'rbox', x: cx, y: py + 8, w: pw - 8, h: 2, r: 1, ramp: 'cool', normalMode: 'flat', z: 6, emissive: { color: '#3fe0ff', k: 0.8 } });
      for (let x = o.x * T + 5; x < o.x * T + pw; x += 14) out.push({ type: 'circle', x, y: py + 2, w: 2, ramp: 'warm', step: 200, z: 6 });
    }
  }

  view.draw = (r, alpha) => {
    const s = ctrl.state;
    const out = [];
    background(out);
    level(out);
    const p = renderPos(s.px, s.py, s.x, s.y, alpha);
    const pose = anim.pose();
    const org = { x: p.x, y: p.y };
    const opts = { facing: s.facing, squash: s.squash, zBase: 100, biome: 'B1' };
    out.push(...anim.toShapes(pose, org, opts));
    const lights = room.lights.map((l) => ({ ...l })).concat(anim.toLights(pose, org, { facing: s.facing, biome: 'B1' }));
    // A soft fill that follows the hero, so the cream body never goes to black in a dark corner.
    lights.push({ x: p.x, y: p.y - 14, z: 0, color: '#f2e6d0', radius: 70, intensity: 0.75, shadow: false, id: 'fill' });
    parts.draw(partRecs);
    for (const rec of partRecs) out.push(rec);
    partRecs.length = 0;
    if (view.extras) view.extras(out, lights);   // shell hook: ports, caches, messages (game.js)
    r.begin({
      camera: { x: camera.x, y: camera.y, zoom: 1, view: 'side' }, time: tick / 60, dt: 1 / 60, palette: 'B1',
      ambient: [0.3, 0.29, 0.28], lights, occluders: [{ type: 'rect', x: p.x, y: p.y - 9, w: 12, h: 18 }], clear: '#04080c',
    });
    r.drawShape(out);
    r.end();
  };

  view.state = () => {
    const s = ctrl.state;
    return {
      view: 'side', room: room.id, tick, seed: ctx.core.rng.seed,
      hero: { x: s.x, y: s.y, vx: Math.round(s.vx * 100) / 100, vy: Math.round(s.vy * 100) / 100, hp: s.hp, ground: s.ground, rolling: s.rolling, facing: s.facing, clip: curClip },
      camera: { x: camera.x, y: camera.y }, lights: room.lights.length + 2, particles: parts.count ?? 0, entities: [],
      doors: [], biome: 'B1',
    };
  };
  view.reset = () => { const sp = room.entities.find((e) => e.type === 'spawn'); ctrl.spawn(sp.x * T + T / 2, sp.y * T); };
  view.spawnAt = (x, y) => ctrl.spawn(x, y);
  view.hero = () => ctrl.state;
  return view;
}
