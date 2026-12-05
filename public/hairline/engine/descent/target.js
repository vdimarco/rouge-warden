// The rooms a hop ends in, as data for the descent. Pure. Runs in node.
// Round 5: the last frame of a hop has to be the first frame of the room (no hard cut), so the descent draws the
// room's own outline at the room's own place. Everything here is read from the room content and the views:
// the plan room's wall tiles, floor zones, lamps and ports, and the solid room's slab, stack and camera.
// Units: room px. world.js turns them into nm (5 nm per px in tier B, see SOLID below for tier C).
import { PLAN_ROOM, SOLID_ROOM } from '../content/rooms.js';
import { PORTS, CACHES, mergeRects } from '../views/common.js';
import * as planView from '../views/plan.js';
import * as solidView from '../views/solid.js';

// ---------------------------------------------------------------- tier B: the plan room
const T = PLAN_ROOM.tileSize, TW = PLAN_ROOM.size[0], TH = PLAN_ROOM.size[1];
const solid = (x, y) => PLAN_ROOM.tiles[y][x] === '#';
// Copper traces of the floor. views/plan.js keeps its list private; when it exports PLAN_TRACES that list is used.
const TRACES_COPY = [
  [[30, 100], [86, 100], [108, 78], [300, 78]], [[300, 78], [300, 60], [212, 60]], [[330, 78], [420, 78], [442, 100], [452, 100]],
  [[330, 96], [330, 120], [300, 120]], [[40, 200], [120, 200], [130, 190], [200, 190], [214, 176]],
  [[190, 176], [190, 208]], [[240, 150], [180, 150], [160, 170]], [[200, 196], [330, 196], [336, 190], [440, 190]],
  [[230, 210], [230, 232], [140, 232]], [[270, 210], [270, 232], [300, 232]], [[300, 210], [300, 222]],
  [[360, 210], [360, 232]], [[40, 170], [110, 170], [120, 160]], [[400, 150], [452, 150]],
  [[60, 48], [60, 70], [150, 70]], [[250, 36], [250, 50]], [[396, 44], [396, 62], [430, 62]],
];
const zones = planView.PLAN_ZONES || { mid: [38, 38, 442, 234, 48], cen: [86, 68, 394, 204, 40] };
const lamps = [];
for (const x of [91.5, 388.5]) { lamps.push({ x, y: 10, rot: 0, nx: 0, ny: 1 }); lamps.push({ x, y: 260, rot: 0, nx: 0, ny: -1 }); }
const CORNERS = [[24, 24, 1, 1], [456, 24, -1, 1], [24, 248, 1, -1], [456, 248, -1, -1]];
for (const [cx, cy, sx, sy] of CORNERS) lamps.push({ x: cx + sx * 15, y: cy + sy * 15, rot: sx * sy > 0 ? -1 : 1, nx: sx, ny: sy });

export const PLAN = Object.freeze({
  w: TW * T, h: TH * T,                               // 480 x 272 px
  camY: 1,                                            // the plan camera: screen y = room y - 1
  // The wall mass as rectangles (px). `bay`: a bay or the free block (drawn as a raised tile).
  walls: Object.freeze(mergeRects(TW, TH, solid).map((r) => Object.freeze({ x: r.x * T, y: r.y * T, w: r.w * T, h: r.h * T, bay: r.w === 4 }))),
  wallH: planView.WALL_H || 24,                                          // px: views/plan.js WALL_H
  corners: CORNERS, chamfer: 56,                      // the 45 degree face through the step corners
  zones: Object.freeze({ mid: zones.mid, cen: zones.cen }),
  traces: planView.PLAN_TRACES || TRACES_COPY,
  seamsX: [96, 192, 288, 384], seamY: 136,
  lamps: Object.freeze(lamps),
  // Raised tiles of the frame: [x0, y0, w, h, kind]. '#' raised, 'o' raised with a bolt, '=' recessed panel, 'L' lamp tile.
  tiles: Object.freeze((() => {
    const out = [];
    const ROW = '#=L#=o#==#o=#L=#', COL = '#=o==o=#';
    for (const y0 of [2, 252]) for (let i = 0; i < 16; i++) out.push([25 + 27 * i, y0, 25, 16, ROW[i]]);
    for (const x0 of [2, 462]) for (let j = 0; j < 8; j++) out.push([x0, 25 + 28 * j, 16, 26, COL[j]]);
    for (const [, , sx, sy] of CORNERS) out.push([sx > 0 ? 2 : 458, sy > 0 ? 2 : 248, 20, 20, 'c']);
    return out;
  })()),
  ports: PORTS.plan, caches: CACHES.plan,
  pool: (planView.PLAN_POOL && planView.PLAN_POOL.radius) || 30,    // px: the warm disc under the hero (round 6)
  key: planView.PLAN_KEY,
});

