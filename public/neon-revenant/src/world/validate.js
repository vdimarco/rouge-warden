// world/validate.js: template, room and level validation. Lane K.
// Reachability uses the real jump numbers from config.PLAYER (G4): for every standable cell the
// 10x26 box is simulated tick by tick through this room's tiles for a set of inputs (walk off,
// jump held, jump tapped, drop through a one-way; run speed 0, 25, 50 and 100%; both directions).
// Where a run lands is a directed edge. Ladders add edges between their top and bottom cells.
//
// The check is the base move set on purpose: single jump, no ledge climb, no double jump, no wall
// jump, no apex hang, and no jump that needs a pixel-perfect take-off (JUMP_SLACK). Every rune and
// assist only adds edges, so a room that passes here passes
// with any rune set. `opts.ledgeClimb` adds the "cell above a lip" edges for comparison.
//
// Exports:
//   jumpEnvelope(cfg?)                -> Uint8Array mask of feet cell offsets reachable in free space
//   standableMask(w, h, collision)    -> Uint8Array, 1 = a cell the hero can stand in
//   roomGraph(room, opts?)            -> { standable, reach(fromCell) }
//   validateTemplate(t)               -> string[] format errors
//   validateRoom(room, opts?)         -> string[] errors (reachability, spawns, lights, open view)
//   validateLevel(level, runes, opts?)-> { ok, errors }
// opts.cache: a Map shared across calls; geometry results are stored per template + mirror.

import { TILE, PORTAL_ROLE, PORTAL_ROLE_NAMES, ROOM_TYPE, ROOM_TYPE_NAMES, TEMPLATE_LEGEND, MAT_LEGEND, WORLD_GRAPH_DEF } from '../contracts.js';
import { PLAYER, WORLDGEN, TILE as TS, DT } from '../config.js';
import { walkCollision } from './traversal.js';

const MODE = { WALK: 0, JUMP: 1, TAP: 2, DROP: 3 };
const TAP_TICKS = 4;            // a tapped jump releases after this many ticks
const MAX_TICKS = 240;
const JUMP_SLACK = 4;           // px: a jump must also work started this much earlier

// ---------------------------------------------------------------------------------------------
// Jump envelope in free space
// ---------------------------------------------------------------------------------------------

/**
 * Mask of (dx, dy) tile offsets the feet pass through or land on from a standing start in free
 * space, for run fractions WORLDGEN.envelopeRunFractions, jump held and tapped, plus the fall
 * below the start height. Index = (dy + up) * w + (dx + half). Extra fields on the array:
 * w, h, half (max |dx|), up (max rise in tiles), down (rows below the start that are covered).
 * @param {object} [cfg] config.PLAYER
 * @returns {Uint8Array & {w:number, h:number, half:number, up:number, down:number, risePx:number, flatPx:number}}
 */
export function jumpEnvelope(cfg = PLAYER) {
  const half = 10, up = 5, down = 12;
  const w = half * 2 + 1, h = up + down + 1;
  const mask = /** @type {any} */ (new Uint8Array(w * h));
  let risePx = 0, flatPx = 0;
  for (const frac of WORLDGEN.envelopeRunFractions) {
    for (let tap = 0; tap < 2; tap++) {
      let x = TS / 2, y = 0, vy = -cfg.jumpSpeed;
      const vx = frac * cfg.runSpeed;
      for (let t = 0; t < MAX_TICKS && y < down * TS; t++) {
        if (tap && t === TAP_TICKS && vy < -cfg.jumpCutSpeed) vy = -cfg.jumpCutSpeed;
        vy = Math.min(cfg.maxFall, vy + (vy < 0 ? cfg.gravityRise : cfg.gravityFall) * DT);
        const py = y;
        x += vx * DT; y += vy * DT;
        if (-y > risePx) risePx = -y;
        if (py < 0 && y >= 0 && x - TS / 2 > flatPx) flatPx = x - TS / 2;
        const dx = Math.floor(x / TS), dy = Math.floor((y - 0.001) / TS) + 1;   // row the feet stand in
        if (dx <= half && dy >= -up && dy <= down) { mask[(dy + up) * w + half + dx] = 1; mask[(dy + up) * w + half - dx] = 1; }
      }
    }
  }
  mask.w = w; mask.h = h; mask.half = half; mask.up = up; mask.down = down; mask.risePx = risePx; mask.flatPx = flatPx;
  return mask;
}

