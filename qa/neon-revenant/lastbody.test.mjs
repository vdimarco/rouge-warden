// Your last body (public/neon-revenant/src/game/lastbody.js): the record, the reward, the room, the spot,
// and the enemy type with the hero's rig and clips. No browser.
//   node qa/neon-revenant/lastbody.test.mjs
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import assert from 'node:assert/strict';

const SRC = fileURLToPath(new URL('../../public/neon-revenant/src/', import.meta.url));
const getJson = async (p) => JSON.parse(readFileSync(new URL(p, 'file://' + SRC), 'utf8'));
const B = await import(SRC + 'game/lastbody.js');
const { loadTemplateLibrary, generateLevel } = await import(SRC + 'world/generate.js');
const { loadEnemyDef, createEnemyView } = await import(SRC + 'game/enemies.js');
const { TILE } = await import(SRC + 'contracts.js');
const { ITEM_INFO } = await import(SRC + 'game/items.js');
const { BEHAVIOUR } = await import(SRC + 'game/ai.js');

let passed = 0;
const test = async (name, fn) => { await fn(); passed++; console.log('ok   ' + name); };

await test('a death leaves a record that survives a save', () => {
  const rec = B.recordBody({ biomeId: 'scaffold', room: { depth: 3 }, runNo: 4, loadout: { melee: 'mono_katana', ranged: 'laser_blaster', skill1: 'frag_grenade' } });
  assert.deepEqual(rec, { v: 1, biome: 'scaffold', depth: 3, run: 4, melee: 'mono_katana', ranged: 'laser_blaster', skill: 'frag_grenade' });
  assert.deepEqual(B.normalizeBody(JSON.parse(JSON.stringify(rec))), rec);
  assert.equal(B.normalizeBody(null), null);
  assert.equal(B.normalizeBody({ v: 1, biome: 'moon', melee: 'mono_katana' }), null, 'unknown biome');
  assert.equal(B.normalizeBody({ v: 1, biome: 'scaffold' }), null, 'carried nothing');
  assert.equal(B.normalizeBody({ v: 2, biome: 'scaffold', melee: 'mono_katana' }), null, 'other version');
  assert.equal(B.normalizeBody({ v: 1, biome: 'scaffold', melee: '<script>' }), null, 'bad item id');
});

await test('it drops the first item the run did not start with, and fights with it', () => {
  const slotOf = (id) => ITEM_INFO[id] && ITEM_INFO[id].slot;
  const r1 = B.normalizeBody({ v: 1, biome: 'undercroft', melee: 'plasma_saber', ranged: 'laser_blaster', skill: 'frag_grenade' });
  assert.equal(B.bodyReward(r1), 'plasma_saber'); assert.equal(B.bodyStyle(r1, slotOf), 'blade');
  const r2 = B.normalizeBody({ v: 1, biome: 'undercroft', melee: 'plasma_saber', ranged: 'rail_driver', skill: 'frag_grenade' });
  assert.equal(B.bodyReward(r2), 'rail_driver'); assert.equal(B.bodyStyle(r2, slotOf), 'gun');
  const r3 = B.normalizeBody({ v: 1, biome: 'undercroft', melee: 'plasma_saber', ranged: 'laser_blaster', skill: 'emp_pulse' });
  assert.equal(B.bodyReward(r3), 'emp_pulse'); assert.equal(B.bodyStyle(r3, slotOf), 'blade');
  for (const id of ['plasma_saber', 'rail_driver', 'emp_pulse']) assert.ok(ITEM_INFO[id], id + ' is a real item');
});

const lib = await loadTemplateLibrary(getJson);
await test('it waits in a side room of its own biome, the same room for the same level', () => {
  let side = 0, levels = 0;
  for (const biome of ['undercroft', 'scaffold', 'bazaar', 'foundry']) for (let seed = 1; seed <= 25; seed++) {
    const level = generateLevel(biome, seed, 0, lib, { run: true });
    const rec = B.normalizeBody({ v: 1, biome, depth: 2, melee: 'mono_katana' });
    const i = B.placeBody(rec, level, biome);
    assert.ok(i >= 0, `${biome} ${seed}: a room`);
    assert.equal(B.placeBody(rec, level, biome), i, 'same answer');
    const r = level.rooms[i];
    assert.ok(!r.boss && r.tag !== 'entrance' && r.tag !== 'exit', `${biome} ${seed}: not an entrance, exit or boss room (${r.tag})`);
    if (r.onMainPath === false) side++;
    levels++;
    const other = biome === 'scaffold' ? 'bazaar' : 'scaffold';
    assert.equal(B.placeBody(rec, level, other), -1, 'not in another biome');
  }
  assert.equal(side, levels, 'every level has a side room for it');
  const fore = B.normalizeBody({ v: 1, biome: 'foreman', melee: 'mono_katana' });
  assert.equal(B.bodyBiome(fore), 'foundry');
  assert.ok(B.placeBody(fore, generateLevel('foundry', 3, 0, lib, { run: true }), 'foundry') >= 0, 'a Foreman death waits in the Foundry');
});

