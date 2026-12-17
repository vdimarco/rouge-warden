// Item, build-line, shop-access and economy checks for Hollow Crown (P5B, R5; M-ITEMS and the R4 carry-over).
// Plays the real rules on Ardenmere with the sim, as rules.test.mjs does.
// Run: node qa/hollow-crown/items.test.mjs
import assert from 'node:assert/strict';
import fs from 'node:fs';

const R = new URL('../../public/hollow-crown/', import.meta.url);
const S = await import(new URL('engine/sim/index.js', R));
const C = await import(new URL('game/content/index.js', R));
const IA = await import(new URL('game/content/item-actives.js', R));
const { createRules } = await import(new URL('game/rules/index.js', R));
const BS = await import(new URL('game/bots/shop.js', R));
const UI = await import(new URL('game/ui/shop.js', R));
const { createSimContext, stepSim, queueDamage, applyStatus, statusCount } = S;
const LEVEL = JSON.parse(fs.readFileSync(new URL('game/content/map/ardenmere.json', R), 'utf8'));
const E = C.ECONOMY;

let passed = 0;
const tests = [];
const test = (name, fn) => tests.push([name, fn]);
const T = (s) => Math.round(s * 30);

function match(seed = 5) {
  const ctx = createSimContext({ seed, level: LEVEL, content: C.simContent() });
  const rules = createRules(ctx, C);
  rules.setup();
  const log = [];
  for (const t of ['waystoneStart', 'waystoneCancel', 'waystoneOpen', 'itemBought']) ctx.events.on(t, (e) => log.push({ ...e, type: t }));
  return { ctx, rules, log, f: ctx.world.f };
}
function run(m, n) { for (let k = 0; k < n; k++) { stepSim(m.ctx); m.rules.step(); } }
const I = (m, id) => m.ctx.world.idx(id);
function tp(m, id, x, z) { const i = I(m, id), f = m.f; f.x[i] = f.px[i] = x; f.z[i] = f.pz[i] = z; S.issue(m.ctx, id, { type: 'stop' }); }
const watch = (m, team) => m.rules.structures.find((s) => s.team === team && s.type === 'watch');

// ---------- the list ----------
test('items: at least 22, at least 6 actives, every finished price is its parts plus its fee', () => {
  assert.ok(C.ITEM_IDS.length >= 22, `${C.ITEM_IDS.length} items`);
  const actives = C.ITEM_IDS.filter((id) => C.ITEMS[id].active);
  assert.ok(actives.length >= 6, `${actives.length} actives`);
  for (const id of C.ITEM_IDS) {
    const it = C.ITEMS[id];
    assert.ok(it.name && it.short && it.text, id + ' text');
    for (const p of it.from) assert.ok(C.ITEMS[p], id + ' part ' + p);
    if (it.from.length) assert.equal(it.from.reduce((a, p) => a + C.ITEMS[p].cost, 0) + it.fee, it.cost, id + ' price');
  }
  const counters = new Set(C.ITEM_IDS.flatMap((id) => C.ITEMS[id].counters));
  for (const k of ['heal', 'control', 'armor', 'hidden', 'chase', 'steel', 'arcane']) assert.ok(counters.has(k), 'no counter for ' + k);
  return `${C.ITEM_IDS.length} items, ${actives.length} actives (${actives.join(', ')}); counters ${[...counters].join(', ')}`;
});

