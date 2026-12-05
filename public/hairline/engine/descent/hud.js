// HUD of the descent: scale ruler, log ladder, counters, reticle, trail speck, dimension lines, motes and the card.
// Pure. Returns ShapeRecords in screen space. Numbers come from scale.js only.
//
// Every label is placed through one layout (hudLayout). It keeps a list of boxes, and a label that would touch
// another label, a mark or the hero is moved to its next allowed place or left out. The list is in
// frame.hud.boxes, and qa/hairline/descent.test.mjs checks it at 480 x 270 for every route.
//
// Round 6: the zoom has the screen. The text panels are up only at the start and the end of a play.
//   top left   two lines: the hop and the size of the carrier, then the counter. Drawn with opts.panel, which the
//              caller sets on the first and the last PANEL_TICKS (40) ticks of a play. (The sub title and the fact
//              are in frame.hud for a host that wants them; they are not drawn.)
//   top right  the scale ruler, one row: the length as a label, then the bar, which ends at x 468. With opts.panel.
//   right      the scale rail, 40 px wide, on every frame: no panel, its axis, ticks and labels one step dark
//              (SH.shellDark, about 60 percent), one bright marker (SH.visor) and the current length under it.
// The hero arrives at the lower left in the solid room, so nothing of the HUD is there.
// Records come from an arena (opts.arena) and the layout object can be reused (opts.layout): the play path makes
// no arrays and no records here.
import { SCREEN, SCALE, TIERS, fmtCount, fmtLength, fmtLabel, niceBar } from './scale.js';
import { SH } from './colors.js';
import { textInto, textWidth } from './font.js';
import { project, Arena, emis } from './project.js';
import { hash, HAIR, BALL } from './world.js';

// Ladder stops: the ruler numbers of the design (70 um, 10 um, 1 um, 100 nm, 5 nm) and the lattice.
export const LADDER = Object.freeze([
  { nm: 70000, label: '70 um', note: 'HAIR' },
  { nm: 10000, label: '10 um', note: '' },
  { nm: 1000, label: '1 um', note: '' },
  { nm: 100, label: '100 nm', note: '' },
  { nm: 5, label: '5 nm', note: '' },
]);
const LADDER_ID = ['ladder.0', 'ladder.1', 'ladder.2', 'ladder.3', 'ladder.4'];
const LADDER_W = LADDER.map((l) => textWidth(l.label));
// Label tables (scale.js fmtLabel): a label is made once for each rounded value.
const YOU = new Map(), NEXT = new Map(), COUNT = new Map(), BAR = { nm: 0, px: 0 };
// How many label strings the HUD tables hold (tests).
export function hudCacheSize() { let n = YOU.size + NEXT.size; for (const m of COUNT.values()) n += m.size; return n; }
function countLabel(hop, across) {
  let m = COUNT.get(hop.id); if (!m) { m = new Map(); COUNT.set(hop.id, m); }
  const c = fmtCount(across);
  let str = m.get(c); if (str === undefined) { str = c + ' ' + hop.counter.noun; m.set(c, str); }
  return str;
}

// Round 6: one scale rail, 40 px wide (x 436 to 476). The axis is at x 466, the labels end 5 px left of it and the
// marker is on its right. It has no panel and its marks are the dim shell tones ("60 percent strength"); the one
// bright thing on it is the marker. The title panel and the ruler bar show only on the first and the last
// PANEL_TICKS ticks of a descent (opts.panel).
const LX = { top: 40, bottom: 168, x: 466 };     // rail y range and the x of its axis
export const PANEL_TICKS = 40;
export const HUD = Object.freeze({ title: { x: 6, y: 6, lines: 2 }, ruler: { right: 474, y: 6, h: 16 }, ladder: { x: 436, w: 40, y: LX.top - 8, h: LX.bottom - LX.top + 26 } });
export const logPos = (nm) => {
  const a = Math.log10(LADDER[0].nm), b = Math.log10(LADDER[LADDER.length - 1].nm);
  return Math.max(0, Math.min(1, (a - Math.log10(nm)) / (a - b)));
};
// The ladder marker shows the real length of 100 px of the screen. y of the marker for a scale s (nm per px).
export const LADDER_PX = 100;
export const ladderY = (s) => Math.round(LX.top + logPos(LADDER_PX * s) * (LX.bottom - LX.top));

