// The match HUD (BIBLE 13) on engine/ui (package G5). Positions come from hud-layout.js.
//   drawHud(ui, L, m, io) -> { look, level, autoLevel, item, ability, rects }
// m is the match view model (ARCHITECTURE 8.1): { time, cycle, mood, nextMoodIn, score, player, allies,
// enemies, minimap, shop, scoreboard }; extra optional fields: m.touch (force the touch layout),
// m.moodLength (seconds of the current day or night phase, for the dial), m.faction of the player.
// io = { input, touch } is optional: the raw input (for minimap drags with the mouse) and the
// engine/input touch controls (to draw the aim preview and the cancel zone on phones).
// Over-unit HP bars, damage numbers and ground markers are world UI (GI's view), not drawn here.
import { hudLayout, HEAD, SLIM, TINY, SLOT, toUiRect } from './hud-layout.js';
import { text, icon, slot, pips, box, edgeProgress, coin, dial, N, idOf, nstr, NO_O, OUT_O, cdScale, cdNumber, lock, fit } from './widgets.js';
import { attackButton, bezel, compass, drawStick, itemWell, utility } from './touch-art.js';
import { drawMinimap } from './minimap.js';
import { clock, FACTION_OF_TEAM, styleOf, up } from './text.js';
import { abilityTip, itemTip, drawStatusStrip, setCardCombat } from './card.js';
import { PAD_ITEM_BUTTONS } from './item-help.js';
import { HEROES } from '../content/heroes.js';

// Per-frame garbage (CR-perf R1 10a): numeric colors, reused option objects, ids built once.
const KEYS = ['Q', 'W', 'E', 'R'];
const BAR_O = { id: null, text: undefined };
const PANEL_O = { style: 'plain', strip: true, id: null, focus: false };
const TXT_O = { align: undefined, color: 0, id: null };
const SLOT_O = { id: null, key: null, cd: 0, cdMax: 0, ready: true, charges: 0, size: 0, disabled: false, focus: false, cdScale: 1, locked: false, flash: false };
// Digit scale of the cooldown seconds for this frame's layout (P3C: at least 18 css px tall).
let CDS = 1;
const panel = (ui, r, style, id, strip = true, focus = false) => {
  PANEL_O.style = style; PANEL_O.id = id; PANEL_O.strip = strip; PANEL_O.focus = focus;
  ui.panel(r.x, r.y, r.w, r.h, PANEL_O);
};
const label = (ui, words, x, y, color, id, align) => { TXT_O.color = color; TXT_O.id = id; TXT_O.align = align; return ui.label(words, x, y, TXT_O); };
// Bar text 'hp/max', rebuilt only when a number changes.
const barText = new Map();
function ratio(key, a, b) {
  let e = barText.get(key);
  if (!e) { e = { a: -1, b: -1, s: '' }; barText.set(key, e); }
  if (e.a !== a || e.b !== b) { e.a = a; e.b = b; e.s = a + '/' + b; }
  return e.s;
}

export const factionOf = (m) => (m && m.faction) || FACTION_OF_TEAM[(m && m.player && m.player.team) | 0] || 'emberhold';

// One ally or enemy head with its bars. h: { hero, hp, hpMax, mana, manaMax, level, alive, respawnIn, seen }
// Dead or unseen heads use the dimmed twin of the 16 px head.
function head(ui, x, y, h, enemy, id) {
  ui.rect(x, y, HEAD.w, 18, N.ink);
  const out = h.alive === false || (enemy && h.seen === false);
  icon(ui, idOf('head:', h.hero), x + 1, y + 1, 16, id, out);
  if (h.alive === false && h.respawnIn > 0) {
    const t = nstr(Math.ceil(h.respawnIn));
    ui.fonts.num.draw(ui.batch, t, x + ((HEAD.w - ui.fonts.num.measure(t).w) >> 1), y + 7, 0xfff1c9ff, OUT_O);
  } else if (h.level) ui.fonts.num.draw(ui.batch, nstr(h.level), x + 2, y + 12, 0xfff1c9ff, OUT_O);
  BAR_O.id = idOf(id, ':hp'); BAR_O.text = undefined;
  // color literals: a literal over 2^30 is a constant; a table read boxes a heap number each call
  if (enemy) ui.bar(x, y + 18, HEAD.w, 4, h.alive === false ? 0 : h.hp / (h.hpMax || 1), 0xff4b4bff, BAR_O);
  else ui.bar(x, y + 18, HEAD.w, 4, h.alive === false ? 0 : h.hp / (h.hpMax || 1), 0x5fd85fff, BAR_O);
  ui.rect(x + 1, y + 22, HEAD.w - 2, 2, N.ink);
  const mw = Math.round((HEAD.w - 2) * Math.max(0, Math.min(1, (h.mana || 0) / (h.manaMax || 1))));
  if (mw && h.alive !== false) ui.rect(x + 1, y + 22, mw, 1, 0x4a8affff); // mana
}

// Slim head (portrait phones, Mobile package): the 16 px head, its level and a 3 px HP bar under it.
function slimHead(ui, x, y, h, enemy, id, size) {
  const out = h.alive === false || (enemy && h.seen === false);
  ui.rect(x, y, size, size, N.night);
  icon(ui, idOf(size === TINY.w ? 'head12:' : 'head:', h.hero), x, y, size, id, out);
  if (h.alive === false && h.respawnIn > 0) {
    const t = nstr(Math.ceil(h.respawnIn));
    ui.fonts.num.draw(ui.batch, t, x + ((size - ui.fonts.num.measure(t).w) >> 1), y + ((size - 5) >> 1), N.cream, OUT_O);
  } else if (h.level) ui.fonts.num.draw(ui.batch, nstr(h.level), x + 1, y + size - 5, N.cream, OUT_O);
  BAR_O.id = idOf(id, ':hp'); BAR_O.text = undefined;
  ui.bar(x, y + size, size, 3, h.alive === false ? 0 : h.hp / (h.hpMax || 1), enemy ? N.enemy : N.teal, BAR_O);
}

