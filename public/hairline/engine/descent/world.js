// Procedural worlds of the descent. Each builder fills a Painter with boxes, polygons and spheres.
// All sizes are nm. Sizes with a SCALE.md row come from scale.js. Sizes marked "drawn" are picture values with no
// source: they are not printed on the screen and must not go into the codex.
// All noise comes from hash(seed, ...), so a frame depends only on (seed, t).
// Origin of every world: the point under the hero's feet.
//
// Round 5. Each tier is drawn as the room it ends in, with that room's colours:
//   tier A  the package: a copper bond pad with grains, the cut end of a hair, a gold ball bond (buildPackage)
//   tier B  the plan room, as one cell of a field of cells (buildCells, data in target.js PLAN)
//   tier C  the solid room: the slab and the stack over a teal backdrop (buildSolid, data in target.js SOLID)
//   tier D  the silicon lattice (buildLattice, a stub)
// A hop ends by zooming into one cell that has the room's outline at the room's place. Then the room's detail is
// printed in over the last 20 ticks (st.printQ), so the last frame is the room and the cut to it is a dissolve.
// The builders allocate nothing: options are cached frozen objects and points go into the painter's buffers.
// Sources: the parallax by zoom rate is the layer trick of multiplane animation, used here on scale in place of
// pan. The cuticle of the hair is drawn as rows of overlapping scales, the usual way to draw a hair shaft under a
// microscope; here the rows run round the cut end, which a real cut end does not show (a drawn value).
// The copper grains with dark boundaries follow a metallographic picture of etched copper. No single talk or
// shader was adapted.
import { SCALE, SCREEN, LEAD_IN, TIERS } from './scale.js';
import { windowFor, NO } from './project.js';
import { ramp } from './colors.js';
import { PLAN, SOLID, solidArrival } from './target.js';

// Integer hash to [0,1). Same inputs, same output, on every machine.
export function hash(seed, a, b = 0, c = 0) {
  let h = (seed ^ 0x9e3779b9) >>> 0;
  h = Math.imul(h ^ (a | 0), 0x85ebca6b); h ^= h >>> 13;
  h = Math.imul(h ^ (b | 0), 0xc2b2ae35); h ^= h >>> 16;
  h = Math.imul(h ^ (c | 0), 0x27d4eb2f); h ^= h >>> 15;
  return (h >>> 0) / 4294967296;
}

// ---------------------------------------------------------------- option presets (made once, frozen)
const BO = new Map();
const NOL = 1, NOCAST = 2, RECV = 4;     // box flags: no outline, no key shadow from it, takes the key shadow
// Box options. A shade of -1 means: by the face normal.
function bo(shade = -1, top = -1, flags = 0, minOutline = 0, ySh = -1, xSh = -1, emisRamp = -1, emisK = 0) {
  const key = (shade + 1) + 5 * (top + 1) + 25 * flags + 200 * minOutline + 3200 * (ySh + 1) + 16000 * (xSh + 1) + 80000 * (emisRamp + 1) + 400000 * Math.round(emisK * 10);
  let o = BO.get(key);
  if (!o) {
    o = {};
    if (shade >= 0) o.shade = shade; if (top >= 0) o.topShade = top; if (ySh >= 0) o.yShade = ySh; if (xSh >= 0) o.xShade = xSh;
    if (flags & NOL) o.outline = false; if (flags & NOCAST) o.cast = false; if (flags & RECV) o.receive = true;
    if (minOutline) o.minOutline = minOutline; if (emisRamp >= 0) { o.emisRamp = emisRamp; o.emisK = emisK; }
    BO.set(key, Object.freeze(o));
  }
  return o;
}
const FLAT = bo(-1, -1, NOL | NOCAST);                        // a flat mark on a surface
const FLOOR = bo(-1, -1, NOL | NOCAST | RECV);                // a piece of floor: takes the key shadow
const PY = Object.freeze({ ny: 1 }), PYO = Object.freeze({ ny: 1, outline: true, minOutline: 9 });
const PZ = NO, PZR = Object.freeze({ receive: true });
const DISC = Object.freeze({ flat: true });
const GLOW = Object.freeze({ emisRamp: 2, emisK: 0.5 });
// The glow of a lit part while the camera goes into it: full while one room px is under 1.5 screen px, none from 4.
// A glow plate that fills half the screen would put its halo on the panels of the HUD. Steps of 0.1 (bo caches them).
const glowK = (k, px) => Math.round(k * Math.max(0, Math.min(1, (4 - px) / 2.5)) * 10) / 10;
const W1 = { x0: 0, x1: 0, y0: 0, y1: 0 }, W2 = { x0: 0, x1: 0, y0: 0, y1: 0 }, CL = { x0: 0, x1: 0, y0: 0, y1: 0 };
// The screen window on the world, cut to the painter's clip. False when nothing is left.
function winOf(P, cam, zlo, zhi, margin, out) {
  windowFor(cam, zlo, zhi, margin, out);
  const c = P.clip;
  if (c) { if (out.x0 < c.x0) out.x0 = c.x0; if (out.x1 > c.x1) out.x1 = c.x1; if (out.y0 < c.y0) out.y0 = c.y0; if (out.y1 > c.y1) out.y1 = c.y1; }
  return out.x1 > out.x0 && out.y1 > out.y0;
}
// A flat rectangle on the plane z (a box with no thickness: only its top face is drawn).
function flat(P, x0, x1, y0, y1, z, mat, layer, shade, recv) { P.box(x0, x1, y0, y1, z - 0.001, z, mat, layer, bo(-1, shade, NOL | NOCAST | (recv ? RECV : 0))); }

// ---------------------------------------------------------------- the package: lead-in and hop 0 before the swap
// Side view of the opened package. The hero stands on a bond pad. Behind it, the cut end of a hair lies on the pad
// (the 70 um reference of the lead-in), and to the left a gold ball bond with its 25 um wire.
// HAIR.y: the cut face is 3 um behind the hero. HAIR.x: the hair lies 10 um to the right, so at tier A the hero
// stands under the curve of the hair. row, scale and medulla are drawn values (cuticle scales).
export const HAIR = Object.freeze({ r: SCALE.hairNm / 2, x: 10000, y: -3000, row: 3500, scale: 8000, medulla: 5000 });
export const BALL = Object.freeze({ x: -62000, y: -3000, w: SCALE.ballNm, h: 30000, wire: SCALE.wireNm });
const PAD = Object.freeze({ x0: -90000, x1: 50000, top: 0, thick: 3200 });
const STACK = Object.freeze({ x0: -200000, x1: 200000, y0: -80000, y1: 20000, bottom: -60000 });
export const GRAIN = 1500;                           // copper grain on the pad top (drawn)

