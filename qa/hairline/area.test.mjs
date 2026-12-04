// AUDIT A8 (round 7): the side area, the guardians, the print keys and the locked ports. Run: node qa/hairline/area.test.mjs
// Checks: the three side rooms and their hatches link both ways and stand on free deck; each room's foes stand in free
// space; a guardian has GUARDIAN.hp times the health, sheds its adds once at half health and drops its key on the
// floor; every key opens a port that is gated by the key's ability; a locked port draws a look down in B1 colours only;
// each side room has its own background set in B1 and shared colours, a lamp and a lit centre piece of its own.
import assert from 'node:assert/strict';
import { ROOMS, ROOM_OF_VIEW, SIDE_AREA } from '../../public/hairline/engine/content/rooms.js';
import { PORTS, DOORS, KEYS, LOOK_DOWN, lookDownShapes, doorShapes, portShapes } from '../../public/hairline/engine/views/common.js';
import { createGame, GUARDIAN, ENEMIES } from '../../public/hairline/engine/game/index.js';
import { isInPalette } from '../../public/hairline/engine/core/index.js';
import { FOES } from '../../public/hairline/engine/views/game.js';
import { GUARDIAN_SCALE } from '../../public/hairline/engine/views/actors.js';
import { createSideView, SETS, FAR, WALL } from '../../public/hairline/engine/views/side.js';
import { createInput, createRng, PALETTES } from '../../public/hairline/engine/core/index.js';

let n = 0;
const t = (name, fn) => { fn(); n++; console.log('ok', name); };
const tile = (room, x, y) => room.tiles[Math.floor(y / room.tileSize)][Math.floor(x / room.tileSize)];

t('the side area: three side rooms in walking order, the last is demo_side, each has a name', () => {
  assert.deepEqual([...SIDE_AREA], ['side_a', 'side_b', 'side_t', 'demo_side']);
  assert.equal(SIDE_AREA[SIDE_AREA.length - 1], ROOM_OF_VIEW.side);
  for (const id of SIDE_AREA) { assert.equal(ROOMS[id].view, 'side'); assert.ok(ROOMS[id].name && ROOMS[id].name.length > 3, id); }
  assert.equal(new Set(SIDE_AREA.map((id) => ROOMS[id].name)).size, SIDE_AREA.length);
});

t('hatches: each link has one end in each of two rooms next to each other, on free deck', () => {
  const ends = {};
  for (const [room, list] of Object.entries(DOORS)) for (const d of list) {
    (ends[d.id] ||= []).push(room);
    assert.equal(ROOMS[d.to].view, 'side');
    assert.equal(tile(ROOMS[room], d.x, d.y - 1), '.', `${room} ${d.id}: free over the deck`);
    // Round 13: the high hatch of the Parallax Hall stands on a one-way gallery.
    assert.ok(tile(ROOMS[room], d.x, d.y + 1) === '#' || (ROOMS[room].turn && tile(ROOMS[room], d.x, d.y + 1) === '='), `${room} ${d.id}: on the deck`);
  }
  for (const [id, rooms] of Object.entries(ends)) {
    assert.equal(rooms.length, 2, id);
    const [a, b] = rooms.map((r) => SIDE_AREA.indexOf(r));
    assert.equal(Math.abs(a - b), 1, id + ': the rooms are neighbours');
    for (const r of rooms) assert.equal(DOORS[r].find((d) => d.id === id).to, rooms.find((x) => x !== r));
  }
  // The walk goes from the first room to the last.
  for (let i = 0; i + 1 < SIDE_AREA.length; i++) assert.ok(DOORS[SIDE_AREA[i]].some((d) => d.to === SIDE_AREA[i + 1]));
});

