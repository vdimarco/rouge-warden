// The items (BIBLE 14) as data. Package G3; P5B (R5, M-ITEMS) grew the list from 12 to 25.
// ITEMS[id] = { id, name, kind: 'consumable'|'component'|'finished', cost, from: [ids], fee, stats, status, active,
//   stack, short, text, counters }.
// cost is the full price. A finished item costs its components plus the fee (BIBLE "+ 500" and so on).
// stats are for the HUD; the sim gets them through the permanent status 'item.<id>' (content/item-actives.js).
// active is an ability id ('<item>.use') or null. stack is how many charges share one slot.
// short: the one-line effect for the shop and tooltips. counters: what the item answers (P5B), one or more of
// 'steel' (attack damage), 'arcane' (ability damage), 'heal' (anti-heal), 'control' (dispel or save),
// 'armor' (armor-break), 'hidden' (detection), 'chase' (mobility).
import { HEROES } from './heroes.js';
export const ITEM_IDS = Object.freeze(['mending-draught', 'watcher-seed', 'glimmer-dust',
  'copper-knife', 'quilted-vest', 'wick-charm', 'bramble-band', 'roadwalker-boots',
  'soot-vial', 'river-pearl', 'iron-file', 'marrow-thorn', 'feather-cord',
  'cinderedge', 'briarcoat', 'moonlit-lens', 'gale-striders', 'heartwood-totem',
  'ashen-brand', 'tidecall-locket', 'rustbite-pick', 'mossweave-cloak', 'thirstthorn', 'skipstone-boots', 'kilnplate']);

function item(id, o) {
  return {
    id, name: o.name, kind: o.kind, cost: o.cost, from: o.from || [], fee: o.fee || 0, stats: o.stats || {},
    status: o.kind === 'consumable' ? null : `item.${id}`, active: o.active ? `${id}.use` : null, stack: o.stack || 1,
    maxPlanted: o.maxPlanted || 0, short: o.short, text: o.text, counters: Object.freeze(o.counters || []),
  };
}