export function buildPackage(P, cam, st, seed) {
  const s = cam.s;
  const X0 = STACK.x0, X1 = STACK.x1, Y0 = STACK.y0, Y1 = STACK.y1;
  const side = cam.sp < 0.9;                       // the cut face of the stack is seen until the camera is nearly in plan
  // The die body and the dielectric of the wiring stack. The cross section shows on the +y face.
  P.box(X0, X1, Y0, Y1, STACK.bottom, -9400, 'bulk', 0, bo(2, -1, NOL));
  P.box(X0, X1, Y0, Y1, -9400, -3200, 'diel', 0, NO);
  if (side) {
    const w = windowFor(cam, -12000, 0, 1.25, W1);
    const F = Y1 - 10;
    // Silicon: flat bands that get darker with depth (stepped shading of a large face).
    P.box(X0, X1, F, Y1, -22000, -9400, 'bulk', 1, bo(3, -1, NOL));
    P.box(X0, X1, F, Y1, -9700, -9400, 'diel', 1, bo(3, -1, NOL));
    // Fine layers: seven thin metal lines, 100 nm each (drawn). Under 1.5 px they are one flat band.
    if (100 / s >= 1.5) { for (let k = 0; k < 7; k++) P.box(w.x0, w.x1, F, Y1, -9300 + k * 200, -9200 + k * 200, 'metal', 1, bo(k % 2 ? 1 : 0, -1, NOL)); }
    else P.box(w.x0, w.x1, F, Y1, -9300, -8000, 'metal', 1, bo(0, -1, NOL));
    // Lower vias (1 um wide, 3 um pitch) and a wide wire layer above them.
    if (1000 / s >= 1.5) {
      for (let i = Math.floor(w.x0 / 3000); i <= Math.ceil(w.x1 / 3000); i++) {
        if (hash(seed, i, 31) < 0.25) continue;
        P.box(i * 3000 - 500, i * 3000 + 500, F, Y1, -8000, -7000, 'metal', 1, bo(1, -1, NOL));
      }
    }
    for (let i = Math.floor(w.x0 / 12000) - 1; i <= Math.ceil(w.x1 / 12000); i++) {
      const a = i * 12000 + hash(seed, i, 32) * 2000, len = 7000 + Math.floor(hash(seed, i, 33) * 3) * 1500;
      P.box(a - 250, a + len + 250, F, Y1, -7150, -5850, 'barrier', 1, bo(0, -1, NOL));
      P.box(a, a + len, F, Y1, -7000, -6000, 'metal', 2, bo(-1, -1, 0, 6));
      if (300 / s >= 1) P.box(a, a + len, Y1 - 5, Y1, -6300, -6000, 'metal', 3, bo(3, -1, NOL));   // a lit top edge
    }
    // Top vias: copper columns with a barrier skin, 6 um pitch.
    const vp = 6000;
    for (let i = Math.floor(w.x0 / vp); i <= Math.ceil(w.x1 / vp); i++) {
      const cx = i * vp + (hash(seed, i, 1) - 0.5) * 600;
      const bw = 2000 + Math.round(hash(seed, i, 2) * 3) * 400;
      if (cx < PAD.x0 || cx > PAD.x1) continue;
      P.box(cx - bw / 2 - 300, cx + bw / 2 + 300, F, Y1, -6000, -3200, 'barrier', 1, bo(0, -1, NOL));
      P.box(cx - bw / 2, cx + bw / 2, F, Y1, -6000, -3200, 'metal', 2, bo(1, -1, 0, 8));
      if (bw / s >= 6) P.box(cx - bw / 2, cx - bw / 2 + bw * 0.3, Y1 - 5, Y1, -6000, -3200, 'metal', 3, bo(2, -1, NOL));
    }
  }
  // The pad: copper, with a barrier under it. Its top is the dark copper of the grain boundaries: the grains are
  // drawn on it a little smaller than their cells. Its cut face has three flat steps.
  P.box(PAD.x0, PAD.x1, Y0, Y1, -PAD.thick, 0, 'metal', 3, bo(1, 0));
  if (side) {
    P.box(PAD.x0, PAD.x1, Y1 - 5, Y1, -Math.max(500, 2 * s), 0, 'metal', 4, bo(3, -1, NOL));
    P.box(PAD.x0, PAD.x1, Y1 - 5, Y1, -PAD.thick, -PAD.thick + 900, 'metal', 4, bo(0, -1, NOL));
    P.box(PAD.x0, PAD.x1, Y1 - 5, Y1, -PAD.thick - 300, -PAD.thick, 'barrier', 4, bo(1, -1, NOL));
    // Grain boundaries in the cut face of the pad: short dark lines, one for each grain (1.5 um, drawn).
    if (GRAIN / s >= 8) {
      const w = windowFor(cam, -PAD.thick, 0, 1.25, W1);
      for (let i = Math.floor(Math.max(w.x0, PAD.x0) / GRAIN); i <= Math.ceil(Math.min(w.x1, PAD.x1) / GRAIN); i++) {
        const gx = i * GRAIN + (hash(seed, i, 41) - 0.5) * 700, lean = (hash(seed, i, 42) - 0.5) * 900;
        P.quad(gx - 60, Y1, -PAD.thick + 900, gx + 60, Y1, -PAD.thick + 900, gx + 60 + lean, Y1, -500, gx - 60 + lean, Y1, -500, 'metal', 5, 0, PY);
        // The grain to the right of this boundary: one flat copper step for each grain (two steps by turns of a hash).
        const hx2 = (i + 1) * GRAIN + (hash(seed, i + 1, 41) - 0.5) * 700, ln2 = (hash(seed, i + 1, 42) - 0.5) * 900, v = hash(seed, i, 43);
        if (v < 0.62) P.quad(gx + 60, Y1, -PAD.thick + 900, hx2 - 60, Y1, -PAD.thick + 900, hx2 - 60 + ln2, Y1, -500, gx + 60 + lean, Y1, -500, 'metal', 4.5, v < 0.3 ? 2 : 0, PY);
      }
    }
  }
  // Passivation on both sides of the pad opening. It stands 1 um above the pad (drawn).
  P.box(PAD.x1, X1, Y0, Y1, -3200, 1000, 'diel', 3, bo(3, 3));
  P.box(X0, PAD.x0, Y0, Y1, -3200, 1000, 'diel', 3, bo(3, 3));
  if (cam.sp > 0.025) padGrains(P, cam, st, seed);
  if (side) { buildHairFace(P, cam, seed); buildBall(P, cam); }
}

// Grains on the pad top (seen when the camera tilts). Hex cells, 1.5 um (drawn). Each grain is one flat colour of
// three copper steps, and between the grains the dark copper of the pad shows: the grain boundaries.
// The lit pool: a grain close to the hero is a step lighter. Far from the hero the copper goes to the dark step and
// then to the teal of the passivation (palette fog), so the far field is not one flat orange.
function padGrains(P, cam, st, seed) {
  const s = cam.s, g = GRAIN, dx = g * 1.5, dy = g * Math.sqrt(3);
  const win = windowFor(cam, 0, 0, 1.1, W1);
  const xa = Math.max(win.x0, PAD.x0), xb = Math.min(win.x1, PAD.x1 - 200);
  const ya = Math.max(win.y0, STACK.y0), yb = Math.min(win.y1, STACK.y1);
  const big = g / s >= 55, k = g / s >= 6 ? 0.88 : 0.94;
  const far = Math.max(185, 3.2 * g / s);          // px from the hero where the copper goes dark: at least three grains out
  for (let q = Math.floor(xa / dx) - 1; q <= Math.ceil(xb / dx) + 1; q++) {
    for (let r = Math.floor(ya / dy - q / 2) - 1; r <= Math.ceil(yb / dy - q / 2) + 1; r++) {
      const cx = q * dx + (hash(seed, q, r, 3) - 0.5) * g * 0.5;
      const cy = (r + q / 2) * dy + (hash(seed, q, r, 4) - 0.5) * g * 0.5;
      if (cx < xa - g || cx > xb + g || cy < ya - g || cy > yb + g) continue;
      // Distance from the hero on the screen. The band between two zones is jittered by a hash: the only dither.
      const dpx = Math.hypot(cx, cy * cam.sp) / s + (hash(seed, q, r, 5) - 0.5) * 22;
      const v = hash(seed, q, r, 8);
      let mat = 'metal', sh = v < 0.3 ? 1 : v < 0.8 ? 2 : 3;      // three copper steps, by the grain
      if (dpx < 60) sh = Math.min(3, sh + 1);                    // the lit pool
      else if (dpx > far * 1.36) { mat = 'diel'; sh = v < 0.5 ? 2 : 3; } // the far field: teal
      else if (dpx > far) sh = 1;                                // before it: the dark copper step
      P.polyBegin(mat, 4, sh, PZR);
      for (let i = 0; i < 6; i++) { const a = i * Math.PI / 3, rr = g * k * (0.92 + 0.16 * hash(seed, q * 7 + i, r, 9)); P.v(cx + Math.cos(a) * rr, cy + Math.sin(a) * rr, 0); }
      P.polyEnd();
      // A twin line inside a grain, when the grain is large: new detail at about 25 nm per px.
      if (big && mat === 'metal' && hash(seed, q, r, 6) < 0.6) {
        const a = hash(seed, q, r, 7) * Math.PI, ux = Math.cos(a) * g * 0.55, uy = Math.sin(a) * g * 0.55;
        P.cap(cx - ux, cy - uy, 0, cx + ux, cy + uy, 0, 60, 'metal', 5, Math.max(0, sh - 1), NO);
      }
    }
  }
}

// The lamp of the round faces: upper left.
const LX = -0.55, LZ = 0.83;

// An ellipse in the plane y = const, as a stack of flat bands.
function ellipse(P, cx, y, cz, rx, rz, mat, layer, shade, bands = 12) {
  for (let i = 0; i < bands; i++) {
    const t0 = -1 + 2 * i / bands, t1 = -1 + 2 * (i + 1) / bands;
    const w0 = rx * Math.sqrt(Math.max(0, 1 - t0 * t0)), w1 = rx * Math.sqrt(Math.max(0, 1 - t1 * t1));
    const lap = i ? rz * 0.02 : 0;                 // bands overlap a little, so rounding leaves no gap between them
    P.quad(cx - w0, y, cz + t0 * rz - lap, cx + w0, y, cz + t0 * rz - lap, cx + w1, y, cz + t1 * rz, cx - w1, y, cz + t1 * rz, mat, layer, shade, PY);
  }
}

