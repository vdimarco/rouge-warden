// The objective marker (user: "I don't see the machine" ... "all"): which thing the arrow points at for each state of
// the quests, the print keys, the lens and the cores (engine/game/goal.js), and where the arrow sits on the screen.
// Run: node qa/hairline/game.goal.test.mjs
import assert from 'node:assert/strict';
import { pickGoal, markerPlace, markerLift, AREA } from '../../public/hairline/engine/game/goal.js';
import * as QUEST from '../../public/hairline/engine/game/quests.js';
import { SIDE_AREA } from '../../public/hairline/engine/content/index.js';
import { DOORS, PORTS } from '../../public/hairline/engine/views/common.js';

let n = 0;
const t = (name, fn) => { fn(); n++; console.log('ok', name); };
const P = () => QUEST.emptyProgress();
const side = (room, progress, o = {}) => ({ view: 'side', room, progress, abilities: {}, swept: false, foes: [], guardian: null, key: null,
  doors: DOORS[room] || [], angle: 0, ports: room === 'demo_side' ? PORTS.side : [], hero: { x: 72, y: 224 }, ...o });

t('the side area order is the one the rooms use', () => assert.deepEqual([...AREA], [...SIDE_AREA]));

t('a new game: the marker is on the Tender in the scribe line', () => {
  const g = pickGoal(side('side_a', P()));
  assert.equal(QUEST.trackLine(P(), {}), 'TALK TO THE TENDER');
  assert.deepEqual(g, { kind: 'tender', name: 'TENDER', x: QUEST.TENDER.x, y: QUEST.TENDER.y });
});

t('talk to the Tender from another room: the hatch toward the scribe line', () => {
  const g = pickGoal(side('side_b', P()));
  assert.equal(g.kind, 'door'); assert.equal(g.x, DOORS.side_b.find((d) => d.to === 'side_a').x);
});

t('clear the strays: the nearest stray; once swept, the Tender again', () => {
  const p = P(); QUEST.talk(p, { swept: false });
  const foes = [{ x: 400, y: 150 }, { x: 200, y: 160 }];
  let g = pickGoal(side('side_a', p, { foes, hero: { x: 150, y: 224 } }));
  assert.equal(QUEST.trackLine(p, { strays: 2 }), 'CLEAR STRAYS: 2 LEFT');
  assert.deepEqual([g.kind, g.x, g.y], ['foe', 200, 160]);
  g = pickGoal(side('side_a', p, { swept: true }));
  assert.equal(QUEST.trackLine(p, { swept: true }), 'RETURN TO THE TENDER');
  assert.equal(g.kind, 'tender');
});

t('find the capacitor: the hatch on, then the capacitor; with it, back to the Tender', () => {
  const p = P(); QUEST.talk(p, { swept: true });
  assert.equal(QUEST.trackLine(p, {}), 'FIND THE CAPACITOR');
  let g = pickGoal(side('side_a', p, { swept: true }));
  assert.equal(g.kind, 'door'); assert.equal(g.x, DOORS.side_a[0].x);
  g = pickGoal(side('side_b', p, { swept: true }));
  assert.deepEqual(g, { kind: 'item', name: 'SPARE CAPACITOR', x: QUEST.ITEMS.capacitor.x, y: QUEST.ITEMS.capacitor.y });
  QUEST.take(p, 'capacitor');
  assert.equal(QUEST.trackLine(p, {}), 'BRING IT TO THE TENDER');
  g = pickGoal(side('side_b', p));
  assert.equal(g.kind, 'door'); assert.equal(DOORS.side_b.find((d) => d.x === g.x).to, 'side_a');
  assert.equal(pickGoal(side('side_a', p)).kind, 'tender');
});

