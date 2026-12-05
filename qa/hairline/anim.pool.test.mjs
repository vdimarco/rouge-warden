// Pooled shape and light lists (round 6). Run: node qa/hairline/anim.pool.test.mjs
// toShapes(pose, origin, opts, out) fills `out` with records it keeps and uses again. The records equal the ones
// the old call makes.
import assert from 'node:assert/strict';
import { createAnimator, buildShapes, buildLights, loadAllRigs } from '../../public/hairline/engine/anim/index.js';
import { poolOf } from '../../public/hairline/engine/anim/shapes.js';

let n = 0;
const t = (name, fn) => { fn(); n++; console.log('ok', name); };
// A pooled record keeps every field: one that the old record leaves out is undefined there (the renderer reads that as
// not set), and emisOwn and ptsOwn are its own scratch arrays. The compare drops those.
const plain = (list) => JSON.parse(JSON.stringify(list, (k, v) => (v === null || k === 'emisOwn' || k === 'ptsOwn' ? undefined : v)));

// Every built-in rig: the hero in each view, the enemies and the bosses.
const rigs = Object.entries(loadAllRigs());
const clipsOf = (rig) => (Array.isArray(rig.clips) ? rig.clips.map((c) => c.name || c.id) : rig.clips instanceof Map ? [...rig.clips.keys()] : Object.keys(rig.clips));

t('the engine exports rigs to check', () => { assert.ok(rigs.length >= 2, `rigs found: ${rigs.map((r) => r[0]).join(', ')}`); });

for (const [name, rig] of rigs) {
  t(`${name}: pooled toShapes and toLights equal the old call on every clip`, () => {
    const a = createAnimator(rig), b = createAnimator(rig);
    const out = [], lout = [];
    const org = { x: 100.25, y: 60.5 };
    let frames = 0, shapes = 0;
    for (const clip of clipsOf(rig)) {
      a.play(clip); b.play(clip);
      for (let i = 0; i < 12; i++) {
        a.update(1 / 60); b.update(1 / 60);
        const opts = { facing: i % 2 ? -1 : 1, z: 3 };
        const want = a.toShapes(a.pose(), org, opts);
        const got = b.toShapes(b.pose(), org, opts, out);
        assert.equal(got, out, 'the out array is returned');
        assert.deepEqual(plain(got), plain(want), `${clip} frame ${i}`);
        const lw = a.toLights(a.pose(), org, opts), lg = b.toLights(b.pose(), org, opts, lout);
        assert.equal(lg, lout);
        assert.deepEqual(plain(lg), plain(lw), `${clip} lights frame ${i}`);
        frames++; shapes += got.length;
      }
    }
    assert.ok(frames > 0 && shapes > 0);
  });

  t(`${name}: the records are used again and the pool stops growing`, () => {
    const a = createAnimator(rig);
    const out = [], lout = [];
    const clips = clipsOf(rig);
    const org = { x: 10, y: 20 };
    // Warm up over every clip.
    for (const clip of clips) { a.play(clip); for (let i = 0; i < 20; i++) { a.update(1 / 60); a.toShapes(a.pose(), org, null, out); a.toLights(a.pose(), org, null, lout); } }
    const pool = poolOf(out), lpool = poolOf(lout);
    const size = pool.length, lsize = lpool.length;
    assert.ok(size >= out.length);
    const first = pool[0], keep = pool.slice();
    for (const clip of clips) { a.play(clip); for (let i = 0; i < 20; i++) { a.update(1 / 60); a.toShapes(a.pose(), org, null, out); a.toLights(a.pose(), org, null, lout); } }
    assert.equal(poolOf(out), pool, 'one pool for an out array');
    assert.equal(pool.length, size, 'no new shape records after the warm-up');
    assert.equal(lpool.length, lsize, 'no new light records after the warm-up');
    assert.equal(pool[0], first);
    for (let i = 0; i < size; i++) assert.equal(pool[i], keep[i]);
    for (let i = 0; i < out.length; i++) assert.equal(out[i], pool[i], 'the list holds the pool records in order');
    assert.deepEqual(Object.keys(out).filter((k) => k === 'pool'), [], 'the pool is not a listed key of the array');
  });
}

t('buildShapes and buildLights: the old signatures still return new records', () => {
  const [, rig] = rigs[0];
  const a = createAnimator(rig);
  a.update(1 / 60);
  const p = a.pose();
  const s1 = a.toShapes(p, { x: 0, y: 0 }), s2 = a.toShapes(p, { x: 0, y: 0 });
  assert.notEqual(s1, s2); assert.notEqual(s1[0], s2[0]);
  assert.deepEqual(plain(s1), plain(s2));
  assert.equal(typeof buildShapes, 'function'); assert.equal(typeof buildLights, 'function');
  // Two out arrays do not share records.
  const o1 = [], o2 = [];
  a.toShapes(p, { x: 0, y: 0 }, null, o1); a.toShapes(p, { x: 50, y: 0 }, null, o2);
  assert.notEqual(o1[0], o2[0]);
  assert.equal(o2[0].x - o1[0].x, 50);
  // A shorter list after a longer one: the length shrinks, the pool stays.
  const big = poolOf(o1).length;
  o1.length = 0; a.toShapes(p, { x: 0, y: 0 }, null, o1);
  assert.equal(poolOf(o1).length, big);
});

console.log(`anim.pool.test: ${n} passed`);
