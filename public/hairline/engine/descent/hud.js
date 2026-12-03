// HUD of the descent: scale ruler, log ladder, counters, reticle, trail speck, motes and flash.
// Pure. Returns ShapeRecords in screen space. Numbers come from scale.js only.
import { SCREEN, SCALE, TIERS, derived, fmtCount, fmtLength, niceBar } from './scale.js';
import { SH } from './colors.js';
import { textShapes, textWidth } from './font.js';
import { rect } from './project.js';
import { hash } from './world.js';

// Ladder stops: the ruler numbers of the design (70 um, 10 um, 1 um, 100 nm, 5 nm) and the lattice.
export const LADDER = Object.freeze([
  { nm: 70000, label: '70 um', note: 'HAIR' },
  { nm: 10000, label: '10 um', note: '' },
  { nm: 1000, label: '1 um', note: '' },
  { nm: 100, label: '100 nm', note: '' },
  { nm: 5, label: '5 nm', note: '' },
]);

const LX = { top: 52, bottom: 206 };     // ladder y range
const logPos = (nm) => {
  const a = Math.log10(LADDER[0].nm), b = Math.log10(LADDER[LADDER.length - 1].nm);
  return Math.max(0, Math.min(1, (a - Math.log10(nm)) / (a - b)));
};

function panel(x, y, w, h) { return rect(x, y, w, h, SH.panel); }

export function hudShapes(hop, hopIdx, st, opts = {}) {
  const out = [];
  const d = derived();
  const s = st.s;
  // 1. Title and counters (top left)
  const lines = [];
  const across = (SCREEN.w * s) / hop.counter.unitNm;
  lines.push({ t: hop.title, c: SH.signal });
  lines.push({ t: hop.sub, c: SH.shellMid });
  lines.push({ t: fmtCount(across) + ' ' + hop.counter.noun + ' THE SCREEN', c: SH.ui });
  lines.push({ t: hop.fact.text, c: SH.antenna });
  let w = 0; for (const l of lines) w = Math.max(w, textWidth(l.t));
  out.push(panel(6, 6, w + 6, lines.length * 8 + 2));
  lines.forEach((l, i) => out.push(...textShapes(l.t, 9, 9 + i * 8, l.c, 1)));
  // 2. Hero size, counting down
  const you = 'YOU ' + fmtLength(st.heroNm);
  out.push(panel(6, 44, textWidth(you) + 6, 9));
  out.push(...textShapes(you, 9, 46, SH.visor, 1));
  // 3. Scale ruler (bottom left): a bar with end ticks. The label is the real length.
  const bar = niceBar(s);
  const bx = 12, by = 250, bw = Math.round(bar.px);
  const label = fmtLength(bar.nm);
  out.push(panel(bx - 4, by - 22, Math.max(bw, textWidth(label, 2)) + 8, 30));
  out.push(rect(bx, by, bw, 2, SH.ui));
  out.push(rect(bx, by - 4, 1, 10, SH.ui));
  out.push(rect(bx + bw - 1, by - 4, 1, 10, SH.ui));
  out.push(...textShapes(label, bx, by - 17, SH.ui, 2));
  // 4. Log ladder (right): 70 um down to 5 nm. The marker is the length of the 100 px bar.
  const lx = 452;
  out.push(panel(lx - 40, LX.top - 8, 62, LX.bottom - LX.top + 16, ));
  out.push(rect(lx, LX.top, 1, LX.bottom - LX.top, SH.shellDark));
  for (const st2 of LADDER) {
    const y = Math.round(LX.top + logPos(st2.nm) * (LX.bottom - LX.top));
    out.push(rect(lx - 3, y, 7, 1, SH.shellMid));
    out.push(...textShapes(st2.label, lx - 6 - textWidth(st2.label), y - 2, SH.shellMid, 1));
  }
  const mv = 100 * s;                                      // the 100 px bar, in nm
  const my = Math.round(LX.top + logPos(mv) * (LX.bottom - LX.top));
  out.push(rect(lx - 6, my - 1, 14, 3, SH.visor, { emissive: { color: SH.visor, k: 0.8 } }));
  // 5. Reticle: the screen of the next level, as corner brackets around the hero
  const k = hop.s1 / s;
  if (k < 0.96 && st.u < 0.97) {
    const nextAy = hop.ay[1];
    const w2 = SCREEN.w * k, h2 = SCREEN.h * k;
    const x0 = st.ax - w2 / 2, x1 = st.ax + w2 / 2;
    const y0 = st.ay - nextAy * k, y1 = y0 + h2;
    const L = Math.max(3, Math.min(10, Math.round(w2 / 6)));
    for (const [cx, cy, sx, sy] of [[x0, y0, 1, 1], [x1, y0, -1, 1], [x0, y1, 1, -1], [x1, y1, -1, -1]]) {
      const em = { emissive: { color: SH.visor, k: 0.6 } };
      out.push(rect(Math.round(sx > 0 ? cx : cx - L), Math.round(sy > 0 ? cy : cy - 1), L, 1, SH.visor, em));
      out.push(rect(Math.round(sx > 0 ? cx : cx - 1), Math.round(sy > 0 ? cy : cy - L), 1, L, SH.visor, em));
    }
    const nl = 'NEXT ' + fmtLength(SCREEN.w * hop.s1);
    if (w2 > textWidth(nl) + 4) out.push(...textShapes(nl, Math.round(x0 + 3), Math.round(y1 - 8), SH.visor, 1));
  }
  // 6. Trail: where you came from, as a speck far below. A dotted line links it to the hero.
  const prev = trailShapes(hop, hopIdx, st, opts);
  out.push(...prev);
  if (opts.skipHint) out.push(...textShapes('SKIP', 446, 258, SH.shellMid, 1));
  return out;
}