t('break the cluster: through the Parallax Hall (front view only) to the guardian, then its key, then port P1', () => {
  const p = P(); QUEST.talk(p, { swept: true }); QUEST.take(p, 'capacitor'); QUEST.talk(p, {});
  assert.equal(QUEST.trackLine(p, {}), 'BREAK THE CLUSTER');
  let g = pickGoal(side('side_t', p));
  assert.equal(g.kind, 'door'); assert.equal(g.y, 64, 'the high hatch on the gallery');
  assert.equal(pickGoal(side('side_t', p, { angle: 1 })), null, 'the hatch is not in the other view');
  g = pickGoal(side('demo_side', p, { guardian: { x: 318, y: 150 } }));
  assert.deepEqual([g.kind, g.x, g.y], ['guardian', 318, 150]);
  QUEST.guardianDown(p);
  assert.equal(QUEST.trackLine(p, {}), '');
  g = pickGoal(side('demo_side', p, { key: { x: 320, y: 224 } }));
  assert.deepEqual([g.kind, g.x], ['key', 320]);
  g = pickGoal(side('demo_side', p, { abilities: { shrink_1: true } }));
  assert.deepEqual([g.kind, g.name, g.x], ['port', 'P1', PORTS.side[0].x]);
  // A new run after the quests: no key owned, the guardian stands again.
  g = pickGoal(side('demo_side', p, { guardian: { x: 318, y: 150 } }));
  assert.equal(g.kind, 'guardian');
  assert.equal(pickGoal(side('side_a', p)).kind, 'door', 'from the first room: the way on');
});

const plan = (progress, o = {}) => ({ view: 'plan', room: 'demo_plan', progress, abilities: {}, key: null, guardian: null, ports: PORTS.plan,
  hero: { x: 96, y: 136 }, lens: { pic: false, bay: { x: 184, y: 72 }, gap: { x: 384, y: 184 } }, ...o });

t('the plan room: the Keep Lens, the bay to keep, the gap to lay, the guardian, its key, then P2', () => {
  const p = P();
  let g = pickGoal(plan(p));
  assert.deepEqual(g, { kind: 'item', name: 'KEEP LENS', x: 120, y: 216 });
  QUEST.take(p, 'keep_lens');
  assert.equal(pickGoal(plan(p)).kind, 'bay');
  g = pickGoal(plan(p, { lens: { pic: true, bay: { x: 184, y: 72 }, gap: { x: 384, y: 184 } } }));
  assert.deepEqual([g.kind, g.x, g.y], ['gap', 384, 184]);
  p.items[QUEST.WIRED] = true;
  assert.equal(pickGoal(plan(p, { guardian: { x: 250, y: 120 } })).kind, 'guardian');
  assert.equal(pickGoal(plan(p, { key: { x: 250, y: 120 } })).kind, 'key', 'a key on the floor comes first');
  g = pickGoal(plan(p, { abilities: { shrink_2: true } }));
  assert.deepEqual([g.kind, g.name, g.x, g.y], ['port', 'P2', 392, 204]);
});

const solid = (core, o = {}) => ({ view: 'solid', room: 'solid_gate', progress: P(), abilities: {}, hero: { x: 0, y: 0, z: 0 },
  core, hatches: [{ x: 0, y: 0, z: -160, to: 'demo_solid' }], boss: null, ...o });

t('the solid rooms: the core, the socket while it is held, then the hatch or the boss', () => {
  const block = { x: -20, y: -40, z: 96 }, socket = { x: 0, y: 0, z: -3 };
  let g = pickGoal(solid({ kind: 'gate', done: false, held: false, block, socket }));
  assert.deepEqual(g, { kind: 'core', name: 'CORE', ...block });
  g = pickGoal(solid({ kind: 'gate', done: false, held: true, block: null, socket }));
  assert.deepEqual(g, { kind: 'socket', name: 'SOCKET', ...socket });
  g = pickGoal(solid({ kind: 'gate', done: true, held: false, block: null, socket }));
  assert.deepEqual([g.kind, g.z], ['hatch', -160]);
  g = pickGoal(solid({ kind: 'stack', done: true, held: false, block: null, socket }, { room: 'demo_solid', boss: { x: 0, y: -24, z: -26 } }));
  assert.equal(g.kind, 'boss');
  assert.equal(pickGoal(solid(null)), null);
  assert.equal(pickGoal(null), null);
});

