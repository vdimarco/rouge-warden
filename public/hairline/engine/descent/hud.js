// HUD of the descent: scale ruler, log ladder, counters, reticle, trail speck, dimension lines, motes and the card.
// Pure. Returns ShapeRecords in screen space. Numbers come from scale.js only.
//
// Round 4: every label is placed through one layout (hudLayout). It keeps a list of boxes, and a label that
// would touch another label, a mark or the hero is moved to its next allowed place or left out. The list is in
// frame.hud.boxes, and qa/hairline/descent.test.mjs checks it at 480 x 270 for every route.
import { SCREEN, SCALE, TIERS, fmtCount, fmtLength, niceBar } from './scale.js';
import { SH } from './colors.js';
import { textShapes, textWidth } from './font.js';
import { rect, project } from './project.js';
import { hash, HAIR, BALL } from './world.js';

// Ladder stops: the ruler numbers of the design (70 um, 10 um, 1 um, 100 nm, 5 nm) and the lattice.
export const LADDER = Object.freeze([
  { nm: 70000, label: '70 um', note: 'HAIR' },
  { nm: 10000, label: '10 um', note: '' },
  { nm: 1000, label: '1 um', note: '' },
  { nm: 100, label: '100 nm', note: '' },
  { nm: 5, label: '5 nm', note: '' },
]);

const LX = { top: 62, bottom: 206, x: 446 };     // ladder y range and the x of its axis
export const logPos = (nm) => {
  const a = Math.log10(LADDER[0].nm), b = Math.log10(LADDER[LADDER.length - 1].nm);
  return Math.max(0, Math.min(1, (a - Math.log10(nm)) / (a - b)));
};
// The ladder marker shows the real length of 100 px of the screen. y of the marker for a scale s (nm per px).
export const LADDER_PX = 100;
export const ladderY = (s) => Math.round(LX.top + logPos(LADDER_PX * s) * (LX.bottom - LX.top));

function panel(x, y, w, h) { return rect(x, y, w, h, SH.panel); }

// ---------------------------------------------------------------- layout
const hit = (a, b, pad = 0) => a.x < b.x + b.w + pad && b.x < a.x + a.w + pad && a.y < b.y + b.h + pad && b.y < a.y + a.h + pad;
const inScreen = (b) => b.x >= 0 && b.y >= 0 && b.x + b.w <= SCREEN.w && b.y + b.h <= SCREEN.h;
const inside = (a, b) => a.x >= b.x && a.y >= b.y && a.x + a.w <= b.x + b.w && a.y + a.h <= b.y + b.h;

class Layout {
  constructor() { this.shapes = []; this.boxes = []; }
  box(id, kind, x, y, w, h, extra) { const b = { id, kind, x, y, w, h, ...extra }; this.boxes.push(b); return b; }
  // Is this place free? A label may not touch a label, a mark, the hero or a panel.
  free(b, pad = 1) {
    if (!inScreen(b)) return false;
    for (const o of this.boxes) if (hit(b, o, pad)) return false;
    return true;
  }
  // A text that belongs to a panel: no test, the panel was placed first.
  text(id, str, x, y, color, sc = 1, on = null) {
    this.shapes.push(...textShapes(str, x, y, color, sc));
    return this.box(id, 'text', x, y, textWidth(str, sc), 5 * sc, { text: str, on });
  }
  // A free label: the first place of the list that is free. Returns the box or null (label left out).
  // backed: draw a panel of 2 px round the text, so it reads over the world.
  label(id, str, places, color, opt = {}) {
    const w = textWidth(str), h = 5, m = opt.backed ? 2 : 0;
    for (const [x, y] of places) {
      const b = { x: Math.round(x) - m, y: Math.round(y) - m, w: w + 2 * m, h: h + 2 * m };
      if (!this.free(b, 1)) continue;
      if (opt.backed) { this.shapes.push(panel(b.x, b.y, b.w, b.h)); this.box(id + '.panel', 'panel', b.x, b.y, b.w, b.h); }
      return this.text(id, str, b.x + m, b.y + m, color, 1, opt.backed ? id + '.panel' : null);
    }
    return null;
  }
}