// ---------------------------------------------------------------------------------------------
// Tiles
// ---------------------------------------------------------------------------------------------

function tileFns(w, h, col) {
  const solid = (tx, ty) => {
    if (tx < 0 || ty < 0 || tx >= w || ty >= h) return true;
    const c = col[ty * w + tx];
    return c === TILE.SOLID || c === TILE.BREAKABLE;
  };
  const owTop = (tx, ty) => {
    if (tx < 0 || ty < 0 || tx >= w || ty >= h) return false;
    const c = col[ty * w + tx];
    if (c === TILE.ONEWAY) return true;
    return c === TILE.LADDER && (ty === 0 || col[(ty - 1) * w + tx] !== TILE.LADDER);
  };
  const at = (tx, ty) => (tx < 0 || ty < 0 || tx >= w || ty >= h ? TILE.SOLID : col[ty * w + tx]);
  return { solid, owTop, at };
}

/**
 * 1 where the hero can stand: the cell and the one above are not solid, the cell is not a
 * hazard, and the cell below is solid, a one-way slab or the top of a ladder.
 */
export function standableMask(w, h, collision) {
  const { solid, owTop } = tileFns(w, h, collision);
  const m = new Uint8Array(w * h);
  for (let y = 1; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (solid(x, y) || solid(x, y - 1) || collision[y * w + x] === TILE.HAZARD) continue;
      if (solid(x, y + 1) || owTop(x, y + 1)) m[y * w + x] = 1;
    }
  }
  return m;
}

// ---------------------------------------------------------------------------------------------
// Room graph
// ---------------------------------------------------------------------------------------------

/**
 * Directed movement graph over the standable cells of a room.
 * @param {{w:number, h:number, collision:Uint8Array}} room
 * @param {{ledgeClimb?:boolean}} [opts]
 */
