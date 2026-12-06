// The pen draws held pixels: shapes that last while an effect runs (rings, domes, wings, orbs).
// Each frame the held store is cleared and every live shape is drawn again as one-texel particles
// with no speed, so the engine snaps each one to the texel grid (no pixel is blended across two).
// World steps: one texel across is `tw` tiles (1/14 at default zoom); one texel up on a billboard is
// `tv` tiles of height (1/9: a vertical metre covers 14 x cos 50 deg = 9 px, ARCHITECTURE 0.2).
// Source for the stepped pixel shapes: Bresenham-style sampling at under one texel per step, as in
// classic sprite drawing (Foley and van Dam, "Computer Graphics", scan conversion of circles).

const TAU = Math.PI * 2;

export function hash2(a, b) {
  let h = Math.imul((a | 0) ^ 0x9e3779b1, 0x85ebca6b) ^ Math.imul((b | 0) + 0x632be5ab, 0xc2b2ae35);
  h ^= h >>> 15; h = Math.imul(h, 0x2c1b3c6d); h ^= h >>> 12;
  return (h >>> 0) / 4294967296;
}

// store: a held store (held.js) with put(x, y, z, color, glow, size) and clear().
export function createPen(store, opts = {}) {
  const pen = {
    store,
    tw: 1 / 14,
    tv: 1 / 9,
    limit: opts.limit ?? 2400, // held pixels a frame
    count: 0,
    skipped: 0,
    budget: opts.budget || null, // () -> how many more particles may be made in all stores
    room: 0, // pixels left this frame: the held limit, or less when the particle cap is near
    begin() { store.clear(); pen.count = 0; pen.skipped = 0; pen.room = pen.limit; if (pen.budget) pen.room = Math.min(pen.room, pen.budget()); },
    setTexel(tw) { if (tw > 0) { pen.tw = tw; pen.tv = tw / Math.cos(50 * Math.PI / 180); } },
    // One pixel (or a size x size block) at a world point.
    px(x, y, z, color, add = false, size = 1) {
      if (pen.count >= pen.room) { pen.skipped++; return; }
      store.put(x, y, z, color, add, size);
      pen.count++;
    },
    // Billboard pixel: dx texels right, dy texels up from a world point.
    bb(x, y, z, dx, dy, color, add = false, size = 1) { pen.px(x + dx * pen.tw, y + dy * pen.tv, z, color, add, size); },
    // Ground ring (an ellipse on screen). colors: one hex or a function(angle, k) -> hex or null.
    // o: { from, to (angle span), dotted (gap every n samples), jag (radial noise in texels), seed, y(angle) }.
    // Samples step under one texel; the angle steps by rotation (no sin and cos per sample), and a
    // sample on the same screen texel as the one before is skipped (keyed x / tw and the screen row
    // z sin 50 - y cos 50 over tw).
    ring(cx, cy, cz, r, color, add = false, o = null) {
      if (r <= 0) return;
      const n = Math.max(8, Math.ceil(TAU * r / (pen.tw * 0.8)));
      const a0 = o && o.from !== undefined ? o.from : 0, a1 = o && o.to !== undefined ? o.to : TAU;
      const m = Math.max(1, Math.ceil(n * (a1 - a0) / TAU));
      const dotted = o && o.dotted ? o.dotted : 0, half = Math.max(1, dotted >> 1), jag = o && o.jag ? o.jag : 0;
      const yf = o && o.y ? o.y : null, fn = typeof color === 'function', seed = o ? o.seed | 0 : 0;
      const da = (a1 - a0) / m, cd = Math.cos(da), sd = Math.sin(da), itw = 1 / pen.tw;
      let ca = Math.cos(a0), sa = Math.sin(a0), last = NaN;
      for (let k = 0; k < m; k++) {
        const c0 = ca, s0 = sa; ca = c0 * cd - s0 * sd; sa = s0 * cd + c0 * sd;
        if (dotted && (k % dotted) >= half) continue;
        const a = a0 + da * k;
        const c = fn ? color(a, k) : color;
        if (!c) continue;
        const rr = jag ? r + (hash2(k, seed) - 0.5) * jag * pen.tw : r;
        const y = yf ? cy + yf(a, k) : cy;
        const x = cx + c0 * rr, z = cz + s0 * rr;
        const key = Math.round(x * itw) * 65536 + Math.round((z * 0.766 - y * 0.643) * itw);
        if (key === last) continue;
        last = key;
        pen.px(x, y, z, c, add);
      }
    },
    // Filled ground disc, sparse by `density` (0..1), fixed per sample so it does not shimmer.
    disc(cx, cy, cz, r, color, add = false, density = 1, seed = 0, inner = 0) {
      const s = pen.tw * 1.1;
      for (let gz = -r; gz <= r; gz += s * 0.75) {
        for (let gx = -r; gx <= r; gx += s) {
          const d2 = gx * gx + gz * gz;
          if (d2 > r * r || d2 < inner * inner) continue;
          if (density < 1 && hash2(Math.round(gx / s) + seed * 977, Math.round(gz / s) + seed) > density) continue;
          pen.px(cx + gx, cy, cz + gz, typeof color === 'function' ? color(Math.sqrt(d2) / r, gx, gz) : color, add);
        }
      }
    },
    // Billboard disc of radius R texels in stepped bands: colors[0] at the core, rim color at the edge.
    orb(x, y, z, R, colors, rim, add = true) {
      const n = colors.length;
      for (let dy = -R; dy <= R; dy++) {
        for (let dx = -R; dx <= R; dx++) {
          const d = Math.sqrt(dx * dx + dy * dy);
          if (d > R + 0.35) continue;
          if (rim && d > R - 0.65) { pen.bb(x, y, z, dx, dy, rim, false); continue; }
          // offset the core up-left a little, like the locked bolt strips
          const dc = Math.sqrt((dx + 0.6) * (dx + 0.6) + (dy - 0.6) * (dy - 0.6));
          const b = Math.min(n - 1, Math.floor((dc / (R + 0.5)) * n));
          pen.bb(x, y, z, dx, dy, colors[b], add);
        }
      }
    },
    // A straight world line sampled under one texel per step. color: hex or function(t) -> hex or null.
    line(x0, y0, z0, x1, y1, z1, color, add = false, every = 1) {
      const dx = x1 - x0, dy = y1 - y0, dz = z1 - z0;
      const len = Math.max(Math.abs(dx) / pen.tw, Math.abs(dy) / pen.tv, Math.abs(dz) / (pen.tw * 1.3));
      const n = Math.max(1, Math.ceil(len));
      for (let k = 0; k <= n; k++) {
        if (every > 1 && k % every) continue;
        const t = k / n, c = typeof color === 'function' ? color(t, k) : color;
        if (c) pen.px(x0 + dx * t, y0 + dy * t, z0 + dz * t, c, add);
      }
    },
    // A pixel map on a billboard. rows: strings, top row first; pal: { char: hex }; '.' is empty.
    // add: chars listed in addChars draw additive (glowing). flip mirrors left-right.
    sprite(x, y, z, rows, pal, addChars = '', flip = false) {
      const h = rows.length, w = rows[0].length, ox = (w - 1) / 2;
      for (let r = 0; r < h; r++) {
        const row = rows[r];
        for (let c = 0; c < w; c++) {
          const ch = row.charCodeAt(flip ? w - 1 - c : c);
          if (ch === 46) continue; // '.'
          const key = String.fromCharCode(ch);
          pen.bb(x, y, z, c - ox, h - 1 - r, pal[key], addChars.indexOf(key) >= 0);
        }
      }
    },
    // Small crystal diamond on a billboard (h texels tall).
    diamond(x, y, z, h, core, edge, add = true) {
      const half = h >> 1;
      for (let dy = -half; dy <= half; dy++) {
        const w = half - Math.abs(dy) >> 1;
        for (let dx = -w; dx <= w; dx++) pen.bb(x, y, z, dx, dy, Math.abs(dx) === w || Math.abs(dy) === half ? edge : core, add);
      }
    },
  };
  return pen;
}
