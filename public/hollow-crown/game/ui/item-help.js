// How to use an item, in plain short words (ITEMS package, R7). One place for the HUD slot marks,
// the slot tooltip, the shop's Active/Passive line, the one-time item hint and the touch and pad auto aim.
//   itemActive(id) -> the item's active ability def, or null for a passive item
//   itemAimInfo(id) -> { target, shape, range, radius, ... } like content/abilities.js abilityInfo, or null
//   itemVerb(id) -> 'drink' | 'plant' | 'throw' | 'use'
//   itemUseLines(id, { touch, key, pad }) -> short lines that say how to use it ('Always on' for a passive)
//   itemHintText(name, slot, id, { touch, key, folded }) -> 'Mending Draught is in slot 1. Press 1 to drink.'
//   createItemHint(storage) -> { seen(), offer(id, slot) -> hint | null, done() } (shows once, then never)
import { ITEMS } from '../content/items.js';
import { ITEM_ABILITIES } from '../content/item-actives.js';
import { ABILITY_BY_ID } from '../content/abilities.js';

export const ITEM_HINT_KEY = 'hollow-crown:hint-item';
export const ITEM_HINT_SECONDS = 12; // the hint goes after this long, after a use of that slot, or a tap on it
// Gamepad: hold LB and press a face button. LB alone was the unused item wheel, so nothing else moves.
export const PAD_ITEM_BUTTONS = ['X', 'Y', 'B', 'A', 'RB', 'RT'];

const BY_ID = new Map(ITEM_ABILITIES.map((a) => [a.id, a]));
const first = (v) => (Array.isArray(v) ? v[0] : v || 0);
const VERB = { 'mending-draught': 'drink', 'watcher-seed': 'plant', 'glimmer-dust': 'throw', 'skipstone-boots': 'jump' };

export function itemActive(id) {
  const it = ITEMS[id];
  if (!it || !it.active) return null;
  return ABILITY_BY_ID[it.active] || BY_ID.get(it.active) || null;
}
const infoCache = new Map();
export function itemAimInfo(id) {
  if (infoCache.has(id)) return infoCache.get(id);
  const a = itemActive(id);
  const r = a ? {
    id: a.id, target: a.target, shape: a.angle ? 'cone' : a.width ? 'line' : a.radius ? 'circle' : null,
    range: first(a.range), radius: first(a.radius), width: first(a.width), angle: first(a.angle), cooldown: first(a.cooldown),
    ally: /ally/.test(a.targetMask || ''),
  } : null;
  infoCache.set(id, r);
  return r;
}
export const itemVerb = (id) => VERB[id] || 'use';
export const isActiveItem = (id) => !!itemActive(id);

// How to use it, for the slot tooltip and the shop. key: the live key ('1'); pad: show the pad buttons too.
export function itemUseLines(id, o = {}) {
  const a = itemAimInfo(id);
  if (!a) return ['Passive: always on'];
  const v = itemVerb(id), key = o.key || '1';
  const lines = [];
  if (o.touch) {
    if (a.target === 'none') lines.push(`Tap to ${v}`);
    else if (a.target === 'unit') lines.push(`Tap to ${v} on an ally`);
    else lines.push(`Tap to ${v} by you`);
  } else if (a.target === 'none') lines.push(`Press ${key} or click to ${v}`);
  else if (a.target === 'unit') { lines.push(`Press ${key} over an ally`); lines.push('Or click it, then the ally'); } else { lines.push(`Press ${key} to ${v} at the cursor`); lines.push('Or click it, then click where'); }
  if (o.pad && o.padButton) lines.push(`Pad: LB + ${o.padButton}`);
  return lines;
}
// The shop's line: 'Active: press its slot key' / 'Passive: always on'.
export function itemShopLine(id, touch) { return itemShopLines(id, touch)[0]; }

// The shop line from longest to shortest. The shop draws the first that fits whole, so a narrow phone
// gets "Tap its slot to drink" and never a line cut before its verb ("...TO DRI.").
const SHOP_LINES = new Map(); // id + touch -> the lines, built once (the shop draws them every frame)
export function itemShopLines(id, touch) {
  const k = id + (touch ? ':t' : ':k');
  let l = SHOP_LINES.get(k);
  if (l) return l;
  const v = itemVerb(id);
  l = !isActiveItem(id) ? ['Passive: always on', 'Always on']
    : touch ? [`Active: tap its slot to ${v}`, `Tap its slot to ${v}`, `Tap slot to ${v}`]
      : [`Active: press its slot key to ${v}`, `Press its slot key to ${v}`, `Press slot key to ${v}`];
  SHOP_LINES.set(k, l);
  return l;
}

export function itemHintText(name, slot, id, o = {}) {
  const v = itemVerb(id);
  if (o.touch && o.folded) return `${name} is in your bag. Tap the bag, then tap it to ${v}.`;
  // phone item buttons carry no numbers, so the touch line names the glowing button, not a slot number
  if (o.touch) return `${name} is ready. Tap the glowing slot to ${v}.`;
  return `${name} is in slot ${slot}. Press ${o.key || slot} to ${v}.`;
}

// The one-time hint. storage: localStorage or a stand-in ({ getItem, setItem }); null keeps it in memory.
// offer() gives a hint only for a usable item and only once ever: the hint counts as seen once offered.
export function createItemHint(storage) {
  let mem = false;
  // storage decides when it works (so clearing it shows the hint again); memory covers private mode
  const read = () => { try { if (storage) return storage.getItem(ITEM_HINT_KEY) === '1'; } catch { /* blocked */ } return mem; };
  const write = () => { mem = true; try { if (storage) storage.setItem(ITEM_HINT_KEY, '1'); } catch { /* private mode */ } };
  return {
    seen: read,
    offer(id, slot) {
      if (read() || !isActiveItem(id) || !(slot >= 1 && slot <= 6)) return null;
      write();
      return { id, slot, name: ITEMS[id].name, t: 0 };
    },
    done: write,
  };
}