// The previous levels shrink to specks and drop away below the hero.
export function trailShapes(hop, hopIdx, st, opts = {}) {
  const out = [];
  const ratio = st.s / hop.s0;                         // 1 at start, small at end
  // Entry 0 is the start tier of this hop. Older entries come from chained hops.
  const levels = [{ tier: hop.tierFrom, screenNm: hop.s0 * SCREEN.w, age: 0 }];
  for (let i = 0; i < (opts.priorHops ?? 0); i++) {
    const tier = String.fromCharCode(hop.tierFrom.charCodeAt(0) - 1 - i);
    levels.push({ tier, screenNm: TIERS[tier].nmPerPx * SCREEN.w, age: i + 1 });
  }
  for (const lv of levels) {
    const size = Math.max(5, Math.round(48 * Math.pow(ratio, 0.7) / (1 + lv.age * 0.8)));
    const y = Math.round(st.ay + 36 + (SCREEN.h - st.ay - 46) * (1 - ratio) * 0.95 + lv.age * 10);
    const x = Math.round(st.ax - 2 + lv.age * 6);
    // dotted drop line
    for (let yy = Math.round(st.ay + 8); yy < y - size / 2; yy += 4) out.push(rect(x, yy, 1, 1, SH.shellDark));
    // the speck: a framed miniature of the old screen: a dark panel, a slab (the old platform) and a dot (the old hero)
    const pw2 = size, ph = Math.max(3, Math.round(size * 0.56));
    const x0 = Math.round(x - pw2 / 2), y0 = Math.round(y - ph / 2);
    out.push(rect(x0 - 1, y0 - 1, pw2 + 2, ph + 2, SH.shellMid));
    out.push(rect(x0, y0, pw2, ph, SH.panel));
    out.push(rect(x0, y0 + Math.round(ph * 0.62), pw2, Math.max(1, ph - Math.round(ph * 0.62)), SH.shellDark));
    out.push(rect(x0 + Math.round(pw2 / 2) - 1, y0 + Math.round(ph * 0.62) - 2, 2, 2, SH.visor, { emissive: { color: SH.visor, k: 0.7 } }));
    if (size >= 28) out.push(...textShapes(fmtLength(lv.screenNm), x0 + 2, y0 + 2, SH.shellMid, 1));
    if (size >= 14) out.push(...textShapes('TIER ' + lv.tier, x0 + pw2 + 4, y0 + Math.round(ph / 2) - 2, SH.shellMid, 1));
  }
  return out;
}

// Drifting dust that flies outward as the camera zooms. It shows the speed of the zoom.
export function moteShapes(seed, st, pal) {
  const out = [];
  const N = 90;
  const colA = pal === 'B1' ? '#1596b8' : pal === 'B2' ? '#5f72a8' : '#3aa6a6';
  const colB = pal === 'B1' ? '#bff8ff' : pal === 'B2' ? '#b4c2e2' : '#bcd0f5';
  for (let i = 0; i < N; i++) {
    const a = hash(seed, i, 0, 21) * Math.PI * 2;
    const phase = (hash(seed, i, 0, 22) + st.decades * 0.9) % 1;
    const rho = 3 * Math.pow(75, phase);                 // 3 px .. 225 px, grows exponentially with the zoom
    const x = Math.round(st.ax + Math.cos(a) * rho * 1.7), y = Math.round(st.ay - 20 + Math.sin(a) * rho);
    if (x < 0 || x >= SCREEN.w || y < 0 || y >= SCREEN.h) continue;
    const big = phase > 0.55 && hash(seed, i, 0, 23) < 0.5;
    out.push(rect(x, y, big ? 2 : 1, big ? 2 : 1, big ? colB : colA));
  }
  return out;
}

// Exposure flash. Three steps of shared colours, no blending.
export function flashShapes(st) {
  if (st.flash <= 0) return [];
  const c = st.flash > 0.66 ? SH.flash : st.flash > 0.33 ? SH.antennaCore : SH.shellLight;
  return [rect(0, 0, SCREEN.w, SCREEN.h, c)];
}

// Tier card: the tier you arrive in and the size of the new carrier. A panel in the upper middle of the screen.
// Going down it names the lower tier (hop.card). Going up (reverse) it names the upper tier.
const VIEW_NAME = { side: 'SIDE VIEW', plan: 'PLAN VIEW', solid: 'TRANSISTOR', lattice: 'LATTICE' };
export function cardText(hop, reverse = false) {
  const title = reverse ? 'TIER ' + hop.tierFrom + ': ' + VIEW_NAME[hop.from] : hop.card.toUpperCase();
  return { title, sub: 'CARRIER ' + fmtLength(hop.heroNm[reverse ? 0 : 1]) };
}
export function cardShapes(hop, reverse = false) {
  const { title, sub } = cardText(hop, reverse);
  const w = Math.max(textWidth(title, 2), textWidth(sub)) + 16, h = 30;
  const x = Math.round((SCREEN.w - w) / 2), y = 62;
  const out = [rect(x - 1, y - 1, w + 2, h + 2, SH.visor), panel(x, y, w, h)];
  out.push(...textShapes(title, Math.round((SCREEN.w - textWidth(title, 2)) / 2), y + 6, SH.ui, 2));
  out.push(...textShapes(sub, Math.round((SCREEN.w - textWidth(sub)) / 2), y + 20, SH.antenna, 1));
  return out;
}
