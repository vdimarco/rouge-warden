// Procedural worlds of the descent. Each builder fills a Painter with boxes, polygons and spheres.
// All sizes are nm from SCALE.md. All noise comes from hash(seed, ...), so a frame depends only on (seed, t).
// Origin of every world: the point under the hero's feet.
import { SCALE } from './scale.js';
import { windowFor } from './project.js';
import { shadeOf } from './colors.js';

// Integer hash to [0,1). Same inputs, same output, on every machine.
export function hash(seed, a, b = 0, c = 0) {
  let h = (seed ^ 0x9e3779b9) >>> 0;
  h = Math.imul(h ^ (a | 0), 0x85ebca6b); h ^= h >>> 13;
  h = Math.imul(h ^ (b | 0), 0xc2b2ae35); h ^= h >>> 16;
  h = Math.imul(h ^ (c | 0), 0x27d4eb2f); h ^= h >>> 15;
  return (h >>> 0) / 4294967296;
}

// ---------------------------------------------------------------- hop 0, before the flash
// Side view of the package: a bond pad on a copper stack, and a hair lying behind it.
const HAIR = { r: SCALE.hairNm / 2, yc: -(SCALE.hairNm / 2) - 2000, rowDeg: 9.5 };

export function buildPackage(P, cam, st, seed) {
  const s = cam.s;
  // Pad stack: pad metal, barrier, dielectric, via columns. Cross-section shows on the +y face.
  const X0 = -60000, X1 = 60000, Y0 = -80000, Y1 = 20000, PAD_X1 = 18000;
  P.box({ x0: X0, x1: X1, y0: Y0, y1: Y1, z0: -30000, z1: -3200, mat: 'diel', layer: 0 });
  // via columns in the stack (copper, with a barrier skin)
  const w = windowFor(cam, -12000, 0);
  const vp = 6000;
  for (let i = Math.floor(w.x0 / vp); i <= Math.ceil(w.x1 / vp); i++) {
    const cx = i * vp + (hash(seed, i, 1) - 0.5) * 600;
    const bw = 2000 + Math.round(hash(seed, i, 2) * 3) * 400;
    P.box({ x0: cx - bw / 2 - 300, x1: cx + bw / 2 + 300, y0: Y0, y1: Y1 - 400, z0: -14000, z1: -3200, mat: 'barrier', layer: 1, minOutline: 8 });
    P.box({ x0: cx - bw / 2, x1: cx + bw / 2, y0: Y0, y1: Y1 - 200, z0: -14000, z1: -3200, mat: 'metal', layer: 2, minOutline: 8 });
  }
  P.box({ x0: X0, x1: PAD_X1, y0: Y0, y1: Y1, z0: -3200, z1: 0, mat: 'metal', layer: 3 });
  P.box({ x0: X0, x1: PAD_X1, y0: Y0, y1: Y1, z0: -3500, z1: -3200, mat: 'barrier', layer: 3, outline: false });
  // passivation to the right of the pad
  P.box({ x0: PAD_X1, x1: X1, y0: Y0, y1: Y1, z0: -3200, z1: -1500, mat: 'diel', layer: 3 });
  // Grains on the pad top (visible when the camera tilts). Hex cells, about 1.5 um.
  if (cam.sp > 0.06) {
    const g = 1500, dx = g * 1.5, dy = g * Math.sqrt(3);
    const win = windowFor(cam, 0, 0, 1.1);
    const xa = Math.max(win.x0, X0), xb = Math.min(win.x1, PAD_X1 - 200);
    const ya = Math.max(win.y0, -1500), yb = Math.min(win.y1, Y1);
    for (let q = Math.floor(xa / dx) - 1; q <= Math.ceil(xb / dx) + 1; q++) {
      for (let r = Math.floor(ya / dy - q / 2) - 1; r <= Math.ceil(yb / dy - q / 2) + 1; r++) {
        const cx = q * dx + (hash(seed, q, r, 3) - 0.5) * g * 0.5;
        const cy = (r + q / 2) * dy + (hash(seed, q, r, 4) - 0.5) * g * 0.5;
        if (cx < xa - g || cx > xb + g || cy < ya - g || cy > yb + g) continue;
        const pts = [];
        for (let k = 0; k < 6; k++) { const a = k * Math.PI / 3; pts.push(cx + Math.cos(a) * g * 0.94, cy + Math.sin(a) * g * 0.94, 0); }
        const sh = hash(seed, q, r, 5) < 0.55 ? 1 : 2;
        P.poly(pts, [0, 0, 1], 'metal', 4, { shade: sh, outline: true, minOutline: 5 });
      }
    }
  }
  buildHair(P, cam, st, seed);
}

