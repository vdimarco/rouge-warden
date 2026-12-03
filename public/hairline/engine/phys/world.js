// Room parser and tile world for side and plan views.
// World y grows DOWN. Pixels are integers. Tile (0,0) is the top left.

export const TILE = Object.freeze({
  EMPTY: 0, SOLID: 1, ONEWAY: 2, SLOPE_R: 3, SLOPE_L: 4, HAZARD: 5, LIQUID: 6,
});
const KIND = {
  empty: 0, solid: 1, oneway: 2, slope_r: 3, slope_l: 4, hazard: 5, liquid: 6,
};
const VIEWS = ['side', 'plan', 'solid'];
const EDGES = ['left', 'right', 'top', 'bottom'];

function fail(msg, doorId) {
  throw new Error(doorId ? `door ${doorId}: ${msg}` : msg);
}

// Check a hairline.room/1 JSON and return a Room. Throws with the door id for door errors.
export function parseRoom(json) {
  if (!json || json.schema !== 'hairline.room/1') fail('room: schema must be hairline.room/1');
  if (typeof json.id !== 'string' || !json.id) fail('room: id is missing');
  if (!VIEWS.includes(json.view)) fail(`room ${json.id}: bad view`);
  const size = json.size;
  if (!Array.isArray(size) || size.length < 2 || !size.every((n) => Number.isInteger(n) && n > 0)) {
    fail(`room ${json.id}: bad size`);
  }
  const [w, h] = size;
  const tileSize = json.tileSize ?? (json.view === 'plan' ? 8 : 16);
  if (!Number.isInteger(tileSize) || tileSize < 1) fail(`room ${json.id}: bad tileSize`);

  let tiles = null;
  const legend = json.legend || {};
  if (json.view !== 'solid') {
    const rows = json.tiles;
    if (!Array.isArray(rows) || rows.length !== h) fail(`room ${json.id}: tiles need ${h} rows`);
    const map = {};
    for (const [ch, name] of Object.entries(legend)) {
      if (!(name in KIND)) fail(`room ${json.id}: legend '${ch}' has unknown kind ${name}`);
      map[ch] = KIND[name];
    }
    tiles = new Uint8Array(w * h);
    for (let y = 0; y < h; y++) {
      const row = rows[y];
      if (typeof row !== 'string' || row.length !== w) fail(`room ${json.id}: row ${y} needs ${w} chars`);
      for (let x = 0; x < w; x++) {
        const c = map[row[x]];
        if (c === undefined) fail(`room ${json.id}: char '${row[x]}' at ${x},${y} is not in the legend`);
        tiles[y * w + x] = c;
      }
    }
  }

  const doors = json.doors || [];
  const ids = new Set();
  for (const d of doors) {
    if (!d || typeof d.id !== 'string' || !d.id) fail(`room ${json.id}: a door has no id`);
    if (ids.has(d.id)) fail('id is used twice', d.id);
    ids.add(d.id);
    if (!EDGES.includes(d.edge)) fail('bad edge', d.id);
    const span = d.edge === 'left' || d.edge === 'right' ? h : w;
    if (!Number.isInteger(d.at) || d.at < 0 || d.at >= span) fail('position is outside the room', d.id);
    if (tiles) {
      const tx = d.edge === 'left' ? 0 : d.edge === 'right' ? w - 1 : d.at;
      const ty = d.edge === 'top' ? 0 : d.edge === 'bottom' ? h - 1 : d.at;
      if (tiles[ty * w + tx] === TILE.SOLID) fail('the door tile is solid', d.id);
    }
  }
  const graph = json.graph || { enter: [], exit: [], links: [] };
  for (const id of [...(graph.enter || []), ...(graph.exit || [])]) {
    if (!ids.has(id)) fail('is in the graph but not in doors', id);
  }
  for (const l of graph.links || []) {
    for (const id of l.slice(0, 2)) if (!ids.has(id)) fail('is in a graph link but not in doors', id);
  }
  const entities = json.entities || [];
  for (const e of entities) {
    if (e.x < 0 || e.y < 0 || e.x >= w || e.y >= h) fail(`room ${json.id}: entity ${e.id || e.type} is outside the room`);
  }
  return {
    schema: json.schema, id: json.id, view: json.view, biome: json.biome || 'B1',
    w, h, d: size[2] || 0, tileSize, tiles, legend,
    entities, lights: json.lights || [], doors, variants: json.variants || [], graph,
    boxes: json.boxes || null, widthPx: w * tileSize, heightPx: h * tileSize,
  };
}