// hudLayout(hop, hopIdx, st, opts) -> { shapes, boxes, ladder }
// opts: { priorHops, skipHint, heroBox, cardBox, cam }
export function hudLayout(hop, hopIdx, st, opts = {}) {
  const L = new Layout();
  const out = L.shapes;
  const s = st.s;
  // 0. Reserved places: the hero and the tier card (the card is drawn by the caller, above the HUD).
  if (opts.heroBox) { const h = opts.heroBox; L.box('hero', 'mark', Math.floor(h.x) - 1, h.y - 1, Math.ceil(h.w) + 2, h.h + 4); }
  if (opts.cardBox) L.box('card', 'panel', opts.cardBox.x, opts.cardBox.y, opts.cardBox.w, opts.cardBox.h);

  // 1. Reticle: the screen of the next level, as corner brackets around the hero. Drawn first, so panels cover it.
  //    It is hidden while the window opens (the window is that frame, in the world).
  const k = hop.s1 / s;
  let reticle = null;
  if (k < 0.96 && st.u < 0.97 && !(st.windowOpen > 0) && !st.post) {
    const nextAy = hop.ay[1];
    const w2 = SCREEN.w * k, h2 = SCREEN.h * k;
    const x0 = st.ax - w2 / 2, x1 = st.ax + w2 / 2;
    const y0 = st.ay - nextAy * k, y1 = y0 + h2;
    const len = Math.max(3, Math.min(10, Math.round(w2 / 6)));
    for (const [cx, cy, sx, sy] of [[x0, y0, 1, 1], [x1, y0, -1, 1], [x0, y1, 1, -1], [x1, y1, -1, -1]]) {
      out.push(rect(Math.round(sx > 0 ? cx : cx - len), Math.round(sy > 0 ? cy : cy - 1), len, 1, SH.visor));
      out.push(rect(Math.round(sx > 0 ? cx : cx - 1), Math.round(sy > 0 ? cy : cy - len), 1, len, SH.visor));
    }
    reticle = { x0, y0, x1, y1, w2 };
  }

  // 2. Title and counters (top left)
  const lines = [];
  const across = (SCREEN.w * s) / hop.counter.unitNm;
  lines.push({ t: hop.title, c: SH.signal });
  lines.push({ t: hop.sub, c: SH.shellMid });
  lines.push({ t: fmtCount(across) + ' ' + hop.counter.noun + ' THE SCREEN', c: SH.ui });
  lines.push({ t: hop.fact.text, c: SH.antenna });
  let w = 0; for (const l of lines) w = Math.max(w, textWidth(l.t));
  out.push(panel(6, 6, w + 6, lines.length * 8 + 2));
  L.box('title', 'panel', 6, 6, w + 6, lines.length * 8 + 2);
  lines.forEach((l, i) => L.text('title.' + i, l.t, 9, 9 + i * 8, l.c, 1, 'title'));
  // 3. Hero size, counting down
  const you = 'YOU ' + fmtLength(st.heroNm);
  out.push(panel(6, 44, textWidth(you) + 6, 9));
  L.box('you', 'panel', 6, 44, textWidth(you) + 6, 9);
  L.text('you.0', you, 9, 46, SH.visor, 1, 'you');
  // 4. Scale ruler (bottom left): a bar with end ticks. The label is the real length of the bar.
  const bar = niceBar(s);
  const bx = 12, by = 250, bw = Math.round(bar.px);
  const label = fmtLength(bar.nm);
  const rw = Math.max(bw, textWidth(label, 2)) + 8;
  out.push(panel(bx - 4, by - 22, rw, 30));
  L.box('ruler', 'panel', bx - 4, by - 22, rw, 30);
  out.push(rect(bx, by, bw, 2, SH.ui));
  out.push(rect(bx, by - 4, 1, 10, SH.ui));
  out.push(rect(bx + bw - 1, by - 4, 1, 10, SH.ui));
  L.box('ruler.bar', 'bar', bx, by - 4, bw, 10, { on: 'ruler', nm: bar.nm, px: bw });
  L.text('ruler.0', label, bx, by - 17, SH.ui, 2, 'ruler');
  // 5. Log ladder (right): 70 um down to 5 nm. Labels are on the left of the axis and the marker is on the right,
  //    so the marker never covers a label. Under the ladder: what the marker stands for, as a number.
  const lx = LX.x;
  const px0 = lx - 36, pw = 64, py0 = LX.top - 20, ph = LX.bottom - LX.top + 48;
  out.push(panel(px0, py0, pw, ph));
  L.box('ladder', 'panel', px0, py0, pw, ph);
  L.text('ladder.head', 'SCALE', px0 + 4, py0 + 5, SH.shellMid, 1, 'ladder');
  out.push(rect(lx, LX.top, 1, LX.bottom - LX.top + 1, SH.shellDark));
  for (let i = 0; i < LADDER.length; i++) {
    const st2 = LADDER[i];
    const y = Math.round(LX.top + logPos(st2.nm) * (LX.bottom - LX.top));
    out.push(rect(lx - 3, y, 4, 1, SH.shellMid));
    L.text('ladder.' + i, st2.label, lx - 6 - textWidth(st2.label), y - 2, SH.shellMid, 1, 'ladder');
  }
  const my = ladderY(s);
  out.push(rect(lx + 2, my, 2, 1, SH.visor));
  out.push(rect(lx + 4, my - 1, 9, 3, SH.visor, { emissive: { color: SH.visor, k: 0.4 } }));
  const mark = L.box('ladder.mark', 'mark', lx + 2, my - 1, 11, 3, { on: 'ladder', nm: LADDER_PX * s });
  const now = fmtLength(LADDER_PX * s);
  L.text('ladder.px', LADDER_PX + ' PX =', px0 + 4, LX.bottom + 11, SH.shellMid, 1, 'ladder');
  L.text('ladder.now', now, px0 + 4, LX.bottom + 19, SH.visor, 1, 'ladder');
  // 6. Skip hint
  if (opts.skipHint) L.text('skip', 'SKIP', 446, 258, SH.shellMid);
  // 7. Trail: where you came from, as a speck far below. A dotted line links it to the hero.
  if (!hop.lead) trail(L, hop, hopIdx, st, opts);
  // 8. Reticle label: inside the frame at the lower left, else under it, else over it. Left out when none is free.
  if (reticle) {
    const nl = 'NEXT ' + fmtLength(SCREEN.w * hop.s1), tw = textWidth(nl);
    const { x0, y0, x1, y1, w2 } = reticle;
    const places = [];
    if (w2 > tw + 12) places.push([x0 + 5, y1 - 10]);
    places.push([st.ax - tw / 2, y1 + 4], [x1 + 4, y1 - 6], [x0 - tw - 4, y1 - 6], [st.ax - tw / 2, y0 - 9]);
    L.label('next', nl, places, SH.visor, { backed: true });
  }
  // 9. Dimension lines of the lead-in: the hair is 70 um, the wire is 25 um, and where the carrier is.
  if (hop.lead && opts.cam) dims(L, st, opts.cam);
  return { shapes: out, boxes: L.boxes, ladder: { y: my, nm: mark.nm, px: LADDER_PX } };
}