await test('it stands on a floor, with room for its body above', () => {
  for (const biome of ['undercroft', 'scaffold', 'bazaar', 'foundry']) for (let seed = 1; seed <= 25; seed++) {
    const level = generateLevel(biome, seed, 0, lib, { run: true });
    const room = level.rooms[B.placeBody(B.normalizeBody({ v: 1, biome, melee: 'mono_katana' }), level, biome)];
    const p = B.standPoint(room, 16);
    assert.ok(p, `${biome} ${seed}: a spot in ${room.tag}`);
    const cx = Math.floor(p.x / 16), cy = p.y / 16, at = (x, y) => room.collision[y * room.w + x];
    assert.ok(Number.isInteger(cy), 'feet on a cell edge');
    assert.ok([TILE.SOLID, TILE.ONEWAY, TILE.BREAKABLE].includes(at(cx, cy)), `${biome} ${seed}: floor under the feet`);
    assert.equal(at(cx, cy - 1), TILE.EMPTY); assert.equal(at(cx, cy - 2), TILE.EMPTY);
  }
});

await test('both styles load as enemy types with the hero rig and clips', async () => {
  const hero = {};
  for (const n of ['idle', 'run', 'hurt', 'death', 'attack1', 'shoot']) hero[n] = await getJson(`./data/clips/hero/${n}.json`);
  const rig = await getJson('./data/rigs/hero.json');
  const view = createEnemyView({ capacity: 4 }, {});
  for (const style of ['blade', 'gun']) {
    const def = loadEnemyDef(B.bodyEnemyJson(style));
    assert.equal(def.look.ghost, 'neon_magenta');
    assert.equal(def.behaviour, style === 'blade' ? BEHAVIOUR.MELEE : BEHAVIOUR.RANGED);
    const clips = B.bodyClips(style, hero);
    const t = view.addType(def, rig, clips);
    assert.deepEqual(t.warnings, [], style + ': no clip errors');
    assert.equal(t.placeholder, false, style + ': drawn with the hero rig');
  }
});

await test('meta keeps the body between visits, and forgets it once beaten', async () => {
  const { loadMeta } = await import(SRC + 'game/meta.js');
  const store = {};
  const io = { load: (k, d) => store[k] || d, write: (k, v) => { store[k] = JSON.parse(JSON.stringify(v)); return true; } };
  const m1 = loadMeta(io);
  assert.equal(m1.lastBody, null);
  m1.lastBody = B.recordBody({ biomeId: 'bazaar', room: { depth: 2 }, runNo: 2, loadout: { melee: 'shock_baton' } });
  m1.recordRun({ died: true, won: false, timeTicks: 10, depth: 2, kills: 3 });
  const m2 = loadMeta(io);
  assert.deepEqual(m2.lastBody, m1.lastBody);
  m2.lastBody = null; m2.save();
  assert.equal(loadMeta(io).lastBody, null);
});

await test("Nona has a line when the body is near, when it is met, and when it is beaten", async () => {
  const { createStory, speakerOf } = await import(SRC + 'game/story.js');
  const { loadMeta } = await import(SRC + 'game/meta.js');
  const script = await getJson('./data/story/script.json');
  assert.equal(script.count, script.lines.length);
  const meta = loadMeta({ load: (k, d) => d, write: () => true });
  const st = createStory(meta, script);
  st.setContext(2, 'scaffold', '', 0);
  for (const prefix of ['BODYNEAR.', 'BODY.', 'BODYWIN.']) {
    const first = st.pick(prefix);
    assert.ok(first && first.id === prefix + 'FIRST', prefix + ': the first line comes first');
    assert.equal(speakerOf(first.id), 'nona');
    st.mark(first);
    const next = st.pick(prefix);
    assert.ok(next && next.id !== first.id && next.id.startsWith(prefix), prefix + ': then the pool');
    for (const l of first.lines.concat(next.lines)) assert.ok(l.length <= 39 && l === l.toUpperCase(), 'line fits: ' + l);
  }
});

console.log(`\n${passed} passed`);