// Tile world. All queries use pixel or tile integers.
// opts.outside sets what is beyond each edge: 'solid' or 'empty'.
export function createTileWorld(room, opts = {}) {
  const { w, h, tileSize: T, tiles } = room;
  const out = { left: 'solid', right: 'solid', top: 'empty', bottom: 'empty', ...(opts.outside || {}) };

  function tileAt(tx, ty) {
    if (tx < 0) return out.left === 'solid' ? 1 : 0;
    if (tx >= w) return out.right === 'solid' ? 1 : 0;
    if (ty < 0) return out.top === 'solid' ? 1 : 0;
    if (ty >= h) return out.bottom === 'solid' ? 1 : 0;
    return tiles[ty * w + tx];
  }
  const solidAt = (tx, ty) => tileAt(tx, ty) === 1;
  const fl = (v) => Math.floor(v / T);

  // Backing: solid tiles under a slope (and the solid tiles under those). A body walking on the
  // slope sinks into them by a few px, so rect tests skip them. The slope itself holds the body up.
  // solidAt still says solid, so particles and chains do not enter them.
  const soft = new Uint8Array(w * h);
  for (let x = 0; x < w; x++) {
    for (let y = 1; y < h; y++) {
      if (tiles[y * w + x] !== 1) continue;
      const up = tiles[(y - 1) * w + x];
      if (up === TILE.SLOPE_R || up === TILE.SLOPE_L || soft[(y - 1) * w + x]) soft[y * w + x] = 1;
    }
  }
  const hard = (tx, ty) => {
    const c = tileAt(tx, ty);
    return c === 1 && !(tx >= 0 && tx < w && ty >= 0 && ty < h && soft[ty * w + tx]);
  };

  // True if a pixel rectangle touches a full solid tile.
  function solidRect(x, y, rw, rh) {
    const tx0 = fl(x), tx1 = fl(x + rw - 1), ty0 = fl(y), ty1 = fl(y + rh - 1);
    for (let ty = ty0; ty <= ty1; ty++) for (let tx = tx0; tx <= tx1; tx++) if (hard(tx, ty)) return true;
    return false;
  }
  function kindRect(x, y, rw, rh, kind) {
    const tx0 = fl(x), tx1 = fl(x + rw - 1), ty0 = fl(y), ty1 = fl(y + rh - 1);
    for (let ty = ty0; ty <= ty1; ty++) for (let tx = tx0; tx <= tx1; tx++) if (tileAt(tx, ty) === kind) return true;
    return false;
  }
  const rectHits = (x, y, rw, rh) => solidRect(x, y, rw, rh);
  const hazardHits = (x, y, rw, rh) => kindRect(x, y, rw, rh, TILE.HAZARD);
  const liquidHits = (x, y, rw, rh) => kindRect(x, y, rw, rh, TILE.LIQUID);

  // Surface y of a 45 degree slope tile at pixel column px. Feet at this y stand on it.
  function slopeSurface(code, tx, ty, px) {
    const lx = px - tx * T;
    return ty * T + (code === TILE.SLOPE_R ? T - 1 - lx : lx);
  }
  // Feet row is the last pixel row of the body. Only the centre column of the feet counts.
  function slopeHit(cx, feetRow) {
    const tx = fl(cx), ty = fl(feetRow);
    const c = tileAt(tx, ty);
    if (c !== TILE.SLOPE_R && c !== TILE.SLOPE_L) return false;
    return feetRow >= slopeSurface(c, tx, ty, cx);
  }
  // A one way tile blocks a body that enters its top row from above.
  function oneWayHit(x, y, rw, rh) {
    const feetRow = y + rh - 1;
    if (((feetRow % T) + T) % T !== 0) return false;
    const ty = fl(feetRow);
    const tx0 = fl(x), tx1 = fl(x + rw - 1);
    for (let tx = tx0; tx <= tx1; tx++) if (tileAt(tx, ty) === TILE.ONEWAY) return true;
    return false;
  }
  // Does the body at (x,y) overlap anything that blocks it? skipOneWay ignores one way tiles.
  function blocked(x, y, rw, rh, moveDown, skipOneWay) {
    if (solidRect(x, y, rw, rh)) return true;
    if (slopeHit(x + (rw >> 1), y + rh - 1)) return true;
    if (moveDown && !skipOneWay && oneWayHit(x, y, rw, rh)) return true;
    return false;
  }
  const supported = (b, skipOneWay = false) => blocked(b.x, b.y + 1, b.w, b.h, true, skipOneWay);
  function onOneWayOnly(b) {
    // True if the only support under the box is a one way tile.
    if (solidRect(b.x, b.y + 1, b.w, b.h)) return false;
    if (slopeHit(b.x + (b.w >> 1), b.y + b.h)) return false;
    return oneWayHit(b.x, b.y + 1, b.w, b.h);
  }
  // Distance in px from the feet to the floor, 0 if standing. -1 if none within max.
  function groundDistance(b, max, skipOneWay = false) {
    for (let d = 0; d <= max; d++) if (blocked(b.x, b.y + d + 1, b.w, b.h, true, skipOneWay)) return d;
    return -1;
  }
  function slopeUnder(b) {
    const cx = b.x + (b.w >> 1);
    const feet = b.y + b.h - 1;
    for (const r of [feet, feet + 1]) {
      const c = tileAt(fl(cx), fl(r));
      if (c === TILE.SLOPE_R || c === TILE.SLOPE_L) return c;
    }
    return 0;
  }

  // Move a box by dx, dy (floats). The box has x, y (integer top left), w, h, remX, remY.
  // The step is one pixel at a time, so no speed can tunnel. Returns a new result object.
  // o: stick (stay on slopes and ramps), skipOneWay, cornerUp (px), ledgeSide (px).
  function sweep(box, dx, dy, o = {}) {
    let x = box.x, y = box.y;
    const bw = box.w, bh = box.h;
    const stickMax = o.stickMax ?? 2;
    let hitX = false, hitY = false, ceil = false;
    let fx = (box.remX || 0) + dx;
    let fy = (box.remY || 0) + dy;
    let nx = Math.round(fx); fx -= nx;
    let ny = Math.round(fy); fy -= ny;

    const sx = Math.sign(nx);
    while (nx !== 0) {
      const tx = x + sx;
      if (!solidRect(tx, y, bw, bh)) {
        x = tx;
        // Slope up: raise the body if its feet are inside a slope.
        if (slopeHit(x + (bw >> 1), y + bh - 1)) {
          for (let k = 1; k <= 2; k++) {
            if (!blocked(x, y - k, bw, bh, false, true)) { y -= k; break; }
          }
        } else if (o.stick) {
          // Slope down: follow the surface for a few px.
          let k = 0;
          while (k < stickMax && !blocked(x, y + 1, bw, bh, true, o.skipOneWay)) { y += 1; k++; }
          if (k === stickMax && !blocked(x, y + 1, bw, bh, true, o.skipOneWay)) y -= k; // no surface: undo
        }
        nx -= sx;
        continue;
      }
      // Ledge nudge: a rising body steps up a small lip.
      let nudged = false;
      if (o.ledgeSide && dy < 0) {
        for (let k = 1; k <= o.ledgeSide; k++) {
          if (!solidRect(tx, y - k, bw, bh) && !solidRect(x, y - k, bw, bh)) { x = tx; y -= k; nudged = true; break; }
        }
      }
      if (nudged) { nx -= sx; continue; }
      hitX = true; fx = 0;
      break;
    }

    const sy = Math.sign(ny);
    while (ny !== 0) {
      const ty = y + sy;
      const down = sy > 0;
      if (!blocked(x, ty, bw, bh, down, o.skipOneWay) || (!down && !solidRect(x, ty, bw, bh))) {
        y = ty; ny -= sy; continue;
      }
      // Ceiling corner: slide sideways around a small corner while rising.
      if (!down && o.cornerUp) {
        let moved = false;
        for (let k = 1; k <= o.cornerUp && !moved; k++) {
          for (const s of [1, -1]) {
            if (!solidRect(x + s * k, ty, bw, bh) && !solidRect(x + s * k, y, bw, bh)) { x += s * k; y = ty; ny -= sy; moved = true; break; }
          }
        }
        if (moved) continue;
      }
      hitY = true; ceil = !down; fy = 0;
      break;
    }
    return {
      x, y, remX: fx, remY: fy, hitX, hitY, ceil,
      ground: hitY && !ceil,
      slope: slopeUnder({ x, y, w: bw, h: bh }),
    };
  }

  return {
    room, w, h, tileSize: T, tileAt, solidAt, rectHits, hazardHits, liquidHits,
    sweep, supported, onOneWayOnly, groundDistance, slopeSurface, blocked,
  };
}
