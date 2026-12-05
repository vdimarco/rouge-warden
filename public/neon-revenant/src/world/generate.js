// world/generate.js: seeded level assembly (G3). Lane K.
// A level is the biome's concept graph (world/graph.js) with one template picked per node and the
// portals paired into links. There is no spatial packing: rooms are separate tile maps.
//
//   const lib = await loadTemplateLibrary(getJson)          // once at boot (browser)
//   const level = generateLevel('scaffold', seed, runes, lib)
//
// Level = { biome, biomeDef, seed, runes, rooms: Room[], links: {fromRoom, fromPortal, toRoom, toPortal}[],
//           entrance: {room, portal}, exits: {room, portal, to, rune, secret, locked}[], graph }
// Room  = { id, type (ROOM_TYPE), typeName, tag ('entrance'|'combat'|'treasure'|'terminal'|'exit'),
//           template, mirrored, depth, onMainPath, combatLength,
//           w, h (tiles), pxW, pxH, collision, material, back (Uint8Array w*h, row major),
//           walk (Uint8Array w*h: the hero's collision, thin roofs one-way; world/traversal.js),
//           Every anchor below has x, y in tiles (the cell it stands in, as in the template) and
//           px, py in pixels (bottom centre of that cell = where feet go; lanes J and L read these).
//           portals: { x, y, px, py, side, role (PORTAL_ROLE), link: {room, portal} | null, to?, rune?, locked? }[],
//           spawnPoints, lootPoints: { x, y, px, py, kind }[]      // template anchors
//           spawns: { kind (enemy def id), x, y, px, py (centre for air), tier, elite, air, facing }[]   // populate()
//           loot:   { kind ('chest'|'bits'|'chip'), x, y, px, py, amount?, colour?, point }[]           // populate()
//           interact: { kind, x, y, px, py, data }[],
//           lights: { x, y, px, py, ramp (palette ramp name), radius, height }[],   // the light anchors; decorate()
//                    // turns each into a strip_light decor item, and render/decor.js emits the light from it
//           decor: DecorItem[] (render/decor.js), zones, water: {x, y, w, h}[] (px), rain: Uint16Array(w) | null,
//           state: { visited, cleared, kills, dead, used, looted, pickups, decals } }   // game/world.js ensureRoomState
//
// A template fits a node when it has the node's type and at least as many portals of each role
// as the node has edges. Portals the node does not use are left out of the room. Rooms may be
// mirrored left to right; the light colours are then taken again from the biome's light script.

import { TILE, BACK, PORTAL_ROLE, PORTAL_ROLE_NAMES, ROOM_TYPE, TEMPLATE_LEGEND, MAT_LEGEND, hash2i } from '../contracts.js';
import { TILE as TS, LIGHTING } from '../config.js';
import { createStream, hashString } from '../core/rng.js';
import { getBiome, lightColourAt } from './biomes.js';
import { expandGraph, runeRoomFor, RUN_PLAN, SECRET_COMBAT } from './graph.js';
import { decorate } from './decorate.js';
import { populate } from './spawn.js';
import { validateLevel, openCells } from './validate.js';
import { walkCollision } from './traversal.js';

/** @param {object[]} templates Template JSON objects @returns {{byId:Map<string,object>, byBiome:Map<string,object[]>}} */
export function createTemplateLibrary(templates) {
  const byId = new Map(), byBiome = new Map();
  for (const t of templates) {
    if (byId.has(t.id)) throw new Error(`template id '${t.id}' is used twice`);
    byId.set(t.id, t);
    if (!byBiome.has(t.biome)) byBiome.set(t.biome, []);
    byBiome.get(t.biome).push(t);
  }
  return { byId, byBiome };
}

/**
 * Fetch every template listed in data/templates/index.json.
 * @param {(relPath:string)=>Promise<object>} getJson  resolves a path relative to src/ (main.js getJson)
 */
