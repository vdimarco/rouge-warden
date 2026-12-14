// Battlefield info (R4 P4E, M-INFO): the unit card (hover or pin), the status strip and the ability
// and item tooltip text. Everything is drawn with engine/ui in palette colors.
//   drawUnitCard(ui, L, card, opts) -> UI rect drawn (or null). card: view/inspect.js card.
//     opts: { at: 'top' | 'bottom', anchor: UI rect to sit next to, pinned }
//   drawStatusStrip(ui, x, y, list, maxW, id) -> width drawn. list: inspect statuses.
//   abilityTip(id, rank) -> tooltip text (lines), itemTip(id) -> tooltip text. Numbers come from the
//   ability and item data: cooldown, mana, range and damage (or heal or shield) at the rank.
import { ABILITY_BY_ID } from '../content/abilities.js';
import { ITEMS } from '../content/items.js';
import { isActiveItem, itemUseLines } from './item-help.js';
import { abilityName, abilityLine, ITEM_TEXT, up } from './text.js';
import { icon, box, N, nstr, idOf, fit } from './widgets.js';
import { wrap } from './screens/common.js';

const atRank = (v, r) => (Array.isArray(v) ? v[Math.max(0, Math.min(v.length - 1, (r || 1) - 1))] : v);
const fmt = (v) => (v == null ? '' : Math.round(v * 10) / 10);

// First amount of an op kind ('damage', 'heal', 'shield') in an effect tree, at the rank.
export function amountOf(effects, op, rank) {
  if (!effects) return null;
  for (const e of effects) {
    if (!e) continue;
    if (e.op === op && e.amount !== undefined && typeof atRank(e.amount, rank) === 'number') return atRank(e.amount, rank);
    const inner = amountOf(e.effects, op, rank);
    if (inner != null) return inner;
  }
  return null;
}

// Numbers of an ability at a rank: { cd, mana, range, damage, heal, shield }.
export function abilityNumbers(id, rank = 1) {
  const d = ABILITY_BY_ID[id];
  if (!d) return null;
  const tree = [...(d.effects || []), ...((d.channel && d.channel.effects) || [])];
  const mana = d.cost ? atRank(d.cost.mana, rank) : atRank(d.mana, rank);
  return {
    cd: atRank(d.cooldown, rank) || 0, mana: mana || 0, range: d.range || 0, upkeep: d.upkeep || 0,
    damage: amountOf(tree, 'damage', rank), heal: amountOf(tree, 'heal', rank), shield: amountOf(tree, 'shield', rank),
    channel: d.channel ? d.channel.seconds : 0, passive: d.target === 'passive',
  };
}

const tipCache = new Map();
// Tooltip text for an ability at a rank (0: not learned, shown as rank 1 numbers).
export function abilityTip(id, rank = 0) {
  const key = id + '#' + rank;
  let t = tipCache.get(key);
  if (t) return t;
  const n = abilityNumbers(id, Math.max(1, rank));
  const lines = [abilityName(id) + (rank > 0 ? ' ' + rank : ''), abilityLine(id)];
  if (n) {
    const a = [];
    if (n.cd) a.push('CD ' + fmt(n.cd) + 's');
    if (n.mana) a.push('MANA ' + fmt(n.mana));
    if (n.upkeep) a.push('UPKEEP ' + fmt(n.upkeep) + '/s');
    if (n.range) a.push('RANGE ' + fmt(n.range));
    if (a.length) lines.push(a.join('  '));
    const b = [];
    if (n.damage != null) b.push('DAMAGE ' + fmt(n.damage));
    if (n.heal != null) b.push('HEAL ' + fmt(n.heal));
    if (n.shield != null) b.push('SHIELD ' + fmt(n.shield));
    if (n.channel) b.push('CHANNEL ' + fmt(n.channel) + 's');
    if (b.length) lines.push(b.join('  '));
  }
  if (!rank) lines.push('Not learned');
  t = up(lines.filter(Boolean).join('\n'));
  tipCache.set(key, t);
  return t;
}