// The cut end of the hair, 70 um across. Round 5: the face is drawn as rows of overlapping cuticle scales that
// follow the curve of the rim, row inside row down to the medulla. Each scale is one flat colour: one of two
// browns by the scale, a step down on the side away from the lamp and the light brown in a highlight band at the
// upper left. The free edge of a scale (toward the centre) is a thin line: tan in the highlight band, dark elsewhere.
function buildHairFace(P, cam, seed) {
  const s = cam.s, R = HAIR.r, hx = HAIR.x, hy = HAIR.y, cz = R, W = HAIR.row;
  if (cam.ax + (hx - R) / s > SCREEN.w + 8 || cam.ax + (hx + R) / s < -8 || cam.ay - 2 * R * cam.cp / s > SCREEN.h + 8) return;
  const o = Math.max(1.2 * s, 150);
  ellipse(P, hx, hy, cz, R + o, R + o, 'ink', 6, 0, 28);        // the outline of the whole hair, 1 px
  ellipse(P, hx, hy, cz, R, R, 'hair', 6.5, 0, 28);             // the ground under the scales
  const rows = Math.floor((R - HAIR.medulla) / W);
  const edge = Math.max(s, 220), fine = W / s >= 26;
  const m = 30;
  for (let k = rows - 1; k >= 0; k--) {                         // from the centre outward: an outer row overlaps the one inside it
    const r1 = R - k * W, r0 = r1 - W, rm = (r0 + r1) / 2;
    const n = Math.max(6, Math.round(2 * Math.PI * rm / HAIR.scale)), da = 2 * Math.PI / n;
    const lay = 7 + (rows - k) * 0.02;
    for (let i = 0; i < n; i++) {
      const a = (i + (k % 2) * 0.5 + (hash(seed, i, k, 50) - 0.5) * 0.3) * da, b = a + da, am = a + da / 2;
      const ca = Math.cos(a), sa = Math.sin(a), cb = Math.cos(b), sb = Math.sin(b);
      const px = cam.ax + (hx + Math.cos(am) * rm) / s, py = cam.ay - (cz + Math.sin(am) * rm) * cam.cp / s;
      const mm = m + W / s + rm * da / s;
      if (px < -mm || px > SCREEN.w + mm || py < -mm || py > SCREEN.h + mm) continue;
      const f = (Math.cos(am) * LX + Math.sin(am) * LZ) * rm / R;          // -1 away from the lamp .. 1 toward it
      const band = f > 0.3 + (hash(seed, i, k, 51) - 0.5) * 0.08 && f < 0.72;
      let sh = hash(seed, i, k, 52) < 0.34 ? 2 : 1;
      if (band) sh = 2; else if (f < -0.3 + (hash(seed, i, k, 53) - 0.5) * 0.1) sh -= 1;
      // The scale: its root is on the outer radius, its free edge bulges toward the centre.
      const q1 = a + da * 0.25, q2 = a + da * 0.75, rs = r0 + W * 0.3, rt = r0 - W * 0.28;
      const c1 = Math.cos(q1), s1 = Math.sin(q1), c2 = Math.cos(q2), s2 = Math.sin(q2);
      P.polyBegin('hair', lay, sh, PY);
      P.v(hx + ca * r1, hy, cz + sa * r1); P.v(hx + cb * r1, hy, cz + sb * r1); P.v(hx + cb * rs, hy, cz + sb * rs);
      P.v(hx + c2 * rt, hy, cz + s2 * rt); P.v(hx + c1 * rt, hy, cz + s1 * rt); P.v(hx + ca * rs, hy, cz + sa * rs);
      P.polyEnd();
      // Free edge and one side: thin lines, so each scale is a shape of its own.
      const es = band ? 3 : (sh === 0 ? 1 : 0), re = rt + edge;
      P.quad(hx + c1 * rt, hy, cz + s1 * rt, hx + c2 * rt, hy, cz + s2 * rt, hx + c2 * re, hy, cz + s2 * re, hx + c1 * re, hy, cz + s1 * re, 'hair', lay + 0.01, es, PY);
      const tx = -sa * edge, tz = ca * edge;
      P.quad(hx + ca * rs, hy, cz + sa * rs, hx + ca * r1, hy, cz + sa * r1, hx + ca * r1 + tx, hy, cz + sa * r1 + tz, hx + ca * rs + tx, hy, cz + sa * rs + tz, 'hair', lay + 0.01, sh === 0 ? 1 : 0, PY);
      // Ridges along a scale: new detail from about 130 nm per px (drawn).
      if (fine) {
        for (let j = 1; j <= 3; j++) {
          const rr = r0 + W * (0.2 + 0.2 * j), w2 = Math.max(s, 90);
          P.quad(hx + c1 * rr, hy, cz + s1 * rr, hx + c2 * rr, hy, cz + s2 * rr, hx + c2 * (rr + w2), hy, cz + s2 * (rr + w2), hx + c1 * (rr + w2), hy, cz + s1 * (rr + w2), 'hair', lay + 0.01, Math.max(0, sh - 1), PY);
        }
      }
      // Pits and flecks on a scale: short marks, 0.9 um long (drawn). New detail from about 90 nm per px.
      if (W / s >= 38) {
        const nf = W / s >= 60 ? 20 : 7;                       // more of them from about 60 nm per px
        for (let j = 0; j < nf; j++) {
          const ang = a + da * (0.08 + 0.84 * hash(seed, i * 9 + j, k, 54)), rr = r0 + W * (0.12 + 0.76 * hash(seed, i * 9 + j, k, 55)), w2 = Math.max(s, 110), dl = 450 / rr;
          const e1 = Math.cos(ang - dl), f1 = Math.sin(ang - dl), e2 = Math.cos(ang + dl), f2 = Math.sin(ang + dl);
          P.quad(hx + e1 * rr, hy, cz + f1 * rr, hx + e2 * rr, hy, cz + f2 * rr, hx + e2 * (rr + w2), hy, cz + f2 * (rr + w2), hx + e1 * (rr + w2), hy, cz + f1 * (rr + w2), 'hair', lay + 0.012, j & 1 ? Math.min(2, sh + 1) : Math.max(0, sh - 1), PY);
        }
      }
    }
  }
  ellipse(P, hx, hy, cz, HAIR.medulla, HAIR.medulla, 'hair', 8, 0, 10);   // the medulla: the dark core
}

// The ball bond and its wire (gold). The ball is 45 um wide and the wire 25 um (SCALE.md). The ball height and
// the bend of the wire are drawn. Shading: flat steps, as a pixel art ball.
const WIRE_PATH = [-0, 0.8, 0, 22000, -6000, 40000, -20000, 58000, -44000, 74000, -80000, 84000];   // x offset, z (h * 0.8 or h + z)
const STRIPES = [[-1, 1, 'ink', 9, 0, 1], [-1, 1, 'gold', 10, 0, 0], [-1, 0.45, 'gold', 11, 1, 0], [-0.8, -0.05, 'gold', 12, 2, 0], [-0.62, -0.42, 'gold', 13, 3, 0]];
const NRM = [0, 0];
function wirePt(i, bx, h) { NRM[0] = bx + WIRE_PATH[i * 2]; NRM[1] = i === 0 ? h * 0.8 : h + WIRE_PATH[i * 2 + 1]; }
function buildBall(P, cam) {
  const s = cam.s, bx = BALL.x, by = BALL.y, w = BALL.w, h = BALL.h;
  if (cam.ax + (bx + w) / s < -8) return;
  const o = Math.max(1.2 * s, 150), rw = BALL.wire / 2, np = WIRE_PATH.length / 2;
  // The wire: up from the ball, then a bend to the left. Three flat stripes along it.
  for (let si = 0; si < STRIPES.length; si++) {
    const st = STRIPES[si], a = st[0], b = st[1], grow = st[5] * o;
    const ra = a * rw - (a < 0 ? grow : -grow), rb = b * rw + (b > 0 ? grow : -grow);
    for (let i = 0; i < np - 1; i++) {
      // normals of the two ends: the mean of the neighbouring segments keeps the stripes joined at a bend
      wirePt(Math.max(0, i - 1), bx, h); const p0x = NRM[0], p0z = NRM[1];
      wirePt(i, bx, h); const x0 = NRM[0], z0 = NRM[1];
      wirePt(i + 1, bx, h); const x1 = NRM[0], z1 = NRM[1];
      wirePt(Math.min(np - 1, i + 2), bx, h); const p3x = NRM[0], p3z = NRM[1];
      let dx = x1 - p0x, dz = z1 - p0z, l = Math.hypot(dx, dz); const n0x = dz / l, n0z = -dx / l;
      dx = p3x - x0; dz = p3z - z0; l = Math.hypot(dx, dz); const n1x = dz / l, n1z = -dx / l;
      P.quad(x0 + n0x * ra, by, z0 + n0z * ra, x0 + n0x * rb, by, z0 + n0z * rb, x1 + n1x * rb, by, z1 + n1z * rb, x1 + n1x * ra, by, z1 + n1z * ra, st[2], st[3], st[4], PY);
    }
  }
  // The ball: squashed on the pad.
  ellipse(P, bx, by, h / 2, w / 2 + o, h / 2 + o, 'ink', 14, 0);
  ellipse(P, bx, by, h / 2, w / 2, h / 2, 'gold', 15, 0);
  ellipse(P, bx - w * 0.03, by, h * 0.55, w * 0.44, h * 0.42, 'gold', 16, 1);
  ellipse(P, bx - w * 0.09, by, h * 0.63, w * 0.33, h * 0.3, 'gold', 17, 2);
  ellipse(P, bx - w * 0.17, by, h * 0.76, w * 0.12, h * 0.09, 'gold', 18, 3, 6);
}

