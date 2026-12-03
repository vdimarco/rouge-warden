// Procedural worlds of the descent. Each builder fills a Painter with boxes, polygons and spheres.
// All sizes are nm. Sizes with a SCALE.md row come from scale.js. Sizes marked "drawn" are picture values with no
// source: they are not printed on the screen and must not go into the codex.
// All noise comes from hash(seed, ...), so a frame depends only on (seed, t).
// Origin of every world: the point under the hero's feet.
//
// Round 4. The zoom field has to show the size change at every moment, so each world has
//   1. objects of a known size at each decade (hair 70 um, ball 45 um, wire 25 um, cortex cells, pad grains,
//      the window of the next screen, rails, gates, wires, atoms),
//   2. flat shade steps on every large face (round faces by their normal, flat faces by rows, cells and grains),
//   3. a far layer that zooms slower than the world and near dust that zooms faster (parallax of the zoom),
//   4. the next world inside a window under the hero, which grows in before the swap.
// Sources: the parallax by zoom rate is the layer trick of multiplane animation, used here on scale in place of
// pan. The hair cross section (cuticle, cortex, medulla) follows the usual textbook drawing of a hair shaft.
// No single talk or shader was adapted.
import { SCALE, SCREEN, LEAD_IN } from './scale.js';
import { windowFor, project, rect } from './project.js';
import { shadeOf, ramp } from './colors.js';

// Integer hash to [0,1). Same inputs, same output, on every machine.
export function hash(seed, a, b = 0, c = 0) {
  let h = (seed ^ 0x9e3779b9) >>> 0;
  h = Math.imul(h ^ (a | 0), 0x85ebca6b); h ^= h >>> 13;
  h = Math.imul(h ^ (b | 0), 0xc2b2ae35); h ^= h >>> 16;
  h = Math.imul(h ^ (c | 0), 0x27d4eb2f); h ^= h >>> 15;
  return (h >>> 0) / 4294967296;
}

// A light step from a value in -1..1 (the side of a round thing that faces the lamp at the upper left).
// The band where two steps meet is jittered by j (a hash in -0.5..0.5): that is the only dither, and it is narrow.
function step3(f, j = 0) { const v = f + j * 0.12; return v > 0.42 ? 2 : v > -0.25 ? 1 : 0; }

// ---------------------------------------------------------------- the package: lead-in and hop 0 before the swap
// Side view of the opened package. The hero stands on a bond pad. Behind it, the cut end of a hair lies on the pad
// (the 70 um reference of the lead-in), and to the left a gold ball bond with its 25 um wire.
// HAIR.y: the cut face is 3 um behind the hero. HAIR.x: the hair lies 10 um to the right, so at tier A the hero
// stands under the curve of the hair. CUTICLE, CELL, MEDULLA, GRANULE are drawn values.
export const HAIR = Object.freeze({ r: SCALE.hairNm / 2, x: 10000, y: -3000, cuticle: 3000, layer: 500, cell: 2000, medulla: 5000 });
export const BALL = Object.freeze({ x: -62000, y: -3000, w: SCALE.ballNm, h: 30000, wire: SCALE.wireNm });
const PAD = Object.freeze({ x0: -90000, x1: 50000, top: 0, thick: 3200 });
const STACK = Object.freeze({ x0: -200000, x1: 200000, y0: -80000, y1: 20000, bottom: -60000 });

