// Content and view logic without a browser. Run: node qa/hairline/views.test.mjs
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createInput } from '../../public/hairline/engine/core/index.js';
import { ROOMS, ROOM_OF_VIEW } from '../../public/hairline/engine/content/index.js';
import { parseRoom, createTileWorld, createSideController, createPlanController, createSolidWorld, createSolidController, hashState } from '../../public/hairline/engine/phys/index.js';
import { buildRoomSDF, sampleSDF } from '../../public/hairline/engine/light/index.js';
import { RIG_IDS, loadBuiltinRig } from '../../public/hairline/engine/anim/index.js';
import { mergeRects, rowRuns, PORTS, CACHES, ABILITY_NAME, nearSpot, spotScreen, portShapes, cacheShapes } from '../../public/hairline/engine/views/common.js';
import { isInPalette } from '../../public/hairline/engine/core/index.js';

let n = 0;
const ok = (m) => { n++; console.log('ok', m); };

// Rooms parse and name a room for each view.
for (const v of ['side', 'plan', 'solid']) {
  const r = parseRoom(ROOMS[ROOM_OF_VIEW[v]]);
  assert.equal(r.view, v);
  assert.ok(r.entities.some((e) => e.type === 'spawn'), v + ' has a spawn');
}
ok('three demo rooms parse and have a spawn');

// The rig files for the tools match the engine data.
const idx = JSON.parse(readFileSync(new URL('../../public/hairline/engine/content/rigs/index.json', import.meta.url)));
assert.deepEqual(idx, RIG_IDS);
for (const id of idx) {
  const j = JSON.parse(readFileSync(new URL(`../../public/hairline/engine/content/rigs/${id}.json`, import.meta.url)));
  assert.equal(loadBuiltinRig(id).id, j.id);
}
ok('rigs/index.json lists all rigs and each file loads');

// Tile merge covers every solid tile once.
{
  const room = parseRoom(ROOMS.demo_side);
  const rects = mergeRects(room.w, room.h, (x, y) => room.tiles[y * room.w + x] === 1);
  let area = 0; for (const r of rects) area += r.w * r.h;
  let solids = 0; for (const t of room.tiles) if (t === 1) solids++;
  assert.equal(area, solids);
  const runs = rowRuns(room.w, room.h, (x, y) => room.tiles[y * room.w + x] === 2);
  assert.ok(runs.length >= 5);
  ok('tile rectangles cover each solid tile once');
}

// Room SDF: positive in air, negative in a wall.
{
  const room = parseRoom(ROOMS.demo_side);
  const m = new Uint8Array(room.w * room.h); for (let i = 0; i < m.length; i++) m[i] = room.tiles[i] === 1 ? 1 : 0;
  const sdf = buildRoomSDF(m, room.w, room.h, 16, { scale: 2 });
  assert.ok(sampleSDF(sdf, 200, 100) > 8);
  assert.ok(sampleSDF(sdf, 8, 100) < 0);
  ok('room SDF signs');
}

function run(kind, script, ticks) {
  const input = createInput();
  let ctrl, world;
  if (kind === 'side') {
    const room = parseRoom(ROOMS.demo_side); world = createTileWorld(room); ctrl = createSideController({});
    const sp = room.entities[0]; ctrl.spawn(sp.x * 16 + 8, sp.y * 16);
  } else if (kind === 'plan') {
    const room = parseRoom(ROOMS.demo_plan); world = createTileWorld(room, { outside: { left: 'solid', right: 'solid', top: 'solid', bottom: 'solid' } }); ctrl = createPlanController({});
    const sp = room.entities[0]; ctrl.spawn(sp.x * 8 + 4, sp.y * 8 + 4);
  } else {
    const room = parseRoom(ROOMS.demo_solid); world = createSolidWorld(room); ctrl = createSolidController({});
    const p = room.entities[0].args.px; ctrl.spawn(p[0], p[1], p[2]);
  }
  const trace = [];
  for (let t = 0; t < ticks; t++) {
    const held = script(t);
    for (const a of ['left', 'right', 'up', 'down', 'jump', 'roll']) input.setAction(a, !!held[a]);
    input.poll();
    ctrl.step(input, world, 1 / 60);
    if (t % 10 === 0) trace.push({ x: ctrl.state.x, y: ctrl.state.y, z: ctrl.state.z });
  }
  return { ctrl, trace };
}

