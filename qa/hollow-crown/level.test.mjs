// Level format checks for Hollow Crown (package E6): RLE, parse and encode, validate, instantiate.
// Run: node qa/hollow-crown/level.test.mjs
import assert from 'node:assert/strict';

const L = await import('../../public/hollow-crown/engine/level/index.js');
const { rle, unrle, parseLevel, encodeLevel, validate, instantiate, makeSampleLevel } = L;
const { createRng } = await import('../../public/hollow-crown/engine/core/index.js');

let passed = 0;
const tests = [];
const test = (name, fn) => tests.push([name, fn]);

test('RLE round-trips', () => {
  const r = createRng(5).stream('rle');
  const cases = [new Uint8Array(0), new Uint8Array(1), new Uint8Array(65536).fill(7), Uint8Array.from([0, 255, 255, 1])];
  // Runs of mixed length, random bytes, and one run longer than 2^21.
  const mixed = new Uint8Array(200000);
  for (let i = 0; i < mixed.length;) { const n = r.int(1, 900), v = r.int(0, 255); mixed.fill(v, i, i + n); i += n; }
  cases.push(mixed);
  const noise = new Uint8Array(5000); for (let i = 0; i < noise.length; i++) noise[i] = r.int(0, 255);
  cases.push(noise);
  cases.push(new Uint8Array(3000000).fill(1));
  for (const a of cases) {
    const s = rle(a);
    assert.equal(typeof s, 'string');
    assert.match(s, /^[A-Za-z0-9+/=]*$/);
    const b = unrle(s, a.length);
    assert.deepEqual(Buffer.from(b), Buffer.from(a));
  }
  assert.ok(rle(new Uint8Array(65536).fill(7)).length < 12, 'one long run is a few bytes');
  assert.throws(() => unrle(rle(new Uint8Array(10)), 11), /length/);
});

test('parse and encode round-trip the sample level', () => {
  const lvl = makeSampleLevel();
  const json = encodeLevel(lvl);
  assert.equal(json.format, 'hollow-crown-map');
  assert.equal(json.version, 1);
  assert.match(json.layers.walk, /^rle:/);
  const text = JSON.stringify(json);
  assert.ok(text.length < 200000, `sample json ${text.length} bytes`);
  const back = parseLevel(JSON.parse(text));
  for (const k of ['height', 'material', 'walk', 'region', 'brush']) assert.deepEqual(Buffer.from(back.layers[k]), Buffer.from(lvl.layers[k]), k);
  assert.deepEqual(back.lanes, lvl.lanes);
  assert.deepEqual(back.entities, lvl.entities);
  assert.deepEqual(encodeLevel(back), json);
  assert.throws(() => parseLevel({ ...json, format: 'other' }), /format/);
  assert.throws(() => parseLevel({ ...json, version: 9 }), /version/);
});

test('validate: the sample level is clean', () => {
  const errs = validate(makeSampleLevel());
  assert.deepEqual(errs, []);
});

test('validate reports a disconnected lane', () => {
  const lvl = makeSampleLevel();
  // Cut the middle lane with a wall across its whole band, leaving the jungle open around it.
  const lane = lvl.lanes.find((l) => l.id === 'crownscar');
  const w = lvl.w, cell = lvl.navCell;
  const [mx, mz] = lane.points[1];
  for (let y = 0; y < lvl.h; y++) for (let x = 0; x < w; x++) {
    const wx = (x + 0.5) * cell, wz = (y + 0.5) * cell;
    // The lane runs along x + z = const. A thin wall across it on x - z = mx - mz - 20, over the band only.
    if (Math.abs(wx - wz - (mx - mz - 20)) < 0.8 && Math.abs(wx + wz - (mx + mz)) < 9) lvl.layers.walk[y * w + x] = 0;
  }
  const errs = validate(lvl);
  assert.ok(errs.some((e) => /lane crownscar/.test(e) && /disconnected/.test(e)), errs.join('\n'));
});