// Heads are pickable (playtest "who the heroes are"): with a mouse, hovering a head shows that hero's card
// and a click pins it (out.headHover, out.headPick: { enemy, k }); the hovered or pinned head gets a gold
// frame. Touch heads are too small for a 44 px target, so the head rows are one zone that opens the roster
// (out.roster; drawRoster below).
const HEAD_HOVER = { enemy: false, k: -1 }, HEAD_PICK = { enemy: false, k: -1 };
const ZONE_IDS = { ally: [0, 1, 2, 3, 4].map((k) => 'heads:ally:' + k), enemy: [0, 1, 2, 3, 4].map((k) => 'heads:enemy:' + k) };
function heads(ui, r, list, enemy, idp, layout, out, mark) {
  const n = list ? list.length : 0;
  const spec = layout.tiny ? TINY : layout.slim ? SLIM : HEAD;
  const hw = spec.w, gap = spec.gap, hh = spec.h;
  // allies grow from the left edge, enemies from the right edge
  for (let i = 0; i < n; i++) {
    const k = enemy ? n - 1 - i : i;
    const x = enemy ? r.x + r.w - (i + 1) * hw - i * gap : r.x + i * (hw + gap);
    if (spec !== HEAD) slimHead(ui, x, r.y, list[k], enemy, idOf(idp, k), hw);
    else head(ui, x, r.y, list[k], enemy, idOf(idp, k));
    if (out && !out.touch) {
      const z = ui.zone(ZONE_IDS[enemy ? 'enemy' : 'ally'][k], x, r.y, hw, hh);
      if (z.hot) { HEAD_HOVER.enemy = enemy; HEAD_HOVER.k = k; out.headHover = HEAD_HOVER; }
      if (z.clicked) { HEAD_PICK.enemy = enemy; HEAD_PICK.k = k; out.headPick = HEAD_PICK; }
      if (z.hot || (mark && mark.enemy === enemy && mark.k === k)) box(ui, x - 1, r.y - 1, hw + 2, hh + 2, N.gold);
    }
  }
}
// Touch: one zone over the head rows (portrait: both rows; landscape: each row), at least 44 css px tall.
const ROSTER_ZONES = [{ x: 0, y: 0, w: 0, h: 0 }, { x: 0, y: 0, w: 0, h: 0 }];
function rosterZones(ui, L, H, out) {
  const r = H.ui, min = Math.ceil(L.uiLen(44));
  let n = 0;
  const add = (x, y, w, h, id) => {
    const z = ROSTER_ZONES[n++];
    z.x = x; z.y = y; z.w = w; z.h = Math.max(h, min);
    if (ui.zone(id, z.x, z.y, z.w, z.h).clicked) out.roster = true;
  };
  if (H.slim) {
    const x0 = Math.min(r.allies.x, r.enemies.x), y0 = Math.min(r.allies.y, r.enemies.y);
    const x1 = Math.max(r.allies.x + r.allies.w, r.enemies.x + r.enemies.w), y1 = Math.max(r.allies.y + r.allies.h, r.enemies.y + r.enemies.h);
    add(x0, y0, x1 - x0, y1 - y0, 'heads:roster:0');
  } else {
    add(r.enemies.x, r.enemies.y, r.enemies.w, r.enemies.h, 'heads:roster:0');
    add(r.allies.x, r.allies.y, r.allies.w, r.allies.h, 'heads:roster:1');
  }
  ROSTER_ONE[0] = ROSTER_ZONES[0];
  out.rosterZones = n === 1 ? ROSTER_ONE : ROSTER_ZONES;
}
const ROSTER_ONE = [null];

