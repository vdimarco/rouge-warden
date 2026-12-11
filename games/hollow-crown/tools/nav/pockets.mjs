// Fill the pockets between buildings and walls (P3D, M-STUCK).
// Buildings stand in the lanes as sim bodies, not nav blocks. Where a building stands close to a
// wall, the strip between them is too narrow to pass, yet the nav grid calls it open: paths and the
// overlap fix led units into it, and they stood there pressed between the body and the wall
// (bot.mjs hotspots (13,95), (100.5,11.9) and the gates of every lane). This marks that strip as
// wall in the walk layer: along each ray out from a building's edge, if a wall comes within GAP
// tiles, the cells from the edge to the wall are blocked. The open side of the building is left
// alone. The result is made point-symmetric round the map centre, as the map is.
//   fillPockets(level, radiusOf) -> cells blocked. level: parsed level (layers.walk, w, h, navCell,
//   entities). radiusOf(prefab) -> body radius in tiles, or 0 for no body.
// Run: node games/hollow-crown/tools/nav/pockets.mjs [--check]  (patches ardenmere.json in place)
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const GAP = 1.75; // tiles: a unit needs about 0.6 from the body plus 1 from the wall to pass

export function fillPockets(level, radiusOf, gap = GAP) {
  const walk = level.layers.walk, w = level.w, h = level.h, s = level.navCell;
  const add = new Uint8Array(w * h);
  const cellAt = (x, z) => {
    const cx = Math.floor(x / s), cz = Math.floor(z / s);
    return cx < 0 || cz < 0 || cx >= w || cz >= h ? -1 : cz * w + cx;
  };
  for (const e of level.entities || []) {
    const R = radiusOf(e.prefab);
    if (!(R > 0)) continue;
    const [ex, ez] = e.at;
    for (let a = 0; a < 720; a++) {
      const ux = Math.cos((a * Math.PI) / 360), uz = Math.sin((a * Math.PI) / 360);
      let hit = -1;
      for (let t = 0; t <= gap; t += s / 4) {
        const c = cellAt(ex + ux * (R + t), ez + uz * (R + t));
        if (c < 0 || walk[c] === 0) { hit = t; break; }
      }
      if (hit < 0) continue;
      for (let t = 0; t < hit; t += s / 4) {
        const c = cellAt(ex + ux * (R + t), ez + uz * (R + t));
        if (c >= 0 && walk[c] !== 0) add[c] = 1;
      }
    }
  }
  let n = 0;
  for (let i = 0; i < w * h; i++) {
    if (!add[i] && !add[w * h - 1 - i]) continue; // point mirror: cell (x, z) <-> (w-1-x, h-1-z)
    if (walk[i] !== 0) { walk[i] = 0; n++; }
  }
  return n;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const R = new URL('../../../../public/hollow-crown/', import.meta.url);
  const { parseLevel, encodeLevel } = await import(new URL('engine/level/index.js', R));
  const C = await import(new URL('game/content/index.js', R));
  const file = new URL('game/content/map/ardenmere.json', R);
  const json = JSON.parse(fs.readFileSync(file, 'utf8'));
  const level = parseLevel(json);
  const n = fillPockets(level, radiusOfStructures(C));
  console.log(`pockets: ${n} cells blocked`);
  if (n && !process.argv.includes('--check')) {
    const out = encodeLevel(level);
    for (const k in json) if (!(k in out)) out[k] = json[k];
    fs.writeFileSync(file, JSON.stringify({ ...json, layers: out.layers }));
    console.log('wrote ' + fileURLToPath(file));
  }
}

// Body radius of a structure prefab: buildings with a tier (towers, gates, spires, crownstone).
export function radiusOfStructures(C) {
  return (prefab) => {
    const S = C.STRUCTURES[prefab];
    return S && S.tier > 0 ? S.kind.radius : 0;
  };
}
