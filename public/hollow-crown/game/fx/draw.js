// Held shapes the effect data draws (see pen.js). Each takes (pen, x, y, z, u, inst, ...) like a
// part's draw callback: x, y, z is the anchor, u runs 0..1 over the part. Shapes follow the locked
// FX strips in refs/locked/ui-fx/ (LOCKED.md "ui-fx"): dark rims, stepped bands, square pixels.
import { hash2 } from './pen.js';

const TAU = Math.PI * 2;
const FLAME = ['#fff1c9', '#ffd27a', '#ff8a2a', '#c8703f', '#a8301a'];

// Stepped time: shapes change at 10 frames a second, like the pose step (no smooth crawl).
const stepT = (t, hz = 10) => Math.floor(t * hz);

// A ring of burning ground (Furnace Drop): dark brick rim, mortar, glowing inner edge, flame tongues.
export function flameRing(pen, x, y, z, r, u, I, o = {}) {
  const f = stepT(I.t, 12), fall = o.fall ?? 1 - Math.max(0, u - 0.7) / 0.3;
  pen.ring(x, y, z, r + pen.tw * 1.5, '#2b1d1a');
  pen.ring(x, y, z, r + pen.tw * 0.5, (a, k) => (k % 7 === 0 ? '#5a2e22' : k % 2 ? '#9c4a2f' : '#c8703f'));
  pen.ring(x, y, z, r - pen.tw * 0.6, '#e8a15a', true);
  pen.ring(x, y + 0.02, z, r - pen.tw * 1.6, '#ff8a2a', true, { dotted: 3 });
  // tongues every other sample, 1 to 5 px tall, flicker per stepped frame
  const n = Math.ceil(TAU * r / (pen.tw * 1.6));
  for (let k = 0; k < n; k++) {
    const h = Math.floor((1 + hash2(k, f) * 4.5) * fall * (o.height ?? 1));
    if (h <= 0) continue;
    const a = (k / n) * TAU, px = x + Math.cos(a) * r, pz = z + Math.sin(a) * r;
    for (let j = 0; j < h; j++) pen.bb(px, y, pz, 0, j + 1, FLAME[Math.min(FLAME.length - 1, Math.floor((j / h) * 3) + (j === h - 1 ? 1 : 0))], true);
  }
}

// A glowing shot: stepped orb with a dark rim and a short streak behind it (locked bolt strips).
export function shotOrb(pen, x, y, z, I, o) {
  const R = o.r ?? 2;
  if (o.streak) {
    const L = o.streak * pen.tw;
    for (let k = 1; k <= o.streak; k++) {
      if (hash2(k, stepT(I.t, 15)) > 0.75) continue;
      const c = o.trail[Math.min(o.trail.length - 1, Math.floor((k / o.streak) * o.trail.length))];
      pen.px(x - I.vx * L * (k / o.streak) * 1.0, y + (hash2(k, 3) - 0.5) * pen.tv * 2, z - I.vz * L * (k / o.streak), c, true);
    }
  }
  pen.orb(x, y, z, R, o.colors, o.rim, true);
}