t('the marker: over the goal when it is on screen, at the edge pointing to it when it is not', () => {
  const box = { x: 100, y: 0, w: 480, h: 270 };
  let m = markerPlace({ x: 300, y: 150 }, box);
  assert.deepEqual(m, { on: true, x: 300, y: 150, dir: 2 });
  m = markerPlace({ x: 900, y: 135 }, box);
  assert.ok(!m.on); assert.equal(m.dir, 0, 'east'); assert.equal(m.x, 100 + 480 - 10); assert.equal(m.y, 135);
  m = markerPlace({ x: 0, y: 135 }, box);
  assert.equal(m.dir, 4, 'west'); assert.equal(m.x, 110);
  m = markerPlace({ x: 340, y: -400 }, box);
  assert.equal(m.dir, 6, 'north'); assert.equal(m.y, 24, 'below the HUD row');
  m = markerPlace({ x: 2000, y: 2000 }, box);
  assert.equal(m.dir, 1, 'south-east');
  assert.ok(m.x <= 570 && m.y <= 260 && m.x >= 110 && m.y >= 24, 'inside the screen');
  assert.ok(markerLift('side', 'tender') > 60, 'over the Tender and its mark');
  for (const v of ['side', 'plan', 'solid']) for (const k of ['item', 'key', 'port', 'core']) assert.ok(markerLift(v, k) > 0);
});

const { tenderShapes, capacitorShapes, cacheShapes, glintShapes, GLINT } = await import('../../public/hairline/engine/views/common.js');
const { isInPalette } = await import('../../public/hairline/engine/core/index.js');
const { FAR } = await import('../../public/hairline/engine/views/side.js');
const hexes = (rec) => [...(Array.isArray(rec.ramp) ? rec.ramp : []), ...(rec.palette ? [rec.palette] : []), ...(rec.emissive ? [rec.emissive.color] : [])];

t('the Tender has a rim in a colour the far machines do not use; its shapes stay in B1', () => {
  const out = [];
  tenderShapes(QUEST.TENDER, 72, 0, out, [], true);
  const rim = out.filter((r) => r.z < 7.1 && r.z > 7 && r.w >= 16);
  assert.equal(rim.length, 2, 'a rim round the body and one round the dome');
  const far = new Set(Object.values(FAR));
  for (const r of rim) for (const h of hexes(r).slice(1)) assert.ok(!far.has(h), h + ' is a far layer colour');
  const body = out.find((r) => r.w === 22 && r.h === 18);
  for (const r of rim) assert.ok(r.z < body.z && r.w > body.w - 8, 'the rim lies behind the body and shows round it');
  for (const r of out) for (const h of hexes(r)) assert.ok(isInPalette('B1', h), h + ' is not in B1');
});

t('things to take glint now and then, in B1 colours', () => {
  for (const tick of [0, 5, 20, GLINT.every + 4]) {
    const a = [], b = [];
    capacitorShapes({ x: 100, y: 100 }, tick, a, []);
    cacheShapes('side', { x: 100, y: 100 }, tick, b, []);
    const on = tick % GLINT.every < GLINT.ticks;
    assert.equal(a.filter((r) => r.palette === '#e8ffff').length, on ? 2 : 0, 'capacitor glint at ' + tick);
    assert.equal(b.filter((r) => r.palette === '#e8ffff').length, on ? 2 : 0, 'key glint at ' + tick);
    for (const r of [...a, ...b]) for (const h of hexes(r)) assert.ok(isInPalette('B1', h), h + ' is not in B1');
  }
  const g = []; glintShapes(0, 0, 6, 1, g);
  assert.ok(g.some((r) => r.h === 5), 'the glint is largest in the middle of its show');
});

console.log(`game.goal: ${n} checks passed`);
