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
// Touch, portrait (390 x 844): minimap top left, allies under it; Hold Fast, shop and pause in a
// column top right, enemies and the feed under them; score between minimap and buttons; the hero
// strip sits on top of the item row; attack and Q W E R bottom right; the move stick in the left half.
// Touch, landscape (844 x 390) and touch desktops: buttons in a row top left with the hero panel and
// allies under them; minimap top right with enemies to its left and the feed under them; score
// between buttons and enemies; controls bottom right.

export const HEAD = { w: 18, h: 24, gap: 2 }; // one ally or enemy slot: 18 px head, HP bar, mana strip
// Portrait phones (Mobile package): slim heads, the 16 px head and a 3 px HP bar, 1 px apart.
export const SLIM = { w: 16, h: 19, gap: 1 };
const slimW = (n) => n * (SLIM.w + SLIM.gap) - SLIM.gap;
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
    // 3 x 2 block, right-aligned; the minimap shrinks (to 96 css at least) so the block fits above E.
    const bw = 3 * I + 2 * IG, bh = 2 * I + IG;
    mm = Math.max(96, Math.min(mm, top - G - bh - G - (s.y + m)));
    const by = Math.max(s.y + m + mm + G, top - G - bh);
    for (let i = 0; i < 6; i++) items.push({ id: 'item' + (i + 1), slot: i + 1, x: right - bw + (i % 3) * (I + IG), y: by + Math.floor(i / 3) * (I + IG), w: I, h: I });
  }
  const minimap = portrait ? { id: 'minimap', x: s.x + m, y: s.y + m, w: mm, h: mm } : { id: 'minimap', x: right - mm, y: s.y + m, w: mm, h: mm };
  const buttons = [['holdFast', 'holdFast'], ['shop', 'shop'], ['pause', 'pause']].map(([id, cmd], i) => (portrait
    ? { id, cmd, x: right - B, y: s.y + m + i * (B + G), w: B, h: B }
    : { id, cmd, x: s.x + m + i * (B + G), y: s.y + m, w: B, h: B }));
  return { name: L.name, attack, abilities, items, buttons, minimap, aimRadius: 80, stickRadius: 48 };
}

