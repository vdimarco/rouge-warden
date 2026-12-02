// world/decorate.js: rule-based set dressing and light placement. Lane K.
// decorate(level, biome, stream) fills room.decor (render/decor.js DecorItem[]) for every room
// from the room's tiles, its 'L' light anchors and the biome's light script. Nothing here changes
// collision; props are pictures. Rules (Dead Cells' section rules, SYNTHESIS 1.7):
//   1. view      a truss and sagging cables across each open 'view' zone (far background)
//   2. railing   along thin walkways, broken at ladder tops and portals
//   3. cable     bundles hanging under slabs, never across a light anchor or a ladder
//   4. light     one strip_light per light anchor, in the anchor's ramp colour
//   5. sign      glyph signs on back walls above head height
//   6. terminal  a terminal picture per 'terminal' interactable, plus a few dim wall screens
//   7. portal    one oval per portal in its role colour
//   8. props     crates and barrels on floors, away from portals, ladders, spawns and loot
//      (chests and explosive crates are drawn by game/interact.js decorItems, not from here)
//   9. edge      foreground silhouettes at the room edges only (G5)
// The emissive items (strip_light, portal, terminal, sign) are capped at EMISSIVE_MAX per room so
// the light list (64) keeps room for the hero and flashes.

import { TILE, BACK, PORTAL_ROLE, LAYER } from '../contracts.js';
import { TILE as TS } from '../config.js';
import { portalItem } from '../render/decor.js';
import { lightColourAt } from './biomes.js';
import { standableMask } from './validate.js';

export const EMISSIVE_MAX = 48;

/** @param {object} level @param {object} biome BiomeDef @param {object} stream seeded stream */
export function decorate(level, biome, stream) {
  for (const room of level.rooms) decorateRoom(room, biome, stream);
}