// ---------------------------------------------------------------- the window: the next world, before the swap
// The window is a world rectangle on the surface under the hero. Closed (open 0) it is the screen of the next
// tier at its place: the hero stands at the end anchor of the hop inside it. For the hop to the plan room that is
// one cell (the room). Then every side moves out, by a log blend, until the window holds the whole screen at any
// camera angle (open 1), just before the swap. `out` is reused.
const WIN_FULL = 1160;                     // px from the anchor to each side when the window is full
const WR = { x0: 0, x1: 0, y0: 0, y1: 0 };
export function windowRect(hop, st, out = WR) {
  const m = st.windowOpen || 0, s1 = hop.s1, full = WIN_FULL * st.s;
  const ay = hop.to === 'plan' ? st.ay1 + 1 : st.ay1, hh = SCREEN.h;      // the plan camera is 1 px down the room
  const side = (c) => Math.pow(c * s1, 1 - m) * Math.pow(full, m);
  out.x0 = -side(st.ax1); out.x1 = side(SCREEN.w - st.ax1); out.y0 = -side(ay); out.y1 = side(hh - ay);
  return out;
}

// Draw the window: a stepped rim on the surface the hero stands on, a floor in the colour of the next world, and
// the next world inside (the caller draws it between windowBegin and windowEnd, cut to the window).
// In the side view the window is edge on and nothing of it shows. Returns false when it is not drawn.
export function windowBegin(P, cam, hop, st, floorMat, floorShade) {
  if (cam.sp < 0.05) return false;
  const w = windowRect(hop, st, CL), s = cam.s;
  const lip = Math.max(2 * s, (w.x1 - w.x0) * 0.012);
  // Rim: two flat frames. The outer one is dark, the inner one is lit on the far side (up the screen) and dark near.
  for (let f = 0; f < 2; f++) {
    const d0 = f ? 0 : lip, d1 = f ? lip : 2 * lip, mat = f ? 'barrier' : 'ink', far = bo(-1, f ? 3 : 0, NOL | NOCAST), near = bo(-1, f ? 1 : 0, NOL | NOCAST), layer = 17 + f;
    P.box(w.x0 - d1, w.x1 + d1, w.y0 - d1, w.y0 - d0, -1, 0, mat, layer, far);
    P.box(w.x0 - d1, w.x1 + d1, w.y1 + d0, w.y1 + d1, -1, 0, mat, layer, near);
    P.box(w.x0 - d1, w.x0 - d0, w.y0 - d0, w.y1 + d0, -1, 0, mat, layer, far);
    P.box(w.x1 + d0, w.x1 + d1, w.y0 - d0, w.y1 + d0, -1, 0, mat, layer, near);
  }
  // A full window is the whole screen: its floor is the clear colour of the frame, so no floor is drawn.
  if (!(st.windowOpen >= 1)) P.box(w.x0, w.x1, w.y0, w.y1, -2, -1, floorMat, 19, bo(-1, floorShade, NOL | NOCAST));
  P.clip = CL;
  return true;
}
export function windowEnd(P) { P.clip = null; P.floorZ = null; }

// ---------------------------------------------------------------- tier B: the plan room as one cell of many
// One room px is 5 nm (TIERS.B). The cell is the room: 480 x 272 px, so 2.4 um x 1.36 um. fx, fy: the room px
// under the hero's feet (the anchor of the hop, plus the plan camera's 1 px). Cell (0,0) is the room the hero
// arrives in; the cells round it carry the same outline (walls, floor zones, traces).
// print: 0 = the outline only, 1 = the room's detail as well (frame tiles, lamps and their light, ports, seams).
// Between them the detail is there above a print line that sweeps down the room.
const U = TIERS.B.nmPerPx;
export const CELL = Object.freeze({ w: PLAN.w * U, h: PLAN.h * U });
const PCL = { x0: 0, x1: 0, y0: 0, y1: 0 };
let CFX = 0, CFY = 0;
const CX = (rx) => (rx - CFX) * U, CY = (ry) => (ry - CFY) * U;
const RIV_Y = [40, 130, 142, 232];
export function buildCells(P, cam, st, seed, fx, fy, lb = 0, print = 1) {
  const s = cam.s, HZ = PLAN.wallH * U;
  if (!winOf(P, cam, 0, HZ, 1.12, W2)) return;
  const win = W2, px = U / s;                       // px: screen px for one room px
  P.floorZ = 0;
  CFX = fx; CFY = fy;
  const X = CX, Y = CY;
  const i0 = Math.floor((win.x0 / U + fx) / PLAN.w), i1 = Math.floor((win.x1 / U + fx) / PLAN.w);
  const j0 = Math.floor((win.y0 / U + fy) / PLAN.h), j1 = Math.floor((win.y1 / U + fy) / PLAN.h);
  for (let ci = i0; ci <= i1; ci++) for (let cj = j0; cj <= j1; cj++) {
    const ox = ci * PLAN.w, oy = cj * PLAN.h;
    // Floor: the dark zone along the frame, and two lighter zones as stepped octagons (8 px steps, as in the room).
    P.box(X(ox), X(ox + PLAN.w), Y(oy), Y(oy + PLAN.h), -U, 0, 'floor', lb, bo(-1, 1, NOL | NOCAST | RECV));
    zone(P, X, Y, ox, oy, PLAN.zones.mid, lb + 0.1, 2);
    zone(P, X, Y, ox, oy, PLAN.zones.cen, lb + 0.2, 3);
    // Copper traces: 2 px wide (10 nm), with a pad at each end.
    if (px >= 0.45) {
      for (let t = 0; t < PLAN.traces.length; t++) {
        const tr = PLAN.traces[t];
        for (let k = 0; k < tr.length - 1; k++) trace(P, X, Y, ox + tr[k][0], oy + tr[k][1], ox + tr[k + 1][0], oy + tr[k + 1][1], lb + 0.4, px);
        if (px >= 1.2) { pad(P, X, Y, ox + tr[0][0], oy + tr[0][1], lb + 0.5); const e = tr[tr.length - 1]; pad(P, X, Y, ox + e[0], oy + e[1], lb + 0.5); }
      }
    }
    // The frame and the bays: copper blocks 24 px high. They throw the key shadow on the floor.
    for (let k = 0; k < PLAN.walls.length; k++) {
      const w = PLAN.walls[k];
      P.box(X(ox + w.x), X(ox + w.x + w.w), Y(oy + w.y), Y(oy + w.y + w.h), 0, HZ, 'frame', lb + 2, bo(-1, 1, 0, 6, 0, 0));
    }
    // The 45 degree faces of the four corners.
    for (let k = 0; k < 4; k++) {
      const c = PLAN.corners[k], cx = ox + c[0], cy = oy + c[1], d = PLAN.chamfer;
      P.polyBegin('frame', lb + 2.2, 1, PZ);
      P.v(X(cx), Y(cy), HZ); P.v(X(cx + c[2] * d), Y(cy), HZ); P.v(X(cx), Y(cy + c[3] * d), HZ);
      P.polyEnd();
      // its lit edge toward the room
      const e = 3;
      P.quad(X(cx + c[2] * d), Y(cy), HZ, X(cx), Y(cy + c[3] * d), HZ, X(cx), Y(cy + c[3] * (d - e)), HZ, X(cx + c[2] * (d - e)), Y(cy), HZ, 'frame', lb + 2.3, 3, PZ);
    }
    if (ci === 0 && cj === 0 && print > 0) {
      // The room's detail, above the print line.
      const c0 = P.clip, line = print >= 1 ? PLAN.h + 8 : print * (PLAN.h + 8) - 4;
      PCL.x0 = X(0); PCL.x1 = X(PLAN.w); PCL.y0 = Y(0); PCL.y1 = Y(Math.min(PLAN.h, line));
      if (c0) { PCL.x0 = Math.max(PCL.x0, c0.x0); PCL.x1 = Math.min(PCL.x1, c0.x1); PCL.y0 = Math.max(PCL.y0, c0.y0); PCL.y1 = Math.min(PCL.y1, c0.y1); }
      if (PCL.x1 > PCL.x0 && PCL.y1 > PCL.y0) { P.clip = PCL; cellDetail(P, cam, X, Y, seed, fx, fy, lb, px); P.clip = c0; }
      if (print < 1 && line > 0 && line < PLAN.h) {
        P.box(X(0), X(PLAN.w), Y(line), Y(line + 2), HZ, HZ + U, 'accent', lb + 9, bo(-1, 2, NOL | NOCAST, 0, -1, -1, 2, 0.7));
        P.box(X(0), X(PLAN.w), Y(line + 2), Y(line + 3), HZ, HZ + U, 'accent', lb + 9, bo(-1, 3, NOL | NOCAST));
      }
    }
  }
  P.floorZ = null;
}
// A floor zone [x0, y0, x1, y1, chamfer] as rows of rectangles with 8 px steps.
function zone(P, X, Y, ox, oy, z, layer, shade) {
  const x0 = ox + z[0], y0 = oy + z[1], x1 = ox + z[2], y1 = oy + z[3], c = z[4], n = c / 8;
  flat(P, X(x0), X(x1), Y(y0 + c), Y(y1 - c), 0, 'floor', layer, shade, true);
  for (let k = 0; k < n; k++) {
    const ins = c - (k + 1) * 8;
    flat(P, X(x0 + ins), X(x1 - ins), Y(y0 + k * 8), Y(y0 + k * 8 + 8), 0, 'floor', layer, shade, true);
    flat(P, X(x0 + ins), X(x1 - ins), Y(y1 - k * 8 - 8), Y(y1 - k * 8), 0, 'floor', layer, shade, true);
  }
}
function trace(P, X, Y, ax, ay, bx, by, layer, px) {
  if (ax === bx || ay === by) {
    flat(P, X(Math.min(ax, bx) - (ay === by ? 0 : 1)), X(Math.max(ax, bx) + (ay === by ? 0 : 1)), Y(Math.min(ay, by) - (ay === by ? 1 : 0)), Y(Math.max(ay, by) + (ay === by ? 1 : 0)), 0, 'trace', layer, 1, true);
    // a glint along the middle of a run: new detail from 3 screen px for each room px
    if (px >= 3 && ay === by && Math.abs(bx - ax) > 30) { const m = (ax + bx) / 2; flat(P, X(m - 6), X(m + 6), Y(ay - 0.5), Y(ay + 0.5), 0, 'trace', layer + 0.05, 3, false); }
  } else P.cap(X(ax), Y(ay), 0, X(bx), Y(by), 0, 2 * U, 'trace', layer, 1, NO);
}
function pad(P, X, Y, x, y, layer) { flat(P, X(x - 2), X(x + 2), Y(y - 2), Y(y + 2), 0, 'trace', layer, 2, true); }