// A crystal or glass shell over a unit (Glass Bulwark, Shatterward, Hold Fast): lines of leading
// over see-through panes. r: radius, h: height in tiles. lead: leading color, pane: pane color.
export function shell(pen, x, y, z, r, h, I, o) {
  const merid = o.merid ?? 10, lats = o.lats ?? 2;
  // leading: meridians (front half drawn full, back half every other sample) and latitude rings
  for (let m = 0; m < merid; m++) {
    const a = (m / merid) * TAU + (o.turn || 0), back = Math.sin(a) < 0;
    const n = Math.ceil((Math.PI / 2) * Math.max(r, h) / (pen.tw * 1.1));
    for (let k = 0; k <= n; k++) {
      if (back && k % 2) continue;
      const p = (k / n) * (Math.PI / 2), rr = Math.cos(p) * r;
      pen.px(x + Math.cos(a) * rr, y + Math.sin(p) * h, z + Math.sin(a) * rr, o.lead, false);
    }
  }
  for (let l = 1; l <= lats; l++) {
    const p = (l / (lats + 1)) * (Math.PI / 2);
    pen.ring(x, y + Math.sin(p) * h, z, Math.cos(p) * r, o.lead, false, { dotted: 0 });
  }
  pen.ring(x, y + 0.03, z, r, o.base || o.pane, true);
  // panes: sparse glowing fill on the front half, fixed per sample (see-through glass)
  const step = pen.tw * 3;
  for (let pa = 0.12; pa < Math.PI / 2; pa += step / Math.max(r, 0.3)) {
    const rr = Math.cos(pa) * r, n = Math.max(3, Math.ceil(Math.PI * rr / step));
    for (let k = 0; k < n; k++) {
      const a = (k / n) * Math.PI + (pa * 7) % 0.4;
      const hv = hash2(k * 31 + Math.round(pa * 100), 7);
      if (hv > (o.density ?? 0.5)) continue;
      const c = hv < 0.08 ? o.glint || o.pane : o.pane;
      pen.px(x + Math.cos(a) * rr, y + Math.sin(pa) * h, z + Math.sin(a) * rr, c, true);
    }
  }
}

// Rising glass panes (the first frames of Prism Dome): a ring of vertical panes up to height h.
export function panes(pen, x, y, z, r, h, I, o) {
  const n = o.count ?? 14;
  for (let m = 0; m < n; m++) {
    const a = (m / n) * TAU, cx = Math.cos(a), cz = Math.sin(a);
    const top = h * (0.75 + 0.25 * hash2(m, 5)) * (o.jag ? 1 - 0.35 * hash2(m, o.jag) : 1);
    const rows = Math.max(1, Math.ceil(top / pen.tv));
    for (let j = 0; j <= rows; j++) {
      const py = y + (j / rows) * top;
      pen.px(x + cx * r, py, z + cz * r, o.lead, false); // pane edge
      if (j % 2 === 0 && j < rows) { // see-through pane fill between this edge and the next
        const b = a + (TAU / n) * 0.5;
        pen.px(x + Math.cos(b) * r, py, z + Math.sin(b) * r, (j + m) % 5 === 0 ? o.glint : o.pane, true);
      }
    }
  }
  pen.ring(x, y + 0.03, z, r, o.pane, true);
}

// Moth wings on a billboard with teal eye spots (Lampsnuffer). open: 0 folded .. 1 spread.
export function mothWings(pen, x, y, z, open, I) {
  const rx = Math.round(3 + 6 * open), ry = 5;
  for (const side of [-1, 1]) {
    const cx = side * (rx + 1);
    for (let dy = -ry; dy <= ry; dy++) {
      for (let dx = -rx; dx <= rx; dx++) {
        const e = (dx * dx) / (rx * rx + 0.1) + (dy * dy) / (ry * ry);
        if (e > 1.05) continue;
        const ex = dx - side * Math.round(rx * 0.1), d = Math.sqrt(ex * ex + dy * dy);
        let c = e > 0.7 ? '#3c2a5a' : '#8d74b8';
        if (open > 0.4 && d <= 2.6) c = d <= 1.2 ? '#c8fff4' : d <= 2.0 ? '#4fe0d0' : '#10131f';
        if (dy > ry - 2 && e > 0.5) c = '#3c2a5a';
        pen.bb(x, y, z, cx + dx, dy, c, c === '#4fe0d0' || c === '#c8fff4');
      }
    }
  }
  for (let dy = -4; dy <= 3; dy++) pen.bb(x, y, z, 0, dy, dy > 1 ? '#4fe0d0' : '#2a1d1c', dy > 1);
  pen.bb(x, y, z, -1, 5, '#3c2a5a'); pen.bb(x, y, z, 1, 5, '#3c2a5a'); pen.bb(x, y, z, -2, 6, '#3c2a5a'); pen.bb(x, y, z, 2, 6, '#3c2a5a');
}