test('validate reports an unreachable cell', () => {
  const lvl = makeSampleLevel();
  const w = lvl.w;
  // A walled pocket in the jungle with open cells inside.
  let found = false;
  for (let y = 20; y < lvl.h - 20 && !found; y += 7) for (let x = 20; x < w - 20 && !found; x += 7) {
    let open = true;
    for (let yy = y - 3; yy <= y + 3; yy++) for (let xx = x - 3; xx <= x + 3; xx++) if (!lvl.layers.walk[yy * w + xx] || lvl.layers.region[yy * w + xx] !== 7) open = false;
    if (!open) continue;
    for (let k = -3; k <= 3; k++) { lvl.layers.walk[(y - 3) * w + x + k] = 0; lvl.layers.walk[(y + 3) * w + x + k] = 0; lvl.layers.walk[(y + k) * w + x - 3] = 0; lvl.layers.walk[(y + k) * w + x + 3] = 0; }
    found = true;
  }
  assert.ok(found, 'found a jungle spot');
  const errs = validate(lvl);
  assert.ok(errs.some((e) => /unreachable/.test(e) && /25 walkable cells/.test(e)), errs.join('\n'));
});

test('validate reports a prefab on a blocked cell', () => {
  const lvl = makeSampleLevel();
  const w = lvl.w;
  let bx = -1, by = -1;
  for (let i = 0; i < lvl.layers.walk.length; i++) if (lvl.layers.walk[i] === 0 && i % w > 40 && ((i / w) | 0) > 40) { bx = i % w; by = (i / w) | 0; break; }
  lvl.entities.push({ prefab: 'camp_small', team: -1, at: [(bx + 0.5) * lvl.navCell, (by + 0.5) * lvl.navCell], yaw: 0 });
  const errs = validate(lvl);
  assert.ok(errs.some((e) => /camp_small/.test(e) && /blocked/.test(e)), errs.join('\n'));
});

test('validate reports too many lights on a tile and missing bases', () => {
  const lvl = makeSampleLevel();
  for (let k = 0; k < 40; k++) lvl.lights.push({ at: [64, 1, 64], color: '#ffb060', radius: 3 });
  let errs = validate(lvl);
  assert.ok(errs.some((e) => /lights/.test(e)), errs.join('\n'));
  const l2 = makeSampleLevel(); l2.bases = [l2.bases[0]];
  errs = validate(l2);
  assert.ok(errs.some((e) => /base/.test(e)), errs.join('\n'));
});

test('a sample level instantiates', () => {
  const lvl = parseLevel(JSON.parse(JSON.stringify(encodeLevel(makeSampleLevel()))));
  const seen = { entity: 0, prop: 0, light: 0, zone: 0 };
  const t0 = performance.now();
  const world = instantiate(lvl, {
    entity: (e) => { seen.entity++; assert.ok(e.prefab); },
    prop: () => seen.prop++,
    light: () => seen.light++,
    zone: () => seen.zone++,
  });
  const ms = performance.now() - t0;
  assert.equal(world.grid.w, 256);
  assert.equal(Object.keys(world.fields).length, 3);
  for (const id of Object.keys(world.fields)) assert.equal(world.fields[id].length, 2);
  assert.equal(seen.entity, lvl.entities.length);
  assert.equal(seen.prop, lvl.props.length);
  assert.equal(seen.light, lvl.lights.length);
  assert.equal(seen.zone, lvl.zones.length);
  assert.ok(seen.entity >= 10 && seen.prop > 0 && seen.light > 0 && seen.zone > 0);
  // A wave from each base walks its lane field to the other base.
  const f = world.fields.crownscar[0];
  assert.ok(f.goal >= 0);
  console.log(`    instantiate (grid, clearance, 6 lane fields): ${ms.toFixed(1)} ms; ${seen.entity} entities, ${seen.prop} props, ${seen.light} lights`);
  // Works without hooks.
  instantiate(lvl);
});

for (const [name, fn] of tests) {
  try { await fn(); passed++; console.log(`ok - ${name}`); }
  catch (e) { console.log(`FAIL - ${name}\n${e.stack}`); }
}
console.log(`${passed}/${tests.length} passed`);
process.exit(passed === tests.length ? 0 : 1);