// Portrait phones (Mobile package): one row of Q W E R and attack at the bottom edge, the six items in
// one compact row over it, the minimap top left and Hold Fast, shop and pause in a column top right.
// Sizes shrink with the width but never under 44 css px.
function portraitControls(L) {
  const s = L.cssSafe, m = 8, G = 6, I = 44, B = 44, IG = 4;
  const right = s.x + s.w - m, bottom = s.y + s.h - m;
  // Short screens (under 700 css px of safe height) fold the items behind a bag button at the left of
  // the ability row; the row opens over the hero strip. (R4 P4E: 700, so 360x640 also folds and the
  // phone HUD covers at most 30% of the screen.)
  const folded = s.h < 700;
  const avail = s.w - 2 * m - (folded ? B + G : 0);
  const A = Math.max(44, Math.min(56, Math.floor((avail - 8 - 4 * G) / 5))), T = A + 8;
  const attack = { id: 'attack', x: right - T, y: bottom - T, w: T, h: T };
  const ay = bottom - T + (T - A) / 2;
  const abilities = ['Q', 'W', 'E', 'R'].map((slot, i) => ({ id: slot, slot, x: attack.x - (4 - i) * (A + G), y: ay, w: A, h: A }));
  const bag = folded ? { id: 'bag', cmd: 'bag', x: abilities[0].x - G - B, y: bottom - T + (T - B) / 2, w: B, h: B } : null;
  const rowW = 6 * I + 5 * IG;
  const items = [];
  for (let i = 0; i < 6; i++) items.push({ id: 'item' + (i + 1), slot: i + 1, x: right - rowW + i * (I + IG), y: attack.y - G - I, w: I, h: I });
  const mm = Math.max(72, Math.min(96, Math.floor(avail * 0.25)));
  const minimap = { id: 'minimap', x: s.x + m, y: s.y + m, w: mm, h: mm };
  const buttons = [['holdFast', 'holdFast'], ['shop', 'shop'], ['pause', 'pause']].map(([id, cmd], i) => ({ id, cmd, x: right - B, y: s.y + m + i * (B + G), w: B, h: B }));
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
    return { touch, ui, tl: null, clear: null, slim: false };
  }
  const tl = touchControls(L);
  const U = (c) => toUiRect(L, c);
  const portrait = L.name === 'portrait-phone';
  const btns = tl.buttons.map(U), mm = U(tl.minimap), itemsRow = tl.items.map(U);
  const btnBox = { x: Math.min(...btns.map((b) => b.x)), y: Math.min(...btns.map((b) => b.y)), w: 0, h: 0 };
  btnBox.w = Math.max(...btns.map(rightOf)) - btnBox.x; btnBox.h = Math.max(...btns.map(bottomOf)) - btnBox.y;
  const itemsTop = tl.itemsFolded ? Math.min(...[tl.attack, ...tl.abilities].map((c) => U(c).y)) : Math.min(...itemsRow.map((r) => r.y));
  let cancelUi, clear;
  if (portrait) {
    // Top bar (Mobile package): minimap top left with the slim ally heads under it; between the
    // minimap and the button column the score, then the slim enemy heads under it. The hero strip
    // (44 css px tall, a tap levels up) sits on the item row. The world between them stays clear.
    const gapL = rightOf(mm), gapR = btnBox.x;
    const sw = Math.max(0, Math.min(S.score.w, gapR - gapL - 4));
    ui.score = R(gapL + (gapR - gapL - sw) / 2, s.y + m, sw, S.score.h);
    const ew = slimW(nE);
    ui.enemies = R(Math.max(gapL + 1, Math.floor((gapL + gapR - ew) / 2)), bottomOf(ui.score) + 3, Math.min(ew, gapR - gapL - 2), SLIM.h);
    const aw = slimW(nA), under = mm.x + aw > ui.enemies.x ? bottomOf(ui.enemies) : 0; // below the enemies where they meet
    ui.allies = R(mm.x, Math.max(bottomOf(mm), under) + 3, aw, SLIM.h);
    const fl = Math.max(gapL, rightOf(ui.allies)) + 4, fr = gapR - 4;
    ui.feed = R(Math.max(fl, fr - S.feed.w), bottomOf(ui.enemies) + 4, Math.max(0, Math.min(S.feed.w, fr - fl)), feedH);
    const topBottom = Math.max(bottomOf(ui.allies), bottomOf(ui.enemies), bottomOf(btnBox), bottomOf(mm));
    const bw = Math.min(S.banner.w, s.w - 2 * m);
    // The banner goes under the kill feed (both show over the world for a few seconds).
    ui.banner = R(s.x + (s.w - bw) / 2, Math.max(topBottom, ui.feed.h ? bottomOf(ui.feed) : 0) + 6, bw, S.banner.h);
    const sh = L.uiLen(44); // slim: the shortest a touch target may be
    ui.hero = R(s.x + m, itemsTop - 3 - sh, s.w - 2 * m, sh);
    const cw = L.uiLen(96), ch = L.uiLen(48);
    cancelUi = R(s.x + (s.w - cw) / 2, bottomOf(ui.banner) + 6, cw, ch);
    clear = R(s.x, topBottom + 2, s.w, ui.hero.y - 2 - topBottom - 2);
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
    cancelUi = R(cl + Math.max(0, (cr - cl - cw) / 2), bottomOf(ui.score) + 4, cw, ch);
    // Banner: the free band left of the item row, under the allies.
    const bw = Math.min(S.banner.w, Math.max(...itemsRow.map((r) => r.x)) - s.x);
    const left = Math.min(...itemsRow.map((r) => r.x));
    ui.banner = R(s.x + m + Math.max(0, (left - s.x - m - 4 - bw) / 2), Math.max(bottomOf(ui.allies), bottomOf(cancelUi)) + 6, Math.min(bw, left - s.x - m - 4), S.banner.h);
    // The clear part of the world (Mobile package): right of the hero panel, left of the right column,
    // under the score.
    const ctl = [...itemsRow, ...tl.abilities.map(U), U(tl.attack), mm];
    const cx0 = Math.max(rightOf(ui.hero), rightOf(ui.allies), rightOf(btnBox)) + 2, cx1 = Math.min(...ctl.map((r) => r.x)) - 2;
    const cy0 = Math.max(bottomOf(ui.score), bottomOf(ui.enemies)) + 2;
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
  // clear: the part of the world view no HUD block covers (UI px), for the camera focus; slim: slim heads.
  return { touch, ui, tl, clear, slim: portrait };
}

// The touch layout for engine/input createTouchControls (R1 interfaces).
export function touchLayoutFor(L) { return hudLayout(L, { touch: true }).tl; }
