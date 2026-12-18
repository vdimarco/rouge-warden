// Node checks for the Hollow Crown sound content (package G7).
// Run: node qa/hollow-crown/sound.test.mjs
// Checks: every patch is valid and has max and bus; every sound id in the pose tables, every
// ability, hits, tower shots, building fall, UI click and coin has a patch; the songs and beds the
// plan names exist and are valid; the music state follows screen, mood and place; the fight layer
// follows a hero fight; the player's own sounds are loudest.
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';

const ROOT = new URL('../../public/hollow-crown/', import.meta.url);
const { validatePatch, validateBed } = await import(new URL('engine/audio/index.js', ROOT));
const A = await import(new URL('game/audio/index.js', ROOT));
const E = await import(new URL('game/audio/events.js', ROOT));
const C = await import(new URL('game/content/index.js', ROOT));
const { PATCHES, SONGS, BEDS, createGameAudio, songFor } = A;

let passed = 0, failed = 0;
async function test(name, fn) {
  try { await fn(); passed++; console.log('ok   ' + name); }
  catch (e) { failed++; console.log('FAIL ' + name + '\n     ' + (e && e.message)); }
}

// Sound cues in the pose tables: `sfx` events (data is the id) and named cues (heroes-1 style).
function poseCues() {
  const dir = new URL('game/content/anim/', ROOT);
  const sfx = new Set(), names = new Set();
  for (const f of readdirSync(dir)) {
    if (!f.endsWith('.json') || f === 'index.json') continue;
    const walk = (o) => {
      if (Array.isArray(o)) { o.forEach(walk); return; }
      if (!o || typeof o !== 'object') return;
      if (Array.isArray(o.events)) for (const e of o.events) { names.add(e.name); if (e.name === 'sfx') sfx.add(e.data); }
      for (const k in o) walk(o[k]);
    };
    walk(JSON.parse(readFileSync(new URL(f, dir), 'utf8')));
  }
  return { sfx, names };
}

await test('every patch is valid and has max and bus', () => {
  const errs = [];
  for (const [id, p] of Object.entries(PATCHES)) {
    errs.push(...validatePatch(p, id));
    if (!Number.isInteger(p.max)) errs.push(id + ': no max');
    if (!p.bus) errs.push(id + ': no bus');
  }
  assert.deepEqual(errs, []);
  assert.ok(Object.keys(PATCHES).length >= 100, 'only ' + Object.keys(PATCHES).length + ' patches');
});

await test('every sfx id in the pose tables has a patch', () => {
  const { sfx } = poseCues();
  assert.ok(sfx.size >= 50, 'found only ' + sfx.size + ' sfx ids');
  const missing = [...sfx].filter((id) => !PATCHES[E.soundFor({ name: 'sfx', data: id }, 'anim')]);
  assert.deepEqual(missing, []);
});

await test('named sound cues in the pose tables map to patches', () => {
  const { names } = poseCues();
  // README: whoosh, twang, grunt, gasp, groan are sound cues; the others below are mapped too.
  for (const n of ['whoosh', 'twang', 'grunt', 'gasp', 'groan', 'footL', 'footR', 'land', 'shatter', 'thud', 'dissolve']) {
    assert.ok(names.has(n), 'pose tables have no ' + n);
    const id = E.soundFor({ name: n }, 'anim');
    assert.ok(id && PATCHES[id], n + ' -> ' + id);
  }
  // Every mapped anim name points at a real patch.
  for (const [n, id] of Object.entries(E.ANIM_SOUNDS)) if (typeof id === 'string') assert.ok(PATCHES[id], n + ' -> ' + id);
});

await test('every ability with a cast or a hook event has a patch', () => {
  const missing = [];
  for (const a of C.ABILITIES) {
    if (a.passive) continue;
    const id = E.soundFor({ ability: a.id, unit: 1 }, 'cast');
    if (!id || !PATCHES[id]) missing.push(a.id);
  }
  for (const t of ['heatBurst', 'resonance']) if (!PATCHES[E.soundFor({ unit: 1 }, t)]) missing.push(t);
  assert.deepEqual(missing, []);
});

