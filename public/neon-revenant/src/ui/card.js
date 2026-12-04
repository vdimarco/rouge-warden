// ui/card.js: lane ITEMS2. The preview card, painted into a pixel surface: icon, name, type (glyph and word),
// the looping demonstration (ui/demo.js), one short line, three bars compared with the item it would replace,
// and which slot and item that is. 'mini' is the card of a fight: name, type and better / worse only.
//
//   CARD.tall / CARD.wide / CARD.mini      design sizes in card pixels
//   paintCard(surface, model, { font, demo })
//   model: { id, layout: 'tall'|'wide'|'mini', slot, vs: [id] (what it is compared with: none, one, or both skills),
//            keys: ['E'] | ['Q','E'], mode: 'floor'|'hover'|'held'|'shop'|'armory', price, found, touch }

import { ITEM_INFO, itemDef } from '../game/items.js';
import { ICON } from './icons.js';
import { fill, frame, text, textWidth, bitmap, icon } from './raster.js';
import { typeOf, nameOf, LINES, cardStats, STAT_MAX } from './iteminfo.js';
import { DEMO_W, DEMO_H } from './demo.js';

export const CARD = Object.freeze({ tall: Object.freeze({ w: 188, h: 181 }), wide: Object.freeze({ w: 330, h: 102 }), mini: Object.freeze({ w: 188, h: 52 }) });
// `bar` is neutral on purpose: green and red on this card only ever mean better and worse.
const C = { bg: 0x090d15, edge: 0x2a3a52, white: 0xf4f7fa, text: 0xcfd8e3, dim: 0x8a97a8, good: 0x3dff8a, bad: 0xff5560, same: 0x8a97a8, empty: 0x1c2638, key: 0xffd75a, ink: 0x10151f, cap: 0xe6ebf2, bar: 0x7d8da6, two: [0xffd75a, 0x35d6e8] };
const SLOT_WORD = { melee: 'MELEE', ranged: 'RANGED', skill: 'SKILL' };
const stats = new Map();
export function statsOf(id) { let s = stats.get(id); if (!s) { s = cardStats(itemDef(id)); stats.set(id, s); } return s; }

/** The three bar rows of each slot: label and key. */
export const ROWS = Object.freeze({
  melee: Object.freeze([['DMG', 'dmg'], ['SPD', 'spd'], ['REACH', 'reach']]),
  ranged: Object.freeze([['DMG', 'dmg'], ['SPD', 'spd'], ['VENT', 'cd']]),
  skill: Object.freeze([['DMG', 'dmg'], ['COST', 'cost'], ['COOL', 'cd']]),
});
const LESS = { cd: true, cost: true };           // stats where less is better
/** +1 better, -1 worse, 0 the same, for stat `k` of item a against item b. */
export function compare(a, b, k) {
  const u = statsOf(a)[k], v = statsOf(b)[k];
  if (Math.abs(u - v) < 0.05) return 0;
  return (u > v) === !LESS[k] ? 1 : -1;
}
const num = (v) => (v >= 10 || v === Math.round(v) ? String(Math.round(v)) : v.toFixed(1));

function arrow(s, x, y, dir, rgb) {
  if (dir === 0) { fill(s, x, y + 2, 5, 1, rgb); fill(s, x, y + 4, 5, 1, rgb); return; }
  for (let r = 0; r < 3; r++) fill(s, x + 2 - r, y + (dir > 0 ? 1 + r : 5 - r), 1 + 2 * r, 1, rgb);
  fill(s, x + 1, y + (dir > 0 ? 4 : 1), 3, 2, rgb);
}

const valueText = (k, v) => (k === 'cd' ? num(v) + 'S' : num(v));