// ---------------------------------------------------------------- layout
const hit = (a, b, pad = 0) => a.x < b.x + b.w + pad && b.x < a.x + a.w + pad && a.y < b.y + b.h + pad && b.y < a.y + a.h + pad;
const inScreen = (b) => b.x >= 0 && b.y >= 0 && b.x + b.w <= SCREEN.w && b.y + b.h <= SCREEN.h;
const TB = { x: 0, y: 0, w: 0, h: 0 }, NO_OPTS = Object.freeze({});

export class Layout {
  constructor(pooled = false) { this.pooled = pooled; this.shapes = []; this.boxes = []; this.pool = []; this.arena = null; this.ladder = { y: 0, nm: 0, px: LADDER_PX }; }
  begin(arena, out) { this.arena = arena; this.shapes = out; this.boxes.length = 0; return this; }
  rect(x, y, w, h, color, em = null) { this.shapes.push(this.arena.rect(x, y, w, h, color, 0, em)); }
  box(id, kind, x, y, w, h, on = null, nm = undefined, px = undefined, text = undefined) {
    const n = this.boxes.length;
    let b = this.pooled ? this.pool[n] : null;
    if (!b) { b = {}; if (this.pooled) this.pool[n] = b; }
    b.id = id; b.kind = kind; b.x = x; b.y = y; b.w = w; b.h = h; b.on = on; b.nm = nm; b.px = px; b.text = text;
    this.boxes.push(b);
    return b;
  }
  // Is this place free? A label may not touch a label, a mark, the hero or a panel.
  free(b, pad = 1) {
    if (!inScreen(b)) return false;
    for (let i = 0; i < this.boxes.length; i++) if (hit(b, this.boxes[i], pad)) return false;
    return true;
  }
  panel(id, x, y, w, h) { this.rect(x, y, w, h, SH.panel); return this.box(id, 'panel', x, y, w, h); }
  // A text that belongs to a panel: no test, the panel was placed first.
  text(id, str, x, y, color, sc = 1, on = null) {
    textInto(this.arena, this.shapes, str, x, y, color, sc);
    return this.box(id, 'text', x, y, textWidth(str, sc), 5 * sc, on, undefined, undefined, str);
  }
  // A free label on a 2 px panel at (x, y), if that place is free. Returns the box or null.
  labelAt(id, pid, str, x, y, color) {
    const w = textWidth(str);
    TB.x = Math.round(x) - 2; TB.y = Math.round(y) - 2; TB.w = w + 4; TB.h = 9;
    if (!this.free(TB, 1)) return null;
    this.panel(pid, TB.x, TB.y, TB.w, TB.h);
    return this.text(id, str, TB.x + 2, TB.y + 2, color, 1, pid);
  }
}
const FRESH = new Arena(false);