export function buildPackage(P, cam, st, seed) {
  const s = cam.s;
  const { x0: X0, x1: X1, y0: Y0, y1: Y1 } = STACK;
  const side = cam.sp < 0.9;                       // the cut face of the stack is seen until the camera is nearly in plan
  // The die body and the dielectric of the wiring stack. The cross section shows on the +y face.
  P.box({ x0: X0, x1: X1, y0: Y0, y1: Y1, z0: STACK.bottom, z1: -9400, mat: 'bulk', layer: 0, shade: 2, outline: false });
  P.box({ x0: X0, x1: X1, y0: Y0, y1: Y1, z0: -9400, z1: -3200, mat: 'diel', layer: 0 });
  if (side) {
    const w = windowFor(cam, -12000, 0);
    // Silicon: flat bands that get darker with depth (stepped shading of a large face).
    P.box({ x0: X0, x1: X1, y0: Y1 - 10, y1: Y1, z0: -22000, z1: -9400, mat: 'bulk', layer: 1, shade: 3, outline: false });
    P.box({ x0: X0, x1: X1, y0: Y1 - 10, y1: Y1, z0: -9700, z1: -9400, mat: 'diel', layer: 1, shade: 3, outline: false });
    // Fine layers: seven thin metal lines, 100 nm each (drawn). Under 1.5 px they are one flat band.
    if (100 / s >= 1.5) {
      for (let k = 0; k < 7; k++) P.box({ x0: w.x0, x1: w.x1, y0: Y1 - 10, y1: Y1, z0: -9300 + k * 200, z1: -9200 + k * 200, mat: 'metal', layer: 1, shade: k % 2 ? 1 : 0, outline: false });
    } else P.box({ x0: w.x0, x1: w.x1, y0: Y1 - 10, y1: Y1, z0: -9300, z1: -8000, mat: 'metal', layer: 1, shade: 0, outline: false });
    // Lower vias (1 um wide, 3 um pitch) and a wide wire layer above them.
    if (1000 / s >= 1.5) {
      for (let i = Math.floor(w.x0 / 3000); i <= Math.ceil(w.x1 / 3000); i++) {
        if (hash(seed, i, 31) < 0.25) continue;
        P.box({ x0: i * 3000 - 500, x1: i * 3000 + 500, y0: Y1 - 10, y1: Y1, z0: -8000, z1: -7000, mat: 'metal', layer: 1, shade: 1, outline: false });
      }
    }
    for (let i = Math.floor(w.x0 / 12000) - 1; i <= Math.ceil(w.x1 / 12000); i++) {
      const a = i * 12000 + hash(seed, i, 32) * 2000, len = 7000 + Math.floor(hash(seed, i, 33) * 3) * 1500;
      P.box({ x0: a - 250, x1: a + len + 250, y0: Y1 - 10, y1: Y1, z0: -7150, z1: -5850, mat: 'barrier', layer: 1, shade: 0, outline: false });
      P.box({ x0: a, x1: a + len, y0: Y1 - 10, y1: Y1, z0: -7000, z1: -6000, mat: 'metal', layer: 2, minOutline: 6 });
      // a lit top edge on each wire: one step lighter
      if (300 / s >= 1) P.box({ x0: a, x1: a + len, y0: Y1 - 5, y1: Y1, z0: -6300, z1: -6000, mat: 'metal', layer: 3, shade: 3, outline: false });
    }
    // Top vias: copper columns with a barrier skin, 6 um pitch.
    const vp = 6000;
    for (let i = Math.floor(w.x0 / vp); i <= Math.ceil(w.x1 / vp); i++) {
      const cx = i * vp + (hash(seed, i, 1) - 0.5) * 600;
      const bw = 2000 + Math.round(hash(seed, i, 2) * 3) * 400;
      if (cx < PAD.x0 || cx > PAD.x1) continue;
      P.box({ x0: cx - bw / 2 - 300, x1: cx + bw / 2 + 300, y0: Y1 - 10, y1: Y1, z0: -6000, z1: -3200, mat: 'barrier', layer: 1, shade: 0, outline: false });
      P.box({ x0: cx - bw / 2, x1: cx + bw / 2, y0: Y1 - 10, y1: Y1, z0: -6000, z1: -3200, mat: 'metal', layer: 2, shade: 1, minOutline: 8 });
      if (bw / s >= 6) P.box({ x0: cx - bw / 2, x1: cx - bw / 2 + bw * 0.3, y0: Y1 - 5, y1: Y1, z0: -6000, z1: -3200, mat: 'metal', layer: 3, shade: 2, outline: false });
    }
  }
  // The pad: copper, with a barrier under it. Its cut face has three flat steps: a lit top lip, the body, a dark foot.
  P.box({ x0: PAD.x0, x1: PAD.x1, y0: Y0, y1: Y1, z0: -PAD.thick, z1: 0, mat: 'metal', layer: 3, shade: 1, topShade: 2 });
  if (side) {
    P.box({ x0: PAD.x0, x1: PAD.x1, y0: Y1 - 5, y1: Y1, z0: -Math.max(500, 2 * s), z1: 0, mat: 'metal', layer: 4, shade: 3, outline: false });
    P.box({ x0: PAD.x0, x1: PAD.x1, y0: Y1 - 5, y1: Y1, z0: -PAD.thick, z1: -PAD.thick + 900, mat: 'metal', layer: 4, shade: 0, outline: false });
    P.box({ x0: PAD.x0, x1: PAD.x1, y0: Y1 - 5, y1: Y1, z0: -PAD.thick - 300, z1: -PAD.thick, mat: 'barrier', layer: 4, shade: 1, outline: false });
    // Grain boundaries in the cut face of the pad: short dark lines, about one for each 2.5 um (drawn).
    if (2500 / s >= 10) {
      const w = windowFor(cam, -PAD.thick, 0);
      for (let i = Math.floor(Math.max(w.x0, PAD.x0) / 2500); i <= Math.ceil(Math.min(w.x1, PAD.x1) / 2500); i++) {
        const gx = i * 2500 + (hash(seed, i, 41) - 0.5) * 1200, lean = (hash(seed, i, 42) - 0.5) * 900;
        P.poly([gx - 60, Y1, -PAD.thick + 900, gx + 60, Y1, -PAD.thick + 900, gx + 60 + lean, Y1, -500, gx - 60 + lean, Y1, -500], [0, 1, 0], 'metal', 5, { shade: 0 });
      }
    }
  }
  // Passivation on both sides of the pad opening. It stands 1 um above the pad (drawn).
  P.box({ x0: PAD.x1, x1: X1, y0: Y0, y1: Y1, z0: -3200, z1: 1000, mat: 'diel', layer: 3, shade: 3, topShade: 3 });
  P.box({ x0: X0, x1: PAD.x0, y0: Y0, y1: Y1, z0: -3200, z1: 1000, mat: 'diel', layer: 3, shade: 3, topShade: 3 });
  // Grains on the pad top (seen when the camera tilts). Hex cells, about 1.5 um (drawn). Their shade steps down
  // with the distance from the hero, so the pad has a lit pool in flat steps, and each grain is one flat colour.
  if (cam.sp > 0.06) {
    const g = 1500, dx = g * 1.5, dy = g * Math.sqrt(3);
    const win = windowFor(cam, 0, 0, 1.1);
    const xa = Math.max(win.x0, PAD.x0), xb = Math.min(win.x1, PAD.x1 - 200);
    const ya = Math.max(win.y0, Y0), yb = Math.min(win.y1, Y1);
    for (let q = Math.floor(xa / dx) - 1; q <= Math.ceil(xb / dx) + 1; q++) {
      for (let r = Math.floor(ya / dy - q / 2) - 1; r <= Math.ceil(yb / dy - q / 2) + 1; r++) {
        const cx = q * dx + (hash(seed, q, r, 3) - 0.5) * g * 0.5;
        const cy = (r + q / 2) * dy + (hash(seed, q, r, 4) - 0.5) * g * 0.5;
        if (cx < xa - g || cx > xb + g || cy < ya - g || cy > yb + g) continue;
        const pts = [];
        for (let k = 0; k < 6; k++) { const a = k * Math.PI / 3; pts.push(cx + Math.cos(a) * g * 0.94, cy + Math.sin(a) * g * 0.94, 0); }
        const dpx = Math.hypot(cx, cy * cam.sp) / s + (hash(seed, q, r, 5) - 0.5) * 26;
        const sh = dpx < 70 ? 3 : dpx < 150 ? 2 : 1;
        P.poly(pts, [0, 0, 1], 'metal', 4, { shade: sh, outline: true, minOutline: 5, receive: true });
        // A twin line inside a grain, when the grain is large: new detail at about 25 nm per px.
        if (g / s >= 55 && hash(seed, q, r, 6) < 0.6) {
          const a = hash(seed, q, r, 7) * Math.PI, ux = Math.cos(a) * g * 0.6, uy = Math.sin(a) * g * 0.6;
          P.cap([cx - ux, cy - uy, 0], [cx + ux, cy + uy, 0], 60, 'metal', 5, { shade: Math.max(0, sh - 1) });
        }
      }
    }
  }
  if (side) { buildHairFace(P, cam, st, seed); buildBall(P, cam, st, seed); }
}