function barRows(s, m, x, y, w) {
  const info = ITEM_INFO[m.id], skill = info.slot === 'skill' ? 1 : 0, mine = statsOf(m.id);
  const vs = m.vs.filter((v) => v && v !== m.id);
  const two = vs.length === 2;
  const lw = 32, nw = 25, aw = two ? 26 : 9;
  const bw = w - lw - nw - aw - 4;
  for (let i = 0; i < 3; i++) {
    const [label, k] = ROWS[info.slot][i], yy = y + i * 11, max = STAT_MAX[k][skill];
    text(s, label, x, yy, C.dim);
    const bx = x + lw;
    fill(s, bx, yy, bw, 7, C.empty);
    const len = (v) => Math.max(v > 0 ? 2 : 0, Math.round(bw * Math.min(1, v / max)));
    const a = len(mine[k]);
    fill(s, bx, yy + 1, a, 5, C.bar);
    if (vs.length === 1) {
      const b = len(statsOf(vs[0])[k]), c = compare(m.id, vs[0], k);
      // the stretch between the two values: green when the new item gains there, red when it loses
      if (b !== a) fill(s, bx + Math.min(a, b), yy + 1, Math.abs(a - b), 5, c > 0 ? C.good : C.bad, b > a ? 0.75 : 1);
      fill(s, bx + Math.min(bw - 2, b), yy - 1, 1, 9, C.white);
    } else for (let q = 0; q < vs.length; q++) { const b = len(statsOf(vs[q])[k]); fill(s, bx + Math.min(bw - 2, b), yy - 2 + q * 6, 2, 5, C.two[q]); }   // Q's mark above, E's below, each in its colour
    text(s, valueText(k, mine[k]), bx + bw + 3, yy, C.white);
    const ax = bx + bw + 3 + nw + 2;
    for (let q = 0; q < vs.length; q++) {
      const c = compare(m.id, vs[q], k), col = c > 0 ? C.good : c < 0 ? C.bad : C.same;
      if (two) { text(s, m.keys[q], ax + q * 13, yy, C.two[q]); arrow(s, ax + q * 13 + 6, yy, c, col); } else arrow(s, ax + 1, yy, c, col);
    }
  }
}

/** The fight card's body: each stat with better / worse (against each item it could replace), then what goes. */
function miniRows(s, font, m, x, y, w) {
  const info = ITEM_INFO[m.id], mine = statsOf(m.id), vs = m.vs.filter((v) => v && v !== m.id), two = vs.length === 2;
  for (let q = 0; q < (two ? 2 : 1); q++) {
    let xx = x;
    const yy = y + q * 12;
    if (two) { text(s, m.keys[q], xx, yy, C.two[q]); xx += 9; }
    for (const [label, k] of ROWS[info.slot]) {
      text(s, label, xx, yy, C.dim);
      const lx = xx + textWidth(label) + 3;
      if (vs.length) { const c = compare(m.id, vs[q], k); arrow(s, lx, yy, c, c > 0 ? C.good : c < 0 ? C.bad : C.same); }
      else text(s, valueText(k, mine[k]), lx, yy, C.white);
      xx += two ? 54 : 60;
    }
  }
  if (two) return;
  if (vs.length) { text(s, 'DROPS', x, y + 12, C.bad); icon(s, font, ICON[ITEM_INFO[vs[0]].icon], x + 34, y + 9, 1, 1); text(s, fit(nameOf(vs[0]), w - 50), x + 50, y + 12, C.text); }
  else text(s, m.mode === 'floor' || m.mode === 'hover' ? 'FILLS A FREE SLOT' : 'EQUIPPED: ' + SLOT_WORD[info.slot], x, y + 12, C.good);
}

/** A key cap with a letter (keyboard) or the use glyph (touch). Returns its width. */
function key(s, font, m, k, x, y) {
  if (m.touch) { icon(s, font, k === 'Q' && m.slot === 'skill' && m.vs[0] ? ICON[ITEM_INFO[m.vs[0]].icon] : ICON.USE, x - 1, y - 2, 1); return 12; }
  fill(s, x, y - 1, 9, 9, C.cap); text(s, k, x + 2, y, C.ink);
  return 9;
}

const fit = (str, px) => (textWidth(str) <= px ? str : str.slice(0, Math.max(0, Math.floor((px + 1) / 6) - 1)) + '.');

/** What you give up: two rows. */
function footer(s, font, m, x, y, w) {
  const info = ITEM_INFO[m.id], slot = SLOT_WORD[info.slot];
  fill(s, x, y - 3, w, 1, C.edge);
  const vs = m.vs;
  const oldRow = (id, yy, kx) => {
    let xx = x + kx;
    icon(s, font, ICON[ITEM_INFO[id].icon], xx, yy - 3, 1, 1); xx += 16;
    text(s, fit(nameOf(id), x + w - xx), xx, yy, C.text);
  };
  if (m.mode === 'armory') {
    text(s, slot + ' SLOT', x, y, C.dim);
    const t = m.found ? 'FOUND' : 'NOT FOUND';
    text(s, t, x + w - textWidth(t), y, m.found ? C.good : C.dim);
    if (vs[0] && vs[0] !== m.id) { text(s, 'VS', x, y + 12, C.dim); oldRow(vs[0], y + 12, 16); } else if (vs[0] === m.id) text(s, 'YOU CARRY IT', x, y + 12, C.key);
    return;
  }
  if (m.keys.length === 2 && vs.length === 2) {                       // two skills: pick which one goes
    for (let q = 0; q < 2; q++) {
      const kw = key(s, font, m, m.keys[q], x, y + q * 12);
      text(s, 'DROPS', x + kw + 4, y + q * 12, C.bad);
      oldRow(vs[q], y + q * 12, kw + 38);
    }
    return;
  }
  if (m.mode === 'shop') { const t = m.price; text(s, t, x + w - textWidth(t), y, C.key); text(s, slot + ' SLOT', x, y, C.dim); }
  else if (m.mode === 'floor' || m.mode === 'hover') {
    text(s, slot + ' SLOT', x, y, C.dim);
    if (m.mode === 'floor') { const t = vs.length && vs[0] ? 'SWAP' : 'TAKE'; const tx = x + w - textWidth(t); text(s, t, tx, y, C.key); key(s, font, m, 'E', tx - 13, y); }
  } else text(s, 'EQUIPPED: ' + slot, x, y, C.good);
  if (m.mode === 'held' || m.mode === 'slot') return;
  if (vs[0] && vs[0] !== m.id) { text(s, 'DROPS', x, y + 12, C.bad); oldRow(vs[0], y + 12, 34); }
  else if (vs[0] === m.id) text(s, 'SAME AS YOURS', x, y + 12, C.dim);
  else text(s, 'FILLS A FREE SLOT', x, y + 12, C.good);
}