// Crown of roots round an empty centre with teal cracks (Elder Rising). grow: 0..1.
export function rootRing(pen, x, y, z, r, grow, I) {
  pen.ring(x, y, z, r + pen.tw, '#23304a');
  pen.ring(x, y + 0.01, z, r, (a, k) => (k % 3 ? '#5ff2e0' : '#3d818c'), true);
  pen.ring(x, y, z, r - pen.tw * 1.2, '#2f5a3a');
  // cracks inside the ring: zigzags from the rim toward the centre
  for (let c = 0; c < 7; c++) {
    let a = (c / 7) * TAU + 0.3, d = r * 0.92;
    let px = x + Math.cos(a) * d, pz = z + Math.sin(a) * d;
    for (let s = 0; s < 6; s++) {
      a += (hash2(c, s) - 0.5) * 1.2; d *= 0.78;
      const nx = x + Math.cos(a) * d, nz = z + Math.sin(a) * d;
      pen.line(px, y + 0.01, pz, nx, y + 0.01, nz, '#5ff2e0', true);
      px = nx; pz = nz;
    }
  }
  // roots: bent bark spikes leaning out, each with a fork, grown from the first frame
  const n = 12, H = 1.1 * grow;
  for (let m = 0; m < n; m++) {
    const a = (m / n) * TAU + hash2(m, 9) * 0.3, cx = Math.cos(a), cz = Math.sin(a);
    const h = H * (0.7 + 0.5 * hash2(m, 2)), lean = 0.25 + 0.2 * hash2(m, 4);
    const bx = x + cx * r, bz = z + cz * r;
    const tx = bx + cx * lean, tz = bz + cz * lean;
    pen.line(bx, y, bz, tx, y + h, tz, (t) => (t < 0.3 ? '#3a2a20' : t < 0.8 ? '#6a4a30' : '#8a8f96'));
    pen.line(bx + cx * 0.1, y, bz + cz * 0.1, tx + cx * 0.08, y + h * 0.95, tz + cz * 0.08, '#2a1d1c');
    if (h > 0.4) { // fork
      const fy = y + h * 0.6, fx = bx + cx * lean * 0.6, fz = bz + cz * lean * 0.6, s = m % 2 ? 1 : -1;
      pen.line(fx, fy, fz, fx - cz * 0.3 * s + cx * 0.15, fy + h * 0.3, fz + cx * 0.3 * s + cz * 0.15, '#6a4a30');
    }
  }
}

// Flat sound ring with a violet band (Grand Chord, Echo Note). band: width in tiles (0: thin ring only).
export function soundRing(pen, x, y, z, r, band, I, o = {}) {
  pen.ring(x, y + 0.01, z, r, o.edge || '#6fe6ff', true);
  if (band <= 0) return;
  const rows = Math.max(1, Math.round(band / (pen.tw * 0.9)));
  for (let j = 1; j <= rows; j++) {
    const rr = r - (j / (rows + 1)) * band;
    pen.ring(x, y, z, rr, j === rows ? '#3c2a5a' : j % 2 ? '#6a4a9a' : '#b07aff', j % 2 === 0, j === rows ? null : { dotted: j % 3 === 0 ? 4 : 0 });
  }
  pen.ring(x, y + 0.01, z, r - band, o.inner || '#6fe6ff', true);
}

// Orbiting crystal shards on a ring (Grand Chord): count shards at radius r, bobbing.
export function orbitShards(pen, x, y, z, r, I, count = 3, speed = 1.3) {
  for (let k = 0; k < count; k++) {
    const a = I.t * speed + (k / count) * TAU, bob = Math.round(Math.sin(I.t * 4 + k) * 1.5);
    pen.diamond(x + Math.cos(a) * r, y + 0.5 + bob * pen.tv, z + Math.sin(a) * r, 7, '#6fe6ff', '#3d818c');
  }
}

