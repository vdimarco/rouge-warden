// ITEMS (R7): how a player finds out how to use an item, node only.
// Run: node qa/hollow-crown/item-use.test.mjs
// - The one-time item hint: offered for the first usable item only, never for a passive one, never twice
//   (stored under ITEM_HINT_KEY like the move hint), and kept in memory when storage throws.
// - The hint and tooltip words: "Mending Draught is in slot 1. Press 1 to drink." and the touch twin; the
//   slot tooltip says ACTIVE or PASSIVE and how to use it; the shop line says Active or Passive.
// - The HUD model: an item's cooldown sweep has its real length (cdMax) and an item's refused use flashes
//   that item slot with "Recharging Ns".
// - Input: keys 1-6 use an item at the cursor; confirm mode arms an item that aims; arm(3) arms item 3; the
//   pad uses item 1..6 with LB + X Y B A RB RT and then starts no cast; a long touch shows the tooltip.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createItemHint, itemHintText, itemUseLines, itemShopLine, itemShopLines, itemAimInfo, ITEM_HINT_KEY, PAD_ITEM_BUTTONS } from '../../public/hollow-crown/game/ui/item-help.js';
import { itemTip } from '../../public/hollow-crown/game/ui/card.js';
import { ITEMS, ITEM_IDS } from '../../public/hollow-crown/game/content/items.js';
import { createHudModel } from '../../public/hollow-crown/game/view/hud-model.js';
import { createMatch } from '../../public/hollow-crown/game/view/match.js';
import { createActions } from '../../public/hollow-crown/engine/input/actions.js';
import { createPadControls, PAD } from '../../public/hollow-crown/engine/input/pad.js';

let passed = 0, failed = 0;
async function check(name, fn) {
  try { const note = await fn(); passed++; console.log('ok   ' + name + (note ? '\n     ' + note : '')); }
  catch (e) { failed++; console.log('FAIL ' + name + '\n     ' + (e && e.stack ? e.stack.split('\n').slice(0, 3).join('\n     ') : e)); }
}
const memStore = () => { const d = new Map(); return { getItem: (k) => (d.has(k) ? d.get(k) : null), setItem: (k, v) => d.set(k, String(v)), d }; };

