// Effects checks (package G6). Node part first (no browser), then headless Chromium on the effect viewer
// (public/hollow-crown/game/fx/viewer.html, which wires createFx into the game frame like GI does).
// Run (site served on 8765): node qa/hollow-crown/fx.e2e.mjs
// Env: SITE_URL (default http://127.0.0.1:8765), SHOTS (default games/hollow-crown/log/shots/g6), ONLY=node
// (skip the browser part).
// Node:
//  1. every ability of the six heroes (24), both basic bolts, creep, tower and monster shots, hits, deaths,
//     building stages and collapse, Cindermaw and Cairnback attacks, Hold Fast, recall, level up exist
//  2. every particle spec is whole-pixel (1 to 4), cut or add, palette hex colors; every part names a spec
//  3. every glowing effect brings a light pool, and every light is stepped (3 or 4 rings)
//  4. every effect plays to its end in node without an error and under 4000 particles
//  5. sim and rule events map to effects (cast, shots, hits, deaths, stages, land, channel end, toggle,
//     Hold Fast, telegraphs, recall)
//  6. weather (rain, mist, ash, spores, wind) and ambient life (all 8 species, fleeing) run
// Browser:
//  7. each locked FX strip's effect recorded as a frame strip, saved next to the reference for the critic;
//     every glowing frame has stepped fx light pools
//  8. no particle is blended across two pixels (cut particles at sub-texel spots, palette, dither and
//     glow off: every pixel of the test color is exact)
//  9. the `fight` scene with effects spammed: at most 4000 particles and 256 lights; fx CPU time reported
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const SITE = process.env.SITE_URL || 'http://127.0.0.1:8765';
const SHOTS = process.env.SHOTS || path.join(ROOT, 'games/hollow-crown/log/shots/g6');
const REFS = path.join(ROOT, 'games/hollow-crown/refs/locked/ui-fx');
const GAME = path.join(ROOT, 'public/hollow-crown/game');

let passed = 0, failed = 0;
async function check(name, fn) {
  // ONLY=node: node checks only; ONLY=strips: the strip check only
  if (process.env.ONLY === 'strips' && !/^7 /.test(name)) return;
  try { await fn(); passed++; console.log('ok   ' + name); } catch (e) { failed++; console.log('FAIL ' + name + '\n     ' + String(e && e.stack ? e.message : e).split('\n').join('\n     ')); }
}

const ONLY = process.env.ONLY || '';
const M = await import(path.join(GAME, 'fx/index.js'));
const C = await import(path.join(GAME, 'content/index.js'));
const { FX, SPECS, checkSpec, hasPool, createFx, createWeather, createLife, normalize } = M;
const specOf = (s) => (typeof s === 'string' ? SPECS[s] : s);
const allParts = (d) => { const out = []; const walk = (ps) => { for (const p of ps || []) { out.push(p); if (p.parts) walk(p.parts); } }; walk(d.parts); return out; };
const sinkNew = () => ({ lights: [], decals: [], shakes: 0, shake() { this.shakes++; } });

// ---------------- node ----------------
const ABILITY_IDS = C.HERO_IDS.flatMap((h) => ['q', 'w', 'e', 'r'].map((k) => `${h}.${k}`));
const REQUIRED = [
  ...ABILITY_IDS,
  'bolt.ember', 'bolt.veil', 'shot.sparkslinger', 'shot.sporecaster', 'shot.bellows-ram', 'shot.geode-beetle',
  'shot.tower.ember', 'shot.tower.veil', 'shot.lampmoth', 'shot.mirefin',
  'hit.warm', 'hit.cool', 'hit.stone', 'hit.claw', 'hit.building.ember', 'hit.building.veil',
  'death.ember', 'death.spore', 'death.shard', 'death.hero.ember', 'death.hero.veil', 'death.beast', 'death.moth', 'death.mirefin', 'death.cindermaw',
  'stage.ember', 'stage.veil', 'collapse.ember', 'collapse.veil', 'collapse.crownstone.ember', 'collapse.crownstone.veil',
  'cindermaw.maul', 'cindermaw.spit:telegraph', 'cindermaw.quake:telegraph', 'cairnback.slam:telegraph',
  'holdFast.ember', 'holdFast.veil', 'recall', 'recall:arrive', 'levelUp', 'respawn', 'wren.trait',
];