// hudLayout(hop, hopIdx, st, opts) -> { shapes, boxes, ladder }
// opts: { priorHops, skipHint, heroBox, cardBox, cam, arena, out, layout }
export function hudLayout(hop, hopIdx, st, opts = {}) {
  const L = (opts.layout || new Layout()).begin(opts.arena || FRESH, opts.out || []);
  const s = st.s, card = opts.cardBox;
  // 0. Reserved places: the hero and the tier card (the card is drawn by the caller, above the HUD).
  if (opts.heroBox) { const h = opts.heroBox; L.box('hero', 'mark', Math.floor(h.x) - 1, h.y - 1, Math.ceil(h.w) + 2, h.h + 4); }
  if (card) L.box('card', 'panel', card.x, card.y, card.w, card.h);

  // 1. Reticle: the screen of the next level, as corner brackets round its place. Drawn first, so panels cover it.
  //    It is hidden while the window opens (the window is that frame, in the world).
  const k = hop.s1 / s;
  let reticle = false, rx0 = 0, ry0 = 0, rx1 = 0, ry1 = 0;
  if (k < 0.96 && st.u < 0.97 && !(st.windowOpen > 0) && !st.post) {
    rx0 = st.ax - st.ax1 * k; rx1 = rx0 + SCREEN.w * k; ry0 = st.ay - st.ay1 * k; ry1 = ry0 + SCREEN.h * k;
    const len = Math.max(3, Math.min(10, Math.round(SCREEN.w * k / 6)));
    for (let c = 0; c < 4; c++) {
      const cx = c & 1 ? rx1 : rx0, cy = c & 2 ? ry1 : ry0, sx = c & 1 ? -1 : 1, sy = c & 2 ? -1 : 1;
      L.rect(Math.round(sx > 0 ? cx : cx - len), Math.round(sy > 0 ? cy : cy - 1), len, 1, SH.visor);
      L.rect(Math.round(sx > 0 ? cx : cx - 1), Math.round(sy > 0 ? cy : cy - len), 1, len, SH.visor);
    }
    reticle = true;
  }

  // 2. Title, carrier size and counter (top left): two lines. 3. Scale ruler (top right): the label is the real
  //    length of the bar. Both only while opts.panel is on (the first and last 40 ticks; default: on).
  if (opts.panel !== false) {
    const across = (SCREEN.w * s) / hop.counter.unitNm;
    const you = fmtLabel(YOU, 'YOU ', st.heroNm);
    const count = countLabel(hop, across);
    const tw = textWidth(hop.title), w = Math.max(tw + 8 + textWidth(you), textWidth(count));
    L.panel('title', 6, 6, w + 6, 18);
    L.text('title.0', hop.title, 9, 9, SH.signal, 1, 'title');
    L.text('you.0', you, 9 + tw + 8, 9, SH.visor, 1, 'title');
    L.text('title.1', count, 9, 17, SH.ui, 1, 'title');
    const bar = niceBar(s, 56, 160, BAR);
    const bw = Math.round(bar.px), label = fmtLength(bar.nm), lw = textWidth(label, 2);
    const R = HUD.ruler, bx = R.right - 6 - bw, pw = bw + lw + 18;
    L.panel('ruler', R.right - pw, R.y, pw, R.h);
    L.rect(bx, R.y + 7, bw, 2, SH.ui);
    L.rect(bx, R.y + 3, 1, 10, SH.ui);
    L.rect(bx + bw - 1, R.y + 3, 1, 10, SH.ui);
    L.box('ruler.bar', 'bar', bx, R.y + 3, bw, 10, 'ruler', bar.nm, bw);
    L.text('ruler.0', label, bx - 6 - lw, R.y + 3, SH.ui, 2, 'ruler');
  }
  // 4. The scale rail (right): 70 um down to 5 nm, log. Labels are on the left of the axis and the marker is on the
  //    right, so the marker never covers a label. Under it: the length of 100 px, as a number on a small panel.
  const lx = LX.x, G = HUD.ladder;
  L.box('ladder', 'panel', G.x, G.y, G.w, G.h);
  L.rect(lx, LX.top, 1, LX.bottom - LX.top + 1, SH.shellDark);
  for (let i = 0; i < LADDER.length; i++) {
    const st2 = LADDER[i];
    const y = Math.round(LX.top + logPos(st2.nm) * (LX.bottom - LX.top));
    L.rect(lx - 3, y, 4, 1, SH.shellDark);
    L.text(LADDER_ID[i], st2.label, lx - 5 - LADDER_W[i], y - 2, SH.shellDark, 1, 'ladder');
  }
  const my = ladderY(s);
  L.rect(lx + 2, my, 2, 1, SH.visor);
  L.rect(lx + 4, my - 1, 6, 3, SH.visor);
  L.box('ladder.mark', 'mark', lx + 2, my - 1, 8, 3, 'ladder', LADDER_PX * s);
  L.ladder.y = my; L.ladder.nm = LADDER_PX * s;
  const now = fmtLength(LADDER_PX * s), nw = textWidth(now);
  L.rect(G.x + G.w - nw - 5, LX.bottom + 7, nw + 4, 9, SH.panel);
  L.text('ladder.now', now, G.x + G.w - nw - 3, LX.bottom + 9, SH.shellMid, 1, 'ladder');
  // 5. Skip hint
  if (opts.skipHint) L.text('skip', 'SKIP', 446, 258, SH.shellMid);
  // 6. Trail: where you came from, as a speck far below. A dotted line links it to the hero.
  if (!hop.lead) trail(L, hop, hopIdx, st, opts);
  // 7. Reticle label: inside the frame at the lower left, else under it, beside it or over it. Left out when none is free.
  if (reticle) {
    const nl = fmtLabel(NEXT, 'NEXT ', SCREEN.w * hop.s1), nw = textWidth(nl), xm = (rx0 + rx1) / 2 - nw / 2;
    (rx1 - rx0 > nw + 12 && L.labelAt('next', 'next.panel', nl, rx0 + 5, ry1 - 10, SH.visor)) || L.labelAt('next', 'next.panel', nl, xm, ry1 + 4, SH.visor)
      || L.labelAt('next', 'next.panel', nl, rx1 + 4, ry1 - 6, SH.visor) || L.labelAt('next', 'next.panel', nl, rx0 - nw - 4, ry1 - 6, SH.visor) || L.labelAt('next', 'next.panel', nl, xm, ry0 - 9, SH.visor);
  }
  // 8. Dimension lines of the lead-in: the hair is 70 um, the wire is 25 um, and where the carrier is.
  if (hop.lead && opts.cam) dims(L, st, opts.cam);
  return L;
}

