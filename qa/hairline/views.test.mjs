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
console.log(`views.test: ${n} passed`);
