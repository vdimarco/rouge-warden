// Demo rooms for the three views. Plain data in hairline.room/1 form.
// Side: 40x17 tiles of 16 px. Plan: 60x34 tiles of 8 px. Solid: boxes in px, y down.

// Make a grid of '.' and let a callback paint it. Returns rows as strings.
function paint(w, h, fn) {
  const g = Array.from({ length: h }, () => new Array(w).fill('.'));
  fn((x, y, c) => { if (x >= 0 && y >= 0 && x < w && y < h) g[y][x] = c; }, g);
  return g.map((r) => r.join(''));
}
const rect = (set, x0, y0, x1, y1, c) => { for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) set(x, y, c); };

const SIDE_LEGEND = { '.': 'empty', '#': 'solid', '=': 'oneway', '/': 'slope_r', '\\': 'slope_l', '^': 'hazard', '~': 'liquid' };

export const SIDE_ROOM = {
  schema: 'hairline.room/1', id: 'demo_side', view: 'side', biome: 'B1', size: [40, 17], tileSize: 16,
  tiles: paint(40, 17, (set) => {
    rect(set, 0, 0, 1, 16, '#');            // left pillar
    rect(set, 38, 0, 39, 16, '#');          // right pillar
    rect(set, 0, 14, 39, 16, '#');          // floor
    rect(set, 14, 13, 25, 13, '#');         // the round dais
    set(13, 13, '/'); set(26, 13, '\\');    // 45 degree ramps up to the dais
    rect(set, 5, 10, 9, 10, '=');           // copper platforms
    rect(set, 30, 10, 34, 10, '=');
    rect(set, 11, 10, 12, 10, '=');
    rect(set, 27, 10, 28, 10, '=');
    rect(set, 17, 7, 22, 7, '=');
  }),
  legend: SIDE_LEGEND,
  entities: [{ type: 'spawn', id: 'start', x: 5, y: 14, args: {} }],
  lights: [
    // The stage lamp: a bright warm pool on the stage that falls off along the deck.
    { x: 320, y: 150, z: 0, color: '#ffd08a', radius: 190, intensity: 2.8, shadow: false, id: 'lamp' },
    { x: 320, y: 14, z: 0, color: '#bff8ff', radius: 300, intensity: 0.3, shadow: false, id: 'beam' },
    { x: 20, y: 76, z: 0, color: '#3fe0ff', radius: 100, intensity: 1.1, shadow: false, id: 'winL' },
    { x: 620, y: 76, z: 0, color: '#3fe0ff', radius: 100, intensity: 1.1, shadow: false, id: 'winR' },
    { x: 112, y: 150, z: 0, color: '#ffb23d', radius: 110, intensity: 0.7, flicker: { amp: 0.08, hz: 3 }, shadow: false, id: 'platL' },
    { x: 528, y: 150, z: 0, color: '#ffb23d', radius: 110, intensity: 0.7, flicker: { amp: 0.08, hz: 2.4 }, shadow: false, id: 'platR' },
    // Warm lamps that keep the two near pillars bright, as in the anchor.
    { x: 36, y: 150, z: 0, color: '#ffd08a', radius: 120, intensity: 1.2, shadow: false, id: 'pilL' },
    { x: 604, y: 150, z: 0, color: '#ffd08a', radius: 120, intensity: 1.2, shadow: false, id: 'pilR' },
  ],
  doors: [],
  graph: { enter: [], exit: [], links: [] },
};