// Tooltip text for an item: name, cost, effect, and its active's cooldown, mana and range.
// ITEMS (R7): o = { touch, key ('1'), pad, padButton } adds ACTIVE or PASSIVE and how to use it.
export function itemTip(id, o) {
  const key = 'item:' + id + (o ? ':' + (o.touch ? 't' : 'd') + (o.key || '') + (o.pad ? 'p' + o.padButton : '') : '');
  let t = tipCache.get(key);
  if (t) return t;
  const it = ITEMS[id];
  if (!it) return '';
  const lines = [it.name + '  ' + it.cost + 'G', ITEM_TEXT[id] || it.short || ''];
  if (o) lines.push(isActiveItem(id) ? 'Active item' : 'Passive: always on');
  if (it.active) {
    const n = abilityNumbers(it.active, 1);
    const a = [];
    if (n && n.cd) a.push('CD ' + fmt(n.cd) + 's');
    if (n && n.mana) a.push('MANA ' + fmt(n.mana));
    if (n && n.range) a.push('RANGE ' + fmt(n.range));
    if (n && n.heal != null) a.push('HEAL ' + fmt(n.heal));
    if (n && n.damage != null) a.push('DAMAGE ' + fmt(n.damage));
    if (a.length) lines.push(a.join('  '));
    if (o) for (const l of itemUseLines(id, o)) lines.push(l);
  }
  t = up(lines.filter(Boolean).join('\n'));
  tipCache.set(key, t);
  return t;
}

// Seconds text for a status chip: whole seconds, '.5' style under 1 s, '' for no end.
function secs(left) {
  if (!(left < 1e9)) return '';
  return left >= 1 ? nstr(Math.ceil(left - 1e-6)) : '0';
}
const CHIP_O = { color: 0, id: null };
// Status chips in a row: a 1 px frame (red for a debuff, green for a buff), the short label and the
// seconds left. -> width drawn.
export function drawStatusStrip(ui, x, y, list, maxW = 200, id = 'status') {
  if (!list || !list.length) return 0;
  const fw = ui.fonts.word, fn = ui.fonts.num;
  let cx = x;
  for (let i = 0; i < list.length; i++) {
    const s = list[i], t = secs(s.left);
    const w = fw.measure(s.label).w + (t ? fn.measure(t).w + 3 : 0) + 6;
    if (cx + w - x > maxW) break;
    ui.rect(cx, y, w, 11, N.ink);
    box(ui, cx, y, w, 11, s.debuff ? N.enemy : N.ally);
    CHIP_O.color = N.text; CHIP_O.id = idOf(idOf(id, ':'), i);
    ui.label(s.label, cx + 3, y + 2, CHIP_O);
    if (t) fn.draw(ui.batch, t, cx + 3 + fw.measure(s.label).w + 3, y + 3, 0xfff1c9ff, {});
    cx += w + 2;
  }
  return cx - x;
}

const LBL = { color: 0, id: null, align: undefined };
const lbl = (ui, s, x, y, c, id, align) => { LBL.color = c; LBL.id = id; LBL.align = align; return ui.label(s, x, y, LBL); };
const REL_COLOR = { self: 0xffe066ff | 0, ally: 0x5fd85fff | 0, allyHero: 0x5fd85fff | 0, enemy: 0xff4b4bff | 0 };
const CARD = { x: 0, y: 0, w: 0, h: 0 };
const BAR = { id: null, text: undefined };
const statText = new Map();
function statLine(c) {
  const k = (c.damage | 0) + ':' + (c.armor | 0) + ':' + fmt(c.range) + ':' + fmt(c.speed);
  let s = statText.get(k);
  if (!s) { s = 'DMG ' + (c.damage | 0) + ' ARM ' + (c.armor | 0) + ' RNG ' + fmt(c.range) + ' SPD ' + fmt(c.speed); statText.set(k, s); if (statText.size > 512) statText.clear(); }
  return s;
}
const hpText = new Map();
function ratio(a, b) { const k = a * 65536 + b; let s = hpText.get(k); if (!s) { s = a + '/' + b; hpText.set(k, s); if (hpText.size > 2048) hpText.clear(); } return s; }

// R6 P6F (R5 playtest problem 7): on phones the card stays small. Portrait: name, HP, mana and one info
// row (statuses, else items, else the stat line), at most CARD_PHONE_MAX of the height. Landscape phones
// and any phone while the player's hero fights (setCardCombat, from the HUD each frame): one row, the
// name and the HP bar. The card also keeps out of the boxes the player must read (CARD_AVOID: the
// first-match hint, the practice panel, the toast row lines, the score and the heads), moving down under
// them (their rects from the last frame's widgets).
export const CARD_PHONE_MAX = 0.12;
export const CARD_AVOID = ['hint:move', 'practice:panel', 'hud:tower', 'hud:refused', 'hud:score'];
let combat = false;
export function setCardCombat(on) { combat = !!on; }
const hit = (a, b) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
const TRY = { x: 0, y: 0, w: 0, h: 0 };
// avoid: the move hint as drawn this frame (main.js), used in place of last frame's 'hint:move' widget, so the card
// does not trail the hint by a frame when the hint moves (integration: a teamfight frame drawn after a sim gap)
function keepOut(ui, x, y, w, h, s, avoid) {
  const list = ui.widgets || [];
  const now = avoid !== undefined;
  TRY.x = x; TRY.w = w; TRY.h = h; TRY.y = y;
  for (let pass = 0; pass < 6; pass++) {
    let moved = false;
    for (let i = 0; i < list.length; i++) {
      const r = list[i], id = r.id;
      if (!id || !(CARD_AVOID.includes(id) || id.startsWith('hud:ally:') || id.startsWith('hud:enemy:'))) continue;
      if (now && id === 'hint:move') continue;
      if (hit(TRY, r)) { TRY.y = r.y + r.h + 2; moved = true; }
    }
    if (now && avoid && avoid.w > 0 && hit(TRY, avoid)) { TRY.y = avoid.y + avoid.h + 2; moved = true; }
    if (!moved) break;
  }
  return Math.max(s.y, Math.min(TRY.y, s.y + s.h - h));
}