// ---------------------------------------------------------------- tier C: the solid room
// The solid view is a 2:1 dimetric picture: screen x = x - z, screen y = (x + z) / 2 + y (y down), in px.
// The descent camera at the end of hop 1 has yaw 45 and pitch 30 degrees. A world step d along x moves the screen
// by (d cos45, d sin45 sin30) / s. So one room px is sqrt(2) s nm along x and z, and s / cos30 nm in height.
// These two factors make the last frame of hop 1 the room's own picture. They are picture values: the room's
// px grid is not one length in nm (the same holds for the room itself).
const slab = SOLID_ROOM.boxes.find((b) => b.id === 'slab'), stack = SOLID_ROOM.boxes.find((b) => b.id === 'stack');
const port = PORTS.solid[0];
export const SOLID = Object.freeze({
  slab: Object.freeze({ x0: slab.x, x1: slab.x + slab.w, z0: slab.z, z1: slab.z + slab.d, h: slab.h }),
  stack: Object.freeze({ x0: stack.x, x1: stack.x + stack.w, z0: stack.z, z1: stack.z + stack.d, h: stack.h }),
  // Layers of the stack from the bottom: [height, kind, grow]. kinds: brass, copper, teal, glow, cap.
  layers: solidView.SOLID_STACK || [[4, 'brass', 7], [12, 'copper', 0], [9, 'teal', 3], [7, 'glow', -1], [8, 'copper', 1], [7, 'glow', -1], [8, 'copper', 1], [9, 'glow', 0], [14, 'cap', 3]],
  // Signal wires on the deck (world x, z). A copy of the private list of views/solid.js.
  wires: solidView.SOLID_WIRES ? [...solidView.SOLID_WIRES, ...(solidView.SOLID_LEADS || [8, 60]).map((z) => [[20, z], [48, z]])]
    : [[[-14, -24], [-14, 8], [20, 8], [20, 60], [-22, 60], [-22, 216]], [[14, -24], [14, 8]], [[26, 216], [26, 150], [-6, 150], [-6, 110]],
      [[-14, -110], [-14, -160], [30, -160], [30, -216]], [[10, -110], [10, -130], [40, -130]], [[20, 8], [48, 8]], [[20, 60], [48, 60]]],
  seams: [-165, -55, 55, 165],
  side: solidView.SOLID_SIDE || { lip: 2, face: 16, foot: 2, seam: 60 },
  pool: solidView.SOLID_POOL || { x: 0, z: -4, r: 55 },
  streak: solidView.SOLID_STREAK || { z: 112, skew: -70, bands: [[0, 13], [18, 4]] },
  back: solidView.SOLID_BACK || { steps: ['#0c1c26', '#12303a', '#1a4350', '#1f5a66'], rings: [[300, 130, 300, 190], [310, 125, 200, 124], [318, 118, 108, 64]] },
  feet: Object.freeze({ x: port.x, z: port.z }),      // where the hero stands when it arrives: port P2
  key: solidView.SOLID_KEY,
});

// The hero's feet on the screen when it arrives in the solid room (the camera of views/solid.js).
export function solidArrival() {
  const hx = port.x - port.z, hy = (port.x + port.z) / 2 + port.y;
  const cam = solidView.solidCamera ? solidView.solidCamera(hx, hy) : { x: -238, y: -171 };
  return { x: hx - cam.x, y: hy - cam.y };
}
// The anchors of the hops as the rooms give them: [x, y] on the screen. hops.js holds the same numbers.
// The plan rig's origin is 2 px under the anchor (hero.js DROP_OF).
export function roomAnchors() {
  const p1 = PORTS.plan.find((p) => p.id === 'P1'), p2 = PORTS.plan.find((p) => p.id === 'P2'), sa = solidArrival();
  return { planArrive: [p1.x, p1.y - PLAN.camY - 2], planLeave: [p2.x, p2.y - PLAN.camY - 2], solidArrive: [sa.x, sa.y] };
}
