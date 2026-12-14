// Where every HUD element and every touch control sits (package G5), for the three layouts of
// ARCHITECTURE 7.2 and BIBLE 13. One function places both, so they never overlap:
//   hudLayout(L, { touch }) -> { touch: bool, ui: { name: rect in UI px }, tl: touch layout in css px | null,
//     clear: UI rect of the world part the touch HUD leaves free | null, slim: slim heads (portrait) }
// L is engine/ui computeLayout's result. `tl` has the fields engine/input createTouchControls reads
// (attack, abilities, items, buttons, minimap, cancel, stickZone, aimRadius, stickRadius).
//
// Desktop (mouse): BIBLE 13. Score, clock and dial top centre; allies top left; enemies top right with
// the kill feed under them; banners under the score; hero panel bottom centre with the items and gold
// panel to its right; minimap bottom right.
// Touch, portrait (390 x 844; R4 P4E fix, at most 30% of the height): minimap top left, score,
// enemy heads over ally heads, pause top right, the feed under them; the hero strip with recall, Hold
// Fast and shop at its right end sits on the item row; attack and Q W E R at the bottom; the move stick
// in the left half.
// Touch, landscape (844 x 390) and touch desktops: buttons in a row top left with the hero panel and
// allies under them; minimap top right with enemies to its left and the feed under them; score
// between buttons and enemies; controls bottom right.

export const HEAD = { w: 18, h: 24, gap: 2 }; // one ally or enemy slot: 18 px head, HP bar, mana strip
// Portrait phones (Mobile package): slim heads, the 16 px head and a 3 px HP bar, 1 px apart.
export const SLIM = { w: 16, h: 19, gap: 1 };
const slimW = (n) => n * (SLIM.w + SLIM.gap) - SLIM.gap;
export const TOAST_H = 13; // R6 P6F: the toast row (refused casts, the tower warning) in the HUD band
export const SLOT = 18; // ability and item slot (16 px icon in a 1 px frame)
export const MAX_ALLIES = 4, MAX_ENEMIES = 5;
const headsW = (n) => n * (HEAD.w + HEAD.gap) - HEAD.gap;

export const SIZES = {
  score: { w: 100, h: 30 },
  feed: { w: 104, lines: 4, lineH: 15 }, // R4 P4E: 12 px heads (14 px with the box) a line
  banner: { w: 160, h: 20 },
  hero: { w: 148, h: 58 }, // desktop hero panel
  items: { w: 66, h: 58 }, // desktop items and gold
  strip: { h: 26 }, // touch hero strip
};

// css rect -> UI rect, rounded outward so a drawn control is never smaller than its hit rect.
export function toUiRect(L, c) {
  const [x, y] = L.toUi(c.x, c.y), [x2, y2] = L.toUi(c.x + c.w, c.y + c.h);
  const X = Math.floor(x + 1e-6), Y = Math.floor(y + 1e-6);
  return { x: X, y: Y, w: Math.ceil(x2 - 1e-6) - X, h: Math.ceil(y2 - 1e-6) - Y };
}
// UI rect -> css rect.
export function toCssRect(L, r) { const [x, y] = L.toCss(r.x, r.y), [x2, y2] = L.toCss(r.x + r.w, r.y + r.h); return { x, y, w: x2 - x, h: y2 - y }; }
const portraitName = (L) => L.name === 'portrait-phone';
const R = (x, y, w, h) => ({ x: Math.round(x), y: Math.round(y), w: Math.round(w), h: Math.round(h) });
const bottomOf = (r) => r.y + r.h, rightOf = (r) => r.x + r.w;
export const isTouchLayout = (L, touch) => (touch === undefined ? L.name !== 'desktop' : !!touch);