// Old entry point: the shapes only.
export function hudShapes(hop, hopIdx, st, opts = {}) { return hudLayout(hop, hopIdx, st, opts).shapes; }

// The previous levels shrink to specks and drop away below the hero.
function trail(L, hop, hopIdx, st, opts = {}) {
  const out = L.shapes;
  const ratio = st.s / hop.s0;                         // 1 at start, small at end
  // Entry 0 is the start tier of this hop. Older entries come from chained hops.
  const levels = [{ tier: hop.tierFrom, screenNm: hop.s0 * SCREEN.w, age: 0 }];
  for (let i = 0; i < (opts.priorHops ?? 0); i++) {
    const tier = String.fromCharCode(hop.tierFrom.charCodeAt(0) - 1 - i);
    levels.push({ tier, screenNm: TIERS[tier].nmPerPx * SCREEN.w, age: i + 1 });
  }
  const feet = opts.heroBox ? opts.heroBox.y + opts.heroBox.h : st.ay;
  for (const lv of levels) {
    const size = Math.max(5, Math.round(48 * Math.pow(ratio, 0.7) / (1 + lv.age * 0.8)));
    const ph = Math.max(3, Math.round(size * 0.56));
    const x = Math.round(st.ax - 2 + lv.age * 6);
    // the speck: a framed miniature of the old screen: a dark panel, a slab (the old platform) and a dot (the old hero)
    const pw2 = size;
    const x0 = Math.round(x - pw2 / 2);
    // It starts under the hero's feet and drops to the bottom of the screen. It never leaves the screen.
    const top = feet + 8 + lv.age * (ph + 6);
    const y0 = Math.min(SCREEN.h - ph - 3, Math.round(top + (SCREEN.h - ph - 6 - top) * (1 - ratio) * 0.95));
    const b = { x: x0 - 1, y: y0 - 1, w: pw2 + 2, h: ph + 2 };
    if (!L.free(b, 0)) continue;
    // dotted drop line
    for (let yy = Math.round(feet + 5); yy < y0 - 2; yy += 4) out.push(rect(x, yy, 1, 1, SH.shellDark));
    out.push(rect(x0 - 1, y0 - 1, pw2 + 2, ph + 2, SH.shellMid));
    out.push(rect(x0, y0, pw2, ph, SH.panel));
    out.push(rect(x0, y0 + Math.round(ph * 0.62), pw2, Math.max(1, ph - Math.round(ph * 0.62)), SH.shellDark));
    out.push(rect(x0 + Math.round(pw2 / 2) - 1, y0 + Math.round(ph * 0.62) - 2, 2, 2, SH.visor));
    L.box('trail.' + lv.age, 'panel', b.x, b.y, b.w, b.h);
    const inner = fmtLength(lv.screenNm);
    if (pw2 >= textWidth(inner) + 4 && ph >= 12) L.text('trail.' + lv.age + '.size', inner, x0 + 2, y0 + 2, SH.shellMid, 1, 'trail.' + lv.age);
    if (size >= 14) L.label('trail.' + lv.age + '.tier', 'TIER ' + lv.tier, [[x0 + pw2 + 6, y0 + Math.round(ph / 2) - 2], [x0 - textWidth('TIER ' + lv.tier) - 6, y0 + Math.round(ph / 2) - 2]], SH.shellMid, { backed: true });
  }
}
// Old entry point, kept for callers that want the trail alone.
export function trailShapes(hop, hopIdx, st, opts = {}) { const L = new Layout(); trail(L, hop, hopIdx, st, opts); return L.shapes; }