// The roster (touch; playtest "who the heroes are"): every hero of the match in two columns (allies with
// the player's own hero first, then enemies), each row at least 44 css px tall: head (dimmed when dead or
// unseen), short name in the team color, role and level, and DEAD with the respawn seconds. A tap on a row
// returns that hero ({ enemy, k } with k -1 for the player's own hero); a tap elsewhere closes it.
//   drawRoster(ui, L, m) -> { pick: { enemy, k } | null, close: bool }
const ROSTER_OUT = { pick: null, close: false }, ROSTER_PICK = { enemy: false, k: -1 };
export function drawRoster(ui, L, m, roles) {
  ROSTER_OUT.pick = null; ROSTER_OUT.close = false;
  if (!m) return ROSTER_OUT;
  const s = L.safe, rowH = Math.max(22, Math.ceil(L.uiLen(44))), colW = Math.min(150, Math.floor((s.w - 10) / 2));
  const allies = [m.player, ...(m.allies || [])], enemies = m.enemies || [];
  const rows = Math.max(allies.length, enemies.length);
  const w = colW * 2 + 6, h = 16 + rows * (rowH + 1) + 4;
  const x = s.x + ((s.w - w) >> 1), y = s.y + Math.max(2, (s.h - h) >> 1);
  // a tap outside the panel closes it (this zone first: the rows drawn after it take a press over them)
  const bgClicked = ui.zone('roster:outside', s.x, s.y, s.w, s.h).clicked;
  ui.panel(x, y, w, h, { style: styleOf(factionOf(m)), strip: true, id: 'roster' });
  label(ui, 'HEROES', x + (w >> 1), y + 4, 0xffd27aff | 0, 'roster:title', 'center');
  const col = (list, cx, enemy) => {
    for (let i = 0; i < list.length; i++) {
      const hd = list[i], ry = y + 16 + i * (rowH + 1), self = !enemy && i === 0;
      const id = 'roster:' + (enemy ? 'enemy:' : 'ally:') + i;
      const z = ui.zone(id, cx, ry, colW, rowH);
      ui.rect(cx, ry, colW, rowH, z.active ? N.deep : N.ink);
      box(ui, cx, ry, colW, rowH, self ? N.gold : enemy ? N.enemy : N.ally);
      const out = hd.alive === false || (enemy && hd.seen === false);
      icon(ui, idOf('head:', hd.hero), cx + 3, ry + ((rowH - 16) >> 1), 16, idOf(id, ':head'), out);
      const name = (hd.name || (HEROES[hd.hero] ? HEROES[hd.hero].name : hd.hero) || '').split(' ')[0].toUpperCase();
      const tc = self ? 0xffe066ff | 0 : enemy ? 0xff4b4bff | 0 : 0x5fd85fff | 0;
      label(ui, fit(ui, name, colW - 40), cx + 22, ry + ((rowH >> 1) - 9), tc, idOf(id, ':name'));
      const role = (roles && roles(hd.hero)) || '';
      const sub = hd.alive === false ? 'DEAD' + (hd.respawnIn > 0 ? ' ' + Math.ceil(hd.respawnIn) : '') : self ? role + ', YOU' : enemy && hd.seen === false ? role + ', NOT SEEN' : role;
      // a row too narrow for 'ROLE, NOT SEEN' (portrait phones) says NOT SEEN alone: the state, not a cut word
      let subT = fit(ui, sub, colW - 26);
      if (subT !== sub && enemy && hd.seen === false && hd.alive !== false) subT = fit(ui, 'NOT SEEN', colW - 26);
      label(ui, subT, cx + 22, ry + (rowH >> 1) + 1, hd.alive === false ? 0xbdb6a8ff | 0 : 0xffd27aff | 0, idOf(id, ':role'));
      label(ui, 'L' + nstr(hd.level || 1), cx + colW - 3, ry + ((rowH >> 1) - 9), 0xfff1c9ff | 0, idOf(id, ':level'), 'right');
      if (z.clicked) { ROSTER_PICK.enemy = enemy; ROSTER_PICK.k = self ? -1 : enemy ? i : i - 1; ROSTER_OUT.pick = ROSTER_PICK; }
    }
  };
  col(allies, x + 2, false);
  col(enemies, x + 4 + colW, true);
  if (bgClicked && !ROSTER_OUT.pick) ROSTER_OUT.close = true;
  return ROSTER_OUT;
}

const SMALL_SCORE = { font: 'num', color: 0, id: null, align: 'center' };
function scorePanel(ui, r, m, touch) {
  if (touch) bezel(ui, r, 'hud:score', false, N.gold, N.dark);
  else panel(ui, r, styleOf(factionOf(m)), 'hud:score');
  const sc = m.score, cx = r.x + (r.w >> 1);
  if (r.w < 51) {
    // At narrow 5v5 widths the scores flank the lower half of the sun.
    for (let i = 0; i < 2; i++) {
      SMALL_SCORE.color = i ? N.teal : N.amber; SMALL_SCORE.id = i ? 'hud:score:1' : 'hud:score:0';
      ui.label(nstr(sc ? sc[i] | 0 : 0), i ? r.x + r.w - 7 : r.x + 7, r.y + 15, SMALL_SCORE);
    }
  } else {
    label(ui, nstr(sc ? sc[0] | 0 : 0), cx - 12, r.y + 8, N.amber, 'hud:score:0', 'right');
    label(ui, nstr(sc ? sc[1] | 0 : 0), cx + 12, r.y + 8, N.teal, 'hud:score:1', undefined);
    if (touch && r.w >= 70) {
      for (let d = -1; d <= 1; d += 2) {
        const x = d === -1 ? r.x + 6 : r.x + r.w - 7, y = r.y + 11;
        const c = d === -1 ? N.amber : N.teal;
        ui.rect(x - 1, y, 3, 1, c); ui.rect(x, y - 1, 1, 3, c);
        for (let k = 1; k <= 3; k++) {
          ui.rect(x - d * (k + 1), y - k, 2, 1, c);
          ui.rect(x - d * (k + 1), y + k, 2, 1, c);
        }
      }
    }
  }
  const night = m.mood === 'night' || m.mood === 'dusk';
  const len = m.moodLength || 150;
  dial(ui, cx - 7, r.y + (r.w < 51 ? 3 : 5), night, Math.max(0, Math.min(1, (m.nextMoodIn || 0) / len)), 'hud:dial');
  const t = clockText(0, m.time || 0), f = ui.fonts.num;
  f.draw(ui.batch, t, cx - (f.measure(t).w >> 1), r.y + 22, 0xfff1c9ff, NO_O);
  if (r.w < 72) return; // narrow (portrait phones, R4 P4E fix): the dial alone shows the next mood
  const nt = clockText(1, m.nextMoodIn || 0);
  f.draw(ui.batch, nt, r.x + r.w - 5 - f.measure(nt).w, r.y + 22, 0xbdb6a8ff, NO_O);
  // tiny mark of what comes next: moon before night, sun before day
  ui.rect(r.x + r.w - 9 - f.measure(nt).w, r.y + 23, 3, 3, night ? N.gold : N.sky);
}
// m:ss text, rebuilt only when the whole second changes.
const clocks = [{ s: -1, t: '' }, { s: -1, t: '' }];
function clockText(k, t) { const c = clocks[k], s = Math.max(0, Math.floor(t)); if (c.s !== s) { c.s = s; c.t = clock(s); } return c.t; }

