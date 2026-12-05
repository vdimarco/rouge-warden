// Demo rooms for the three views. Plain data in hairline.room/1 form.
import { makeVolume, collapse } from './turn.js';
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
  schema: 'hairline.room/1', id: 'demo_side', view: 'side', biome: 'B1', size: [40, 17], tileSize: 16, name: 'BOND PAD',
  tiles: paint(40, 17, (set) => {
    rect(set, 0, 0, 1, 16, '#');            // left pillar
    rect(set, 38, 0, 39, 16, '#');          // right pillar
    rect(set, 0, 14, 39, 16, '#');          // floor
    rect(set, 2, 0, 37, 1, '#');            // round 10: the ceiling
    rect(set, 14, 13, 25, 13, '#');         // the round dais
    set(13, 13, '/'); set(26, 13, '\\');    // 45 degree ramps up to the dais
    rect(set, 5, 10, 9, 10, '=');           // copper platforms
    rect(set, 30, 10, 34, 10, '=');
    rect(set, 11, 10, 12, 10, '=');
    rect(set, 27, 10, 28, 10, '=');
    rect(set, 10, 7, 15, 7, '=');           // the top platform, left of the lamp: the beam is a clear shaft (anchor.jpg)
  }),
  legend: SIDE_LEGEND,
  entities: [{ type: 'spawn', id: 'start', x: 5, y: 14, args: {} }],
  lights: [
    // The stage lamp: a cone light. Round 6: one cone in three flat steps along its length (fall 1 and a hard
    // edge, so no step runs down the sides): the lightest under the lamp, the darkest ends on the stage. z -90 is
    // just in front of the wall and behind every other layer. It ends on the walk line of the stage (y 208),
    // where its warm pool lights the top face. views/side.js draws the lamp shade at the same place (LAMP).
    { kind: 'cone', x: 320, y: 64, dir: Math.PI / 2, cone: 0.76, length: 144, near: 6, z: -90, color: '#ffd08a', intensity: 1,
      steps: 3, fall: 1, edge: 200, ramp: ['#1f5a66', '#2b7b86', '#1596b8'], light: 0.6,
      pool: { color: '#ffd08a', radius: 64, depth: 6, intensity: 1.6 }, shadow: false, id: 'lamp' },
    // The light the stage throws back on its own front and on the deck near it. Soft and wide.
    { x: 320, y: 208, z: 0, color: '#ffd08a', radius: 190, intensity: 0.9, shadow: false, id: 'stage' },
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

// AUDIT A8: the side area is three rooms in a line, entered from the left. Back-wall hatches (views/common.js DOORS)
// join them. side_a and side_b have the pillars, the deck and copper platforms of demo_side. Round 8: each room has a
// lamp over a centre piece of its own (views/side.js SETS), and its platforms keep the beam clear; only BOND PAD has
// the stage drum, where the guardian waits.
const centreLamp = (color, poolY) => [
  { kind: 'cone', x: 320, y: 64, dir: Math.PI / 2, cone: 0.76, length: poolY - 64, near: 6, z: -90, color, intensity: 1,
    steps: 3, fall: 1, edge: 200, ramp: ['#1f5a66', '#2b7b86', '#1596b8'], light: 0.6,
    pool: { color, radius: 60, depth: 6, intensity: 1.4 }, shadow: false, id: 'lamp' },
  { x: 320, y: poolY, z: 0, color, radius: 160, intensity: 0.8, shadow: false, id: 'stage' },
];
const pillarLights = (amberA, amberB) => [
  { x: 20, y: 76, z: 0, color: '#3fe0ff', radius: 100, intensity: 1.1, shadow: false, id: 'winL' },
  { x: 620, y: 76, z: 0, color: '#3fe0ff', radius: 100, intensity: 1.1, shadow: false, id: 'winR' },
  { x: 36, y: 150, z: 0, color: '#ffd08a', radius: 120, intensity: 1.2, shadow: false, id: 'pilL' },
  { x: 604, y: 150, z: 0, color: '#ffd08a', radius: 120, intensity: 1.2, shadow: false, id: 'pilR' },
  { x: amberA, y: 150, z: 0, color: '#ffb23d', radius: 120, intensity: 0.8, flicker: { amp: 0.08, hz: 2.7 }, shadow: false, id: 'ambA' },
  { x: amberB, y: 110, z: 0, color: '#ffb23d', radius: 120, intensity: 0.8, flicker: { amp: 0.08, hz: 3.1 }, shadow: false, id: 'ambB' },
];
const sideShell = (set) => {
  rect(set, 0, 0, 1, 16, '#'); rect(set, 38, 0, 39, 16, '#'); rect(set, 0, 14, 39, 16, '#');
  rect(set, 2, 0, 37, 1, '#');            // round 10: a ceiling of tiles, after the traits of Cave Story
};

// The scribe line: the cut between two dies. Low and high platforms in a zigzag.
export const SIDE_A = {
  schema: 'hairline.room/1', id: 'side_a', view: 'side', biome: 'B1', size: [40, 17], tileSize: 16, name: 'SCRIBE LINE',
  tiles: paint(40, 17, (set) => {
    sideShell(set);
    rect(set, 5, 11, 9, 11, '='); rect(set, 12, 8, 16, 8, '='); rect(set, 24, 11, 28, 11, '='); rect(set, 30, 8, 34, 8, '=');
  }),
  legend: SIDE_LEGEND,
  entities: [{ type: 'spawn', id: 'start', x: 4, y: 14, args: {} }],
  lights: [...centreLamp('#bff8ff', 196), ...pillarLights(140, 500)],
  doors: [], graph: { enter: [], exit: [], links: [] },
};

// The test keys: probe pads in the scribe line. A probe station stands under the lamp. Three heights of platform.
export const SIDE_B = {
  schema: 'hairline.room/1', id: 'side_b', view: 'side', biome: 'B1', size: [40, 17], tileSize: 16, name: 'TEST KEYS',
  tiles: paint(40, 17, (set) => {
    sideShell(set);
    rect(set, 4, 10, 7, 10, '='); rect(set, 10, 7, 14, 7, '='); rect(set, 14, 10, 16, 10, '=');
    rect(set, 24, 10, 26, 10, '='); rect(set, 25, 7, 29, 7, '='); rect(set, 30, 10, 33, 10, '=');
    // Round 12: the shaft (game/quests.js ITEMS.capacitor). A wall hangs from row 3 to row 9 beside the right
    // pillar. The way between them is 32 px wide and open below. A jump and a hop reach 126 px, and the ledge at
    // its top is 160 px over the deck, so only the cling and the wall kick of the Gecko Pads climb it.
    rect(set, 35, 3, 35, 9, '#'); rect(set, 36, 4, 37, 4, '=');
  }),
  legend: SIDE_LEGEND,
  entities: [{ type: 'spawn', id: 'start', x: 4, y: 14, args: {} }],
  lights: [...centreLamp('#ffd08a', 206), ...pillarLights(150, 500)],
  doors: [], graph: { enter: [], exit: [], links: [] },
};

// Round 13: the Parallax Hall (content/turn.js). A block of 30 x 30 tiles seen from the front or the side, with a
// floor and three platforms. Each platform is out of reach from the floor. A climb needs both views:
//   front: the floor to the step (S);
//   right: the step lies under the high shelf (A), so the hero climbs it;
//   front: the shelf is near the gallery (G), with the hatch to the Bond Pad and the Arc Lens.
// The hero starts with the front view only. The Parallax Prism (game/quests.js) gives the right view.
const TURN_N = 30;
export const TURN_VOLUME = makeVolume(TURN_N, 17, [
  { x: [0, TURN_N - 1], y: [14, 16], z: [0, TURN_N - 1], c: '#' },   // the floor
  { x: [2, 5], y: [9, 9], z: [6, 9], c: '=' },                       // S: the step, 80 px over the floor
  { x: [23, 26], y: [4, 4], z: [6, 9], c: '=' },                     // A: the shelf, over the step in the right view
  { x: [15, 18], y: [4, 4], z: [22, 27], c: '=' },                   // G: the gallery, 4 tiles from the shelf in the front view
]);
export const SIDE_T = {
  schema: 'hairline.room/1', id: 'side_t', view: 'side', biome: 'B1', size: [TURN_N, 17], tileSize: 16, name: 'PARALLAX HALL',
  // The angle of the view now (0 to 3). The shell sets it before it builds the room (views/game.js turnView).
  angle: 0,
  turn: TURN_VOLUME,
  get tiles() { return collapse(TURN_VOLUME, this.angle); },
  legend: SIDE_LEGEND,
  entities: [{ type: 'spawn', id: 'start', x: 2, y: 14, args: {} }],
  lights: [
    { x: 240, y: 40, z: 0, color: '#bff8ff', radius: 220, intensity: 0.9, shadow: false, id: 'well' },
    { x: 40, y: 150, z: 0, color: '#ffd08a', radius: 120, intensity: 1, shadow: false, id: 'pilL' },
    { x: 440, y: 150, z: 0, color: '#ffd08a', radius: 120, intensity: 1, shadow: false, id: 'pilR' },
    { x: 240, y: 200, z: 0, color: '#ffb23d', radius: 160, intensity: 0.7, flicker: { amp: 0.06, hz: 2.2 }, shadow: false, id: 'ambA' },
  ],
  doors: [], graph: { enter: [], exit: [], links: [] },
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
    // Round 14: the sealed bay (PLAN_LENS). A ring of wall with floor inside. The hero cannot walk in, but the
    // lens frame lies past the wall, so its wiring can be kept from outside.
    rect(set, 20, 6, 25, 6, '#'); rect(set, 20, 11, 25, 11, '#'); rect(set, 20, 7, 20, 10, '#'); rect(set, 25, 7, 25, 10, '#');
  }),
  // Round 14 (content/lens.js): the signal wiring of the floor. A source on the left wall feeds a bus along row 21.
  // The bus stops 4 cells short of the turn down to the contact of port P2, so P2 has no power. The only wire that
  // turns lies in the sealed bay: every open wire runs east and west, so no picture of the open floor can make the
  // turn. The plain run by the bottom wall is spare wire, to mend the bus if a picture is laid over it.
  wires: paint(60, 34, (set) => {
    set(3, 21, 'S'); rect(set, 4, 21, 45, 21, '-');
    set(49, 25, 'P');
    rect(set, 21, 7, 23, 7, '-'); set(24, 7, '+'); rect(set, 24, 8, 24, 10, '|');     // the sealed bay: east, then south
    rect(set, 30, 25, 37, 25, '-');                                                   // a plain run
  }),
  legend: PLAN_LEGEND,
  entities: [{ type: 'spawn', id: 'start', x: 30, y: 17, args: {} }],
  lights: [
    // The plan room has no point light. Its light is the key light of views/plan.js (PLAN_KEY) and, since round 5,
    // flat light shapes on the floor (three floor tones, lamp wedges, the hero's pool). A lamp here would draw a
    // dithered pool on the floor.
  ],
  doors: [],
  graph: { enter: [], exit: [], links: [] },
};