await check('hint: once for the first usable item, then never again (also after a reload)', () => {
  const store = memStore();
  const a = createItemHint(store);
  assert.equal(a.seen(), false);
  assert.equal(a.offer('copper-knife', 2), null, 'a passive item gets no hint');
  assert.equal(a.seen(), false, 'a passive offer does not use up the hint');
  const h = a.offer('mending-draught', 1);
  assert.ok(h && h.slot === 1 && h.name === 'Mending Draught', 'no hint for the draught');
  assert.equal(store.getItem(ITEM_HINT_KEY), '1', 'not stored');
  assert.equal(a.offer('watcher-seed', 2), null, 'offered twice');
  const b = createItemHint(store); // the next page load
  assert.equal(b.seen(), true);
  assert.equal(b.offer('mending-draught', 1), null, 'offered again after a reload');
});
await check('hint: a bad slot or a blocked storage', () => {
  const a = createItemHint(memStore());
  assert.equal(a.offer('mending-draught', 0), null);
  assert.equal(a.offer('mending-draught', 7), null);
  const blocked = { getItem() { throw new Error('denied'); }, setItem() { throw new Error('denied'); } };
  const c = createItemHint(blocked);
  assert.ok(c.offer('mending-draught', 1), 'blocked storage: still offered once');
  assert.equal(c.offer('mending-draught', 1), null, 'blocked storage: offered twice in one page');
  const d = createItemHint(null);
  d.done();
  assert.equal(d.offer('mending-draught', 1), null, 'done() (skipped) ends it');
});
await check('hint text: plain and short, desktop, touch and the folded bag', () => {
  assert.equal(itemHintText('Mending Draught', 1, 'mending-draught', { key: '1' }), 'Mending Draught is in slot 1. Press 1 to drink.');
  assert.equal(itemHintText('Mending Draught', 1, 'mending-draught', { touch: true }), 'Mending Draught is ready. Tap the glowing slot to drink.');
  assert.match(itemHintText('Watcher Seed', 3, 'watcher-seed', { touch: true, folded: true }), /Tap the bag/);
  for (const id of ITEM_IDS) if (ITEMS[id].active) for (const t of [itemHintText(ITEMS[id].name, 6, id, { key: '6' }), itemHintText(ITEMS[id].name, 6, id, { touch: true })]) assert.ok(t.length <= 60, 'long: ' + t);
});
await check('every active item aims like an ability; passives say always on', () => {
  let n = 0;
  for (const id of ITEM_IDS) {
    const a = itemAimInfo(id);
    if (!ITEMS[id].active) { assert.equal(a, null, id); assert.deepEqual(itemUseLines(id), ['Passive: always on']); continue; }
    n++;
    assert.ok(a && ['none', 'point', 'unit'].includes(a.target), id + ' ' + JSON.stringify(a));
    assert.ok(a.cooldown > 0, id + ' cooldown');
    for (const l of [...itemUseLines(id, { key: '4' }), ...itemUseLines(id, { touch: true })]) assert.ok(l.length <= 34, 'long line: ' + l);
    assert.match(itemUseLines(id, { key: '4' })[0], /Press 4/);
    assert.match(itemUseLines(id, { touch: true })[0], /^Tap/);
    assert.match(itemShopLine(id, false), /^Active: press/);
    // every shorter shop line still ends with the verb, and the shortest touch line fits a 390-wide phone
    for (const t of [false, true]) { const ls = itemShopLines(id, t); assert.ok(ls.every((l) => l.endsWith(ls[0].split(' ').pop())), id); }
    assert.ok(itemShopLines(id, true)[1].length <= 22, 'touch line ' + itemShopLines(id, true)[1]);
  }
  assert.match(itemShopLine('copper-knife', true), /^Passive/);
  return n + ' active items';
});
await check('slot tooltip: ACTIVE with the key, PASSIVE without; pad buttons once a pad is used', () => {
  const t = itemTip('mending-draught', { key: '1' });
  assert.match(t, /ACTIVE ITEM/); assert.match(t, /PRESS 1 OR CLICK TO DRINK/);
  assert.match(itemTip('watcher-seed', { key: '2' }), /PRESS 2 TO PLANT AT THE CURSOR\nOR CLICK IT, THEN CLICK WHERE/);
  assert.match(itemTip('mending-draught', { touch: true }), /TAP TO DRINK/);
  assert.match(itemTip('copper-knife', { key: '3' }), /PASSIVE: ALWAYS ON/);
  assert.match(itemTip('mending-draught', { key: '1', pad: true, padButton: PAD_ITEM_BUTTONS[0] }), /PAD: LB \+ X/);
  assert.doesNotMatch(itemTip('mending-draught'), /ACTIVE/, 'the old one-argument tip is unchanged');
});

const level = JSON.parse(fs.readFileSync(new URL('../../public/hollow-crown/game/content/map/ardenmere.json', import.meta.url), 'utf8'));
const match = createMatch({ level, seed: 3, side: 'emberhold', hero: 'brannoc', difficulty: 'easy' });
const hud = createHudModel(match, { count: 0, f: { seen: new Uint8Array(4096) } });
const me = match.player.id;
await check('HUD model: the starting draught is active with its real cooldown; a refused use flashes its slot', () => {
  let m = hud.update({});
  const d = m.player.items[0];
  assert.ok(d && d.id === 'mending-draught' && d.active && d.target === 'none', JSON.stringify(d));
  assert.equal(d.cdMax, 1, 'cdMax (was 0: no sweep for any item)');
  match.rules.giveGold(me, 500);
  const b = match.rules.onBuy(me, 'copper-knife');
  assert.ok(b.ok, 'buy ' + JSON.stringify(b));
  for (let i = 0; i < 40; i++) match.step();
  m = hud.update({});
  const k = m.player.items.find((x) => x && x.id === 'copper-knife');
  assert.ok(k && !k.active && k.target === null, 'passive knife ' + JSON.stringify(k));
  assert.equal(hud.refuse(null, 'cooldown', { item: 1, seconds: 2.3 }), true);
  m = hud.update({});
  assert.equal(m.refused.text, 'Recharging 3s');
  assert.equal(m.refused.item, 1);
  assert.equal(m.player.items[0].flash, true, 'item 1 flashes');
  assert.ok(m.player.abilities.every((a) => !a.flash), 'no ability flashes');
});