// Abilities on the desktop panel. -> { level, ability }
function abilityRow(ui, x, y, p, out) {
  const list = p.abilities || [];
  for (let i = 0; i < list.length; i++) {
    const a = list[i];
    const sx = x + i * (SLOT + 4), key = a.key || KEYS[i], id = idOf('hud:ability:', key);
    SLOT_O.id = id; SLOT_O.key = key; SLOT_O.cd = a.cd; SLOT_O.cdMax = a.cdMax; SLOT_O.ready = a.rank > 0 && a.ready !== false;
    SLOT_O.charges = 0; SLOT_O.size = 0; SLOT_O.disabled = false;
    SLOT_O.cdScale = CDS; SLOT_O.locked = !(a.rank > 0); SLOT_O.flash = !!a.flash;
    if (slot(ui, sx, y, a.id, SLOT_O)) out.ability = key;
    if (ui.hot === id && a.id) tipAt(abilityTip(a.id, a.rank | 0), sx, y);
    pips(ui, sx, y + SLOT + 1, SLOT, a.rank, a.maxRank || 3);
    if (a.mana) { const t = nstr(a.mana); ui.fonts.num.draw(ui.batch, t, sx + ((SLOT - ui.fonts.num.measure(t).w) >> 1), y + SLOT + 4, 0x4a8affff, NO_O); }
    if (a.canLevel) {
      const bx = sx + SLOT - 7, by = y - 3;
      if (ui.button(idOf('hud:level:', key), bx, by, 8, 8, null)) out.level = key;
      ui.rect(bx, by, 8, 8, N.ink); ui.rect(bx + 1, by + 1, 6, 6, N.gold);
      ui.rect(bx + 3, by + 2, 2, 4, N.ink); ui.rect(bx + 2, by + 3, 4, 2, N.ink);
    }
  }
}

// The gold + of a free skill point (desktop ability icons, touch ability buttons): s x s UI px.
function plusMark(ui, bx, by, s) {
  ui.rect(bx, by, s, s, N.ink); ui.rect(bx + 1, by + 1, s - 2, s - 2, N.gold);
  const c = s >> 1;
  ui.rect(bx + c - 1, by + 2, 2, s - 4, N.ink); ui.rect(bx + 2, by + c - 1, s - 4, 2, N.ink);
}

// Portrait: the 32 px lit head (or the 16 px head in small boxes) at one art pixel per UI pixel,
// in an ink box with the XP ring. Dead: the dimmed twin.
function portrait(ui, x, y, s, p) {
  ui.rect(x, y, s, s, N.ink);
  edgeProgress(ui, x, y, s, s, p.xpNext ? p.xp / p.xpNext : 1, N.xp, N.ink);
  const big = s - 2 >= 32, n = big ? 32 : 16, o = (s - n) >> 1;
  icon(ui, idOf(big ? 'portrait:' : 'head:', p.hero), x + o, y + o, n, 'hud:portrait', p.alive === false);
  // level badge
  const lt = nstr(p.level || 1), bw = Math.max(9, ui.fonts.num.measure(lt).w + 4);
  const bx = x + s - bw + 2, by = y + s - 5;
  ui.rect(bx, by, bw, 7, N.ink); ui.rect(bx + 1, by + 1, bw - 2, 5, N.mid);
  ui.fonts.num.draw(ui.batch, lt, bx + ((bw - ui.fonts.num.measure(lt).w) >> 1), by + 1, 0xffd27aff, NO_O);
}

// Track H (2026-12-14): where 'now/max' is wider than the bar (the 320 css portrait strip, which gave
// room to recall), the bar shows the current value alone; the fill still shows the share of the max.
// (the short strings are kept, so a frame makes no garbage)
const SHORT_BAR = new Map();
function fitBar(ui, t, w) {
  if (ui.fonts.num.width(t) <= w - 2) return t;
  let s = SHORT_BAR.get(t);
  if (s === undefined) { if (SHORT_BAR.size > 64) SHORT_BAR.clear(); s = t.slice(0, t.indexOf('/')); SHORT_BAR.set(t, s); }
  return s;
}
function bars(ui, x, y, w, p, hpH, mpH) {
  BAR_O.id = 'hud:hp'; BAR_O.text = fitBar(ui, ratio('hp', Math.ceil(p.hp || 0), p.hpMax | 0), w);
  ui.bar(x, y, w, hpH, p.hpMax ? p.hp / p.hpMax : 0, N.self, BAR_O);
  BAR_O.id = 'hud:mana'; BAR_O.text = fitBar(ui, ratio('mana', Math.floor(p.mana || 0), p.manaMax | 0), w);
  ui.bar(x, y + hpH + 1, w, mpH, p.manaMax ? p.mana / p.manaMax : 0, 0x4a8affff, BAR_O); // mana
}

function heroPanel(ui, r, m, out) {
  const p = m.player || {};
  panel(ui, r, styleOf(factionOf(m)), 'hud:hero');
  if (p.trait) icon(ui, p.trait, r.x + 5, r.y + 8, 8, 'hud:trait');
  portrait(ui, r.x + 14, r.y + 6, 34, p);
  bars(ui, r.x + 52, r.y + 6, r.w - 56, p, 9, 7);
  abilityRow(ui, r.x + 52, r.y + 25, p, out);
  if (p.alive === false && p.respawnIn > 0) label(ui, idOf('BACK IN ', Math.ceil(p.respawnIn)), r.x + 4, r.y + r.h - 12, N.dim, 'hud:respawn', undefined);
}

// ITEMS (R7): the use mark. A usable item has a gold frame and a gold step in its top right corner (brass
// while it recharges); a passive item has a plain dark inner frame and no corner, so the two read apart.
function itemMark(ui, x, y, s, it, id) {
  if (!it || it.flash || (id && (ui.hot === id || ui.focus === id))) return;
  if (it.active) {
    const c = it.cdMax > 0 && it.cd > 0 ? N.brass : N.gold;
    box(ui, x, y, s, s, c);
    for (let k = 0; k < 4; k++) ui.rect(x + s - 5 + k, y + 1 + k, 4 - k, 1, c);
  } else box(ui, x + 1, y + 1, s - 2, s - 2, N.mid);
}
// The live key of item slot n ('1'..'6' by default; m.itemKeys from the key map).
const DIGITS = ['1', '2', '3', '4', '5', '6'];
const itemKey = (m, n) => (m.itemKeys && m.itemKeys[n - 1]) || DIGITS[n - 1];
const TIPO = { touch: false, key: '1', pad: false, padButton: '' };
function useTip(m, it, n, touch) {
  TIPO.touch = touch; TIPO.key = itemKey(m, n); TIPO.pad = !!m.pad && !touch; TIPO.padButton = PAD_ITEM_BUTTONS[n - 1];
  return itemTip(it.id, TIPO);
}

