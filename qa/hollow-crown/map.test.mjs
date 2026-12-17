// Map and places checks for Hollow Crown (package G1).
// Run: node qa/hollow-crown/map.test.mjs
// - the level parses and validates (engine/level)
// - every BIBLE 8.2 position is within 0.5 tile (read from BIBLE.md, not from the generator)
// - point symmetry around (64, 64) for walk, height and entities
// - lane lengths: middle about 140, sides about 190, within 10%
// - each jungle: 2 entrances from each neighbor lane, 1 to the river, no other openings
// - secret paths: 2 tiles wide and brushed the whole way
// - prop recipes for every prop the build plan lists, and they validate
// - places, moods, weather and palettes data are complete
import assert from 'node:assert/strict';
import fs from 'node:fs';

const ROOT = new URL('../../', import.meta.url);
const GAME = new URL('public/hollow-crown/game/', ROOT);
const MAP = new URL('content/map/ardenmere.json', GAME);
const { parseLevel, validate } = await import(new URL('public/hollow-crown/engine/level/index.js', ROOT));
const { polylineDistance } = await import(new URL('public/hollow-crown/engine/nav/index.js', ROOT));
const { validateRecipe } = await import(new URL('public/hollow-crown/engine/mesh/index.js', ROOT));
const places = await import(new URL('content/places.js', GAME));
const moods = await import(new URL('content/moods.js', GAME));
const weather = await import(new URL('content/weather.js', GAME));
const palettes = await import(new URL('content/palettes.js', GAME));
const props = await import(new URL('content/models/props/index.js', GAME));
const { buildMapScene, groundMap } = await import(new URL('content/map/scene.js', GAME));
const { MATERIALS } = await import(new URL('public/hollow-crown/engine/light/ramps.js', ROOT));
const { STRUCTURE_IDS } = await import(new URL('content/structures.js', GAME));

let passed = 0, failed = 0;
const test = (name, fn) => {
  try { fn(); passed++; console.log('ok   ' + name); } catch (e) { failed++; console.log('FAIL ' + name + '\n     ' + String(e.stack || e).split('\n').slice(0, 4).join('\n     ')); }
};

const bytes = fs.statSync(MAP).size;
const json = JSON.parse(fs.readFileSync(MAP, 'utf8'));
const level = parseLevel(json);
const { w, h, navCell, layers } = level;
const N = w * h;
const regionOf = Object.fromEntries(places.PLACES.map((p) => [p.id, p.region]));
const mirror = (p) => [128 - p[0], 128 - p[1]];
const near = (a, b, d = 0.5) => Math.hypot(a[0] - b[0], a[1] - b[1]) <= d;

test('level parses, has the real map and validates clean', () => {
  assert.equal(level.id, 'ardenmere');
  assert.equal(json.stub, undefined, 'stub field dropped');
  assert.deepEqual(level.size, [128, 128]);
  assert.equal(w, 256); assert.equal(h, 256);
  assert.ok(bytes < 1.5 * 1024 * 1024, `file ${bytes} bytes`);
  assert.equal(level.bases.length, 2);
  for (const l of level.lanes) assert.ok(l.width >= 6 && l.width <= 8, `lane ${l.id} width ${l.width}`);
  const errors = validate(level);
  assert.deepEqual(errors, []);
  for (const e of level.entities) if (e.team !== -1) assert.ok(STRUCTURE_IDS.includes(e.prefab), `structure prefab ${e.prefab}`);
  console.log(`     ${bytes} bytes, ${level.entities.length} entities, ${level.props.length} props, ${level.lights.length} lights`);
});

// BIBLE 8.2 "Exact positions" table, parsed from the markdown.
function biblePositions() {
  const text = fs.readFileSync(new URL('games/hollow-crown/design/BIBLE.md', ROOT), 'utf8');
  const start = text.indexOf('| Thing | Emberhold position |');
  const rows = text.slice(start).split('\n').slice(2).filter((l) => l.startsWith('|'));
  const out = {};
  for (const r of rows) {
    const [name, val] = r.split('|').slice(1, 3).map((s) => s.trim());
    out[name] = [...val.matchAll(/\((\d+), (\d+)\)/g)].map((m) => [+m[1], +m[2]]);
    if (!out[name].length) break;
  }
  return out;
}

