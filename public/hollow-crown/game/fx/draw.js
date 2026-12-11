// Held shapes the effect data draws (see pen.js). Each takes (pen, x, y, z, u, inst, ...) like a
// part's draw callback: x, y, z is the anchor, u runs 0..1 over the part. Shapes follow the locked
// FX strips in refs/locked/ui-fx/ (LOCKED.md "ui-fx"): dark rims, stepped bands, square pixels.
// R1 fix round (CR-style 18, CR-perf 8 and 9):
// - colors are [r, g, b] arrays made once (rgb.js); glowing pixels are opaque and seed the halo
//   (mode 1, held.js), so they keep their palette hue over a lit ground;
// - parts that do not change from frame to frame are recorded once and replayed (pen.cached), keyed
//   by a number; option objects are hoisted by the callers, so a frame makes no garbage here;
// - sizes follow the strips: the Furnace Drop ring band is 4 to 5 rows with flames up to 7 px, bolts
//   are a 3-band coal with a dark rim, the Grand Chord band is several 2 px rows of violet.
import { hash2 } from './pen.js';
import { rgbOf, rgbList } from './rgb.js';

const TAU = Math.PI * 2;
const C = rgbOf;
const FLAME = rgbList(['#fff1c9', '#ffd27a', '#ff8a2a', '#c8703f', '#a8301a']);
const INK = C('#2b1d1a'), MORTAR = C('#5a2e22'), BRICK = C('#9c4a2f'), BRICK2 = C('#c8703f'), HOT = C('#e8a15a'), FIRE = C('#ff8a2a');
const LEAD_DARK = C('#3a2a2e');

// Stepped time: shapes change at 10 frames a second, like the pose step (no smooth crawl).
const stepT = (t, hz = 10) => Math.floor(t * hz);

// ---- Furnace Drop: a ring of burning ground ----
// The brick band (still) and the flame tongues (12 steps a second) are recorded apart.
function flameBand(pen, x, y, z, r) {
  // 9 texel rows: an ink edge, then 2 px rows of brick, hot brick, ember and fire, a dotted mortar line
  const tw = pen.tw;
  pen.ring(x, y, z, r + tw * 4, INK, 0);
  pen.ring(x, y, z, r + tw * 2.5, (a, k) => (k % 4 === 0 ? MORTAR : BRICK), 0, S2);
  pen.ring(x, y, z, r + tw * 0.5, (a, k) => (k % 4 === 2 ? MORTAR : BRICK2), 1, S2);
  pen.ring(x, y, z, r - tw * 1.5, HOT, 1, S2);
  pen.ring(x, y, z, r - tw * 3.5, FIRE, 1, S2);
  pen.ring(x, y, z, r - tw * 5, MORTAR, 0, DOT3);
}
const DOT3 = { dotted: 3 }, S2 = { size: 2 };
// Flame tongues: columns of 3 px blocks 2.6 texels apart, so they touch and keep their color inside
// the engine's 1 px outline (R1: 1 px tongues read as dark specks).
function flameTongues(pen, x, y, z, r, f, hq) {
  const n = Math.ceil(TAU * r / (pen.tw * 2.6)), H = hq / 8;
  for (let k = 0; k < n; k++) {
    const h = Math.floor((3 + hash2(k, f) * 5.5) * H);
    if (h <= 0) continue;
    const a = (k / n) * TAU, rr = r + (hash2(k, 7) - 0.5) * pen.tw * 2, px = x + Math.cos(a) * rr, pz = z + Math.sin(a) * rr;
    for (let j = 0; j < h; j += 2) {
      const b = j >= h - 2 ? (h > 6 ? 0 : 1) : j >= h * 0.5 ? 2 : 3;
      pen.bb(px, y, pz, 0, j + 1, FLAME[b], 1, 3);
    }
  }
}
const FR_BAND = {}, FR_TONGUES = {};
let frHq = 8;
const tonguesAt = (pen, x, y, z, r, f) => flameTongues(pen, x, y, z, r, f, frHq);
export function flameRing(pen, x, y, z, r, u, I, o) {
  const f = stepT(I.t, 12), fall = o && o.fall !== undefined ? o.fall : 1 - Math.max(0, u - 0.7) / 0.3;
  const hq = Math.round(Math.max(0, fall) * (o && o.height !== undefined ? o.height : 1) * 8);
  pen.cached(FR_BAND, r, x, y, z, flameBand, r);
  frHq = hq;
  if (hq > 0) pen.cached(FR_TONGUES, ((f & 4095) * 16 + hq) * 64 + Math.round(r * 8), x, y, z, tonguesAt, r, f);
}