function itemsPanel(ui, r, m, out) {
  const p = m.player || {};
  panel(ui, r, styleOf(factionOf(m)), 'hud:items');
  const items = p.items || [];
  for (let i = 0; i < 6; i++) {
    const it = items[i], sx = r.x + 4 + (i % 3) * (SLOT + 2), sy = r.y + 6 + Math.floor(i / 3) * (SLOT + 2);
    // every slot shows its key (1-6), like Q W E R on the abilities
    SLOT_O.id = idOf('hud:item:', i + 1); SLOT_O.key = null; SLOT_O.cd = it ? it.cd : 0; SLOT_O.cdMax = it ? it.cdMax : 0;
    SLOT_O.ready = true; SLOT_O.charges = it ? it.charges : 0; SLOT_O.size = 0; SLOT_O.disabled = false;
    SLOT_O.cdScale = CDS; SLOT_O.locked = false; SLOT_O.flash = !!(it && it.flash);
    if (slot(ui, sx, sy, it ? it.id : null, SLOT_O)) out.item = i + 1;
    itemMark(ui, sx, sy, SLOT, it, SLOT_O.id);
    // the key in the top left corner, in the same ink box as the Q W E R keys (a label, so checks can find it)
    const k = itemKey(m, i + 1);
    ui.rect(sx + 1, sy + 1, ui.fonts.word.measure(k).w + 2, 9, N.ink);
    label(ui, k, sx + 2, sy + 2, it ? 0xfff1c9ff : N.dim, idOf('hud:itemkey:', i + 1), undefined);
    if (it && ui.hot === SLOT_O.id) tipAt(useTip(m, it, i + 1, false), sx, sy);
    const rr = ITEM_RECTS[i]; rr.x = sx; rr.y = sy; rr.w = SLOT; rr.h = SLOT;
  }
  coin(ui, r.x + 6, r.y + 49);
  label(ui, nstr(p.gold | 0), r.x + 13, r.y + 48, N.gold, 'hud:gold', undefined);
}

const STYLE_O = { frame: false }, GOLD_O = { font: 'num', color: 0, id: 'hud:gold' };
// Touch hero strip: portrait with XP ring and level, HP and mana bars, trait, gold. A tap on it
// levels the next ability (rules.autoLearn) when a point is free.
function heroStrip(ui, r, m, out) {
  const p = m.player || {};
  const canLevel = (p.abilities || []).some((a) => a.canLevel);
  if (ui.button('hud:hero', r.x, r.y, r.w, r.h, null, STYLE_O) && canLevel) out.autoLevel = true;
  bezel(ui, r, null, ui.focus === 'hud:hero', canLevel ? N.gold : N.tan, N.dark, 3);
  const oy = Math.max(0, (r.h - 26) >> 1); // the slim portrait strip (22 px) draws 2 px higher
  const top = r.y + 4 - Math.min(2, Math.max(0, 26 - r.h) >> 1);
  portrait(ui, r.x + 4, top + oy, 18, p);
  const right = 34;
  bars(ui, r.x + 25, top + 1 + oy, r.w - 25 - right, p, 8, 7);
  const cx = r.x + r.w - right + 2;
  if (p.trait) icon(ui, p.trait, cx, top + 1 + oy, 8, 'hud:trait');
  if (canLevel) { const ly = top + 1 + oy; ui.rect(cx + 11, ly, 8, 8, N.ink); ui.rect(cx + 12, ly + 1, 6, 6, N.gold); ui.rect(cx + 14, ly + 2, 2, 4, N.ink); ui.rect(cx + 13, ly + 3, 4, 2, N.ink); }
  const gy = top + 11 + oy;
  coin(ui, cx, gy);
  GOLD_O.color = N.gold; ui.label(nstr(p.gold | 0), cx + 7, gy, GOLD_O);
  ui.rect(cx, gy, 1, 1, N.ink); // keeps the coin edge crisp on the strip
  const g = out.goldRect || (out.goldRect = { x: 0, y: 0, w: 30, h: 5 }); g.x = cx; g.y = gy;
}