const PLAN_LEGEND = { '.': 'empty', '#': 'solid' };
export const PLAN_ROOM = {
  schema: 'hairline.room/1', id: 'demo_plan', view: 'plan', biome: 'B1', size: [60, 34], tileSize: 8,
  tiles: paint(60, 34, (set) => {
    rect(set, 0, 0, 59, 2, '#'); rect(set, 0, 31, 59, 33, '#');     // top and bottom walls
    rect(set, 0, 0, 2, 33, '#'); rect(set, 57, 0, 59, 33, '#');     // side walls
    // Chamfered corners (stepped).
    for (let i = 0; i < 6; i++) {
      rect(set, 3, 3 + i, 8 - i, 3 + i, '#');
      rect(set, 51 + i, 3 + i, 56, 3 + i, '#');
      rect(set, 3, 30 - i, 8 - i, 30 - i, '#');
      rect(set, 51 + i, 30 - i, 56, 30 - i, '#');
    }
    // Bays and blocks that cast shadows.
    rect(set, 14, 3, 17, 5, '#'); rect(set, 30, 3, 33, 5, '#'); rect(set, 42, 3, 45, 5, '#');
    rect(set, 22, 28, 25, 30, '#'); rect(set, 38, 28, 41, 30, '#');
    rect(set, 44, 14, 47, 17, '#');
  }),
  legend: PLAN_LEGEND,
  entities: [{ type: 'spawn', id: 'start', x: 30, y: 17, args: {} }],
  lights: [
    // The key lamp is high over the upper right, so wall shadows are short and fall to the lower left.
    { x: 410, y: 20, z: 150, color: '#ffd08a', radius: 1400, intensity: 0.95, shadow: true, id: 'key' },
    { x: 40, y: 40, z: 26, color: '#3fe0ff', radius: 70, intensity: 0.9, shadow: false, id: 'c1' },
    { x: 440, y: 40, z: 26, color: '#3fe0ff', radius: 70, intensity: 0.9, shadow: false, id: 'c2' },
    { x: 40, y: 232, z: 26, color: '#3fe0ff', radius: 70, intensity: 0.9, shadow: false, id: 'c3' },
    { x: 440, y: 232, z: 26, color: '#3fe0ff', radius: 70, intensity: 0.9, shadow: false, id: 'c4' },
  ],
  doors: [],
  graph: { enter: [], exit: [], links: [] },
};

// Solid room: world px, y down. The slab runs along z. The stack stands on it. Hero walks on the slab and the stack.
export const SOLID_ROOM = {
  schema: 'hairline.room/1', id: 'demo_solid', view: 'solid', biome: 'B1', size: [100, 20, 440], tileSize: 1,
  boxes: [
    { id: 'slab', x: -50, y: 0, z: -220, w: 100, h: 20, d: 440, walk: true },
    { id: 'stack', x: -32, y: -78, z: -102, w: 64, h: 78, d: 64, walk: true },
  ],
  entities: [{ type: 'spawn', id: 'start', x: 0, y: 0, args: { px: [-18, -12, 90] } }],
  lights: [
    // The key lamp is high behind the stack, so shadows fall along the slab toward the camera.
    { x: 10, y: -170, z: -200, color: '#ffd08a', radius: 560, intensity: 1.25, shadow: false, id: 'key' },
    { x: 0, y: -40, z: -30, color: '#3fe0ff', radius: 110, intensity: 1.1, shadow: false, id: 'glow' },
  ],
  doors: [],
  graph: { enter: [], exit: [], links: [] },
};

// Ramps for the level art of the three views (B1 and SHARED colours, dark to light, 3 to 6 colours).
// The renderer stretches a ramp to 8 steps by picking. The first colour is the outline colour.
// copperLo and mid are the same metal in shade or seen through more fluid: darker (palette fog).
export const LOOK = Object.freeze({
  copper: ['#1a1220', '#6b3216', '#a2501f', '#d9772c', '#f2a24a', '#ffd08a'],
  copperLo: ['#1a1220', '#3a1d10', '#3a1d10', '#6b3216', '#a2501f'],
  gold: ['#6b3216', '#a2501f', '#d9772c', '#f2a24a', '#ffd08a', '#ffd08a'],
  steel: ['#1a1220', '#2a3238', '#4a555c', '#7d8a90', '#b6c2c6'],
  mid: ['#04080c', '#3a1d10', '#3a1d10', '#6b3216', '#a2501f'],
  panel: ['#04080c', '#08121a', '#0c1c26', '#12303a'],
  floor: ['#0c1c26', '#12303a', '#12303a', '#2a3238', '#4a555c', '#7d8a90'],
  cyan: ['#0b5a73', '#1596b8', '#3fe0ff', '#bff8ff'],
});

export const ROOMS = { demo_side: SIDE_ROOM, demo_plan: PLAN_ROOM, demo_solid: SOLID_ROOM };
export const ROOM_OF_VIEW = { side: 'demo_side', plan: 'demo_plan', solid: 'demo_solid' };