test('builds: 2 or 3 lines a hero, 5 different core items each, chosen by the enemy damage type; no repeats (Sela, Wren)', () => {
  const heroes = Object.keys(C.HEROES);
  const lines = {};
  for (const h of heroes) {
    const st = C.buildFor(h, [{ role: 'carry' }, { role: 'assassin' }]), ar = C.buildFor(h, [{ role: 'mage' }, { role: 'support' }]), mx = C.buildFor(h, []);
    assert.equal(st.line, 'steel'); assert.equal(ar.line, 'arcane'); assert.equal(mx.line, 'mixed');
    const distinct = new Set([st.core.join(), ar.core.join(), mx.core.join()]).size;
    assert.ok(distinct >= 2 && distinct <= 3, h + ': ' + distinct + ' lines');
    for (const b of [st, ar, mx]) {
      assert.equal(b.core.length, 5, h + ' core');
      assert.equal(new Set(b.list).size, b.list.length, h + ' ' + b.line + ' repeats ' + b.list.join());
      for (const id of b.list) assert.ok(C.ITEMS[id], h + ' ' + id);
    }
    lines[h] = distinct;
  }
  for (const h of ['sela', 'wren']) assert.equal(new Set(C.BUILDS[h]).size, C.BUILDS[h].length, h + ' BUILDS repeat');
  // a steel-heavy enemy team gets more armor than an arcane-heavy one
  const armor = (b) => b.core.reduce((a, id) => a + (C.ITEMS[id].stats.armor || 0), 0);
  const mres = (b) => b.core.reduce((a, id) => a + (C.ITEMS[id].stats.mres || 0), 0);
  let ok = 0;
  for (const h of Object.keys(C.BUILD_LINES)) {
    const st = C.buildFor(h, [{ role: 'carry' }]), ar = C.buildFor(h, [{ role: 'mage' }]);
    if (armor(st) >= armor(ar) && mres(ar) >= mres(st)) ok++;
  }
  assert.equal(ok, Object.keys(C.BUILD_LINES).length, 'steel lines carry the armor, arcane lines the resist');
  return Object.entries(lines).map(([h, n]) => `${h} ${n}`).join(', ');
});

// ---------- the sim ----------
test('sim: every item status and active is in the table (from item-actives.js), and every item buys', () => {
  const m = match();
  for (const s of IA.ITEM_STATUSES) assert.ok(m.ctx.statusDefs.byId.has(s.id), 'status ' + s.id);
  for (const a of IA.ITEM_ABILITIES) assert.ok(m.ctx.abilities.byId.has(a.id), 'ability ' + a.id);
  run(m, 1);
  const id = m.rules.spawnHero('gorrum', 0);
  run(m, 1);
  let n = 0;
  for (const it of C.ITEM_IDS) {
    m.rules.giveGold(id, 5000);
    const info = m.rules.heroInfo(id);
    for (let k = 0; k < info.items.length; k++) if (info.items[k]) m.rules.onSell(id, k);
    const r = m.rules.onBuy(id, it);
    assert.ok(r.ok, it + ': ' + r.reason);
    n++;
  }
  return `${IA.ITEM_STATUSES.length} statuses, ${IA.ITEM_ABILITIES.length} actives in the table; ${n} items bought`;
});

test('six active items all work and the sixth keeps its cooldown after selling the first', () => {
  const m = match();
  run(m, 1);
  const a = m.rules.spawnHero('oriel', 0), b = m.rules.spawnHero('brannoc', 0);
  run(m, 1);
  const skill = S.abilityAt(m.ctx, b, 0);
  for (const [i, item] of m.rules.heroInfo(a).items.entries()) if (item) m.rules.onSell(a, i);
  m.rules.giveGold(a, 10000);
  for (const id of ['watcher-seed', 'glimmer-dust', 'moonlit-lens', 'heartwood-totem', 'tidecall-locket', 'kilnplate']) {
    assert.ok(m.rules.onBuy(a, id).ok, id);
  }
  const slots = m.rules.heroInfo(a).items.map((x, i) => {
    const c = m.rules.itemCommand(a, i, { target: b });
    assert.ok(c && S.canCast(m.ctx, a, c.slot) === true, x.id);
    return c.slot;
  });
  assert.deepEqual(slots, [4, 5, 6, 7, 8, 9]);
  assert.equal(S.abilityAt(m.ctx, b, 0), skill, 'adjacent hero skill changed');
  const armor = m.f.armor[I(m, b)];
  S.queueCommand(m.ctx, m.rules.itemCommand(a, 5));
  run(m, 2);
  assert.ok(m.f.armor[I(m, b)] > armor);
  const cd = S.cooldownLeft(m.ctx, a, slots[5]);
  assert.ok(cd > 0);
  assert.ok(m.rules.onSell(a, 0).ok);
  assert.equal(S.cooldownLeft(m.ctx, a, m.rules.itemCommand(a, 5).slot), cd);
});