// Touch controls drawn with HUD facts: icons, cooldowns, pips; attack; items; top buttons; the
// cancel zone and the stick while held. tl: css layout; tc: engine/input touch controls (optional).
// UI rect of a css control, kept on the control (layouts are cached, so this runs once).
const ur = (L, c) => (c.ui && c.uiL === L ? c.ui : (c.uiL = L, c.ui = toUiRect(L, c)));
const CDT_O = { color: 0, alpha: 1, id: null };
const pressed = (tc, id) => !!tc?.pressed?.(id);
// A shared rail visually groups whichever skills can take the next point.
// The caption is also a keep-out for hints and floating nameplates.
const LEVEL_TITLE = { x: 0, y: 0, w: 0, h: 0 };
function levelRail(ui, L, tl, abilities) {
  let first = null, last = null, learned = false;
  for (const lv of tl.levels) {
    const a = abilities[KEYS.indexOf(lv.slot)];
    if (!a?.canLevel) continue;
    const r = ur(L, lv);
    if (!first) first = r;
    last = r;
    if (a.rank) learned = true;
  }
  if (!first) return;
  const available = first.x - L.safe.x - 3;
  const caption = learned ? available >= 47 ? 'UPGRADE' : 'LEVEL' : 'LEARN';
  const w = ui.fonts.word.width(caption) + 8;
  if (available < w) return;
  const q = LEVEL_TITLE;
  q.x = first.x - w; q.y = first.y; q.w = w; q.h = first.h;
  const to = last.x + last.w - 6;
  ui.rect(q.x + 5, q.y + 2, to - q.x - 5, q.h - 5, N.ink);
  ui.rect(q.x + 5, q.y + 4, to - q.x - 5, 1, N.inner);
  ui.rect(q.x + 5, q.y + q.h - 6, to - q.x - 5, 1, N.inner);
  bezel(ui, q, null, false, N.amber, N.night, 3);
  label(ui, caption, q.x + (q.w >> 1), q.y + ((q.h - 7) >> 1) - 1, N.gold, 'skill:hint', 'center');
}
export function drawTouchControls(ui, L, tl, m, tc) {
  const p = (m && m.player) || {};
  const aim = tc && tc.aiming;
  const abl = p.abilities || [], items = p.items || [];
  for (let k = 0; k < tl.abilities.length; k++) {
    const ab = tl.abilities[k], r = ur(L, ab), a = abl[KEYS.indexOf(ab.slot)] || NONE;
    const active = pressed(tc, ab.slot) || aim?.slot === ab.slot;
    const available = a.canLevel && !aim;
    const rim = available ? N.gold : a.ready && a.rank ? N.teal : N.stone;
    bezel(ui, r, idOf('touch:', ab.slot), active, rim, a.rank ? N.water0 : N.deep, 5);
    const ix = r.x + ((r.w - 16) >> 1), iy = r.y + ((r.h - 16) >> 1) - 1;
    const cooling = a.cdMax > 0 && a.cd > 0;
    if (a.id) icon(ui, a.id, ix, iy, 16, idOf(idOf('touch:', ab.slot), ':icon'), !available && !cooling && (a.rank === 0 || a.ready === false));
    else label(ui, ab.slot, r.x + (r.w >> 1), iy + 4, N.text, null, 'center');
    if (cooling) {
      CDT_O.color = N.deep; CDT_O.id = idOf(idOf('touch:', ab.slot), ':cd');
      ui.cooldown(ix, iy, 16, 16, a.cd / a.cdMax, CDT_O);
      cdNumber(ui, ix, iy, 16, 16, a.cd, CDS, idOf(idOf('touch:', ab.slot), ':cdnum'));
    } else if (a.id && !(a.rank > 0)) lock(ui, ix + 10, iy + 9);
    if (a.flash) { box(ui, r.x, r.y, r.w, r.h, N.enemy); box(ui, r.x + 1, r.y + 1, r.w - 2, r.h - 2, N.enemy); }
    const pw = Math.min(19, r.w - 6);
    pips(ui, r.x + ((r.w - pw) >> 1), iy + 17, pw, a.rank || 0, a.maxRank || 3);
    // a free skill point for this ability: the same gold + as the desktop icon, in the button's top right
    // corner (clear of the icon and its cooldown); the button to tap is the level-up button (below)
    if (available) {
      plusMark(ui, r.x + r.w - 9, r.y + 1, 8);
      ui.rect(r.x + 1, r.y + 1, 7, 9, N.ink);
      label(ui, ab.slot, r.x + 2, r.y + 2, N.gold, null);
    }
  }
  attackButton(ui, ur(L, tl.attack), tc?.attackHold ?? -1);
  if (tl.bag) utility(ui, ur(L, tl.bag), 'bag', 'touch:bag', tl.itemsOpen || pressed(tc, 'bag'));
  const showItems = !tl.itemsFolded || tl.itemsOpen;
  for (let k = 0; showItems && k < tl.items.length; k++) {
    const it = tl.items[k], r = ur(L, it), v = items[it.slot - 1];
    itemWell(ui, r, idOf('touch:', it.id), !!v, pressed(tc, it.id));
    const rr = ITEM_RECTS[it.slot - 1]; rr.x = r.x; rr.y = r.y; rr.w = r.w; rr.h = r.h;
    if (v) {
      const ix = r.x + ((r.w - 16) >> 1), iy = r.y + ((r.h - 16) >> 1);
      icon(ui, v.id, ix, iy, 16, idOf(idOf('touch:', it.id), ':icon'));
      if (v.cdMax > 0 && v.cd > 0) { CDT_O.color = N.deep; CDT_O.id = null; ui.cooldown(ix, iy, 16, 16, v.cd / v.cdMax, CDT_O); cdNumber(ui, ix, iy, 16, 16, v.cd, CDS, null); }
      // ITEMS (R7): the use mark round the whole button (a tap target), the charges, the refused flash and,
      // while a finger holds the slot, its tooltip
      itemMark(ui, r.x, r.y, r.w, v, null);
      if (v.charges > 1) { const t = nstr(v.charges); ui.fonts.num.draw(ui.batch, t, r.x + r.w - 3 - ui.fonts.num.measure(t).w, r.y + r.h - 8, 0xfff1c9ff, OUT_O); }
      if (v.flash) { box(ui, r.x, r.y, r.w, r.h, N.enemy); box(ui, r.x + 1, r.y + 1, r.w - 2, r.h - 2, N.enemy); }
      if (m && m.itemTip === it.slot) tipAt(useTip(m, v, it.slot, true), r.x, r.y);
    }
  }
  for (let k = 0; k < tl.buttons.length; k++) {
    const b = tl.buttons[k], r = ur(L, b);
    utility(ui, r, b.id, idOf('touch:', b.id), pressed(tc, b.id) || (b.id === 'recall' && p.recall > 0));
  }
  // Level-up buttons (phone controls fix, 2026-12-14): one per ability with a free skill point, at least
  // 44 css px, placed by hud-layout.js next to the ability arc (or over the bottom band) so no control and no
  // cooldown is covered: a big gold + and the ability's key. Hidden while a finger aims a spell.
  LEVEL_TITLE.w = 0;
  if (tl.levels && !aim) {
    if (tl.levelRow) levelRail(ui, L, tl, abl);
    for (let k = 0; k < tl.levels.length; k++) {
      const lv = tl.levels[k], a = abl[KEYS.indexOf(lv.slot)] || NONE;
      if (!a.canLevel) continue;
      const r = ur(L, lv);
      bezel(ui, r, idOf('touch:', lv.id), pressed(tc, lv.id), N.gold, N.water0);
      const mx = r.x + (r.w >> 1), my = r.y + ((r.h - 1) >> 1);
      ui.rect(mx - 7, my - 1, 7, 3, N.gold);
      ui.rect(mx - 5, my - 3, 3, 7, N.gold);
      label(ui, lv.slot, mx + 2, my - 3, N.cream, idOf(idOf('touch:', lv.id), ':key'));
    }
  }
  if (aim) {
    const c = ur(L, tl.cancel);
    bezel(ui, c, 'touch:cancel', false, aim.cancel ? N.cream : N.enemy, aim.cancel ? N.crimson : N.deep);
    label(ui, 'CANCEL', c.x + (c.w >> 1), c.y + (c.h >> 1) - 4, N.text, null, 'center');
  }
  const st = tc && tc.stick;
  if (st) drawStick(ui, L, st, tl.stickRadius);
  else if (tl.compass && !tl.itemsOpen && !aim && !p.recall && !p.statuses?.length) {
    const c = ur(L, tl.compass);
    if (!LEVEL_TITLE.w || c.x + c.w <= LEVEL_TITLE.x || c.y >= LEVEL_TITLE.y + LEVEL_TITLE.h) compass(ui, c);
  }
}
const NONE = {};