// ---- shots: a stepped coal with a dark rim and a short streak behind it (locked bolt strips) ----
function orbShape(pen, x, y, z, o) { pen.orb(x, y, z, o.r ?? 2, o.colors, o.rim, 1); }
export function shotOrb(pen, x, y, z, I, o) {
  if (o.streak) {
    // A solid trail: blocks r + 1 then r px wide behind the coal, then a few loose 2 px bits. The
    // engine's outline darkens every effect pixel next to the far ground (a 1 px edge), so a trail of
    // loose single pixels read as dark specks (R1 strips); a band r + 1 wide keeps r - 1 px of color.
    const f = stepT(I.t, 15), tr = o.trailRGB || (o.trailRGB = rgbList(o.trail)), n = o.streak, tw = pen.tw, R = o.r ?? 2;
    const bx = -I.vx * tw, bz = -I.vz * tw;
    for (let k = 1; k <= n; k++) {
      const solid = k <= Math.ceil(n * 0.6);
      if (!solid && hash2(k, f) > 0.6) continue;
      const c = tr[Math.min(tr.length - 1, Math.floor(((k - 1) / n) * tr.length))];
      const s = solid ? (k <= n * 0.35 ? R + 1 : R) : 2;
      const dy = solid ? 0 : (hash2(k, f + 3) - 0.5) * pen.tv * 3;
      pen.px(x + bx * (k + R - 1), y + dy, z + bz * (k + R - 1), c, 1, s);
    }
  }
  if (!o.colorsRGB) { o.colorsRGB = rgbList(o.colors); o.rimRGB = o.rim ? rgbOf(o.rim) : null; o.look = { r: o.r, colors: o.colorsRGB, rim: o.rimRGB }; o.hold = {}; }
  pen.cached(o.hold, (o.r ?? 2) * 16, x, y, z, orbShape, o.look);
}