test('every BIBLE 8.2 position is within 0.5 tile', () => {
  const B = biblePositions();
  const ents = level.entities;
  const has = (prefab, team, at) => ents.some((e) => e.prefab === prefab && e.team === team && near(e.at, at));
  const both = (prefab, at) => { assert.ok(has(prefab, 0, at), `${prefab} team 0 at ${at}`); assert.ok(has(prefab, 1, mirror(at)), `${prefab} team 1 at ${mirror(at)}`); };
  both('crownstone', B['Crownstone'][0]);
  for (const p of B['Spires']) both('spire', p);
  both('fountain', B['Fountain / shop'][0]);
  both('shop', B['Fountain / shop'][1]);
  for (const lane of ['Old Causeway', 'Crownscar', 'Reedmarch']) {
    const [watch, keep, gate] = B[`${lane}: Watch, Keep, Gate`];
    both('watch', watch); both('keep', keep); both('gate', gate);
  }
  const camp = (prefab, at) => { assert.ok(has(prefab, -1, at), `${prefab} at ${at}`); assert.ok(has(prefab, -1, mirror(at)), `${prefab} at ${mirror(at)}`); };
  for (const p of B['Small camps']) camp('camp-small', p);
  camp('camp-medium', B['Medium camp'][0]);
  camp('camp-large', B['Large camp'][0]);
  const zone = (kind, at) => assert.ok(level.zones.some((z) => z.kind === kind && near(z.at, at)), `zone ${kind} at ${at}`);
  zone('lair', B['Cinder Hollow (shared)'][0]); assert.ok(has('cindermaw', -1, B['Cinder Hollow (shared)'][0]));
  zone('ford', B['Wellstone Ford (shared)'][0]); assert.ok(has('mirefin', -1, B['Wellstone Ford (shared)'][0]));
  zone('crownfall', B['Crownfall ring (shared)'][0]);
  assert.ok(level.props.some((p) => p.recipe === 'crown-ring' && near(p.at, B['Crownfall ring (shared)'][0])), 'crown ring prop at the centre');
  const lair = level.zones.find((z) => z.kind === 'lair');
  assert.equal(lair.radius, 5);
  assert.equal(level.zones.find((z) => z.kind === 'crownfall').radius, 9);
  for (const b of level.bases) assert.ok(near(b.at, b.team === 0 ? B['Crownstone'][0] : mirror(B['Crownstone'][0])));
});

test('point-symmetric around (64, 64): walk, height, entities', () => {
  for (const k of ['walk', 'height']) {
    let bad = 0, first = -1;
    for (let i = 0; i < N; i++) if (layers[k][i] !== layers[k][N - 1 - i]) { bad++; if (first < 0) first = i; }
    assert.equal(bad, 0, `${k}: ${bad} cells differ from their mirror (first cell ${first % w},${(first / w) | 0})`);
  }
  // Shared river features are a mirrored pair: the boss lair and the river guardian's ford.
  const PAIR = { cindermaw: 'mirefin', mirefin: 'cindermaw' };
  for (const e of level.entities) {
    const team = e.team === -1 ? -1 : 1 - e.team, want = PAIR[e.prefab] || e.prefab;
    const m = level.entities.find((f) => f.prefab === want && f.team === team && near(f.at, mirror(e.at), 0.01));
    assert.ok(m, `no mirror for ${e.prefab} team ${e.team} at ${e.at}`);
  }
});

test('lava participates in the ground blend and water keeps its own shore', () => {
  const { data } = groundMap(level);
  let lava = 0;
  for (let i = 0; i < N; i++) {
    if (layers.material[i] === MATERIALS.water) assert.equal(data[4 * i], 0);
    if (layers.material[i] !== MATERIALS.lava) continue;
    assert.ok(data[4 * i] > 0, 'missing lava ramp at cell ' + i);
    assert.equal(data[4 * i + 3], MATERIALS.lava);
    lava++;
  }
  assert.ok(lava > 0);
});