// Side: walk right, jump onto a platform, no tunnelling out of the room.
{
  const a = run('side', (t) => ({ right: t < 200, jump: t > 60 && t < 80 }), 300);
  assert.ok(a.ctrl.state.x > 100, 'walked right');
  const b = run('side', (t) => ({ right: t < 200, jump: t > 60 && t < 80 }), 300);
  assert.equal(hashState(a.trace), hashState(b.trace));
  assert.ok(a.ctrl.state.x < 640 && a.ctrl.state.y <= 272);
  ok('side hero walks, jumps and replays the same');
}
{
  const a = run('plan', (t) => ({ right: t < 100, down: t < 60 }), 150);
  assert.ok(a.ctrl.state.x > 250 && a.ctrl.state.y > 140);
  ok('plan hero moves in 8 directions');
}
{
  const a = run('solid', (t) => ({ up: t < 120 }), 150);
  const b = run('solid', (t) => ({ up: t < 120 }), 150);
  assert.equal(hashState(a.trace), hashState(b.trace));
  assert.notEqual(a.ctrl.state.z, 90);
  ok('solid hero moves on the slab and replays the same');
}

// Print ports and pattern caches (AUDIT A6).
{
  // Each port and cache stands in free space, and the hero can stand on it.
  const side = parseRoom(ROOMS.demo_side), plan = parseRoom(ROOMS.demo_plan);
  const tileAt = (room, T, x, y) => room.tiles[Math.floor(y / T) * room.w + Math.floor(x / T)];
  for (const p of PORTS.side) {
    assert.equal(tileAt(side, 16, p.x, p.y - 1), 0, 'side port in air');
    assert.equal(tileAt(side, 16, p.x, p.y + 1), 1, 'side port on a solid floor');
    for (const dx of [-27, 27]) assert.equal(tileAt(side, 16, p.x + dx, p.y - 20), 0, 'side port posts in air');
  }
  for (const c of CACHES.side) { assert.equal(tileAt(side, 16, c.x, c.y - 1), 0); assert.equal(tileAt(side, 16, c.x, c.y + 1), 2, 'side cache on a platform'); }
  for (const s of [...PORTS.plan, ...CACHES.plan]) for (const [dx, dy] of [[0, 0], [-16, -16], [16, 16], [-16, 16], [16, -16]]) assert.equal(tileAt(plan, 8, s.x + dx, s.y + dy), 0, 'plan spot in free floor');
  const slab = ROOMS.demo_solid.boxes.find((b) => b.id === 'slab');
  for (const p of PORTS.solid) assert.ok(p.x - 20 > slab.x && p.x + 20 < slab.x + slab.w && p.z > slab.z && p.z < slab.z + slab.d, 'solid port on the slab');
  ok('ports and caches stand in free space on a floor');

  // Reach.
  assert.ok(nearSpot('side', { x: 572, y: 224 }, PORTS.side[0]));
  assert.ok(!nearSpot('side', { x: 540, y: 224 }, PORTS.side[0]));
  assert.ok(!nearSpot('side', { x: 572, y: 160 }, PORTS.side[0]), 'not from the platform above');
  assert.ok(nearSpot('plan', { x: 100, y: 140 }, PORTS.plan[0]) && !nearSpot('plan', { x: 130, y: 136 }, PORTS.plan[0]));
  assert.ok(nearSpot('solid', { x: 14, y: -12, z: 150 }, PORTS.solid[0]) && !nearSpot('solid', { x: 14, y: -12, z: 90 }, PORTS.solid[0]));
  assert.deepEqual(spotScreen('solid', { x: 14, y: 0, z: 150 }), { x: -136, y: 82 });
  assert.deepEqual(spotScreen('plan', { x: 5, y: 6 }), { x: 5, y: 6 });
  ok('port reach and screen position');

  // Shapes: palette colours only, one light each, and the locked look differs from the open look.
  const NAMED = new Set(['warm', 'cool', 'steel', 'bg', 'metal']);
  const hexes = (rec) => [...(Array.isArray(rec.ramp) ? rec.ramp : []), ...(rec.emissive ? [rec.emissive.color] : [])];
  for (const view of ['side', 'plan', 'solid']) for (const p of PORTS[view]) for (const state of ['open', 'locked']) {
    const out = [], lights = [];
    portShapes(view, p, state, 12, out, lights);
    assert.ok(out.length >= 6 && lights.length === 1, `${view} ${p.id} ${state}`);
    for (const rec of out) {
      assert.ok(Array.isArray(rec.ramp) || NAMED.has(rec.ramp), 'ramp ' + rec.ramp);
      for (const h of hexes(rec)) assert.ok(isInPalette('B1', h), `${h} is not in B1`);
      assert.ok(Number.isFinite(rec.x) && Number.isFinite(rec.y) && Number.isFinite(rec.z));
    }
    assert.ok(isInPalette('B1', lights[0].color));
    const a = [], b = []; portShapes(view, p, 'open', 12, a, []); portShapes(view, p, 'locked', 12, b, []);
    assert.notEqual(JSON.stringify(a), JSON.stringify(b));
    assert.ok(a.length > b.length, 'an open port has a scan line');
  }
  for (const view of ['side', 'plan']) for (const c of CACHES[view]) {
    const out = [], lights = [];
    cacheShapes(view, c, 0, out, lights);
    assert.ok(out.length >= 3 && lights.length === 1);
    for (const rec of out) for (const h of hexes(rec)) assert.ok(isInPalette('B1', h), `${h} is not in B1`);
    assert.ok(ABILITY_NAME[c.ability]);
  }
  ok('port and cache shapes use B1 colours; open and locked differ');
}