await test('hits, tower shots, building fall, UI click and coin have patches', () => {
  const look = { isHero: () => false, isStructure: (id) => id === 9, team: (id) => (id === 9 ? 1 : 0), kind: () => 'kilnguard', pos: () => null };
  const ids = [
    E.soundFor({ source: 1, target: 2, type: 0, flags: 1, amount: 20 }, 'damaged', look),
    E.soundFor({ source: 1, target: 2, type: 1, flags: 2, amount: 20 }, 'damaged', look),
    E.soundFor({ source: 1, target: 2, type: 2, flags: 2, amount: 20 }, 'damaged', look),
    E.soundFor({ source: 1, target: 9, type: 0, flags: 1, amount: 20 }, 'damaged', look),
    E.soundFor({ owner: 9, x: 1, z: 1 }, 'projectile', look),
    E.soundFor({ owner: 9, x: 1, z: 1 }, 'projectile', { ...look, team: () => 0 }),
    E.soundFor({ unit: 9, structure: 'watch', team: 1 }, 'structureDestroyed', look),
  ];
  assert.deepEqual(ids, ['hit-steel', 'hit-arcane', 'hit-true', 'hit-stone', 'tower-veil', 'tower-ember', 'building-fall']);
  for (const id of [...ids, 'ui-click', 'ui-hover', 'ui-back', 'ui-confirm', 'ui-error', 'coin', 'coin-buy']) assert.ok(PATCHES[id], id);
  assert.equal(PATCHES['ui-click'].bus, 'ui');
  assert.equal(PATCHES['coin'].bus, 'sfx');
});

await test('songs: the planned states, fight layers off at start, valid instruments', () => {
  const errs = [];
  for (const [id, p] of Object.entries(SONGS.instruments)) errs.push(...validatePatch(p, 'instruments.' + id));
  assert.deepEqual(errs, []);
  for (const s of ['menu', 'day-ember', 'day-veil', 'night', 'boss', 'victory-ember', 'victory-veil', 'defeat']) assert.ok(SONGS.songs[s], 'no song ' + s);
  for (const s of ['day-ember', 'day-veil', 'night', 'boss']) {
    const fight = Object.values(SONGS.songs[s].layers).filter((l) => l.group === 'fight');
    assert.ok(fight.length >= 2, s + ' has ' + fight.length + ' fight layers');
    for (const l of fight) assert.equal(l.off, true, s + ' fight layer not off');
  }
  for (const [kind, map] of [['song', SONGS.songs], ['sting', SONGS.stings]]) {
    for (const [id, s] of Object.entries(map)) {
      assert.ok(s.bpm > 30 && s.bpm < 200 && s.steps > 0, `${kind} ${id} tempo or steps`);
      for (const [ln, l] of Object.entries(s.layers)) {
        assert.ok(SONGS.instruments[l.inst], `${kind} ${id}.${ln}: no instrument ${l.inst}`);
        for (const n of l.notes || []) {
          assert.ok(n[0] >= 0 && n[0] < s.steps, `${kind} ${id}.${ln}: step ${n[0]} out of ${s.steps}`);
          assert.ok(n[1] >= 24 && n[1] <= 108, `${kind} ${id}.${ln}: midi ${n[1]}`);
        }
      }
    }
  }
  for (const s of ['kill', 'fallen', 'nightfall', 'daybreak', 'tower', 'boss-down']) assert.ok(SONGS.stings[s], 'no sting ' + s);
});

await test('beds: one per place plus night, all valid', () => {
  const errs = [];
  for (const [id, b] of Object.entries(BEDS)) errs.push(...validateBed(b, id));
  assert.deepEqual(errs, []);
  for (const id of [...C.PLACE_IDS, 'night']) assert.ok(BEDS[id], 'no bed ' + id);
});

