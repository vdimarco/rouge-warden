// The twelve items (BIBLE 14) as data. Package G3.
// ITEMS[id] = { id, name, kind: 'consumable'|'component'|'finished', cost, from: [ids], fee, stats, status, active, stack, text }.
// cost is the full price. A finished item costs its components plus the fee (BIBLE "+ 500" and so on).
// stats are for the HUD; the sim gets them through the permanent status 'item.<id>' (abilities.js).
// active is an ability id ('<item>.use') or null. stack is how many charges share one slot.
export const ITEM_IDS = Object.freeze(['mending-draught', 'watcher-seed', 'copper-knife', 'quilted-vest', 'wick-charm', 'bramble-band',
  'roadwalker-boots', 'cinderedge', 'briarcoat', 'moonlit-lens', 'gale-striders', 'heartwood-totem']);

function item(id, o) {
  return {
    id, name: o.name, kind: o.kind, cost: o.cost, from: o.from || [], fee: o.fee || 0, stats: o.stats || {},
    status: o.kind === 'consumable' ? null : `item.${id}`, active: o.active ? `${id}.use` : null, stack: o.stack || 1,
    maxPlanted: o.maxPlanted || 0, text: o.text,
  };
}

export const ITEMS = {
  'mending-draught': item('mending-draught', { name: 'Mending Draught', kind: 'consumable', cost: 60, stack: 3, active: true,
    text: 'Restores 300 HP over 10 s. Taking hero or tower damage stops it.' }),
  'watcher-seed': item('watcher-seed', { name: 'Watcher Seed', kind: 'consumable', cost: 75, stack: 3, active: true, maxPlanted: 2,
    text: 'Plant a glowing sprout (range 5) that sees 11 tiles for 180 s. Two at a time.' }),
  'copper-knife': item('copper-knife', { name: 'Copper Knife', kind: 'component', cost: 350, stats: { damage: 12 }, text: '+12 damage' }),
  'quilted-vest': item('quilted-vest', { name: 'Quilted Vest', kind: 'component', cost: 350, stats: { armor: 4 }, text: '+4 armor' }),
  'wick-charm': item('wick-charm', { name: 'Wick Charm', kind: 'component', cost: 400, stats: { manaMax: 150, manaRegen: 1 }, text: '+150 mana, +1 mana regen' }),
  'bramble-band': item('bramble-band', { name: 'Bramble Band', kind: 'component', cost: 400, stats: { hpMax: 200 }, text: '+200 HP' }),
  'roadwalker-boots': item('roadwalker-boots', { name: 'Roadwalker Boots', kind: 'component', cost: 400, stats: { speed: 0.6 }, text: '+0.6 move speed' }),
  cinderedge: item('cinderedge', { name: 'Cinderedge', kind: 'finished', cost: 1200, from: ['copper-knife', 'copper-knife'], fee: 500,
    stats: { damage: 30 }, text: '+30 damage; attacks burn for 20 over 2 s' }),
  briarcoat: item('briarcoat', { name: 'Briarcoat', kind: 'finished', cost: 1350, from: ['quilted-vest', 'bramble-band'], fee: 600,
    stats: { armor: 6, hpMax: 300, reflect: 20 }, text: '+6 armor, +300 HP; returns 20% of melee attack damage taken' }),
  'moonlit-lens': item('moonlit-lens', { name: 'Moonlit Lens', kind: 'finished', cost: 1500, from: ['wick-charm', 'wick-charm'], fee: 700, active: true,
    stats: { manaMax: 300, spellAmp: 15 }, text: '+300 mana, +15% ability damage. Use: reveal radius 8 at a point for 4 s' }),
  'gale-striders': item('gale-striders', { name: 'Gale Striders', kind: 'finished', cost: 1200, from: ['roadwalker-boots', 'copper-knife'], fee: 450,
    stats: { speed: 1.2, atkSpeed: 25 }, text: '+1.2 move speed, +25% attack speed' }),
  'heartwood-totem': item('heartwood-totem', { name: 'Heartwood Totem', kind: 'finished', cost: 1450, from: ['bramble-band', 'wick-charm'], fee: 650, active: true,
    stats: { hpMax: 250, manaMax: 150 }, text: '+250 HP, +150 mana. Use: heal allies within 7 for 150' }),
};

// Bots buy in this order (BIBLE 14).
export const BUILDS = {
  brannoc: ['roadwalker-boots', 'briarcoat', 'heartwood-totem', 'gale-striders', 'cinderedge'],
  sela: ['roadwalker-boots', 'cinderedge', 'gale-striders', 'briarcoat', 'cinderedge'],
  oriel: ['roadwalker-boots', 'watcher-seed', 'heartwood-totem', 'moonlit-lens', 'briarcoat'],
  mirrow: ['roadwalker-boots', 'cinderedge', 'gale-striders', 'briarcoat', 'moonlit-lens'],
  gorrum: ['roadwalker-boots', 'briarcoat', 'cinderedge', 'heartwood-totem', 'gale-striders'],
  wren: ['roadwalker-boots', 'moonlit-lens', 'heartwood-totem', 'moonlit-lens', 'briarcoat'],
};

export const START_ITEMS = ['mending-draught'];

// The components to buy, in order, to finish an item (a finished item's parts first, then itself).
export function buyPlan(id) {
  const it = ITEMS[id];
  return it ? [...it.from, id] : [];
}