t('foes: every side room has foes in free space; one guardian per key room; side ports only in the last room', () => {
  for (const id of SIDE_AREA) {
    if (ROOMS[id].turn) { assert.ok(!FOES[id], id + ': a turn room is a puzzle, with no foes'); continue; }   // round 13
    assert.ok(FOES[id] && FOES[id].enemies.length >= 3, id);
    for (const e of FOES[id].enemies) assert.ok('.='.includes(tile(ROOMS[id], e.x, e.y)), `${id} ${e.type} at ${e.x},${e.y}`);
  }
  for (const [room, k] of Object.entries(KEYS)) {
    const foes = FOES[room] || FOES[ROOMS[room].view];
    const g = foes.enemies.filter((e) => e.guardian);
    assert.equal(g.length, 1, room);
    assert.equal(g[0].guardian.key, room);
    assert.ok(ENEMIES[g[0].type] && ENEMIES[g[0].guardian.adds], room);
    // The key opens a port of the same view that needs the key's ability.
    const port = PORTS[ROOMS[room].view].find((p) => p.id === k.port);
    assert.ok(port && port.dir === 'down' && port.needs === k.ability, room);
  }
});

t('guardian: GUARDIAN.hp times the health, sheds its adds once at half, drops the key on the floor', () => {
  for (const view of ['side', 'plan']) {
    const room = view === 'side' ? ROOMS.demo_side : ROOMS.demo_plan;
    const spec = view === 'side' ? FOES.demo_side.enemies[0] : FOES.plan.enemies[0];
    const g = createGame({ seed: 3, view, room, spawn: view === 'side' ? { x: 88, y: 224 } : { x: 120, y: 136 }, enemies: [spec] });
    const e = g.guardian;
    assert.ok(e && e.guardian, view);
    assert.equal(e.hpMax, ENEMIES[spec.type].hp * GUARDIAN.hp);
    assert.equal(e.r, ENEMIES[spec.type].r * GUARDIAN.scale, 'the body is as large as the drawing');
    assert.equal(GUARDIAN_SCALE, GUARDIAN.scale);
    const foes = () => g.entities.filter((x) => x.kind === 'enemy' && x.alive && x.state !== 'death');
    assert.equal(foes().length, 1);
    let shed = 0, key = null;
    for (let i = 0; i < 90; i++) g.step({});           // out of the spawn state
    for (let i = 0; i < 400 && e.alive && e.state !== 'death'; i++) {
      g.damage(e, 'hero_light1', 9, e.x - 10, e.y);
      // A blow from outside a step leaves its events in g.events until the next step.
      for (const ev of g.events) { if (ev.type === 'guardian:shed') shed++; if (ev.type === 'key') key = { x: ev.x, y: ev.y, kind: ev.kind }; }
      for (let k = 0; k < 2; k++) for (const ev of g.step({})) { if (ev.type === 'guardian:shed') shed++; if (ev.type === 'key') key = { x: ev.x, y: ev.y, kind: ev.kind }; }
      if (shed === 1 && e.hp > e.hpMax * GUARDIAN.shed) assert.fail('shed before half health');
    }
    assert.equal(shed, 1, view + ': one shed');
    assert.ok(key, view + ': a key event');
    assert.equal(key.kind, spec.guardian.key);
    assert.equal(g.guardian, null);
    if (view === 'side') {
      assert.equal(tile(room, key.x, key.y - 1), '.', 'the key lies over the floor');
      assert.notEqual(tile(room, key.x, key.y + 1), '.', 'the key lies on the floor');
    }
  }
});

t('a locked port draws a look down; an open port does not; hatches and look downs use B1 colours only', () => {
  const hexes = (list) => list.flatMap((r) => [r.palette, ...(Array.isArray(r.ramp) ? r.ramp : [])]).filter(Boolean);
  for (const view of ['side', 'plan']) {
    const port = PORTS[view].find((p) => p.dir === 'down');
    const out = [];
    lookDownShapes(view, port, 17, out);
    assert.ok(out.length >= 4, view);
    for (const h of hexes(out)) assert.ok(isInPalette('B1', h), view + ' ' + h);
    // The carrier in the window moves.
    const a = [], b = [];
    lookDownShapes(view, port, 0, a); lookDownShapes(view, port, 9, b);
    assert.notDeepEqual(a.at(-1).x, b.at(-1).x, view + ': the carrier runs');
    const open = [], lights = [];
    portShapes(view, port, 'open', 0, open, lights);
    assert.equal(open.filter((r) => r.lookDown).length, 0);
  }
  // The side window sits over the port, clear of the room's tiles at its centre.
  const p = PORTS.side[0];
  assert.equal(tile(ROOMS.demo_side, p.x, p.y - LOOK_DOWN.side.dy), '.');
  const out = [], lights = [];
  doorShapes(DOORS.side_b[1], 3, out, lights);
  for (const h of hexes(out)) assert.ok(isInPalette('B1', h), 'door ' + h);
  assert.equal(lights.length, 1);
});

