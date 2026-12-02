// game/p1room.js: the hand-written P1 room (integrator, wave 2). A Scaffold Row room modelled on
// docs/REFERENCE_ANALYSIS.md: left tower, open central shaft framed by lattice girders, right tower;
// three walkway storeys at a 4 tile pitch over a sub-floor; ladders; portals on the side walls.
// 48 x 18 tiles (768 x 288 px), wider and a little taller than the 480 x 270 view, so the camera scrolls.
// Lanes K and L replace this with templates and generateLevel(); nothing else should import it.
//
// buildP1Room() -> { w, h, collision, material, back, decor: DecorItem[], rain: Uint16Array,
//                    spawnX, spawnY (feet, world px) }

import { TILE as T } from '../config.js';
import { TILE, MATERIAL, BACK, PORTAL_ROLE, LAYER } from '../contracts.js';
import { portalItem } from '../render/decor.js';

export const P1_W = 48, P1_H = 18;
const SHAFT_L = 16, SHAFT_R = 31;          // girder columns that frame the open centre
const SLABS = [5, 9, 13];                  // walkway rows (reference: 34%, 57%, 79% of the screen)
const FLOOR = 17;

/** Ladders: column, top row (the slab row it passes through), bottom row. */
const LADDERS = [
  { c: 11, r0: 9, r1: 12 },    // left tower, low walkway -> middle
  { c: 6, r0: 5, r1: 8 },      // left tower, middle -> top
  { c: 24, r0: 13, r1: 16 },   // shaft, sub-floor -> low walkway
  { c: 41, r0: 9, r1: 12 },    // right tower, low -> middle
  { c: 36, r0: 5, r1: 8 },     // right tower, middle -> top
];

export function buildP1Room() {
  const w = P1_W, h = P1_H;
  const collision = new Uint8Array(w * h), material = new Uint8Array(w * h), back = new Uint8Array(w * h);
  const set = (x, y, c, m) => { const i = y * w + x; collision[i] = c; if (m !== undefined) material[i] = m; };
  const fill = (x0, x1, y0, y1, c, m) => { for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) set(x, y, c, m); };

  // Back walls of the two towers; lattice girders at the shaft edges; the shaft itself is open sky.
  for (let y = 1; y < FLOOR; y++) {
    for (let x = 1; x < SHAFT_L; x++) back[y * w + x] = BACK.WALL;
    for (let x = SHAFT_R + 1; x < w - 1; x++) back[y * w + x] = BACK.WALL;
  }
  for (let y = 0; y < FLOOR; y++) { back[y * w + SHAFT_L] = BACK.GIRDER; back[y * w + SHAFT_R] = BACK.GIRDER; }

  // Shell: grating ceiling over the towers, brick side walls, concrete sub-floor.
  fill(0, SHAFT_L - 1, 0, 0, TILE.SOLID, MATERIAL.GRATING);
  fill(SHAFT_R + 1, w - 1, 0, 0, TILE.SOLID, MATERIAL.GRATING);
  fill(0, 0, 0, h - 1, TILE.SOLID, MATERIAL.BRICK);
  fill(w - 1, w - 1, 0, h - 1, TILE.SOLID, MATERIAL.BRICK);
  fill(0, w - 1, FLOOR, FLOOR, TILE.SOLID, MATERIAL.CONCRETE);

  // Walkways: 1 tile plate-metal slabs in the towers.
  for (const r of SLABS) {
    fill(1, SHAFT_L - 1, r, r, TILE.SOLID, MATERIAL.PLATE_METAL);
    fill(SHAFT_R + 1, w - 2, r, r, TILE.SOLID, MATERIAL.PLATE_METAL);
  }
  // The shaft: the low walkway bridges it (one-way), a short platform hangs at the middle storey.
  fill(SHAFT_L, SHAFT_R, 13, 13, TILE.ONEWAY, MATERIAL.PLATE_METAL);
  fill(20, 27, 9, 9, TILE.ONEWAY, MATERIAL.PLATE_METAL);
  // A raised machine block in the right sub-floor.
  fill(42, 46, 15, 16, TILE.SOLID, MATERIAL.PLATE_METAL);
  fill(40, 41, 16, 16, TILE.SOLID, MATERIAL.PLATE_METAL);

  for (const l of LADDERS) {
    for (let y = l.r0; y <= l.r1; y++) { set(l.c, y, TILE.LADDER, MATERIAL.PLATE_METAL); if (l.c < SHAFT_L || l.c > SHAFT_R) back[y * w + l.c] = BACK.WALL; }
  }

  // Rain: only the open shaft columns; a streak stops on the first walkway under it.
  const rain = new Uint16Array(w);
  for (let x = SHAFT_L + 1; x < SHAFT_R; x++) {
    let y = 0;
    while (y < h && collision[y * w + x] === TILE.EMPTY) y++;
    rain[x] = y * T;
  }

  return { w, h, collision, material, back, decor: decorItems(), rain, spawnX: 20 * T + 8, spawnY: 13 * T };
}