const EM7 = bo(-1, 2, NOL | NOCAST, 0, -1, -1, 2, 0.7);
function cellDetail(P, cam, X, Y, seed, fx, fy, lb, px) {
  const HZ = PLAN.wallH * U, top = HZ + 2 * U;
  // Seams of the floor plates and their rivets.
  for (let k = 0; k < PLAN.seamsX.length; k++) flat(P, X(PLAN.seamsX[k] - 0.5), X(PLAN.seamsX[k] + 0.5), Y(36), Y(236), 0, 'floor', lb + 0.3, 1, true);
  flat(P, X(38), X(442), Y(PLAN.seamY - 0.5), Y(PLAN.seamY + 0.5), 0, 'floor', lb + 0.3, 1, true);
  if (px >= 0.8) {
    for (let k = 0; k < PLAN.seamsX.length; k++) for (let a = 0; a < 8; a++) {
      const ry = RIV_Y[a >> 1], x = PLAN.seamsX[k] + (a & 1 ? 5 : -5); flat(P, X(x - 1), X(x + 1), Y(ry - 1), Y(ry + 1), 0, 'floor', lb + 0.35, 0, false);
    }
  }
  // The light of the lamps on the floor: a teal wedge and its core.
  for (let k = 0; k < PLAN.lamps.length; k++) {
    const l = PLAN.lamps[k], n = Math.hypot(l.nx, l.ny), nx = l.nx / n, ny = l.ny / n, tx = -ny, ty = nx;
    const bx = l.x + nx * (l.rot ? 12 : 14), by = l.y + ny * (l.rot ? 12 : 14);
    for (let c = 0; c < 2; c++) {
      const a = c ? 6 : 9, b = c ? 9 : 15, len = c ? 10 : 24;
      P.quad(X(bx - tx * a), Y(by - ty * a), 0, X(bx + tx * a), Y(by + ty * a), 0, X(bx + nx * len + tx * b), Y(by + ny * len + ty * b), 0, X(bx + nx * len - tx * b), Y(by + ny * len - ty * b), 0,
        'well', lb + 0.25 + c * 0.01, c ? 3 : 2, PZR);
    }
  }
  // The warm pool under the hero and the two ports. P1 has cyan posts, P2 orange ones.
  P.sphere(X(fx), Y(fy), 0, 40 * U, 'brass', lb + 0.22, 1, DISC);
  P.sphere(X(fx), Y(fy), 0, 20 * U, 'trace', lb + 0.23, 2, DISC);
  for (let k = 0; k < PLAN.ports.length; k++) {
    const p = PLAN.ports[k], warm = p.id !== 'P1';
    P.sphere(X(p.x), Y(p.y), 0, 17 * U, 'ink', lb + 0.6, 0, DISC);
    P.sphere(X(p.x), Y(p.y), 0, 16 * U, 'barrier', lb + 0.61, 1, DISC);
    P.sphere(X(p.x), Y(p.y), 0, 13.5 * U, 'barrier', lb + 0.62, 2, DISC);
    P.sphere(X(p.x), Y(p.y), 0, 11 * U, 'bulk', lb + 0.63, 2, DISC);
    for (let q = 0; q < 4; q++) {
      const dx = (q & 1 ? 1 : -1) * 13, dy = (q & 2 ? 1 : -1) * 13;
      P.sphere(X(p.x + dx), Y(p.y + dy), 0, 4 * U, 'ink', lb + 0.64, 0, DISC);
      P.sphere(X(p.x + dx), Y(p.y + dy), 0, 3 * U, warm ? 'epi' : 'accent', lb + 0.65, 2, warm ? DISC_WARM : DISC_CYAN);
    }
  }
  for (let k = 0; k < PLAN.caches.length; k++) {
    const c = PLAN.caches[k];
    P.box(X(c.x - 7), X(c.x + 7), Y(c.y - 6), Y(c.y + 6), 0, 4 * U, 'frame', lb + 1, bo(-1, 3, 0, 4));
    P.box(X(c.x - 4), X(c.x + 4), Y(c.y - 3), Y(c.y + 3), 4 * U, 5 * U, 'accent', lb + 1.1, EM7);
  }
  // The tiles of the frame. '#' raised, 'o' raised with a bolt, '=' a recessed panel, 'L' a lamp, 'c' a corner.
  for (let k = 0; k < PLAN.tiles.length; k++) {
    const t = PLAN.tiles[k], x0 = t[0], y0 = t[1], x1 = x0 + t[2], y1 = y0 + t[3], kind = t[4];
    if (kind === '=') { P.box(X(x0 + 2), X(x1 - 2), Y(y0 + 2), Y(y1 - 2), HZ, HZ + 0.5 * U, 'frame', lb + 3, bo(-1, 0, NOCAST, 5)); continue; }
    P.box(X(x0), X(x1), Y(y0), Y(y1), HZ, top, 'frame', lb + 3, bo(-1, 1, NOCAST, 5, 0, 0));
    if (kind === 'L') {
      P.box(X(x0 + 3), X(x1 - 3), Y(y0 + 4), Y(y1 - 4), top, top + U, 'ink', lb + 3.1, FLAT);
      P.box(X(x0 + 5), X(x1 - 5), Y(y0 + 5), Y(y1 - 5), top, top + U, 'accent', lb + 3.2, EM7);
    } else if (kind === 'o' && px >= 0.8) flat(P, X((x0 + x1) / 2 - 1), X((x0 + x1) / 2 + 1), Y((y0 + y1) / 2 - 1), Y((y0 + y1) / 2 + 1), top, 'trace', lb + 3.1, 0, false);
    else if (kind === 'c') { P.sphere(X((x0 + x1) / 2), Y((y0 + y1) / 2), top, 6 * U, 'ink', lb + 3.1, 0, DISC); P.sphere(X((x0 + x1) / 2), Y((y0 + y1) / 2), top, 5 * U, 'frame', lb + 3.2, 3, DISC); }
  }
  // The lamps on the corner faces: a cyan bar across the corner, on a dark seat.
  for (let k = 0; k < PLAN.lamps.length; k++) {
    const l = PLAN.lamps[k];
    if (!l.rot) continue;
    const dx = l.ny > 0 ? 8 : -8, dy = l.nx > 0 ? -8 : 8;
    P.cap(X(l.x - dx * 1.2), Y(l.y - dy * 1.2), top, X(l.x + dx * 1.2), Y(l.y + dy * 1.2), top, 9 * U, 'ink', lb + 3.3, 0, NO);
    P.cap(X(l.x - dx), Y(l.y - dy), top, X(l.x + dx), Y(l.y + dy), top, 5 * U, 'accent', lb + 3.4, 2, GLOW);
  }
  // The inner panel of a bay and its two bolts.
  for (let k = 0; k < PLAN.walls.length; k++) {
    const w = PLAN.walls[k];
    if (!w.bay) continue;
    P.box(X(w.x + 3), X(w.x + w.w - 3), Y(w.y + 3), Y(w.y + w.h - 3), HZ, top, 'frame', lb + 3, bo(-1, 2, NOCAST, 5, 0, 0));
    P.box(X(w.x + 9), X(w.x + w.w - 9), Y(w.y + 8), Y(w.y + w.h - 8), top, top + 0.5 * U, 'frame', lb + 3.1, bo(-1, 0, NOCAST, 5));
  }
  // Close up (3 screen px for a room px and more): the brushed floor. Short dark and light dashes on a 12 px grid.
  if (px >= 3) {
    const w = windowFor(cam, 0, 0, 1.05, W1);
    const a0 = Math.max(26, Math.floor((w.x0 / U + fx) / 12) * 12), a1 = Math.min(452, (w.x1 / U + fx));
    const b0 = Math.max(26, Math.floor((w.y0 / U + fy) / 12) * 12), b1 = Math.min(244, (w.y1 / U + fy));
    for (let x = a0; x < a1; x += 12) for (let y = b0; y < b1; y += 12) {
      const v = hash(seed, x, y, 90);
      if (v < 0.45) continue;
      const jx = x + hash(seed, x, y, 91) * 8, jy = y + hash(seed, x, y, 92) * 8, len = 2 + v * 4;
      flat(P, X(jx), X(jx + len), Y(jy), Y(jy + 0.5), 0, 'floor', lb + 0.36, v > 0.8 ? 3 : 1, false);
    }
  }
}
const DISC_CYAN = Object.freeze({ flat: true, emisColor: '#3fe0ff', emisK: 0.6 });
const DISC_WARM = Object.freeze({ flat: true, emisColor: '#ff5a2a', emisK: 0.6 });

