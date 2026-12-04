// Hit boxes and hurt boxes, and tile queries for bodies that are circles.
// It works on the tile world of engine/phys (solidAt, tileSize). No allocation after start.
// World y grows down. A shape is { shape, x, y, w, h, r, r0, x2, y2 }.

export const BOX = 0;      // x, y is the top left. w, h.
export const CIRCLE = 1;   // x, y is the centre. r.
export const RING = 2;     // a band between r0 and r around x, y.
export const SEG = 3;      // a line from x, y to x2, y2 with half width r.

export function setBox(s, x, y, w, h) { s.shape = BOX; s.x = x; s.y = y; s.w = w; s.h = h; return s; }
export function setCircle(s, x, y, r) { s.shape = CIRCLE; s.x = x; s.y = y; s.r = r; return s; }
export function setRing(s, x, y, r, r0) { s.shape = RING; s.x = x; s.y = y; s.r = r; s.r0 = r0; return s; }
export function setSeg(s, x, y, x2, y2, r) { s.shape = SEG; s.x = x; s.y = y; s.x2 = x2; s.y2 = y2; s.r = r; return s; }

function boxCircle(b, cx, cy, r) {
  const qx = cx < b.x ? b.x : cx > b.x + b.w ? b.x + b.w : cx;
  const qy = cy < b.y ? b.y : cy > b.y + b.h ? b.y + b.h : cy;
  const dx = cx - qx, dy = cy - qy;
  return dx * dx + dy * dy < r * r;
}
// Squared distance from a point to a line piece.
export function distSeg2(px, py, x1, y1, x2, y2) {
  const dx = x2 - x1, dy = y2 - y1, l2 = dx * dx + dy * dy;
  let t = l2 > 0 ? ((px - x1) * dx + (py - y1) * dy) / l2 : 0;
  t = t < 0 ? 0 : t > 1 ? 1 : t;
  const ex = px - (x1 + dx * t), ey = py - (y1 + dy * t);
  return ex * ex + ey * ey;
}

// True if hit shape a touches hurt shape b. b is a BOX or a CIRCLE.
// For RING and SEG a box target counts as its inner circle.
export function overlaps(a, b) {
  if (a.shape === BOX) {
    if (b.shape === BOX) return a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
    return boxCircle(a, b.x, b.y, b.r);
  }
  if (a.shape === CIRCLE) {
    if (b.shape === BOX) return boxCircle(b, a.x, a.y, a.r);
    const dx = a.x - b.x, dy = a.y - b.y, rr = a.r + b.r;
    return dx * dx + dy * dy < rr * rr;
  }
  let cx = b.x, cy = b.y, cr = b.r;
  if (b.shape === BOX) { cx = b.x + b.w / 2; cy = b.y + b.h / 2; cr = Math.min(b.w, b.h) / 2; }
  if (a.shape === RING) {
    const d = Math.hypot(cx - a.x, cy - a.y);
    return d - cr < a.r && d + cr > a.r0;
  }
  const rr = a.r + cr;
  return distSeg2(cx, cy, a.x, a.y, a.x2, a.y2) < rr * rr;
}

// A pool of hit boxes for one tick. add() gives a record to fill with a set* call.
export function createHitSystem(max = 96) {
  const pool = [];
  for (let i = 0; i < max; i++) {
    pool.push({ shape: 0, x: 0, y: 0, w: 0, h: 0, r: 0, r0: 0, x2: 0, y2: 0,
      owner: null, team: 0, def: null, amount: 0, serial: 0, friendly: false });
  }
  let n = 0;
  return {
    pool,
    get count() { return n; },
    clear() { n = 0; },
    // owner: the entity that attacks. team: 0 hero, 1 enemy. def: a DAMAGE row. serial: one number per attack.
    // A target is hit one time per serial. friendly: an enemy hit box that also hits enemies.
    add(owner, team, def, amount, serial, friendly = false) {
      const hb = pool[n < max ? n++ : max - 1];
      hb.owner = owner; hb.team = team; hb.def = def; hb.amount = amount; hb.serial = serial; hb.friendly = friendly;
      return hb;
    },
  };
}

// Hit memory of a target: the last serials that hit it.
export function wasHit(target, serial) {
  const s = target.seen;
  for (let i = 0; i < s.length; i++) if (s[i] === serial) return true;
  return false;
}
export function markHit(target, serial) {
  target.seen[target.seenI] = serial;
  target.seenI = (target.seenI + 1) % target.seen.length;
}