// A ring segment in the plane y = const: quads between two radii. shadeAt(angle) gives the shade of a quad.
// Angle 0 points to +x, angle pi/2 up. Quads that are off the screen are skipped before they are made.
function ring(P, cam, cx, y, cz, r0, r1, mat, layer, shadeAt, opt) {
  const s = cam.s;
  const n = Math.max(16, Math.min(160, Math.round(2 * Math.PI * r1 / s / 22)));
  const da = 2 * Math.PI / n;
  const m = 8 + r1 * da / s;
  for (let i = 0; i < n; i++) {
    const a = i * da, b = a + da, am = a + da / 2;
    const px = cam.ax + (cx + Math.cos(am) * r1) / s, py = cam.ay + (y * cam.sp - (cz + Math.sin(am) * r1) * cam.cp) / s;
    if (px < -m || px > SCREEN.w + m || py < -m || py > SCREEN.h + m) continue;
    const ca = Math.cos(a), sa = Math.sin(a), cb = Math.cos(b), sb = Math.sin(b);
    P.poly([cx + ca * r0, y, cz + sa * r0, cx + ca * r1, y, cz + sa * r1, cx + cb * r1, y, cz + sb * r1, cx + cb * r0, y, cz + sb * r0], [0, 1, 0], mat, layer,
      { shade: shadeAt(am, i), outline: false, ...opt });
  }
}
// The lamp of the round faces: upper left.
const LX = -0.55, LZ = 0.83;
const lit = (a) => Math.cos(a) * LX + Math.sin(a) * LZ;