// Solid room: world px, y down. The slab runs along z. The stack stands on it. Hero walks on the slab and the stack.
export const SOLID_ROOM = {
  schema: 'hairline.room/1', id: 'demo_solid', view: 'solid', biome: 'B1', size: [100, 20, 440], tileSize: 1, name: 'STACK DECK',
  boxes: [
    { id: 'slab', x: -50, y: 0, z: -220, w: 100, h: 20, d: 440, walk: true },
    { id: 'stack', x: -32, y: -78, z: -102, w: 64, h: 78, d: 64, walk: true },
  ],
  entities: [{ type: 'spawn', id: 'start', x: 0, y: 0, args: { px: [-18, -12, 90] } }],
  lights: [
    // Round 4: the solid room has no point light. A point light draws a round pool, which is wrong on a slab
    // seen at an angle. Its light is the key light of views/solid.js (SOLID_KEY) and two pool lights there.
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
  // Plan floor (round 4): the grey-violet of topdown.jpg with a darker violet for the tip of a key shadow and the
  // violet-black outline colour for its core. #2b2536 and #433c50 were added to B1 by the integrator (26 colours).
  floor: ['#1a1220', '#2b2536', '#433c50', '#6e5f52'],
  cyan: ['#0b5a73', '#1596b8', '#3fe0ff', '#bff8ff'],
  // Solid view slab (round 4): warm brass. B1 has no brass, so the lit tones are the two warm shell greys and
  // the pale copper, and the shade goes to the cool barrier greys (shadows shift to blue, ART_DIRECTION 3).
  // The integrator tried the B3 brass #8e8466 as the top: it is brighter than the dim halo ring of a channel, so the
  // ring no longer showed on the slab, and B1 has no free colour for it (26 is the limit).
  brass: ['#1a1220', '#2a3238', '#4a555c', '#6e5f52', '#c9b79a', '#ffd08a'],
  // The wells in the side of the slab: dark teal, lighter than the far background beams.
  well: ['#08121a', '#0c1c26', '#1a4350', '#1f5a66'],
  // Solid view deck (round 5): the top of the slab is the light olive-gold step. B1 and the shared set have no
  // olive, so that step is the warm shell mid #c9b79a. As 8 steps: 0 line, 1 and 2 #4a555c, 3 #6e5f52, 4 #c9b79a
  // (the deck), 5 and 6 #ffd08a (lips, lit edges), 7 #f2e6d0. A key shadow on the deck is #6e5f52 at its tip and
  // #4a555c in its core.
  deck: ['#3a1d10', '#4a555c', '#6e5f52', '#c9b79a', '#ffd08a', '#f2e6d0'],
  // Light that lies on the deck as a flat shape (the pool in front of the stack, the glossy streak): #ffd08a.
  // Its two shadow colours are the deck's, so a key shadow cuts through lit and unlit deck as one shape.
  deckLit: ['#3a1d10', '#4a555c', '#6e5f52', '#ffd08a', '#ffd08a', '#ffd08a'],
  // The deck beside a signal wire: one flat cyan step (round 6: #bff8ff; round 5 had the grey #b6c2c6, which did
  // not read as light from the wire). In a key shadow it is the deck's shadow grey in the core and teal at the tip.
  deckTint: ['#3a1d10', '#4a555c', '#2b7b86', '#bff8ff', '#bff8ff', '#bff8ff'],
  // The core of the glossy streak on the deck: #f2e6d0, with the deck's shadow colours (round 6).
  deckGloss: ['#3a1d10', '#4a555c', '#6e5f52', '#f2e6d0', '#f2e6d0', '#f2e6d0'],
  // The side of the slab (round 6): navy. As 8 steps: 0 #04080c, 1-2 #08121a, 3 #0c1c26, 4 #12303a (the long side),
  // 5-6 #1a4350 (the end that looks left), 7 #1f5a66.
  slabSide: ['#04080c', '#08121a', '#1a1220', '#2b2536', '#433c50', '#7d8a90'],
  // The plates and the cap of the stack (round 6): gold. As 8 steps: 0 line, 1-2 #a2501f, 3 #d9772c, 4 #f2a24a,
  // 5-6 #ffb23d (the top), 7 #ffd36b (rim, cap patch).
  stackGold: ['#1a1220', '#a2501f', '#d9772c', '#f2a24a', '#ffb23d', '#ffd36b'],
  // The teal sheet of the stack (round 6). As 8 steps: 0 #12303a, 1-2 #1a4350, 3 #1f5a66, 4 #2b7b86 (the sheet),
  // 5-6 #3fe0ff, 7 #bff8ff.
  tealSheet: ['#12303a', '#1a4350', '#1f5a66', '#2b7b86', '#3fe0ff', '#bff8ff'],
});

