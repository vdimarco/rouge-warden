// Content and view logic without a browser. Run: node qa/hairline/views.test.mjs
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createInput } from '../../public/hairline/engine/core/index.js';
import { ROOMS, ROOM_OF_VIEW } from '../../public/hairline/engine/content/index.js';
import { parseRoom, createTileWorld, createSideController, createPlanController, createSolidWorld, createSolidController, hashState } from '../../public/hairline/engine/phys/index.js';
import { buildRoomSDF, sampleSDF } from '../../public/hairline/engine/light/index.js';
import { RIG_IDS, loadBuiltinRig } from '../../public/hairline/engine/anim/index.js';
import { mergeRects, rowRuns } from '../../public/hairline/engine/views/common.js';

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
console.log(`views.test: ${n} passed`);