export async function loadTemplateLibrary(getJson) {
  const index = await getJson('./data/templates/index.json');
  const files = [];
  for (const biome of Object.keys(index.biomes)) for (const f of index.biomes[biome]) files.push(f);
  return createTemplateLibrary(await Promise.all(files.map((f) => getJson(`./data/templates/${f}`))));
}

const MARKER_LIST = { P: 'portals', s: 'spawns', c: 'loot', L: 'lights', T: 'interact' };

/**
 * Turn a template into a Room (no links, decor or population yet).
 * @param {object} t Template
 * @param {boolean} mirror flip left to right
 * @param {object} biome BiomeDef
 */
export function buildRoom(t, mirror, biome) {
  const w = t.w, h = t.h, n = w * h;
  const collision = new Uint8Array(n), material = new Uint8Array(n), back = new Uint8Array(n);
  const mx = (x) => (mirror ? w - 1 - x : x);
  const chAt = (x, y) => (x < 0 || y < 0 || x >= w || y >= h ? '#' : t.grid[y][mx(x)]);
  const mats = biome.materials;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const ch = chAt(x, y), leg = TEMPLATE_LEGEND[ch], i = y * w + x;
      if (!leg) throw new Error(`${t.id}: unknown grid char '${ch}' at (${mx(x)},${y})`);
      collision[i] = leg.tile; back[i] = leg.back;
      const ml = t.mat ? t.mat[y][mx(x)] : '.';
      let m = MAT_LEGEND[ml];
      if (m === undefined) m = leg.tile === TILE.ONEWAY ? mats.oneway : leg.tile === TILE.LADDER ? mats.ladder : leg.tile === TILE.HAZARD ? mats.hazard : mats.solid;
      material[i] = m;
    }
  }
  // A marker, ladder, slab or pool has no back byte of its own: it takes the wall or girder it sits in.
  for (let pass = 0; pass < 2; pass++) {
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const i = y * w + x, ch = chAt(x, y);
        if (back[i] !== BACK.NONE || ch === '.' || ch === '#') continue;
        const l = x > 0 ? back[i - 1] : 0, r = x < w - 1 ? back[i + 1] : 0;
        const u = y > 0 ? back[i - w] : 0, d = y < h - 1 ? back[i + w] : 0;
        if (u === BACK.GIRDER || d === BACK.GIRDER) back[i] = BACK.GIRDER;
        else if (l === BACK.WALL || r === BACK.WALL) back[i] = BACK.WALL;
        else if (u === BACK.WALL && (d === BACK.WALL || collision[i] !== 0)) back[i] = BACK.WALL;   // a pool or slab under a wall
      }
    }
  }

  const feet = (m) => ({ x: mx(m.x), y: m.y, px: mx(m.x) * TS + TS / 2, py: (m.y + 1) * TS });
  const allPortals = t.portals.map((p) => ({
    ...feet(p), side: mirror ? (p.side === 'L' ? 'R' : 'L') : p.side, role: PORTAL_ROLE_NAMES.indexOf(p.role), link: null,
  }));
  const spawnPoints = t.spawns.map((s) => ({ ...feet(s), kind: s.kind }));
  for (const s of spawnPoints) if (s.kind === 'air') s.py -= TS / 2;
  const lootPoints = t.loot.map((s) => ({ ...feet(s), kind: s.kind }));
  const interact = (t.interact || []).map((s) => ({ ...feet(s), kind: s.kind, data: s.data || null }));
  const pxW = w * TS, pxH = h * TS;
  const lights = t.lights.map((l) => {
    const x = mx(l.x), px = x * TS + TS / 2;
    return { x, y: l.y, px, py: l.y * TS + 4, ramp: lightColourAt(biome, px, pxW, l.colour), radius: Math.min(l.radius, LIGHTING.lightRadiusMax), height: l.height || 12 };
  });
  const zones = (t.zones || []).map((z) => ({ x: mirror ? w - z.x - z.w : z.x, y: z.y, w: z.w, h: z.h, tag: z.tag }));

  // Pools: one rectangle per horizontal run of water cells (render/water.js, physics/watersim.js).
  const water = [];
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (collision[y * w + x] !== TILE.WATER || (x > 0 && collision[y * w + x - 1] === TILE.WATER)) continue;
      let x1 = x;
      while (x1 + 1 < w && collision[y * w + x1 + 1] === TILE.WATER) x1++;
      water.push({ x: x * TS, y: y * TS + 3, w: (x1 - x + 1) * TS, h: TS - 3 });
    }
  }
  // Rain: only columns open to the sky; a streak stops on the first tile under it. 0 = no rain.
  let rain = null;
  if (biome.weather.rain > 0) {
    rain = new Uint16Array(w);
    for (let x = 1; x < w - 1; x++) {
      if (collision[x] !== TILE.EMPTY || back[x] === BACK.WALL) continue;
      let y = 0;
      while (y < h && collision[y * w + x] === TILE.EMPTY && back[y * w + x] !== BACK.WALL) y++;
      rain[x] = y * TS;
    }
  }
  return {
    id: -1, type: ROOM_TYPE.COMBAT, typeName: t.type, tag: t.type, template: t.id, mirrored: !!mirror,
    depth: 0, onMainPath: true, combatLength: t.combatLength,
    w, h, pxW, pxH, collision, material, back,
    walk: walkCollision(w, h, collision),          // the hero's grid: thin roofs are one-way (world/traversal.js)
    portals: allPortals, allPortals, spawnPoints, lootPoints, spawns: [], loot: [], interact, lights, decor: [], zones, water, rain,
    state: { visited: false, cleared: false, kills: 0, dead: [], used: [], looted: [], pickups: [], decals: [] },
  };
}

