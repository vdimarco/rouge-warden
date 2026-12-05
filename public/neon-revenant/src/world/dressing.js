// world/dressing.js: the second pass of set dressing, per biome (R5 biomes). It runs after the
// rule decorator and appends render/decor.js items to the same list: Scaffold Row hardware and
// foreground junk, Neon Bazaar stalls, lanterns, flags, glyph boards and crowds, Foundry Deck
// furnaces, chains, pilot flames, slag pours and heat light, Undercroft crystals and outflows.
// Nothing here changes collision. Pure and seeded (its own stream from the room, so adding it
// does not move any other draw of the level seed).
//
// Wiring: world/decorate.js, just before `room.decor = it`:
//   emissive += dressRoom(room, biome, it, emissive);

import { TILE, BACK, LAYER, hash2i } from '../contracts.js';
import { TILE as TS } from '../config.js';
import { createStream, hashString } from '../core/rng.js';
import { standableMask } from './validate.js';

/** Most lights this pass adds to a room, and the room's total it stays under (decor keeps 64). */
export const DRESS_LIGHTS = 18;
const LIGHT_TOTAL = 60;

/**
 * @param {object} room Room from world/generate.js (tiles, anchors)
 * @param {object} biome BiomeDef; biome.dressing picks the set ('' = none)
 * @param {object[]} items DecorItem[] so far; new items are appended
 * @param {number} [lit] lights the list already holds
 * @returns {number} lights added
 */