// The refused-cast line (P3C, M-REFUSED): m.refused = { text, slot, left } -> a short line in an ink
// box above the hero panel (desktop) or the hero strip (touch), centred on the panel.
const REF_O = { color: 0xffd27aff, id: 'hud:refused', align: 'center', outline: 0x0b0e24ff };
let refSrc = '', refUp = '';
function refusedLine(ui, r, m) {
  // R6 P6F (problem 7): toasts sit in the HUD band's toast row (hud-layout ui.toast), not over the world.
  // The tower warning (m.towerWarn, problem 9) is the more urgent line and takes the row.
  const tw = m.towerWarn, rf = m.refused;
  let src, warn = false;
  if (tw && tw.left > 0 && tw.text) { src = tw.text; warn = true; } else if (rf && rf.text && rf.left > 0) src = rf.text;
  else return false;
  if (src !== refSrc) { refSrc = src; refUp = up(src); }
  const f = ui.fonts.word;
  let t = refUp;
  if (f.measure(t).w + 8 > r.w) t = fit(ui, t, r.w - 8);
  const w = Math.min(r.w, f.measure(t).w + 8), h = r.h;
  const cx = r.x + (r.w >> 1), y = r.y;
  ui.rect(cx - (w >> 1), y, w, h, warn ? N.enemy : N.ink);
  ui.rect(cx - (w >> 1) + 1, y + 1, w - 2, h - 2, N.deep);
  REF_O.color = warn ? 0xff6b5bff : 0xffd27aff; REF_O.id = warn ? 'hud:tower' : 'hud:refused';
  ui.label(t, cx, y + ((h - f.h) >> 1), REF_O);
  return true;
}
// The HUD blocks reported in out.rects: the layout's, with the toast row only while a toast shows (an empty
// row is not a HUD block: world clicks go through it, and it does not count as covered screen). With no
// toast the key is left out, not set to a 0x0 rect at the origin (the safe-area check read that as a block).
const RECTS = {};
let rectsOf = null;

// Ability and item tooltips (R4 P4E, M-INFO): the slot under the pointer sets one tip; drawHud draws it
// last (over every panel) with imgui.tooltip, above the slot, and gives its rect in out.tipRect.
const TIP = { text: null, x: 0, y: 0 };
function tipAt(text, x, y) { TIP.text = text; TIP.x = x; TIP.y = y; }
function drawTip(ui, out, L) {
  if (!TIP.text) { out.tipRect = null; out.tipText = null; return; }
  const f = ui.fonts.word;
  let n = 0, w = 0, from = 0;
  const t = TIP.text;
  for (let i = 0; i <= t.length; i++) {
    if (i === t.length || t.charCodeAt(i) === 10) { n++; w = Math.max(w, f.measure(t.slice(from, i)).w); from = i + 1; }
  }
  w += 8;
  const h = n * (f.h + 2) + 6;
  // the same clamp as imgui.tooltip, so tipRect is where it lands
  const S = L.safe;
  const x = Math.max(S.x, Math.min(TIP.x - 4, S.x + S.w - w)), y = Math.max(S.y, Math.min(TIP.y - h - 3, S.y + S.h - h));
  ui.tooltip(t, x, y, TIP_O);
  TIP_R.x = x; TIP_R.y = y; TIP_R.w = w; TIP_R.h = h; out.tipRect = TIP_R; out.tipText = t;
}
const TIP_O = { id: 'hud:tip', style: 'plain' }, TIP_R = { x: 0, y: 0, w: 0, h: 0 };

