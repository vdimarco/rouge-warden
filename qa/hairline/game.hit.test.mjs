// Hit box, hurt box and tile query tests. Run: node qa/hairline/game.hit.test.mjs
import assert from 'node:assert/strict';
import {
  BOX, CIRCLE, RING, SEG, setBox, setCircle, setRing, setSeg, overlaps, createHitSystem, wasHit, markHit,
  MOVE, pushOut, moveCircle, pointSolid, lineOfSight, floorBelow, makeArena, createGame, DAMAGE,
} from '../../public/hairline/engine/game/index.js';
import { parseRoom, createTileWorld, resolveCircle } from '../../public/hairline/engine/phys/index.js';

let n = 0;
const t = (name, fn) => { fn(); n++; console.log('ok', name); };
const S = () => ({ shape: 0, x: 0, y: 0, w: 0, h: 0, r: 0, r0: 0, x2: 0, y2: 0 });
function world(rows, view = 'plan', tile = 8) {
  return createTileWorld(parseRoom({ schema: 'hairline.room/1', id: 't', view, size: [rows[0].length, rows.length], tileSize: tile,
    tiles: rows, legend: { '.': 'empty', '#': 'solid' } }), { outside: { left: 'solid', right: 'solid', top: 'solid', bottom: 'solid' } });
}

t('box and box', () => {
  const a = setBox(S(), 0, 0, 10, 10);
  assert.ok(overlaps(a, setBox(S(), 9, 9, 5, 5)));
  assert.ok(!overlaps(a, setBox(S(), 10, 0, 5, 5)), 'touching edges do not overlap');
  assert.ok(!overlaps(a, setBox(S(), 0, 11, 5, 5)));
});
t('box and circle, both ways', () => {
  const b = setBox(S(), 0, 0, 10, 10);
  assert.ok(overlaps(b, setCircle(S(), 13, 5, 4)));
  assert.ok(!overlaps(b, setCircle(S(), 15, 5, 4)));
  assert.ok(overlaps(setCircle(S(), 13, 5, 4), b));
  assert.ok(!overlaps(setCircle(S(), 13, 13, 4), b), 'the corner is rounded');
  assert.ok(overlaps(setCircle(S(), 12, 12, 4), b));
});
t('circle and circle', () => {
  assert.ok(overlaps(setCircle(S(), 0, 0, 5), setCircle(S(), 8, 0, 4)));
  assert.ok(!overlaps(setCircle(S(), 0, 0, 5), setCircle(S(), 9, 0, 4)));
});
t('ring: hits on the band only, not inside it and not outside it', () => {
  const r = setRing(S(), 100, 100, 50, 43);
  assert.ok(overlaps(r, setCircle(S(), 146, 100, 8)));
  assert.ok(!overlaps(r, setCircle(S(), 120, 100, 8)), 'inside the ring');
  assert.ok(!overlaps(r, setCircle(S(), 160, 100, 8)), 'outside the ring');
  assert.ok(overlaps(r, setBox(S(), 139, 86, 14, 28)), 'a box counts as its inner circle');
});
t('line piece with a width', () => {
  const s = setSeg(S(), 0, 0, 100, 0, 5);
  assert.ok(overlaps(s, setCircle(S(), 50, 12, 8)));
  assert.ok(!overlaps(s, setCircle(S(), 50, 14, 8)));
  assert.ok(!overlaps(s, setCircle(S(), 115, 0, 8)), 'past the end');
  assert.equal(BOX, 0); assert.equal(CIRCLE, 1); assert.equal(RING, 2); assert.equal(SEG, 3);
});
t('hit system: records are reused, a target is hit one time per serial', () => {
  const hs = createHitSystem(4);
  const a = hs.add({ id: 1 }, 0, DAMAGE.hero_light1, 12, 77);
  assert.equal(hs.count, 1);
  hs.clear();
  assert.equal(hs.count, 0);
  assert.equal(hs.add({ id: 2 }, 1, DAMAGE.void_bead, 10, 78), a, 'the same record');
  for (let i = 0; i < 10; i++) hs.add({ id: 3 }, 1, DAMAGE.void_bead, 10, 80 + i);
  assert.equal(hs.count, 4, 'the pool does not grow');
  const target = { seen: new Int32Array(6), seenI: 0 };
  assert.ok(!wasHit(target, 77));
  markHit(target, 77);
  assert.ok(wasHit(target, 77));
  for (let i = 0; i < 6; i++) markHit(target, 100 + i);
  assert.ok(!wasHit(target, 77), 'old serials fall out');
});
t('pushOut gives the same answer as phys resolveCircle', () => {
  const w = world(['##########', '#........#', '#...##...#', '#...##...#', '#........#', '##########']);
  let seed = 9;
  const rnd = () => ((seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff);
  for (let i = 0; i < 300; i++) {
    const x = 6 + rnd() * 68, y = 6 + rnd() * 36, r = 3 + rnd() * 5;
    const a = resolveCircle(w, x, y, r);
    pushOut(w, x, y, r);
    assert.ok(Math.abs(a.x - MOVE.x) < 1e-9 && Math.abs(a.y - MOVE.y) < 1e-9, `at ${x},${y}`);
    assert.equal(MOVE.hit, a.x !== x || a.y !== y);
  }
});
t('moveCircle stops at a wall and reports its normal', () => {
  const w = world(['##########', '#........#', '#........#', '#........#', '##########']);
  const e = { x: 40, y: 20, r: 5 };
  assert.equal(moveCircle(w, e, 10, 0), false);
  assert.ok(Math.abs(e.x - 50) < 1e-9);
  assert.equal(moveCircle(w, e, 60, 0), true, 'a fast move does not tunnel');
  assert.ok(Math.abs(e.x - 67) < 1e-6);
  assert.ok(MOVE.nx < -0.99 && Math.abs(MOVE.ny) < 0.01);
});
t('line of sight, solid points and the floor below', () => {
  const w = world(['##########', '#...#....#', '#...#....#', '#........#', '##########']);
  assert.ok(!lineOfSight(w, 20, 12, 60, 12), 'the wall blocks');
  assert.ok(lineOfSight(w, 20, 28, 60, 28));
  assert.ok(pointSolid(w, 34, 12) && !pointSolid(w, 20, 12));
  assert.equal(floorBelow(w, 20, 10), 32);
  const side = createTileWorld(parseRoom(makeArena('side')));
  assert.equal(floorBelow(side, 100, 100), 256);
});
t('the game lists this tick\'s hit boxes for a debug view', () => {
  const g = createGame({ seed: 1, view: 'plan' });
  g.step({ attack: true });
  for (let i = 0; i < 4; i++) g.step({});
  assert.equal(g.hits.count, 1);
  const hb = g.hits.pool[0];
  assert.equal(hb.shape, CIRCLE); assert.equal(hb.team, 0); assert.equal(hb.owner, g.hero); assert.equal(hb.def, DAMAGE.hero_light1);
});

console.log(`game.hit: ${n} tests passed`);