// ---- a crystal or glass shell over a unit (Glass Bulwark, Prism Dome, Shatterward, Hold Fast) ----
// Filled panes (2 px blocks) between lines of leading, like the Prism Dome strip frames 4 and 5.
// r: radius, h: height in tiles. o: { lead, pane, glint, base, merid, lats, density, turn } (hoisted by
// the caller; the shape is cached on `o` itself and redrawn only when r, h or the stepped turn change).
function shellShape(pen, x, y, z, S, o) {
  const r = S.r, h = S.h, merid = o.merid ?? 10, lats = o.lats ?? 2, turn = S.turn;
  const lead = o.leadRGB, pane = o.paneRGB, glint = o.glintRGB, dens = o.density ?? 0.5;
  const solid = dens >= 1, rows = Math.max(2, Math.ceil(h / pen.tv));
  if (solid) {
    // A closed dome (Prism Dome): the near half filled with 4 px blocks, no holes. The engine's outline
    // darkens an effect pixel next to the far ground, so holes in the fill read as dark specks; a solid
    // fill keeps its color and gets one dark line at the silhouette, like the strip.
    const pane2 = o.pane2RGB || pane;
    // rows step so the near side moves at most 3.4 texels on screen (sin 50 = 0.766, cos 50 = 0.643)
    for (let p = 0, j = 0; p <= Math.PI / 2 + 1e-6; j++) {
      const rr = Math.cos(p) * r, py = y + Math.sin(p) * h;
      const n = Math.max(3, Math.ceil(Math.PI * rr / (pen.tw * 3.4)));
      const band = Math.floor((p / (Math.PI / 2)) * (lats + 1));
      for (let k = 0; k <= n; k++) {
        const a = (k / n) * Math.PI, cell = Math.floor(((a - turn) / TAU) * merid + 64) + band;
        const hv = hash2(k + j * 97, 7);
        pen.px(x + Math.cos(a) * rr, py, z + Math.sin(a) * rr, hv < 0.04 ? glint : cell & 1 ? pane2 : pane, 1, 4);
      }
      if (p >= Math.PI / 2) break;
      p = Math.min(Math.PI / 2, p + (3.4 * pen.tw) / (r * Math.sin(p) * 0.766 + h * Math.cos(p) * 0.643 + 1e-3));
    }
  } else {
    // panes first (the leading is drawn over them): rows one texel apart, front half only
    for (let j = 0; j < rows; j += 2) {
      const p = Math.asin(Math.min(1, j / rows)), rr = Math.cos(p) * r, py = y + (j / rows) * h;
      const n = Math.max(3, Math.ceil(Math.PI * rr / (pen.tw * 2)));
      for (let k = 0; k <= n; k++) {
        const a = (k / n) * Math.PI;
        const hv = hash2(k + j * 97, 7);
        if (hv > dens + 0.35) continue;
        pen.px(x + Math.cos(a) * rr, py, z + Math.sin(a) * rr, hv < 0.06 ? glint : pane, 1, 2);
      }
    }
  }
  // leading: meridians (front half full, back half every other sample; a solid dome hides the back)
  // and latitude rings, a little outside the fill so it draws over it
  const lr = solid ? r + pen.tw : r;
  for (let m = 0; m < merid; m++) {
    const a = (m / merid) * TAU + turn, back = Math.sin(a) < 0;
    if (back && solid) continue;
    const n = Math.ceil((Math.PI / 2) * Math.max(r, h) / (pen.tw * (solid ? 1.4 : 1.1)));
    for (let k = 0; k <= n; k++) {
      if (back && k % 2) continue;
      const p = (k / n) * (Math.PI / 2), rr = Math.cos(p) * lr;
      pen.px(x + Math.cos(a) * rr, y + Math.sin(p) * (h + (lr - r)), z + Math.sin(a) * rr, lead, 0);
    }
  }
  for (let l = 1; l <= lats; l++) {
    const p = (l / (lats + 1)) * (Math.PI / 2);
    pen.ring(x, y + Math.sin(p) * (h + (lr - r)), z, Math.cos(p) * lr, lead, 0, solid ? FRONT : null);
  }
  pen.ring(x, y + 0.03, z, r, o.baseRGB || pane, 1, solid ? THICK : null);
  pen.ring(x, y + 0.03, z, r + pen.tw * (solid ? 2 : 1), lead, 0, solid ? FRONT : null); // the dome hides the back
}
const FRONT = { from: 0, to: Math.PI }, THICK = { size: 2 };
const SHELL = { r: 0, h: 0, turn: 0 };
export function shell(pen, x, y, z, r, h, I, o) {
  if (!o.leadRGB) { o.leadRGB = rgbOf(o.lead); o.paneRGB = rgbOf(o.pane); o.pane2RGB = o.pane2 ? rgbOf(o.pane2) : null; o.glintRGB = rgbOf(o.glint || o.pane); o.baseRGB = o.base ? rgbOf(o.base) : null; o.hold = {}; }
  const ts = o.spin ? stepT(I.t, 5) : 0;
  SHELL.r = r; SHELL.h = h; SHELL.turn = (o.turn || 0) + ts * (o.spin || 0) / 5;
  pen.cached(o.hold, Math.round(r * 64) * 4096 + Math.round(h * 64) * 64 + (ts & 63), x, y, z, shellShape, SHELL, o);
}

