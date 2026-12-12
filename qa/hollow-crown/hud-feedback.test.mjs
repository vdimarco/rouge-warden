// HUD feedback and readability (package P3C, round R3), node only.
// Run: node qa/hollow-crown/hud-feedback.test.mjs
// - refuseText: cooldown -> "Recharging Ns", rank 0 -> "Learn it first".
// - hud-model refuse(): the line shows at once, says why, flashes the slot, and is rate-limited to one
//   line every 0.6 s of match time (true only when shown, so the clink follows the same limit).
// - Result rows: GOLD equals match.goldEarned(id) (a fake match with known gold), not gold in hand.
// - cdScale: the cooldown digits are at least 18 css px tall at 1280x720 (k = 2) and at phone scales.
// - aim: armed aims and held keys give cone, line and circle previews (circle kept in cast range),
//   a dotted range ring, Alt rings for the hero (attack + learned abilities), and the cursor state.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createHudModel, refuseText, REFUSE_GAP } from '../../public/hollow-crown/game/view/hud-model.js';
import { createMatch } from '../../public/hollow-crown/game/view/match.js';
import { createAim } from '../../public/hollow-crown/game/view/aim.js';
import { createSelection } from '../../public/hollow-crown/game/view/select.js';
import { cdScale, CD_MIN_CSS } from '../../public/hollow-crown/game/ui/widgets.js';
import { abilityInfo } from '../../public/hollow-crown/game/content/abilities.js';
import { HEROES } from '../../public/hollow-crown/game/content/heroes.js';
import { computeLayout } from '../../public/hollow-crown/engine/ui/layout.js';
import { cooldownLeft } from '../../public/hollow-crown/engine/sim/index.js';

let passed = 0, failed = 0;
async function check(name, fn) {
  try { const note = await fn(); passed++; console.log('ok   ' + name + (note ? '\n     ' + note : '')); }
  catch (e) { failed++; console.log('FAIL ' + name + '\n     ' + (e && e.stack ? e.stack.split('\n').slice(0, 3).join('\n     ') : e)); }
}

await check('refuseText says why', () => {
  assert.equal(refuseText('cooldown', 4.2), 'Recharging 5s');
  assert.equal(refuseText('cooldown', 0.1), 'Recharging 1s');
  assert.match(refuseText('rank'), /^Learn it first/);
  assert.equal(refuseText('mana'), 'Not enough mana');
  assert.equal(refuseText('disabled'), 'Stunned or silenced');
});

const level = JSON.parse(fs.readFileSync(new URL('../../public/hollow-crown/game/content/map/ardenmere.json', import.meta.url), 'utf8'));
const match = createMatch({ level, seed: 3, side: 'emberhold', hero: 'brannoc', difficulty: 'easy' });
const mirror = { count: 0, f: { seen: new Uint8Array(4096) } };
const hud = createHudModel(match, mirror);
const me = match.player.id;

await check('refuse: rank 0 -> "Learn it first" at once, slot flashes', () => {
  hud.update({});
  const shown = hud.refuse('Q', 'rank');
  assert.equal(shown, true);
  const m = hud.update({});
  assert.ok(m.refused, 'no line');
  assert.match(m.refused.text, /^Learn it first/);
  assert.equal(m.refused.slot, 'Q');
  assert.equal(m.player.abilities[0].flash, true);
});

await check('refuse: rate-limited to one line every 0.6 s, the line goes after about 1.4 s', () => {
  assert.equal(hud.refuse('Q', 'rank'), false, 'a second line in the same tick');
  for (let i = 0; i < 9; i++) match.step(); // 0.3 s
  assert.equal(hud.refuse('W', 'rank'), false, 'a line 0.3 s later');
  for (let i = 0; i < 9; i++) match.step(); // 0.6 s
  assert.equal(hud.refuse('W', 'rank'), true, 'no line 0.6 s later');
  assert.equal(hud.m.player.abilities[0].flash, false);
  assert.equal(hud.m.player.abilities[1].flash, true);
  for (let i = 0; i < 45; i++) { match.step(); hud.update({}); }
  assert.equal(hud.m.refused, null, 'line still up after 1.5 s');
  return `gap ${REFUSE_GAP} s; refusals ${hud.refusals}`;
});