// Dimension lines in the world (lead-in). A line with end ticks and a label on a small panel.
// A line is drawn only while both ends are on the screen, so a label never names a length the player cannot see.
function dims(L, st, cam) {
  const out = L.shapes;
  const onScreen = (p) => p[0] >= 1 && p[0] <= SCREEN.w - 1 && p[1] >= 1 && p[1] <= SCREEN.h - 1;
  // The hair: its diameter, a horizontal line through the centre of the cut face (70 um). It stays on the screen
  // for the first half of the lead-in, until the face is wider than the screen.
  {
    const a = project(cam, HAIR.x - HAIR.r, HAIR.y, HAIR.r), b = project(cam, HAIR.x + HAIR.r, HAIR.y, HAIR.r);
    const x0 = Math.round(a[0]), x1 = Math.round(b[0]), y = Math.round(a[1]);
    if (onScreen([x0, y]) && onScreen([x1, y]) && x1 - x0 >= 40) {
      const line = { x: x0, y: y - 3, w: x1 - x0, h: 7 };
      if (L.free(line, 0)) {
        out.push(rect(x0, y - 1, x1 - x0, 3, SH.outline)); out.push(rect(x0, y, x1 - x0, 1, SH.ui));
        out.push(rect(x0, y - 3, 1, 7, SH.ui)); out.push(rect(x1 - 1, y - 3, 1, 7, SH.ui));
        L.box('dim.hair.line', 'mark', line.x, line.y, line.w, line.h, { nm: SCALE.hairNm, px: x1 - x0 });
        const str = 'HAIR ' + fmtLength(SCALE.hairNm), tw = textWidth(str), xm = Math.round((x0 + x1) / 2 - tw / 2);
        L.label('dim.hair', str, [[xm, y - 14], [xm, y + 8], [xm - 40, y - 14], [xm + 40, y - 14]], SH.ui, { backed: true });
      }
    }
  }
  // The wire: a horizontal line across it, above the ball (25 um).
  {
    const z = BALL.h + 9000;
    const a = project(cam, BALL.x - BALL.wire / 2, BALL.y, z), b = project(cam, BALL.x + BALL.wire / 2, BALL.y, z);
    const x0 = Math.round(a[0]), x1 = Math.round(b[0]), y = Math.round(a[1]);
    if (onScreen([x0, y]) && onScreen([x1, y])) {
      const line = { x: x0, y: y - 3, w: x1 - x0, h: 7 };
      if (L.free(line, 0)) {
        out.push(rect(x0, y, x1 - x0, 1, SH.outline)); out.push(rect(x0, y - 3, 1, 7, SH.outline)); out.push(rect(x1 - 1, y - 3, 1, 7, SH.outline));
        L.box('dim.wire.line', 'mark', line.x, line.y, line.w, line.h, { nm: SCALE.wireNm, px: x1 - x0 });
        const str = 'WIRE ' + fmtLength(SCALE.wireNm), tw = textWidth(str);
        L.label('dim.wire', str, [[x1 + 6, y - 2], [(x0 + x1) / 2 - tw / 2, y - 12], [(x0 + x1) / 2 - tw / 2, y + 8]], SH.ui, { backed: true });
      }
    }
  }
  // The carrier: a pointer while it is a speck.
  if ((st.heroScale ?? 1) < 0.6) {
    const hw = Math.ceil(10 * st.heroScale);
    const str = 'YOU', tw = textWidth(str);
    const b = L.label('dim.you', str, [[st.ax + hw + 12, st.ay - 14], [st.ax - hw - 12 - tw, st.ay - 14], [st.ax - tw / 2, st.ay + 8]], SH.visor, { backed: true });
    if (b) {
      const right = b.x > st.ax;
      const lx0 = right ? st.ax + hw + 2 : b.x + b.w + 3, lx1 = right ? b.x - 3 : st.ax - hw - 2;
      if (lx1 > lx0) out.push(rect(lx0, st.ay - 12, lx1 - lx0, 1, SH.visor));
    }
  }
}