// Touch controls in css px, anchored to the safe area edges.
// Landscape (CR-game R1 13): the six items are a 3 x 2 block in the right margin, under the minimap
// and over the ability arc, so no control crosses the middle of the world view. Portrait keeps the
// item row over the abilities at the bottom.
function touchControls(L) {
  if (L.name === 'portrait-phone') return portraitControls(L);
  const s = L.cssSafe, m = 8, G = 8, portrait = false;
  const T = 72, A = 56, I = 44, B = 44, IG = 6;
  const right = s.x + s.w - m, bottom = s.y + s.h - m;
  const attack = { id: 'attack', x: right - T, y: bottom - T, w: T, h: T };
  const Q = { x: attack.x - G - A, y: bottom - A };
  const Rr = { x: Q.x - G - A, y: bottom - A };
  const W = { x: Q.x + 4, y: Q.y - G - A };
  const E = { x: attack.x + (T - A) / 2, y: attack.y - G - A };
  const pos = { Q, W, E, R: Rr };
  const abilities = ['Q', 'W', 'E', 'R'].map((slot) => ({ id: slot, slot, x: pos[slot].x, y: pos[slot].y, w: A, h: A }));
  const top = Math.min(W.y, E.y);
  const items = [];
  let mm = L.name === 'desktop' ? 160 : L.name === 'landscape-phone' ? 120 : 104;
  if (portrait) {
    const rowW = 6 * I + 5 * IG;
    for (let i = 0; i < 6; i++) items.push({ id: 'item' + (i + 1), slot: i + 1, x: right - rowW + i * (I + IG), y: top - G - I, w: I, h: I });
  } else {
    // 3 x 2 block, right-aligned; the minimap shrinks so the block fits above E. Phone controls fix
    // (2026-12-14, F5): on short screens (320 to 342 css tall) a 96 css floor pushed the block down onto W
    // and E; the minimap now gives way down to 56 css (still a 44 css target) and the block never covers them.
    const bw = 3 * I + 2 * IG, bh = 2 * I + IG;
    mm = Math.max(56, Math.min(mm, top - G - bh - G - (s.y + m)));
    const by = Math.max(s.y + m + mm + G, top - G - bh);
    for (let i = 0; i < 6; i++) items.push({ id: 'item' + (i + 1), slot: i + 1, x: right - bw + (i % 3) * (I + IG), y: by + Math.floor(i / 3) * (I + IG), w: I, h: I });
  }
  const minimap = portrait ? { id: 'minimap', x: s.x + m, y: s.y + m, w: mm, h: mm } : { id: 'minimap', x: right - mm, y: s.y + m, w: mm, h: mm };
  // Recall (desktop B) is the fourth button of the row (phone controls fix, 2026-12-14: phones had none).
  const buttons = [['holdFast', 'holdFast'], ['shop', 'shop'], ['pause', 'pause'], ['recall', 'recall']].map(([id, cmd], i) => (portrait
    ? { id, cmd, x: right - B, y: s.y + m + i * (B + G), w: B, h: B }
    : { id, cmd, x: s.x + m + i * (B + G), y: s.y + m, w: B, h: B }));
  return { name: L.name, attack, abilities, items, buttons, minimap, aimRadius: 80, stickRadius: 48 };
}