await check(`1 effects exist for all ${ABILITY_IDS.length} abilities and every shared, death, building and boss effect`, () => {
  assert.equal(ABILITY_IDS.length, C.HERO_IDS.length * 4); // R6: 16 heroes, 64 abilities
  const missing = REQUIRED.filter((id) => !FX[id]);
  assert.deepEqual(missing, [], 'missing: ' + missing.join(', '));
  // every helper an effect names (shot, impact, land, play) exists too
  const refs = [];
  for (const [id, d] of Object.entries(FX)) {
    for (const k of ['shot', 'impact', 'land']) if (d[k] && !FX[d[k]]) refs.push(`${id}.${k} -> ${d[k]}`);
    for (const p of allParts(d)) { if (p.play && !FX[p.play]) refs.push(`${id} play ${p.play}`); if (p.shot && !FX[p.shot]) refs.push(`${id} shot ${p.shot}`); }
  }
  assert.deepEqual(refs, []);
  console.log(`     ${Object.keys(FX).length} effects`);
});

await check('2 particle specs are whole pixels, cut or add, hex colors; every part names a known spec', () => {
  const errs = [];
  for (const [k, s] of Object.entries(SPECS)) errs.push(...checkSpec(s, k));
  for (const [id, d] of Object.entries(FX)) for (const p of allParts(d)) if (p.emit && !specOf(p.emit)) errs.push(`${id}: unknown spec ${p.emit}`);
  assert.deepEqual(errs, []);
});

await check('3 every glowing effect has a light pool, and every light is stepped (3 or 4 rings)', () => {
  const glows = (d) => allParts(d).some((p) => p.draw || (p.emit && specOf(p.emit).blend === 'add'));
  // R6 integration: ':aim' windup glyphs are unlit UI marks in the viewer's side colour (P6A), so they bring no pool.
  const noPool = Object.entries(FX).filter(([id, d]) => !d.aim && !id.endsWith(':aim') && glows(d) && !hasPool(d)).map(([id]) => id);
  const bad = [];
  for (const [id, d] of Object.entries(FX)) for (const p of allParts(d)) if (p.light && p.light.steps !== 3 && p.light.steps !== 4) bad.push(id);
  assert.deepEqual(noPool, [], 'no pool: ' + noPool.join(', '));
  assert.deepEqual(bad, [], 'unstepped: ' + bad.join(', '));
});

await check('4 every effect plays to its end in node, under 4000 particles, lights stepped', () => {
  const fx = createFx({});
  let maxP = 0, maxL = 0;
  for (const id of Object.keys(FX)) {
    const life = Math.min(12, normalize(FX[id]).life);
    const h = fx.play(id, { x: 4, z: 0, fromX: 0, fromZ: 0, rank: 3 });
    // run to the end, helpers it plays included (a landing, an impact); a toggle is turned off at 2 s
    for (let t = 0; (t < life + 0.5 || fx.stats().active > 0) && t < 15; t += 1 / 30) {
      if ((FX[id].toggle || FX[id].mark) && t >= 2) fx.stop(h);
      const s = sinkNew();
      fx.update(1 / 30, s);
      maxP = Math.max(maxP, fx.stats().particles); maxL = Math.max(maxL, s.lights.length);
      for (const l of s.lights) assert.ok(l.steps === 3 || l.steps === 4, id + ' light steps');
    }
    assert.equal(fx.stats().active, 0, id + ' did not end');
    fx.clear();
  }
  assert.ok(maxP <= 4000, 'particles ' + maxP);
  console.log(`     one effect at a time: at most ${maxP} particles, ${maxL} lights`);
});