// Hero text lines (cached by hero): 'BRANNOC  TANK' (phones) and 'TANK, THE KILNWARDEN' (desktop).
const lineCache = new Map();
function heroLine(c) { const k = 'h' + c.short + c.role; let t = lineCache.get(k); if (!t) { t = (c.short + ' ' + c.role).toUpperCase(); lineCache.set(k, t); } return t; }
function roleText(c) { const k = 'r' + c.role + c.title; let t = lineCache.get(k); if (!t) { t = (c.title ? c.role + ', ' + c.title : c.role).toUpperCase(); lineCache.set(k, t); } return t; }

// The unit card: name (relation color), level, HP and mana bars with numbers, the stat line, items
// and the status strip. Width 150 UI px (less on narrow screens), placed at opts.x, opts.y (top left),
// kept inside the safe area. -> the drawn rect (reused object).
// A building's description in lines of width w (cached by text and width: no garbage per frame).
const descCache = new Map();
function descLines(ui, t, w) {
  const k = w + '|' + t;
  let v = descCache.get(k);
  if (!v) { v = wrap(ui, t, w); if (descCache.size < 64) descCache.set(k, v); }
  return v;
}

export function drawUnitCard(ui, L, c, opts = {}) {
  if (!c) return null;
  if (c.desc) return drawDescCard(ui, L, c, opts);
  const s = L.safe;
  const phone = L.name === 'portrait-phone' || L.name === 'landscape-phone';
  const slim = phone && (combat || L.name === 'landscape-phone' || opts.slim);
  const w = Math.min(phone ? 132 : 164, s.w - 4);
  const hasMana = c.manaMax > 0 && !c.note, hasItems = c.items.length > 0, hasSt = c.statuses.length > 0;
  // heroes (playtest "who the heroes are"): the role under the name on desktop, beside the short name on phones
  const roleLine = !phone && !!c.role;
  let h;
  if (slim) h = 13;
  else if (c.note) h = 14 + 12 + (roleLine ? 10 : 0);
  else if (phone) h = 14 + 8 + (hasMana ? 6 : 0) + 12 + 2;
  else h = 14 + (roleLine ? 10 : 0) + 8 + (hasMana ? 6 : 0) + 10 + (hasItems ? 11 : 0) + (hasSt ? 13 : 0) + 4;
  let x = opts.x ?? s.x + 2, y = opts.y ?? s.y + 2;
  x = Math.max(s.x, Math.min(x, s.x + s.w - w)); y = Math.max(s.y, Math.min(y, s.y + s.h - h));
  y = keepOut(ui, x, y, w, h, s, opts.avoid);
  ui.panel(x, y, w, h, { style: 'plain', id: 'card' });
  if (opts.pinned) { ui.rect(x + w - 6, y + 3, 3, 3, N.gold); }
  if (slim) {
    // one row: the name (a hero's short name and role), then the HP bar to the right
    const nw = c.role ? Math.min(92, Math.floor(w * 0.7)) : Math.min(56, Math.floor(w * 0.45));
    lbl(ui, fit(ui, c.role ? heroLine(c) : c.name, nw), x + 4, y + 3, REL_COLOR[c.rel] || 0xfff1c9ff | 0, 'card:name');
    if (c.note) { lbl(ui, c.note, x + w - 5 - (opts.pinned ? 6 : 0), y + 3, 0xbdb6a8ff | 0, 'card:note', 'right'); CARD.x = x; CARD.y = y; CARD.w = w; CARD.h = h; return CARD; }
    BAR.id = 'card:hp'; BAR.text = undefined;
    ui.bar(x + 6 + nw, y + 3, w - 12 - nw - (opts.pinned ? 6 : 0), 7, c.hp / (c.hpMax || 1), c.rel === 'enemy' ? N.enemy : N.ally, BAR);
    CARD.x = x; CARD.y = y; CARD.w = w; CARD.h = h;
    return CARD;
  }
  const nameW = w - 8 - (c.level ? 22 : 0) - (opts.pinned ? 6 : 0);
  lbl(ui, fit(ui, phone && c.role ? heroLine(c) : c.name, nameW), x + 4, y + 4, REL_COLOR[c.rel] || 0xfff1c9ff | 0, 'card:name');
  if (c.level) lbl(ui, 'L' + nstr(c.level), x + w - 5 - (opts.pinned ? 6 : 0), y + 4, 0xffd27aff | 0, 'card:level', 'right');
  let cy = y + 14;
  if (roleLine) { lbl(ui, fit(ui, roleText(c), w - 8), x + 4, cy, 0xffd27aff | 0, 'card:role'); cy += 10; }
  if (c.note) { lbl(ui, c.note, x + 4, cy + 1, 0xbdb6a8ff | 0, 'card:note'); CARD.x = x; CARD.y = y; CARD.w = w; CARD.h = h; return CARD; }
  BAR.id = 'card:hp'; BAR.text = ratio(Math.ceil(c.hp), Math.round(c.hpMax));
  ui.bar(x + 4, cy, w - 8, 7, c.hp / (c.hpMax || 1), c.rel === 'enemy' ? N.enemy : N.ally, BAR);
  cy += 8;
  if (hasMana) {
    BAR.id = 'card:mana'; BAR.text = undefined;
    ui.bar(x + 4, cy, w - 8, 5, c.mana / (c.manaMax || 1), 0x4a8affff, BAR);
    cy += 6;
  }
  if (phone) {
    // one info row: statuses first (a stun matters most), else items, else the stat line
    if (hasSt) drawStatusStrip(ui, x + 4, cy + 1, c.statuses, w - 8, 'card:status');
    else if (hasItems) for (let i = 0; i < c.items.length && i < 6; i++) { ui.rect(x + 4 + i * 11, cy + 1, 10, 10, N.ink); icon(ui, c.items[i], x + 5 + i * 11, cy + 2, 8, idOf('card:item:', i)); }
    else lbl(ui, fit(ui, statLine(c), w - 8), x + 4, cy + 2, 0xbdb6a8ff | 0, 'card:stats');
    CARD.x = x; CARD.y = y; CARD.w = w; CARD.h = h;
    return CARD;
  }
  lbl(ui, fit(ui, statLine(c), w - 8), x + 4, cy + 1, 0xbdb6a8ff | 0, 'card:stats');
  cy += 10;
  if (hasItems) {
    for (let i = 0; i < c.items.length && i < 6; i++) { ui.rect(x + 4 + i * 11, cy, 10, 10, N.ink); icon(ui, c.items[i], x + 5 + i * 11, cy + 1, 8, idOf('card:item:', i)); }
    if (c.netWorth) lbl(ui, 'NW ' + nstr(c.netWorth), x + w - 5, cy + 2, 0xffd27aff | 0, 'card:nw', 'right');
    cy += 11;
  }
  if (hasSt) drawStatusStrip(ui, x + 4, cy + 1, c.statuses, w - 8, 'card:status');
  CARD.x = x; CARD.y = y; CARD.w = w; CARD.h = h;
  return CARD;
}