// ---------------------------------------------------------------- tier C: the solid room
// The room is a 2:1 dimetric picture, and the descent camera ends hop 1 at yaw 45, pitch 30. One room px is then
// KX nm along x and z and KZ nm in height (target.js). The feet of the hero are on port P2 of the room.
// print: as in buildCells. The outline is the slab and the stack as plain blocks; the detail is the rim, the wells
// in the side, the seams, the lit pool, the signal wires and the glow between the plates.
const SC = TIERS.C.nmPerPx;
export const KX = Math.SQRT2 * SC, KZ = SC / Math.cos(Math.PI / 6);
const SX = (x) => (x - SOLID.feet.x) * KX, SY = (z) => (z - SOLID.feet.z) * KX, SZ = (h) => h * KZ;
const STACK_H = (SOLID.layers || []).reduce((a, l) => a + l[0], 0);
const STACK_MAT = { brass: 'brass', copper: 'plate', teal: 'well', glow: 'accent', cap: 'plate' };
export function buildSolid(P, cam, st, seed, lb = 0, print = 1) {
  const s = cam.s, px = KX / s;
  const X = SX, Y = SY, Z = SZ;
  const sl = SOLID.slab, sk = SOLID.stack;
  P.floorZ = 0;
  // The slab: the deck on top, the long side toward the camera.
  P.box(X(sl.x0), X(sl.x1), Y(sl.z0), Y(sl.z1), Z(-sl.h), 0, 'brass', lb, bo(-1, 2, RECV, 6, 1, 1));
  // The stack: plates from the deck up. Glow layers are set back and lit.
  let h = 0;
  for (let k = 0; k < SOLID.layers.length; k++) {
    const L = SOLID.layers[k], kind = L[1], g = L[2], h1 = h + L[0];
    const o = kind === 'glow' ? (print >= 1 ? bo(-1, 3, NOL, 0, 2, 2, 2, glowK(0.6, px)) : bo(-1, 0, NOL, 0, 0, 0)) : kind === 'teal' ? bo(-1, 3, 0, 5, 2, 1) : kind === 'brass' ? bo(-1, 2, 0, 5, 1, 0) : bo(-1, 3, 0, 5, 2, 1);
    P.box(X(sk.x0 - g), X(sk.x1 + g), Y(sk.z0 - g), Y(sk.z1 + g), Z(h), Z(h1), STACK_MAT[kind], lb + 3 + k * 0.01, o);
    h = h1;
  }
  solidStructure(P, X, Y, Z, lb, px);
  if (print > 0) {
    // The detail, printed from the far end of the slab toward the camera.
    const c0 = P.clip, line = print >= 1 ? sl.z1 + 8 : sl.z0 + print * (sl.z1 - sl.z0 + 8);
    PCL.x0 = X(sl.x0 - 8); PCL.x1 = X(sl.x1 + 8); PCL.y0 = Y(sl.z0 - 8); PCL.y1 = Y(Math.min(sl.z1 + 8, line));
    if (c0) { PCL.x0 = Math.max(PCL.x0, c0.x0); PCL.x1 = Math.min(PCL.x1, c0.x1); PCL.y0 = Math.max(PCL.y0, c0.y0); PCL.y1 = Math.min(PCL.y1, c0.y1); }
    if (PCL.x1 > PCL.x0 && PCL.y1 > PCL.y0) { P.clip = PCL; solidDetail(P, cam, X, Y, Z, seed, lb, px, h); P.clip = c0; }
    if (print < 1 && line < sl.z1) P.box(X(sl.x0 - 2), X(sl.x1 + 2), Y(line), Y(line + 2), 0, Z(1), 'accent', lb + 9, EM7);
  }
  P.floorZ = null;
}
// What the slab is made of: the rim, the seams, the panel lines, the rivets, the seat of the stack and the wells.
function solidStructure(P, X, Y, Z, lb, px) {
  const sl = SOLID.slab, sk = SOLID.stack;
  // The lit rim of the deck.
  flat(P, X(sl.x0), X(sl.x0 + 2), Y(sl.z0), Y(sl.z1), 0, 'brass', lb + 0.5, 3, false);
  flat(P, X(sl.x0), X(sl.x1), Y(sl.z0), Y(sl.z0 + 2), 0, 'brass', lb + 0.5, 3, false);
  flat(P, X(sl.x1 - 1), X(sl.x1), Y(sl.z0), Y(sl.z1), 0, 'brass', lb + 0.5, 1, false);
  // Seams across the deck, inset panel lines along it, rivets.
  for (let k = 0; k < SOLID.seams.length; k++) flat(P, X(sl.x0 + 2), X(sl.x1 - 1), Y(SOLID.seams[k] - 0.5), Y(SOLID.seams[k] + 0.5), 0, 'brass', lb + 0.3, 1, true);
  for (let k = 0; k <= SOLID.seams.length; k++) {
    const z0 = (k ? SOLID.seams[k - 1] : sl.z0) + 14, z1 = (k < SOLID.seams.length ? SOLID.seams[k] : sl.z1) - 14;
    if (px >= 0.5) { flat(P, X(sl.x0 + 10), X(sl.x0 + 11.5), Y(z0), Y(z1 - 30), 0, 'brass', lb + 0.3, 1, true); flat(P, X(sl.x1 - 12), X(sl.x1 - 10.5), Y(z0 + 30), Y(z1), 0, 'brass', lb + 0.3, 1, true); }
    if (px >= 0.7) for (let a = 0; a < 4; a++) { const x = a & 1 ? sl.x1 - 6 : sl.x0 + 6, z = a & 2 ? z1 + 6 : z0 - 6; flat(P, X(x - 1), X(x + 1), Y(z - 1), Y(z + 1), 0, 'trace', lb + 0.35, 3, false); }
  }
  // The foot of the stack: a dark seat on the deck.
  flat(P, X(sk.x0 - 10), X(sk.x1 + 10), Y(sk.z0 - 10), Y(sk.z1 + 10), 0, 'brass', lb + 0.25, 1, true);
  // The wells in the long side of the slab (+x face) and in its near end (+z face): dark teal slots.
  for (let k = 0; k <= SOLID.seams.length; k++) {
    const z0 = (k ? SOLID.seams[k - 1] : sl.z0) + 8, z1 = (k < SOLID.seams.length ? SOLID.seams[k] : sl.z1) - 8, x = X(sl.x1) + 0.01;
    P.quad(x, Y(z0), Z(-6), x, Y(z1), Z(-6), x, Y(z1), Z(-15), x, Y(z0), Z(-15), 'well', lb + 1, 0, PZ);
    P.quad(x, Y(z0), Z(-17), x, Y(z1), Z(-17), x, Y(z1), Z(-18.5), x, Y(z0), Z(-18.5), 'brass', lb + 1, 0, PZ);
  }
  // Bolts on the cap of the stack and posts on the side of the slab under each seam.
  const g = SOLID.layers[SOLID.layers.length - 1][2];
  if (px >= 0.7) for (let q = 0; q < 8; q++) {
    const a = q * Math.PI / 4, bx = (sk.x0 + sk.x1) / 2 + Math.round(Math.cos(a)) * (sk.x1 - sk.x0 + 2 * g - 10) / 2, bz = (sk.z0 + sk.z1) / 2 + Math.round(Math.sin(a)) * (sk.z1 - sk.z0 + 2 * g - 10) / 2;
    flat(P, X(bx - 1), X(bx + 1), Y(bz - 1), Y(bz + 1), Z(STACK_H) + 0.01, 'trace', lb + 4.1, 2, false);
  }
  for (let k = 0; k < SOLID.seams.length; k++) { const x = X(sl.x1) + 0.01, z = SOLID.seams[k]; P.quad(x, Y(z - 4), 0, x, Y(z + 4), 0, x, Y(z + 4), Z(-sl.h), x, Y(z - 4), Z(-sl.h), 'brass', lb + 1.1, 0, PZ); }
}
// What is printed last: the light on the deck, the signal wires, the port and the cap of the stack.
function solidDetail(P, cam, X, Y, Z, seed, lb, px, stackH) {
  const sl = SOLID.slab, sk = SOLID.stack;
  // The lit pool on the deck in front of the stack and the streak of light near the hero.
  const pl = SOLID.pool;
  P.polyBegin('brass', lb + 0.2, 3, PZR);
  for (let i = 0; i < 8; i++) { const a = (i + 0.5) * Math.PI / 4, r = Math.min(pl.r, sl.x1 - 3) ; P.v(X(pl.x + Math.cos(a) * r * 0.92), Y(pl.z + Math.sin(a) * pl.r), 0); }
  P.polyEnd();
  const sr = SOLID.streak;
  for (let k = 0; k < sr.bands.length; k++) {
    const z0 = sr.z + sr.bands[k][0], z1 = z0 + sr.bands[k][1], a = sl.x0 + 3, b = sl.x1 - 3, sk2 = sr.skew / 2;
    P.quad(X(a), Y(z0 - sk2), 0, X(b), Y(z0 + sk2), 0, X(b), Y(z1 + sk2), 0, X(a), Y(z1 - sk2), 0, 'brass', lb + 0.2, 3, PZR);
  }
  // Signal wires on the deck: cyan, lit.
  for (let t = 0; t < SOLID.wires.length; t++) {
    const w = SOLID.wires[t];
    for (let k = 0; k < w.length - 1; k++) {
      const ax = w[k][0], az = w[k][1], bx = w[k + 1][0], bz = w[k + 1][1], hx = ax === bx ? 1.5 : 0, hz = ax === bx ? 0 : 1.5;
      P.box(X(Math.min(ax, bx) - hx), X(Math.max(ax, bx) + hx), Y(Math.min(az, bz) - hz), Y(Math.max(az, bz) + hz), 0, Z(1), 'accent', lb + 0.6, bo(-1, 2, NOL | NOCAST, 0, 1, 1, 2, glowK(0.6, px)));
      if (px >= 2) flat(P, X(Math.min(ax, bx) - hx / 3), X(Math.max(ax, bx) + hx / 3), Y(Math.min(az, bz) - hz / 3), Y(Math.max(az, bz) + hz / 3), Z(1), 'accent', lb + 0.65, 3, false);
    }
  }
  // The port under the hero: a dark seat with four cyan posts.
  const fx = SOLID.feet.x, fz = SOLID.feet.z;
  flat(P, X(fx - 15), X(fx + 15), Y(fz - 15), Y(fz + 15), 0, 'barrier', lb + 0.7, 1, false);
  flat(P, X(fx - 11), X(fx + 11), Y(fz - 11), Y(fz + 11), 0, 'bulk', lb + 0.71, 2, false);
  for (let q = 0; q < 4; q++) {
    const dx = q === 0 ? -17 : q === 1 ? 17 : 0, dz = q === 2 ? -17 : q === 3 ? 17 : 0;
    P.box(X(fx + dx - 2), X(fx + dx + 2), Y(fz + dz - 2), Y(fz + dz + 2), 0, Z(6), 'accent', lb + 0.8, bo(-1, 3, NOCAST, 4, 2, 1, 2, glowK(0.5, px)));
  }
  // The cap of the stack: a lighter field inside its rim, and bolts.
  const g = SOLID.layers[SOLID.layers.length - 1][2];
  P.box(X(sk.x0 - g + 12), X(sk.x1 + g - 12), Y(sk.z0 - g + 12), Y(sk.z1 + g - 12), Z(stackH), Z(stackH + 0.5), 'brass', lb + 4, bo(-1, 3, NOL | NOCAST));
  // Close up (hop 2): the brushed deck. Short dashes along the slab on an 8 px grid, near the hero.
  if (px >= 3) {
    const w = windowFor(cam, 0, 0, 1.05, W1);
    const a0 = Math.max(sl.x0 + 4, Math.floor((w.x0 / KX + fx) / 8) * 8), a1 = Math.min(sl.x1 - 4, w.x1 / KX + fx);
    const b0 = Math.max(sl.z0 + 4, Math.floor((w.y0 / KX + fz) / 8) * 8), b1 = Math.min(sl.z1 - 4, w.y1 / KX + fz);
    for (let x = a0; x < a1; x += 8) for (let z = b0; z < b1; z += 8) {
      const v = hash(seed, x, z, 95);
      if (v < 0.5) continue;
      const jx = x + hash(seed, x, z, 96) * 5, jz = z + hash(seed, x, z, 97) * 5;
      flat(P, X(jx), X(jx + 0.4), Y(jz), Y(jz + 1.5 + v * 3), 0, 'brass', lb + 0.36, v > 0.82 ? 3 : 1, false);
    }
  }
}