export function roomGraph(room, opts = {}) {
  const { w, h } = room;
  // The hero's grid (play-test 1): thin roofs are one-way, so he jumps up through them and drops through them.
  const col = room.walk || walkCollision(w, h, room.collision);
  const P = PLAYER;
  const HW = P.colliderW / 2, HH = P.colliderH;
  const { solid, owTop, at } = tileFns(w, h, col);
  const standable = standableMask(w, h, col);
  const n = w * h;

  /** 0 clear, 1 solid, 2 hazard. */
  function boxHits(cx, feet) {
    const x0 = Math.floor((cx - HW) / TS), x1 = Math.floor((cx + HW - 0.001) / TS);
    const y0 = Math.floor((feet - HH) / TS), y1 = Math.floor((feet - 0.001) / TS);
    let hz = 0;
    for (let ty = y0; ty <= y1; ty++) {
      for (let tx = x0; tx <= x1; tx++) {
        if (solid(tx, ty)) return 1;
        if (at(tx, ty) === TILE.HAZARD) hz = 2;
      }
    }
    return hz;
  }

  /** Simulate one input from a standable cell. Returns the landing cell index or -1. */
  function run(sx, sy, dir, frac, mode, off = 0) {
    const start = sy * w + sx;
    let cx = sx * TS + TS / 2 + off, feet = (sy + 1) * TS;
    const vx = dir * frac * P.runSpeed;
    let vy = 0, air = false, ignoreRow = -1;
    if (mode === MODE.JUMP || mode === MODE.TAP) { vy = -P.jumpSpeed; air = true; }
    if (mode === MODE.DROP) {
      const row = sy + 1;
      const xa = Math.floor((cx - HW) / TS), xb = Math.floor((cx + HW - 0.001) / TS);
      for (let tx = xa; tx <= xb; tx++) if (solid(tx, row)) return -1;
      air = true; ignoreRow = row;
    }
    for (let t = 0; t < MAX_TICKS; t++) {
      if (!air) {
        if (vx === 0) return -1;
        const nx = cx + vx * DT;
        if (boxHits(nx, feet)) return -1;
        cx = nx;
        const row = Math.round(feet / TS);
        const xa = Math.floor((cx - HW) / TS), xb = Math.floor((cx + HW - 0.001) / TS);
        if (!(solid(xa, row) || owTop(xa, row) || solid(xb, row) || owTop(xb, row))) { air = true; vy = 0; continue; }
        const tc = Math.floor(cx / TS);
        if (tc !== sx && standable[(row - 1) * w + tc]) return (row - 1) * w + tc;
        continue;
      }
      if (mode === MODE.TAP && t === TAP_TICKS && vy < -P.jumpCutSpeed) vy = -P.jumpCutSpeed;
      vy = Math.min(P.maxFall, vy + (vy < 0 ? P.gravityRise : P.gravityFall) * DT);
      const nx = cx + vx * DT;
      let hit = boxHits(nx, feet);
      if (hit === 2) return -1;
      if (!hit) cx = nx;
      const ny = feet + vy * DT;
      if (vy < 0) {
        hit = boxHits(cx, ny);
        if (hit === 2) return -1;
        if (hit) vy = 0; else feet = ny;
        continue;
      }
      const r0 = Math.ceil(feet / TS);
      if (r0 * TS <= ny) {
        const xa = Math.floor((cx - HW) / TS), xb = Math.floor((cx + HW - 0.001) / TS);
        const sup = (tx) => solid(tx, r0) || (r0 !== ignoreRow && owTop(tx, r0));
        let land = -1;
        const tc = Math.floor(cx / TS);
        if (sup(tc)) land = tc; else if (sup(xa)) land = xa; else if (sup(xb)) land = xb;
        if (land >= 0) {
          const idx = (r0 - 1) * w + land;
          return idx !== start && standable[idx] ? idx : -1;
        }
      }
      hit = boxHits(cx, ny);
      if (hit) return -1;
      feet = ny;
    }
    return -1;
  }

  // A jump only counts when it also lands on the same level started JUMP_SLACK px earlier: no
  // pixel-perfect take-offs under a ceiling or across a gap.
  function jump(sx, sy, dir, frac, mode) {
    const a = run(sx, sy, dir, frac, mode);
    if (a < 0) return -1;
    const b = run(sx, sy, dir, frac, mode, -dir * JUMP_SLACK);
    return b >= 0 && Math.floor(b / w) === Math.floor(a / w) ? a : -1;
  }

  const adj = new Array(n);
  const add = (a, b) => { if (b >= 0 && b !== a) { const l = adj[a] || (adj[a] = []); if (!l.includes(b)) l.push(b); } };
  const JF = [0.25, 0.5, 1], WF = [0.5, 1];
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const s = y * w + x;
      if (!standable[s]) continue;
      for (let d = -1; d <= 1; d += 2) {
        for (const f of WF) add(s, run(x, y, d, f, MODE.WALK));
        for (const f of JF) { add(s, jump(x, y, d, f, MODE.JUMP)); add(s, jump(x, y, d, f, MODE.TAP)); }
      }
      add(s, run(x, y, 1, 0, MODE.JUMP));
      if (owTop(x, y + 1) && !solid(x, y + 1)) {
        add(s, run(x, y, 1, 0, MODE.DROP));
        for (let d = -1; d <= 1; d += 2) for (const f of WF) add(s, run(x, y, d, f, MODE.DROP));
      }
      if (opts.ledgeClimb) {
        // A lip one storey up beside the hero: standable cell diagonally above within jump height + reach.
        for (let d = -1; d <= 1; d += 2) {
          for (let up = 1; up <= 5; up++) {
            const tx = x + d, ty = y - up;
            if (ty < 1 || solid(x, ty) || solid(x, ty - 1)) break;
            if (standable[ty * w + tx] && solid(tx, ty + 1)) { add(s, ty * w + tx); break; }
          }
        }
      }
    }
  }
  // Ladders: each run of ladder cells joins the cell on its top to its lowest cell.
  for (let x = 0; x < w; x++) {
    for (let y = 0; y < h; y++) {
      if (col[y * w + x] !== TILE.LADDER) continue;
      const a = y;
      while (y + 1 < h && col[(y + 1) * w + x] === TILE.LADDER) y++;
      const b = y;
      const top = a >= 1 && standable[(a - 1) * w + x] ? (a - 1) * w + x : -1;
      const bottom = standable[b * w + x] ? b * w + x : -1;
      if (top >= 0 && bottom >= 0) { add(top, bottom); add(bottom, top); }
    }
  }

  /** Cells reachable from `from` (Uint8Array, 1 = reachable). */
  function reach(from) {
    const seen = new Uint8Array(n);
    if (from < 0 || !standable[from]) return seen;
    const q = [from]; seen[from] = 1;
    while (q.length) {
      const a = q.pop(), l = adj[a];
      if (!l) continue;
      for (let i = 0; i < l.length; i++) if (!seen[l[i]]) { seen[l[i]] = 1; q.push(l[i]); }
    }
    return seen;
  }
  return { standable, adj, reach };
}