// Lines stacked next to the hero panel (R4 P4E): the status strip and the recall channel bar. Above the
// panel when it sits at the bottom (desktop, portrait), under the score side when it sits at the top
// (landscape phones: to its right).
const STATUS_R = { x: 0, y: 0, w: 0, h: 0 };
const BAG_TOAST = { x: 0, y: 0, w: 0, h: 0 };
const STACK = { x: 0, y: 0, dir: -1 };
function stackLine(r, h, L, landscapeTop) {
  if (landscapeTop) { const y = STACK.y; STACK.y += h + 2; return y; }
  STACK.y -= h + 2;
  return STACK.y;
}
const REC_O = { color: 0xffd27aff, id: 'hud:recall', align: 'center', outline: 0x0b0e24ff };
const recallTxt = [];
function recallLine(ui, r, p, L, top) {
  if (!(p.recall > 0)) return;
  const w = Math.min(100, r.w), h = 11;
  const x = top ? STACK.x : r.x + ((r.w - w) >> 1), y = stackLine(r, h, L, top);
  ui.rect(x, y, w, h, N.ink);
  const k = Math.max(0, Math.min(1, 1 - p.recall / (p.recallMax || p.recall)));
  ui.rect(x + 1, y + 1, Math.round((w - 2) * k), h - 2, N.tealDark);
  box(ui, x, y, w, h, N.teal);
  const sec = Math.ceil(p.recall - 1e-6);
  const t = recallTxt[sec] || (recallTxt[sec] = 'RECALL ' + sec);
  REC_O.color = N.text;
  ui.label(t, x + (w >> 1), y + 2, REC_O);
}

// out.itemRects: the six item slots in UI px this frame (desktop panel or touch buttons), for the item hint.
const ITEM_RECTS = [0, 1, 2, 3, 4, 5].map(() => ({ x: 0, y: 0, w: 0, h: 0 }));
const OUT = { look: null, level: null, autoLevel: false, item: null, ability: null, rects: null, touch: false, tl: null, goldRect: null, tipRect: null, tipText: null, itemRects: ITEM_RECTS,
  headHover: null, headPick: null, roster: false, rosterZones: null };
const LAY_O = { touch: undefined, allies: 4, enemies: 5 };
// -> the same result object every frame (read it before the next drawHud).
export function drawHud(ui, L, m, io = NONE) {
  const out = OUT;
  out.look = null; out.level = null; out.autoLevel = false; out.item = null; out.ability = null; out.rects = null;
  out.headHover = null; out.headPick = null; out.roster = false; out.rosterZones = null;
  for (const rr of ITEM_RECTS) rr.w = 0;
  TIP.text = null;
  if (!m) return out;
  // The head rows are as wide as this match's teams (R4 P4E: 3v3 by default; the phone HUD at most 30%).
  LAY_O.touch = m.touch; LAY_O.allies = Math.max(1, m.allies ? m.allies.length : 0); LAY_O.enemies = Math.max(1, m.enemies ? m.enemies.length : 0);
  const H = hudLayout(L, LAY_O);
  const r = H.ui;
  CDS = cdScale(L.cssPerUi, ui.fonts.num.h);
  scorePanel(ui, r.score, m, H.touch);
  out.touch = H.touch;
  heads(ui, r.allies, m.allies, false, 'hud:ally:', H, io.heads === false ? null : out, m.headMark);
  heads(ui, r.enemies, m.enemies, true, 'hud:enemy:', H, io.heads === false ? null : out, m.headMark);
  if (H.touch && io.heads !== false) rosterZones(ui, L, H, out);
  const mm = drawMinimap(ui, r.minimap, m, io);
  if (mm) out.look = mm.look;
  if (H.touch) {
    heroStrip(ui, r.hero, m, out);
    drawTouchControls(ui, L, H.tl, m, io.touch);
  } else {
    heroPanel(ui, r.hero, m, out);
    itemsPanel(ui, r.items, m, out);
  }
  // status strip and recall bar next to the hero panel (R4 P4E)
  const top = H.touch && L.name !== 'portrait-phone';
  // the stack starts above the toast row (desktop, portrait) or under it (landscape, R6 P6F)
  // An open pouch borrows the toast row on short screens. Keep refused uses,
  // recall and combat effects clear of both the items and the skill choices.
  let notice = r.toast;
  const skillTop = H.slim && LEVEL_TITLE.w ? LEVEL_TITLE.y : Infinity;
  if (H.tl?.itemsFolded && H.tl.itemsOpen) {
    notice = Object.assign(BAG_TOAST, r.toast);
    notice.y = Math.min(skillTop, ur(L, H.tl.items[0]).y) - notice.h - 2;
  }
  STACK.x = top ? notice.x : r.hero.x;
  STACK.y = top ? notice.y + notice.h + 2 : Math.min(r.hero.y, notice.y, skillTop);
  const p = m.player || NONE;
  setCardCombat(!!p.fighting);
  out.statusRect = null;
  if (p.statuses && p.statuses.length) {
    const y = stackLine(r.hero, 11, L, top);
    const sw = drawStatusStrip(ui, STACK.x, y, p.statuses, top ? Math.max(40, (r.score ? r.score.x : r.hero.x + 200) - STACK.x) : r.hero.w + (r.items ? r.items.w + 2 : 0), 'hud:status');
    // its box, for the hero name labels' keep-out (main.js labelKeepOut)
    if (sw > 0) { STATUS_R.x = STACK.x; STATUS_R.y = y; STATUS_R.w = sw; STATUS_R.h = 11; out.statusRect = STATUS_R; }
  }
  recallLine(ui, r.hero, p, L, top);
  const toast = refusedLine(ui, notice, m);
  drawTip(ui, out, L);
  if (r !== rectsOf) { for (const k in RECTS) delete RECTS[k]; rectsOf = r; } // a new layout: drop its old keys
  Object.assign(RECTS, r);
  // The caption is transient like the + choices. The HUD area metric counts
  // only permanent controls, but hints and nameplates must avoid it now.
  if (H.touch && LEVEL_TITLE.w) RECTS['skill:hint'] = LEVEL_TITLE;
  else delete RECTS['skill:hint'];
  if (toast) RECTS.toast = notice;
  else delete RECTS.toast;
  out.rects = RECTS;
  out.touch = H.touch;
  out.tl = H.tl;
  return out;
}

export { up };