test('counters: River Pearl adds resist, Rust takes 4 armor, Ashen cuts a heal by 40%', () => {
  const m = match();
  run(m, 1);
  const a = m.rules.spawnHero('sela', 0), b = m.rules.spawnHero('gorrum', 1);
  run(m, 1);
  const mres0 = m.f.mres[I(m, a)];
  m.rules.onBuy(a, 'river-pearl');
  run(m, 1);
  assert.ok(Math.abs(m.f.mres[I(m, a)] - mres0 - 0.10) < 1e-6, 'pearl resist ' + m.f.mres[I(m, a)]);
  const arm0 = m.f.armor[I(m, b)];
  applyStatus(m.ctx, b, 'rust', a, { duration: 4 });
  run(m, 1);
  assert.ok(Math.abs(m.f.armor[I(m, b)] - (arm0 - 4)) < 1e-6, 'rust armor ' + m.f.armor[I(m, b)]);
  // heal 100 on a hurt hero, with and without Ashen
  const heal = (ash) => {
    const i = I(m, b);
    m.f.hp[i] = m.f.hpMax[i] - 300;
    if (ash) applyStatus(m.ctx, b, 'ashen', a, { duration: 3 });
    const before = m.f.hp[i];
    queueDamage(m.ctx, { source: b, target: b, amount: 100, type: 'heal', flags: 0 });
    run(m, 1);
    return m.f.hp[i] - before;
  };
  const full = heal(false), cut = heal(true);
  assert.ok(cut < full * 0.7 && cut > full * 0.5, `heal ${full.toFixed(1)} -> ${cut.toFixed(1)}`);
  return `resist +${(m.f.mres[I(m, a)] - mres0).toFixed(2)}; armor ${arm0.toFixed(1)} -> ${(arm0 - 4).toFixed(1)}; heal ${full.toFixed(0)} -> ${cut.toFixed(0)} under Ashen`;
});

test('respawn restores traits, learned passives and the current inventory, including purchases while dead', () => {
  const m = match();
  const a = m.rules.spawnHero('brannoc', 0), b = m.rules.spawnHero('sela', 1);
  run(m, 1);
  const i = I(m, a), armor = m.f.armor[i], max = m.f.hpMax[i];
  assert.ok(m.rules.learn(a, 'E').ok);
  m.rules.giveGold(a, 5000);
  assert.ok(m.rules.onBuy(a, 'kilnplate').ok);
  const slot = m.rules.itemCommand(a, 1).slot;
  assert.ok(S.cast(m.ctx, a, slot));
  applyStatus(m.ctx, a, 'slow', b, { duration: 30, value: 40 });
  queueDamage(m.ctx, { source: b, target: a, amount: 10000, type: 'true' });
  run(m, 1);
  assert.ok(m.f.dead[i]);
  assert.ok(m.rules.onBuy(a, 'briarcoat').ok);
  run(m, T(m.rules.heroInfo(a).respawnIn) + 1);
  assert.ok(!m.f.dead[i]);
  assert.equal(statusCount(m.ctx, a, 'heavy-frame'), 1);
  assert.equal(statusCount(m.ctx, a, 'banked-heat'), 1);
  assert.equal(statusCount(m.ctx, a, 'slow'), 0);
  assert.equal(statusCount(m.ctx, a, 'bastion'), 0);
  assert.ok(S.cooldownLeft(m.ctx, a, slot) > 0);
  assert.equal(m.f.armor[i], armor + 16);
  assert.equal(m.f.hp[i], max + 300);
});