await check('5 sim and rule events map to effects', () => {
  // A tiny fake world: units 1..9 at fixed places; 50+ are shots.
  const P = { 1: [0, 0], 2: [5, 0], 3: [8, 2], 4: [10, 10], 50: [1, 0], 51: [2, 0] };
  const INFO = {
    1: { kind: 'brannoc', team: 0, faction: 'emberhold', hero: true, ranged: false },
    2: { kind: 'gorrum', team: 1, faction: 'veilwood', hero: true, ranged: false },
    3: { kind: 'sparkslinger', team: 0, faction: 'emberhold', ranged: true },
    4: { kind: 'watch', team: 1, structure: true, hp: 1000, hpMax: 1600 },
    50: { ability: 'sela.q', target: -1, rank: 2 }, 51: { ability: null, target: 2 },
  };
  const fx = createFx({ sim: true, pos: (id, o) => { const p = P[id]; if (!p) return false; o[0] = p[0]; o[1] = 0; o[2] = p[1]; return true; }, info: (id) => INFO[id] || null, structures: (team) => (team === 1 ? [4] : []) });
  const playing = () => { const out = []; fx.player.stopWhere((I) => { out.push(I.def.id); return false; }); return out; };
  const tick = (n = 1) => { for (let k = 0; k < n; k++) fx.update(1 / 30, sinkNew()); };
  // every ability cast plays its effect
  for (const id of ABILITY_IDS) { fx.onSimEvent({ unit: 1, ability: id, x: 3, z: 0, target: 2, rank: 1 }, 'cast'); }
  let p = playing();
  const missing = ABILITY_IDS.filter((id) => !p.includes(id));
  assert.deepEqual(missing, [], 'casts without effect: ' + missing);
  // in a match the cast does not fire its own shot; the sim's projectile does
  assert.ok(!p.includes('sela.q:bolt'), 'shot fired by the cast in sim mode');
  fx.clear();
  fx.onSimEvent({ id: 50, kind: 0, owner: 1, x: 1, z: 0 }, 'projectile');
  fx.onSimEvent({ id: 51, kind: 1, owner: 3, x: 2, z: 0 }, 'projectile');
  p = playing();
  assert.ok(p.includes('sela.q:bolt') && p.includes('shot.sparkslinger'), 'projectile shots: ' + p);
  fx.onSimEvent({ id: 50, target: 2, x: 5, z: 0 }, 'projectileHit');
  tick(3);
  p = playing();
  assert.ok(p.includes('sela.q:hit') && !p.includes('sela.q:bolt'), 'impact replaces the shot: ' + p);
  // deaths by faction and kind
  fx.clear();
  fx.onSimEvent({ target: 1, source: 2, kind: 0, team: 0 }, 'killed');
  fx.onSimEvent({ target: 2, source: 1, kind: 0, team: 1 }, 'killed');
  fx.onSimEvent({ target: 4, source: 1, kind: 0, team: 1 }, 'killed');
  p = playing();
  assert.ok(p.includes('death.hero.ember') && p.includes('death.hero.veil') && p.includes('collapse.veil'), 'deaths: ' + p);
  // building stage at 66% and 33%, once each
  fx.clear();
  INFO[4].hp = 1000; fx.onSimEvent({ source: 3, target: 4, amount: 10, flags: 1 }, 'damaged');
  INFO[4].hp = 990; fx.onSimEvent({ source: 3, target: 4, amount: 10, flags: 1 }, 'damaged');
  INFO[4].hp = 500; fx.onSimEvent({ source: 3, target: 4, amount: 10, flags: 1 }, 'damaged');
  assert.equal(playing().filter((x) => x === 'stage.veil').length, 2, 'two stages');
  // melee hit
  fx.clear();
  fx.onSimEvent({ source: 2, target: 1, amount: 50, flags: 1 | 8 }, 'damaged');
  assert.ok(playing().includes('hit.stone'), 'melee hit');
  // Furnace Drop: the landing plays on the sim land event
  fx.clear();
  fx.onSimEvent({ unit: 1, ability: 'brannoc.r', x: 6, z: 0, target: -1, rank: 1 }, 'cast');
  tick(25);
  assert.ok(!playing().includes('brannoc.r:land'), 'land before the land event');
  fx.onSimEvent({ unit: 1 }, 'land');
  assert.ok(playing().includes('brannoc.r:land'), 'land');
  // channel end stops Wickstorm; Overgrowth toggles
  fx.clear();
  fx.onSimEvent({ unit: 1, ability: 'sela.r', x: 6, z: 0, target: -1, rank: 1 }, 'cast');
  fx.onSimEvent({ unit: 1 }, 'channelEnd'); tick(12);
  assert.ok(!playing().includes('sela.r'), 'channel end');
  fx.onSimEvent({ unit: 2, ability: 'gorrum.e', x: 0, z: 0, target: -1, rank: 1 }, 'cast'); tick(30);
  assert.ok(playing().includes('gorrum.e'), 'toggle on');
  fx.onSimEvent({ unit: 2, ability: 'gorrum.e', x: 0, z: 0, target: -1, rank: 1 }, 'cast'); tick(12);
  assert.ok(!playing().includes('gorrum.e'), 'toggle off');
  // rule events
  fx.clear();
  fx.onSimEvent({ team: 1 }, 'holdFast');
  fx.onSimEvent({ unit: 9, ability: 'cindermaw.spit', x: 3, z: 3, radius: 1.8, seconds: 0.8 }, 'telegraph');
  fx.onSimEvent({ unit: 9, ability: 'cindermaw.quake', x: 3, z: 3, radius: 6, seconds: 1 }, 'telegraph');
  fx.onSimEvent({ unit: 9, ability: 'cairnback.slam', x: 3, z: 3, radius: 2, seconds: 0.6 }, 'telegraph');
  fx.onSimEvent({ unit: 1 }, 'heatBurst');
  fx.onSimEvent({ unit: 1, level: 2 }, 'levelUp');
  fx.onSimEvent({ unit: 1 }, 'recall');
  fx.onAnimEvent({ tick: 1, id: 2, name: 'footL', clip: 'run', t: 0.1 });
  p = playing();
  for (const id of ['holdFast.veil', 'cindermaw.spit:telegraph', 'cindermaw.quake:telegraph', 'cairnback.slam:telegraph', 'brannoc.e', 'levelUp', 'recall', 'step.dust']) assert.ok(p.includes(id), 'rule event ' + id + ' in ' + p);
  fx.onSimEvent({ unit: 1, x: 0, z: 0 }, 'recalled'); tick(12);
  assert.ok(!playing().includes('recall') && playing().includes('recall:arrive'), 'recall end');
});