/** First w x h rectangle of collision-empty cells, or null. */
export function findOpenView(room, vw = WORLDGEN.openViewW, vh = WORLDGEN.openViewH) {
  const { w, h, collision: col } = room;
  const run = new Uint16Array(w);        // empty cells ending at this row, per column
  for (let y = 0; y < h; y++) {
    let streak = 0;
    for (let x = 0; x < w; x++) {
      run[x] = col[y * w + x] === TILE.EMPTY ? run[x] + 1 : 0;
      streak = run[x] >= vh ? streak + 1 : 0;
      if (streak >= vw) return { x: x - vw + 1, y: y - vh + 1, w: vw, h: vh };
    }
  }
  return null;
}

// ---------------------------------------------------------------------------------------------
// Template format
// ---------------------------------------------------------------------------------------------

const MARKERS = { P: 'portals', s: 'spawns', c: 'loot', L: 'lights', T: 'interact' };

/** Format errors of one template JSON (G4). Does not test reachability; validateRoom does. */
export function validateTemplate(t) {
  const e = [];
  const id = t && t.id ? t.id : '?';
  const err = (m) => e.push(`${id}: ${m}`);
  if (!t || typeof t !== 'object') return ['template is not an object'];
  for (const k of ['id', 'biome', 'type', 'w', 'h', 'grid', 'portals', 'spawns', 'loot', 'lights', 'combatLength', 'zones']) {
    if (t[k] === undefined) err(`missing field '${k}'`);
  }
  if (e.length) return e;
  if (!ROOM_TYPE_NAMES.includes(t.type)) err(`type '${t.type}' is not a ROOM_TYPE name`);
  if (t.w < WORLDGEN.roomMinW || t.w > WORLDGEN.roomMaxW || t.h < WORLDGEN.roomMinH || t.h > WORLDGEN.roomMaxH) err(`size ${t.w}x${t.h} is outside ${WORLDGEN.roomMinW}x${WORLDGEN.roomMinH}..${WORLDGEN.roomMaxW}x${WORLDGEN.roomMaxH}`);
  if (t.grid.length !== t.h) err(`grid has ${t.grid.length} rows, h is ${t.h}`);
  for (let y = 0; y < t.grid.length; y++) {
    const row = t.grid[y];
    if (row.length !== t.w) { err(`grid row ${y} has ${row.length} cells, w is ${t.w}`); continue; }
    for (let x = 0; x < row.length; x++) if (!TEMPLATE_LEGEND[row[x]]) err(`grid (${x},${y}) has unknown char '${row[x]}'`);
  }
  if (t.mat) {
    if (t.mat.length !== t.h) err('mat grid height differs');
    for (let y = 0; y < t.mat.length; y++) {
      if (t.mat[y].length !== t.w) { err(`mat row ${y} length differs`); continue; }
      for (const ch of t.mat[y]) if (ch !== '.' && ch !== ' ' && MAT_LEGEND[ch] === undefined) { err(`mat row ${y} has unknown letter '${ch}'`); break; }
    }
  }
  if (e.length) return e;
  // Every marker letter has exactly one metadata entry and the other way round.
  const interact = t.interact || [];
  const lists = { portals: t.portals, spawns: t.spawns, loot: t.loot, lights: t.lights, interact };
  for (const ch of Object.keys(MARKERS)) {
    const list = lists[MARKERS[ch]];
    const seen = new Set();
    for (const m of list) {
      if (!(m.x >= 0 && m.x < t.w && m.y >= 0 && m.y < t.h)) { err(`${MARKERS[ch]} entry (${m.x},${m.y}) is outside`); continue; }
      if (t.grid[m.y][m.x] !== ch) err(`${MARKERS[ch]} entry (${m.x},${m.y}) is on '${t.grid[m.y][m.x]}', expected '${ch}'`);
      if (seen.has(m.y * t.w + m.x)) err(`${MARKERS[ch]} has two entries at (${m.x},${m.y})`);
      seen.add(m.y * t.w + m.x);
    }
    for (let y = 0; y < t.h; y++) for (let x = 0; x < t.w; x++) if (t.grid[y][x] === ch && !seen.has(y * t.w + x)) err(`'${ch}' at (${x},${y}) has no ${MARKERS[ch]} entry`);
  }
  let ins = 0;
  for (const p of t.portals) {
    if (!PORTAL_ROLE_NAMES.includes(p.role)) err(`portal role '${p.role}'`);
    if (p.side !== 'L' && p.side !== 'R') err(`portal side '${p.side}'`);
    if ((p.side === 'L') !== (p.x < t.w / 2)) err(`portal (${p.x},${p.y}) is on the wrong half for side ${p.side}`);
    if (p.role === 'in') ins++;
  }
  if (ins !== 1) err(`needs exactly one 'in' portal, has ${ins}`);
  const hues = new Set(t.lights.map((l) => l.colour));
  if (t.lights.length < WORLDGEN.lightAnchorsMin || hues.size < 2) err(`needs ${WORLDGEN.lightAnchorsMin} light anchors of different hue (G18), has ${t.lights.length} with ${hues.size} hue(s)`);
  for (const l of t.lights) if (typeof l.colour !== 'string' || !(l.radius > 0)) err(`light (${l.x},${l.y}) needs a colour ramp name and a radius`);
  for (const s of t.spawns) if (s.kind !== 'ground' && s.kind !== 'air') err(`spawn (${s.x},${s.y}) kind '${s.kind}'`);
  if (typeof t.combatLength !== 'number' || t.combatLength < 0) err('combatLength must be a number >= 0');
  return e;
}

