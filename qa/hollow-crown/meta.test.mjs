// R5 P5F (M-META): profile, colorblind setting and team cue, result names. Node only.
// - The profile keeps match history and hero records in storage, and a new profile on the same storage
//   (a reload) reads them back. A result is stored once however many frames the result screen draws.
// - The colorblind setting is saved; applySettings asks no app handler for it (the cue reads it live).
// - The team cue gives an enemy hero a notched ring and an ally a closed one; the player's hero gets none.
// - Result rows have a short hero name for every hero id.
// Run: node qa/hollow-crown/meta.test.mjs
import assert from 'node:assert/strict';

const G = new URL('../../public/hollow-crown/game/', import.meta.url);
const { createProfile, PROFILE_STORAGE, HISTORY_MAX } = await import(new URL('meta/profile.js', G));
const { createSettings, applySettings, SETTINGS_DEFAULTS, LIVE_SETTINGS, SETTINGS_STORAGE, pixelSizeShown } = await import(new URL('ui/settings.js', G));
const { createTeamCue, cueShapes, NOTCHES } = await import(new URL('ui/team-cue.js', G));
const { shortName } = await import(new URL('ui/screens/result.js', G));
const { ROWS } = await import(new URL('ui/screens/settings.js', G));
const { MENU, practiceAction } = await import(new URL('ui/screens/title.js', G));
const { HERO_IDS } = await import(new URL('content/heroes.js', G));

let passed = 0, failed = 0;
async function test(name, fn) {
  try { await fn(); passed++; console.log('ok   ' + name); } catch (e) { failed++; console.log('FAIL ' + name + '\n     ' + (e && e.message)); }
}
const memory = () => { const m = new Map(); return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), map: m }; };
const result = (o = {}) => ({ won: true, side: 'emberhold', hero: 'brannoc', difficulty: 'normal', size: 3, time: 562,
  rows: [{ hero: 'brannoc', team: 0, kills: 4, deaths: 1, assists: 3, lastHits: 20, gold: 5400, self: true }, { hero: 'wren', team: 1, kills: 1, deaths: 4, assists: 0, lastHits: 12, gold: 3000 }], ...o });