function header(s, font, m, w) {
  const info = ITEM_INFO[m.id], t = typeOf(m.id);
  fill(s, 4, 3, 20, 20, 0x151d2c); frame(s, 4, 3, 20, 20, t.rgb, 0.85);
  const ic = ICON[info.icon], iw = font.icons[ic * 4 + 2], ih = font.icons[ic * 4 + 3];
  icon(s, font, ic, 4 + ((20 - iw) >> 1), 3 + ((20 - ih) >> 1), 1);
  text(s, fit(nameOf(m.id), w - 34), 29, 5, C.white);
  bitmap(s, t.glyph, 29, 15, t.rgb);
  text(s, t.word, 40, 15, t.rgb);
}

function blit(dst, src, x, y) {
  for (let r = 0; r < src.h; r++) {
    const so = r * src.w * 4;
    dst.data.set(src.data.subarray(so, so + src.w * 4), ((y + r) * dst.w + x) * 4);
  }
}

/** Two lines of at most `n` characters. */
function wrap(str, n) {
  if (str.length <= n) return [str];
  let cut = str.lastIndexOf(' ', n);
  if (cut < 0) cut = n;
  return [str.slice(0, cut), str.slice(cut + 1, cut + 1 + n)];
}

export function paintCard(s, m, deps) {
  const font = deps.font, size = CARD[m.layout], t = typeOf(m.id);
  s.data.fill(0);
  fill(s, 0, 0, size.w, size.h, C.bg, 0.95);
  frame(s, 0, 0, size.w, size.h, C.edge);
  for (const [cx, cy, dx, dy] of [[0, 0, 1, 1], [size.w - 1, 0, -1, 1], [0, size.h - 1, 1, -1], [size.w - 1, size.h - 1, -1, -1]]) { fill(s, dx > 0 ? cx : cx - 6, cy, 7, 1, t.rgb); fill(s, cx, dy > 0 ? cy : cy - 6, 1, 7, t.rgb); }
  header(s, font, m, size.w);
  if (m.layout === 'mini') { fill(s, 4, 25, size.w - 8, 1, C.edge); miniRows(s, font, m, 6, 29, size.w - 12); return; }
  const dim = m.mode === 'armory' && !m.found;
  const demo = deps.demo.draw();
  if (m.layout === 'tall') {
    blit(s, demo, 6, 26);
    if (dim) fill(s, 6, 26, DEMO_W, DEMO_H, 0x05070d, 0.38);
    frame(s, 5, 25, DEMO_W + 2, DEMO_H + 2, C.edge);
    text(s, LINES[m.id], (size.w - textWidth(LINES[m.id])) >> 1, 107, C.text);
    barRows(s, m, 6, 119, size.w - 12);
    footer(s, font, m, 6, 157, size.w - 12);
  } else {
    blit(s, demo, 5, 25);
    if (dim) fill(s, 5, 25, DEMO_W, DEMO_H, 0x05070d, 0.38);
    frame(s, 4, 24, DEMO_W + 2, DEMO_H + 1, C.edge);
    const x = DEMO_W + 11, w = size.w - x - 5;
    const lines = wrap(LINES[m.id], Math.floor((w + 1) / 6));
    // the line sits beside the name when it fits on one row there, else above the bars
    for (let i = 0; i < lines.length; i++) text(s, lines[i], x, (lines.length > 1 ? 4 : 10) + i * 9, C.text);
    barRows(s, m, x, 27, w);
    footer(s, font, m, x, 76, w);
  }
}