// Old entry point: the shapes only.
export function hudShapes(hop, hopIdx, st, opts = {}) { return hudLayout(hop, hopIdx, st, opts).shapes; }
const TIER_ID = ['trail.0', 'trail.1', 'trail.2'], TIER_SIZE = ['trail.0.size', 'trail.1.size', 'trail.2.size'], TIER_LBL = ['trail.0.tier', 'trail.1.tier', 'trail.2.tier'], TIER_PNL = ['trail.0.tier.panel', 'trail.1.tier.panel', 'trail.2.tier.panel'];
const TIER_LETTER = ['A', 'B', 'C', 'D'];
const TIER_NAME = { A: 'TIER A', B: 'TIER B', C: 'TIER C', D: 'TIER D' };

// The previous levels shrink to specks and drop away below the hero.
function trail(L, hop, hopIdx, st, opts = NO_OPTS) {
  const ratio = st.s / hop.s0;                         // 1 at start, small at end
  // Entry 0 is the start tier of this hop. Older entries come from chained hops.
  const feet = opts.heroBox ? opts.heroBox.y + opts.heroBox.h : st.ay;
  const n = 1 + (opts.priorHops ?? 0);
  for (let age = 0; age < n; age++) {
    const tier = TIER_LETTER[hop.tierFrom.charCodeAt(0) - 65 - age];
    const screenNm = age ? TIERS[tier].nmPerPx * SCREEN.w : hop.s0 * SCREEN.w;
    const size = Math.max(5, Math.round(48 * Math.pow(ratio, 0.7) / (1 + age * 0.8)));
    const ph = Math.max(3, Math.round(size * 0.56));
    const x = Math.round(st.ax - 2 + age * 6);
    // the speck: a framed miniature of the old screen: a dark panel, a slab (the old platform) and a dot (the old hero)
    const pw2 = size;
    const x0 = Math.round(x - pw2 / 2);
    // It starts under the hero's feet and drops to the bottom of the screen. It never leaves the screen.
    const top = feet + 8 + age * (ph + 6);
    const y0 = Math.min(SCREEN.h - ph - 3, Math.round(top + (SCREEN.h - ph - 6 - top) * (1 - ratio) * 0.95));
    if (y0 < feet + 6) continue;                        // no room under the hero (it stands at the bottom of the screen)
    TB.x = x0 - 1; TB.y = y0 - 1; TB.w = pw2 + 2; TB.h = ph + 2;
    if (!L.free(TB, 0)) continue;
    for (let yy = Math.round(feet + 5); yy < y0 - 2; yy += 4) L.rect(x, yy, 1, 1, SH.shellDark);   // dotted drop line
    L.rect(x0 - 1, y0 - 1, pw2 + 2, ph + 2, SH.shellMid);
    L.rect(x0, y0, pw2, ph, SH.panel);
    L.rect(x0, y0 + Math.round(ph * 0.62), pw2, Math.max(1, ph - Math.round(ph * 0.62)), SH.shellDark);
    L.rect(x0 + Math.round(pw2 / 2) - 1, y0 + Math.round(ph * 0.62) - 2, 2, 2, SH.visor);
    L.box(TIER_ID[age], 'panel', x0 - 1, y0 - 1, pw2 + 2, ph + 2);
    if (ph >= 12) { const inner = fmtLength(screenNm); if (pw2 >= textWidth(inner) + 4) L.text(TIER_SIZE[age], inner, x0 + 2, y0 + 2, SH.shellMid, 1, TIER_ID[age]); }
    if (size >= 14) {
      const nm = TIER_NAME[tier], yy = y0 + Math.round(ph / 2) - 2;
      L.labelAt(TIER_LBL[age], TIER_PNL[age], nm, x0 + pw2 + 6, yy, SH.shellMid) || L.labelAt(TIER_LBL[age], TIER_PNL[age], nm, x0 - textWidth(nm) - 6, yy, SH.shellMid);
    }
  }
}
// Old entry point, kept for callers that want the trail alone.
export function trailShapes(hop, hopIdx, st, opts = {}) { const L = new Layout().begin(FRESH, []); trail(L, hop, hopIdx, st, opts); return L.shapes; }

