// world/spawn.js: monster budget and loot per room. Lane K.
// populate(level, biome, tier, stream) fills room.spawns and room.loot for every room.
//
// Monsters (SYNTHESIS 1.7, Benard's density rule): count = round(combatLength / combatTilesPerMonster),
// never more than the room has free spawn points. Points closer than WORLDGEN.spawnExclusionTiles
// to the in portal are not used, so nothing stands on the player when the iris opens. Each enemy
// comes from the biome roster by weight, limited by its class (ground or air point), its minimum
// tier and its cap per room. One room per level, if long enough, may get the biome's elite.
//
// Loot: 'chest' points become chests; 'chip' points are the candidates for the biome's fixed
// number of stat chips, rooms off the main path first; a 'chip' point that gets no chip and every
// 'cache' point becomes a small pile of Bits.
//
// Anchors keep the template convention: x, y in tiles (the cell), px, py in pixels (bottom centre
// of the cell; the cell centre for air spawns). game/enemies.js and game/interact.js read these.
// Spawn = { kind (lane J enemy id), x, y, px, py, tier, elite, air, facing }
// Loot  = { kind: 'chest'|'chip'|'bits', x, y, px, py, amount (Bits, or the chip colour), colour? (SCROLL), point }

import { PORTAL_ROLE, ROOM_TYPE, TILE } from '../contracts.js';
import { WORLDGEN } from '../config.js';
import { openCells } from './validate.js';
import { RUNE_ROOMS } from './graph.js';

/** @param {object} level @param {object} biome BiomeDef @param {number} tier biome depth @param {object} stream */
export function populate(level, biome, tier, stream) {
  let eliteLeft = biome.elite ? 1 : 0;
  for (const room of level.rooms) {
    room.spawns = [];
    if (room.tag === 'rune') { guard(room, level, tier); continue; }
    const want = Math.round(room.combatLength / WORLDGEN.combatTilesPerMonster);
    if (want <= 0 || room.type === ROOM_TYPE.ENTRANCE) continue;
    const inP = room.portals.find((p) => p.role === PORTAL_ROLE.IN);
    const pts = room.spawnPoints.filter((s) => !inP || Math.hypot(s.x - inP.x, s.y - inP.y) >= WORLDGEN.spawnExclusionTiles);
    stream.shuffle(pts);
    const used = Object.create(null);
    let budget = want;
    let eliteHere = eliteLeft > 0 && room.combatLength >= biome.elite.minCombatLength && stream.chance(biome.elite.chance);
    for (let i = 0; i < pts.length && budget > 0; i++) {
      const pt = pts[i], cls = pt.kind === 'air' ? 'air' : 'ground';
      let kind, elite = false;
      if (cls === 'ground' && eliteHere) {
        kind = biome.elite.id; elite = true; eliteHere = false; eliteLeft--;
      } else {
        const opts = biome.enemyPool.filter((e) => e.cls === cls && e.minTier <= tier && (used[e.id] || 0) < e.cap);
        if (opts.length === 0) continue;
        let total = 0;
        for (const e of opts) total += e.weight;
        let r = stream.float() * total, pick = opts[0];
        for (const e of opts) { r -= e.weight; if (r < 0) { pick = e; break; } }
        kind = pick.id; used[kind] = (used[kind] || 0) + 1;
      }
      room.spawns.push({ kind, x: pt.x, y: pt.y, px: pt.px, py: pt.py, tier, elite, air: cls === 'air', facing: inP && inP.x > pt.x ? 1 : -1 });
      budget--;
    }
  }

  // Loot.
  const chipPts = [];
  const bits = (room, pt, i, base) => room.loot.push({ kind: 'bits', x: pt.x, y: pt.y, px: pt.px, py: pt.py, amount: base + 5 * stream.int(5) + 10 * tier, point: i });
  for (const room of level.rooms) {
    room.loot = [];
    room.lootPoints.forEach((pt, i) => {
      if (room.tag === 'rune') { bits(room, pt, i, 15); return; }          // the rune is the prize; chips stay where they were
      if (pt.kind === 'chest') room.loot.push({ kind: 'chest', x: pt.x, y: pt.y, px: pt.px, py: pt.py, point: i });
      else if (pt.kind === 'chip') chipPts.push({ room, pt, i, key: stream.float() + (room.onMainPath ? 1 : 0) });
      else bits(room, pt, i, 10);
    });
  }
  chipPts.sort((a, b) => a.key - b.key);
  let chips = 0;
  for (const c of chipPts) {
    const { room, pt, i } = c;
    if (chips < biome.scrolls) {
      const colour = stream.int(3);
      room.loot.push({ kind: 'chip', x: pt.x, y: pt.y, px: pt.px, py: pt.py, amount: colour, colour, point: i });
      chips++;
    } else bits(room, pt, i, 15);
  }
  level.chips = chips;
  if (level.secret) secretCache(level);
}

/** The elite that stands between the in portal and a rune: the widest floor spot away from the portal. */
function guard(room, level, tier) {
  const inP = room.portals.find((p) => p.role === PORTAL_ROLE.IN);
  const altar = room.interact.find((s) => s.kind === 'runeAltar');
  if (!inP || !altar) return;
  const cells = openCells(room);
  const have = new Set(cells.map((c) => c.y * room.w + c.x));
  const run = (c) => { let n = 0; for (let d = 1; d <= 4; d++) { if (have.has(c.y * room.w + c.x - d)) n++; if (have.has(c.y * room.w + c.x + d)) n++; } return n; };
  const tall = (c) => c.y >= 3 && room.collision[(c.y - 2) * room.w + c.x] !== TILE.SOLID;
  const ok = cells.filter((c) => Math.hypot(c.x - inP.x, c.y - inP.y) >= WORLDGEN.spawnExclusionTiles + 1 && tall(c));
  if (ok.length === 0) return;
  const score = (c) => run(c) * 4 + c.y * 2 - Math.abs(c.x - altar.x) * 0.5;
  ok.sort((a, b) => score(b) - score(a) || a.x - b.x);
  const c = ok[0], r = RUNE_ROOMS[level.biome];
  room.spawns.push({ kind: r ? r.guard : 'bruiser', x: c.x, y: c.y, px: c.px, py: c.py, tier, elite: true, air: false, facing: inP.x > c.x ? 1 : -1 });
}

/** Entered by a hidden way: two chests and a stat chip wait by the entrance. */
function secretCache(level) {
  const room = level.rooms[level.entrance.room];
  const inP = room.portals[level.entrance.portal];
  const taken = room.portals.concat(room.loot, room.interact);
  const cells = openCells(room).filter((c) => Math.abs(c.y - inP.y) <= 1 && Math.abs(c.x - inP.x) >= 3 && !taken.some((t) => Math.abs(t.x - c.x) < 2 && t.y === c.y));
  cells.sort((a, b) => Math.abs(a.x - inP.x) - Math.abs(b.x - inP.x));
  const kinds = ['chest', 'chest', 'chip'];
  let last = -99;
  for (const c of cells) {
    if (!kinds.length) break;
    if (Math.abs(c.x - last) < 3) continue;
    const kind = kinds.shift();
    last = c.x;
    room.loot.push({ kind, x: c.x, y: c.y, px: c.px, py: c.py, amount: kind === 'chip' ? 0 : undefined, colour: kind === 'chip' ? 0 : undefined, point: -1 });
    if (kind === 'chip') level.chips++;
  }
}