test('terrain joins across ramp shoulders and flat seams, retaining the cliffs beside them', () => {
  const { heightAt } = buildMapScene(level, { apron: false });
  let steps = 0, cliffs = 0;
  const check = (i, j, dx, dz) => {
    const rise = Math.abs(layers.height[i] - layers.height[j]);
    const cliff = rise > 1;
    const x = i % w, z = Math.floor(i / w);
    // Two-level cliffs can taper at a ramp end. The full plateau drop
    // must stay intact even beside a bog under the trees.
    const minDrop = rise === 2 ? 0.49 : rise * 0.5 - 0.001;
    for (const t of rise === 2 ? [0.5] : [0.01, 0.5, 0.99]) {
      const X = (x + dx + dz * t) * navCell, Z = (z + dz + dx * t) * navCell;
      const gap = Math.abs(heightAt(X - dx * 1e-6, Z - dz * 1e-6) - heightAt(X + dx * 1e-6, Z + dz * 1e-6));
      assert.ok(cliff ? gap > minDrop : gap < 0.001, 'unexpected height gap ' + gap + ' at ' + X + ',' + Z);
    }
    if (cliff) cliffs++; else if (rise === 1) steps++;
  };
  for (let i = 0; i < N; i++) {
    if (i % w + 1 < w) check(i, i + 1, 1, 0);
    if (i + w < N) check(i, i + w, 0, 1);
  }
  // Walk each lane into both bases. The old ramps had flat half-tiles
  // between each rise, visible as stripes across the road.
  for (const [x, z, dx, dz] of [[95, 10, 1, 0], [118, 33, 0, -1], [97, 31, 1, -1]]) {
    for (const mirror of [false, true]) {
      let prev = 0;
      for (let i = 0; i < 20; i++) {
        const X = x + i * navCell * dx, Z = z + i * navCell * dz;
        const y = mirror ? heightAt(Z, X) : heightAt(X, Z);
        if (prev > 0 && prev < 2) assert.ok(y > prev, 'flat or descending ramp at ' + X + ',' + Z);
        prev = y;
      }
      assert.equal(prev, 2);
    }
  }
  assert.ok(steps > 0 && cliffs > 0);
  console.log('     ' + steps + ' ramp edges, ' + cliffs + ' cliff edges');
});

const pathLength = (pts) => pts.slice(1).reduce((s, p, i) => s + Math.hypot(p[0] - pts[i][0], p[1] - pts[i][1]), 0);
test('lane lengths: middle about 140, sides about 190 (within 10%)', () => {
  const want = { crownscar: 140, 'old-causeway': 190, reedmarch: 190 };
  const got = {};
  for (const l of level.lanes) {
    got[l.id] = +pathLength(l.points).toFixed(1);
    assert.ok(Math.abs(got[l.id] - want[l.id]) <= 0.1 * want[l.id], `lane ${l.id} ${got[l.id]} vs ${want[l.id]}`);
  }
  assert.deepEqual(Object.keys(got).sort(), Object.keys(want).sort());
  console.log('     ' + JSON.stringify(got));
});

// Components of the walkable cells of region `from` that touch a walkable cell of region `to`.
const D8 = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]];
function openings(from, to) {
  const R = layers.region, Wk = layers.walk, touch = new Uint8Array(N);
  for (let i = 0; i < N; i++) {
    if (R[i] !== from || !Wk[i]) continue;
    const x = i % w, y = (i / w) | 0;
    for (const [dx, dy] of D8) {
      const nx = x + dx, ny = y + dy;
      if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
      const j = ny * w + nx;
      if (Wk[j] && to(R[j])) { touch[i] = 1; break; }
    }
  }
  let n = 0;
  const seen = new Uint8Array(N), q = [];
  for (let i = 0; i < N; i++) {
    if (!touch[i] || seen[i]) continue;
    n++; seen[i] = 1; q.push(i);
    while (q.length) {
      const c = q.pop(), x = c % w, y = (c / w) | 0;
      for (const [dx, dy] of D8) {
        const nx = x + dx, ny = y + dy, j = ny * w + nx;
        if (nx >= 0 && ny >= 0 && nx < w && ny < h && touch[j] && !seen[j]) { seen[j] = 1; q.push(j); }
      }
    }
  }
  return n;
}