// Portrait phones (Mobile package; R4 P4E fix: at most 30% of the height). The HUD covers two bands
// only. Top band: the minimap at the left, the score, the enemy and ally heads in two short rows at
// the right and pause in the corner. Bottom band: the hero strip with Hold Fast and shop at its right
// end, the item row (tall screens) and one row of Q W E R and attack at the bottom edge. Sizes shrink
// with the width but never under 44 css px. Short screens (under 700 css px) fold the items behind a
// bag at the left of the ability row.
export const TOP_ROWS = 2 + 2 * SLIM.h + 1; // UI px of the top band: margin, ally row, 1 px, enemy row
function portraitControls(L) {
  const s = L.cssSafe, m = 8, G = 6, I = 44, B = 44, IG = 4;
  const right = s.x + s.w - m, bottom = s.y + s.h - m;
  const folded = s.h < 700;
  const avail = s.w - 2 * m - (folded ? B + G : 0);
  const A = Math.max(44, Math.min(56, Math.floor((avail - 8 - 4 * G) / 5)));
  const T = A + (s.h < 600 ? 0 : 8); // the attack button is taller than Q W E R where there is room
  const attack = { id: 'attack', x: right - T, y: bottom - T, w: T, h: T };
  const ay = bottom - T + (T - A) / 2;
  const abilities = ['Q', 'W', 'E', 'R'].map((slot, i) => ({ id: slot, slot, x: attack.x - (4 - i) * (A + G), y: ay, w: A, h: A }));
  const bag = folded ? { id: 'bag', cmd: 'bag', x: abilities[0].x - G - B, y: bottom - T + (T - B) / 2, w: B, h: B } : null;
  const rowW = 6 * I + 5 * IG;
  const items = [];
  for (let i = 0; i < 6; i++) items.push({ id: 'item' + (i + 1), slot: i + 1, x: right - rowW + i * (I + IG), y: attack.y - G - I, w: I, h: I });
  // The minimap fills the top band's height (at most a fifth of the width, so the score fits).
  const [, bandB] = L.toCss(0, L.safe.y + TOP_ROWS);
  const mm = Math.max(56, Math.min(Math.floor(bandB - (s.y + m)), Math.floor(s.w * 0.2))); // 320 px: 64
  const minimap = { id: 'minimap', x: s.x + m, y: s.y + m, w: mm, h: mm };
  // Pause in the top right corner; recall (phone controls fix, 2026-12-14), Hold Fast and shop are placed
  // by buildLayout on the hero strip row (track H, 2026-12-14: recall moved there from under the top band).
  const buttons = [['holdFast', 'holdFast'], ['shop', 'shop'], ['pause', 'pause'], ['recall', 'recall']].map(([id, cmd]) => ({ id, cmd, x: right - B, y: s.y + m, w: B, h: B }));
  return { name: L.name, attack, abilities, items, buttons, minimap, bag, itemsFolded: folded, itemsOpen: false, aimRadius: 80, stickRadius: 48 };
}

// Layouts are built once per layout object and options, and reused every frame (CR-perf R1 10a).
const cache = new WeakMap();
export function hudLayout(L, opts = {}) {
  const touch = isTouchLayout(L, opts.touch);
  const nA = opts.allies ?? MAX_ALLIES, nE = opts.enemies ?? MAX_ENEMIES;
  let list = cache.get(L);
  if (!list) { list = []; cache.set(L, list); }
  for (let i = 0; i < list.length; i++) { const e = list[i]; if (e.touch === touch && e.nA === nA && e.nE === nE) return e.out; }
  const out = buildLayout(L, touch, nA, nE);
  list.push({ touch, nA, nE, out });
  if (list.length > 8) list.shift();
  return out;
}