export const ITEMS = {
  // ---------- consumables ----------
  'mending-draught': item('mending-draught', { name: 'Mending Draught', kind: 'consumable', cost: 60, stack: 3, active: true, short: '300 HP over 10 s',
    text: 'Restores 300 HP over 10 s. Taking hero or tower damage stops it.' }),
  'watcher-seed': item('watcher-seed', { name: 'Watcher Seed', kind: 'consumable', cost: 75, stack: 3, active: true, maxPlanted: 2, short: 'Vision 11 for 180 s',
    text: 'Plant a glowing sprout (range 5) that sees 11 tiles for 180 s. Two at a time.' }),
  'glimmer-dust': item('glimmer-dust', { name: 'Glimmer Dust', kind: 'consumable', cost: 80, stack: 2, active: true, short: 'Shows hidden foes, 6 s',
    counters: ['hidden'], text: 'Throw (range 8): shows everything within 6 tiles, hidden heroes too, for 6 s.' }),
  // ---------- components ----------
  'copper-knife': item('copper-knife', { name: 'Copper Knife', kind: 'component', cost: 350, stats: { damage: 12 }, short: '+12 damage', text: '+12 damage' }),
  'quilted-vest': item('quilted-vest', { name: 'Quilted Vest', kind: 'component', cost: 350, stats: { armor: 4 }, short: '+4 armor', counters: ['steel'], text: '+4 armor' }),
  'wick-charm': item('wick-charm', { name: 'Wick Charm', kind: 'component', cost: 400, stats: { manaMax: 150, manaRegen: 1 }, short: '+150 mana, +1 regen', text: '+150 mana, +1 mana regen' }),
  'bramble-band': item('bramble-band', { name: 'Bramble Band', kind: 'component', cost: 400, stats: { hpMax: 200 }, short: '+200 HP', text: '+200 HP' }),
  'roadwalker-boots': item('roadwalker-boots', { name: 'Roadwalker Boots', kind: 'component', cost: 400, stats: { speed: 0.6 }, short: '+0.6 speed', text: '+0.6 move speed' }),
  'soot-vial': item('soot-vial', { name: 'Soot Vial', kind: 'component', cost: 300, stats: {}, short: 'Hits cut healing 40%', counters: ['heal'],
    text: 'Your attacks leave Ashen on the target for 2 s: it heals 40% less.' }),
  'river-pearl': item('river-pearl', { name: 'River Pearl', kind: 'component', cost: 350, stats: { mres: 10 }, short: '+10% spell resist', counters: ['arcane'],
    text: '+10% resistance to ability damage' }),
  'iron-file': item('iron-file', { name: 'Iron File', kind: 'component', cost: 300, stats: { damage: 6, atkSpeed: 10 }, short: '+6 dmg, +10% atk', text: '+6 damage, +10% attack speed' }),
  'marrow-thorn': item('marrow-thorn', { name: 'Marrow Thorn', kind: 'component', cost: 350, stats: { lifesteal: 10 }, short: '+10% lifesteal', text: 'Attacks heal you for 10% of the damage' }),
  'feather-cord': item('feather-cord', { name: 'Feather Cord', kind: 'component', cost: 300, stats: { speed: 0.3, manaMax: 100 }, short: '+0.3 speed, +100 mana', text: '+0.3 move speed, +100 mana' }),
  // ---------- finished ----------
  cinderedge: item('cinderedge', { name: 'Cinderedge', kind: 'finished', cost: 1200, from: ['copper-knife', 'copper-knife'], fee: 500,
    stats: { damage: 30 }, short: '+30 damage, burn', text: '+30 damage; attacks burn for 20 over 2 s' }),
  briarcoat: item('briarcoat', { name: 'Briarcoat', kind: 'finished', cost: 1100, from: ['quilted-vest', 'bramble-band'], fee: 350,
    stats: { armor: 6, hpMax: 300, reflect: 20 }, short: '+6 armor, +300 HP', counters: ['steel'], text: '+6 armor, +300 HP; returns 20% of melee attack damage taken' }),
  'moonlit-lens': item('moonlit-lens', { name: 'Moonlit Lens', kind: 'finished', cost: 1150, from: ['wick-charm', 'wick-charm'], fee: 350, active: true,
    stats: { manaMax: 300, spellAmp: 15 }, short: '+300 mana, +15% power', counters: ['hidden'], text: '+300 mana, +15% ability damage. Use: reveal radius 8 at a point for 4 s' }),
  'gale-striders': item('gale-striders', { name: 'Gale Striders', kind: 'finished', cost: 1050, from: ['roadwalker-boots', 'copper-knife'], fee: 300,
    stats: { speed: 1.2, atkSpeed: 25 }, short: '+1.2 speed, +25% atk', counters: ['chase'], text: '+1.2 move speed, +25% attack speed' }),
  'heartwood-totem': item('heartwood-totem', { name: 'Heartwood Totem', kind: 'finished', cost: 1150, from: ['bramble-band', 'wick-charm'], fee: 350, active: true,
    stats: { hpMax: 250, manaMax: 150 }, short: '+250 HP, heal allies', text: '+250 HP, +150 mana. Use: heal allies within 7 for 150' }),
  'ashen-brand': item('ashen-brand', { name: 'Ashen Brand', kind: 'finished', cost: 1000, from: ['copper-knife', 'soot-vial'], fee: 350,
    stats: { damage: 22 }, short: '+22 dmg, cuts healing', counters: ['heal'],
    text: '+22 damage; attacks leave Ashen for 3 s: the target heals 40% less' }),
  'tidecall-locket': item('tidecall-locket', { name: 'Tidecall Locket', kind: 'finished', cost: 1050, from: ['river-pearl', 'wick-charm'], fee: 300, active: true,
    stats: { mres: 15, manaMax: 150, manaRegen: 1 }, short: '+15% resist, cleanse', counters: ['arcane', 'control'],
    text: '+15% spell resist, +150 mana. Use (range 8): wash an ally hero or yourself clean of slows, roots, stuns and other ' +
      'removable harm, and shield 150 for 3 s' }),
  'rustbite-pick': item('rustbite-pick', { name: 'Rustbite Pick', kind: 'finished', cost: 1000, from: ['copper-knife', 'iron-file'], fee: 350,
    stats: { damage: 20, atkSpeed: 10 }, short: '+20 dmg, breaks armor', counters: ['armor'],
    text: '+20 damage, +10% attack speed; attacks leave Rust for 4 s: -4 armor' }),
  'mossweave-cloak': item('mossweave-cloak', { name: 'Mossweave Cloak', kind: 'finished', cost: 1050, from: ['river-pearl', 'bramble-band'], fee: 300,
    stats: { mres: 20, hpMax: 300, hpRegen: 2 }, short: '+20% resist, +300 HP', counters: ['arcane'],
    text: '+20% spell resist, +300 HP, +2 HP regen' }),
  thirstthorn: item('thirstthorn', { name: 'Thirstthorn', kind: 'finished', cost: 1050, from: ['copper-knife', 'marrow-thorn'], fee: 350,
    stats: { damage: 18, lifesteal: 16 }, short: '+18 dmg, +16% lifesteal', counters: ['steel'],
    text: '+18 damage; attacks heal you for 16% of the damage' }),
  'skipstone-boots': item('skipstone-boots', { name: 'Skipstone Boots', kind: 'finished', cost: 1050, from: ['roadwalker-boots', 'feather-cord'], fee: 350, active: true,
    stats: { speed: 1.0, manaMax: 100 }, short: '+1.0 speed, skip 6', counters: ['chase', 'control'],
    text: '+1.0 move speed, +100 mana. Use: skip up to 6 tiles to a point' }),
  kilnplate: item('kilnplate', { name: 'Kilnplate', kind: 'finished', cost: 1000, from: ['quilted-vest', 'quilted-vest'], fee: 300, active: true,
    stats: { armor: 10, hpRegen: 2 }, short: '+10 armor, ally armor', counters: ['steel'],
    text: '+10 armor, +2 HP regen. Use: allies within 6 get +6 armor for 4 s' }),
};

