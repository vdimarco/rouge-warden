// Tools: level validator (reachability, key behind lock, softlock, golden seed). Run: node qa/hairline/tools.level.test.mjs
import assert from 'node:assert/strict';
import { validateLevel, checkGolden, levelHash, closure, buildGraph } from '../../games/hairline/tools/lib/level.js';

let n = 0;
const t = (name, fn) => { fn(); n++; console.log('ok', name); };

// A small room: doors [{id, to, requires}], links [[a,b,kind]], entities.
function mk(id, doors, links = [], entities = []) {
  return {
    schema: 'hairline.room/1', id, view: 'side', biome: 'B1', size: [6, 4], tileSize: 16,
    tiles: ['######', '......', '......', '######'], legend: { '.': 'empty', '#': 'solid' },
    doors: doors.map((d, i) => ({ edge: d.edge || (i % 2 ? 'right' : 'left'), at: 1, to: null, requires: null, ...d })),
    entities, lights: [], variants: [], graph: { enter: [], exit: [], links },
  };
}
const pick = (id, g, at) => ({ type: 'pickup', id, x: 2, y: 1, args: { grants: g, ...(at ? { at } : {}) } });
const errs = (r) => r.errors.map((e) => e.code);

// start r1 -> r2 (pickup shrink_1) -> r3 (door needs shrink_1) -> goal r4 ; two gates for shrink_1.
function goodLevel() {
  return {
    schema: 'hairline.level/1', id: 'L', start: 'r1:d0', goal: 'r4',
    rooms: [
      mk('r1', [{ id: 'd0' }, { id: 'd1', to: 'r2:d0' }], [['d0', 'd1', 'walk']]),
      mk('r2', [{ id: 'd0', to: 'r1:d1' }, { id: 'd1', to: 'r3:d0', requires: 'shrink_1' }, { id: 'd2', to: 'r5:d0', requires: 'shrink_1' }], [['d0', 'd1', 'walk'], ['d0', 'd2', 'walk']], [pick('chip', 'shrink_1')]),
      mk('r3', [{ id: 'd0', to: 'r2:d1' }, { id: 'd1', to: 'r4:d0' }], [['d0', 'd1', 'walk']]),
      mk('r4', [{ id: 'd0', to: 'r3:d1' }], []),
      mk('r5', [{ id: 'd0', to: 'r2:d2' }], []),
    ],
  };
}

t('a solvable level passes and collects the ability', () => {
  const res = validateLevel(goodLevel());
  assert.deepEqual(res.errors, [], JSON.stringify(res.errors));
  assert.ok(res.abilities.includes('shrink_1'));
  assert.ok(res.reached.includes('r4'));
  assert.equal(res.warnings.filter((w) => w.code === 'ability_few_gates').length, 0);
});

t('fixed point needs two rounds', () => {
  const g = buildGraph(goodLevel());
  const fp = closure(g, 'r1:d0', ['walk']);
  assert.equal(fp.stages.length, 2);
  assert.ok(fp.reached.has('r4:d0'));
});

t('key behind its own lock fails and names the room and the door', () => {
  const L = goodLevel();
  // shrink_1 moves into r5, which is behind port P1 of r2 that needs shrink_1.
  L.rooms[1].entities = [];
  L.rooms[1].doors[1].id = 'P1'; L.rooms[1].graph.links = [['d0', 'P1', 'walk'], ['d0', 'd2', 'walk']];
  L.rooms[2].doors[0].to = 'r2:P1';
  L.rooms[4].entities = [pick('chip', 'shrink_1')];
  // r5 stays behind d2 (needs shrink_1).
  const res = validateLevel(L);
  assert.equal(res.ok, false);
  const e = res.errors.find((x) => x.code === 'key_behind_lock');
  assert.ok(e, JSON.stringify(res.errors));
  assert.equal(e.room, 'r5');
  assert.ok(['P1', 'd2'].includes(e.door), e.door);
  assert.equal(e.lockRoom, 'r2');
  assert.match(e.msg, /shrink_1/);
  assert.ok(errs(res).includes('goal_unreachable'));
});

t('an ability with no source is named with its door', () => {
  const L = goodLevel();
  L.rooms[1].entities = [];
  const res = validateLevel(L);
  const e = res.errors.find((x) => x.code === 'ability_no_source');
  assert.ok(e && e.door && e.room === 'r2', JSON.stringify(res.errors));
});