function buildLayout(L, touch, nA, nE) {
  const s = L.safe, m = 2, ui = {};
  const S = SIZES;
  const feedH = S.feed.lines * S.feed.lineH;
  if (!touch) {
    ui.score = R(s.x + (s.w - S.score.w) / 2, s.y + m, S.score.w, S.score.h);
    ui.allies = R(s.x + m, s.y + m, headsW(nA), HEAD.h);
    ui.enemies = R(s.x + s.w - m - headsW(nE), s.y + m, headsW(nE), HEAD.h);
    ui.feed = R(s.x + s.w - m - S.feed.w, bottomOf(ui.enemies) + 4, S.feed.w, feedH);
    ui.banner = R(s.x + (s.w - S.banner.w) / 2, bottomOf(ui.score) + 6, S.banner.w, S.banner.h);
    const gw = S.hero.w + 2 + S.items.w;
    const mmSize = Math.min(64, L.uiLen(160)) + 8;
    ui.minimap = R(s.x + s.w - m - mmSize, s.y + s.h - m - mmSize, mmSize, mmSize);
    // Hero and item panels in the bottom centre, pushed left if the minimap would touch them.
    let hx = s.x + Math.floor((s.w - gw) / 2);
    hx = Math.max(s.x + m, Math.min(hx, ui.minimap.x - 2 - gw));
    ui.hero = R(hx, s.y + s.h - m - S.hero.h, S.hero.w, S.hero.h);
    ui.items = R(rightOf(ui.hero) + 2, ui.hero.y, S.items.w, S.items.h);
    // R6 P6F (problem 7): the toast row (refused casts, the tower warning) is part of the HUD band, on
    // top of the hero and item panels.
    ui.toast = R(ui.hero.x, ui.hero.y - 2 - TOAST_H, rightOf(ui.items) - ui.hero.x, TOAST_H);
    return { touch, ui, tl: null, clear: null, slim: false };
  }
  const tl = touchControls(L);
  const U = (c) => toUiRect(L, c);
  const portrait = L.name === 'portrait-phone';
  // the top-left row (landscape) and the right column of the first version hold Hold Fast, shop and pause;
  // portrait places recall on the hero strip row (it is not part of the top band)
  const btns = (portraitName(L) ? tl.buttons.slice(0, 3) : tl.buttons).map(U), mm = U(tl.minimap), itemsRow = tl.items.map(U);
  const btnBox = { x: Math.min(...btns.map((b) => b.x)), y: Math.min(...btns.map((b) => b.y)), w: 0, h: 0 };
  btnBox.w = Math.max(...btns.map(rightOf)) - btnBox.x; btnBox.h = Math.max(...btns.map(bottomOf)) - btnBox.y;
  const itemsTop = tl.itemsFolded ? Math.min(...[tl.attack, ...tl.abilities].map((c) => U(c).y)) : Math.min(...itemsRow.map((r) => r.y));
  let cancelUi, clear;
  if (portrait) {
    // Top band (R4 P4E fix): minimap, score, heads in two rows (enemies over allies), pause. Bottom
    // band: the hero strip with Hold Fast and shop at its right end, then the items and the abilities.
    const pause = btns[2], topY = s.y + m;
    const aw = slimW(nA), ew = slimW(nE), hw = Math.max(aw, ew);
    const gapL = rightOf(mm) + 2, gapR = pause.x - 2;
    let sw = Math.min(S.score.w, gapR - gapL - hw - 4), twoRows = sw >= 40;
    let topBottom;
    if (twoRows) {
      const hx = gapR - hw;
      ui.enemies = R(hx + hw - ew, topY, ew, SLIM.h); // the enemies on top, level with pause
      ui.allies = R(hx + hw - aw, topY + SLIM.h + 1, aw, SLIM.h);
      ui.score = R(gapL + Math.max(0, (hx - 2 - gapL - sw) >> 1), topY, sw, S.score.h);
      topBottom = Math.max(bottomOf(ui.allies), bottomOf(mm), bottomOf(ui.score), bottomOf(pause));
    } else {
      // Too narrow for both (a 5 v 5 on a 320 px phone): the heads go in one row under the top band.
      sw = Math.max(0, Math.min(S.score.w, gapR - gapL - 4));
      ui.score = R(gapL + ((gapR - gapL - sw) >> 1), topY, sw, S.score.h);
      const y = Math.max(bottomOf(mm), bottomOf(ui.score), bottomOf(pause)) + 2;
      ui.allies = R(s.x + m, y, aw, SLIM.h);
      const ex = Math.max(rightOf(ui.allies) + 4, s.x + s.w - m - ew);
      ui.enemies = ex + ew <= s.x + s.w - m ? R(ex, y, ew, SLIM.h) : R(s.x + s.w - m - ew, bottomOf(ui.allies) + 1, ew, SLIM.h);
      topBottom = Math.max(bottomOf(ui.allies), bottomOf(ui.enemies));
    }
    const fw = Math.min(S.feed.w, s.w - 2 * m);
    ui.feed = R(s.x + s.w - m - fw, topBottom + 4, fw, feedH);
    const bw = Math.min(S.banner.w, s.w - 2 * m);
    // The banner goes under the kill feed (both show over the world for a few seconds).
    ui.banner = R(s.x + (s.w - bw) / 2, bottomOf(ui.feed) + 6, bw, S.banner.h);
    const sh = L.uiLen(44); // slim: the shortest a touch target may be
    // Recall, Hold Fast and shop sit at the right end of the hero strip row (css px, 6 px apart). Track H
    // (2026-12-14): recall joined this row; under the top band it added a third band of 44 css rows and
    // the HUD covered 32.5 to 37% of the height (limit 30%).
    const [, hyCss] = L.toCss(0, itemsTop - 3 - sh);
    const hb = tl.buttons, bx = L.cssSafe.x + L.cssSafe.w - 8;
    hb[1].x = bx - hb[1].w; hb[0].x = hb[1].x - 6 - hb[0].w; hb[3].x = hb[0].x - 6 - hb[3].w;
    hb[0].y = hb[1].y = hb[3].y = Math.ceil(hyCss);
    const rcl = U(hb[3]);
    ui.hero = R(s.x + m, itemsTop - 3 - sh, rcl.x - 3 - (s.x + m), sh);
    const cw = L.uiLen(96), ch = L.uiLen(48);
    cancelUi = R(s.x + (s.w - cw) / 2, bottomOf(ui.banner) + 6, cw, ch);
    // R6 P6F: the toast row sits on the hero strip, inside the bottom band; the clear world ends above it.
    ui.toast = R(s.x + m, ui.hero.y - 2 - TOAST_H, s.w - 2 * m, TOAST_H);
    clear = R(s.x, topBottom + 2, s.w, ui.toast.y - 2 - topBottom - 2);
    if (tl.itemsFolded) { // the open item row sits on the hero strip
      const [, sy] = L.toCss(0, ui.hero.y);
      for (const it of tl.items) it.y = sy - 6 - it.h;
    }
  } else {
    ui.enemies = R(mm.x - 4 - headsW(nE), s.y + m, headsW(nE), HEAD.h);
    const gapL = rightOf(btnBox), gapR = ui.enemies.x;
    const sw = Math.min(S.score.w, gapR - gapL - 4);
    ui.score = R(gapL + (gapR - gapL - sw) / 2, s.y + m, sw, S.score.h);
    // The hero panel sits under the buttons and the score, so it may be wider than the button row.
    ui.hero = R(btnBox.x, Math.max(bottomOf(btnBox), bottomOf(ui.score)) + 4, 124, S.strip.h);
    ui.allies = R(btnBox.x, bottomOf(ui.hero) + 4, headsW(nA), HEAD.h);
    const itemsLeft = Math.min(...itemsRow.map((r) => r.x));
    ui.feed = R(ui.enemies.x, bottomOf(ui.enemies) + 4, Math.min(S.feed.w, Math.min(mm.x, itemsLeft) - 4 - ui.enemies.x), feedH);
    const cw = L.uiLen(96), ch = L.uiLen(48);
    const cl = rightOf(ui.hero) + 4, cr = ui.feed.x - 4;
    // R6 P6F: the toast row continues the hero panel's row to the right, up to the feed (HUD band).
    ui.toast = R(cl, ui.hero.y + ((ui.hero.h - TOAST_H) >> 1), Math.max(40, Math.min(180, cr - cl)), TOAST_H);
    cancelUi = R(cl + Math.max(0, (cr - cl - cw) / 2), Math.max(bottomOf(ui.score), bottomOf(ui.toast)) + 4, cw, ch);
    // Banner: the free band left of the item row, under the allies.
    const bw = Math.min(S.banner.w, Math.max(...itemsRow.map((r) => r.x)) - s.x);
    const left = Math.min(...itemsRow.map((r) => r.x));
    ui.banner = R(s.x + m + Math.max(0, (left - s.x - m - 4 - bw) / 2), Math.max(bottomOf(ui.allies), bottomOf(cancelUi)) + 6, Math.min(bw, left - s.x - m - 4), S.banner.h);
    // The clear part of the world (Mobile package): right of the hero panel, left of the right column,
    // under the score.
    const ctl = [...itemsRow, ...tl.abilities.map(U), U(tl.attack), mm];
    const cx0 = Math.max(rightOf(ui.hero), rightOf(ui.allies), rightOf(btnBox)) + 2, cx1 = Math.min(...ctl.map((r) => r.x)) - 2;
    const cy0 = Math.max(bottomOf(ui.score), bottomOf(ui.enemies), bottomOf(ui.toast)) + 2;
    clear = R(cx0, cy0, Math.max(0, cx1 - cx0), s.y + s.h - cy0);
  }
  ui.minimap = mm;
  // Touch controls as UI rects too (for overlap checks and drawing).
  tl.cancel = { id: 'cancel', ...toCssRect(L, cancelUi) };
  const zoneTop = portrait ? clear.y : bottomOf(ui.allies);
  const [, zy] = L.toCss(0, zoneTop + 4);
  const [, zb] = portrait ? L.toCss(0, bottomOf(clear)) : [0, L.cssSafe.y + L.cssSafe.h];
  tl.stickZone = { id: 'stick', x: L.cssSafe.x, y: zy, w: Math.floor(L.cssSafe.w / 2), h: zb - zy };
  ui.cancel = cancelUi;
  tl.levels = placeLevels(L, tl, ui, clear);
  // clear: the part of the world view no HUD block covers (UI px), for the camera focus; slim: slim heads.
  return { touch, ui, tl, clear, slim: portrait };
}