test('each jungle: 2 entrances from each neighbor lane, 1 to the river, no other openings', () => {
  const NB = { 'ashfern-wood': ['old-causeway', 'crownscar'], 'kilnmoor-ruins': ['crownscar', 'reedmarch'],
    'glowcap-hollow': ['crownscar', 'old-causeway'], shardfen: ['crownscar', 'reedmarch'] };
  const secretRegions = new Set(places.SECRET_PATHS.map((s) => s.region));
  const report = {};
  for (const [jungle, lanes] of Object.entries(NB)) {
    const J = regionOf[jungle];
    for (const lane of lanes) {
      const n = openings(J, (r) => r === regionOf[lane]);
      report[`${jungle}>${lane}`] = n;
      assert.equal(n, 2, `${jungle} to ${lane}: ${n} entrances`);
    }
    const river = openings(J, (r) => r === regionOf.silverrun);
    assert.equal(river, 1, `${jungle} to the river: ${river}`);
    const allowed = new Set([J, regionOf.silverrun, ...lanes.map((l) => regionOf[l]), ...secretRegions]);
    const other = openings(J, (r) => !allowed.has(r));
    assert.equal(other, 0, `${jungle}: ${other} openings to other places`);
  }
  console.log('     ' + JSON.stringify(report));
});

test('secret paths: 2 tiles wide and brushed the whole way', () => {
  assert.equal(places.SECRET_PATHS.length, 4);
  const R = layers.region, Wk = layers.walk, Br = layers.brush;
  for (const s of places.SECRET_PATHS) {
    const def = level.secrets.find((x) => x.id === s.id);
    assert.ok(def, `level secret ${s.id}`);
    assert.equal(def.width, 2);
    let cells = 0, unbrushed = 0, blocked = 0;
    for (let i = 0; i < N; i++) if (R[i] === s.region) { cells++; if (!Br[i]) unbrushed++; if (!Wk[i]) blocked++; }
    assert.ok(cells > 0, `${s.id} has cells`);
    assert.equal(unbrushed, 0, `${s.id}: ${unbrushed} cells without brush`);
    assert.equal(blocked, 0, `${s.id}: ${blocked} blocked cells`);
    // Cross-sections in the middle: walkable run across the path is 2 tiles (4 cells, +-1).
    const pts = def.points, len = pathLength(pts);
    const runs = [];
    for (const t of [0.35, 0.45, 0.55, 0.65]) {
      let d = t * len, k = 1;
      while (k < pts.length - 1 && d > Math.hypot(pts[k][0] - pts[k - 1][0], pts[k][1] - pts[k - 1][1])) { d -= Math.hypot(pts[k][0] - pts[k - 1][0], pts[k][1] - pts[k - 1][1]); k++; }
      const a = pts[k - 1], b = pts[k], L = Math.hypot(b[0] - a[0], b[1] - a[1]), ux = (b[0] - a[0]) / L, uz = (b[1] - a[1]) / L;
      const cx = a[0] + ux * d, cz = a[1] + uz * d;
      let run = 0;
      for (let o = -3; o <= 3; o += 0.05) {
        const x = cx - uz * o, z = cz + ux * o, i = Math.floor(z / navCell) * w + Math.floor(x / navCell);
        if (Wk[i]) run++;
      }
      runs.push(+(run * 0.05).toFixed(2));
    }
    for (const r of runs) assert.ok(r >= 1.5 && r <= 2.6, `${s.id} cross-section ${r} tiles`);
    console.log(`     ${s.id}: ${cells} cells, length ${len.toFixed(1)}, widths ${runs.join(' ')}`);
  }
});