/** A rune room: the altar takes the chest's spot. world/spawn.js puts the elite guard in front of it. */
function placeAltar(room, rune) {
  let i = room.lootPoints.findIndex((p) => p.kind === 'chest');
  let a = i >= 0 ? room.lootPoints.splice(i, 1)[0] : null;
  if (!a) {
    const inP = room.portals.find((p) => p.role === PORTAL_ROLE.IN);
    const cells = openCells(room);
    cells.sort((p, q) => Math.abs(q.x - inP.x) - Math.abs(p.x - inP.x) || q.y - p.y);
    a = cells[0];
  }
  room.rune = rune;
  room.interact = room.interact.concat([{ x: a.x, y: a.y, px: a.px, py: a.py, kind: 'runeAltar', data: { rune } }]);
}

function fits(t, node) {
  if (t.type !== (node.fitType || node.typeName)) return false;
  for (const role of PORTAL_ROLE_NAMES) {
    let have = 0;
    for (const p of t.portals) if (p.role === role) have++;
    if (have < node.need[role]) return false;
  }
  return true;
}

/**
 * @param {string} biomeId   one of contracts.BIOME_IDS
 * @param {number} seed      run seed (u32)
 * @param {number} runes     RUNE bitset the player holds; exits that need a missing rune are `locked`
 * @param {{byId:Map, byBiome:Map}} lib  template library (createTemplateLibrary / loadTemplateLibrary)
 * @param {{decorate?:boolean, populate?:boolean, validate?:boolean, tier?:number, run?:boolean, via?:string, runeRooms?:boolean}} [opts]
 *        run: the played game's room counts (graph.js RUN_PLAN). via 'secret': entered by a hidden exit (shorter, with a
 *        cache at the entrance). runeRooms false: never add a rune room.
 *        decorate and populate default to true; validate (dev) throws on a bad level.
 * @returns {object} Level
 */