// Dimension lines in the world (lead-in). A line with end ticks and a label on a small panel.
// A line is drawn only while both ends are on the screen, so a label never names a length the player cannot see.
const onScreen = (x, y) => x >= 1 && x <= SCREEN.w - 1 && y >= 1 && y <= SCREEN.h - 1;
const HAIR_STR = 'HAIR ' + fmtLength(SCALE.hairNm), WIRE_STR = 'WIRE ' + fmtLength(SCALE.wireNm);
function dims(L, st, cam) {
  // The hair: its diameter, a horizontal line through the centre of the cut face (70 um). It stays on the screen
  // for the first half of the lead-in, until the face is wider than the screen.
  {
    let p = project(cam, HAIR.x - HAIR.r, HAIR.y, HAIR.r); const x0 = Math.round(p[0]), y = Math.round(p[1]);
    p = project(cam, HAIR.x + HAIR.r, HAIR.y, HAIR.r); const x1 = Math.round(p[0]);
    if (onScreen(x0, y) && onScreen(x1, y) && x1 - x0 >= 40) {
      TB.x = x0; TB.y = y - 3; TB.w = x1 - x0; TB.h = 7;
      if (L.free(TB, 0)) {
        L.rect(x0, y - 1, x1 - x0, 3, SH.outline); L.rect(x0, y, x1 - x0, 1, SH.ui);
        L.rect(x0, y - 3, 1, 7, SH.ui); L.rect(x1 - 1, y - 3, 1, 7, SH.ui);
        L.box('dim.hair.line', 'mark', x0, y - 3, x1 - x0, 7, null, SCALE.hairNm, x1 - x0);
        const xm = Math.round((x0 + x1) / 2 - textWidth(HAIR_STR) / 2);
        L.labelAt('dim.hair', 'dim.hair.panel', HAIR_STR, xm, y - 14, SH.ui) || L.labelAt('dim.hair', 'dim.hair.panel', HAIR_STR, xm, y + 8, SH.ui)
          || L.labelAt('dim.hair', 'dim.hair.panel', HAIR_STR, xm - 40, y - 14, SH.ui) || L.labelAt('dim.hair', 'dim.hair.panel', HAIR_STR, xm + 40, y - 14, SH.ui);
      }
    }
  }
  // The wire: a horizontal line across it, above the ball (25 um).
  {
    const z = BALL.h + 9000;
    let p = project(cam, BALL.x - BALL.wire / 2, BALL.y, z); const x0 = Math.round(p[0]), y = Math.round(p[1]);
    p = project(cam, BALL.x + BALL.wire / 2, BALL.y, z); const x1 = Math.round(p[0]);
    if (onScreen(x0, y) && onScreen(x1, y)) {
      TB.x = x0; TB.y = y - 3; TB.w = x1 - x0; TB.h = 7;
      if (L.free(TB, 0)) {
        L.rect(x0, y, x1 - x0, 1, SH.outline); L.rect(x0, y - 3, 1, 7, SH.outline); L.rect(x1 - 1, y - 3, 1, 7, SH.outline);
        L.box('dim.wire.line', 'mark', x0, y - 3, x1 - x0, 7, null, SCALE.wireNm, x1 - x0);
        const tw = textWidth(WIRE_STR);
        L.labelAt('dim.wire', 'dim.wire.panel', WIRE_STR, x1 + 6, y - 2, SH.ui) || L.labelAt('dim.wire', 'dim.wire.panel', WIRE_STR, (x0 + x1) / 2 - tw / 2, y - 12, SH.ui)
          || L.labelAt('dim.wire', 'dim.wire.panel', WIRE_STR, (x0 + x1) / 2 - tw / 2, y + 8, SH.ui);
      }
    }
  }
  // The carrier: a pointer while it is a speck.
  if ((st.heroScale ?? 1) < 0.6) {
    const hw = Math.ceil(10 * st.heroScale), tw = textWidth('YOU');
    const b = L.labelAt('dim.you', 'dim.you.panel', 'YOU', st.ax + hw + 14, st.ay - 12, SH.visor) || L.labelAt('dim.you', 'dim.you.panel', 'YOU', st.ax - hw - 14 - tw, st.ay - 12, SH.visor)
      || L.labelAt('dim.you', 'dim.you.panel', 'YOU', st.ax - tw / 2, st.ay + 10, SH.visor);
    if (b) {
      const right = b.x > st.ax;
      const lx0 = right ? st.ax + hw + 2 : b.x + b.w + 3, lx1 = right ? b.x - 3 : st.ax - hw - 2;
      if (lx1 > lx0) L.rect(lx0, st.ay - 10, lx1 - lx0, 1, SH.visor);
    }
  }
}