await test('songFor follows screen, mood, place and side', () => {
  const s = (o) => songFor({ screen: 'match', mood: 'day', place: 'old-causeway', side: 0, result: null, ...o });
  assert.equal(s({ screen: 'title' }), 'menu');
  assert.equal(s({ screen: 'pick' }), 'menu');
  assert.equal(s({ place: 'kilnreach' }), 'day-ember');
  assert.equal(s({ place: 'mossvault' }), 'day-veil');
  assert.equal(s({ place: 'old-causeway', side: 1 }), 'day-veil');
  assert.equal(s({ place: 'old-causeway', side: 0 }), 'day-ember');
  assert.equal(s({ mood: 'dusk', place: 'shardfen' }), 'day-veil');
  assert.equal(s({ mood: 'night', place: 'kilnreach' }), 'night');
  assert.equal(s({ mood: 'night', place: 'cinder-hollow' }), 'boss');
  assert.equal(s({ screen: 'result', result: { won: true, side: 1 } }), 'victory-veil');
  assert.equal(s({ screen: 'result', result: { won: true, side: 0 } }), 'victory-ember');
  assert.equal(s({ screen: 'result', result: { won: false, side: 0 } }), 'defeat');
});

// A fake engine/audio with fake music and ambience, so the game logic runs in node.
function fakes() {
  const log = { played: [], state: null, layers: {}, mix: {}, stings: [], bus: {} };
  const audio = {
    unlocked: true, state: 'running', voices: 0,
    load: async () => ({}), on() {}, now: () => 0,
    play(id, o = {}) { log.played.push({ id, ...o }); return {}; },
    setBus(n, v) { log.bus[n] = v; },
  };
  const music = {
    get state() { return log.state; },
    setState(n) { log.state = n; }, setLayer(n, on) { log.layers[n] = on; },
    sting(n) { log.stings.push(n); }, stop() { log.state = null; }, layers: log.layers,
  };
  const ambience = { setMix(m) { Object.assign(log.mix, m); }, stop() {} };
  return { log, audio, music, ambience };
}

await test('createGameAudio drives music state and beds', async () => {
  const { log, audio, music, ambience } = fakes();
  const ga = createGameAudio(audio, { music, ambience });
  await ga.load();
  ga.setScreen('title');
  assert.equal(log.state, 'menu');
  ga.setScreen('match');
  ga.setPlace('kilnreach'); ga.setMood('day');
  assert.equal(log.state, 'day-ember');
  assert.equal(log.mix.kilnreach, 1);
  ga.setPlace('mossvault');
  assert.equal(log.state, 'day-veil');
  assert.equal(log.mix.kilnreach, 0);
  assert.equal(log.mix.mossvault, 1);
  ga.setMood('night');
  assert.equal(log.state, 'night');
  assert.ok(log.mix.night > 0.3, 'night bed on at night');
  ga.onSimEvent({ cycle: 1 }, 'dayBreak');
  assert.equal(log.state, 'day-veil');
  assert.ok(log.stings.includes('daybreak'));
  ga.setScreen('pause');
  assert.ok(log.bus.music < 0.7, 'music ducked in pause');
  ga.setScreen('match');
  ga.setScreen('result', { won: false, side: 0 });
  assert.equal(log.state, 'defeat');
  ga.stop();
  assert.equal(log.state, null);
});

await test('fight layer turns on in a hero fight and off after a quiet spell', async () => {
  const { log, audio, music, ambience } = fakes();
  let now = 0;
  const look = { isHero: (id) => id < 10, isStructure: () => false, team: (id) => (id % 2), kind: () => 'brannoc', pos: () => null };
  const ga = createGameAudio(audio, { music, ambience, lookup: look, player: () => 2, now: () => now });
  await ga.load();
  ga.setScreen('match'); ga.setPlace('crownscar'); ga.setMood('day');
  assert.notEqual(log.layers.fight, true);
  ga.onSimEvent({ source: 20, target: 21, type: 0, flags: 1, amount: 10 }, 'damaged'); // creeps: no fight
  assert.notEqual(log.layers.fight, true);
  ga.onSimEvent({ source: 3, target: 2, type: 0, flags: 1, amount: 40 }, 'damaged'); // enemy hero hits the player
  assert.equal(log.layers.fight, true);
  now = 3; ga.update();
  assert.equal(log.layers.fight, true, 'still on after 3 s');
  now = 7; ga.update();
  assert.equal(log.layers.fight, false, 'off after a quiet spell');
  ga.setFight(true);
  assert.equal(log.layers.fight, true);
});