// Rising glass panes (the first frames of Prism Dome): a ring of filled vertical panes up to height h.
export function panes(pen, x, y, z, r, h, I, o) {
  if (!o.leadRGB) { o.leadRGB = rgbOf(o.lead); o.paneRGB = rgbOf(o.pane); o.glintRGB = rgbOf(o.glint || o.pane); o.pane2RGB = o.pane2 ? rgbOf(o.pane2) : o.paneRGB; }
  const n = o.count ?? 14, lead = o.leadRGB, pane = o.paneRGB, glint = o.glintRGB, pane2 = o.pane2RGB;
  for (let m = 0; m < n; m++) {
    const a = (m / n) * TAU, b = a + (TAU / n);
    const top = h * (0.75 + 0.25 * hash2(m, 5)) * (o.jag ? 1 - 0.35 * hash2(m, o.jag) : 1);
    const rows = Math.max(1, Math.ceil(top / pen.tv));
    // every pane is filled solid with 4 px blocks (no holes: see shellShape), the edges are leading
    const cols = Math.max(2, Math.ceil(((b - a) * r) / (pen.tw * 3.8)));
    for (let j = 0; j <= rows; j++) {
      const py = y + (j / rows) * top;
      pen.px(x + Math.cos(a) * (r + pen.tw), py, z + Math.sin(a) * (r + pen.tw), lead, 0); // pane edge
      if (j % 3 === 0 && j < rows) {
        for (let s = 1; s < cols; s++) {
          const c = a + (b - a) * (s / cols);
          pen.px(x + Math.cos(c) * r, py, z + Math.sin(c) * r, (j * 3 + m * 5 + s) % 17 === 0 ? glint : m & 1 ? pane2 : pane, 1, 4);
        }
      }
    }
  }
  pen.ring(x, y + 0.03, z, r, pane, 1, PTHICK);
}
const PTHICK = { size: 2 };

// Moth wings on a billboard with teal eye spots (Lampsnuffer). open: 0 folded .. 1 spread.
const W_DARK = C('#3c2a5a'), W_MID = C('#8d74b8'), W_EYE0 = C('#c8fff4'), W_EYE1 = C('#4fe0d0'), W_EYE2 = C('#10131f'), W_BODY = C('#2a1d1c');
function wingShape(pen, x, y, z, rx) {
  const ry = 6, open = (rx - 3) / 7;
  for (const side of SIDES) {
    const cx = side * (rx + 1);
    for (let dy = -ry; dy <= ry; dy++) {
      for (let dx = -rx; dx <= rx; dx++) {
        const e = (dx * dx) / (rx * rx + 0.1) + (dy * dy) / (ry * ry);
        if (e > 1.05) continue;
        const ex = dx - side * Math.round(rx * 0.1), d = Math.sqrt(ex * ex + dy * dy);
        let c = e > 0.65 ? W_DARK : W_MID, g = 0;
        if (open > 0.4 && d <= 2.8) { c = d <= 1.2 ? W_EYE0 : d <= 2.1 ? W_EYE1 : W_EYE2; g = c === W_EYE2 ? 0 : 1; }
        if (dy > ry - 2 && e > 0.5) c = W_DARK;
        pen.bb(x, y, z, cx + dx, dy, c, g);
      }
    }
  }
  for (let dy = -5; dy <= 3; dy++) pen.bb(x, y, z, 0, dy, dy > 1 ? W_EYE1 : W_BODY, dy > 1 ? 1 : 0);
  pen.bb(x, y, z, -1, 5, W_DARK); pen.bb(x, y, z, 1, 5, W_DARK); pen.bb(x, y, z, -2, 6, W_DARK); pen.bb(x, y, z, 2, 6, W_DARK);
}
const SIDES = [-1, 1], WINGS = {};
export function mothWings(pen, x, y, z, open, I) {
  const rx = Math.round(3 + 7 * open);
  pen.cached(WINGS, rx, x, y, z, wingShape, rx);
}

