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
//   8. props     breakable crates and explosive barrels (room.crates) on floors, away from portals,
//      ladders, spawns and loot. They, and chests, are drawn by game/interact.js decorItems
//   9. edge      foreground silhouettes at the room edges only (G5)
// The emissive items (strip_light, portal, terminal, sign) are capped at EMISSIVE_MAX per room so
// the light list (64) keeps room for the hero and flashes.

import { TILE, BACK, PORTAL_ROLE, LAYER } from '../contracts.js';
import { TILE as TS } from '../config.js';
import { portalItem } from '../render/decor.js';
import { lightColourAt } from './biomes.js';
import { standableMask } from './validate.js';
import { dressRoom } from './dressing.js';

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
  for (const s of room.interact) mark(s.x, s.y, s.kind === 'runeAltar' ? 3 : 1, 2);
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

  // 2a. Mains (underground): fat pipes under ceilings, down the side walls and across the back wall.
  if (D.pipes) pipeRuns();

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

  // 3b. Hanging cable loops under ceilings and slabs.
  for (let k = 0, tries = 0, want = Math.round((w * h / 110) * (D.drape || 0)); k < want && tries < 80; tries++) {
    const x = ri(2, w - 5), y = ri(0, h - 5);
    const span = ri(2, 3);
    let ok = true;
    for (let dx = 0; dx < span; dx++) {
      const c = at(x + dx, y);
      if (!(c === TILE.SOLID || c === TILE.ONEWAY) || at(x + dx, y + 1) !== TILE.EMPTY || at(x + dx, y + 2) !== TILE.EMPTY || busy[(y + 1) * w + x + dx]) { ok = false; break; }
    }
    if (!ok) continue;
    it.push({ type: 'drape', x: x * TS + ri(0, 6), y: (y + 1) * TS, w: span * TS - ri(2, 8), h: ri(20, 36), seed: stream.int(4096), flip: stream.chance(0.5) });
    mark(x + 1, y + 1, 2, 0); k++;
  }

  // 4. Strip lights at the light anchors; underground a hanging lamp with a hard cone instead.
  for (const l of room.lights) {
    if (emissive >= EMISSIVE_MAX) break;
    if (D.lamps) {
      // The rod reaches the ceiling above, or a pipe two tiles up when the ceiling is far.
      let cy = l.y - 1;
      while (cy >= 0 && at(l.x, cy) !== TILE.SOLID && at(l.x, cy) !== TILE.ONEWAY && l.y - cy < 4) cy--;
      const hung = cy < 0 || at(l.x, cy) === TILE.SOLID || at(l.x, cy) === TILE.ONEWAY;
      const top = hung ? (cy + 1) * TS : (l.y - 1) * TS;
      if (!hung) it.push({ type: 'pipe', x: l.px - 28, y: top - 6, w: 56, h: 7, seed: stream.int(4096) });
      const bottom = Math.max(l.y * TS + 6, top + 14);
      it.push({ type: 'lamp', x: l.px - 8, y: top, w: 16, h: bottom - top, ramp: 'neon_green' });
    } else {
      const wpx = l.radius <= 72 ? 24 : (stream.chance(0.5) ? 32 : 40);
      it.push({ type: 'strip_light', x: l.px - wpx / 2, y: l.y * TS, w: wpx, h: 4, ramp: l.ramp });
    }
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
    if (p.locked) { item.ramp = 'neon_purple'; item.shade = -1; }          // a rune lock: not the red of a held door
    if (p.role === PORTAL_ROLE.IN && !p.link) { item.shade = -3; item.light = false; } else emissive++;
    it.push(item);
  });

  // 8. Crates and barrels. All are real (room.crates; game/interact.js draws and breaks them). The
  // old third box stacked on two others is gone (it would hang in the air); its draws stay so the
  // rest of a seed's dressing does not move.
  const crates = [];
  const crate = (tx, ty, kind) => crates.push({ x: tx, y: ty, px: tx * TS + TS / 2, py: (ty + 1) * TS, kind });
  for (let y = 2; y < h; y++) {
    for (let x = 2; x < w - 3; x++) {
      if (!stand[y * w + x] || busy[y * w + x] || busy[y * w + x + 1] || !stand[y * w + x + 1]) continue;
      if (at(x, y) !== TILE.EMPTY || at(x + 1, y) !== TILE.EMPTY) continue;
      if (!stream.chance(0.075)) continue;
      if (stream.chance(D.barrel / Math.max(0.01, D.barrel + D.crate))) {
        ri(0, 3);
        crate(x, y, stream.chance(0.3) ? 'barrel' : 'box');                // a red barrel explodes
      } else {
        stream.int(4);
        crate(x, y, 'box');
        if (stream.chance(0.5)) {
          stream.int(3);
          crate(x + 1, y, 'box');
          if (at(x, y - 1) === TILE.EMPTY && at(x + 1, y - 1) === TILE.EMPTY && stream.chance(0.5)) stream.int(4);
        }
      }
      mark(x, y, 3, 1);
    }
  }
  room.crates = crates;                       // every standable cell of a template is reachable (tools/tests/K)

  // 9. Foreground silhouettes, edges only.
  if (D.silhouette) {
    const fy = room.pxH - TS;
    it.push({ type: 'silhouette', x: -8, y: fy + 5, w: ri(110, 190), h: 10 });
    it.push({ type: 'silhouette', x: room.pxW - ri(120, 200), y: fy + 7, w: 208, h: 8 });
    it.push({ type: 'silhouette', x: stream.chance(0.5) ? 0 : room.pxW - 6, y: 0, w: 6, h: ri(80, 130) });
    if (isSolid(w - 4, 0) && isSolid(w - 9, 0)) it.push({ type: 'silhouette', x: room.pxW - ri(100, 130), y: 0, w: 132, h: 9, variant: 1, layer: LAYER.DECOR_FRONT });
    // Black pipe posts and stubs along the bottom edge (below the walking surface), a second post on
    // the other side wall, and cable loops that cross the top corners in front of the play layer.
    for (let x = ri(30, 90); x < room.pxW - 40; x += ri(90, 190)) {
      const ph = ri(5, 8);
      it.push({ type: 'silhouette', x, y: room.pxH - ph, w: ri(4, 7), h: ph, layer: LAYER.DECOR_FRONT });
      if (stream.chance(0.5)) it.push({ type: 'drape', x: x + 6, y: room.pxH - 11, w: ri(40, 70), h: 11, variant: 1, seed: stream.int(4096), layer: LAYER.DECOR_FRONT });
    }
    it.push({ type: 'silhouette', x: it.some((d) => d.type === 'silhouette' && d.x === 0 && d.y === 0) ? room.pxW - 7 : 0, y: ri(40, 110), w: 7, h: ri(90, 150) });
    it.push({ type: 'drape', x: -10, y: 0, w: ri(80, 120), h: ri(30, 46), variant: 1, seed: stream.int(4096), layer: LAYER.DECOR_FRONT });
    it.push({ type: 'drape', x: room.pxW - ri(80, 120), y: 0, w: 130, h: ri(26, 40), variant: 1, seed: stream.int(4096), layer: LAYER.DECOR_FRONT });
  }

  emissive += dressRoom(room, biome, it, emissive);     // per-biome props (R5-biomes)

  room.decor = it;
  room.emissiveCount = emissive;

  function pipeRuns() {
    const pipe = (x, y, pw, ph, extra) => it.push({ type: 'pipe', x, y, w: pw, h: ph, seed: stream.int(4096), ...extra });
    const wallAt = (x, y) => at(x, y) === TILE.EMPTY && back[y * w + x] === BACK.WALL;
    // Under thick ceilings.
    for (let y = 0; y < h - 3; y++) {
      let s = -1;
      for (let x = 0; x <= w; x++) {
        const ok = x < w && isSolid(x, y) && isSolid(x, y - 1) && !isSolid(x, y + 1);
        if (ok && s < 0) s = x;
        if (!ok && s >= 0) {
          if (x - s >= 4) {
            pipe(s * TS, (y + 1) * TS + 1, (x - s) * TS, 11);
            if (x - s >= 8 && stream.chance(0.6)) pipe((s + 1) * TS, (y + 1) * TS + 13, (x - s - 2) * TS, 5, { shade: -1 });
          }
          s = -1;
        }
      }
    }
    // Down the side walls of every open area, with an elbow at the top.
    for (let x = 1; x < w - 1; x++) {
      for (const dir of [-1, 1]) {
        let s = -1;
        for (let y = 0; y <= h; y++) {
          const ok = y < h && !isSolid(x, y) && isSolid(x + dir, y);
          if (ok && s < 0) s = y;
          if (!ok && s >= 0) {
            if (y - s >= 3 && stream.chance(0.8)) {
              const px = dir < 0 ? x * TS + 2 : (x + 1) * TS - 11;
              pipe(px, s * TS + 13, 9, (y - s) * TS - 13);
              pipe(dir < 0 ? px : px - 9, s * TS + 4, 18, 18, { variant: 1, flip: dir > 0 });
            }
            s = -1;
          }
        }
      }
    }
    // Risers on the back wall, floor to ceiling, one dim and thinner than the side mains.
    for (let x = ri(5, 9); x < w - 5; x += ri(8, 13)) {
      let s = -1;
      for (let y = 0; y <= h; y++) {
        const ok = y < h && (wallAt(x, y) || at(x, y) === TILE.ONEWAY);
        if (ok && s < 0) s = y;
        if (!ok && s >= 0) {
          if (y - s >= 3 && stream.chance(0.75)) pipe(x * TS + 4, s * TS, 7, (y - s) * TS, { shade: -1 });
          s = -1;
        }
      }
    }
  }
}

function nearPortal(room, x, y, r) {
  for (const p of room.portals) if (p.y === y && Math.abs(p.x - x) <= r) return true;
  return false;
}
