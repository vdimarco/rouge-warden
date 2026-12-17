// Item statuses and item actives as sim data (P5B, R5, M-ITEMS). Every item of content/items.js that is not a
// consumable has a permanent status 'item.<id>' (its stats); every item with `active` has an ability '<id>.use'.
// Item counters (P5B): Ashen (anti-heal, read by game/rules onHeal), Rust (armor-break), the Tidecall cleanse and
// shield (dispel or save), Glimmer Dust (true sight), Skipstone (a blink) and the Kilnplate armor aura.
//
// Hand-over: abilities.js (P5A) takes ITEM_STATUSES and ITEM_ABILITIES from here in place of its own two lists:
//   import { ITEM_STATUSES, ITEM_ABILITIES } from './item-actives.js';
// (and its local `const ITEM_STATUSES` and `const ITEM_ABILITIES` go). Until then game/rules adds the missing
// entries to the sim table at setup (missingItemContent below), so the new items work either way.
// 'mending' and 'cinderedge-burn' stay in abilities.js: they are listed there already.

const perm = { dispel: 'none' }; // items: permanent, never dispelled
const debuff = { dispel: 'basic', debuff: true };
const buff = { dispel: 'basic' };
const st = (id, mods, more = {}) => ({ id: `item.${id}`, ...perm, stack: 'independent', mods, ...more });

export const ITEM_STATUSES = [
  st('copper-knife', [{ stat: 'damage', flat: 12 }]),
  st('quilted-vest', [{ stat: 'armor', flat: 4 }]),
  st('wick-charm', [{ stat: 'manaMax', flat: 150 }, { stat: 'manaRegen', flat: 1 }]),
  st('bramble-band', [{ stat: 'hpMax', flat: 200 }]),
  st('roadwalker-boots', [{ stat: 'speed', flat: 0.6 }]),
  st('cinderedge', [{ stat: 'damage', flat: 30 }], { onAttack: [{ op: 'status', id: 'cinderedge-burn', duration: 2, value: 10 }] }),
  st('briarcoat', [{ stat: 'armor', flat: 6 }, { stat: 'hpMax', flat: 300 }, { stat: 'reflect', flat: 20 }]),
  st('moonlit-lens', [{ stat: 'manaMax', flat: 300 }, { stat: 'spellAmp', flat: 15 }]),
  st('gale-striders', [{ stat: 'speed', flat: 1.2 }, { stat: 'atkSpeed', flat: 25 }]),
  st('heartwood-totem', [{ stat: 'hpMax', flat: 250 }, { stat: 'manaMax', flat: 150 }]),
  // P5B (R5): the new items
  st('soot-vial', [], { onAttack: [{ op: 'status', id: 'ashen', duration: 2 }] }),
  st('river-pearl', [{ stat: 'mres', flat: 0.10 }]),
  st('iron-file', [{ stat: 'damage', flat: 6 }, { stat: 'atkSpeed', flat: 10 }]),
  st('marrow-thorn', [{ stat: 'lifesteal', flat: 10 }]),
  st('feather-cord', [{ stat: 'speed', flat: 0.3 }, { stat: 'manaMax', flat: 100 }]),
  st('ashen-brand', [{ stat: 'damage', flat: 22 }], { onAttack: [{ op: 'status', id: 'ashen', duration: 3 }] }),
  st('tidecall-locket', [{ stat: 'mres', flat: 0.15 }, { stat: 'manaMax', flat: 150 }, { stat: 'manaRegen', flat: 1 }]),
  st('rustbite-pick', [{ stat: 'damage', flat: 20 }, { stat: 'atkSpeed', flat: 10 }], { onAttack: [{ op: 'status', id: 'rust', duration: 4 }] }),
  st('mossweave-cloak', [{ stat: 'mres', flat: 0.20 }, { stat: 'hpMax', flat: 300 }, { stat: 'hpRegen', flat: 2 }]),
  st('thirstthorn', [{ stat: 'damage', flat: 18 }, { stat: 'lifesteal', flat: 16 }]),
  st('skipstone-boots', [{ stat: 'speed', flat: 1.0 }, { stat: 'manaMax', flat: 100 }]),
  st('kilnplate', [{ stat: 'armor', flat: 10 }, { stat: 'hpRegen', flat: 2 }]),
  // the counters' statuses
  // Ashen: healing on the unit is cut by ASHEN_CUT (game/rules onHeal takes it back after the heal lands).
  { id: 'ashen', ...debuff, stack: 'refresh', duration: 2 },
  // Rust: -4 armor while it lasts.
  { id: 'rust', ...debuff, stack: 'refresh', duration: 4, mods: [{ stat: 'armor', flat: -4 }] },
  { id: 'tidecall-ward', ...buff, stack: 'refresh', duration: 3, shield: true },
  { id: 'bastion', ...buff, stack: 'refresh', duration: 4, mods: [{ stat: 'armor', flat: 6 }] },
];
// Share of a heal that Ashen takes back.
export const ASHEN_CUT = 0.4;

// Item actives (BIBLE 14). Consumables have a 1 s cooldown so a double press uses one charge.
export const ITEM_ABILITIES = [
  { id: 'mending-draught.use', target: 'none', levels: 1, cooldown: 1, effects: [{ op: 'hook', name: 'selfTarget', fx: [{ op: 'status', id: 'mending' }] }] },
  { id: 'watcher-seed.use', target: 'point', levels: 1, range: 5, cooldown: 1, effects: [{ op: 'summon', kind: 'watcher-sprout', duration: 180 }] },
  { id: 'moonlit-lens.use', target: 'point', levels: 1, range: 12, cooldown: 40, radius: 8, effects: [{ op: 'reveal', radius: 8, duration: 4, trueSight: true }] },
  { id: 'heartwood-totem.use', target: 'none', levels: 1, cooldown: 45, radius: 7,
    effects: [{ op: 'area', at: 'self', radius: 7, mask: 'ally hero', effects: [{ op: 'heal', amount: 150 }] }] },
  // P5B (R5)
  { id: 'glimmer-dust.use', target: 'point', levels: 1, range: 8, cooldown: 1, radius: 6, effects: [{ op: 'reveal', radius: 6, duration: 6, trueSight: true }] },
  { id: 'tidecall-locket.use', target: 'unit', targetMask: 'ally hero', levels: 1, range: 8, cooldown: 30,
    effects: [{ op: 'dispel', kind: 'strong' }, { op: 'shield', id: 'tidecall-ward', amount: 150, duration: 3 }] },
  { id: 'skipstone-boots.use', target: 'point', levels: 1, range: 6, cooldown: 14, effects: [{ op: 'blink', range: 6 }] },
  { id: 'kilnplate.use', target: 'none', levels: 1, cooldown: 35, radius: 6,
    effects: [{ op: 'area', at: 'self', radius: 6, mask: 'ally hero', effects: [{ op: 'status', id: 'bastion', duration: 4 }] }] },
];

// The item statuses and abilities a loaded sim table lacks (by id). table: engine/sim loadAbilities output.
// -> { statuses: [...], abilities: [...] } (both empty when abilities.js already takes the lists from here).
export function missingItemContent(table) {
  const sIds = table && table.statuses && table.statuses.byId, aIds = table && table.byId;
  return {
    statuses: ITEM_STATUSES.filter((s) => !(sIds && sIds.has(s.id))),
    abilities: ITEM_ABILITIES.filter((a) => !(aIds && aIds.has(a.id))),
  };
}