// ---- tiles ----

// Result of pushOut and moveCircle. One shared record: read it before the next call.
export const MOVE = { x: 0, y: 0, nx: 0, ny: 0, hit: false };

// Push a circle out of solid tiles. Same rule as phys resolveCircle, but it writes into MOVE.
export function pushOut(world, x, y, r) {
  const T = world.tileSize;
  let nx = 0, ny = 0, hit = false;
  for (let iter = 0; iter < 4; iter++) {
    let moved = false;
    const tx0 = Math.floor((x - r) / T), tx1 = Math.floor((x + r) / T);
    const ty0 = Math.floor((y - r) / T), ty1 = Math.floor((y + r) / T);
    for (let ty = ty0; ty <= ty1; ty++) {
      for (let tx = tx0; tx <= tx1; tx++) {
        if (!world.solidAt(tx, ty)) continue;
        const l = tx * T, t = ty * T;
        const qx = Math.min(Math.max(x, l), l + T), qy = Math.min(Math.max(y, t), t + T);
        const dx = x - qx, dy = y - qy, d2 = dx * dx + dy * dy;
        if (d2 >= r * r - 1e-9) continue;
        if (d2 > 1e-12) {
          const sx = Math.sign(dx), sy = Math.sign(dy);
          if (dx === 0) { if (world.solidAt(tx, ty + sy)) continue; }
          else if (dy === 0) { if (world.solidAt(tx + sx, ty)) continue; }
          else if (world.solidAt(tx + sx, ty) || world.solidAt(tx, ty + sy)) continue;
          const d = Math.sqrt(d2), push = r - d;
          x += (dx / d) * push; y += (dy / d) * push; nx += dx / d; ny += dy / d;
        } else {
          const dl = x - l, dr = l + T - x, dt = y - t, db = t + T - y, m = Math.min(dl, dr, dt, db);
          if (m === dl) { x = l - r; nx -= 1; } else if (m === dr) { x = l + T + r; nx += 1; }
          else if (m === dt) { y = t - r; ny -= 1; } else { y = t + T + r; ny += 1; }
        }
        moved = true; hit = true;
      }
    }
    if (!moved) break;
  }
  MOVE.x = x; MOVE.y = y; MOVE.nx = nx; MOVE.ny = ny; MOVE.hit = hit;
  return MOVE;
}

// Move a circle entity by dx, dy in steps of 4 px or less. Writes e.x, e.y. MOVE holds the wall normal.
export function moveCircle(world, e, dx, dy) {
  const steps = Math.max(1, Math.ceil(Math.max(Math.abs(dx), Math.abs(dy)) / 4));
  let x = e.x, y = e.y, nx = 0, ny = 0, hit = false;
  for (let i = 0; i < steps; i++) {
    pushOut(world, x + dx / steps, y + dy / steps, e.r);
    x = MOVE.x; y = MOVE.y;
    if (MOVE.hit) { nx += MOVE.nx; ny += MOVE.ny; hit = true; }
  }
  e.x = x; e.y = y;
  const l = Math.hypot(nx, ny);
  MOVE.nx = l > 1e-9 ? nx / l : 0; MOVE.ny = l > 1e-9 ? ny / l : 0; MOVE.hit = hit;
  return hit;
}

export function pointSolid(world, x, y) {
  const T = world.tileSize;
  return world.solidAt(Math.floor(x / T), Math.floor(y / T));
}

// True if no solid tile is on the line.
export function lineOfSight(world, x0, y0, x1, y1) {
  const step = world.tileSize / 2;
  const d = Math.hypot(x1 - x0, y1 - y0), n = Math.ceil(d / step);
  for (let i = 1; i < n; i++) {
    const k = i / n;
    if (pointSolid(world, x0 + (x1 - x0) * k, y0 + (y1 - y0) * k)) return false;
  }
  return true;
}

// The y of the first solid tile top at or below (x, y). Returns y when none is found in `max` px.
export function floorBelow(world, x, y, max = 400) {
  const T = world.tileSize, tx = Math.floor(x / T);
  let ty = Math.floor(y / T);
  const end = Math.floor((y + max) / T);
  for (; ty <= end; ty++) if (world.solidAt(tx, ty)) return ty * T;
  return y;
}
