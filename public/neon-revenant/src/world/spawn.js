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

import { PORTAL_ROLE, ROOM_TYPE } from '../contracts.js';
import { WORLDGEN } from '../config.js';

/** @param {object} level @param {object} biome BiomeDef @param {number} tier biome depth @param {object} stream */
export function populate(level, biome, tier, stream) {
  let eliteLeft = biome.elite ? 1 : 0;
  for (const room of level.rooms) {
    room.spawns = [];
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
}