await test("the player's own sounds are loudest; last hit gives a coin", async () => {
  const { log, audio, music, ambience } = fakes();
  const look = { isHero: (id) => id < 10, isStructure: () => false, team: (id) => (id % 2), kind: (id) => (id < 10 ? 'sela' : 'kilnguard'), pos: (id, out) => { out.x = id; out.z = 0; return out; } };
  const ga = createGameAudio(audio, { music, ambience, lookup: look, player: () => 2 });
  await ga.load();
  ga.onSimEvent({ unit: 2, ability: 'sela.q', slot: 0, x: 0, z: 0, target: -1, rank: 1 }, 'cast');
  ga.onSimEvent({ unit: 4, ability: 'sela.q', slot: 0, x: 0, z: 0, target: -1, rank: 1 }, 'cast');
  ga.onSimEvent({ unit: 20, ability: 'sela.q', slot: 0, x: 0, z: 0, target: -1, rank: 1 }, 'cast');
  const [own, ally, other] = log.played;
  assert.equal(own.id, 'sela.q');
  assert.ok(own.gain > ally.gain && ally.gain >= other.gain, `gains ${own.gain} ${ally.gain} ${other.gain}`);
  assert.equal(ally.x, 4);
  log.played.length = 0;
  ga.onSimEvent({ target: 23, unit: 4, gold: 18 }, 'creepBounty');
  assert.equal(log.played.length, 0);
  ga.onSimEvent({ target: 21, unit: 2, gold: 18 }, 'creepBounty');
  assert.deepEqual(log.played.map((p) => p.id), ['coin']);
});

await test('one warning per hostile tower volley targeting the player, rearmed after a gap', () => {
  const { log, audio } = fakes();
  let now = 0;
  const lookup = { isStructure: (id) => id >= 10, team: (id) => id % 2 };
  const ga = createGameAudio(audio, { lookup, player: () => 2, now: () => now });
  const attack = (unit, target) => ga.onSimEvent({ unit, target }, 'attack');
  attack(11, 4); attack(3, 2); attack(10, 2);
  assert.equal(log.played.length, 0);
  for (now = 1; now <= 4; now++) { attack(11, 2); attack(13, 2); }
  assert.deepEqual(log.played.map((p) => p.id), ['tower-lock']);
  assert.equal(log.played[0].x, undefined);
  now = 6; attack(11, 2);
  assert.equal(log.played.length, 2);
});

await test('bounty and objective calls do not pile up on a single event', () => {
  const { log, audio, music } = fakes();
  const lookup = { kind: (id) => ['kilnguard', 'thornback', 'watch', 'cindermaw', 'brannoc'][id] };
  let now = 0;
  const ga = createGameAudio(audio, { music, lookup, player: () => 4, now: () => now });
  const kill = (target, deny = false) => ga.onSimEvent({ target, source: 4, deny }, 'killed');
  const paid = (target) => ga.onSimEvent({ target, unit: 4, gold: 18 }, 'creepBounty');
  kill(0); paid(0); paid(1);
  now++; paid(1); kill(0, true);
  now++; kill(2); kill(3); kill(4);
  assert.deepEqual(log.played.map((p) => p.id), ['coin', 'coin', 'deny']);
  log.played.length = 0;
  for (let step = 1; step <= 4; step++) ga.onSimEvent({ step }, 'finishing');
  ga.onSimEvent({ structure: 'crownstone' }, 'structureDestroyed');
  assert.deepEqual(log.played.map((p) => p.id), ['bell', 'last-stand', 'crown-fall']);
  assert.deepEqual(log.stings, []);
  for (const p of log.played) assert.equal(PATCHES[p.id].bus, 'sfx');
});

await test('streaks, rival, revenge and well calls are distinct single voices on the effects bus', () => {
  const { log, audio, music } = fakes();
  let now = 0;
  const ga = createGameAudio(audio, { music, now: () => now });
  const kinds = ['streak3', 'streak5', 'streak7', 'rival', 'revenge', 'well-contest'];
  for (const kind of kinds) {
    assert.deepEqual(ga.moment(kind), [kind]);
    assert.equal(PATCHES[kind].bus, 'sfx');
    assert.equal(PATCHES[kind].max, 1);
    ga.update();
    now += 2;
  }
  assert.deepEqual(log.played.map((p) => p.id), kinds);
  assert.deepEqual(log.stings, []);
  ga.moment('streak3', false); ga.update();
  assert.ok(log.played.at(-1).pitch < log.played[0].pitch);
  assert.ok(log.played.at(-1).gain < log.played[0].gain);
});

