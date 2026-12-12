// R1 game-module contract in node (package GI): every game module named in BUILD_PLAN G1 to G7 loads
// and has its agreed exports; content feeds createSimContext; screens and bots answer in the agreed shapes.
// Run: node qa/hollow-crown/contracts.test.mjs
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { CONTRACT, SCREEN_IDS, MAP_FILE, checkExports } from './contracts.mjs';

const GAME = new URL('../../public/hollow-crown/game/', import.meta.url);
let passed = 0, failed = 0;
const test = async (name, fn) => {
  try { await fn(); passed++; console.log('ok   ' + name); } catch (e) { failed++; console.log('FAIL ' + name + '\n     ' + (e.stack || e).toString().split('\n').slice(0, 3).join('\n     ')); }
};
const mods = {};

await test(`all ${Object.keys(CONTRACT).length} game modules load with their exports`, async () => {
  const problems = [];
  for (const file of Object.keys(CONTRACT)) {
    try { mods[file] = await import(new URL(file, GAME)); } catch (e) { problems.push(`${file}: ${e.message}`); continue; }
    problems.push(...checkExports(file, mods[file]));
  }
  assert.deepEqual(problems, []);
});

await test('content ids follow the BIBLE roster', () => {
  const c = mods['content/index.js'];
  assert.deepEqual([...c.HERO_IDS], ['brannoc', 'sela', 'oriel', 'mirrow', 'gorrum', 'wren', 'pell', 'hesper', 'fenna', 'ossery', 'corran', 'ysolde', 'dace', 'hollin', 'quill', 'lisle']); // R6 P6A: sixteen
  assert.ok(c.ITEM_IDS.length >= 22, `items ${c.ITEM_IDS.length}`); // R5: at least 22 items
  assert.equal(c.UNIT_IDS.length, 12);
  assert.equal(c.PLACE_IDS.length, 13);
  for (const id of c.HERO_IDS) if (c.HEROES[id]) assert.equal(c.HEROES[id].id, id);
});

await test('simContent() feeds createSimContext', async () => {
  const { createSimContext, stepSim } = await import(new URL('../engine/sim/index.js', GAME));
  const content = mods['content/index.js'].simContent();
  assert.ok(Array.isArray(content.abilities) && Array.isArray(content.statuses) && typeof content.kinds === 'object');
  const ctx = createSimContext({ content, seed: 1 });
  for (let i = 0; i < 5; i++) stepSim(ctx);
  assert.equal(ctx.tick, 5);
});

await test('rules, bots, fx and audio answer in the agreed shapes', async () => {
  const { createSimContext } = await import(new URL('../engine/sim/index.js', GAME));
  const content = mods['content/index.js'];
  const ctx = createSimContext({ content: content.simContent(), seed: 1 });
  const rules = mods['rules/index.js'].createRules(ctx, content, { size: 5, seed: 1 });
  for (const k of ['setup', 'spawnHero', 'step', 'onBuy', 'onSell', 'holdFast', 'winner', 'state']) assert.equal(typeof rules[k], 'function', 'rules.' + k);
  assert.ok([-1, 0, 1].includes(rules.winner()));
  const bots = mods['bots/index.js'].createBots(ctx, content, { difficulty: 'normal', skip: [] });
  assert.ok(Array.isArray(bots.think(0)));
  const fx = mods['fx/index.js'].createFx({});
  for (const k of ['play', 'onSimEvent', 'onAnimEvent', 'update', 'weather', 'clear']) assert.equal(typeof fx[k], 'function', 'fx.' + k);
  const ga = mods['audio/index.js'].createGameAudio({});
  for (const k of ['load', 'onSimEvent', 'onAnimEvent', 'ui', 'setMood', 'setPlace', 'setFight', 'setScreen', 'stop']) assert.equal(typeof ga[k], 'function', 'audio.' + k);
  const info = content.abilityInfo('brannoc.q');
  assert.ok(info && 'target' in info && 'shape' in info && 'range' in info);
});

await test('screens: one per id, each with id and draw', () => {
  const { SCREENS } = mods['ui/index.js'];
  assert.deepEqual(Object.keys(SCREENS).sort(), [...SCREEN_IDS].sort());
  for (const id of SCREEN_IDS) { assert.equal(SCREENS[id].id, id); assert.equal(typeof SCREENS[id].draw, 'function'); }
});

await test('the map file parses and validates', async () => {
  const { parseLevel, validate } = await import(new URL('../engine/level/index.js', GAME));
  const json = JSON.parse(fs.readFileSync(new URL(MAP_FILE, GAME), 'utf8'));
  assert.equal(json.id, 'ardenmere');
  assert.deepEqual(validate(parseLevel(json)), []);
});

await test('P3A: every SETTINGS key has a handler, applied at boot and on change', async () => {
  const { SETTINGS } = await import(new URL('ui/text.js', GAME));
  const { createSettings, applySettings, SETTINGS_DEFAULTS } = await import(new URL('ui/settings.js', GAME));
  const { settingHandlers } = await import(new URL('main.js', GAME));
  const calls = [];
  const rec = (name) => (...a) => { calls.push([name, ...a]); };
  const env = {
    volumes: rec('volumes'), quality: rec('quality'), reducedMotion: rec('reducedMotion'), edgePan: rec('edgePan'), shadows: rec('shadows'),
    castMode: rec('castMode'), castModeNow: () => 'quick', damageNumbers: rec('damageNumbers'), pixelSize: rec('pixelSize'), lights: rec('lights'),
  };
  const h = settingHandlers(env);
  const keys = SETTINGS.filter((x) => x.kind !== 'page').map((x) => x.key);
  for (const k of keys) {
    assert.ok(k in SETTINGS_DEFAULTS, 'default for ' + k);
    assert.equal(typeof h[k], 'function', 'handler for ' + k);
  }
  const settings = createSettings(null);
  const r = applySettings(settings, h);
  assert.deepEqual(r.missing, []);
  assert.deepEqual([...r.applied].sort(), [...keys].sort(), 'every setting runs at boot');
  const boot = calls.length;
  assert.ok(boot >= keys.length, 'each handler reached the app at boot: ' + boot);
  // Each change reaches the app: the handler's env hook is called with the new value.
  const change = { edgePan: false, quickCast: false, damageNumbers: false, graphics: 'low', pixelSize: 'large', lights: 64, shadows: false, reducedMotion: true, master: 0.5, music: 0.2, effects: 0.1 };
  for (const k of keys) {
    const before = calls.length;
    assert.ok(settings.set(k, change[k]), 'set ' + k);
    assert.ok(calls.length > before, k + ' change reached the app');
  }
  assert.deepEqual(calls.find((c) => c[0] === 'castMode' && c[1] === 'confirm'), ['castMode', 'confirm'], 'quick cast off: click to confirm');
  assert.deepEqual(calls.filter((c) => c[0] === 'damageNumbers').map((c) => c[1]), [true, false]);
});

console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