// Round 3 look pass (AUDIT L3, L6, L7, E6 views part). Added by the views owner.
// The three views are run here with a mock renderer that records what a frame submits.
{
  const { LOOK } = await import('../../public/hairline/engine/content/index.js');
  const { createSideView } = await import('../../public/hairline/engine/views/side.js');
  const { createPlanView } = await import('../../public/hairline/engine/views/plan.js');
  const { createSolidView } = await import('../../public/hairline/engine/views/solid.js');
  const { createRng } = await import('../../public/hairline/engine/core/index.js');

  for (const [name, ramp] of Object.entries(LOOK)) {
    assert.ok(ramp.length >= 3 && ramp.length <= 6, `LOOK.${name} has ${ramp.length} colours (the renderer takes 3 to 6)`);
    for (const h of ramp) assert.ok(isInPalette('B1', h), `LOOK.${name}: ${h} is not in B1`);
  }
  ok('LOOK ramps have 3 to 6 colours, all in B1');

  const NAMED = new Set(['shell', 'visor', 'antenna', 'bg', 'warm', 'cool', 'metal', 'copper', 'cyan', 'steel', 'teal']);
  const MASKS = new Set(['none', 'outline', 'noshadow', 'occluder', 'noglow']);
  function mount(make) {
    const calls = [];
    let frame = null, sdf = 'unset';
    const renderer = { setRoomSDF: (s) => { sdf = s; }, begin: (f) => { frame = f; calls.length = 0; }, drawShape: (a) => calls.push(a), end: () => {} };
    const input = createInput();
    const view = make();
    let extras = 0;
    view.init({ core: { input, rng: createRng(3) }, renderer });
    view.extras = (out, lights) => { extras++; assert.ok(Array.isArray(out) && Array.isArray(lights)); out.push({ type: 'circle', x: 0, y: 0, w: 2, palette: '#3fe0ff', z: 0 }); };
    view.enter(null);
    const draw = () => { view.draw(renderer, 1); return { batches: calls.slice(), frame, sdf, extras }; };
    const step = (nTicks, held = {}) => { for (let t = 0; t < nTicks; t++) { for (const a of ['left', 'right', 'up', 'down', 'jump', 'roll']) input.setAction(a, !!held[a]); input.poll(); view.update(1 / 60); } };
    return { view, draw, step };
  }

  for (const [id, make, minStatic] of [['side', createSideView, 300], ['plan', createPlanView, 250], ['solid', createSolidView, 150]]) {
    const m = mount(make);
    const a = m.draw();
    m.step(40, { right: true });
    const b = m.draw();
    // Static art: the same arrays and the same record objects go to the renderer on every frame (AUDIT E6).
    assert.ok(a.batches.length >= 3, `${id}: static and moving shapes go in separate batches`);
    const dynIdx = a.batches.findIndex((batch) => batch.some((r) => r.palette === '#3fe0ff' && r.w === 2 && r.z === 0));
    assert.ok(dynIdx >= 0, `${id}: the extras hook wrote into the frame`);
    let staticN = 0;
    for (let i = 0; i < a.batches.length; i++) {
      if (i === dynIdx) continue;
      assert.equal(a.batches[i], b.batches[i], `${id}: static batch ${i} is the same array on the next frame`);
      staticN += a.batches[i].length;
    }
    assert.ok(staticN >= minStatic, `${id}: ${staticN} static shapes, expected ${minStatic} or more`);
    assert.equal(staticN, m.view.staticCount(), `${id}: staticCount`);
    assert.equal(a.batches[dynIdx], b.batches[dynIdx], `${id}: the moving list is reused, not rebuilt`);
    assert.equal(a.frame, b.frame, `${id}: the frame object is reused`);
    assert.equal(a.frame.lights, b.frame.lights, `${id}: the light list is reused`);
    assert.ok(b.frame.lights.length <= 16, `${id}: ${b.frame.lights.length} lights (the limit is 16, the shell adds up to 2)`);
    assert.ok(b.frame.lights.length <= 14, `${id}: leaves room for the port and cache lights`);
    assert.equal(b.extras, 2, `${id}: view.extras runs once per frame`);
    assert.equal(typeof m.view.spawnAt, 'function'); assert.equal(typeof m.view.hero, 'function');
    // Every record is well formed and uses B1 colours only (the renderer throws on others in test mode).
    let heroParts = 0, outlined = 0;
    for (const batch of b.batches) for (const r of batch) {
      assert.ok(Number.isFinite(r.x) && Number.isFinite(r.y) && Number.isFinite(r.z), `${id}: bad position in ${JSON.stringify(r).slice(0, 120)}`);
      assert.ok(['capsule', 'rbox', 'ring', 'circle', 'poly'].includes(r.type));
      if (r.type === 'poly') assert.ok(r.pts.length >= 6 && r.pts.length <= 16, `${id}: a poly has ${r.pts.length / 2} points (3 to 8)`);
      if (Array.isArray(r.ramp)) { assert.ok(r.ramp.length >= 1 && r.ramp.length <= 6); for (const h of r.ramp) assert.ok(isInPalette('B1', h), `${id}: ${h}`); }
      else if (r.ramp != null) assert.ok(NAMED.has(r.ramp), `${id}: ramp ${r.ramp}`);
      else assert.ok(isInPalette('B1', r.palette), `${id}: palette ${r.palette}`);
      if (r.emissive) assert.ok(isInPalette('B1', r.emissive.color), `${id}: emissive ${r.emissive.color}`);
      if (r.step != null) assert.ok(r.step >= 0 && r.step <= 255, `${id}: step ${r.step}`);
      for (const k of (Array.isArray(r.mask) ? r.mask : [r.mask || 'none'])) assert.ok(MASKS.has(k), `${id}: mask ${k}`);
      const mk = Array.isArray(r.mask) ? r.mask : [r.mask];
      if (mk.includes('outline')) outlined++;
      // The hero: no lamp halo is drawn over it.
      if (typeof r.id === 'string' && mk.includes('outline') && Array.isArray(r.ramp) && r.ramp[0] === '#1a1220' && r.ramp.includes('#c9b79a')) { heroParts++; assert.ok(mk.includes('noglow'), `${id}: hero part ${r.id} has no noglow mask`); }
    }
    assert.ok(heroParts >= 8, `${id}: found ${heroParts} hero parts`);
    assert.ok(outlined >= 40, `${id}: ${outlined} outlined shapes`);
    for (const l of b.frame.lights) assert.ok(isInPalette('B1', l.color), `${id}: light ${l.id} colour ${l.color}`);
    ok(`${id}: static art is built once (${staticN} shapes), lists are reused, B1 colours only, hero has noglow, extras hook kept`);
  }

  // Side: three depth layers move by different amounts when the camera moves (parallax), in whole px.
  {
    const m = mount(createSideView);
    const a = m.draw().batches[0].map((r) => r.x);
    m.view.spawnAt(560, 224); m.step(120);
    assert.ok(m.view.camera.x > 100, 'the camera followed the hero');
    const recs = m.draw().batches[0];
    const shifts = new Set();
    recs.forEach((r, i) => { assert.ok(Number.isInteger(r.x - a[i]) || Math.abs((r.x - a[i]) % 1) < 1e-9, 'whole px'); shifts.add(Math.round(r.x - a[i])); });
    assert.ok(shifts.has(0), 'the back wall and the light shaft stay with the world');
    assert.ok(shifts.size >= 4, `far layers have their own parallax (${[...shifts].join(', ')})`);
    ok(`side: ${shifts.size} parallax speeds in the back layers, whole px`);
  }

  // Contact and drop shadows follow the hero and sit on the surface under it.
  {
    const s = mount(createSideView);
    s.step(20);
    const find = (d) => d.batches.flat().find((r) => r.palette === '#3a1d10' && r.h === 2 && r.z === 99);
    const g = find(s.draw());
    assert.ok(g, 'side: contact shadow on the ground');
    assert.equal(g.x, s.view.hero().x); assert.equal(g.y, s.view.hero().y + 1);
    const groundW = g.w;                 // the record is reused, so keep the number
    s.step(10, { jump: true });
    const air = find(s.draw());
    assert.ok(air && air.w < groundW, 'side: the shadow shrinks in a jump');
    assert.ok(air.y > s.view.hero().y + 8, 'side: the shadow stays on the floor');
    const p = mount(createPlanView); p.step(5);
    // Round 4: the plan view has no drawn shadow disc. The key light of the frame throws the shadows: its
    // direction is to the lower left (light from the upper right), and the hero casts from an occluder at its feet.
    const pd = p.draw();
    const key = pd.frame.key;
    assert.ok(key && Math.cos(key.dir) < -0.5 && Math.sin(key.dir) > 0.5, 'plan: the key light travels down and left');
    assert.ok(key.length > 0.3 && key.length <= 0.8 && key.maxLength <= 16, 'plan: short shadows, within the 16 samples of High');
    assert.ok(key.intensity > 0 && isInPalette('B1', key.color) && parseInt(key.color.slice(1, 3), 16) > parseInt(key.color.slice(5, 7), 16), 'plan: the key light is warm');
    assert.ok(!pd.batches.flat().some((r) => r.type === 'circle' && r.palette === '#0c1c26'), 'plan: no drawn shadow disc');
    const oc = pd.frame.occluders;
    assert.equal(oc.length, 1);
    assert.ok(oc[0].height >= 8 && oc[0].x === Math.round(p.view.hero().x) && Math.abs(oc[0].y - p.view.hero().y) <= 2 && oc[0].w <= 14, 'plan: the hero casts from a slab at its feet');
    p.step(30, { right: true });
    const oc2 = p.draw().frame.occluders;
    assert.equal(oc2, oc, 'plan: the occluder list is reused'); assert.equal(oc2[0].x, Math.round(p.view.hero().x), 'plan: the caster follows the hero');
    // Raised pieces carry a height for the key light, and the hero stands on its feet: no part is turned.
    const all = p.draw().batches.flat();
    assert.ok(all.filter((r) => r.height >= 20).length >= 20, 'plan: the frame and the blocks have a height');
    const heroRecs = all.filter((r) => typeof r.id === 'string' && Array.isArray(r.mask) && r.mask.includes('noglow'));
    assert.ok(heroRecs.length >= 14 && heroRecs.every((r) => r.rot === undefined && r.mask.includes('noshadow')), 'plan: hero parts are square to the grid and cast through the occluder only');
    assert.ok(heroRecs.every((r) => r.y <= p.view.hero().y + 2), 'plan: the figure stands up from its feet');
    // No point light touches the floor: no room lamp and no fill lamp. The only lights are the two small hero lamps.
    assert.ok(p.draw().frame.lights.every((l) => l.radius <= 16), 'plan: no lamp wide enough to draw a pool on the floor');
    const d = mount(createSolidView); d.step(5);
    const ds = d.draw().batches.flat().find((r) => r.type === 'poly' && r.pts.length === 12);
    const h = d.view.hero();
    assert.ok(ds, 'solid: drop shadow');
    assert.ok(Math.abs(ds.x - (h.x - h.z)) < 12 && ds.y >= Math.round((h.x + h.z) / 2), 'solid: the shadow is on the slab under the hero');
    d.view.spawnAt(0, -100, -70); d.step(40);
    const top = d.draw().batches.flat().find((r) => r.type === 'poly' && r.pts.length === 12);
    assert.ok(top && top.y < -70, 'solid: on the stack the shadow is on the cap, not on the slab');
    ok('hero shadows: side contact line, plan key light and feet occluder, solid diamond on the surface under the hero');
    // Round 4 integration: a hero that walks off the slab does not fall for ever. It comes back at the spawn point.
    const { FALL_LIMIT } = await import('../../public/hairline/engine/views/solid.js');
    const f = mount(createSolidView); f.step(5);
    const home = { ...f.view.hero() };
    f.view.spawnAt(400, -10, 400); f.step(4);
    assert.ok(!f.view.hero().ground, 'solid: no ground far off the slab');
    let maxY = -1e9; for (let i = 0; i < 300; i++) { f.step(1); maxY = Math.max(maxY, f.view.hero().y); }
    const back = f.view.hero();
    assert.ok(maxY > 100 && maxY <= FALL_LIMIT + 40, 'solid: the fall ends near the limit: ' + maxY);
    assert.ok(back.ground && Math.abs(back.x - home.x) < 1 && Math.abs(back.z - home.z) < 1, 'solid: back on the slab at the spawn point: ' + JSON.stringify(back));
    ok('solid: a hero that falls off the slab is printed again at the spawn point');
  }
}
// Round 4, solid view: warm slab, a camera that keeps the stack and the hero in the frame, flat light
// (key light and one pool, no round point light), wide channels. Added by the solid view owner.
{
  const { LOOK } = await import('../../public/hairline/engine/content/index.js');
  const { createSolidView, solidCamera, SOLID_KEY } = await import('../../public/hairline/engine/views/solid.js');
  const { createRng } = await import('../../public/hairline/engine/core/index.js');
  const { rampTo8 } = await import('../../public/hairline/engine/render/palette.js');
  const lum = (h) => parseInt(h.slice(1, 3), 16) * 0.299 + parseInt(h.slice(3, 5), 16) * 0.587 + parseInt(h.slice(5, 7), 16) * 0.114;
  const warm = (h) => parseInt(h.slice(1, 3), 16) > parseInt(h.slice(5, 7), 16);

  // The brass ramp: 8 steps that never get darker, warm from the base step up, cool below it.
  const b8 = rampTo8(LOOK.brass);
  for (let i = 1; i < 8; i++) assert.ok(lum(b8[i]) >= lum(b8[i - 1]), `brass step ${i} is darker than step ${i - 1}`);
  assert.ok(warm(b8[4]) && warm(b8[5]) && warm(b8[7]) && !warm(b8[3]) && !warm(b8[1]), 'brass: warm light, cool shade');
  ok('LOOK.brass: 8 steps dark to light, warm from the base step, cool in shade');

  // Camera. The stack top is at screen y -151 and the stack spans screen x -15 to 155 (cap overhang and base).
  const STACK = { top: -151, left: -15, right: 155 };
  const sp = ROOMS.demo_solid.entities[0].args.px;
  const feet = (x, y, z) => [x - z, (x + z) / 2 + y];
  const c0 = solidCamera(...feet(sp[0], 0, sp[2]));
  assert.ok(STACK.top - c0.y >= 12, `spawn: the stack top is ${STACK.top - c0.y} px under the top edge`);
  assert.ok(STACK.left - c0.x >= 0 && STACK.right - c0.x <= 480, 'spawn: the stack is inside the frame from left to right');
  const hs = feet(sp[0], 0, sp[2]);
  assert.ok(hs[0] - c0.x > 60 && hs[0] - c0.x < 200 && hs[1] - c0.y > 150 && hs[1] - c0.y < 240, `spawn: the hero stands at the lower left (${hs[0] - c0.x}, ${hs[1] - c0.y})`);
  let whole = 0, all = 0;
  for (let z = -208; z <= 208; z += 8) for (let x = -38; x <= 38; x += 19) for (const y of [0, -78]) {
    if (y === -78 && (x < -32 || x > 32 || z < -102 || z > -38)) continue;      // on the stack only where it is
    const f = feet(x, y, z), c = solidCamera(f[0], f[1]);
    const fx = f[0] - c.x, fy = f[1] - c.y;
    // The whole hero is in the frame: 12 px to each side of the feet, 41 px up, the shadow 5 px down.
    assert.ok(fx - 12 >= 0 && fx + 12 <= 480 && fy - 41 >= 0 && fy + 5 <= 270, `hero out of frame at ${x},${y},${z}: ${fx},${fy}`);
    all++;
    if (STACK.top - c.y >= 0 && STACK.left - c.x >= 0 && STACK.right - c.x <= 480) whole++;
    // Up to z 150 (the port) nothing of the stack is cut.
    if (z <= 150) assert.ok(STACK.top - c.y >= 0, `stack top cut with the hero at ${x},${y},${z}`);
  }
  assert.ok(whole / all > 0.85, `the whole stack is in the frame for ${whole} of ${all} hero places`);
  ok(`solid camera: hero always in the frame, the whole stack in the frame for ${whole} of ${all} places (all up to the port)`);

  // What a frame submits.
  const calls = [];
  let frame = null;
  const renderer = { setRoomSDF() {}, begin: (f) => { frame = f; calls.length = 0; }, drawShape: (a) => calls.push(a), end() {} };
  const input = createInput();
  const view = createSolidView();
  view.init({ core: { input, rng: createRng(3) }, renderer });
  view.enter(null);
  const step = (n, held = {}) => { for (let t = 0; t < n; t++) { for (const a of ['left', 'right', 'up', 'down', 'jump', 'roll']) input.setAction(a, !!held[a]); input.poll(); view.update(1 / 60); } };
  const draw = () => { view.draw(renderer, 1); return calls.flat(); };
  step(5);
  let recs = draw();
  assert.deepEqual([Math.round(view.camera.x), Math.round(view.camera.y)], [c0.x, c0.y], 'the view uses solidCamera');

  // Key light: it travels down the slab toward the camera (screen: left and down), warm, and ambient plus key is level 1.
  assert.equal(frame.key, SOLID_KEY);
  assert.ok(Math.cos(SOLID_KEY.dir) < -0.8 && Math.sin(SOLID_KEY.dir) > 0.3, 'solid: the key light travels along the slab');
  assert.ok(warm(SOLID_KEY.color) && isInPalette('B1', SOLID_KEY.color) && SOLID_KEY.steps === 2);
  const kc = [1, 3, 5].map((i) => parseInt(SOLID_KEY.color.slice(i, i + 2), 16) / 255);
  const dz = 1 / SOLID_KEY.length, face = (dz / Math.hypot(1, dz) + 0.25) / 1.25;      // a level face, as the light pass does
  const level = frame.ambient[0] * 0.299 + frame.ambient[1] * 0.587 + frame.ambient[2] * 0.114 + (kc[0] * 0.299 + kc[1] * 0.587 + kc[2] * 0.114) * SOLID_KEY.intensity * face;
  assert.ok(Math.abs(level - 1) < 0.08, `solid: a level face is lit at ${level.toFixed(3)} (1 shows the authored ramp step; a step is 0.29 wide)`);
  // Casters: the stack footprint (a diamond on the screen, the full height) and the hero's feet.
  const [so, ho] = frame.occluders;
  assert.equal(frame.occluders.length, 2);
  assert.ok(so.type === 'poly' && so.height === 63 && so.pts.length === 8 && Math.abs(so.x - 70) <= 1 && Math.abs(so.y + 35) <= 1, 'solid: the stack casts from its footprint');
  const h0 = view.hero();
  assert.ok(ho.height >= 20 && ho.x === Math.round(h0.x - h0.z) && ho.y === Math.round((h0.x + h0.z) / 2), 'solid: the hero casts from its feet');
  // No round pool: no point light wider than the hero's own lamps. One pool light with an ellipse 2 : 1.
  const pools = frame.lights.filter((l) => l.kind === 'cone');
  assert.ok(frame.lights.filter((l) => l.kind !== 'cone').every((l) => l.radius <= 20), 'solid: no point light wide enough to draw a round pool');
  assert.ok(pools.length >= 1 && pools.every((l) => l.pool && Math.abs(l.pool.radius - 2 * l.pool.depth) < 1e-9 && l.length <= 1 && l.light === 0 && isInPalette('B1', l.pool.color)), 'solid: pool lights are ellipses with no beam');
  // The slab: brass, not steel. Its top and its rim are warm at light level 1.
  const slab = recs.filter((r) => r.z === -1900 && r.type === 'poly');
  assert.ok(slab.length >= 30 && slab.every((r) => r.ramp === LOOK.brass || r.ramp === LOOK.well), 'solid: the slab is brass with teal wells');
  const stepHex = (r) => rampTo8(r.ramp)[Math.floor(r.step / 32)];
  assert.equal(stepHex(slab[0]), '#c9b79a', 'slab rim'); assert.equal(stepHex(slab[1]), '#6e5f52', 'slab top');
  // Channels: each lamp strip is 3 px wide, so the light pass gives it its full flat halo. A dark groove lies under it.
  const lamps = recs.filter((r) => r.z === -1896 && r.emissive);
  assert.ok(lamps.length >= 12, `solid: ${lamps.length} channel pieces`);
  for (const r of lamps) { const ys = r.pts.filter((_, i) => i % 2 === 1); assert.equal(r.pts[5] - r.pts[3], 3, 'a channel is 3 px wide'); assert.ok(r.emissive.k >= 0.8 && ys.length === 4); }
  assert.equal(recs.filter((r) => r.z === -1897 && r.ramp === LOOK.brass && r.pts[5] - r.pts[3] === 5).length, lamps.length, 'solid: a groove under each channel');
  // The stack and the hero neither take nor throw a key shadow from their own pixels.
  const has = (r, k) => (Array.isArray(r.mask) ? r.mask : [r.mask]).includes(k);
  assert.ok(recs.filter((r) => r.height > 0).every((r) => has(r, 'noshadow')), 'solid: raised pieces are noshadow (the occluders cast)');
  const hero = recs.filter((r) => typeof r.id === 'string');
  assert.ok(hero.length >= 25 && hero.every((r) => has(r, 'noshadow') && has(r, 'noglow')), 'solid: hero parts are noshadow and noglow');
  // Contact shadow: kept, on the surface under the feet, and it does not take the key shadow twice.
  const ds = recs.find((r) => r.type === 'poly' && r.pts.length === 12);
  assert.ok(ds && has(ds, 'noshadow') && stepHex(ds) === '#2a3238' && Math.abs(ds.x - ho.x) <= 2 && Math.abs(ds.y - ho.y) <= 2, 'solid: contact shadow under the feet');
  ok('solid frame: key light and two casters, one pool ellipse, no round point light, brass slab, 3 px channels in grooves, contact shadow');

  // Limbs: both arms and both legs are drawn, clear of the torso, in a tone that is not the torso's.
  const part = (id) => hero.find((r) => r.id === id);
  const torso = part('torso');
  for (const s of ['L', 'R']) {
    const arm = part('arm' + s), thigh = part('thigh' + s), sole = part('sole' + s);
    assert.ok(arm && thigh && sole && part('fore' + s) && part('hand' + s) && part('shin' + s), 'solid: limb parts of side ' + s);
    assert.ok(Math.abs(arm.x - torso.x) - arm.w / 2 - torso.w / 2 >= 0.99, `solid: arm ${s} stands 1 px clear of the torso`);
    assert.notDeepEqual(arm.ramp, torso.ramp); assert.notDeepEqual(thigh.ramp, torso.ramp); assert.notDeepEqual(sole.ramp, thigh.ramp);
  }
  assert.ok(Math.abs(part('thighL').x - part('thighR').x) - part('thighL').w >= 2, 'solid: a gap of 2 px or more between the legs');
  // A walk toward the camera: the feet take turns, 1 px or more apart in height, and the turn is small.
  const base = part('soleL').y;
  assert.ok(Math.abs(part('soleR').y - base) < 0.5, 'idle: both feet on the ground');
  let maxGap = 0, sawL = false, sawR = false, armMove = 0;
  step(12, { down: true });
  for (let t = 0; t < 30; t++) {
    step(1, { down: true }); recs = draw();
    const l = recs.find((r) => r.id === 'soleL'), r = recs.find((r) => r.id === 'soleR'), a = recs.find((r) => r.id === 'handL'), b = recs.find((r) => r.id === 'handR');
    maxGap = Math.max(maxGap, Math.abs(l.y - r.y)); if (l.y < r.y - 0.9) sawL = true; if (r.y < l.y - 0.9) sawR = true;
    armMove = Math.max(armMove, Math.abs(a.y - b.y));
    const head = recs.find((r) => r.id === 'head'), tr = recs.find((r) => r.id === 'torso');
    for (const s of ['L', 'R']) { const arm = recs.find((r) => r.id === 'arm' + s); assert.ok(Math.abs(arm.x - tr.x) + arm.w / 2 > tr.w / 2 + 1, `walk: arm ${s} shows beside the torso`); }
    assert.ok(head.w <= 29, 'walk: the turn is small');
  }
  assert.ok(maxGap >= 1 && sawL && sawR, `walk: the feet take turns (gap ${maxGap} px)`);
  assert.ok(armMove >= 1, `walk: the arms swing (${armMove} px)`);
  ok(`solid hero: two arms clear of the torso, two legs with a gap, dark feet; in a walk the feet take turns (${maxGap} px) and the arms swing (${armMove} px)`);
}
console.log(`views.test: ${n} passed`);