await check('6 weather (rain, mist, ash, spores, wind) and ambient life (8 species) run', () => {
  const fx = createFx({});
  const place = { v: 'reedmarch' };
  const view = { rect: [20, 20, 50, 40], mood: 'night', placeAt: () => place.v, water: (x) => x > 40, heightAt: () => 0,
    warm: [{ x: 30, y: 2, z: 30 }], perches: [{ x: 30, y: 4, z: 25 }], smokers: [{ x: 25, y: 3, z: 30 }], units: { n: 0, xz: new Float32Array(2) } };
  const run = (n) => { let s; for (let k = 0; k < n; k++) { s = sinkNew(); fx.update(1 / 30, s, view); } return s; };
  fx.weather('rain');
  const held0 = fx.ambient.held.count; run(30);
  assert.ok(fx.ambient.held.count - held0 > 200, 'rain streaks ' + fx.ambient.held.count);
  fx.weather('mist'); run(5);
  assert.ok(fx.ambient.held.count > 50, 'mist pixels ' + fx.ambient.held.count);
  fx.weather('clear');
  // ash near the Cinder Hollow (36, 36, r 14)
  const before = fx.ambient.flying.count; run(30);
  assert.ok(fx.ambient.flying.count > before, 'ash');
  // spores at night in a Veilwood jungle; wind on the Old Causeway
  place.v = 'glowcap-hollow'; view.rect = [80, 80, 110, 100]; fx.clear(); run(30);
  assert.ok(fx.ambient.flying.count > 0, 'spores');
  place.v = 'old-causeway'; fx.clear(); const s = run(5);
  assert.equal(s.weather.wind, 2, 'wind strength');
  // life: every species appears in its place and mood
  const seen = new Set();
  const tries = [['reedmarch', 'night'], ['silverrun', 'day'], ['old-causeway', 'day'], ['ashfern-wood', 'day'], ['mossvault', 'night'], ['kilnreach', 'night']];
  for (const [pl, mood] of tries) {
    place.v = pl; view.mood = mood; view.rect = [20, 20, 50, 40]; fx.clear();
    run(90);
    for (const c of fx.lifeSys.critters || []) if (c.on) seen.add(c.kind);
  }
  assert.ok(fx.lifeSys.critters, 'life exposes critters');
  const want = ['crow', 'firefly', 'frog', 'silver-fish', 'moth', 'rabbit', 'glow-beetle'];
  assert.deepEqual(want.filter((k) => !seen.has(k)), [], 'species seen: ' + [...seen]);
  // smoke from a chimney
  place.v = 'kilnreach'; view.mood = 'day'; fx.clear(); run(60);
  assert.ok(fx.ambient.flying.count > 0, 'chimney smoke');
  // flee: a unit walks onto the frogs; they hop away and are gone in under a second
  place.v = 'silverrun'; view.mood = 'day'; fx.clear(); run(120);
  const frogs = () => fx.lifeSys.critters.filter((c) => c.on && c.kind === 'frog');
  assert.ok(frogs().length > 0, 'frogs');
  const f0 = frogs()[0];
  view.units = { n: 1, xz: new Float32Array([f0.x + 0.5, f0.z]) };
  run(1);
  assert.equal(f0.s, 1, 'frog flees');
  run(30);
  assert.ok(!f0.on || f0.kind !== 'frog' || f0.s !== 1, 'fled frog gone');
  // a tower hit lifts the crows
  place.v = 'old-causeway'; view.mood = 'day'; view.units = { n: 0, xz: new Float32Array(2) }; fx.clear(); run(120);
  const crows = fx.lifeSys.critters.filter((c) => c.on && c.kind === 'crow');
  assert.ok(crows.length > 0, 'crows');
  fx.lifeSys.flock(30, 25, 20);
  assert.ok(crows.every((c) => c.s === 1), 'flock lifts off');
  // the factories also stand alone
  assert.equal(typeof createWeather({}).set, 'function');
  assert.equal(typeof createLife({}).flock, 'function');
});