// Crown of roots round an empty centre with teal cracks (Elder Rising). grow: 0..1.
const R_INK = C('#23304a'), R_TEAL = C('#5ff2e0'), R_DEEP = C('#3d818c'), R_MOSS = C('#2f5a3a');
const R_BARK1 = C('#6a4a30'), R_TIP = C('#8a8f96'), R_GLOW = C('#9ffff0');
const rimCol = (a, k) => (k % 3 ? R_TEAL : R_DEEP);
// A thick line of size px blocks (2 texel steps): roots and other thin parts that stand off the ground
// keep their color inside the engine's 1 px outline.
function thick(pen, x0, y0, z0, x1, y1, z1, c0, c1, size) {
  const n = Math.max(1, Math.ceil(Math.max(Math.abs(x1 - x0) / pen.tw, Math.abs(y1 - y0) / pen.tv) / 2));
  for (let k = 0; k <= n; k++) { const t = k / n; pen.px(x0 + (x1 - x0) * t, y0 + (y1 - y0) * t, z0 + (z1 - z0) * t, t < 0.6 ? c0 : c1, 0, size); }
}
function rootShape(pen, x, y, z, r, grow) {
  pen.ring(x, y, z, r + pen.tw * 3, R_INK, 0);
  pen.ring(x, y + 0.01, z, r + pen.tw * 1.5, rimCol, 1, S2);
  pen.ring(x, y + 0.01, z, r - pen.tw * 0.5, R_TEAL, 1, S2);
  pen.ring(x, y, z, r - pen.tw * 2, R_MOSS, 0);
  // teal flame tongues along the rim: columns of 3 px blocks
  const nt = Math.ceil(TAU * r / (pen.tw * 3));
  for (let k = 0; k < nt; k++) {
    const a = (k / nt) * TAU, h = 1 + Math.floor(hash2(k, 11) * 3 * grow), px = x + Math.cos(a) * r, pz = z + Math.sin(a) * r;
    for (let j = 0; j < h; j++) pen.bb(px, y, pz, 0, 1 + j * 2, j === h - 1 && h > 2 ? R_GLOW : R_TEAL, 1, 3);
  }
  // cracks inside the ring: zigzags from the rim toward the centre
  for (let c = 0; c < 7; c++) {
    let a = (c / 7) * TAU + 0.3, d = r * 0.92;
    let px = x + Math.cos(a) * d, pz = z + Math.sin(a) * d;
    for (let s = 0; s < 6; s++) {
      a += (hash2(c, s) - 0.5) * 1.2; d *= 0.78;
      const nx = x + Math.cos(a) * d, nz = z + Math.sin(a) * d;
      pen.line(px, y + 0.01, pz, nx, y + 0.01, nz, R_TEAL, 1);
      px = nx; pz = nz;
    }
  }
  // roots: bent bark spikes leaning out (3 px thick, a 2 px fork), grown from the first frame
  const n = 12, H = 1.1 * grow;
  for (let m = 0; m < n; m++) {
    const a = (m / n) * TAU + hash2(m, 9) * 0.3, cx = Math.cos(a), cz = Math.sin(a);
    const h = H * (0.7 + 0.5 * hash2(m, 2)), lean = 0.25 + 0.2 * hash2(m, 4);
    const bx = x + cx * r, bz = z + cz * r;
    const tx = bx + cx * lean, tz = bz + cz * lean;
    thick(pen, bx, y, bz, tx, y + h, tz, R_BARK1, R_TIP, 3);
    if (h > 0.4) { // fork
      const fy = y + h * 0.6, fx = bx + cx * lean * 0.6, fz = bz + cz * lean * 0.6, s = m % 2 ? 1 : -1;
      thick(pen, fx, fy, fz, fx - cz * 0.3 * s + cx * 0.15, fy + h * 0.3, fz + cx * 0.3 * s + cz * 0.15, R_BARK1, R_TIP, 2);
    }
  }
}
const ROOTS = {};
export function rootRing(pen, x, y, z, r, grow, I) {
  const g = Math.round(Math.min(1, grow) * 10);
  pen.cached(ROOTS, Math.round(r * 64) * 16 + g, x, y, z, rootShape, r, g / 10);
}

// Flat sound ring with a violet band (Grand Chord, Echo Note). band: width in tiles (0: thin ring only).
// The band is rows of 2 px violet blocks between two cyan edges, at least 2 px wide (CR-style 18).
const S_CYAN = C('#5ff2e0'), S_V0 = C('#b07aff'), S_V1 = C('#6a4a9a'), S_V2 = C('#3c2a5a');
const SIZE2 = { size: 2 }, SIZE3 = { size: 3 };
function soundShape(pen, x, y, z, r, rows) {
  pen.ring(x, y + 0.01, z, r, S_CYAN, 1, SIZE3);
  if (rows > 0) {
    const band = rows * pen.tw * 2;
    for (let j = 0; j < rows; j++) {
      const rr = r - pen.tw * 2.5 - j * pen.tw * 2;
      pen.ring(x, y, z, rr, j === rows - 1 ? S_V2 : j % 2 ? S_V1 : S_V0, j === rows - 1 ? 0 : 1, SIZE2);
    }
    pen.ring(x, y + 0.01, z, r - band - pen.tw * 3, S_CYAN, 1, SIZE3);
  }
}
export function soundRing(pen, x, y, z, r, band, I, o) {
  const rows = band <= 0 ? 0 : Math.max(1, Math.round(band / (pen.tw * 2)));
  const h = o && o.hold ? o.hold : (soundRing.hold || (soundRing.hold = {}));
  pen.cached(h, Math.round(r * 32) * 256 + rows, x, y, z, soundShape, r, rows);
}