// ---------------------------------------------------------------------------------------------
// Room and level
// ---------------------------------------------------------------------------------------------

function geometry(room, opts) {
  const key = `${room.template}|${room.mirrored ? 1 : 0}|${opts.ledgeClimb ? 1 : 0}`;
  const cache = opts.cache;
  if (cache && cache.has(key)) return cache.get(key);
  const { w } = room;
  const errors = [];
  const g = roomGraph(room, opts);
  const cellOf = (m) => m.y * w + m.x;
  const name = (m) => `(${m.x},${m.y})`;
  const ports = room.allPortals || room.portals;
  const reaches = ports.map((p) => g.reach(cellOf(p)));
  let reachIn = null, inPortal = null;
  for (let i = 0; i < ports.length; i++) {
    const p = ports[i];
    if (!g.standable[cellOf(p)]) errors.push(`portal ${name(p)} is not on a standable cell`);
    if (p.role === PORTAL_ROLE.IN) { reachIn = reaches[i]; inPortal = p; }
  }
  if (!reachIn) errors.push("no 'in' portal");
  else {
    for (let i = 0; i < ports.length; i++) {
      for (let j = 0; j < ports.length; j++) {
        if (i !== j && !reaches[i][cellOf(ports[j])]) errors.push(`portal ${name(ports[j])} is not reachable from portal ${name(ports[i])}`);
      }
    }
    // No soft lock: from every cell the hero can get to, the in portal can be reached again.
    const inCell = cellOf(inPortal);
    const back = new Uint8Array(room.w * room.h);
    // reverse BFS
    const rev = new Array(room.w * room.h);
    for (let a = 0; a < g.adj.length; a++) { const l = g.adj[a]; if (l) for (const b of l) (rev[b] || (rev[b] = [])).push(a); }
    const q = [inCell]; back[inCell] = 1;
    while (q.length) { const a = q.pop(), l = rev[a]; if (l) for (const b of l) if (!back[b]) { back[b] = 1; q.push(b); } }
    let stuck = 0, first = -1;
    for (let i = 0; i < back.length; i++) if (reachIn[i] && !back[i]) { stuck++; if (first < 0) first = i; }
    if (stuck) errors.push(`${stuck} reachable cell(s) cannot get back to the in portal, first (${first % w},${Math.floor(first / w)})`);
    for (const s of room.spawnPoints) {
      if (s.kind === 'air') {
        if (room.collision[cellOf(s)] !== TILE.EMPTY) errors.push(`air spawn ${name(s)} is not in an empty cell`);
      } else if (!g.standable[cellOf(s)]) errors.push(`spawn ${name(s)} is not on a standable cell`);
      else if (!reachIn[cellOf(s)]) errors.push(`spawn ${name(s)} is not reachable from the in portal`);
    }
    for (const s of room.lootPoints) if (!reachIn[cellOf(s)]) errors.push(`loot ${name(s)} is not reachable`);
  }
  if (!findOpenView(room)) errors.push(`no open ${WORLDGEN.openViewW}x${WORLDGEN.openViewH} view (G18)`);
  let reachable = 0, standable = 0;
  if (reachIn) for (let i = 0; i < reachIn.length; i++) { reachable += reachIn[i]; standable += g.standable[i]; }
  const res = { errors, standable: g.standable, reachIn, counts: { reachable, standable } };
  if (cache) cache.set(key, res);
  return res;
}