// ---- input ----
function fakeInput() {
  const down = new Set();
  return { events: [], mouse: { x: 100, y: 100, inside: true }, focused: false, isDown: (c) => down.has(c), down };
}
const pick = { ground: (x, y) => [x / 10, y / 10], unit: () => null };
await check('keys: 1 uses item 1 at the cursor; confirm mode arms an item that aims; arm(3) and arm(3) again', () => {
  const input = fakeInput();
  const info = { 1: { target: 'none' }, 2: { target: 'point' }, 3: { target: 'unit' } };
  const a = createActions(input, {}, { pick, storage: null, itemInfo: (n) => info[n] || null });
  input.events = [{ type: 'keydown', code: 'Digit1' }];
  let out = a.update({ tick: 1, dt: 0 });
  assert.deepEqual([out[0].type, out[0].slot, out[0].x, out[0].z], ['item', 1, 10, 10]);
  a.setCastMode('confirm');
  input.events = [{ type: 'keyup', code: 'Digit1' }, { type: 'keydown', code: 'Digit2' }];
  out = a.update({ tick: 2, dt: 0 });
  assert.equal(out.length, 0, 'confirm mode: no use yet');
  assert.equal(a.aiming && a.aiming.slot, 'item2');
  input.events = [{ type: 'pointerdown', ptype: 'mouse', button: 0, x: 300, y: 200 }];
  out = a.update({ tick: 3, dt: 0 });
  assert.deepEqual([out[0].type, out[0].slot, out[0].x, out[0].z], ['item', 2, 30, 20]);
  assert.equal(a.arm(3), 'armed'); assert.equal(a.aiming.slot, 'item3');
  assert.equal(a.arm(3), 'off'); assert.equal(a.aiming, null);
  assert.equal(a.arm(1), 'none', 'a no-target item is used at once');
  assert.equal(a.arm(5), 'none', 'an empty slot is not armed');
});
await check('pad: LB + X Y B A RB RT use items 1..6 and start no cast or attack', () => {
  const pad = createPadControls({});
  const st = (pressed) => ({ buttons: Array.from({ length: 17 }, (_, i) => ({ pressed: pressed.includes(i), value: pressed.includes(i) ? 1 : 0 })), axes: [0, 0, 0, 0] });
  pad.update(st([PAD.LB]), { tick: 1 });
  const got = [];
  const order = [PAD.X, PAD.Y, PAD.B, PAD.A, PAD.RB, PAD.RT];
  for (let k = 0; k < 6; k++) {
    const out = pad.update(st([PAD.LB, order[k]]), { tick: 2 + 2 * k });
    assert.ok(out.every((c) => c.type !== 'aim' && c.type !== 'attack' && c.type !== 'cast'), 'collides: ' + JSON.stringify(out));
    got.push(out.filter((c) => c.type === 'item').map((c) => c.slot + (c.auto ? 'a' : '')).join());
    pad.update(st([PAD.LB]), { tick: 3 + 2 * k });
  }
  assert.deepEqual(got, ['1a', '2a', '3a', '4a', '5a', '6a']);
  pad.update(st([]), { tick: 20 });
  const x = pad.update(st([PAD.X]), { tick: 21 });
  assert.ok(x.some((c) => c.type === 'aim' && c.slot === 'Q'), 'X without LB still aims Q');
});

console.log(`\n${passed} passed, ${failed} failed`);
if (failed) process.exit(1);