// Drifting dust that flies outward as the camera zooms. It shows the speed of the zoom.
export function motesInto(arena, out, seed, st, pal) {
  const colA = pal === 'B1' ? '#1596b8' : pal === 'B2' ? '#5f72a8' : '#3aa6a6';
  const colB = pal === 'B1' ? '#bff8ff' : pal === 'B2' ? '#b4c2e2' : '#bcd0f5';
  const dec = st.decades + (st.lead ? 5 : 0);
  for (let i = 0; i < 90; i++) {
    const a = hash(seed, i, 0, 21) * Math.PI * 2;
    const phase = (hash(seed, i, 0, 22) + dec * 0.9) % 1;
    const rho = 3 * Math.pow(75, phase);                 // 3 px .. 225 px, grows exponentially with the zoom
    const x = Math.round(st.ax + Math.cos(a) * rho * 1.7), y = Math.round(st.ay - 20 + Math.sin(a) * rho);
    if (x < 0 || x >= SCREEN.w || y < 0 || y >= SCREEN.h) continue;
    const big = phase > 0.55 && hash(seed, i, 0, 23) < 0.5;
    out.push(arena.rect(x, y, big ? 2 : 1, big ? 2 : 1, big ? colB : colA));
  }
}
export function moteShapes(seed, st, pal) { const out = []; motesInto(FRESH, out, seed, st, pal); return out; }

// Tier card: the tier you arrive in and the size of the new carrier. A panel in the upper middle of the screen.
// Going down it names the lower tier (hop.card). Going up (reverse) it names the upper tier.
// The card sits under the feet of the hero (its box ends at y 179 at most) and over the trail and the ruler.
// Above the hero there is no free place: the 41 px rig of tier C reaches y 68 and the title panel ends at y 40.
export const CARD_Y = 186;
const VIEW_NAME = { side: 'SIDE VIEW', plan: 'PLAN VIEW', solid: 'TRANSISTOR', lattice: 'LATTICE' };
const CARDS = new Map();
function cardOf(hop, reverse) {
  const key = hop.id + (reverse ? '<' : '>');
  let c = CARDS.get(key);
  if (!c) {
    const title = reverse ? 'TIER ' + hop.tierFrom + ': ' + VIEW_NAME[hop.from] : hop.card.toUpperCase(), sub = 'CARRIER ' + fmtLength(hop.heroNm[reverse ? 0 : 1]);
    const w = Math.max(textWidth(title, 2), textWidth(sub)) + 16, h = 30;
    c = Object.freeze({ title, sub, w, h, box: Object.freeze({ x: Math.round((SCREEN.w - w) / 2) - 1, y: CARD_Y - 1, w: w + 2, h: h + 2 }) });
    CARDS.set(key, c);
  }
  return c;
}
export function cardText(hop, reverse = false) { const c = cardOf(hop, reverse); return { title: c.title, sub: c.sub }; }
export function cardBox(hop, reverse = false) { return cardOf(hop, reverse).box; }
export function cardInto(arena, out, hop, reverse = false) {
  const { title, sub, w, h } = cardOf(hop, reverse);
  const x = Math.round((SCREEN.w - w) / 2), y = CARD_Y;
  out.push(arena.rect(x - 1, y - 1, w + 2, h + 2, SH.visor)); out.push(arena.rect(x, y, w, h, SH.panel));
  textInto(arena, out, title, Math.round((SCREEN.w - textWidth(title, 2)) / 2), y + 6, SH.ui, 2);
  textInto(arena, out, sub, Math.round((SCREEN.w - textWidth(sub)) / 2), y + 20, SH.antenna, 1);
}
export function cardShapes(hop, reverse = false) { const out = []; cardInto(FRESH, out, hop, reverse); return out; }