// ---------------------------------------------------------------- hop 2: silicon lattice (stub)
// Diamond cubic: fcc plus an fcc shifted by (1/4,1/4,1/4), in units of a = 0.543 nm.
const BASIS = [[0, 0, 0], [0, .5, .5], [.5, 0, .5], [.5, .5, 0], [.25, .25, .25], [.25, .75, .75], [.75, .25, .75], [.75, .75, .25]];
const DOPANT = Object.freeze({ emisColor: '#ffffff', emisK: 0.9 }), TOPATOM = Object.freeze({ emisColor: '#6ff0e0', emisK: 0.15 });
export function buildLattice(P, cam, st, seed, lb = 0) {
  const a = SCALE.siCellNm, r = 0.075;          // drawn radius 0.075 nm: smaller than the real 0.111 nm so atoms do not merge
  if (!winOf(P, cam, -a, 0, 1.0, W2)) return;
  const win = W2;
  const i0 = Math.floor(win.x0 / a), i1 = Math.ceil(win.x1 / a), j0 = Math.floor(win.y0 / a), j1 = Math.ceil(win.y1 / a);
  const sPx = cam.s, dPx = 2 * r / sPx;
  if (dPx < 2.6) {
    // Atoms under 3 px are not drawn (too many, too small). What grows in before them: a grid of lines every
    // four cells (2.17 nm), then one dot for each cell from 4 px a cell. Flat colours, no blend.
    const g = 4 * a, gpx = g / sPx;
    if (gpx >= 5) {
      const t = Math.max(sPx, 0.03), o = bo(-1, 0, NOL | NOCAST);
      for (let i = Math.floor(win.x0 / g); i <= Math.ceil(win.x1 / g); i++) P.box(i * g, i * g + t, win.y0, win.y1, -0.02, -0.01, 'atom', lb + 1, o);
      for (let j = Math.floor(win.y0 / g); j <= Math.ceil(win.y1 / g); j++) P.box(win.x0, win.x1, j * g, j * g + t, -0.02, -0.01, 'atom', lb + 1, o);
    }
    if (a / sPx >= 4) for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) P.sphere((i + 0.5) * a, (j + 0.5) * a, 0, sPx, 'atom', lb + 2, 1, DISC);
    return;
  }
  const bondPx = SCALE.siBondNm / sPx;
  for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) {
    for (let b = 0; b < 8; b++) {
      const q = BASIS[b];
      if (q[2] < (dPx >= 6 ? 0.5 : 0.7)) continue;      // top sub-layer only until the atoms are large
      const x = (i + q[0]) * a, y = (j + q[1]) * a, z = -a + q[2] * a;
      // lit sphere. Deeper layers are darker. A rare bright atom: a dopant (game licence).
      const dop = hash(seed, i, j, b) < 0.004;
      P.sphere(x, y, z, r, 'atom', lb + 1 + Math.round(q[2] * 4), dop ? 3 : q[2] > 0.7 ? 2 : 1, dop ? DOPANT : (q[2] > 0.7 ? TOPATOM : NO));
      // bond to the neighbour at (-1/4,-1/4,-1/4) a. It is a real diamond-cubic bond.
      if (bondPx >= 3 && q[2] > 0.7) P.cap(x, y, z, x - a * 0.25, y - a * 0.25, z - a * 0.25, r * 0.5, 'bond', lb + 3.5, 1, NO);
    }
  }
}