// A building with a description (the fountain: playtest "make the fountain of health more obvious"): its name,
// then what it does in whole lines, no bars or stats (it is never attacked).
function drawDescCard(ui, L, c, opts) {
  const s = L.safe;
  const phone = L.name === 'portrait-phone' || L.name === 'landscape-phone';
  const w = Math.min(phone ? 132 : 164, s.w - 4);
  const lines = descLines(ui, c.desc, w - 8);
  const h = 14 + lines.length * 10 + 3;
  let x = opts.x ?? s.x + 2, y = opts.y ?? s.y + 2;
  x = Math.max(s.x, Math.min(x, s.x + s.w - w)); y = Math.max(s.y, Math.min(y, s.y + s.h - h));
  y = keepOut(ui, x, y, w, h, s, opts.avoid);
  ui.panel(x, y, w, h, { style: 'plain', id: 'card' });
  if (opts.pinned) { ui.rect(x + w - 6, y + 3, 3, 3, N.gold); }
  lbl(ui, fit(ui, c.name, w - 8 - (opts.pinned ? 6 : 0)), x + 4, y + 4, REL_COLOR[c.rel] || 0xfff1c9ff | 0, 'card:name');
  for (let i = 0; i < lines.length; i++) lbl(ui, lines[i], x + 4, y + 14 + i * 10, 0xf2ead8ff | 0, idOf('card:desc:', i));
  CARD.x = x; CARD.y = y; CARD.w = w; CARD.h = h;
  return CARD;
}