// The hair: a cylinder along x. Cuticle scales are rows of tiles on its surface. Fine ridges show when close.
function buildHair(P, cam, st, seed) {
  const { r: R, yc, rowDeg } = HAIR;
  const s = cam.s;
  const dTh = rowDeg * Math.PI / 180;
  const nRows = Math.round(2 * Math.PI / dTh);
  const xr = 240 * s * 1.4 / Math.max(Math.abs(cam.cy), 0.5);
  const surf = (x, th) => [x, yc + R * Math.sin(th), R * (1 - Math.cos(th))];
  const pw = 13000;                     // one scale is about 13 um long along the hair and 6 um wide (cuticle, Z1)
  for (let k = 0; k < nRows; k++) {
    const a = k * dTh, b = (k + 1) * dTh, m = (a + b) / 2;
    const n = [0, Math.sin(m), -Math.cos(m)];
    // face check at the row centre
    const facingV = n[2] * cam.sp + n[1] * cam.cp;
    if (facingV <= 0.02) continue;
    // reject rows that have no height above the pad
    const zMid = R * (1 - Math.cos(m));
    const nl = shadeOf(n);
    // row band
    P.poly([...surf(-xr, a), ...surf(xr, a), ...surf(xr, b + 0.05), ...surf(-xr, b + 0.05)], n, 'hair', 5, { shade: Math.max(0, nl - 1), outline: false });
    // scales
    const off = (k % 2) * pw / 2;
    for (let i = Math.floor((-xr - off) / pw) - 1; i <= Math.ceil((xr - off) / pw) + 1; i++) {
      const x0 = i * pw + off + 300, x1 = x0 + pw - 600, xm = (x0 + x1) / 2, wd = x1 - x0;
      const jig = (hash(seed, i, k, 7) - 0.5) * 0.03;
      // a scale: flat top edge, rounded free edge that overlaps the next row
      const pts = [...surf(x0, a), ...surf(x1, a), ...surf(x1, b + 0.04), ...surf(x1 - wd * 0.18, b + 0.085), ...surf(xm, b + 0.105 + jig),
        ...surf(x0 + wd * 0.18, b + 0.085), ...surf(x0, b + 0.04)];
      const sh = Math.max(0, Math.min(3, nl + (hash(seed, i, k, 8) < 0.3 ? 1 : 0)));
      P.poly(pts, n, 'hair', 6, { shade: sh, outline: true, minOutline: 8 });
      // fine ridges inside the scale, when they are at least 6 px apart (new detail below about 66 nm/px)
      const spacing = 420;
      if (spacing / s >= 6) {
        const per = Math.max(1, Math.round(R * (b - a) / spacing));
        for (let q = 1; q < per; q++) {
          const th = a + (q + 0.4 * hash(seed, k * 97 + i, q, 9)) * (b - a) / per;
          const y = surf(0, th);
          P.cap([x0 + 500, y[1], y[2]], [x1 - 500, y[1], y[2]], 90, 'hair', 7, { shade: Math.max(0, sh - 1) });
        }
      }
    }
  }
}

// ---------------------------------------------------------------- the die floor and the transistor
// Plan view of standard cells that lifts into a FinFET stack. Origin: top of one gate, under the hero.
// z = 0 gate top, z = -30 fin top, z = -72 floor. M1 sits at z = +40.
const ROW = 480, FIN_Y = [-42, 0, 42];