// ---------------------------------------------------------------- parallax layers (screen space)
// Far layer. It zooms at 0.45 of the log rate of the world, so it grows slowly while the world rushes past.
//   'package': the package cavity behind the side view (lead-in, hop 0 until the camera looks down). Not to scale,
//      nothing on it is measured (DECISIONS F3: the package is a far layer only).
//   'solid': the teal backdrop of the solid room (SOLID.back): stepped ellipses. At the end of hop 1 they are at
//      the room's own place.
// Records come from `arena` and go into `out`.
export const FAR_RATE = 0.45, NEAR_RATE = 1.6;
const R = Math.round;
function push(arena, out, x, y, w, h, col, em) {
  if (x + w < 0 || x > SCREEN.w || y + h < 0 || y > SCREEN.h || w < 1 || h < 1) return;
  const x0 = Math.max(-2, x), x1 = Math.min(SCREEN.w + 2, x + w), y0 = Math.max(-2, y), y1 = Math.min(SCREEN.h + 2, y + h);
  out.push(arena.rect(R(x0), R(y0), Math.max(1, R(x1 - x0)), Math.max(1, R(y1 - y0)), col, 0, em || null));
}
const LAMP_EM = new Map();
const SOLID_ANCHOR = solidArrival();
export function buildFar(arena, out, kind, cam, st, seed, grow = 1) {
  const pal = st.pal;
  if (kind === 'solid') {
    const zf = Math.pow(SC / st.s, FAR_RATE), steps = SOLID.back.steps, rings = SOLID.back.rings, ROW = 5;
    const ex = SOLID_ANCHOR.x, ey = SOLID_ANCHOR.y;             // the hero's place in the solid room: the rings are placed from it
    for (let k = 0; k < rings.length; k++) {
      const cx = st.ax + (rings[k][0] - ex) * zf, cy = st.ay + (rings[k][1] - ey) * zf, rx = rings[k][2] * zf * grow, ry = rings[k][3] * zf * grow;
      if (ry < 3) continue;
      const ya = Math.max(0, Math.floor((cy - ry) / ROW) * ROW), yb = Math.min(SCREEN.h, cy + ry);
      for (let y = ya; y < yb; y += ROW) {
        const t = (y + ROW / 2 - cy) / ry; if (t <= -1 || t >= 1) continue;
        const hw = rx * Math.sqrt(1 - t * t);
        push(arena, out, cx - hw, y, 2 * hw, ROW, steps[k + 1]);
      }
    }
    return;
  }
  const rp = ramp('far', pal), ac = ramp('accent', pal);
  const zf = Math.pow(LEAD_IN.nmPerPx / st.s, FAR_RATE);
  const horizon = st.ay - 6;                        // the far layer ends behind the pad line
  // back wall: one flat tone up to the horizon, and a lighter band low on the wall (stepped, no blend)
  push(arena, out, 0, 0, SCREEN.w, horizon, rp[0]);
  push(arena, out, 0, horizon - 34 * zf, SCREEN.w, 34 * zf, rp[1]);
  // pillars (lead fingers of the frame): a body, a lit left edge, a dark right edge, a cap and a small lamp
  let em = LAMP_EM.get(ac[2]); if (!em) { em = Object.freeze({ color: ac[2], k: 0.5 }); LAMP_EM.set(ac[2], em); }
  for (let i = -8; i <= 8; i++) {
    const X = i * 96 + (hash(seed, i, 71) - 0.5) * 40, w = (22 + hash(seed, i, 72) * 22) * zf;
    const x = st.ax + X * zf - w / 2;
    if (x > SCREEN.w || x + w < 0) continue;
    push(arena, out, x, 0, w, horizon, rp[2]);
    push(arena, out, x, 0, Math.max(2, w * 0.18), horizon, rp[3]);
    push(arena, out, x + w - Math.max(2, w * 0.22), 0, Math.max(2, w * 0.22), horizon, rp[1]);
    const cy = horizon - (60 + hash(seed, i, 73) * 70) * zf;
    push(arena, out, x - 2 * zf, cy, w + 4 * zf, 7 * zf, rp[3]);
    push(arena, out, x - 2 * zf, cy + 7 * zf, w + 4 * zf, 2 * zf, rp[0]);
    if (hash(seed, i, 74) < 0.6) {
      const lw = Math.max(2, 4 * zf), lh = Math.max(3, 9 * zf), lx = x + w * 0.5 - lw / 2, ly = cy - 26 * zf;
      push(arena, out, lx - 1, ly - 1, lw + 2, lh + 2, rp[0]);
      push(arena, out, lx, ly, lw, lh, ac[1], em);
    }
  }
  push(arena, out, 0, horizon - 150 * zf, SCREEN.w, 9 * zf, rp[1]);   // a far beam between the pillars
}

// Near dust: a few large specks close to the camera. They zoom at 1.6 times the log rate of the world, so they
// cross the screen while the world grows. Each is one flat colour. They keep clear of the hero.
export function nearShapes(arena, out, seed, st) {
  const ac = ramp(st.pal === 'B2' ? 'barrier' : 'accent', st.pal);
  const lead = st.lead ? 1 : 0;
  for (let i = 0; i < 14; i++) {
    const a = hash(seed, i, 0, 81) * Math.PI * 2;
    const ph = (hash(seed, i, 0, 82) + (st.decades + lead * 7) * NEAR_RATE * 0.55) % 1;
    const rho = 26 * Math.pow(14, ph);                   // 26 px .. 364 px from the hero
    const x = Math.round(st.ax + Math.cos(a) * rho * 1.5), y = Math.round(st.ay - 24 + Math.sin(a) * rho);
    const d = Math.round(2 + ph * 5);                     // 2 px far from the camera, 7 px close to it
    if (x < -d || x >= SCREEN.w || y < -d || y >= SCREEN.h) continue;
    out.push(arena.rect(x, y, d, d, ac[ph > 0.6 ? 1 : 0], d >= 5 ? 1 : 0));
    if (d >= 4) out.push(arena.rect(x, y, d - 2, 1, ac[2]));     // a lit top edge: two steps on a speck
  }
}