test('prop recipes for every listed prop, and they validate', () => {
  const NEED = [
    // props-trees
    'pine', 'bent-tree', 'ash-tree', 'dead-tree', 'mushroom-tree', 'veil-tree',
    // props-rocks (boulder, mossy cluster, black glass, three crystals)
    'boulder', 'mossy-rocks', 'glass-rock', 'crystal-teal', 'crystal-violet', 'crystal-sky',
    // props-ruins
    'ruin-arch', 'ivy-wall', 'milestone', 'ruin-kiln', 'stone-bridge', 'plank-bridge',
    // props-bridges
    'plank-road', 'root-bridge',
    // lights and plants, the Crown ring
    'lamp-post', 'brazier', 'torch', 'pod-lantern', 'reeds', 'mushrooms', 'crown-ring',
  ];
  for (const id of NEED) {
    assert.ok(props.IDS.includes(id), `IDS lists ${id}`);
    assert.ok(props.RECIPES[id], `recipe ${id}`);
  }
  const bad = [];
  for (const id of props.IDS) {
    const r = props.RECIPES[id];
    if (!r) { bad.push(`${id}: missing`); continue; }
    if (r.id !== id) bad.push(`${id}: id is ${r.id}`);
    for (const e of validateRecipe(r)) bad.push(`${id}: ${e}`);
  }
  assert.deepEqual(bad, []);
  // Every prop in the level has a recipe.
  const used = new Set(level.props.map((p) => p.recipe));
  for (const id of used) assert.ok(props.RECIPES[id], `level prop ${id} has a recipe`);
  console.log(`     ${props.IDS.length} recipes; level uses ${used.size}`);
});

test('places, moods, weather and palettes are complete', () => {
  assert.equal(places.PLACES.length, 13);
  assert.deepEqual(places.PLACES.map((p) => p.id), [...places.PLACE_IDS]);
  const MOOD = ['dawn', 'day', 'dusk', 'night'];
  const regions = new Set(layers.region);
  for (const p of places.PLACES) {
    assert.ok(MOOD.includes(p.signatureMood), `${p.id} mood`);
    assert.ok(regions.has(p.region), `${p.id} region ${p.region} is painted`);
    assert.ok(Array.isArray(p.lights) && p.lights.length, `${p.id} lights`);
    assert.ok(Array.isArray(p.view) && p.view.length === 2, `${p.id} view spot`);
    assert.ok(moods.MOODS[p.id], `MOODS ${p.id}`);
    const pal = palettes.PALETTES[p.id];
    assert.ok(pal && pal.colors.length <= 48 && pal.colors.length >= 30, `${p.id} palette ${pal && pal.colors.length}`);
    for (const c of ['#5fd85f', '#ff4b4b', '#ffe066', '#4a8aff', '#0b0e24']) assert.ok(pal.colors.includes(c), `${p.id} keeps ${c}`);
    for (const r of pal.ramps) for (const c of r.colors) assert.ok(pal.colors.includes(c), `${p.id} ramp ${r.name} color ${c} in palette`);
  }
  // Weather shares (BIBLE 11): clear 60, rain 25, mist 15.
  const pick = weather.WEATHER.filter((x) => x.chance);
  assert.deepEqual(pick.map((x) => [x.id, x.chance]), [['clear', 0.6], ['rain', 0.25], ['mist', 0.15]]);
  const counts = {};
  let s = 7;
  const rng = { float: () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; } };
  for (let c = 0; c < 4000; c++) { const id = weather.pickWeather(c, rng); counts[id] = (counts[id] || 0) + 1; }
  assert.ok(Math.abs(counts.clear / 4000 - 0.6) < 0.04 && Math.abs(counts.rain / 4000 - 0.25) < 0.04 && Math.abs(counts.mist / 4000 - 0.15) < 0.04, JSON.stringify(counts));
  assert.ok(weather.LIFE.length >= 7, 'ambient life species');
  for (const l of weather.LIFE) for (const p of l.places) assert.ok(places.PLACE_IDS.includes(p), `${l.species} place ${p}`);
  console.log('     weather ' + JSON.stringify(counts));
});

console.log(`\n${passed} passed, ${failed} failed`);
if (failed) process.exit(1);