// Round 14: the lens puzzle of the plan room. bay: the top-left cell of the sealed bay's wiring. gap: where the
// bus needs that piece. The solved room (a save that has `progress.wired`) has the bay's piece laid on the gap.
export const PLAN_LENS = Object.freeze({ bay: Object.freeze({ x: 21, y: 7 }), gap: Object.freeze({ x: 46, y: 21 }) });

// Round 15 c (user: "build a second size room where the core must shrink"): the Gate Deck. Port P2 lands here in
// full play. A fence of steel plates runs across the deck, with a gate in its middle. A big loose core lies near the
// pad, and the slot at the foot of the gate takes only a small one: the hero lifts the core and carries it in close
// to the gate, so it shrinks. The fit opens the gate, and a hatch past it goes down to the Stack Deck (demo_solid).
export const SOLID_GATE = {
  schema: 'hairline.room/1', id: 'solid_gate', view: 'solid', biome: 'B1', size: [100, 20, 440], tileSize: 1, name: 'GATE DECK',
  boxes: [
    { id: 'slab', x: -50, y: 0, z: -220, w: 100, h: 20, d: 440, walk: true },
    { id: 'fence_w', x: -50, y: -20, z: -20, w: 36, h: 20, d: 12, walk: true },
    { id: 'fence_e', x: 14, y: -20, z: -20, w: 36, h: 20, d: 12, walk: true },
    { id: 'gate', x: -14, y: -20, z: -20, w: 28, h: 20, d: 12, walk: true },
  ],
  entities: [{ type: 'spawn', id: 'start', x: 0, y: 0, args: { px: [14, -12, 150] } }],
  lights: [],
  doors: [],
  graph: { enter: [], exit: [], links: [] },
};