// ---------- build lines (P5B, M-ITEMS) ----------
// Each hero has 2 or 3 lines of 5 core items, chosen by the enemy team's damage: 'steel' (mostly attack damage),
// 'arcane' (mostly ability damage) and 'mixed'. After the core, EXTRAS are bought in order (a boots upgrade and
// a sixth item), so late gold is not left unspent. BUILDS keeps the 'mixed' line: the default for checks and
// for callers that do not know the enemy.
export const BUILD_LINES = Object.freeze({
  brannoc: Object.freeze({
    steel: ['roadwalker-boots', 'kilnplate', 'briarcoat', 'heartwood-totem', 'rustbite-pick'],
    arcane: ['roadwalker-boots', 'mossweave-cloak', 'tidecall-locket', 'heartwood-totem', 'briarcoat'],
    mixed: ['roadwalker-boots', 'briarcoat', 'heartwood-totem', 'mossweave-cloak', 'gale-striders'],
  }),
  sela: Object.freeze({
    steel: ['roadwalker-boots', 'cinderedge', 'thirstthorn', 'gale-striders', 'kilnplate'],
    arcane: ['roadwalker-boots', 'cinderedge', 'gale-striders', 'mossweave-cloak', 'ashen-brand'],
    mixed: ['roadwalker-boots', 'cinderedge', 'gale-striders', 'rustbite-pick', 'briarcoat'],
  }),
  oriel: Object.freeze({
    steel: ['roadwalker-boots', 'watcher-seed', 'heartwood-totem', 'kilnplate', 'tidecall-locket'],
    arcane: ['roadwalker-boots', 'watcher-seed', 'tidecall-locket', 'heartwood-totem', 'mossweave-cloak'],
    mixed: ['roadwalker-boots', 'watcher-seed', 'heartwood-totem', 'moonlit-lens', 'briarcoat'],
  }),
  mirrow: Object.freeze({
    steel: ['roadwalker-boots', 'cinderedge', 'rustbite-pick', 'gale-striders', 'briarcoat'],
    arcane: ['roadwalker-boots', 'cinderedge', 'mossweave-cloak', 'gale-striders', 'ashen-brand'],
    mixed: ['roadwalker-boots', 'cinderedge', 'gale-striders', 'briarcoat', 'moonlit-lens'],
  }),
  gorrum: Object.freeze({
    steel: ['roadwalker-boots', 'briarcoat', 'thirstthorn', 'kilnplate', 'gale-striders'],
    arcane: ['roadwalker-boots', 'mossweave-cloak', 'cinderedge', 'heartwood-totem', 'tidecall-locket'],
    mixed: ['roadwalker-boots', 'briarcoat', 'cinderedge', 'heartwood-totem', 'gale-striders'],
  }),
  wren: Object.freeze({
    steel: ['roadwalker-boots', 'moonlit-lens', 'kilnplate', 'heartwood-totem', 'tidecall-locket'],
    arcane: ['roadwalker-boots', 'moonlit-lens', 'mossweave-cloak', 'tidecall-locket', 'heartwood-totem'],
    mixed: ['roadwalker-boots', 'moonlit-lens', 'heartwood-totem', 'tidecall-locket', 'briarcoat'],
  }),
  // P6C (R5 carry-over: bots of the four R5 heroes bought from borrowed role lines): their own lines.
  pell: Object.freeze({ // mobile melee assassin: damage and speed first, armor or resist last
    steel: ['roadwalker-boots', 'cinderedge', 'briarcoat', 'gale-striders', 'rustbite-pick'],
    arcane: ['roadwalker-boots', 'cinderedge', 'mossweave-cloak', 'gale-striders', 'ashen-brand'],
    mixed: ['roadwalker-boots', 'cinderedge', 'thirstthorn', 'gale-striders', 'briarcoat'],
  }),
  hesper: Object.freeze({ // zone controller: mana and power, then a save
    steel: ['roadwalker-boots', 'moonlit-lens', 'kilnplate', 'tidecall-locket', 'briarcoat'],
    arcane: ['roadwalker-boots', 'moonlit-lens', 'mossweave-cloak', 'tidecall-locket', 'heartwood-totem'],
    mixed: ['roadwalker-boots', 'moonlit-lens', 'tidecall-locket', 'briarcoat', 'heartwood-totem'],
  }),
  fenna: Object.freeze({ // support saver: sight, the cleanse first, then team heals
    steel: ['roadwalker-boots', 'watcher-seed', 'tidecall-locket', 'kilnplate', 'heartwood-totem'],
    arcane: ['roadwalker-boots', 'watcher-seed', 'tidecall-locket', 'mossweave-cloak', 'heartwood-totem'],
    mixed: ['roadwalker-boots', 'watcher-seed', 'tidecall-locket', 'heartwood-totem', 'briarcoat'],
  }),
  ossery: Object.freeze({ // ranged siege: armor break and attack speed for buildings
    steel: ['roadwalker-boots', 'rustbite-pick', 'gale-striders', 'briarcoat', 'cinderedge'],
    arcane: ['roadwalker-boots', 'rustbite-pick', 'gale-striders', 'mossweave-cloak', 'cinderedge'],
    mixed: ['roadwalker-boots', 'rustbite-pick', 'gale-striders', 'cinderedge', 'briarcoat'],
  }),
});
// After the core: the boots upgrade (uses the Roadwalker Boots in the bag) and one more item in the 6th slot.
export const EXTRAS = Object.freeze({
  steel: ['skipstone-boots', 'briarcoat'],
  arcane: ['skipstone-boots', 'mossweave-cloak'],
  mixed: ['skipstone-boots', 'kilnplate'],
});
// Lines for heroes without their own (new heroes before their lines are written): by role.
const ROLE_LINES = Object.freeze({
  tank: 'brannoc', bruiser: 'gorrum', carry: 'sela', assassin: 'mirrow', support: 'oriel', mage: 'wren', controller: 'wren', siege: 'sela',
});
// Heroes whose damage is mostly from abilities ('arcane'); others are 'steel'. A hero may set damageType.
const ARCANE_ROLES = new Set(['support', 'mage', 'controller']);
export function damageTypeOf(hero) {
  if (!hero) return 'steel';
  if (hero.damageType === 'arcane' || hero.damageType === 'steel') return hero.damageType;
  return ARCANE_ROLES.has(hero.role) ? 'arcane' : 'steel';
}
// The line for an enemy team: more steel heroes -> 'steel', more arcane -> 'arcane', a tie -> 'mixed'.
// enemies: hero records ({ role, damageType }) or ids with heroes (the HEROES table) to look them up.
export function lineFor(enemies = [], heroes = HEROES) {
  let s = 0, a = 0;
  for (const e of enemies) {
    const h = typeof e === 'string' ? heroes && heroes[e] : e;
    if (!h) continue;
    if (damageTypeOf(h) === 'arcane') a++; else s++;
  }
  return s > a ? 'steel' : a > s ? 'arcane' : 'mixed';
}
// The full buy list for a hero against an enemy team: the 5-item core of the chosen line, then EXTRAS.
// -> { line, core: [5 ids], list: [core..., extras...] }
export function buildFor(heroId, enemies = [], heroes = HEROES) {
  const line = lineFor(enemies, heroes);
  const own = BUILD_LINES[heroId] || BUILD_LINES[ROLE_LINES[heroes && heroes[heroId] ? heroes[heroId].role : ''] || 'sela'];
  const core = own[line] || own.mixed;
  const list = [...core];
  for (const x of EXTRAS[line]) {
    // the upgrade needs the boots in the bag (Gale Striders use them up)
    if (x === 'skipstone-boots' && (!core.includes('roadwalker-boots') || core.includes('gale-striders'))) continue;
    if (!list.includes(x)) list.push(x);
  }
  // A sixth item already in the core is replaced by the next spare, so the list holds no repeat.
  // P5B fix (R5 critic): 3 extras past the core (was 2), so a full build still has a next pick to spend on
  for (const x of ['kilnplate', 'mossweave-cloak', 'briarcoat', 'heartwood-totem', 'tidecall-locket']) if (list.length < core.length + 3 && !list.includes(x)) list.push(x);
  return { line, core: core.slice(), list };
}

// Bots buy in this order (BIBLE 14): the 'mixed' line, kept for checks and callers without the enemy lineup.
// Every hero has one: a hero without its own lines takes its role's (ROLE_LINES).
export const BUILDS = Object.freeze(Object.fromEntries([...new Set([...Object.keys(BUILD_LINES), ...Object.keys(HEROES)])]
  .map((h) => [h, Object.freeze(buildFor(h, []).core)])));

export const START_ITEMS = ['mending-draught'];

// The components to buy, in order, to finish an item (a finished item's parts first, then itself).
export function buyPlan(id) {
  const it = ITEMS[id];
  return it ? [...it.from, id] : [];
}