// Level-up buttons (phone controls fix, 2026-12-14: the + of the desktop ability icons was never drawn on
// phones). One 44 css px button per ability, shown while that ability can take a free skill point. Each sits
// as near its ability as it can without covering any touch control or HUD block (hero strip, heads, score,
// toast row): above the ability where that is free, else beside the ability arc (landscape), else above the
// bottom HUD band (portrait, where the item row and the hero strip fill the row above the abilities). The four
// are placed together, so any set of them is free of each other. Search: every spot on a 4 css px grid round
// the ability, cost = distance to the ability centre (more in the move stick's half), for each order of the
// four abilities; the order with the lowest total wins.
export const LEVEL_SIZE = 44;
function placeLevels(L, tl, ui, clear) {
  const S = L.cssSafe, C = LEVEL_SIZE, gap = 4, clr = 3;
  const css = (r) => toCssRect(L, r);
  const obst = [tl.attack, ...tl.abilities, ...tl.items, ...tl.buttons, tl.minimap];
  if (tl.bag) obst.push(tl.bag);
  for (const k of ['hero', 'allies', 'enemies', 'score', 'toast', 'feed']) if (ui[k] && ui[k].w) obst.push(css(ui[k]));
  const free = (x, y, list) => {
    for (const o of list) if (x < o.x + o.w + clr && o.x < x + C + clr && y < o.y + o.h + clr && o.y < y + C + clr) return false;
    return true;
  };
  // The tidy places first. Portrait: a row right above the bottom HUD band, each + over its own ability.
  // Landscape: a column just left of the ability arc, from the bottom edge up, the lowest ability lowest.
  const tidy = [];
  if (L.name === 'portrait-phone') {
    const band = Math.min(...obst.filter((o) => o.y > S.y + S.h / 2).map((o) => o.y));
    for (const a of tl.abilities) tidy.push({ x: Math.round(a.x + (a.w - C) / 2), y: Math.floor(band - gap - C), w: C, h: C });
  } else {
    const left = Math.min(...[tl.attack, ...tl.abilities].map((o) => o.x));
    const bottom = S.y + S.h - 8;
    // where the camera keeps the player's hero (the middle of the clear world part, hudLayout `clear`)
    const heroX = clear ? L.toCss(clear.x + clear.w / 2, 0)[0] : S.x + S.w / 2;
    if (left - 8 - C >= heroX + 40) {
      const order = tl.abilities.map((a, k) => k).sort((p, q) => {
        const A = tl.abilities[p], B = tl.abilities[q];
        return (B.y + B.h / 2) - (A.y + A.h / 2) || A.x - B.x;
      });
      order.forEach((k, n) => { tidy[k] = { x: Math.floor(left - 8 - C), y: Math.floor(bottom - C - n * (C + gap)), w: C, h: C }; });
    } else {
      // narrow screens (568 x 320): the column would stand on the hero; a row along the bottom edge instead,
      // in the abilities' left-to-right order
      const order = tl.abilities.map((a, k) => k).sort((p, q) => tl.abilities[p].x - tl.abilities[q].x || tl.abilities[q].y - tl.abilities[p].y);
      const n = order.length;
      order.forEach((k, j) => { tidy[k] = { x: Math.floor(left - 8 - (n - j) * (C + gap) + gap), y: Math.floor(bottom - C), w: C, h: C }; });
    }
  }
  const inside = (r) => r.x >= S.x && r.y >= S.y && r.x + r.w <= S.x + S.w && r.y + r.h <= S.y + S.h;
  if (tidy.length === tl.abilities.length && tidy.every((r, k) => inside(r) && free(r.x, r.y, obst) && free(r.x, r.y, tidy.filter((_, j) => j !== k)))) {
    return tl.abilities.map((a, k) => ({ id: 'level' + a.slot, slot: a.slot, ...tidy[k] }));
  }
  const stickX = S.x + S.w / 2;
  const cands = tl.abilities.map((a) => {
    const cx = a.x + a.w / 2, cy = a.y + a.h / 2, list = [];
    for (let y = Math.ceil(S.y + 2); y + C <= S.y + S.h - 2; y += 4) {
      for (let x = Math.ceil(S.x + 2); x + C <= S.x + S.w - 2; x += 4) {
        const dx = x + C / 2 - cx, dy = y + C / 2 - cy;
        if (Math.abs(dx) > 240 || Math.abs(dy) > 260) continue;
        if (!free(x, y, obst)) continue;
        let cost = Math.hypot(dx, dy);
        if (x + C / 2 < stickX) cost += 80; // the move stick's half of the screen
        if (dy > 0) cost += 20; // beside or above reads as the ability's, below less so
        list.push({ x, y, cost });
      }
    }
    list.sort((p, q) => p.cost - q.cost);
    return list.slice(0, 400);
  });
  const orders = [];
  const perm = (a, rest) => { if (!rest.length) { orders.push(a); return; } for (let i = 0; i < rest.length; i++) perm([...a, rest[i]], rest.filter((_, j) => j !== i)); };
  perm([], [0, 1, 2, 3].slice(0, tl.abilities.length));
  let best = null, bestCost = Infinity;
  for (const ord of orders) {
    const placed = [], out = [];
    let total = 0, ok = true;
    for (const k of ord) {
      const c = cands[k].find((p) => free(p.x, p.y, placed));
      if (!c) { ok = false; break; }
      const r = { x: c.x, y: c.y, w: C, h: C };
      placed.push(r); out[k] = r; total += c.cost;
    }
    if (ok && total < bestCost) { bestCost = total; best = out; }
  }
  if (!best) return [];
  return tl.abilities.map((a, k) => ({ id: 'level' + a.slot, slot: a.slot, ...best[k] }));
}

// The touch layout for engine/input createTouchControls (R1 interfaces).
export function touchLayoutFor(L) { return hudLayout(L, { touch: true }).tl; }