await check('6b R1 fixes: ambient ceiling, effects keep room, Regent\'s Ember mark, Lampsnuffer impact on the cast tick', () => {
  // weather and life stay under their own ceiling (1500) and effects still get room (CR-perf 10)
  const view = { rect: [0, 0, 60, 40], mood: 'night', placeAt: () => 'reedmarch', water: (x) => x > 40, heightAt: () => 0,
    warm: [{ x: 30, y: 2, z: 30 }], perches: [], smokers: [{ x: 25, y: 3, z: 30 }], units: { n: 0, xz: new Float32Array(2) } };
  const fx = createFx({ ambientMax: M.AMBIENT_MAX });
  fx.weather('mist');
  let maxAmb = 0;
  for (let k = 0; k < 90; k++) { fx.update(1 / 30, sinkNew(), view); maxAmb = Math.max(maxAmb, fx.stats().ambient); }
  fx.weather('rain');
  for (let k = 0; k < 90; k++) { fx.update(1 / 30, sinkNew(), view); maxAmb = Math.max(maxAmb, fx.stats().ambient); }
  assert.ok(maxAmb <= M.AMBIENT_MAX, 'ambient ' + maxAmb);
  for (const id of ['oriel.r', 'wren.r', 'brannoc.r', 'gorrum.r', 'sela.r', 'death.cindermaw', 'collapse.crownstone.ember']) fx.play(id, { x: 20, z: 20, fromX: 16, fromZ: 20, rank: 3 });
  let maxEff = 0, maxAll = 0;
  for (let k = 0; k < 30; k++) { fx.update(1 / 30, sinkNew(), view); const st = fx.stats(); maxEff = Math.max(maxEff, st.effects); maxAll = Math.max(maxAll, st.particles); assert.ok(st.ambient <= M.AMBIENT_MAX); }
  assert.ok(maxEff > 1500, 'effects had room: ' + maxEff);
  assert.ok(maxAll <= 4000, 'all stores ' + maxAll);
  const st = fx.stats();
  for (const k of ['effects', 'ambient', 'view']) assert.equal(typeof st[k], 'number', 'stats.' + k);
  console.log(`     ambient at most ${maxAmb} (ceiling ${M.AMBIENT_MAX}); effects at most ${maxEff}; all stores at most ${maxAll}`);
  // Regent's Ember: one crown per unit, idempotent, ended by mark(false), a status event or death
  const P = { 1: [3, 3] };
  const fx2 = createFx({ sim: true, pos: (id, o) => { const p = P[id]; if (!p) return false; o[0] = p[0]; o[1] = 0; o[2] = p[1]; return true; }, info: (id) => (P[id] ? { kind: 'brannoc', team: 0, hero: true } : null) });
  const count = (id) => { let n = 0; fx2.player.stopWhere((I) => { if (I.def.id === id && I.stopAt === Infinity) n++; return false; }); return n; };
  fx2.mark(1, 'regents-ember', true); fx2.mark(1, 'regents-ember', true);
  for (let k = 0; k < 10; k++) fx2.update(1 / 30, sinkNew());
  assert.equal(count('mark.regentsEmber'), 1, 'one crown');
  assert.ok(fx2.stats().held > 10, 'crown pixels drawn ' + fx2.stats().held);
  fx2.mark(1, 'regents-ember', false);
  assert.equal(count('mark.regentsEmber'), 0, 'crown ended');
  fx2.onSimEvent({ unit: 1, status: 'regents-ember' }, 'statusApplied');
  assert.equal(count('mark.regentsEmber'), 1, 'status event starts it');
  fx2.onSimEvent({ target: 1, source: 2, team: 0 }, 'killed');
  assert.equal(count('mark.regentsEmber'), 0, 'death ends it');
  // Lampsnuffer: the sim deals damage at the cast tick, so the impact (wings, sparks, light) is at t = 0
  // and the dive is a windup effect from castStart (CR-motion 5)
  const d = normalize(FX['mirrow.r']);
  const impact = d.parts.filter((p) => p.at === 'target' && (p.draw || p.emit || p.light));
  assert.equal(Math.min(...impact.map((p) => p.t)), 0, 'impact at t = 0');
  assert.ok(d.parts.some((p) => p.t === 0 && p.draw && p.at === 'target'), 'wings at the cast');
  assert.ok(FX['mirrow.r:windup'] && FX['mirrow.r:windup'].windup, 'dive in the windup');
  assert.ok(normalize(FX['mirrow.r:windup']).life <= 0.25 + 1e-9, 'dive ends by the cast point (0.25 s)');
});