/**
 * Standable cells reachable from the room's in portal, as anchors (x, y in tiles, px, py = feet).
 * Used to place things no template has an anchor for (rune guard, secret cache).
 */
export function openCells(room) {
  const ports = room.allPortals || room.portals;
  const inP = ports.find((p) => p.role === PORTAL_ROLE.IN);
  const g = roomGraph(room, {});
  const out = [];
  if (!inP) return out;
  const r = g.reach(inP.y * room.w + inP.x);
  for (let y = 0; y < room.h; y++) {
    for (let x = 0; x < room.w; x++) {
      if (r[y * room.w + x] && g.standable[y * room.w + x]) out.push({ x, y, px: x * TS + TS / 2, py: (y + 1) * TS });
    }
  }
  return out;
}

/**
 * One room on its own: every portal reachable from every other portal, no soft lock, spawn, loot
 * and interact points reachable, two light hues, one open view, populated spawns legal.
 * @returns {string[]} errors, prefixed with the room's template id
 */
export function validateRoom(room, opts = {}) {
  const g = geometry(room, opts);
  const pre = `${room.template}${room.mirrored ? ' (mirrored)' : ''}: `;
  const errors = g.errors.map((m) => pre + m);
  const hues = new Set(room.lights.map((l) => l.ramp));
  if (room.lights.length < WORLDGEN.lightAnchorsMin || hues.size < 2) errors.push(`${pre}${room.lights.length} light(s) with ${hues.size} hue(s), needs two hues (G18)`);
  // Interactables and crates differ between rooms of one template, so they are checked outside the cache.
  for (const s of room.interact.concat(room.crates || [])) if (g.reachIn && !g.reachIn[s.y * room.w + s.x]) errors.push(`${pre}${s.kind} at (${s.x},${s.y}) is not reachable`);
  if (room.tag === 'rune' && !(room.interact.some((s) => s.kind === 'runeAltar') && (room.spawns.length === 0 || room.spawns.some((s) => s.elite)))) errors.push(`${pre}rune room without an altar or an elite guard`);
  const inP = room.portals.find((p) => p.role === PORTAL_ROLE.IN);
  for (const s of room.spawns) {
    const cell = s.y * room.w + s.x;
    if (!s.air && !(g.standable[cell] && g.reachIn && g.reachIn[cell])) errors.push(`${pre}enemy ${s.kind} at (${s.x},${s.y}) is not on a reachable standable cell`);
    if (inP && room.type !== ROOM_TYPE.ENTRANCE && Math.hypot(s.x - inP.x, s.y - inP.y) < WORLDGEN.spawnExclusionTiles) errors.push(`${pre}enemy ${s.kind} at (${s.x},${s.y}) is inside the in-portal exclusion`);
  }
  return errors;
}

/**
 * The whole level: each room alone, then the graph.
 * @param {object} level  from generateLevel
 * @param {number} runes  RUNE bitset the player holds (exits that need a missing rune must be locked)
 * @param {{cache?:Map<string, object>, ledgeClimb?:boolean}} [opts]
 * @returns {{ok:boolean, errors:string[]}}
 */