export function generateLevel(biomeId, seed, runes, lib, opts = {}) {
  const biome = getBiome(biomeId);
  if (!lib || !lib.byBiome) throw new Error('generateLevel: pass the template library as the 4th argument');
  const from = lib.byBiome.has(biomeId) ? biomeId : (biome.templateBiome || biomeId);   // own rooms first; else borrow
  const pool = (lib.byBiome.get(from) || []).filter((t) => biome.templatePool.length === 0 || biome.templatePool.includes(t.id));
  if (pool.length === 0) throw new Error(`generateLevel: biome '${biomeId}' has no templates (looked in '${from}')`);
  const base = hash2i(seed | 0, hashString(biomeId) | 0);
  const stream = createStream(hash2i(base | 0, 1));
  const secret = opts.via === 'secret';
  const rune = opts.runeRooms === false ? null : runeRoomFor(biomeId, runes | 0);
  const runeStream = createStream(hash2i(base | 0, 4));
  let combat = opts.run ? RUN_PLAN[biomeId] : undefined;
  if (opts.run && secret) combat = [SECRET_COMBAT, SECRET_COMBAT];
  const graph = expandGraph(biome, stream, { combat, rune, runeStream });

  const rooms = [];
  const made = [];                                          // per room: template, mirror, node (the door-side pass rebuilds)
  const makeRoom = (node, t, mirror) => {
    const room = buildRoom(t, mirror, biome);
    room.id = node.id; room.type = node.type; room.tag = node.tag; room.depth = node.depth; room.onMainPath = node.onMainPath;
    const left = { ...node.need };
    if (node.id === graph.entrance) left.in = 1;
    room.portals = room.allPortals.filter((p) => left[PORTAL_ROLE_NAMES[p.role]]-- > 0);
    if (node.tag === 'rune') placeAltar(room, node.rune);
    return room;
  };
  let prevId = '';
  for (const node of graph.nodes) {
    const isRune = node.tag === 'rune', pick = isRune ? runeStream : stream;   // the rest of the level does not move
    let fit = pool.filter((t) => fits(t, node));
    if (fit.length === 0 && isRune) fit = (lib.byBiome.get('scaffold') || []).filter((t) => fits(t, node));
    if (fit.length === 0) throw new Error(`generateLevel: no ${biomeId} template fits a ${node.tag} node (needs ${JSON.stringify(node.need)})`);
    const fresh = fit.length > 1 ? fit.filter((t) => t.id !== prevId) : fit;
    const t = fresh[pick.int(fresh.length)];
    const mirror = pick.chance(0.5);
    if (node.onMainPath) prevId = t.id;
    const room = buildRoom(t, mirror, biome);
    room.id = node.id; room.type = node.type; room.tag = node.tag; room.depth = node.depth; room.onMainPath = node.onMainPath;
    // Keep the portals the node uses: all of one role in template order, as many as needed.
    const left = { ...node.need };
    if (node.id === graph.entrance) left.in = 1;            // the spawn point of the biome
    room.portals = room.allPortals.filter((p) => left[PORTAL_ROLE_NAMES[p.role]]-- > 0);
    if (isRune) placeAltar(room, node.rune);
    rooms.push(room);
    made.push({ t, mirror, node });
  }

  const links = [];
  const take = (room, role) => room.portals.findIndex((p) => p.role === role && !p.link && !p.to);
  for (const e of graph.edges) {
    const a = rooms[e.from], b = rooms[e.to];
    const pa = take(a, e.role), pb = take(b, PORTAL_ROLE.IN);
    if (pa < 0 || pb < 0) throw new Error(`generateLevel: cannot link ${a.template} -> ${b.template}`);
    a.portals[pa].link = { room: b.id, portal: pb };
    b.portals[pb].link = { room: a.id, portal: pa };
    links.push({ fromRoom: a.id, fromPortal: pa, toRoom: b.id, toPortal: pb });
  }
  // Play-test (2026-12-03): a door on the right leads to a door on the left, so the hero walks on the way he
  // was going. Walk the links from the entrance; a room whose door faces the wrong way is mirrored. Portal
  // order does not change with the mirror, so every link keeps its indices.
  const flipped = new Set([graph.entrance]);
  const queue = [graph.entrance];
  while (queue.length) {
    const from = queue.shift();
    for (const l of links) {
      if (l.fromRoom !== from || flipped.has(l.toRoom)) continue;
      flipped.add(l.toRoom);
      queue.push(l.toRoom);
      const a = rooms[l.fromRoom].portals[l.fromPortal], b = rooms[l.toRoom].portals[l.toPortal];
      if (!a.side || !b.side || a.side !== b.side) continue;
      const m = made[l.toRoom], old = rooms[l.toRoom];
      m.mirror = !m.mirror;
      const room = makeRoom(m.node, m.t, m.mirror);
      room.portals.forEach((p, i) => { p.link = old.portals[i] ? old.portals[i].link : null; });
      rooms[l.toRoom] = room;
    }
  }
  const exitRoom = rooms[graph.exit], exits = [];
  biome.exits.forEach((x) => {
    const pi = take(exitRoom, PORTAL_ROLE.EXIT);
    if (pi < 0) throw new Error(`generateLevel: ${exitRoom.template} has too few exit portals`);
    const locked = x.rune !== 0 && (runes & x.rune) === 0;
    Object.assign(exitRoom.portals[pi], { to: x.to, rune: x.rune, secret: x.secret, locked });
    exits.push({ room: exitRoom.id, portal: pi, to: x.to, rune: x.rune, secret: x.secret, locked });
  });
  const entRoom = rooms[graph.entrance];
  const level = {
    biome: biomeId, biomeDef: biome, seed: seed >>> 0, runes: runes | 0, rooms, links,
    entrance: { room: entRoom.id, portal: entRoom.portals.findIndex((p) => p.role === PORTAL_ROLE.IN) },
    exits, graph, borrowed: from === biomeId ? '' : from, chips: 0, via: opts.via || '', secret,
    combatRange: combat && biome.graph.combatMax > 1 ? [combat[0], Math.max(combat[1], rune ? 3 : 0)] : null,
  };
  if (opts.decorate !== false) decorate(level, biome, createStream(hash2i(base | 0, 2)));
  if (opts.populate !== false) populate(level, biome, opts.tier === undefined ? biome.depth : opts.tier, createStream(hash2i(base | 0, 3)));
  if (opts.validate) {
    const v = validateLevel(level, runes, opts);
    if (!v.ok) throw new Error(`generateLevel: ${biomeId} seed ${seed} failed validation:\n  ${v.errors.join('\n  ')}`);
  }
  return level;
}