test('Ashen reduces each heal before the HP cap and credits only HP restored', () => {
  const m = match();
  const healer = m.rules.spawnHero('oriel', 0), ally = m.rules.spawnHero('gorrum', 0), enemy = m.rules.spawnHero('sela', 1);
  const i = I(m, ally), amounts = [];
  applyStatus(m.ctx, ally, 'ashen', enemy, { duration: 3 });
  m.f.hp[i] = m.f.hpMax[i] - 100;
  m.ctx.events.on('healed', (e) => { if (e.target === ally) amounts.push(e.amount); });
  for (let n = 0; n < 2; n++) queueDamage(m.ctx, { source: healer, target: ally, amount: 100, type: 'heal' });
  S.resolveDamage(m.ctx);
  m.ctx.events.flush();
  assert.deepEqual(amounts, [60, 40]);
  assert.equal(m.f.hp[i], m.f.hpMax[i]);
  assert.equal(m.rules.heroInfo(healer).healing, 100);
  assert.equal(statusCount(m.ctx, ally, 'warm-breath-speed'), 1);
});

test('actives: Tidecall washes off a stun and shields; Skipstone skips; Kilnplate gives allies armor', () => {
  const m = match();
  run(m, 1);
  const a = m.rules.spawnHero('oriel', 0), b = m.rules.spawnHero('brannoc', 0);
  run(m, 1);
  for (const it of ['tidecall-locket', 'skipstone-boots', 'kilnplate']) { m.rules.giveGold(a, 2000); assert.ok(m.rules.onBuy(a, it).ok, it); }
  run(m, 1);
  const slotOf = (it) => m.rules.heroInfo(a).items.findIndex((x) => x && x.id === it);
  // Tidecall on a stunned ally
  applyStatus(m.ctx, b, 'stun', -1, { duration: 3 });
  run(m, 1);
  assert.ok(statusCount(m.ctx, b, 'stun'), 'stunned');
  S.queueCommand(m.ctx, m.rules.itemCommand(a, slotOf('tidecall-locket'), { target: b }));
  run(m, T(1));
  assert.ok(!statusCount(m.ctx, b, 'stun'), 'stun washed off');
  assert.ok(statusCount(m.ctx, b, 'tidecall-ward'), 'shield on');
  // Kilnplate: ally armor
  const arm0 = m.f.armor[I(m, b)];
  S.queueCommand(m.ctx, m.rules.itemCommand(a, slotOf('kilnplate'), {}));
  run(m, T(1));
  assert.ok(m.f.armor[I(m, b)] >= arm0 + 6 - 1e-6, `bastion ${arm0} -> ${m.f.armor[I(m, b)]}`);
  // Skipstone: a skip of up to 6 tiles
  const i = I(m, a), x0 = m.f.x[i], z0 = m.f.z[i];
  S.queueCommand(m.ctx, m.rules.itemCommand(a, slotOf('skipstone-boots'), { x: x0 + 5, z: z0 + 5 }));
  run(m, T(1));
  const d = Math.hypot(m.f.x[i] - x0, m.f.z[i] - z0);
  assert.ok(d > 3, 'skipped ' + d.toFixed(2));
  return `stun gone, shield on; armor ${arm0.toFixed(1)} -> ${m.f.armor[I(m, b)].toFixed(1)}; skip ${d.toFixed(1)} tiles`;
});