export function decorateRoom(room, biome, stream) {
  const { w, h, collision: col, back } = room;
  const D = biome.decor;
  const it = [];
  let emissive = 0;
  const stand = standableMask(w, h, col);
  const at = (x, y) => (x < 0 || y < 0 || x >= w || y >= h ? TILE.SOLID : col[y * w + x]);
  const isSolid = (x, y) => { const c = at(x, y); return c === TILE.SOLID || c === TILE.BREAKABLE; };
  const ri = (lo, hi) => lo + stream.int(hi - lo + 1);

  // Cells props and signs must keep clear of.
  const busy = new Uint8Array(w * h);
  const mark = (tx, ty, rx, ry) => {
    for (let y = ty - ry; y <= ty + ry; y++) for (let x = tx - rx; x <= tx + rx; x++) if (x >= 0 && y >= 0 && x < w && y < h) busy[y * w + x] = 1;
  };
  for (const p of room.allPortals) mark(p.x, p.y, 2, 2);
  for (const s of room.spawnPoints) mark(s.x, s.y, 1, 0);
  for (const s of room.lootPoints) mark(s.x, s.y, 1, 1);
  for (const s of room.interact) mark(s.x, s.y, 1, 2);
  for (const l of room.lights) mark(l.x, l.y, 2, 0);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (col[y * w + x] === TILE.LADDER) { mark(x, y, 1, 0); mark(x, y - 1, 1, 0); }

  // 1. Open views.
  if (D.truss) {
    for (const z of room.zones) {
      if (z.tag !== 'view' || z.h < 6) continue;
      const x = (z.x - 1) * TS, wpx = (z.w + 2) * TS;
      it.push({ type: 'cable', x, y: Math.max(0, z.y * TS - 8), w: wpx, h: ri(24, 32) });
      it.push({ type: 'girder', x, y: (z.y + ri(3, 4)) * TS + 4, w: wpx, h: 12, variant: 1 });
      if (stream.chance(0.6)) it.push({ type: 'cable', x: x + 8, y: (z.y + 5) * TS, w: wpx - 16, h: ri(14, 22), variant: 1 });
    }
  }

  // 2. Railings on thin walkways (a slab with air under it), not on the ground floor.
  for (let y = 1; y < h - 2; y++) {
    let s = -1;
    for (let x = 0; x <= w; x++) {
      const sup = at(x, y + 1);
      const ok = x < w && stand[y * w + x] && (sup === TILE.SOLID || sup === TILE.ONEWAY) && !isSolid(x, y + 2) && !nearPortal(room, x, y, 1);
      if (ok && s < 0) s = x;
      if (!ok && s >= 0) {
        if (x - s >= 2 && stream.chance(D.railing)) it.push({ type: 'railing', x: s * TS, y: (y + 1) * TS - 10, w: (x - s) * TS, h: 10 });
        s = -1;
      }
    }
  }

  // 3. Cable bundles under slabs.
  for (let y = 1; y < h - 2; y++) {
    let s = -1;
    for (let x = 0; x <= w; x++) {
      const c = at(x, y);
      const ok = x < w && (c === TILE.SOLID || c === TILE.ONEWAY) && at(x, y + 1) === TILE.EMPTY && !isSolid(x, y - 1) && !busy[(y + 1) * w + x];
      if (ok && s < 0) s = x;
      if (!ok && s >= 0) {
        const len = x - s;
        if (len >= 4 && stream.chance(D.cable)) {
          const cw = Math.min(len, ri(3, 7));
          const cx = s + stream.int(len - cw + 1);
          it.push({ type: 'cable', x: cx * TS, y: (y + 1) * TS, w: cw * TS - ri(0, 6), h: ri(10, 16), flip: stream.chance(0.5), variant: stream.int(2) });
        }
        s = -1;
      }
    }
  }

  // 4. Strip lights at the light anchors.
  for (const l of room.lights) {
    if (emissive >= EMISSIVE_MAX) break;
    const wpx = l.radius <= 72 ? 24 : (stream.chance(0.5) ? 32 : 40);
    it.push({ type: 'strip_light', x: l.px - wpx / 2, y: l.y * TS, w: wpx, h: 4, ramp: l.ramp });
    emissive++;
  }

  // 5. Signs on back walls: two free wall cells side by side, two or three cells above a floor.
  const signs = stream.int(D.sign + 1) + (w * h > 1200 ? 1 : 0);
  for (let k = 0, tries = 0; k < signs && tries < 40 && emissive < EMISSIVE_MAX; tries++) {
    const x = ri(2, w - 4), y = ri(1, h - 4);
    const free = (cx, cy) => at(cx, cy) === TILE.EMPTY && back[cy * w + cx] === BACK.WALL && !busy[cy * w + cx];
    if (!free(x, y) || !free(x + 1, y) || !(stand[(y + 1) * w + x] || stand[(y + 2) * w + x])) continue;
    const big = stream.chance(0.3);
    const px = x * TS + 2;
    it.push({ type: 'sign', x: px, y: y * TS + (big ? 0 : 2), w: big ? 18 : ri(22, 30), h: big ? 18 : 12, seed: stream.int(4096),
      ramp: stream.chance(0.25) ? biome.lightScript.accent : lightColourAt(biome, px, room.pxW, biome.lightScript.zones[stream.int(Math.max(1, biome.lightScript.zones.length))]) });
    mark(x, y, 3, 1); emissive++; k++;
  }

  // 6. Terminals.
  for (const t of room.interact) {
    if (t.kind !== 'terminal' || emissive >= EMISSIVE_MAX) continue;
    it.push({ type: 'terminal', x: t.px - 7, y: t.py - 26, seed: (t.x * 31 + t.y) & 0xfff, ramp: 'neon_cyan', tag: 'terminal' });
    emissive++;
  }
  for (let k = 0, tries = 0; k < stream.int(D.terminalGlow + 1) && tries < 30 && emissive < EMISSIVE_MAX; tries++) {
    const x = ri(2, w - 3), y = ri(2, h - 2);
    if (!stand[y * w + x] || busy[y * w + x] || back[y * w + x] !== BACK.WALL || at(x, y - 1) !== TILE.EMPTY) continue;
    it.push({ type: 'terminal', x: x * TS + 1, y: (y + 1) * TS - 26, seed: stream.int(4096), ramp: 'neon_cyan', shade: -1 });
    mark(x, y, 1, 1); emissive++; k++;
  }

  // 7. Portals. The biome's arrival portal has no link and is drawn dim, without a light.
  room.portals.forEach((p, i) => {
    const item = portalItem(p.px, p.py, p.role);
    item.portal = i;
    if (p.locked) { item.ramp = 'danger_red'; item.shade = -2; }
    if (p.role === PORTAL_ROLE.IN && !p.link) { item.shade = -3; item.light = false; } else emissive++;
    it.push(item);
  });

  // 8. Crates and barrels.
  for (let y = 2; y < h; y++) {
    for (let x = 2; x < w - 3; x++) {
      if (!stand[y * w + x] || busy[y * w + x] || busy[y * w + x + 1] || !stand[y * w + x + 1]) continue;
      if (at(x, y) !== TILE.EMPTY || at(x + 1, y) !== TILE.EMPTY) continue;
      if (!stream.chance(0.045)) continue;
      const fy = (y + 1) * TS;
      if (stream.chance(D.barrel / Math.max(0.01, D.barrel + D.crate))) {
        it.push({ type: 'barrel', x: x * TS + ri(0, 3), y: fy - 16, ramp: stream.chance(0.3) ? 'armour_red' : undefined });
      } else {
        const v = stream.int(2);
        it.push({ type: 'crate', x: x * TS, y: fy - 16, variant: v });
        if (stream.chance(0.5)) {
          it.push({ type: 'crate', x: x * TS + 17, y: fy - 16, variant: 1 - v });
          if (at(x, y - 1) === TILE.EMPTY && at(x + 1, y - 1) === TILE.EMPTY && stream.chance(0.5)) it.push({ type: 'crate', x: x * TS + 9, y: fy - 30, w: 14, h: 14 });
        }
      }
      mark(x, y, 3, 1);
    }
  }

  // 9. Foreground silhouettes, edges only.
  if (D.silhouette) {
    const fy = room.pxH - TS;
    it.push({ type: 'silhouette', x: -8, y: fy + 5, w: ri(110, 190), h: 10 });
    it.push({ type: 'silhouette', x: room.pxW - ri(120, 200), y: fy + 7, w: 208, h: 8 });
    it.push({ type: 'silhouette', x: stream.chance(0.5) ? 0 : room.pxW - 6, y: 0, w: 6, h: ri(80, 130) });
    if (isSolid(w - 4, 0) && isSolid(w - 9, 0)) it.push({ type: 'silhouette', x: room.pxW - ri(100, 130), y: 0, w: 132, h: 9, variant: 1, layer: LAYER.DECOR_FRONT });
  }

  room.decor = it;
  room.emissiveCount = emissive;
}

function nearPortal(room, x, y, r) {
  for (const p of room.portals) if (p.y === y && Math.abs(p.x - x) <= r) return true;
  return false;
}