// Drifting dust that flies outward as the camera zooms. It shows the speed of the zoom.
export function moteShapes(seed, st, pal) {
  const out = [];
  const N = 90;
  const colA = pal === 'B1' ? '#1596b8' : pal === 'B2' ? '#5f72a8' : '#3aa6a6';
  const colB = pal === 'B1' ? '#bff8ff' : pal === 'B2' ? '#b4c2e2' : '#bcd0f5';
  const dec = st.decades + (st.lead ? 5 : 0);
  for (let i = 0; i < N; i++) {
    const a = hash(seed, i, 0, 21) * Math.PI * 2;
    const phase = (hash(seed, i, 0, 22) + dec * 0.9) % 1;
    const rho = 3 * Math.pow(75, phase);                 // 3 px .. 225 px, grows exponentially with the zoom
    const x = Math.round(st.ax + Math.cos(a) * rho * 1.7), y = Math.round(st.ay - 20 + Math.sin(a) * rho);
    if (x < 0 || x >= SCREEN.w || y < 0 || y >= SCREEN.h) continue;
    const big = phase > 0.55 && hash(seed, i, 0, 23) < 0.5;
    out.push(rect(x, y, big ? 2 : 1, big ? 2 : 1, big ? colB : colA));
  }
  return out;
}

// Tier card: the tier you arrive in and the size of the new carrier. A panel in the upper middle of the screen.
// Going down it names the lower tier (hop.card). Going up (reverse) it names the upper tier.
// The card sits under the feet of the hero (its box ends at y 179 at most) and over the trail and the ruler.
// Above the hero there is no free place: the 41 px rig of tier C reaches y 68 and the title panel ends at y 40.
export const CARD_Y = 186;
const VIEW_NAME = { side: 'SIDE VIEW', plan: 'PLAN VIEW', solid: 'TRANSISTOR', lattice: 'LATTICE' };
export function cardText(hop, reverse = false) {
  const title = reverse ? 'TIER ' + hop.tierFrom + ': ' + VIEW_NAME[hop.from] : hop.card.toUpperCase();
  return { title, sub: 'CARRIER ' + fmtLength(hop.heroNm[reverse ? 0 : 1]) };
}
export function cardBox(hop, reverse = false) {
  const { title, sub } = cardText(hop, reverse);
  const w = Math.max(textWidth(title, 2), textWidth(sub)) + 16, h = 30;
  return { x: Math.round((SCREEN.w - w) / 2) - 1, y: CARD_Y - 1, w: w + 2, h: h + 2 };
}
export function cardShapes(hop, reverse = false) {
  const { title, sub } = cardText(hop, reverse);
  const w = Math.max(textWidth(title, 2), textWidth(sub)) + 16, h = 30;
  const x = Math.round((SCREEN.w - w) / 2), y = CARD_Y;
  const out = [rect(x - 1, y - 1, w + 2, h + 2, SH.visor), panel(x, y, w, h)];
  out.push(...textShapes(title, Math.round((SCREEN.w - textWidth(title, 2)) / 2), y + 6, SH.ui, 2));
  out.push(...textShapes(sub, Math.round((SCREEN.w - textWidth(sub)) / 2), y + 20, SH.antenna, 1));
  return out;
}
