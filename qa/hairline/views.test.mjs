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
    const ps = p.draw().batches.flat().find((r) => r.type === 'circle' && r.palette === '#0c1c26');
    assert.ok(ps && ps.x < p.view.hero().x && ps.y > p.view.hero().y, 'plan: the drop shadow is down and left of the hero (lamp at the upper right)');
    const d = mount(createSolidView); d.step(5);
    const ds = d.draw().batches.flat().find((r) => r.type === 'poly' && r.pts.length === 12);
    const h = d.view.hero();
    assert.ok(ds, 'solid: drop shadow');
    assert.ok(Math.abs(ds.x - (h.x - h.z)) < 12 && ds.y >= Math.round((h.x + h.z) / 2), 'solid: the shadow is on the slab under the hero');
    d.view.spawnAt(0, -100, -70); d.step(40);
    const top = d.draw().batches.flat().find((r) => r.type === 'poly' && r.pts.length === 12);
    assert.ok(top && top.y < -70, 'solid: on the stack the shadow is on the cap, not on the slab');
    ok('hero shadows: side contact line, plan disc, solid diamond on the surface under the hero');
  }
}
console.log(`views.test: ${n} passed`);