// ---------- shop access ----------
test('Waystone and Recall replace each other only on a valid start, and stop an old pursuit', () => {
  const m = match();
  run(m, 1);
  const id = m.rules.spawnHero('wren', 0), foe = m.rules.spawnHero('mirrow', 1);
  run(m, 1);
  const W = watch(m, 0);
  tp(m, id, 64, 64);
  m.rules.recall(id);
  assert.equal(m.rules.waystone(id).reason, 'far');
  assert.ok(m.rules.recallLeft(id) > 0);
  tp(m, id, W.x + 2.5, W.z);
  assert.ok(m.rules.waystone(id).ok);
  assert.equal(m.rules.recallLeft(id), 0);
  S.issue(m.ctx, id, { type: 'recall' });
  assert.equal(m.rules.waystoneLeft(id), 0);
  assert.ok(m.rules.recallLeft(id) > 0);
  m.rules.cancelRecall(id);
  S.issue(m.ctx, id, { type: 'attack', target: foe });
  assert.ok(m.rules.waystone(id).ok);
  assert.equal(m.f.order[I(m, id)], S.ORDER.none, 'old attack cleared');
  run(m, T(E.waystone.seconds) + 2);
  assert.equal(m.rules.heroInfo(id).waystone, 'open');
});


test('waystone: refused away from the fountain; a 3 s channel by an outer tower opens the shop; walking off closes it; damage breaks it', () => {
  const m = match();
  run(m, 1);
  const id = m.rules.spawnHero('wren', 0), foe = m.rules.spawnHero('mirrow', 1);
  run(m, 1);
  m.rules.giveGold(id, 3000);
  const W = watch(m, 0), i = I(m, id);
  // far from everything
  tp(m, id, 64, 64);
  run(m, 1);
  assert.equal(m.rules.onBuy(id, 'copper-knife').reason, 'far');
  assert.equal(m.rules.waystone(id).reason, 'far');
  assert.equal(m.rules.heroInfo(id).waystone, null);
  // by the tower
  tp(m, id, W.x + 2.5, W.z);
  run(m, 1);
  assert.equal(m.rules.heroInfo(id).waystone, 'ready');
  assert.ok(m.rules.waystone(id).ok);
  run(m, T(E.waystone.seconds) - 3);
  assert.equal(m.rules.heroInfo(id).nearShop, false, 'not before 3 s');
  run(m, 5);
  assert.equal(m.rules.heroInfo(id).waystone, 'open');
  assert.equal(m.rules.heroInfo(id).nearShop, true);
  assert.ok(m.rules.onBuy(id, 'copper-knife').ok, 'buys at the waystone');
  // walk off: closed
  tp(m, id, W.x + 12, W.z);
  run(m, 2);
  assert.equal(m.rules.heroInfo(id).nearShop, false, 'closed after walking off');
  // damage from an enemy breaks the channel
  tp(m, id, W.x + 2.5, W.z);
  run(m, 1);
  m.rules.waystone(id);
  run(m, 10);
  queueDamage(m.ctx, { source: foe, target: id, amount: 5, type: 'true', flags: 0 });
  run(m, 2);
  assert.ok(m.log.some((e) => e.type === 'waystoneCancel' && e.reason === 'damage'), 'broken by damage');
  run(m, T(4));
  assert.equal(m.rules.heroInfo(id).nearShop, false);
  void i;
  return `start, open after ${E.waystone.seconds} s, bought, closed on walking off, broken by damage (${m.log.map((e) => e.type).join(' ')})`;
});

test('towers: a Watch shot on a level-1 hero is at most 15% of its HP, and full from level 6', () => {
  const out = [];
  for (const hero of Object.keys(C.HEROES)) {
    const m = match();
    run(m, 1);
    const id = m.rules.spawnHero(hero, 0);
    run(m, 1);
    const W = watch(m, 1);
    const shots = [];
    m.ctx.events.on('damaged', (e) => { if (e.target === id && e.source === W.id) shots.push(e.amount); });
    tp(m, id, W.x + 4, W.z);
    run(m, T(1.6));
    assert.ok(shots.length >= 1, hero + ' no shot');
    const pct = shots[0] / m.f.hpMax[I(m, id)];
    assert.ok(pct <= 0.15, `${hero} ${(100 * pct).toFixed(1)}%`);
    out.push(`${hero} ${(100 * pct).toFixed(1)}%`);
  }
  assert.equal(Math.min(100, E.structures.heroDmgPct + 5 * E.structures.heroDmgPerLevel), 100, 'full at level 6');
  return out.join(', ');
});

