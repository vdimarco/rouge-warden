// Frozen rain (public/neon-revenant/src/game/frozenrain.js): a parry places ice in the hero's walk grid only,
// a swing sends the ice in reach flying, the ice melts and the grid is put back. No browser.
//   node qa/neon-revenant/frozenrain.test.mjs
import { fileURLToPath } from 'node:url';
import assert from 'node:assert/strict';

const SRC = fileURLToPath(new URL('../../public/neon-revenant/src/', import.meta.url));
const { createFrozenRain, FROZEN_TUNE, SHARD_STATE } = await import(SRC + 'game/frozenrain.js');
const { createTiles } = await import(SRC + 'physics/tiles.js');
const { TILE } = await import(SRC + 'contracts.js');

let passed = 0;
const test = (name, fn) => { fn(); passed++; console.log('ok   ' + name); };

/** A 20 x 12 room: floor on row 10, a wall at column 9 from row 3 to 5. */
function room() {
  const w = 20, h = 12, c = new Uint8Array(w * h);
  for (let x = 0; x < w; x++) c[10 * w + x] = TILE.SOLID;
  for (let y = 3; y <= 5; y++) c[y * w + 9] = TILE.SOLID;
  return { walk: createTiles(w, h, c.slice()), real: createTiles(w, h, c.slice()) };
}
const heroX = 5 * 16 + 8, heroY = 10 * 16;   // feet on the floor, column 5

test('a parry places ice in empty cells of the walk grid only, and the real grid is untouched', () => {
  const { walk, real } = room(), before = real.data ? real.data.slice() : null;
  const fr = createFrozenRain();
  const n = fr.trigger(heroX, heroY, 1, walk, real);
  assert.ok(n >= 3, 'most of the pattern fits: ' + n);
  assert.equal(fr.frozen, FROZEN_TUNE.ticks);
  for (let i = 0; i < fr.shards.n; i++) {
    if (fr.shards.state[i] !== SHARD_STATE.HANG) continue;
    const cx = Math.floor(fr.shards.x[i] / 16), cy = fr.shards.y[i] / 16;
    assert.equal(walk.at(cx, cy), TILE.ONEWAY, 'ice is one-way in the walk grid');
    assert.equal(real.at(cx, cy), TILE.EMPTY, 'enemies do not see it');
  }
  if (before) assert.deepEqual(real.data, before);
});

test('ice is never put inside a wall', () => {
  const { walk, real } = room();
  const fr = createFrozenRain();
  // Facing right from column 6, the pattern cell (+3, -4) lands on column 9, row 5: the wall.
  fr.trigger(6 * 16 + 8, heroY, 1, walk, real);
  assert.equal(walk.at(9, 5), TILE.SOLID);
  for (let i = 0; i < fr.shards.n; i++) if (fr.shards.state[i] === SHARD_STATE.HANG) assert.notEqual(Math.floor(fr.shards.x[i] / 16), 9);
});

test('the ice melts and the walk grid is as it was; a cooldown follows', () => {
  const { walk, real } = room(), copy = createTiles(20, 12, new Uint8Array(240));
  for (let y = 0; y < 12; y++) for (let x = 0; x < 20; x++) copy.set(x, y, walk.at(x, y));
  const fr = createFrozenRain();
  fr.trigger(heroX, heroY, -1, walk, real);
  for (let t = 0; t < FROZEN_TUNE.ticks; t++) fr.update();
  assert.equal(fr.frozen, 0);
  for (let y = 0; y < 12; y++) for (let x = 0; x < 20; x++) assert.equal(walk.at(x, y), copy.at(x, y), `cell ${x},${y}`);
  assert.equal(fr.trigger(heroX, heroY, 1, walk, real), 0, 'no new freeze during the cooldown');
  for (let t = 0; t < FROZEN_TUNE.cooldown; t++) fr.update();
  assert.ok(fr.trigger(heroX, heroY, 1, walk, real) > 0, 'a parry after the cooldown freezes again');
});

test('a swing sends the ice in reach flying the way the hero faces, and it hits', () => {
  const { walk, real } = room();
  const fr = createFrozenRain();
  fr.trigger(heroX, heroY, 1, walk, real);
  const sent = fr.swing(heroX, heroY, 1);
  assert.ok(sent >= 1, 'at least one shard in reach: ' + sent);
  let hitX = -1;
  const target = heroX + 120;
  for (let t = 0; t < 40 && hitX < 0; t++) fr.update((x) => { if (Math.abs(x - target) < 10) { hitX = x; return true; } return false; });
  assert.ok(hitX > heroX, 'a shard flew right and hit the target');
  assert.equal(fr.hits, 1);
  const flying = [...fr.shards.state].filter((s) => s === SHARD_STATE.FLY).length;
  for (let i = 0; i < fr.shards.n; i++) if (fr.shards.state[i] === SHARD_STATE.FLY) assert.equal(walk.at(Math.floor(fr.shards.x[i] / 16), 0), TILE.EMPTY);
  assert.ok(flying <= sent - 1);
});

test('a swing aims the ice at an enemy in front, down at body height, not flat over its head', () => {
  const { walk, real } = room();
  const fr = createFrozenRain();
  fr.trigger(heroX, heroY, 1, walk, real);
  const ex = heroX + 90, ey = heroY - 12;                  // an enemy's middle, standing on the hero's floor
  const sent = fr.swing(heroX, heroY, 1, (x, y, dir) => (dir > 0 ? { x: ex, y: ey } : null));
  assert.ok(sent >= 1);
  let hit = false;
  for (let t = 0; t < 40 && !hit; t++) fr.update((x, y, r) => { if (Math.abs(x - ex) < 6 + r && Math.abs(y - ey) < 13 + r) { hit = true; return true; } return false; });
  assert.ok(hit, 'a shard reached the enemy at body height');
  // with no target in front, the ice drops to chest height ahead of the hero, still forward
  const fr2 = createFrozenRain();
  fr2.trigger(heroX, heroY, -1, walk, real);
  fr2.swing(heroX, heroY, -1, () => null);
  for (let i = 0; i < fr2.shards.n; i++) if (fr2.shards.state[i] === SHARD_STATE.FLY) {
    const y0 = fr2.shards.y[i], x0 = fr2.shards.x[i];
    fr2.update();
    assert.ok(fr2.shards.x[i] < x0, 'flies the way the hero faces');
    assert.ok(fr2.shards.y[i] > y0, 'and down toward chest height');
  }
});

test('a room swap clears the ice and puts the grid back', () => {
  const { walk, real } = room();
  const fr = createFrozenRain();
  fr.trigger(heroX, heroY, 1, walk, real);
  fr.clear();
  assert.equal(fr.frozen, 0);
  for (let y = 0; y < 10; y++) for (let x = 0; x < 20; x++) assert.notEqual(walk.at(x, y), TILE.ONEWAY);
});

console.log(`\n${passed} passed`);
