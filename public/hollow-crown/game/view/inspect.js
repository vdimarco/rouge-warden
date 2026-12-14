// Unit inspection for the HUD (R4 P4E, M-INFO): the unit card shown on hover or pin, and the status
// strip (stun, slow, buffs with their timers).
//   createInspector(ctx, rules?) -> { card(simId, relation) -> card | null, statuses(simId, out) -> out }
// The card is one reused object (no garbage per frame once the item and status arrays have grown):
//   { id, name, kind ('hero'|'creep'|'monster'|'boss'|'structure'|'unit'), team, rel, level, hp, hpMax,
//     mana, manaMax, damage, armor, range, speed, items: [itemId], statuses: [{ id, label, left, debuff }],
//     gold, netWorth, short (heroes: the first word of the name), role and title (heroes, playtest "who the
//     heroes are"), note (heroBrief only: 'DEAD 12', 'NOT SEEN'), desc (what a building does, '' for none; the
//     fountain, playtest "make the fountain of health more obvious") }
// statuses lists timed statuses and the passive marks that change play (stun, root, slow, silence,
// blind, burns, bleed, shields, buffs); item stat marks and hidden helper marks are left out. left is
// the seconds still to run (Infinity for a mark with no end).
import { MASK } from '../../engine/sim/index.js';
import { HEROES } from '../content/heroes.js';
import { STATUS_TEXT } from '../ui/text.js';
import { ECONOMY } from '../content/economy.js';

const TPS = 30, SLOTS = 16;

// What the fountain does, for its card (numbers from ECONOMY.fountain, as the rules use them).
const F = ECONOMY.fountain;
export const FOUNTAIN_NAME = 'Fountain of health';
export const FOUNTAIN_DESC = Object.freeze({
  own: `Heals your side in its glowing pool: ${F.healPct}% HP and mana a second. Stand in it, or recall home.`,
  foe: `Heals the enemy side in its pool, and burns heroes of yours who come near.`,
});

// The shop (playtest follow-up: the shop wagon was never drawn), for its card.
export const SHOP_NAME = 'Shop';
export const SHOP_DESC = Object.freeze({
  own: 'Buy and sell items here. Click or tap the wagon, or press the shop key, to open it.',
  foe: 'The enemy side buys its items here.',
});

// Display name of a sim kind name: hero name, else 'bellows-ram' -> 'Bellows ram'.
const names = new Map();
export function unitName(kind) {
  let n = names.get(kind);
  if (n) return n;
  if (HEROES[kind]) n = HEROES[kind].name;
  else { const s = String(kind || '').replace(/[-_.]/g, ' ').trim(); n = s ? s[0].toUpperCase() + s.slice(1) : '?'; }
  names.set(kind, n);
  return n;
}

// Status label for the strip, or null when the status is not shown. id: status def id.
export function statusLabel(def) {
  if (!def || !def.id) return null;
  const t = STATUS_TEXT[def.id];
  if (t === null) return null;
  if (t) return t;
  if (def.id.startsWith('item.')) return null;
  // unlisted: shown when it is timed (a buff or debuff of an ability), with a short name
  return def.ticks > 0 ? def.id.split('.').pop().slice(0, 6).toUpperCase() : null;
}

// Role word of a hero for the card ('TANK').
export const ROLE_WORD = { tank: 'TANK', carry: 'CARRY', support: 'SUPPORT', assassin: 'ASSASSIN', bruiser: 'BRUISER', mage: 'MAGE', controller: 'CONTROL', siege: 'SIEGE' };
const shortOf = (n) => String(n || '').split(' ')[0];
// A card for a hero picked from the HUD heads that the team cannot inspect now (dead or in fog): name, role,
// level and a note, no live numbers. h: an HUD head ({ hero, level, alive, respawnIn, seen }). -> reused object
const brief = { id: -1, name: '', short: '', role: '', title: '', kind: 'hero', team: 0, rel: 'enemy', level: 0, hp: 0, hpMax: 1, mana: 0, manaMax: 0, damage: 0, armor: 0, range: 0, speed: 0, items: [], statuses: [], gold: 0, netWorth: 0, note: '' };
export function heroBrief(h, rel, id = -1) {
  const d = HEROES[h.hero] || {};
  brief.id = id; brief.rel = rel; brief.name = d.name || unitName(h.hero); brief.short = shortOf(brief.name);
  brief.role = ROLE_WORD[d.role] || ''; brief.title = d.title || ''; brief.level = h.level | 0;
  brief.note = h.alive === false ? (h.respawnIn > 0 ? 'DEAD ' + Math.ceil(h.respawnIn) + 'S' : 'DEAD') : 'NOT SEEN';
  return brief;
}