export function dressRoom(room, biome, items, lit = 0) {
  const kind = biome.dressing;
  if (!kind) return 0;
  const { w, h, collision: col, back } = room;
  const stream = createStream(hash2i(hashString(room.template || 'room') | 0, (w * 131 + h + (room.id | 0) * 977 + (room.mirrored ? 1 : 0)) | 0));
  const ri = (lo, hi) => lo + stream.int(Math.max(1, hi - lo + 1));
  const stand = standableMask(w, h, col);
  const at = (x, y) => (x < 0 || y < 0 || x >= w || y >= h ? TILE.SOLID : col[y * w + x]);
  const empty = (x, y) => at(x, y) === TILE.EMPTY;
  const ceil = (x, y) => at(x, y) === TILE.SOLID || at(x, y) === TILE.ONEWAY;
  const budget = Math.max(0, Math.min(DRESS_LIGHTS, LIGHT_TOTAL - lit));
  let lights = 0;
  const add = (item, wantsLight) => {
    if (wantsLight) { if (lights < budget) lights++; else item.light = false; }
    items.push(item);
  };

  // Cells a floor prop must keep off: anchors, ladders, and what the first pass stood on floors.
  const busy = new Uint8Array(w * h);
  const mark = (tx, ty, rx, ry) => {
    for (let y = ty - ry; y <= ty + ry; y++) for (let x = tx - rx; x <= tx + rx; x++) if (x >= 0 && y >= 0 && x < w && y < h) busy[y * w + x] = 1;
  };
  for (const p of room.allPortals) mark(p.x, p.y, 2, 2);
  for (const s of room.lootPoints) mark(s.x, s.y, 1, 1);
  for (const s of room.interact) mark(s.x, s.y, 2, 2);
  for (const s of room.crates || []) mark(s.x, s.y, 1, 0);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (col[y * w + x] === TILE.LADDER) { mark(x, y, 1, 0); mark(x, y - 1, 1, 0); }
  const taken = items.filter((d) => d.type === 'crate' || d.type === 'barrel' || d.type === 'terminal' || d.type === 'sign');
  for (const d of taken) mark(Math.floor((d.x + 8) / TS), Math.floor((d.y + 8) / TS), 1, 0);

  /** Random floor spots with `wt` clear cells of width and `ht` of headroom; calls fn(tx, ty). */
  function onFloors(count, wt, ht, fn) {
    for (let n = 0, tries = 0; n < count && tries < count * 30 + 40; tries++) {
      const x = ri(1, w - 1 - wt), y = ri(ht, h - 1);
      let ok = true;
      for (let dx = 0; ok && dx < wt; dx++) {
        if (!stand[y * w + x + dx] || busy[y * w + x + dx]) ok = false;
        for (let dy = 0; ok && dy < ht; dy++) if (!empty(x + dx, y - dy)) ok = false;
      }
      if (!ok) continue;
      fn(x, y); n++;
      mark(x + (wt >> 1), y, (wt >> 1) + 1, 0);
    }
  }
  /** Random cells under a ceiling with `drop` empty cells below; calls fn(tx, ty, free cells). */
  function underCeilings(count, drop, fn, gap = 2) {
    const used = [];
    for (let n = 0, tries = 0; n < count && tries < count * 30 + 40; tries++) {
      const x = ri(2, w - 3), y = ri(0, h - 2 - drop);
      if (!ceil(x, y)) continue;
      let free = 0;
      while (free < 8 && empty(x, y + 1 + free)) free++;
      if (free < drop || busy[(y + 1) * w + x] || used.some((u) => Math.abs(u[0] - x) < gap && Math.abs(u[1] - y) < 3)) continue;
      used.push([x, y]); fn(x, y, free); n++;
    }
  }
  /** Random free back-wall rectangles. */
  function onWalls(count, wt, ht, fn) {
    for (let n = 0, tries = 0; n < count && tries < count * 30 + 40; tries++) {
      const x = ri(1, w - 1 - wt), y = ri(1, h - 1 - ht);
      let ok = true;
      for (let dx = 0; ok && dx < wt; dx++) for (let dy = 0; ok && dy < ht; dy++) {
        if (!empty(x + dx, y + dy) || back[(y + dy) * w + x + dx] !== BACK.WALL || busy[(y + dy) * w + x + dx]) ok = false;
      }
      if (!ok) continue;
      fn(x, y); n++;
      mark(x + (wt >> 1), y + (ht >> 1), (wt >> 1) + 1, ht >> 1);
    }
  }
  /** Runs of cells of one tile kind: fn(x0, x1, y). */
  function runsOf(tile, fn) {
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        if (at(x, y) !== tile) continue;
        let x1 = x;
        while (x1 + 1 < w && at(x1 + 1, y) === tile) x1++;
        fn(x, x1, y); x = x1;
      }
    }
  }
  /** A foreground cluster on the bottom edge, below the walking surface plus a few px. */
  function foreground(count) {
    for (let i = 0; i < count; i++) {
      const wpx = ri(40, 84), x = Math.floor(((i + stream.float() * 0.6) * room.pxW) / count);
      add({ type: 'junk', x, y: room.pxH - 18, w: wpx, h: 18, seed: stream.int(4096) });
    }
  }
  /** Roof antennas on the top of slabs that have open sky or girder above. */
  function antennas(count) {
    onFloors(count, 1, 3, (x, y) => {
      if (back[y * w + x] !== BACK.WALL) add({ type: 'unit', variant: 3, x: x * TS, y: (y + 1) * TS - 40, w: 16, h: 40, seed: stream.int(64) });
    });
  }
  const area = w * h;

  if (kind === 'scaffold') {
    onWalls(Math.round(area / 100), 2, 2, (x, y) => {
      const v = stream.int(3);
      add({ type: 'unit', variant: v, x: x * TS + ri(1, 6), y: y * TS + ri(2, 10), w: v === 0 ? 26 : (v === 1 ? 14 : 20), h: v === 1 ? 18 : 15, seed: stream.int(64) });
    });
    // No crates here: the ones in a room are real and breakable (decorate.js room.crates).
    onFloors(Math.round(area / 300) + 1, 2, 2, (x, y) => add({ type: 'vending', x: x * TS + 5, y: (y + 1) * TS - 30, w: 20, h: 30, seed: stream.int(4096), ramp: 'steel', light: false }));
    onFloors(1 + (area > 900 ? 1 : 0), 2, 2, (x, y) => add({ type: 'terminal', x: x * TS + 4, y: (y + 1) * TS - 18, seed: stream.int(4096), ramp: 'neon_cyan', light: false, shade: -1 }));
    antennas(Math.round(w / 22));
    foreground(Math.round(w / 18));
  } else if (kind === 'bazaar') {
    // The street has no strip lights: every light anchor hangs a big paper lantern instead.
    for (let i = 0; i < items.length; i++) {
      const d = items[i];
      if (d.type !== 'strip_light') continue;
      items[i] = { type: 'lantern', x: d.x + (d.w >> 1) - 6, y: d.y - 16, w: 13, h: 31, ramp: d.ramp };
    }
    onFloors(Math.round(area / 150) + 2, 3, 3, (x, y) => {
      const v = stream.int(3);
      add({ type: 'stall', variant: v, x: x * TS + 1, y: (y + 1) * TS - 40, w: 46, h: 40, seed: stream.int(4096), ramp: v === 2 ? 'neon_cyan' : 'hazard' }, true);
    });
    underCeilings(Math.round(area / 90) + 2, 3, (x, y) => {
      const c = ['hazard', 'danger_red', 'hazard', 'neon_cyan', 'danger_red'][stream.int(5)];
      add({ type: 'lantern', x: x * TS + ri(0, 5), y: (y + 1) * TS, w: 11, h: ri(18, 27), ramp: c }, stream.chance(0.7));
    }, 3);
    underCeilings(Math.round(area / 150) + 1, 2, (x, y) => {
      let len = 1;
      while (len < 9 && x + len < w - 1 && ceil(x + len, y) && empty(x + len, y + 1) && empty(x + len, y + 2)) len++;
      if (len >= 3) add({ type: 'bunting', x: x * TS, y: (y + 1) * TS, w: len * TS, h: ri(22, 28), seed: stream.int(4096) });
    }, 6);
    for (let n = 0, tries = 0, want = Math.round(area / 150) + 2; n < want && tries < 200; tries++) {
      const x = ri(2, w - 4), y = ri(1, h - 6);
      if (!empty(x, y) || !empty(x + 1, y) || !empty(x, y + 1) || busy[y * w + x] || busy[y * w + x + 1]) continue;
      const tall = stream.chance(0.3);
      add({ type: 'glyph', x: x * TS + ri(0, 8), y: y * TS + ri(0, 6), w: tall ? 14 : 18, h: tall ? 34 : 22, seed: stream.int(4096), ramp: ['neon_magenta', 'neon_cyan', 'hazard'][stream.int(3)] }, true);
      mark(x, y, 4, 2); n++;
    }
    onFloors(Math.round(area / 300) + 1, 2, 2, (x, y) => add({ type: 'vending', x: x * TS + 5, y: (y + 1) * TS - 30, w: 20, h: 30, seed: stream.int(4096), ramp: stream.chance(0.5) ? 'neon_magenta' : undefined }, true));
    antennas(Math.round(w / 30));
    for (let x = ri(20, 90); x < room.pxW - 80; x += ri(120, 230)) add({ type: 'crowd', x, y: room.pxH - 13, w: ri(46, 94), h: 13, seed: stream.int(4096) });
  } else if (kind === 'foundry') {
    // Slag: heat light along every channel and a pour into the widest ones.
    const channels = [];
    runsOf(TILE.HAZARD, (x0, x1, y) => channels.push([x0, x1, y]));
    for (const [x0, x1, y] of channels) {
      for (let x = x0; x <= x1; x += 4) add({ type: 'heat', x: Math.min(x, x1) * TS, y: y * TS - 10, w: Math.min(4, x1 - x + 1) * TS, h: 4, ramp: 'flame' }, true);
    }
    const pours = channels.slice().sort((a, b) => (b[1] - b[0]) - (a[1] - a[0])).slice(0, 3);
    for (const [x0, x1, y] of pours) {
      const x = x0 + ((x1 - x0) >> 1);
      let top = y - 1;
      while (top >= 0 && empty(x, top)) top--;
      const t = Math.max((top + 1) * TS, (y - 9) * TS);
      add({ type: 'pour', x: x * TS + 1, y: t, w: 14, h: y * TS + 6 - t, ramp: 'flame' }, true);
    }
    onFloors(Math.round(area / 260) + 1, 3, 3, (x, y) => add({ type: 'furnace', x: x * TS + 2, y: (y + 1) * TS - 44, w: 44, h: 44, ramp: 'flame' }, true));
    onFloors(Math.round(area / 170) + 2, 1, 2, (x, y) => add({ type: 'pilot', x: x * TS + ri(1, 6), y: (y + 1) * TS - 20, w: 9, h: 20, seed: stream.int(4096), ramp: 'hud_blue' }, true));
    underCeilings(Math.round(area / 100) + 2, 2, (x, y, free) => {
      const v = stream.int(3);
      const len = Math.min(free * TS - 6, ri(26, 70));
      add({ type: 'chain', variant: len > 30 ? v : 0, x: x * TS + ri(0, 5), y: (y + 1) * TS, w: 11, h: len });
    });
    underCeilings(Math.round(area / 260) + 1, 2, (x, y) => add({ type: 'drape', x: x * TS, y: (y + 1) * TS, w: ri(60, 110), h: ri(16, 28), seed: stream.int(4096) }), 8);
    onWalls(Math.round(area / 120), 2, 2, (x, y) => add({ type: 'unit', variant: 1 + stream.int(2), x: x * TS + ri(1, 8), y: y * TS + ri(2, 10), w: ri(16, 26), h: ri(14, 20), seed: stream.int(64) }));
    onWalls(Math.round(area / 300), 4, 1, (x, y) => add({ type: 'pipe', x: x * TS, y: y * TS + ri(2, 8), w: ri(64, 140), h: 7, seed: stream.int(4096), shade: -1 }));
    foreground(Math.round(w / 20));
  } else if (kind === 'undercroft') {
    onFloors(Math.round(area / 260) + 1, 1, 1, (x, y) => add({ type: 'crystal', x: x * TS, y: (y + 1) * TS - 14, w: 16, h: 14, seed: stream.int(4096), ramp: stream.chance(0.6) ? 'neon_cyan' : 'neon_purple' }, true));
    // Drains over the sludge channel.
    let drains = 0;
    runsOf(TILE.WATER, (x0, x1, y) => {
      for (let x = x0 + 1; x < x1 && drains < 4; x += ri(6, 12)) {
        let top = y - 1;
        while (top >= 0 && (empty(x, top))) top--;
        if (y - top < 2 || y - top > 6) continue;
        add({ type: 'pour', variant: 1, x: x * TS + 1, y: (top + 1) * TS, w: 12, h: (y - top - 1) * TS + 4, ramp: 'neon_green', light: false });
        drains++;
      }
    });
    onWalls(Math.round(area / 200), 2, 1, (x, y) => add({ type: 'unit', variant: 1 + stream.int(2), x: x * TS + ri(1, 8), y: y * TS, w: ri(14, 22), h: 14, seed: stream.int(64), shade: -1 }));
    foreground(Math.round(w / 22));
  }
  return lights;
}