// The cut end of the hair: cuticle (overlapping layers), cortex (cells with pigment granules) and the medulla.
function buildHairFace(P, cam, st, seed) {
  const s = cam.s, { r: R, x: hx, y: hy, cuticle, cell, medulla } = HAIR, cz = R;
  // Is any of it on the screen?
  if (cam.ax + (hx - R) / s > SCREEN.w + 8 || cam.ax + (hx + R) / s < -8 || cam.ay - 2 * R * cam.cp / s > SCREEN.h + 8) return;
  // A dark rim: the outline of the whole hair, as wide as the outline of a shape (1 px).
  ring(P, cam, hx, hy, cz, R, R + Math.max(1.2 * s, 150), 'ink', 6, () => 0);
  // Cuticle. Far away: two flat bands. From 2.5 px for each layer: the six layers, light and dark by turns.
  const nl = Math.round(cuticle / HAIR.layer);
  if (HAIR.layer / s >= 2.5) {
    for (let k = 0; k < nl; k++) {
      const r1 = R - k * HAIR.layer, r0 = r1 - HAIR.layer;
      ring(P, cam, hx, hy, cz, r0, r1, 'hair', 7, (a, i) => Math.max(0, Math.min(3, step3(lit(a), hash(seed, i, k, 51) - 0.5) + (k % 2 ? 0 : 1))));
      // the free edge of a layer: a thin dark line
      if (HAIR.layer / s >= 6) ring(P, cam, hx, hy, cz, r0, r0 + Math.max(s, 60), 'hair', 8, () => 0);
    }
  } else {
    ring(P, cam, hx, hy, cz, R - cuticle * 0.5, R, 'hair', 7, (a, i) => step3(lit(a), hash(seed, i, 0, 51) - 0.5) + 1);
    ring(P, cam, hx, hy, cz, R - cuticle, R - cuticle * 0.5, 'hair', 7, (a, i) => step3(lit(a), hash(seed, i, 1, 51) - 0.5));
  }
  // The ground of the cortex: one dark disc under the cells, so the gaps between cells are hair and not sky.
  ring(P, cam, hx, hy, cz, 0, R - cuticle, 'hair', 6.5, () => 0);
  // Cortex: cells about 4 um across (drawn), one flat colour each. The disc is lit from the upper left in three
  // steps, so the cut end reads as one round thing and as many cells.
  const rc = R - cuticle;
  const dx = cell * 1.5, dy = cell * Math.sqrt(3);
  const xa = Math.max(hx - rc, (0 - cam.ax) * s - cell), xb = Math.min(hx + rc, (SCREEN.w - cam.ax) * s + cell);
  const cpz = Math.max(cam.cp, 0.05);
  const za = Math.max(cz - rc, (cam.ay - SCREEN.h) * s / cpz - cell), zb = Math.min(cz + rc, cam.ay * s / cpz + cell);
  const cellPx = cell / s;
  const granOk = 700 / s >= 3, fibOk = 400 / s >= 5;
  for (let q = Math.floor((xa - hx) / dx) - 1; q <= Math.ceil((xb - hx) / dx) + 1; q++) {
    for (let r = Math.floor((za - cz) / dy - q / 2) - 1; r <= Math.ceil((zb - cz) / dy - q / 2) + 1; r++) {
      const ox = q * dx + (hash(seed, q, r, 52) - 0.5) * cell * 0.7;
      const oz = (r + q / 2) * dy + (hash(seed, q, r, 53) - 0.5) * cell * 0.7;
      const d = Math.hypot(ox, oz);
      if (d > rc - cell * 0.5) continue;
      const inMed = d < medulla;
      const f = (ox * LX + oz * LZ) / rc;
      let sh = step3(f, hash(seed, q, r, 54) - 0.5);
      if (inMed) sh = 0;
      else { const v = hash(seed, q, r, 55); if (v < 0.3) sh = Math.min(3, sh + 1); else if (v > 0.88) sh = Math.max(0, sh - 1); }   // cells differ by a step
      const pts = [];
      for (let k = 0; k < 6; k++) {
        const a = k * Math.PI / 3 + 0.3, rr = cell * (1.02 + 0.16 * hash(seed, q * 7 + k, r, 56));
        pts.push(hx + ox + Math.cos(a) * rr, hy, cz + oz + Math.sin(a) * rr);
      }
      P.poly(pts, [0, 1, 0], 'hair', 7, { shade: sh, outline: cellPx >= 9 && !inMed, minOutline: 9 });
      if (inMed) continue;
      // Pigment granules: dark ovals about 0.7 um long (drawn). New detail from about 230 nm per px.
      if (granOk) {
        const ng = 2 + Math.floor(hash(seed, q, r, 57) * 3);
        for (let k = 0; k < ng; k++) {
          const gx = hx + ox + (hash(seed, q * 5 + k, r, 58) - 0.5) * cell * 1.2, gz = cz + oz + (hash(seed, q * 5 + k, r, 59) - 0.5) * cell * 1.2;
          const gw = 350 + hash(seed, q * 5 + k, r, 60) * 200, gh = 200;
          P.poly([gx - gw, hy, gz - gh, gx + gw, hy, gz - gh, gx + gw, hy, gz + gh, gx - gw, hy, gz + gh], [0, 1, 0], 'hair', 8, { shade: sh > 0 ? 0 : 1 });
        }
      }
      // Fibre bundles: light dots 0.4 um apart (drawn). New detail from about 80 nm per px, near the hero only.
      if (fibOk) {
        const px = cam.ax + (hx + ox) / s, py = cam.ay - (cz + oz) * cam.cp / s;
        if (Math.hypot(px - cam.ax, py - cam.ay + 20) < 170) {
          for (let k = 0; k < 9; k++) {
            if (hash(seed, q * 11 + k, r, 61) < 0.35) continue;
            const fx = hx + ox + ((k % 3) - 1) * 420 + (hash(seed, q * 11 + k, r, 62) - 0.5) * 200, fz = cz + oz + (Math.floor(k / 3) - 1) * 420 + (hash(seed, q * 11 + k, r, 63) - 0.5) * 200;
            P.poly([fx - 70, hy, fz - 70, fx + 70, hy, fz - 70, fx + 70, hy, fz + 70, fx - 70, hy, fz + 70], [0, 1, 0], 'hair', 9, { shade: Math.min(3, sh + 1) });
          }
        }
      }
    }
  }
}

// An ellipse in the plane y = const, as a stack of flat bands.
function ellipse(P, cx, y, cz, rx, rz, mat, layer, shade, bands = 12) {
  for (let i = 0; i < bands; i++) {
    const t0 = -1 + 2 * i / bands, t1 = -1 + 2 * (i + 1) / bands;
    const w0 = rx * Math.sqrt(Math.max(0, 1 - t0 * t0)), w1 = rx * Math.sqrt(Math.max(0, 1 - t1 * t1));
    const lap = i ? rz * 0.02 : 0;                 // bands overlap a little, so rounding leaves no gap between them
    P.poly([cx - w0, y, cz + t0 * rz - lap, cx + w0, y, cz + t0 * rz - lap, cx + w1, y, cz + t1 * rz, cx - w1, y, cz + t1 * rz], [0, 1, 0], mat, layer, { shade, outline: false });
  }
}