export function createInspector(ctx, rules = null) {
  const w = ctx.world, f = w.f;
  const info = { items: [] };
  const card = { id: -1, name: '', short: '', role: '', title: '', note: '', desc: '', kind: 'unit', team: 0, rel: 'enemy', level: 0, hp: 0, hpMax: 1, mana: 0, manaMax: 0, damage: 0, armor: 0, range: 0, speed: 0, items: [], statuses: [], gold: 0, netWorth: 0 };
  const pool = [];

  function statuses(id, out) {
    out.length = 0;
    if (!w.alive(id)) return out;
    const st = ctx.status, list = ctx.statusDefs.list, base = w.idx(id) * SLOTS;
    for (let k = 0; k < SLOTS; k++) {
      const s = base + k, d = st.def[s];
      if (d < 0) continue;
      const def = list[d], label = statusLabel(def);
      if (!label) continue;
      const e = pool[out.length] || (pool[out.length] = { id: '', label: '', left: 0, debuff: false });
      e.id = def.id; e.label = label; e.debuff = !!def.debuff;
      e.left = st.ticks[s] > 0 ? st.ticks[s] / TPS : Infinity;
      out.push(e);
    }
    // debuffs first (they ask for an answer), then by time left
    out.sort((a, b) => (b.debuff - a.debuff) || (a.left - b.left));
    return out;
  }

  // simId -> the card, or null for a dead or unknown unit. rel: the caller's relation word.
  function fill(id, rel = 'enemy') {
    if (id == null || id < 0 || !w.alive(id)) return null;
    const i = w.idx(id), k = ctx.kindList[f.kind[i]], kind = k ? k.name : '';
    const m = f.mask[i];
    card.id = id; card.rel = rel; card.team = f.team[i];
    card.name = unitName(kind);
    const hd = HEROES[kind];
    card.short = hd ? shortOf(card.name) : card.name; card.role = hd ? ROLE_WORD[hd.role] || '' : ''; card.title = hd ? hd.title || '' : ''; card.note = '';
    card.kind = m & MASK.HERO ? 'hero' : m & (MASK.STRUCTURE | MASK.FOUNTAIN | MASK.SHOP) ? 'structure' : (kind === 'cindermaw' ? 'boss' : f.team[i] > 1 ? 'monster' : 'creep');
    card.desc = '';
    if (m & MASK.FOUNTAIN) { card.name = FOUNTAIN_NAME; card.short = card.name; card.desc = rel === 'enemy' ? FOUNTAIN_DESC.foe : FOUNTAIN_DESC.own; }
    if (m & MASK.SHOP) { card.name = SHOP_NAME; card.short = card.name; card.desc = rel === 'enemy' ? SHOP_DESC.foe : SHOP_DESC.own; }
    card.hp = f.hp[i]; card.hpMax = f.hpMax[i] || 1; card.mana = f.mana[i]; card.manaMax = f.manaMax[i];
    card.damage = f.damage[i]; card.armor = f.armor[i]; card.range = f.range[i]; card.speed = f.speed[i];
    card.level = 0; card.items.length = 0; card.gold = 0; card.netWorth = 0;
    if (card.kind === 'hero' && rules && rules.heroInfoInto) {
      const h = rules.heroInfoInto(id, info);
      if (h) {
        card.level = h.level | 0; card.netWorth = Math.round(h.netWorth || 0);
        card.gold = rel === 'self' || rel === 'allyHero' ? Math.floor(h.gold || 0) : 0;
        if (h.items) for (const it of h.items) if (it && it.id) card.items.push(it.id);
      }
    }
    statuses(id, card.statuses);
    return card;
  }
  return { card: fill, statuses };
}
