// R5 P5E node checks for the scene's animation hooks (game/view/scene.js), on the stand-in world with a
// stub renderer: the recall loop on every tick of a recall channel, creep flinches on an hp drop, and the
// teamfight read (bars at half alpha and no team rim for crowded units that are not the player or its target).
// Run: node qa/hollow-crown/scene-anim.test.mjs
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(here, '../..');
const A = await import('../../public/hollow-crown/engine/anim/index.js');
const S = await import('../../public/hollow-crown/game/view/scene.js');
const { CONFIG } = await import('../../public/hollow-crown/engine/core/index.js');
const DESIGN = path.join(ROOT, 'games/hollow-crown/design/anim');
const tables = A.mergeTables(fs.readdirSync(DESIGN).filter((f) => f.endsWith('.json')).sort()
  .map((f) => A.loadPoseTables(JSON.parse(fs.readFileSync(path.join(DESIGN, f), 'utf8')))));

// Stub renderer: records the last draw list's unit opts by object id.
function stubRenderer() {
  let meshes = 0, rows = 0;
  const r = {
    teams: new Map(),
    uploadMesh: () => ++meshes,
    boneRow: () => rows++,
    writeBones: () => {},
    submit: () => { rows = 0; },
    addLights: () => {},
    drawEffects: (fx) => { r.bars = fx.bars.map((b) => ({ ...b })); r.decals = fx.decals.slice(); },
  };
  return r;
}

let passed = 0, failed = 0;
const check = (name, fn) => {
  try { fn(); passed++; console.log('ok   ' + name); }
  catch (e) { failed++; console.log('FAIL ' + name + '\n     ' + (e && e.message)); }
};
const DT = CONFIG.dt;

function setup() {
  const R = stubRenderer();
  const view = S.createSceneView(R);
  view.setAnimTables(tables.units);
  const w = S.createStandinWorld(64);
  view.setWorld(w);
  return { R, view, w };
}
// One sim tick and one drawn frame at the tick (alpha 1).
const tick = (view, w, extra = {}) => { w.step(DT); return view.draw(1, { dt: DT, tick: w.tick, ...extra }); };

check('contact shade follows the interpolated fighter, under aim marks, and clears with the fighter', () => {
  const { R, view, w } = setup();
  const hero = w.spawn('hero', 0, 10, 12);
  w.spawn('structure', 0, 11, 12);
  w.f.px[hero] = 8;
  w.f.pz[hero] = 6;
  const aim = { shape: 'ring', x: 10, z: 11, r: 3 };
  view.draw(0.5, { decals: [aim] });
  assert.equal(R.decals.length, 2);
  const shade = R.decals[0];
  assert.equal(shade.shape, 'contact');
  assert.deepEqual([shade.x, shade.z], [9, 9]);
  assert.equal(R.decals[1], aim);
  view.draw(1);
  assert.equal(R.decals[0], shade);
  assert.deepEqual([shade.x, shade.z], [10, 12]);
  w.f.alive[hero] = 0;
  view.draw(1);
  assert.equal(R.decals.length, 0);
});

const { MAP_SCENES } = await import('../../public/hollow-crown/game/view/map-scenes.js');
check('the fight scene keeps all ten heroes on patrol for ten minutes', () => {
  const w = S.createStandinWorld(), f = w.f, movers = [];
  for (const [kind, team, x, z, opts] of MAP_SCENES['match-fight']().units) {
    if (opts.range) movers.push(w.count);
    w.spawn(kind, team, x, z, opts);
  }
  assert.equal(movers.length, 10);
  w.settle();
  for (let tick = 0; tick < 600 * CONFIG.hz; tick++) {
    w.step(CONFIG.dt);
    for (const i of movers) {
      const d = Math.hypot(f.x[i] - f.home[i * 2], f.z[i] - f.home[i * 2 + 1]);
      assert.ok(d <= f.range[i] + 1, 'hero drifted outside the patrol and turning arc');
    }
  }
});

check('recall: the hero plays its recall loop on every tick from recallStart to recalled, then idles', () => {
  const { view, w } = setup();
  const h = w.spawn('hero', 0, 10, 10);
  for (let k = 0; k < 10; k++) tick(view, w);
  assert.equal(view.animOf(h).clip, 'idle');
  assert.equal(view.recallEvent('recallStart', h), h);
  const seconds = 3, n = Math.round(seconds / DT);
  let ok = 0;
  for (let k = 0; k < n; k++) { tick(view, w); if (view.animOf(h).clip === 'recall') ok++; }
  console.log(`     recall clip on ${ok} of ${n} ticks of the channel`);
  assert.equal(ok, n);
  view.recallEvent('recalled', h);
  for (let k = 0; k < 10; k++) tick(view, w);
  assert.equal(view.animOf(h).clip, 'idle');
});

check('recall: recallCancel ends the loop; a moving hero goes back to its run', () => {
  const { view, w } = setup();
  const h = w.spawn('hero', 0, 10, 10, { vx: 3, range: 6 });
  for (let k = 0; k < 10; k++) tick(view, w);
  view.recallEvent('recallStart', h);
  for (let k = 0; k < 20; k++) tick(view, w);
  assert.equal(view.animOf(h).clip, 'recall');
  view.recallEvent('recallCancel', h);
  for (let k = 0; k < 10; k++) tick(view, w);
  assert.equal(view.animOf(h).clip, 'run');
});

check('creeps flinch on an hp drop (hurt clip as an additive layer), at most once per 0.4 s', () => {
  const { view, w } = setup();
  const kinds = ['creep', 'caster', 'siege'];
  const ids = kinds.map((k, n) => w.spawn(k, n % 2, 10 + n * 3, 10, { hpMax: 300 }));
  for (let k = 0; k < 5; k++) tick(view, w);
  for (let k = 0; k < 30; k++) { for (const i of ids) w.f.hp[i] -= 5; tick(view, w); }
  for (const i of ids) {
    const a = view.animOf(i);
    console.log(`     ${a.unit}: ${a.flinches} flinches in 1 s of steady damage`);
    assert.ok(a.flinches >= 2 && a.flinches <= 3, `${a.unit} ${a.flinches}`);
  }
});

check('teamfight: in a crowd of 6+ units only the player and its target keep full bars and team rims', () => {
  const { R, view, w } = setup();
  const ids = [];
  for (let n = 0; n < 8; n++) ids.push(w.spawn(n < 2 ? 'hero' : 'creep', n % 2, 10 + (n % 4) * 0.9, 10 + Math.floor(n / 4) * 0.9));
  const far = w.spawn('creep', 1, 30, 30);
  const self = ids[0], target = ids[1];
  tick(view, w, { self, target });
  const st = view.draw(1, { dt: 0, tick: w.tick, self, target });
  assert.equal(st.crowd, 8, `crowd ${st.crowd}`);
  assert.equal(st.dimmed, 6, `dimmed ${st.dimmed}`);
  assert.ok(!view.crowdOf(far));
  const alphas = R.bars.map((b) => b.alpha);
  const full = alphas.filter((a) => a === 1).length, half = alphas.filter((a) => a <= 0.5).length;
  console.log(`     bars: ${full} full, ${half} at <= 0.5 alpha`);
  assert.equal(half, 6);
  assert.equal(full, 3); // the player, its target and the far creep
  // with 5 units together nothing dims
  const v2 = setup();
  for (let n = 0; n < 5; n++) v2.w.spawn('creep', n % 2, 10 + n * 0.5, 10);
  const st2 = tick(v2.view, v2.w, { self: 0 });
  assert.equal(st2.dimmed, 0);
});

console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