await check('refuse: Q on cooldown -> "Recharging Ns" with the seconds left', () => {
  // learn Q, cast it, then refuse on its cooldown
  match.rules.giveXp ? match.rules.giveXp(me, 400) : null;
  const l = match.rules.learn(me, 'Q');
  assert.ok(l && l.ok !== false, 'learn Q: ' + JSON.stringify(l));
  const w = match.ctx.world, f = w.f, i = w.idx(me);
  f.mana[i] = f.manaMax[i];
  match.queue({ unit: me, type: 'cast', slot: 'Q', x: f.x[i] + 2, z: f.z[i], target: -1 });
  let left = 0;
  for (let k = 0; k < 60 && !(left > 0); k++) { match.step(); left = cooldownLeft(match.ctx, me, 0); }
  assert.ok(left > 0, 'Q did not go on cooldown');
  for (let k = 0; k < 30; k++) match.step();
  assert.equal(hud.refuse('Q', 'cooldown'), true);
  const m = hud.update({});
  const sec = Math.ceil(cooldownLeft(match.ctx, me, 0) / 30);
  assert.equal(m.refused.text, `Recharging ${sec}s`);
  assert.ok(m.player.abilities[0].cd > 0, 'model cd');
  return m.refused.text;
});

await check('result rows: GOLD equals match.goldEarned(id), not gold in hand', () => {
  const fake = { ...match, goldEarned: (id) => 1000 + id };
  const h2 = createHudModel(fake, mirror);
  const rows = h2.rows();
  assert.equal(rows.length, match.heroes.length);
  for (const r of rows) assert.equal(r.gold, Math.floor(fake.goldEarned(r.id)), 'row ' + r.hero);
  // and with the real match: earned is at least what the hero holds above the start
  const real = hud.rows();
  for (const r of real) assert.equal(r.gold, Math.floor(match.goldEarned(r.id)));
  return `rows ${rows.length}, e.g. ${rows[0].hero} gold ${rows[0].gold} (held ${rows[0].goldHeld})`;
});

await check('cooldown digits at least 18 css px tall', () => {
  const sizes = [[1280, 720, 1], [1920, 1080, 1], [390, 844, 3], [844, 390, 3], [360, 640, 2], [1366, 768, 1]];
  const notes = [];
  for (const [w, h, dpr] of sizes) {
    const L = computeLayout({ w, h, dpr });
    const s = cdScale(L.cssPerUi);
    const css = 5 * s * L.cssPerUi;
    assert.ok(css >= CD_MIN_CSS, `${w}x${h}@${dpr}: ${css} css px`);
    assert.ok(3 * 2 * s + s <= 16, 'two digits fit the 16 px icon');
    notes.push(`${w}x${h}: ${css}px`);
  }
  return notes.join(', ');
});

// ---- aim ----
function fakeInput() {
  const down = new Set();
  return { down, mouse: { x: 0, y: 0 }, isDown: (c) => down.has(c) };
}
const KEYMAP = { Q: ['KeyQ'], W: ['KeyW'], E: ['KeyE'], R: ['KeyR'] };
function fakeActions() { return { mode: 'normal', aiming: null, keymap: KEYMAP }; }
const heroAt = [10, 20];
function aimFor(heroId, opts = {}) {
  const selection = createSelection();
  const input = fakeInput();
  const canvas = { dataset: {} };
  const aim = createAim({
    selection, input, canvas,
    pick: { ground: (x, y) => [x, y] }, // css point = ground point in this fake
    pos: (id, out) => { out[0] = heroAt[0]; out[1] = 0; out[2] = heroAt[1]; return true; },
    attackRange: () => 1.5,
    rank: opts.rank || (() => 1),
  });
  const info = (s) => abilityInfo(HEROES[heroId].slots[s]);
  return { selection, input, canvas, aim, info };
}
const hero = { id: 7, team: 0, heroId: 'brannoc' };
const world = { f: { x: [0], z: [0], team: [0], alive: [0] } };