export function validateLevel(level, runes = 0, opts = {}) {
  const errors = [];
  const rooms = level.rooms;
  for (const r of rooms) for (const m of validateRoom(r, opts)) errors.push(`room ${r.id} ${m}`);

  // Links: both ends exist, point at each other, and pair a forward / side / challenge portal with an in portal.
  for (const l of level.links) {
    const a = rooms[l.fromRoom], b = rooms[l.toRoom];
    const pa = a && a.portals[l.fromPortal], pb = b && b.portals[l.toPortal];
    if (!pa || !pb) { errors.push(`link ${l.fromRoom}.${l.fromPortal} -> ${l.toRoom}.${l.toPortal} names a missing portal`); continue; }
    if (!pa.link || pa.link.room !== l.toRoom || pa.link.portal !== l.toPortal) errors.push(`portal ${l.fromRoom}.${l.fromPortal} does not link to ${l.toRoom}.${l.toPortal}`);
    if (!pb.link || pb.link.room !== l.fromRoom || pb.link.portal !== l.fromPortal) errors.push(`portal ${l.toRoom}.${l.toPortal} does not link back to ${l.fromRoom}.${l.fromPortal}`);
    if (pb.role !== PORTAL_ROLE.IN) errors.push(`link target ${l.toRoom}.${l.toPortal} is not an in portal`);
    if (pa.role === PORTAL_ROLE.IN || pa.role === PORTAL_ROLE.EXIT) errors.push(`link source ${l.fromRoom}.${l.fromPortal} has role ${PORTAL_ROLE_NAMES[pa.role]}`);
  }
  for (const r of rooms) {
    r.portals.forEach((p, i) => {
      const isEntranceIn = r.id === level.entrance.room && i === level.entrance.portal;
      if (p.role === PORTAL_ROLE.EXIT) { if (p.to === undefined) errors.push(`exit portal ${r.id}.${i} has no target`); } else if (!p.link && !isEntranceIn) errors.push(`portal ${r.id}.${i} (${PORTAL_ROLE_NAMES[p.role]}) has no link`);
    });
  }
  // Rooms reachable over links from the entrance (inside a room all portals reach each other).
  const seen = new Uint8Array(rooms.length);
  const q = [level.entrance.room]; seen[q[0]] = 1;
  while (q.length) {
    const a = q.pop();
    for (const p of rooms[a].portals) if (p.link && !seen[p.link.room]) { seen[p.link.room] = 1; q.push(p.link.room); }
  }
  for (const r of rooms) if (!seen[r.id]) errors.push(`room ${r.id} (${r.template}) cannot be reached from the entrance`);
  const ent = rooms[level.entrance.room];
  if (!ent || ent.type !== ROOM_TYPE.ENTRANCE || !ent.portals[level.entrance.portal]) errors.push('entrance is missing');

  // Concept graph shape and exits.
  const count = (t) => rooms.reduce((a, r) => a + (r.type === t ? 1 : 0), 0);
  const g = level.biomeDef ? level.biomeDef.graph : null;
  if (g) {
    const c = count(ROOM_TYPE.COMBAT), [lo, hi] = level.combatRange || [g.combatMin, g.combatMax];
    if (c < lo || c > hi) errors.push(`${c} combat rooms, wants ${lo}..${hi}`);
    if (count(ROOM_TYPE.TREASURE) !== g.treasure) errors.push('treasure room count');
    if (rooms.filter((r) => r.tag === 'terminal').length !== g.terminal) errors.push('terminal room count');
  }
  if (count(ROOM_TYPE.ENTRANCE) !== 1 || count(ROOM_TYPE.EXIT) !== 1) errors.push('needs one entrance and one exit room');
  const wg = WORLD_GRAPH_DEF[level.biome];
  // The last biome has no exit in the world graph; its level has one portal with no target, which ends the run.
  const def = wg && wg.exits.length === 0 ? { exits: [{ to: null }] } : wg;
  if (def) {
    if (level.exits.length !== def.exits.length) errors.push(`${level.exits.length} exits, world graph has ${def.exits.length}`);
    level.exits.forEach((x, i) => {
      const d = def.exits[i], r = rooms[x.room], p = r && r.portals[x.portal];
      if (!d || !p || p.role !== PORTAL_ROLE.EXIT || x.to !== d.to) { errors.push(`exit ${i} does not match the world graph`); return; }
      if (!seen[x.room]) errors.push(`exit ${i} cannot be reached`);
      const needs = d.rune || 0;
      if (!!x.locked !== (needs !== 0 && (runes & needs) === 0)) errors.push(`exit ${i} lock state is wrong for runes ${runes}`);
    });
    if (!level.exits.some((x) => !x.locked)) errors.push('no unlocked exit');
  }
  return { ok: errors.length === 0, errors };
}