t('orphan room is an error unless it is a secret', () => {
  const L = goodLevel();
  L.rooms.push(mk('r9', [{ id: 'd0' }], []));
  const res = validateLevel(L);
  assert.ok(res.errors.some((e) => e.code === 'orphan_room' && e.room === 'r9'));
  L.secrets = ['r9'];
  assert.equal(validateLevel(L).ok, true);
});

t('softlock: a drop into a room with no way back', () => {
  const L = goodLevel();
  // r2 has a hole door that drops to r6. r6 has no way back up.
  L.rooms[1].doors.push({ id: 'hole', edge: 'bottom', at: 2, to: 'r6:top', oneway: true });
  L.rooms[1].graph.links.push(['d0', 'hole', 'walk']);
  L.rooms.push(mk('r6', [{ id: 'top', edge: 'top', to: 'r2:hole' }], []));
  const res = validateLevel(L);
  const e = res.errors.find((x) => x.code === 'softlock');
  assert.ok(e && e.room === 'r6', JSON.stringify(res.errors));
});

t('softlock: a shaft that needs cling to climb back, before cling is held', () => {
  const L = goodLevel();
  L.rooms[1].doors.push({ id: 'pit', edge: 'bottom', at: 2, to: 'r7:top' });
  L.rooms[1].graph.links.push(['d0', 'pit', 'walk']);
  // r7: top to floor is a drop (one way), floor to top needs cling. cling is nowhere.
  L.rooms.push(mk('r7', [{ id: 'top', edge: 'top', to: 'r2:pit' }, { id: 'floor', edge: 'bottom' }], [['top', 'floor', 'drop'], ['floor', 'top', 'cling']]));
  const res = validateLevel(L);
  assert.ok(res.errors.some((e) => e.code === 'softlock' && e.room === 'r7'), JSON.stringify(res.errors));
});

t('door errors: dangling and not reciprocal', () => {
  const L = goodLevel();
  L.rooms[0].doors[1].to = 'r2:zz';
  const res = validateLevel(L);
  assert.ok(res.errors.some((e) => e.code === 'door_dangling' && e.door === 'd1' && e.room === 'r1'));
  const M = goodLevel();
  M.rooms[2].doors[1].to = 'r1:d1'; // r4 leads somewhere else than r3 expects
  const r2 = validateLevel(M);
  assert.ok(r2.errors.some((e) => e.code === 'door_not_reciprocal'), JSON.stringify(r2.errors));
});

t('start and goal must exist', () => {
  const L = goodLevel(); L.start = 'r1:nope';
  assert.ok(errs(validateLevel(L)).includes('start_missing'));
  const M = goodLevel(); M.goal = 'nope';
  assert.ok(errs(validateLevel(M)).includes('goal_missing'));
  assert.equal(validateLevel({}).ok, false);
});

t('cling shaft: link kind names the ability', () => {
  const L = goodLevel();
  L.rooms[2].graph.links = [['d0', 'd1', 'cling']];
  let res = validateLevel(L);
  assert.ok(errs(res).includes('ability_no_source'));
  L.rooms[0].entities = [pick('claws', 'cling')];
  res = validateLevel(L);
  assert.equal(res.ok, true, JSON.stringify(res.errors));
});

// Golden seed: a builder that uses the lot and slot only.
function build(lot, slot) {
  const L = goodLevel();
  L.id = `${lot}#${slot}`; L.lot = lot; L.slot = slot;
  L.rooms.sort((a, b) => (((a.id.charCodeAt(1) * 31 + slot) % 7) - ((b.id.charCodeAt(1) * 31 + slot) % 7)) || a.id.localeCompare(b.id));
  return L;
}
t('golden seed: same lot and slot builds the same level, a new slot differs', () => {
  const g = checkGolden(build, 'LOT-A', 1);
  assert.equal(g.same, true);
  assert.equal(g.slotDiffers, true);
  assert.equal(levelHash(build('LOT-A', 1)), levelHash(build('LOT-A', 1)));
  const bad = checkGolden((lot, slot) => ({ ...build(lot, slot), stamp: Math.random() }), 'LOT-A', 1);
  assert.equal(bad.same, false);
});

t('hash ignores key order', () => {
  assert.equal(levelHash({ a: 1, b: [1, { c: 2, d: 3 }] }), levelHash({ b: [1, { d: 3, c: 2 }], a: 1 }));
});

console.log(`${n} passed`);