function decorItems() {
  const it = [];
  const ladderCols = LADDERS.map((l) => l.c);
  /** Railing along the top of a walkway from column c0 to c1, broken at ladders. */
  const rail = (c0, c1, row) => {
    let s = c0;
    for (let c = c0; c <= c1 + 1; c++) {
      const gap = c > c1 || (ladderCols.includes(c) && LADDERS.some((l) => l.c === c && l.r0 === row));
      if (gap) { if (c > s) it.push({ type: 'railing', x: s * T, y: row * T - 10, w: (c - s) * T, h: 10 }); s = c + 1; }
    }
  };
  const strip = (col, row, wpx, dx) => it.push({ type: 'strip_light', x: col * T + (dx || 0), y: row * T, w: wpx, h: 4 });

  // Near-background structure in the shaft: a distant catwalk truss and sagging cable runs.
  it.push({ type: 'girder', x: (SHAFT_L + 1) * T, y: 5 * T + 4, w: (SHAFT_R - SHAFT_L - 1) * T, h: 12, variant: 1 });
  it.push({ type: 'cable', x: (SHAFT_L + 1) * T, y: 1 * T - 8, w: (SHAFT_R - SHAFT_L - 1) * T, h: 30 });
  it.push({ type: 'cable', x: (SHAFT_L + 1) * T + 8, y: 6 * T + 2, w: (SHAFT_R - SHAFT_L - 1) * T - 16, h: 20, variant: 1 });

  // Railings on every walkway (not in front of the portals).
  for (const r of SLABS) { rail(3, SHAFT_L - 1, r); rail(SHAFT_R + 1, P1_W - 4, r); }
  rail(SHAFT_L, 19, 13); rail(26, SHAFT_R, 13);
  rail(20, 27, 9);

  // Cable bundles under the slabs.
  it.push({ type: 'cable', x: 2 * T, y: 6 * T, w: 60, h: 12 });
  it.push({ type: 'cable', x: 7 * T, y: 10 * T, w: 84, h: 15, flip: true });
  it.push({ type: 'cable', x: 3 * T, y: 14 * T, w: 100, h: 14 });
  it.push({ type: 'cable', x: 33 * T, y: 6 * T, w: 90, h: 14, variant: 1 });
  it.push({ type: 'cable', x: 37 * T, y: 10 * T, w: 70, h: 12 });
  it.push({ type: 'cable', x: 33 * T, y: 14 * T, w: 96, h: 16, flip: true });
  it.push({ type: 'cable', x: 20 * T, y: 10 * T, w: 8 * T, h: 12 });

  // Light script (bible): magenta strips in the left tower, teal in the shaft, green on the right.
  // decor.js picks the zone colour by x when an emissive item has no ramp.
  strip(4, 1, 40); strip(9, 6, 32, 4); strip(2, 10, 32); strip(12, 10, 32); strip(6, 14, 40);
  strip(21, 10, 48, 8); strip(18, 14, 40); strip(26, 14, 40, 8);
  strip(40, 1, 40); strip(34, 6, 32); strip(43, 6, 32); strip(37, 10, 32, 4); strip(35, 14, 40);

  // Portals on the side walls, one per storey per side (reference: magenta and orange left, green and cyan right).
  it.push(portalItem(1 * T + 13, 9 * T, PORTAL_ROLE.CHALLENGE));
  it.push(portalItem(1 * T + 13, FLOOR * T, PORTAL_ROLE.EXIT));
  it.push(portalItem(46 * T + 3, 9 * T, PORTAL_ROLE.SIDE));
  it.push(portalItem(46 * T + 3, 13 * T, PORTAL_ROLE.FORWARD));

  // Props.
  const floorY = FLOOR * T;
  it.push({ type: 'crate', x: 8 * T, y: floorY - 16 });
  it.push({ type: 'crate', x: 9 * T + 2, y: floorY - 16 });
  it.push({ type: 'crate', x: 8 * T + 9, y: floorY - 30, w: 14, h: 14 });
  it.push({ type: 'barrel', x: 13 * T, y: floorY - 16, ramp: 'armour_red' });
  it.push({ type: 'crate', x: 28 * T, y: floorY - 16, variant: 1 });
  it.push({ type: 'barrel', x: 20 * T + 2, y: floorY - 16 });
  it.push({ type: 'crate', x: 43 * T, y: 15 * T - 16, variant: 1, ramp: 'armour_red' });
  it.push({ type: 'crate', x: 4 * T, y: 13 * T - 16 });
  it.push({ type: 'barrel', x: 14 * T, y: 13 * T - 16 });
  it.push({ type: 'crate', x: 38 * T, y: 13 * T - 16 });
  it.push({ type: 'crate', x: 39 * T + 1, y: 13 * T - 16, variant: 1 });
  it.push({ type: 'crate', x: 38 * T + 8, y: 13 * T - 30, w: 14, h: 14 });
  it.push({ type: 'crate', x: 9 * T, y: 9 * T - 16 });
  it.push({ type: 'barrel', x: 33 * T, y: 9 * T - 16, ramp: 'armour_red' });
  it.push({ type: 'crate', x: 43 * T, y: 5 * T - 16 });
  it.push({ type: 'crate', x: 3 * T, y: 5 * T - 16, variant: 1 });
  // Terminals: small cyan glows (the reference's "ACCESS terminal" and CRT monitors).
  it.push({ type: 'terminal', x: 13 * T + 2, y: 9 * T - 26, seed: 9, ramp: 'neon_cyan' });
  it.push({ type: 'terminal', x: 34 * T, y: 13 * T - 26, seed: 3, ramp: 'neon_cyan' });
  it.push({ type: 'terminal', x: 39 * T, y: 5 * T - 26, seed: 5, ramp: 'neon_cyan' });
  it.push({ type: 'terminal', x: 6 * T + 2, y: 13 * T - 26, seed: 12, ramp: 'neon_cyan' });
  // Glyph signs.
  it.push({ type: 'sign', x: 9 * T, y: 2 * T, w: 30, h: 12, seed: 4 });
  it.push({ type: 'sign', x: 42 * T, y: 10 * T + 8, w: 18, h: 18, seed: 11 });
  it.push({ type: 'sign', x: 33 * T, y: 2 * T, w: 26, h: 12, seed: 7 });

  // Foreground silhouettes at the room edges only (G5).
  it.push({ type: 'silhouette', x: -8, y: FLOOR * T + 5, w: 190, h: 10 });
  it.push({ type: 'silhouette', x: 36 * T, y: FLOOR * T + 7, w: 200, h: 8 });
  it.push({ type: 'silhouette', x: 0, y: 0, w: 6, h: 120 });
  it.push({ type: 'silhouette', x: 40 * T, y: 0, w: 130, h: 9, variant: 1, layer: LAYER.DECOR_FRONT });
  return it;
}