// Orbiting crystal shards on a ring (Grand Chord): count shards at radius r, bobbing. A fat crystal 7 px
// wide and 13 tall, so the engine's outline (it darkens the shard's border pixels) leaves a cyan core.
const SH_CORE = C('#5ff2e0'), SH_EDGE = C('#5ff2e0'), SH_LIT = C('#c8fff4');
export function orbitShards(pen, x, y, z, r, I, count = 3, speed = 1.3) {
  for (let k = 0; k < count; k++) {
    const a = I.t * speed + (k / count) * TAU, bob = Math.round(Math.sin(I.t * 4 + k) * 1.5);
    const sx = x + Math.cos(a) * r, sy = y + 0.5 + bob * pen.tv, sz = z + Math.sin(a) * r;
    for (let dy = -6; dy <= 6; dy++) {
      const w = Math.min(3, 6 - Math.abs(dy));
      for (let dx = -w; dx <= w; dx++) pen.bb(sx, sy, sz, dx, dy, dx === -1 && dy > -4 && dy < 3 ? SH_LIT : Math.abs(dx) === w ? SH_EDGE : SH_CORE, 1);
    }
  }
}

// A molten or lava pool: dithered disc with a dark crust edge and stepped bubbles.
const LAVA = rgbList(['#fff1c9', '#ffb02e', '#ff6a1f', '#a8301a']);
let lavaCols = LAVA;
const lavaColor = (d, gx, gz) => {
  const h = hash2(Math.round(gx * 14) + lavaF * 13, Math.round(gz * 14));
  return d < 0.45 && h > 0.8 ? lavaCols[0] : d < 0.7 ? lavaCols[h > 0.5 ? 1 : 2] : lavaCols[h > 0.6 ? 2 : 3];
};
let lavaF = 0;
function lavaShape(pen, x, y, z, r, f) {
  lavaF = f;
  pen.ring(x, y, z, r, LEAD_DARK, 0);
  pen.disc(x, y + 0.01, z, r * 0.95, lavaColor, 1, 0.55, 3);
}
const LAVA_HOLD = new Map();
export function lavaPool(pen, x, y, z, r, u, I, colors) {
  const f = stepT(I.t, 6), shrink = u > 0.8 ? 1 - (u - 0.8) / 0.2 * 0.5 : 1;
  const cols = colors ? (colors.rgb || (colors.rgb = rgbList(colors))) : LAVA;
  let h = LAVA_HOLD.get(cols);
  if (!h) { h = {}; LAVA_HOLD.set(cols, h); }
  lavaCols = cols;
  pen.cached(h, (f & 1023) * 4096 + Math.round(r * shrink * 64), x, y, z, lavaShape, r * shrink, f);
}

// An arc slash (claws, Maul): pixels on an arc in front of the unit, sweeping over u.
export function slash(pen, x, y, z, r, I, u, o) {
  if (!o.rgb) o.rgb = rgbList(o.colors);
  const cs = o.rgb;
  const base = Math.atan2(I.dz, I.dx), half = (o.angle ?? 90) * Math.PI / 360;
  const a0 = base - half, a1 = a0 + 2 * half * Math.min(1, u * 1.6);
  const n = Math.ceil((a1 - a0) * r / (pen.tw * 0.8));
  const lift = o.lift ?? 0.6;
  for (let k = 0; k <= n; k++) {
    const a = a0 + (a1 - a0) * (k / Math.max(1, n));
    const t = k / Math.max(1, n);
    pen.px(x + Math.cos(a) * r, y + lift + t * 0.2, z + Math.sin(a) * r, t > 0.8 ? cs[0] : t > 0.4 ? cs[1] : cs[2], 1);
    if (o.thick) pen.px(x + Math.cos(a) * (r - pen.tw * 1.2), y + lift + t * 0.2, z + Math.sin(a) * (r - pen.tw * 1.2), cs[2], 0);
  }
}