// ---------- bots ----------
test('bots: shop by the rules\' line, then the extras (the boots upgrade uses the boots)', () => {
  const m = match();
  run(m, 1);
  const id = m.rules.spawnHero('brannoc', 0);
  m.rules.spawnHero('sela', 1); m.rules.spawnHero('mirrow', 1);
  run(m, 1);
  const info0 = m.rules.heroInfo(id);
  assert.equal(info0.buildLine, 'steel', 'two steel enemies');
  const state = { step: 0 }, bought = [];
  for (let k = 0; k < 60 && state.step < info0.build.length; k++) {
    m.rules.giveGold(id, 600);
    const it = BS.shopStep(m.rules, C, 'brannoc', id, m.rules.heroInfo(id), state);
    if (it) bought.push(it);
  }
  assert.equal(state.step, info0.build.length, 'whole list: ' + bought.join());
  const held = m.rules.heroInfo(id).items.filter(Boolean).map((x) => x.id);
  assert.ok(held.includes('skipstone-boots') && !held.includes('roadwalker-boots'), 'boots upgraded: ' + held.join());
  assert.ok(BS.wantGold(C, 'brannoc', m.rules.heroInfo(id), state) === -1);
  return `${info0.buildLine}: ${info0.build.join(', ')}; holds ${held.join(', ')}`;
});

// ---------- the shop panel model ----------
test('full build: a real upgrade still prompts a purchase while a sidegrade does not', () => {
  const p = { hero: 'sela', gold: 1600, buildCore: 1, build: ['rustbite-pick', 'moonlit-lens'],
    items: ['gale-striders', 'cinderedge', 'kilnplate', 'mossweave-cloak', 'thirstthorn', 'briarcoat'].map((id) => ({ id })) };
  const m = { player: p, enemies: [], shop: { near: true } };
  assert.equal(UI.shopGlow(m), true);
  assert.equal(UI.nextPick(m), 'moonlit-lens');
  p.items[2] = { id: 'moonlit-lens' };
  assert.equal(UI.shopGlow(m), false);
  assert.equal(UI.nextPick(m), null);
  p.items[2] = null;
  assert.equal(UI.nextPick(m), 'rustbite-pick');
  assert.equal(UI.shopGlow(m), true);
});

test('shop rows: Core and Next, nothing twice or held; the glow when the next pick is affordable', () => {
  const p = { hero: 'sela', gold: 300, items: [{ id: 'mending-draught' }, null, null, null, null, null] };
  const m = { player: p, enemies: [{ hero: 'mirrow' }, { hero: 'oriel' }, { hero: 'wren' }], shop: { near: true } };
  const rows = UI.shopRows(m);
  assert.equal(rows.core.length, 5);
  assert.ok(rows.next.length >= 1);
  const all = [...rows.core, ...rows.next];
  assert.equal(new Set(all).size, all.length);
  assert.ok(rows.next.includes('glimmer-dust'), 'a hider among the enemies: ' + rows.next.join());
  assert.equal(UI.nextPick(m), rows.core[0]);
  assert.equal(UI.shopGlow(m), false, '300 gold');
  p.gold = 400;
  assert.equal(UI.shopGlow(m), true, '400 gold for the boots');
  p.items[1] = { id: 'roadwalker-boots' };
  assert.equal(UI.nextPick(m), rows.core[1]);
  return `core ${rows.core.join(', ')}; next ${rows.next.join(', ')}`;
});

for (const [name, fn] of tests) {
  try { const note = fn(); passed++; console.log('ok   ' + name + (note ? '\n     ' + note : '')); }
  catch (e) { console.log('FAIL ' + name + '\n     ' + (e && e.stack ? e.stack.split('\n').slice(0, 3).join('\n     ') : e)); }
}
console.log(`${passed}/${tests.length} item checks passed`);
process.exit(passed === tests.length ? 0 : 1);