/**
 * The (biomeId, seed, runes) => Level function game/run.js wants (deps.generateLevel).
 * @param {{byId:Map, byBiome:Map}} lib @param {object} [opts] generateLevel options, e.g. { validate: true } in dev
 */
export function bindGenerator(lib, opts) {
  return (biomeId, seed, runes) => generateLevel(biomeId, seed, runes, lib, opts);
}

/** ASCII picture of a room for logs: tiles, portals (P), enemies (e), loot (c), lights (L). */
export function roomToAscii(room) {
  const CH = ['.', '#', '=', '^', 'H', '~', '%'];
  const rows = [];
  for (let y = 0; y < room.h; y++) {
    let s = '';
    for (let x = 0; x < room.w; x++) {
      const i = y * room.w + x, c = room.collision[i];
      s += c ? CH[c] : (room.back[i] === BACK.WALL ? ',' : room.back[i] === BACK.GIRDER ? 'g' : ' ');
    }
    rows.push(s.split(''));
  }
  const put = (tx, ty, ch) => { if (rows[ty] && rows[ty][tx] !== undefined) rows[ty][tx] = ch; };
  for (const l of room.lights) put(l.x, l.y, 'L');
  for (const p of room.portals) put(p.x, p.y, 'P');
  for (const s of room.spawns) put(s.x, s.y, s.elite ? 'E' : (s.air ? 'a' : 'e'));
  for (const s of room.loot) put(s.x, s.y, 'c');
  for (const s of room.interact) put(s.x, s.y, 'T');
  return rows.map((r) => r.join('')).join('\n');
}