await check('aim: held W (Brannoc cone) previews a cone from the hero toward the cursor', () => {
  const a = aimFor('brannoc'), act = fakeActions();
  a.input.down.add('KeyW'); a.input.mouse.x = heroAt[0] + 5; a.input.mouse.y = heroAt[1];
  const s = a.aim.update(act, hero, a.info);
  assert.equal(s.slot, 'W'); assert.equal(s.shape, 'cone');
  const d = a.selection.decals(world, () => 1);
  const cone = d.find((x) => x.shape === 'cone'), ring = d.find((x) => x.shape === 'ring' && x.dotted);
  assert.ok(cone && ring, JSON.stringify(d.map((x) => x.shape)));
  assert.equal(cone.x, heroAt[0]); assert.equal(cone.r, 4);
  assert.ok(Math.abs(cone.dir[0] - 1) < 1e-6 && Math.abs(cone.spread - Math.PI / 4) < 1e-6);
  a.input.down.clear();
  a.aim.update(act, hero, a.info);
  assert.equal(a.selection.decals(world, () => 1).filter((x) => x.shape === 'cone').length, 0, 'preview stays after release');
});

await check('aim: an armed Q (Brannoc circle) previews a circle at the cursor, kept inside the cast range', () => {
  const a = aimFor('brannoc'), act = fakeActions();
  act.mode = 'target'; act.aiming = { slot: 'Q', target: 'point', from: 'icon' };
  a.input.mouse.x = heroAt[0] + 30; a.input.mouse.y = heroAt[1]; // far beyond range 7
  const s = a.aim.update(act, hero, a.info);
  assert.equal(s.shape, 'circle'); assert.equal(s.cursor, 'aim'); assert.equal(a.canvas.dataset.cursor, 'aim');
  const c = a.selection.decals(world, () => 1).find((x) => x.shape === 'circle');
  assert.ok(Math.abs(c.x - (heroAt[0] + 7)) < 1e-6 && c.r === 2.5, JSON.stringify(c));
});

await check('aim: Sela Q previews a line; attack-move sets the attack cursor', () => {
  const a = aimFor('sela'), act = fakeActions();
  a.input.down.add('KeyQ'); a.input.mouse.x = heroAt[0]; a.input.mouse.y = heroAt[1] - 4;
  const s = a.aim.update(act, { ...hero, heroId: 'sela' }, a.info);
  assert.equal(s.shape, 'line');
  const l = a.selection.decals(world, () => 1).find((x) => x.shape === 'line');
  assert.ok(l.r === 10 && l.width === 0.8 && Math.abs(l.dir[1] + 1) < 1e-6, JSON.stringify(l));
  a.input.down.clear(); act.mode = 'attackMove';
  assert.equal(a.aim.update(act, hero, a.info).cursor, 'attack');
  assert.equal(a.canvas.dataset.cursor, 'attack');
  act.mode = 'normal';
  assert.equal(a.aim.update(act, hero, a.info).cursor, '');
});

await check('Alt with nothing selected: attack ring plus dotted rings of learned abilities', () => {
  const a = aimFor('brannoc', { rank: (id, s) => (s === 'R' ? 0 : 1) }), act = fakeActions();
  a.aim.update(act, hero, a.info);
  assert.equal(a.selection.decals(world, () => 1).length, 0, 'rings without Alt');
  a.selection.setRanges(true);
  const d = a.selection.decals(world, () => 1);
  const solid = d.filter((x) => x.shape === 'ring' && !x.dotted), dotted = d.filter((x) => x.shape === 'ring' && x.dotted);
  assert.equal(solid.length, 1); assert.equal(solid[0].r, 1.5);
  // Brannoc: Q range 7, W range 4, E passive, R unlearned here
  assert.deepEqual(dotted.map((x) => x.r).sort((p, q) => p - q), [4, 7]);
  return `${solid.length} attack ring, ${dotted.length} ability rings`;
});

await check('aim: no garbage per frame (same decal objects)', () => {
  const a = aimFor('brannoc'), act = fakeActions();
  a.input.down.add('KeyW');
  a.aim.update(act, hero, a.info);
  const p1 = a.selection.preview, c1 = p1.find((x) => x.shape === 'cone');
  for (let k = 0; k < 100; k++) a.aim.update(act, hero, a.info);
  const p2 = a.selection.preview;
  assert.equal(p1, p2); assert.equal(c1, p2.find((x) => x.shape === 'cone'));
});

console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