export const ROOMS = { side_a: SIDE_A, side_b: SIDE_B, side_t: SIDE_T, demo_side: SIDE_ROOM, demo_plan: PLAN_ROOM, demo_solid: SOLID_ROOM, solid_gate: SOLID_GATE };
export const ROOM_OF_VIEW = { side: 'demo_side', plan: 'demo_plan', solid: 'demo_solid' };
// The side area in walking order (AUDIT A8). A new run starts in the first.
export const SIDE_AREA = Object.freeze(['side_a', 'side_b', 'side_t', 'demo_side']);

// Round 15: the core of the solid room (content/scale.js). Game px of the room's floor plane (views/game.js
// SOLID_PLANE: game x = world x + 50, game y = world z + 220). The stack's near face is at game y 182.
// The loose block lies near the arrival pad. The socket lies on the deck at the foot of the stack, where the
// stack's face stops the line of sight, so a block that touches the face sits on it.
export const SOLID_CORE = Object.freeze({
  block: Object.freeze({ x: 34, y: 396, s: 8 }),
  socket: Object.freeze({ x: 50, y: 196, min: 24, max: 32, tol: 6 }),
});

// The size puzzle of each solid room. kind 'stack': the fit wakes the stack (the core grows). kind 'gate': the fit
// opens the gate (the core shrinks). mark: the item in progress.items that keeps the room solved.
export const SOLID_CORES = Object.freeze({
  demo_solid: Object.freeze({ kind: 'stack', mark: 'sized_core', block: SOLID_CORE.block, socket: SOLID_CORE.socket }),
  // The gate's near face is at game y 212; the slot lies at its foot, in the middle of the gate.
  solid_gate: Object.freeze({ kind: 'gate', mark: 'gate_core',
    block: Object.freeze({ x: 30, y: 316, s: 40 }),
    socket: Object.freeze({ x: 50, y: 217, min: 7, max: 14, tol: 4 }) }),
});
// Floor hatches between the two solid rooms (game px of the floor plane). A hatch leads to the hatch with the same
// id in the other room. The Gate Deck's hatch lies past the gate.
export const SOLID_HATCHES = Object.freeze({
  solid_gate: Object.freeze([Object.freeze({ id: 'H1', x: 50, y: 60, to: 'demo_solid' })]),
  demo_solid: Object.freeze([Object.freeze({ id: 'H1', x: 70, y: 410, to: 'solid_gate' })]),
});