t('each side room has its own background: its own set, its own pieces, B1 and shared colours, the same wall', () => {
  const calls = [];
  const renderer = { setRoomSDF: () => {}, begin: () => { calls.length = 0; }, drawShape: (a) => calls.push(a), end: () => {} };
  const view = createSideView();
  view.init({ core: { input: createInput(), rng: createRng(3) }, renderer });
  view.enter(null);
  const sign = {};
  for (const id of SIDE_AREA) {
    assert.ok(SETS[id], id + ': a set');
    view.setRoom(id);
    view.draw(renderer, 1);
    const back = calls[0];
    const hexes = back.flatMap((r) => [r.palette, ...(Array.isArray(r.ramp) ? r.ramp : []), r.emissive && r.emissive.color]).filter(Boolean);
    for (const h of hexes) assert.ok(PALETTES.B1.includes(h) || PALETTES.SHARED.includes(h), `${id}: ${h}`);
    // The wall is the same step in every room, so the area reads as one place.
    assert.ok(back.some((r) => r.palette === WALL[1] && r.w > ROOMS[id].size[0] * 16 - 40), id + ': the wall');
    const far = back.filter((r) => r._f === 0.45), mid = back.filter((r) => r._f === 0.7), traces = back.filter((r) => r._f === 0.3);
    assert.ok(far.length >= 40 && mid.length >= 20 && traces.length >= 10, `${id}: ${traces.length} trace, ${far.length} far, ${mid.length} mid`);
    assert.ok(far.filter((r) => !r.emissive).every((r) => Object.values(FAR).includes(r.palette) || r.palette === '#1596b8'), id + ': far layer in the far colours');
    sign[id] = far.map((r) => `${r._bx | 0},${r.y | 0},${r.w | 0}`).sort().join(';');
  }
  // Different far layers. Each room has a lamp over a lit centre piece of its own (round 8, anchor.jpg).
  assert.equal(new Set(Object.values(sign)).size, SIDE_AREA.length, 'each room has its own far layer');
  // Round 13: the Parallax Hall has no lamp and no centre piece. Its platforms are the picture.
  assert.deepEqual(SIDE_AREA.map((id) => SETS[id].centre), ['chuck', 'prober', '', 'stage']);
  for (const id of SIDE_AREA) {
    if (ROOMS[id].turn) continue;
    const cone = ROOMS[id].lights.find((l) => l.kind === 'cone');
    assert.ok(cone && cone.x === 320, id + ': a lamp over the centre piece');
    view.setRoom(id);
    view.draw(renderer, 1);
    const level = calls[1];
    const tag = { chuck: 'wafer', prober: 'needle', stage: 'inner' }[SETS[id].centre];
    assert.ok(level.some((r) => r.stage === tag), `${id}: the ${SETS[id].centre} is drawn`);
    // The beam is a clear shaft: no platform crosses it above the centre piece.
    const tan = Math.tan(cone.cone / 2);
    for (let y = 0; y < ROOMS[id].tiles.length; y++) for (let x = 0; x < ROOMS[id].tiles[y].length; x++) {
      if (ROOMS[id].tiles[y][x] !== '=') continue;
      const py = y * 16, half = (cone.near || 0) + Math.max(0, py - cone.y) * tan;
      assert.ok(x * 16 + 16 <= cone.x - half || x * 16 >= cone.x + half || py > cone.y + cone.length, `${id}: platform tile ${x},${y} in the beam`);
    }
  }
  assert.ok(SETS.side_a.extra.some((x) => x[0] === 'cassette'), 'SCRIBE LINE: wafer cassettes');
  assert.ok(SETS.side_b.tanks.length >= 2, 'TEST KEYS: copper tanks');
});

console.log(n + ' area tests passed');