// A light beam from the source along the cast direction (Lens Beam): white core, amber edges.
export function beam(pen, x, y, z, len, I, u, o) {
  const ex = x + I.dx * len, ez = z + I.dz * len, px = -I.dz * pen.tw * 1.1, pz = I.dx * pen.tw * 1.1;
  const thin = u > 0.6 ? 1 : 0;
  pen.line(x, y, z, ex, y, ez, o.core, 1);
  if (!thin) {
    pen.line(x + px, y, z + pz, ex + px, y, ez + pz, o.edge, 1);
    pen.line(x - px, y, z - pz, ex - px, y, ez - pz, o.edge, 1);
  }
  pen.line(x + px * 2, y - pen.tv, z + pz * 2, ex + px * 2, y - pen.tv, ez + pz * 2, o.dark, 0, 2);
}

// A streak from the source to the target (dives, blinks): head at u, tail behind.
let stO = null;
const streakCol = (t, k) => (t > 0.85 ? stO.head : k % 3 === 0 && stO.dots ? stO.dots : stO.body);
export function streak(pen, I, x0, y0, z0, x1, y1, z1, u, o) {
  const h = Math.min(1, u), t0 = Math.max(0, h - (o.tail ?? 0.6));
  const ax = x0 + (x1 - x0) * t0, ay = y0 + (y1 - y0) * t0, az = z0 + (z1 - z0) * t0;
  const bx = x0 + (x1 - x0) * h, by = y0 + (y1 - y0) * h, bz = z0 + (z1 - z0) * h;
  stO = o;
  pen.line(ax, ay, az, bx, by, bz, streakCol, 1);
  pen.line(ax, ay - pen.tv, az, bx, by - pen.tv, bz, o.edge, 0, 1);
}

// Root wrap round a unit's feet (Root Snare hit, Molten Bead root): bent spikes on a small ring.
let wrapC = null;
const wrapCol = (t) => (t < 0.5 ? wrapC[0] : t < 0.85 ? wrapC[1] : wrapC[2]);
export function wrap(pen, x, y, z, r, I, colors) {
  const n = 7, g = colors.glow === true ? 1 : 0;
  wrapC = colors;
  for (let m = 0; m < n; m++) {
    const a = (m / n) * TAU + 0.4, cx = Math.cos(a), cz = Math.sin(a), h = 0.45 + 0.35 * hash2(m, 1);
    pen.line(x + cx * r, y, z + cz * r, x + cx * r * 0.6, y + h, z + cz * r * 0.6, wrapCol, g);
  }
  pen.ring(x, y + 0.02, z, r, colors[1], g);
}

// The Regent's Ember mark (BIBLE 6.2): a small stepped ember crown over the head while the buff runs.
// A band 3 px tall with five spires 3 px wide (the engine's 1 px outline gives the dark edge and leaves
// the warm middle); the spire tips flicker at 6 steps a second.
const CR_BAND = C('#5a2e22'), CR_GOLD = C('#ffd27a'), CR_HOT = C('#fff1c9'), CR_EMB = C('#ff8a2a');
function crownShape(pen, x, y, z, f) {
  for (let dx = -7; dx <= 7; dx++) {
    pen.bb(x, y, z, dx, -1, CR_BAND, 0);
    pen.bb(x, y, z, dx, 0, dx % 3 === 0 ? CR_GOLD : CR_EMB, 1);
    pen.bb(x, y, z, dx, 1, CR_EMB, 1);
  }
  for (let p = -2; p <= 2; p++) {
    const h = (p === 0 ? 5 : Math.abs(p) === 1 ? 4 : 3) + (hash2(p + 3, f) > 0.6 ? 1 : 0);
    for (let j = 2; j <= h + 1; j++) {
      const w = j > h ? 0 : 1, c = j > h ? CR_HOT : j >= h - 1 ? CR_GOLD : CR_EMB;
      for (let dx = -w; dx <= w; dx++) pen.bb(x, y, z, p * 3 + dx, j, c, 1);
    }
  }
}
const CROWN = {};
export function emberCrown(pen, x, y, z, I) {
  const f = stepT(I.t, 6) & 7;
  pen.cached(CROWN, f, x, y, z, crownShape, f);
}
