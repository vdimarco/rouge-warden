// Tools: room validator (hairline.room/1). Run: node qa/hairline/tools.room.test.mjs
import assert from 'node:assert/strict';
import { validateRoom } from '../../games/hairline/tools/lib/room-validate.js';
import { parseRoom } from '../../public/hairline/engine/phys/index.js';

let n = 0;
const t = (name, fn) => { fn(); n++; console.log('ok', name); };
const LEG = { '.': 'empty', '#': 'solid', '=': 'oneway', '/': 'slope_r', '\\': 'slope_l', '^': 'hazard', '~': 'liquid' };

const room = () => ({
  schema: 'hairline.room/1', id: 'b1_r01', view: 'side', biome: 'B1', size: [8, 5], tileSize: 16,
  tiles: ['########', '#......#', '........', '#......#', '########'], legend: LEG,
  entities: [{ type: 'spawn', id: 's', x: 2, y: 3, args: {} }, { type: 'enemy', id: 'e1', x: 5, y: 3, args: {} }],
  lights: [{ x: 4, y: 1, z: 0, color: '#ffd08a', radius: 80, intensity: 1, shadow: true, kind: 'point' }],
  doors: [{ id: 'd0', edge: 'left', at: 2, to: null, requires: null }, { id: 'd1', edge: 'right', at: 2, to: 'b1_r02:d0', requires: null }],
  variants: [], graph: { enter: ['d0'], exit: ['d1'], links: [['d0', 'd1', 'walk']] },
});
const codes = (r) => r.errors.map((e) => e.code);

t('a good room passes, and the engine parser agrees', () => {
  const r = room();
  const res = validateRoom(r);
  assert.deepEqual(res.errors, [], JSON.stringify(res.errors));
  assert.doesNotThrow(() => parseRoom(r));
});

t('door off the edge is marked and the door id is named', () => {
  const r = room();
  r.doors[1] = { id: 'dX', edge: 'right', at: 2, x: 4, y: 2, to: null, requires: null };
  r.graph.exit = ['dX']; r.graph.links = [['d0', 'dX', 'walk']];
  const res = validateRoom(r);
  const e = res.errors.find((x) => x.code === 'door_off_edge');
  assert.ok(e, JSON.stringify(res.errors));
  assert.equal(e.door, 'dX');
  assert.match(e.msg, /dX/);
  assert.equal(e.x, 4);
});

t('door position outside the room, bad edge, duplicate id, solid door tile', () => {
  const r = room();
  r.doors.push({ id: 'd0', edge: 'left', at: 2 });          // duplicate
  r.doors.push({ id: 'dq', edge: 'bottom', at: 99 });        // outside
  r.doors.push({ id: 'dz', edge: 'middle', at: 0 });         // bad edge
  r.doors.push({ id: 'dw', edge: 'left', at: 0 });           // row 0 col 0 is solid
  const res = validateRoom(r);
  for (const [code, door] of [['door_dup', 'd0'], ['door_at', 'dq'], ['door_edge', 'dz'], ['door_blocked', 'dw']]) {
    const e = res.errors.find((x) => x.code === code && x.door === door);
    assert.ok(e && e.door === door, code + ' ' + JSON.stringify(res.errors));
  }
});

t('tiles: row count, row length, unknown char, unknown legend kind', () => {
  const r = room(); r.tiles = r.tiles.slice(0, 4);
  assert.ok(codes(validateRoom(r)).includes('tiles_rows'));
  const r2 = room(); r2.tiles[1] = '#...#';
  assert.ok(codes(validateRoom(r2)).includes('tiles_row'));
  const r3 = room(); r3.tiles[1] = '#..Q...#';
  const e = validateRoom(r3).errors.find((x) => x.code === 'tile_char');
  assert.ok(e && e.x === 3 && e.y === 1);
  const r4 = room(); r4.legend = { ...LEG, Q: 'lava' };
  assert.ok(codes(validateRoom(r4)).includes('legend'));
});

t('entities: outside, in solid, duplicate id, bad type', () => {
  const r = room();
  r.entities.push({ type: 'enemy', id: 'e2', x: 20, y: 1 });
  r.entities.push({ type: 'pickup', id: 'p', x: 0, y: 0 });
  r.entities.push({ type: 'enemy', id: 'e1', x: 3, y: 3 });
  r.entities.push({ type: 'ghost', id: 'g', x: 3, y: 3 });
  const c = codes(validateRoom(r));
  for (const k of ['entity_outside', 'entity_in_solid', 'entity_dup', 'entity_type']) assert.ok(c.includes(k), k);
});

t('graph names the missing door', () => {
  const r = room();
  r.graph.exit = ['dNope'];
  r.graph.links.push(['d0', 'dGone', 'walk']);
  const res = validateRoom(r);
  assert.ok(res.errors.some((e) => e.code === 'graph_door' && e.door === 'dNope'));
  assert.ok(res.errors.some((e) => e.code === 'graph_link_door' && e.door === 'dGone'));
});

t('lights: radius, colour, count', () => {
  const r = room();
  r.lights = [{ x: 1, y: 1, color: 'red', radius: 0 }];
  const c = codes(validateRoom(r));
  assert.ok(c.includes('light_radius') && c.includes('light_color'));
  const r2 = room(); r2.lights = Array.from({ length: 17 }, () => ({ x: 1, y: 1, color: '#ffffff', radius: 10 }));
  assert.ok(codes(validateRoom(r2)).includes('lights_max'));
});

t('plan view warns on a 1 tile corridor', () => {
  const r = { schema: 'hairline.room/1', id: 'p1', view: 'plan', size: [7, 5], tileSize: 8, legend: LEG, entities: [], doors: [], graph: { enter: [], exit: [], links: [] },
    tiles: ['#######', '#.#...#', '#.#...#', '#.....#', '#######'] };
  const res = validateRoom(r);
  assert.ok(res.warnings.some((w) => w.code === 'plan_corridor'), JSON.stringify(res.warnings));
  assert.equal(res.ok, true);
});

t('schema errors stop early and do not throw', () => {
  assert.equal(validateRoom(null).ok, false);
  assert.equal(validateRoom({}).ok, false);
  assert.equal(validateRoom({ schema: 'hairline.room/1', id: 'x', view: 'side', size: [0, 3] }).ok, false);
});

console.log(`${n} passed`);