// ---------------- browser ----------------
if (process.env.ONLY !== 'node') {
  const require = createRequire(import.meta.url);
  const { chromium } = require('playwright');
  fs.mkdirSync(SHOTS, { recursive: true });
  const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  await page.goto(SITE + '/hollow-crown/game/fx/viewer.html?test&scene=clash-night');
  await page.waitForFunction(() => window.__fx && window.__hc, null, { timeout: 90000 });
  await page.evaluate(async () => { await window.__fx.ready; });

  // Strips: id, reference, frames, k (our pixel scale in the cell), play options, frame times, crop centre.
  const STRIPS = [
    { name: 'brannoc-furnace-drop', id: 'brannoc.r', n: 5, k: 2, at: { dx: 0, from: [-5, 0] }, times: [0.45, 0.62, 1.1, 2.0, 3.2], y: 0.6 },
    { name: 'sela-wickstorm', id: 'sela.r', n: 7, k: 1, cx: 0, at: { dx: 4, from: [-4, 0] }, times: [0.15, 0.4, 0.65, 0.9, 1.2, 1.6, 2.2], y: 1 },
    { name: 'oriel-prism-dome', id: 'oriel.r', n: 6, k: 1, at: { dx: 0, from: [-4, 0] }, times: [0.15, 0.4, 0.68, 1.5, 3.0, 4.15], y: 1.3 },
    { name: 'mirrow-lampsnuffer', id: 'mirrow.r', windup: 0.24, n: 7, k: 3, at: { dx: 0, from: [-3, -1] }, times: [0.1, 0.3, 0.45, 0.6, 0.8, 1.0, 1.3], y: 1.4 },
    { name: 'gorrum-elder-rising', id: 'gorrum.r', n: 5, k: 2, at: { dx: 0, from: [0, 0] }, times: [0.1, 0.3, 0.6, 1.1, 1.5], y: 0.8 },
    { name: 'wren-grand-chord', id: 'wren.r', n: 5, k: 1, at: { dx: 0, from: [-6, 0] }, times: [0.3, 0.8, 0.9, 1.0, 1.15], y: 0.4 },
    { name: 'ember-bolt', id: 'bolt.ember', n: 7, k: 5, at: { dx: 4, tx: 4, tz: 0, from: [-4, 0] }, times: [0.02, 0.1, 0.18, 0.26, 0.34, 0.5, 0.8], y: 1.1, follow: 18 },
    { name: 'veil-bolt', id: 'bolt.veil', n: 7, k: 5, at: { dx: 4, tx: 4, tz: 0, from: [-4, 0] }, times: [0.02, 0.1, 0.18, 0.26, 0.34, 0.5, 0.8], y: 1.1, follow: 18 },
  ];

  await check('7 each locked FX strip recorded as a frame strip next to its reference; glowing frames have stepped pools', async () => {
    const notes = [];
    for (const S of STRIPS) {
      const ref = 'data:image/webp;base64,' + fs.readFileSync(path.join(REFS, `fx-${S.name}.webp`)).toString('base64');
      const r = await page.evaluate(async ({ S, ref }) => {
        const F = window.__fx, H = window.__hc;
        F.stage(); // a plain dark ground at the B-05 zoom, nothing else in view (CR-style R1 finding 18)
        F.view.placeAt = () => 'crownscar'; // no fireflies in the strips
        H.setMood('night'); H.step(1);
        const img = new Image(); img.src = ref; await img.decode();
        const cellW = Math.floor(img.width / S.n), cellH = img.height;
        const cw = Math.floor(cellW / S.k), ch = Math.floor(cellH / S.k);
        const [cx, cz] = F.center();
        // with a windup (Lampsnuffer) the windup effect plays first and the cast `windup` s later, as the
        // sim plays castStart and cast
        let cast = !S.windup;
        F.play(S.windup ? S.id + ':windup' : S.id, S.at);
        const crops = [], pools = [];
        let t = 0;
        for (const ft of S.times) {
          while (t + 1 / 60 < ft) { H.step(1); t += 1 / 30; if (!cast && t + 1e-6 >= S.windup) { cast = true; F.play(S.id, S.at); } }
          const st = F.stats();
          pools.push({ n: st.sinkLights, steps: st.lightSteps });
          const fx0 = cx + (S.at.from ? S.at.from[0] : 0);
          const x = S.follow ? Math.min(cx + S.at.dx, fx0 + S.follow * t) : cx + (S.cx ?? (S.at.dx || 0));
          const [px, py] = H.project(x, S.y, cz);
          const f = H.readLowRes();
          const im = new ImageData(cw, ch);
          for (let yy = 0; yy < ch; yy++) for (let xx = 0; xx < cw; xx++) {
            const sx = Math.round(px - cw / 2) + xx, sy = Math.round(py - ch / 2) + yy;
            const o = (yy * cw + xx) * 4;
            if (sx < 0 || sy < 0 || sx >= f.w || sy >= f.h) { im.data[o + 3] = 255; continue; }
            const i = ((f.h - 1 - sy) * f.w + sx) * 4;
            im.data[o] = f.data[i]; im.data[o + 1] = f.data[i + 1]; im.data[o + 2] = f.data[i + 2]; im.data[o + 3] = 255;
          }
          crops.push(im);
        }
        // ours: one cell per frame, scaled by k (nearest), the reference's cell size
        const ours = document.createElement('canvas'); ours.width = cellW * S.n; ours.height = cellH;
        const g = ours.getContext('2d'); g.imageSmoothingEnabled = false; g.fillStyle = '#000'; g.fillRect(0, 0, ours.width, ours.height);
        const tmp = document.createElement('canvas'); tmp.width = cw; tmp.height = ch;
        crops.forEach((im, k) => { tmp.getContext('2d').putImageData(im, 0, 0); g.drawImage(tmp, k * cellW + Math.floor((cellW - cw * S.k) / 2), 0, cw * S.k, ch * S.k); });
        const both = document.createElement('canvas'); both.width = Math.max(img.width, ours.width); both.height = cellH * 2 + 8;
        const b = both.getContext('2d'); b.imageSmoothingEnabled = false; b.fillStyle = '#0b0e24'; b.fillRect(0, 0, both.width, both.height);
        b.drawImage(img, 0, 0); b.drawImage(ours, 0, cellH + 8);
        return { ours: ours.toDataURL('image/png'), both: both.toDataURL('image/png'), pools, crop: [cw, ch] };
      }, { S, ref });
      const save = (file, url) => fs.writeFileSync(path.join(SHOTS, file), Buffer.from(url.split(',')[1], 'base64'));
      save(`${S.name}-ours.png`, r.ours);
      save(`${S.name}-vs-ref.png`, r.both);
      const lit = r.pools.filter((p) => p.n > 0).length;
      const unstepped = r.pools.flatMap((p) => p.steps).filter((s) => s !== 3 && s !== 4).length;
      notes.push(`${S.name}: ${S.n} frames, crop ${r.crop.join('x')} low-res px x${S.k}, ${lit}/${S.n} frames with fx pools, unstepped ${unstepped}`);
      assert.equal(unstepped, 0, S.name + ' unstepped lights');
      assert.ok(lit >= S.n - 2, `${S.name}: only ${lit} of ${S.n} frames have an fx light pool`);
    }
    fs.writeFileSync(path.join(SHOTS, 'strips.txt'), 'Strips recorded by qa/hollow-crown/fx.e2e.mjs on clash-night at night. Top: locked reference. Bottom: ours, one reference-sized cell per frame, low-res pixels scaled by k.\n' + notes.join('\n') + '\n');
    for (const n of notes) console.log('     ' + n);
  });

  await check('8 no particle is blended across two pixels', async () => {
    const r = await page.evaluate(() => {
      const F = window.__fx, H = window.__hc;
      F.app.loadScene('clash-night'); F.clearUnits(); F.fx.clear();
      H.debug({ palette: false, outlines: false, glow: false, dither: false });
      const [cx, cz] = F.center();
      H.camera(cx + 0.031, cz + 0.017); // a sub-texel camera offset
      const st = F.fx.player.flying;
      const one = { size: [1, 1], life: 1000, speed: 0, gravity: 0, drag: 0, colors: ['#ff00ff'], blend: 'cut' };
      const two = { size: [2, 2], life: 1000, speed: 0, gravity: 0, drag: 0, colors: ['#00ff00'], blend: 'cut' };
      let s = 12345; const rnd = () => ((s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296);
      for (let k = 0; k < 150; k++) { st.emit(one, 1, [cx - 6 + rnd() * 12, 0.3 + rnd() * 2, cz - 4 + rnd() * 8], null); st.emit(two, 1, [cx - 6 + rnd() * 12, 0.3 + rnd() * 2, cz - 4 + rnd() * 8], null); }
      // held pixels through the pen too
      F.fx.player.pen.begin();
      H.step(1);
      const f = H.readLowRes();
      let exactM = 0, nearM = 0, exactG = 0, nearG = 0;
      for (let i = 0; i < f.data.length; i += 4) {
        const r = f.data[i], g = f.data[i + 1], b = f.data[i + 2];
        if (r === 255 && g === 0 && b === 255) exactM++; else if (r > 150 && b > 150 && g < 90) nearM++;
        if (r === 0 && g === 255 && b === 0) exactG++; else if (g > 150 && r < 90 && b < 90) nearG++;
      }
      H.debug({ palette: true, outlines: true, glow: true, dither: true });
      F.fx.clear();
      return { exactM, nearM, exactG, nearG };
    });
    console.log(`     1 px: ${r.exactM} exact, ${r.nearM} blended; 2 px: ${r.exactG} exact, ${r.nearG} blended`);
    assert.ok(r.exactM > 50 && r.exactG > 100, 'particles drawn');
    assert.equal(r.nearM + r.nearG, 0, 'blended pixels');
  });

  await check('9 fight scene with effects spammed: at most 4000 particles and 256 lights', async () => {
    const r = await page.evaluate(() => {
      const F = window.__fx, H = window.__hc;
      F.app.loadScene('fight'); F.fx.clear(); F.weather('rain');
      F.view.placeAt = () => 'reedmarch';
      const w = F.app.world, ids = Object.keys(F.FX).filter((id) => !id.includes(':') && !id.startsWith('cue') && id !== 'gorrum.e');
      let s = 99; const rnd = () => ((s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296);
      let maxP = 0, maxL = 0, maxFxL = 0, ms = 0, frames = 0, maxMs = 0;
      for (let tick = 0; tick < 300; tick += 2) {
        if (tick % 10 === 0) for (let k = 0; k < 8; k++) {
          const a = Math.floor(rnd() * w.count), b = Math.floor(rnd() * w.count);
          F.fx.play(ids[Math.floor(rnd() * ids.length)], { x: w.f.x[b], z: w.f.z[b], fromX: w.f.x[a], fromZ: w.f.z[a], source: a, target: b, rank: 3, team: w.f.team[a] });
        }
        H.step(2);
        const st = F.stats();
        const total = st.particles; // every particle store the renderer draws: effects, ambient and the view's
        maxP = Math.max(maxP, total); maxFxL = Math.max(maxFxL, st.sinkLights); maxL = Math.max(maxL, st.renderer.lights || 0);
        ms += st.ms; frames++; maxMs = Math.max(maxMs, st.ms);
      }
      const gpu = H.stats().gpuMs || {};
      F.weather('clear');
      return { maxP, maxL, maxFxL, mean: ms / frames, maxMs, gpuEffects: gpu.effects ?? null };
    });
    console.log(`     max particles ${r.maxP} (fx and view), max lights ${r.maxL} (fx ${r.maxFxL}); fx update CPU mean ${r.mean.toFixed(3)} ms, max ${r.maxMs.toFixed(3)} ms; effects pass GPU ${r.gpuEffects === null ? 'not measured (no timer query)' : r.gpuEffects.toFixed(3) + ' ms (SwiftShader)'}`);
    assert.ok(r.maxP <= 4000, 'particles ' + r.maxP);
    assert.ok(r.maxL <= 256, 'lights ' + r.maxL);
  });

  if (ONLY !== 'strips') await check('no page errors', () => { assert.deepEqual(errors.filter((e) => !/GPU stall/.test(e)), []); });
  await browser.close();
}

console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