await test('profile: a match is stored once, with history and hero record', () => {
  const s = memory(), p = createProfile(s);
  const r = result();
  assert.equal(p.record(r), true);
  assert.equal(p.record(r), false, 'the same result twice');
  assert.equal(p.record({ ...r }), false, 'a copy of the same result');
  const h = p.hero('brannoc');
  assert.deepEqual([h.played, h.won, h.kills, h.deaths, h.assists, h.best], [1, 1, 4, 1, 3, 4]);
  assert.equal(p.recent(5).length, 1);
  assert.equal(p.recent(1)[0].lastHits, 20);
  assert.ok(s.map.has(PROFILE_STORAGE));
});
await test('profile: a reload (new profile on the same storage) keeps history and records', () => {
  const s = memory();
  const a = createProfile(s);
  a.record(result());
  a.record(result({ won: false, time: 600, rows: [{ hero: 'brannoc', team: 0, kills: 2, deaths: 5, assists: 1, lastHits: 18, gold: 4000, self: true }] }));
  a.record(result({ hero: 'sela', draw: true, rows: [{ hero: 'sela', team: 0, kills: 6, deaths: 2, assists: 2, lastHits: 25, gold: 6000, self: true }] }));
  a.setPracticeDone();
  const b = createProfile(s);
  assert.deepEqual(b.totals(), { played: 3, won: 1, lost: 1, drawn: 1, practiceDone: true });
  assert.deepEqual(b.heroes().map(([id, r]) => [id, r.played, r.won]), [['brannoc', 2, 1], ['sela', 1, 0]]);
  assert.equal(b.recent(10)[0].hero, 'sela', 'newest first');
  assert.equal(b.record(result()), false, 'the reload still knows the first match');
});
await test(`profile: history is capped at ${HISTORY_MAX}; broken data starts an empty profile`, () => {
  const s = memory(), p = createProfile(s);
  for (let k = 0; k < HISTORY_MAX + 5; k++) p.record(result({ time: 400 + k }));
  assert.equal(createProfile(s).recent(100).length, HISTORY_MAX);
  assert.equal(createProfile(s).totals().played, HISTORY_MAX + 5);
  s.setItem(PROFILE_STORAGE, '{not json');
  assert.equal(createProfile(s).totals().played, 0);
  s.setItem(PROFILE_STORAGE, JSON.stringify({ v: 99, matches: [] }));
  assert.equal(createProfile(s).totals().played, 0);
});
await test('colorblind: a toggle in the settings screen, saved, read live (no app handler needed)', () => {
  assert.equal(SETTINGS_DEFAULTS.colorblind, false);
  assert.ok(LIVE_SETTINGS.includes('colorblind'));
  assert.ok(ROWS.some((r) => r.key === 'colorblind' && r.kind === 'toggle'));
  assert.equal(ROWS[ROWS.length - 1].key, 'colorblind', 'the new row is last, so the rows before it keep their pages');
  const s = memory(), st = createSettings(s);
  assert.equal(st.set('colorblind', true), true);
  assert.equal(createSettings(s).get('colorblind'), true, 'kept after a reload');
  assert.ok(JSON.parse(s.getItem(SETTINGS_STORAGE)).colorblind);
  const r = applySettings(createSettings(null), {});
  assert.ok(!r.missing.includes('colorblind'));
});
await test('pixel size: high is the default, an old save of the old default moves to high once, a new choice stays', () => {
  assert.equal(SETTINGS_DEFAULTS.pixelSize, 'high');
  assert.equal(createSettings(memory()).get('pixelSize'), 'high');
  const old = memory(); old.setItem(SETTINGS_STORAGE, JSON.stringify({ pixelSize: 'medium', master: 0.5 }));
  const st = createSettings(old);
  assert.equal(st.get('pixelSize'), 'high', 'a save from before version 2 with medium');
  assert.equal(st.get('master'), 0.5);
  const v2 = memory(); v2.setItem(SETTINGS_STORAGE, JSON.stringify({ pixelSize: 'fine', v: 2 }));
  assert.equal(createSettings(v2).get('pixelSize'), 'high', 'a version 2 save of the old default fine');
  const v2m = memory(); v2m.setItem(SETTINGS_STORAGE, JSON.stringify({ pixelSize: 'medium', v: 2 }));
  assert.equal(createSettings(v2m).get('pixelSize'), 'medium', 'medium chosen in version 2 is kept');
  const large = memory(); large.setItem(SETTINGS_STORAGE, JSON.stringify({ pixelSize: 'large' }));
  assert.equal(createSettings(large).get('pixelSize'), 'large', 'another old choice is kept');
  const s = memory(), n = createSettings(s);
  assert.equal(n.set('pixelSize', 'fine'), true);
  assert.equal(createSettings(s).get('pixelSize'), 'fine', 'fine chosen now is kept after a reload');
  assert.equal(n.set('pixelSize', 'medium'), true);
  assert.equal(createSettings(s).get('pixelSize'), 'medium', 'medium chosen now is kept after a reload');
  assert.ok(ROWS.some((r) => r.key === 'pixelSize' && r.options.includes('high') && r.options.includes('fine')));
});
await test('pixel size on Low graphics: the settings show what the frame draws (medium for fine), with a note', async () => {
  const { lowResSize } = await import(new URL('../engine/render/size.js', G));
  for (const g of ['low', 'medium', 'high']) for (const px of ['high', 'fine', 'small', 'medium', 'large']) {
    const r = pixelSizeShown(g, px);
    // the shown name draws the same grid as the choice at that level (1280x720)
    const a = lowResSize(1280, 720, { pixelSize: px, quality: g }), b = lowResSize(1280, 720, { pixelSize: r.shown, quality: g });
    assert.deepEqual(a.low, b.low, `${g} ${px}: shown ${r.shown} draws another grid`);
    assert.equal(!!r.note, r.shown !== px, `${g} ${px}: a note when the word differs`);
  }
  assert.equal(pixelSizeShown('low', 'fine').shown, 'medium');
  assert.equal(pixelSizeShown('medium', 'fine').shown, 'fine');
  assert.equal(pixelSizeShown('low', 'high').shown, 'medium');
  assert.equal(pixelSizeShown('high', 'high').shown, 'high');
});
await test('team cue: enemy heroes get a notched ring, allies a closed ring, the player none', () => {
  assert.equal(NOTCHES.ally, 0); assert.equal(NOTCHES.enemy, 4);
  const en = cueShapes('enemy'), al = cueShapes('ally');
  assert.equal(en.filter((s) => s.shape === 'line').length, 4);
  assert.equal(al.filter((s) => s.shape === 'line').length, 0);
  assert.notEqual(en[1].color, al[1].color);
  const n = 6, f = { x: new Float32Array(n).map((_, i) => 10 + i * 3), z: new Float32Array(n).fill(20), team: Uint8Array.from([0, 0, 0, 1, 1, 1]),
    alive: Uint8Array.from([1, 1, 1, 1, 1, 0]), seen: Uint8Array.from([1, 1, 1, 1, 1, 1]), dying: new Uint8Array(n), kind: ['hero', 'hero', 'creep', 'hero', 'hero', 'hero'] };
  const cue = createTeamCue(), out = [];
  const k = cue.decals({ f, count: n }, 0, 0, out);
  // self (0) none, ally hero (1) 2 rings, creep (2) none, enemy heroes (3, 4) 2 rings + 4 notches each, dead (5) none
  assert.equal(k, 2 + 2 * 6);
  assert.equal(out.filter((d) => d.shape === 'line').length, 8);
  const out2 = [];
  cue.decals({ f, count: n }, 0, 0, out2);
  assert.ok(out2.every((d, i) => d === out[i]), 'pooled decals (no allocation per frame)');
});
await test('result rows: every hero has a short name of at most 7 letters', () => {
  for (const id of HERO_IDS) { const s = shortName(id); assert.ok(s && s.length <= 7, id + ' -> ' + s); }
});
await test('title: Play, How to play and Settings stay rows 0 to 2; Practice and Profile follow', () => {
  assert.deepEqual(MENU.map((m) => m[0]), ['play', 'howto', 'settings', 'practice', 'profile']);
  const a = practiceAction();
  assert.ok(a.practice && a.go === 'loading' && a.params.difficulty === 'practice' && a.params.allies === 'practice');
});

console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
