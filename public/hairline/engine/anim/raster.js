// A tiny CPU rasterizer for ShapeRecord lists. For checks and tests only. Pure code: runs in node.
// It samples the shape at pixel centres. It has no light, no outline and no dither.

function inside(r, px, py) {
  const dx = px - r.x, dy = py - r.y;
  if (r.type === 'poly') {
    const p = r.pts;
    let c = false;
    for (let i = 0, j = p.length - 2; i < p.length; j = i, i += 2) {
      const xi = p[i], yi = p[i + 1], xj = p[j], yj = p[j + 1];
      if ((yi > dy) !== (yj > dy) && dx < ((xj - xi) * (dy - yi)) / (yj - yi) + xi) c = !c;
    }
    return c;
  }
  const a = -(r.rot || 0);
  const ca = Math.cos(a), sa = Math.sin(a);
  const lx = dx * ca - dy * sa, ly = dx * sa + dy * ca;
  if (r.type === 'circle') return Math.hypot(lx, ly) <= r.w / 2;
  if (r.type === 'ring') return Math.abs(Math.hypot(lx, ly) - (r.w / 2 - r.h / 2)) <= r.h / 2;
  if (r.type === 'capsule') {
    const aa = Math.max(r.w / 2 - r.h / 2, 0);
    return Math.hypot(Math.max(Math.abs(lx) - aa, 0), ly) <= r.h / 2;
  }
  // rbox
  const rr = Math.min(r.r || 0, r.w / 2, r.h / 2);
  const qx = Math.abs(lx) - (r.w / 2 - rr), qy = Math.abs(ly) - (r.h / 2 - rr);
  return Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) + Math.min(Math.max(qx, qy), 0) - rr <= 0;
}

// Returns { w, h, ox, oy, cov: Uint8Array, top: Int16Array } for the window [ox, ox+w) x [oy, oy+h).
// top holds the index of the highest-z record at each pixel, or -1.
export function rasterize(list, ox, oy, w, h) {
  const cov = new Uint8Array(w * h), top = new Int16Array(w * h).fill(-1), tz = new Float64Array(w * h).fill(-Infinity);
  list.forEach((r, i) => {
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        if (inside(r, ox + x + 0.5, oy + y + 0.5)) {
          cov[y * w + x] = 1;
          if ((r.z ?? 0) >= tz[y * w + x]) { tz[y * w + x] = r.z ?? 0; top[y * w + x] = i; }
        }
      }
    }
  });
  return { w, h, ox, oy, cov, top };
}

// Bounding box of covered pixels and the fill ratio inside it.
export function coverStats(rs) {
  let x0 = Infinity, y0 = Infinity, x1 = -1, y1 = -1, n = 0;
  for (let y = 0; y < rs.h; y++) for (let x = 0; x < rs.w; x++) if (rs.cov[y * rs.w + x]) { n++; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
  const w = x1 - x0 + 1, h = y1 - y0 + 1;
  return { x0: rs.ox + x0, y0: rs.oy + y0, w, h, count: n, fill: n / (w * h) };
}

export function ascii(rs, chars = '.#') {
  let s = '';
  for (let y = 0; y < rs.h; y++) { for (let x = 0; x < rs.w; x++) s += rs.cov[y * rs.w + x] ? chars[1] : chars[0]; s += '\n'; }
  return s;
}