// The ball bond and its wire (gold). The ball is 45 um wide and the wire 25 um (SCALE.md). The ball height and
// the bend of the wire are drawn. Shading: flat steps, as a pixel art ball: a dark body, a mid step and a light
// step shifted to the lamp, and one highlight.
function buildBall(P, cam, st, seed) {
  const s = cam.s, { x: bx, y: by, w, h, wire } = BALL;
  if (cam.ax + (bx + w) / s < -8) return;
  const o = Math.max(1.2 * s, 150);
  const rw = wire / 2;
  // The wire: up from the ball, then a bend to the left. Three flat stripes along it.
  const path = [[bx, h * 0.8], [bx, h + 22000], [bx - 6000, h + 40000], [bx - 20000, h + 58000], [bx - 44000, h + 74000], [bx - 80000, h + 84000]];
  const stripes = [[-1, 1, 'ink', 9, 0, o], [-1, 1, 'gold', 10, 0, 0], [-1, 0.45, 'gold', 11, 1, 0], [-0.8, -0.05, 'gold', 12, 2, 0], [-0.62, -0.42, 'gold', 13, 3, 0]];
  for (const [a, b, mat, layer, shade, grow] of stripes) {
    for (let i = 0; i < path.length - 1; i++) {
      const [x0, z0] = path[i], [x1, z1] = path[i + 1];
      // normals of the two ends: the mean of the neighbouring segments keeps the stripes joined at a bend
      const nrm = (j) => { const p = path[Math.max(0, j - 1)], q = path[Math.min(path.length - 1, j + 1)]; const dx = q[0] - p[0], dz = q[1] - p[1], l = Math.hypot(dx, dz); return [dz / l, -dx / l]; };
      const n0 = nrm(i), n1 = nrm(i + 1);
      const ra = a * rw - (a < 0 ? grow : -grow), rb = b * rw + (b > 0 ? grow : -grow);
      P.poly([x0 + n0[0] * ra, by, z0 + n0[1] * ra, x0 + n0[0] * rb, by, z0 + n0[1] * rb, x1 + n1[0] * rb, by, z1 + n1[1] * rb, x1 + n1[0] * ra, by, z1 + n1[1] * ra],
        [0, 1, 0], mat, layer, { shade, outline: false });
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
// The window is a world rectangle under the hero. Closed (open 0) it is the screen of the next tier: 480 x 270 px
// at hop.s1. Then it grows faster than the zoom until it holds the whole screen (open 1), just before the swap.
export function windowRect(hop, st) {
  const m = st.windowOpen || 0, s1 = hop.s1;
  const sp = Math.max(Math.sin(st.pitch), 0.3), sy = Math.abs(Math.sin(st.yaw));
  const g = Math.pow(st.s / s1, 1.15 * m) * (1 + 0.7 * m * sy);
  const gy = g * (1 + m * (1 / sp - 1));
  const ay1 = hop.ay[1];
  return { x0: -SCREEN.w / 2 * s1 * g, x1: SCREEN.w / 2 * s1 * g, y0: -ay1 * s1 * gy, y1: (SCREEN.h - ay1) * s1 * gy };
}

// Draw the window: a stepped rim on the surface the hero stands on, a dark floor, and the next world inside
// (inner(P) is called with the clip set). In the side view the window is edge on and nothing of it shows.
export function buildWindow(P, cam, hop, st, seed, inner) {
  if (cam.sp < 0.05) return;
  const w = windowRect(hop, st), s = cam.s;
  const lip = Math.max(2 * s, (w.x1 - w.x0) * 0.012);
  // Rim: two flat frames. The outer one is dark, the inner one is lit on the far side (up the screen) and dark near.
  const frame = (d0, d1, mat, shFar, shNear, layer) => {
    P.box({ x0: w.x0 - d1, x1: w.x1 + d1, y0: w.y0 - d1, y1: w.y0 - d0, z0: -1, z1: 0, mat, layer, topShade: shFar, outline: false, cast: false });
    P.box({ x0: w.x0 - d1, x1: w.x1 + d1, y0: w.y1 + d0, y1: w.y1 + d1, z0: -1, z1: 0, mat, layer, topShade: shNear, outline: false, cast: false });
    P.box({ x0: w.x0 - d1, x1: w.x0 - d0, y0: w.y0 - d0, y1: w.y1 + d0, z0: -1, z1: 0, mat, layer, topShade: shFar, outline: false, cast: false });
    P.box({ x0: w.x1 + d0, x1: w.x1 + d1, y0: w.y0 - d0, y1: w.y1 + d0, z0: -1, z1: 0, mat, layer, topShade: shNear, outline: false, cast: false });
  };
  frame(lip, 2 * lip, 'ink', 0, 0, 17);
  frame(0, lip, 'barrier', 3, 1, 18);
  // Floor of the window and the next world, cut to the window.
  P.box({ x0: w.x0, x1: w.x1, y0: w.y0, y1: w.y1, z0: -2, z1: -1, mat: 'bulk', layer: 19, topShade: 0, outline: false, cast: false });
  P.clip = w;
  inner(P);
  P.clip = null;
}

// ---------------------------------------------------------------- the die floor and the transistor
// Plan view of standard cells that lifts into a FinFET stack. Origin: top of one gate, under the hero.
// z = 0 gate top, z = -30 fin top, z = -72 floor. M1 sits at z = +40.
const ROW = 480, FIN_Y = [-42, 0, 42];

export function buildDie(P, cam, st, seed, lift, opts = {}) {
  const s = cam.s;
  const lb = opts.layerBase || 0;
  const L = 1100;                                    // how far M1 lifts (nm)
  const zlo = -72, zhi = 60 + lift * L;
  let win = windowFor(cam, zlo, zhi, 1.18);
  const c0 = P.clip;
  if (c0) win = { x0: Math.max(win.x0, c0.x0), x1: Math.min(win.x1, c0.x1), y0: Math.max(win.y0, c0.y0), y1: Math.min(win.y1, c0.y1) };
  if (win.x1 <= win.x0 || win.y1 <= win.y0) return;
  P.floorZ = -72;
  // floor: dielectric slab. The top face is the floor of the world.
  P.box({ x0: win.x0, x1: win.x1, y0: win.y0, y1: win.y1, z0: c0 ? -74 : -2000, z1: -72, mat: 'diel', layer: lb, outline: false, topShade: 1, cast: false, receive: true });
  // With a clip (the window) every row that touches it is drawn and cut. Without one, rows that only reach the
  // margin of the screen are skipped.
  const r0 = c0 ? Math.floor(win.y0 / ROW) - 1 : Math.floor((win.y0 + 260) / ROW), r1 = c0 ? Math.ceil(win.y1 / ROW) + 1 : Math.ceil((win.y1 - 260) / ROW);
  const gp = SCALE.gatePitchNm;
  const gateOk = gp / s >= 3, finOk = SCALE.finPitchNm / s >= 2.2, m1Ok = SCALE.pitchNm / s >= 2.4;
  const skinOk = s < 1.6;
  const planar = cam.sp > 0.97;                       // seen from straight above: legs and skin are hidden, skip them
  const i0 = Math.floor(win.x0 / gp), i1 = Math.ceil(win.x1 / gp);
  for (let j = r0; j <= r1; j++) {
    const c = j * ROW;
    // Wells: each cell row has a lighter half and a darker half (n-well and p-well, 240 nm each). The floor is
    // flat bands, so the eye can count rows while they grow.
    if (240 / s >= 2) P.box({ x0: win.x0, x1: win.x1, y0: c - 240, y1: c, z0: -73, z1: -72, mat: 'diel', layer: lb, outline: false, topShade: 2, cast: false, receive: true });
    // power rails: wide M1 on the cell edges
    for (const side of (lift < 0.62 ? [-1, 1] : [])) {
      const y = c + side * 240;
      P.box({ x0: win.x0, x1: win.x1, y0: y - 30, y1: y + 30, z0: 40 + lift * L, z1: 54 + lift * L, mat: side < 0 ? 'metal' : 'accent', layer: lb + 6, minOutline: 6, cast: lift < 0.05 });
    }
    if (finOk) {
      for (const fy of FIN_Y) P.box({ x0: win.x0, x1: win.x1, y0: c + fy - 4, y1: c + fy + 4, z0: -72, z1: -32, mat: 'fin', layer: lb + 1, minOutline: 4 });
    }
    // Too far to tell one gate from the next: the gate row is one flat band. It breaks up into gates at 3 px a pitch.
    // Before that, from 4 px a cell, the band is cut into standard cells: blocks of 4 to 11 gate pitches (200 to
    // 550 nm) with one pitch between them, each in one of three flat tones. So the row has pieces that grow.
    if (!gateOk && 104 / s >= 1.5) {
      if (200 / s < 4) P.box({ x0: win.x0, x1: win.x1, y0: c - 52, y1: c + 52, z0: -30, z1: 0, mat: 'metal', layer: lb + 4, outline: false, topShade: 0 });
      else {
        // Cells are laid from a fixed start in blocks of 64 pitches, so the same cell is drawn at every zoom.
        for (let k = Math.floor(i0 / 64); k <= Math.floor(i1 / 64); k++) {
          let i = k * 64, q = 0;
          while (i < k * 64 + 64) {
            const n = Math.min(4 + Math.floor(hash(seed, j * 131 + k, q, 21) * 8), k * 64 + 63 - i);
            if (n >= 2 && i + n >= i0 && i <= i1) {
              P.box({ x0: i * gp - 7.5, x1: (i + n - 1) * gp + 7.5, y0: c - 52, y1: c + 52, z0: -30, z1: 0, mat: 'metal', layer: lb + 4, outline: false,
                topShade: Math.floor(hash(seed, j * 131 + k, q, 22) * 3) });
            }
            i += n + 1; q++;
          }
        }
      }
    }
    if (gateOk) {
      for (let i = i0; i <= i1; i++) {
        const gx = i * gp;
        if (hash(seed, i, j, 11) < 0.07) continue;        // a few dummy gaps in the row
        P.box({ x0: gx - 7.5, x1: gx + 7.5, y0: c - 52, y1: c + 52, z0: -30, z1: 0, mat: 'metal', layer: lb + 4, minOutline: 4 });
        if (!planar) {
          P.box({ x0: gx - 7.5, x1: gx + 7.5, y0: c - 60, y1: c - 46, z0: -72, z1: -30, mat: 'metal', layer: lb + 4, minOutline: 4 });
          P.box({ x0: gx - 7.5, x1: gx + 7.5, y0: c + 46, y1: c + 60, z0: -72, z1: -30, mat: 'metal', layer: lb + 4, minOutline: 4 });
        }
        if (skinOk && !planar) {
          for (const fy of FIN_Y) P.box({ x0: gx - 9.5, x1: gx + 9.5, y0: c + fy - 6, y1: c + fy + 6, z0: -32, z1: -30, mat: 'skin', layer: lb + 3, outline: false,
            emissive: { ramp: 2, k: 0.5 } });
        }
        // source and drain (raised epi) in the gap after this gate
        if (finOk && (!planar || gp / s >= 5)) {
          const ex = gx + gp / 2;
          for (const fy of FIN_Y) {
            P.box({ x0: ex - 13, x1: ex + 13, y0: c + fy - 7, y1: c + fy + 7, z0: -32, z1: -12, mat: 'epi', layer: lb + 3, minOutline: 4 });
            if (hash(seed, i, j * 3 + fy, 12) < 0.10 && gp / s >= 3) {
              P.box({ x0: ex - 7, x1: ex + 7, y0: c + fy - 7, y1: c + fy + 7, z0: -12, z1: 40, mat: 'barrier', layer: lb + 5, minOutline: 4 });
            }
          }
        }
      }
    }
    if (m1Ok) {
      for (let t = 0; t <= 14; t++) {
        if (t === 0 || t === 14) continue;
        const y = c - 210 + 30 * t;
        let x = Math.floor(win.x0 / 100) * 100;
        let q = 0;
        while (x < win.x1) {
          const len = 120 + Math.floor(hash(seed, j * 31 + t, q, 13) * 8) * 90;
          const on = hash(seed, j * 31 + t, q, 14) < 0.55;
          if (on) P.box({ x0: x, x1: x + len - 30, y0: y - 7.5, y1: y + 7.5, z0: 40 + lift * L, z1: 54 + lift * L, mat: 'metal', layer: lb + 6, minOutline: 5, cast: lift < 0.05 });
          x += len + 30 + Math.floor(hash(seed, j * 31 + t, q, 15) * 3) * 30; q++;
        }
      }
    }
  }
  P.floorZ = null;
}

// ---------------------------------------------------------------- hop 2: silicon lattice (stub)
// Diamond cubic: fcc plus an fcc shifted by (1/4,1/4,1/4), in units of a = 0.543 nm.
const BASIS = [[0, 0, 0], [0, .5, .5], [.5, 0, .5], [.5, .5, 0], [.25, .25, .25], [.25, .75, .75], [.75, .25, .75], [.75, .75, .25]];

export function buildLattice(P, cam, st, seed, opts = {}) {
  const lb = opts.layerBase || 0;
  const a = SCALE.siCellNm, r = 0.075;          // drawn radius 0.075 nm: smaller than the real 0.111 nm so atoms do not merge
  let win = windowFor(cam, -a, 0, 1.0);
  const c0 = P.clip;
  if (c0) win = { x0: Math.max(win.x0, c0.x0), x1: Math.min(win.x1, c0.x1), y0: Math.max(win.y0, c0.y0), y1: Math.min(win.y1, c0.y1) };
  if (win.x1 <= win.x0 || win.y1 <= win.y0) return;
  const i0 = Math.floor(win.x0 / a), i1 = Math.ceil(win.x1 / a), j0 = Math.floor(win.y0 / a), j1 = Math.ceil(win.y1 / a);
  const sPx = cam.s;
  const dPx = 2 * r / sPx;
  if (dPx < 2.6) {
    // Atoms under 3 px are not drawn (too many, too small). What grows in before them: a grid of lines every
    // four cells (2.17 nm), then one dot for each cell from 4 px a cell. Flat colours, no blend.
    const g = 4 * a, gpx = g / sPx;
    if (gpx >= 5) {
      const t = Math.max(sPx, 0.03);
      for (let i = Math.floor(win.x0 / g); i <= Math.ceil(win.x1 / g); i++) P.box({ x0: i * g, x1: i * g + t, y0: win.y0, y1: win.y1, z0: -0.02, z1: -0.01, mat: 'atom', layer: lb + 1, topShade: 0, outline: false, cast: false });
      for (let j = Math.floor(win.y0 / g); j <= Math.ceil(win.y1 / g); j++) P.box({ x0: win.x0, x1: win.x1, y0: j * g, y1: j * g + t, z0: -0.02, z1: -0.01, mat: 'atom', layer: lb + 1, topShade: 0, outline: false, cast: false });
    }
    if (a / sPx >= 4) {
      for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) P.sphere((i + 0.5) * a, (j + 0.5) * a, 0, sPx, 'atom', lb + 2, { shade: 1, flat: true });
    }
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
      const shade = q[2] > 0.7 ? 2 : 1;
      P.sphere(x, y, z, r, 'atom', lb + 1 + Math.round(q[2] * 4), { shade: dop ? 3 : shade, emissive: dop ? { color: '#ffffff', k: 0.9 } : (q[2] > 0.7 ? { color: '#6ff0e0', k: 0.15 } : null) });
      if (bondPx >= 3 && q[2] > 0.7) {
        // bond to the neighbour at (-1/4,-1/4,-1/4) a. It is a real diamond-cubic bond.
        P.cap([x, y, z], [x - a * 0.25, y - a * 0.25, z - a * 0.25], r * 0.5, 'bond', lb + 3.5, { shade: 1 });
      }
    }
  }
}

// ---------------------------------------------------------------- parallax layers (screen space)
// Far layer: the package cavity behind the scene. It zooms at 0.45 of the log rate of the world, so it grows
// slowly while the world rushes past. It is two steps above the clear colour and has no detail to compete with
// the world. It is not to scale and nothing on it is measured (DECISIONS F3: the package is a far layer only).
// It is drawn in the lead-in and in hop 0 until the camera looks down (it is the back wall of a side view).
export const FAR_RATE = 0.45, NEAR_RATE = 1.6;
export function buildFar(cam, hop, hopIdx, st, seed) {
  const out = [];
  if (!(hop.lead || (hopIdx === 0 && !st.post)) || cam.sp > 0.55) return out;
  const pal = st.pal;
  const rp = ramp('far', pal), ac = ramp('accent', pal);
  const zf = Math.pow(LEAD_IN.nmPerPx / st.s, FAR_RATE);
  const horizon = st.ay - 6;                        // the far layer ends behind the pad line
  const R = Math.round;
  const push = (x, y, w, h, col, em) => {
    if (x + w < 0 || x > SCREEN.w || y + h < 0 || y > SCREEN.h || w < 1 || h < 1) return;
    const x0 = Math.max(-2, x), x1 = Math.min(SCREEN.w + 2, x + w), y0 = Math.max(-2, y), y1 = Math.min(SCREEN.h + 2, y + h);
    out.push(rect(R(x0), R(y0), Math.max(1, R(x1 - x0)), Math.max(1, R(y1 - y0)), col, em ? { emissive: em } : {}));
  };
  // back wall: one flat tone up to the horizon, and a lighter band low on the wall (stepped, no blend)
  push(0, 0, SCREEN.w, horizon, rp[0]);
  push(0, horizon - 34 * zf, SCREEN.w, 34 * zf, rp[1]);
  // pillars (lead fingers of the frame): a body, a lit left edge, a dark right edge, a cap and a small lamp
  for (let i = -8; i <= 8; i++) {
    const X = i * 96 + (hash(seed, i, 71) - 0.5) * 40, w = (22 + hash(seed, i, 72) * 22) * zf;
    const x = st.ax + X * zf - w / 2;
    if (x > SCREEN.w || x + w < 0) continue;
    push(x, 0, w, horizon, rp[2]);
    push(x, 0, Math.max(2, w * 0.18), horizon, rp[3]);
    push(x + w - Math.max(2, w * 0.22), 0, Math.max(2, w * 0.22), horizon, rp[1]);
    const cy = horizon - (60 + hash(seed, i, 73) * 70) * zf;
    push(x - 2 * zf, cy, w + 4 * zf, 7 * zf, rp[3]);
    push(x - 2 * zf, cy + 7 * zf, w + 4 * zf, 2 * zf, rp[0]);
    if (hash(seed, i, 74) < 0.6) {
      const lw = Math.max(2, 4 * zf), lh = Math.max(3, 9 * zf), lx = x + w * 0.5 - lw / 2, ly = cy - 26 * zf;
      push(lx - 1, ly - 1, lw + 2, lh + 2, rp[0]);
      push(lx, ly, lw, lh, ac[1], { color: ac[2], k: 0.5 });
    }
  }
  // a far beam between the pillars
  push(0, horizon - 150 * zf, SCREEN.w, 9 * zf, rp[1]);
  return out;
}

// Near dust: a few large specks close to the camera. They zoom at 1.6 times the log rate of the world, so they
// cross the screen while the world grows. Each is one flat colour. They keep clear of the hero.
export function nearShapes(seed, st) {
  const out = [];
  const pal = st.pal;
  const ac = ramp(pal === 'B2' ? 'barrier' : 'accent', pal);
  const N = 14;
  const lead = st.lead ? 1 : 0;
  for (let i = 0; i < N; i++) {
    const a = hash(seed, i, 0, 81) * Math.PI * 2;
    const ph = (hash(seed, i, 0, 82) + (st.decades + lead * 7) * NEAR_RATE * 0.55) % 1;
    const rho = 26 * Math.pow(14, ph);                   // 26 px .. 364 px from the hero
    const x = Math.round(st.ax + Math.cos(a) * rho * 1.5), y = Math.round(st.ay - 24 + Math.sin(a) * rho);
    const d = Math.round(2 + ph * 5);                     // 2 px far from the camera, 7 px close to it
    if (x < -d || x >= SCREEN.w || y < -d || y >= SCREEN.h) continue;
    out.push(rect(x, y, d, d, ac[ph > 0.6 ? 1 : 0], { r: d >= 5 ? 1 : 0 }));
    if (d >= 4) out.push(rect(x, y, d - 2, 1, ac[2]));     // a lit top edge: two steps on a speck
  }
  return out;
}