export function buildDie(P, cam, st, seed, lift, opts = {}) {
  const s = cam.s;
  const L = 1100;                                    // how far M1 lifts (nm)
  const zlo = -72, zhi = 60 + lift * L;
  const win = windowFor(cam, zlo, zhi, 1.18);
  // floor: dielectric slab and a copper-ish bulk. The top face is the floor of the world.
  P.box({ x0: win.x0, x1: win.x1, y0: win.y0, y1: win.y1, z0: -2000, z1: -72, mat: 'diel', layer: 0, outline: false });
  const r0 = Math.floor((win.y0 + 260) / ROW), r1 = Math.ceil((win.y1 - 260) / ROW);
  const gp = SCALE.gatePitchNm;
  const gateOk = gp / s >= 2.2, finOk = SCALE.finPitchNm / s >= 2.2, m1Ok = SCALE.pitchNm / s >= 2.4;
  const skinOk = s < 1.6;
  const planar = cam.sp > 0.97;                       // seen from straight above: legs and skin are hidden, skip them
  const i0 = Math.floor(win.x0 / gp), i1 = Math.ceil(win.x1 / gp);
  for (let j = r0; j <= r1; j++) {
    const c = j * ROW;
    // power rails: wide M1 on the cell edges
    for (const side of (lift < 0.62 ? [-1, 1] : [])) {
      const y = c + side * 240;
      P.box({ x0: win.x0, x1: win.x1, y0: y - 30, y1: y + 30, z0: 40 + lift * L, z1: 54 + lift * L, mat: side < 0 ? 'metal' : 'accent', layer: 6, minOutline: 6 });
    }
    if (finOk) {
      for (const fy of FIN_Y) P.box({ x0: win.x0, x1: win.x1, y0: c + fy - 4, y1: c + fy + 4, z0: -72, z1: -32, mat: 'fin', layer: 1, minOutline: 4 });
    }
    if (gateOk) {
      for (let i = i0; i <= i1; i++) {
        const gx = i * gp;
        if (hash(seed, i, j, 11) < 0.07) continue;        // a few dummy gaps in the row
        P.box({ x0: gx - 7.5, x1: gx + 7.5, y0: c - 52, y1: c + 52, z0: -30, z1: 0, mat: 'metal', layer: 4, minOutline: 4 });
        if (!planar) {
          P.box({ x0: gx - 7.5, x1: gx + 7.5, y0: c - 60, y1: c - 46, z0: -72, z1: -30, mat: 'metal', layer: 4, minOutline: 4 });
          P.box({ x0: gx - 7.5, x1: gx + 7.5, y0: c + 46, y1: c + 60, z0: -72, z1: -30, mat: 'metal', layer: 4, minOutline: 4 });
        }
        if (skinOk && !planar) {
          for (const fy of FIN_Y) P.box({ x0: gx - 9.5, x1: gx + 9.5, y0: c + fy - 6, y1: c + fy + 6, z0: -32, z1: -30, mat: 'skin', layer: 3, outline: false,
            emissive: { color: '#8ef0b8', k: 0.5 } });
        }
        // source and drain (raised epi) in the gap after this gate
        if (finOk && (!planar || gp / s >= 5)) {
          const ex = gx + gp / 2;
          for (const fy of FIN_Y) {
            P.box({ x0: ex - 13, x1: ex + 13, y0: c + fy - 7, y1: c + fy + 7, z0: -32, z1: -12, mat: 'epi', layer: 3, minOutline: 4 });
            if (hash(seed, i, j * 3 + fy, 12) < 0.10 && gp / s >= 3) {
              P.box({ x0: ex - 7, x1: ex + 7, y0: c + fy - 7, y1: c + fy + 7, z0: -12, z1: 40, mat: 'barrier', layer: 5, minOutline: 4 });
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
          if (on) P.box({ x0: x, x1: x + len - 30, y0: y - 7.5, y1: y + 7.5, z0: 40 + lift * L, z1: 54 + lift * L, mat: 'metal', layer: 6, minOutline: 5 });
          x += len + 30 + Math.floor(hash(seed, j * 31 + t, q, 15) * 3) * 30; q++;
        }
      }
    }
  }
}

// ---------------------------------------------------------------- hop 2: silicon lattice (stub)
// Diamond cubic: fcc plus an fcc shifted by (1/4,1/4,1/4), in units of a = 0.543 nm.
const BASIS = [[0, 0, 0], [0, .5, .5], [.5, 0, .5], [.5, .5, 0], [.25, .25, .25], [.25, .75, .75], [.75, .25, .75], [.75, .75, .25]];

export function buildLattice(P, cam, st, seed) {
  const a = SCALE.siCellNm, r = 0.075;          // drawn radius 0.075 nm: smaller than the real 0.111 nm so atoms do not merge
  const win = windowFor(cam, -a, 0, 1.0);
  const i0 = Math.floor(win.x0 / a), i1 = Math.ceil(win.x1 / a), j0 = Math.floor(win.y0 / a), j1 = Math.ceil(win.y1 / a);
  const sPx = cam.s;
  const dPx = 2 * r / sPx;
  if (dPx < 2.6) return;                              // atoms under 3 px are not drawn (too many, too small)
  const bondPx = SCALE.siBondNm / sPx;
  for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) {
    for (let b = 0; b < 8; b++) {
      const q = BASIS[b];
      if (q[2] < (dPx >= 6 ? 0.5 : 0.7)) continue;      // top sub-layer only until the atoms are large
      const x = (i + q[0]) * a, y = (j + q[1]) * a, z = -a + q[2] * a;
      // lit sphere. Deeper layers are darker. A rare bright atom: a dopant (game licence).
      const dop = hash(seed, i, j, b) < 0.004;
      const shade = q[2] > 0.7 ? 2 : 1;
      P.sphere(x, y, z, r, 'atom', 1 + Math.round(q[2] * 4), { shade: dop ? 3 : shade, emissive: dop ? { color: '#ffffff', k: 0.9 } : (q[2] > 0.7 ? { color: '#6ff0e0', k: 0.15 } : null) });
      if (bondPx >= 3 && q[2] > 0.7) {
        // bond to the neighbour at (-1/4,-1/4,-1/4) a. It is a real diamond-cubic bond.
        P.cap([x, y, z], [x - a * 0.25, y - a * 0.25, z - a * 0.25], r * 0.5, 'bond', 3.5, { shade: 1 });
      }
    }
  }
}