await test('one announcement per frame replaces the ordinary kill sting, including simultaneous deaths', () => {
  const { log, audio, music } = fakes();
  const lookup = { team: () => 0, isHero: () => true, pos: () => null };
  let now = 0;
  const ga = createGameAudio(audio, { lookup, music, player: () => 1, now: () => now });
  const kill = () => ga.onSimEvent({ team: 1, unit: 2, hero: 'enemy' }, 'heroKilled');
  kill(); ga.moment('streak3'); kill(); ga.moment('revenge'); ga.moment('wipe'); ga.update();
  assert.deepEqual(log.played.filter((p) => p.id !== 'hero-down').map((p) => p.id), ['revenge']);
  assert.deepEqual(log.stings, []);
  now = 2; kill(); kill(); ga.update();
  assert.deepEqual(log.stings, ['kill']);
  now = 2.1; kill(); ga.update();
  assert.deepEqual(log.stings, ['kill']);
});

await test('repeat rival and well calls are held off, pause discards queued calls, new matches rearm', () => {
  const { log, audio } = fakes();
  let now = 0;
  const ga = createGameAudio(audio, { now: () => now });
  ga.setScreen('match');
  ga.moment('rival'); ga.update();
  now++; ga.moment('well-contest'); ga.update();
  now++; ga.moment('rival'); ga.moment('well-contest'); ga.update();
  now++; ga.moment('streak5'); ga.setScreen('pause'); ga.moment('revenge'); ga.update();
  ga.setScreen('match'); ga.update();
  assert.deepEqual(log.played.map((p) => p.id), ['rival', 'well-contest']);
  now = 5; ga.moment('well-contest'); ga.update();
  ga.setScreen('title'); now = 0; ga.setScreen('match'); ga.moment('well-contest'); ga.update();
  assert.equal(log.played.length, 4);
});

await test('pausing and resuming respect muted effects and the music slider', () => {
  const { log, audio } = fakes();
  const ga = createGameAudio(audio, { volume: (name) => name === 'music' ? 0.5 : 0 });
  ga.setScreen('pause');
  assert.equal(log.bus.sfx, 0);
  assert.ok(log.bus.music < 0.35);
  ga.setScreen('match');
  assert.equal(log.bus.sfx, 0);
  assert.equal(log.bus.music, 0.35);
});

await test('anim events: sfx data, named cues, hero footsteps only', async () => {
  const { log, audio, music, ambience } = fakes();
  const look = { isHero: (id) => id < 10, isStructure: () => false, team: () => 0, kind: () => 'x', pos: () => null };
  const ga = createGameAudio(audio, { music, ambience, lookup: look, player: () => 2 });
  await ga.load();
  ga.onAnimEvent({ id: 3, name: 'sfx', data: 'claw-rend' });
  ga.onAnimEvent({ id: 3, name: 'twang' });
  ga.onAnimEvent({ id: 3, name: 'footL' });
  ga.onAnimEvent({ id: 30, name: 'footL' });
  ga.onAnimEvent({ id: 3, name: 'sfx' }); // no data: nothing
  ga.onAnimEvent({ id: 3, name: 'kilnFlareUnknown' });
  assert.deepEqual(log.played.map((p) => p.id), ['claw-rend', 'twang', 'step']);
});

await test('createGameAudio answers on an empty audio object (contract)', async () => {
  const ga = createGameAudio({});
  for (const k of ['load', 'onSimEvent', 'onAnimEvent', 'ui', 'setMood', 'setPlace', 'setFight', 'setScreen', 'stop', 'update']) assert.equal(typeof ga[k], 'function');
  await ga.load();
  ga.onSimEvent({ unit: 1, ability: 'brannoc.q' }, 'cast'); ga.ui('ui-click'); ga.setMood('night'); ga.setScreen('title'); ga.stop();
});

console.log(`\n${passed} passed, ${failed} failed`);
if (failed) process.exitCode = 1;