// A molten or lava pool: dithered disc with a dark crust edge and stepped bubbles.
export function lavaPool(pen, x, y, z, r, u, I, colors = ['#fff1c9', '#ffb02e', '#ff6a1f', '#a8301a']) {
  const f = stepT(I.t, 6), shrink = u > 0.8 ? 1 - (u - 0.8) / 0.2 * 0.5 : 1;
  pen.ring(x, y, z, r * shrink, '#3a2a2e');
  pen.disc(x, y + 0.01, z, r * shrink * 0.95, (d, gx, gz) => {
    const h = hash2(Math.round(gx * 14) + f * 13, Math.round(gz * 14));
    return d < 0.45 && h > 0.8 ? colors[0] : d < 0.7 ? colors[h > 0.5 ? 1 : 2] : colors[h > 0.6 ? 2 : 3];
  }, true, 0.55, 3);
}

// An arc slash (claws, Maul): pixels on an arc in front of the unit, sweeping over u.
export function slash(pen, x, y, z, r, I, u, o) {
  const base = Math.atan2(I.dz, I.dx), half = (o.angle ?? 90) * Math.PI / 360;
  const a0 = base - half, a1 = a0 + 2 * half * Math.min(1, u * 1.6);
  const n = Math.ceil((a1 - a0) * r / (pen.tw * 0.8));
  for (let k = 0; k <= n; k++) {
    const a = a0 + (a1 - a0) * (k / Math.max(1, n));
    const t = k / Math.max(1, n);
    pen.px(x + Math.cos(a) * r, y + (o.lift ?? 0.6) + t * 0.2, z + Math.sin(a) * r, t > 0.8 ? o.colors[0] : t > 0.4 ? o.colors[1] : o.colors[2], true);
    if (o.thick) pen.px(x + Math.cos(a) * (r - pen.tw * 1.2), y + (o.lift ?? 0.6) + t * 0.2, z + Math.sin(a) * (r - pen.tw * 1.2), o.colors[2], false);
  }
}

// A light beam from the source along the cast direction (Lens Beam): white core, amber edges.
export function beam(pen, x, y, z, len, I, u, o) {
  const ex = x + I.dx * len, ez = z + I.dz * len, px = -I.dz * pen.tw * 1.1, pz = I.dx * pen.tw * 1.1;
  const thin = u > 0.6 ? 1 : 0;
  pen.line(x, y, z, ex, y, ez, o.core, true);
  if (!thin) {
    pen.line(x + px, y, z + pz, ex + px, y, ez + pz, o.edge, true);
    pen.line(x - px, y, z - pz, ex - px, y, ez - pz, o.edge, true);
  }
  pen.line(x + px * 2, y - pen.tv, z + pz * 2, ex + px * 2, y - pen.tv, ez + pz * 2, o.dark, false, 2);
}

// A streak from the source to the target (dives, blinks): head at u, tail behind.
export function streak(pen, I, x0, y0, z0, x1, y1, z1, u, o) {
  const h = Math.min(1, u), t0 = Math.max(0, h - (o.tail ?? 0.6));
  const ax = x0 + (x1 - x0) * t0, ay = y0 + (y1 - y0) * t0, az = z0 + (z1 - z0) * t0;
  const bx = x0 + (x1 - x0) * h, by = y0 + (y1 - y0) * h, bz = z0 + (z1 - z0) * h;
  pen.line(ax, ay, az, bx, by, bz, (t, k) => (t > 0.85 ? o.head : k % 3 === 0 && o.dots ? o.dots : o.body), true);
  pen.line(ax, ay - pen.tv, az, bx, by - pen.tv, bz, o.edge, false, 1);
}

// Root wrap round a unit's feet (Root Snare hit, Molten Bead root): bent spikes on a small ring.
export function wrap(pen, x, y, z, r, I, colors) {
  const n = 7;
  for (let m = 0; m < n; m++) {
    const a = (m / n) * TAU + 0.4, cx = Math.cos(a), cz = Math.sin(a), h = 0.45 + 0.35 * hash2(m, 1);
    pen.line(x + cx * r, y, z + cz * r, x + cx * r * 0.6, y + h, z + cz * r * 0.6, (t) => (t < 0.5 ? colors[0] : t < 0.85 ? colors[1] : colors[2]), colors.glow === true);
  }
  pen.ring(x, y + 0.02, z, r, colors[1], colors.glow === true);
}
