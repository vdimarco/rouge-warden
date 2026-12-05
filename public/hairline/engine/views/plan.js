// Plan view (tier B). Top down room in B1: a brick copper frame of bevelled tiles with cyan lamps, a grey-violet
// floor with thin copper traces.
// Look targets: games/hairline/refs/locked/topdown.jpg (form) and topdown_mood.jpg (light).
// Light (round 6). The floor is calm: one base tone, and every light step on it is a flat shape drawn once.
//   1. the floor (PLAN_LOOK.floor) and one lit zone in the middle that is one step lighter (floorLit);
//   2. the wall shadows: flat shapes in the dark floor step (shade), one for the frame and one for each bay and
//      for the block. They are polygons, so a diagonal edge moves 1 px at a time, and they all have one colour,
//      so where two meet they are one shape. A wall top throws PLAN_SHADOW px to the left and as far down;
//   3. a warm pool of one step under the hero (radius 30 px), in a floor tone that is tinted warm. It moves
//      with the hero;
//   4. a teal wedge on the floor in front of each of the 8 wall lamps, drawn after the shadows, 16 px long,
//      with a dithered last row;
//   5. a 2 px bar of visor light on the floor ahead of the hero (PLAN_GLOW);
//   6. one warm key light from the upper right (frame.key). Only things that move cast with it: the hero (one
//      occluder at its feet), and what the shell adds (ports, caches, enemies). Its march is 1 px a sample, so
//      these shadows have 1 px diagonal steps too. The frame, the bays and the block have the noshadow mask:
//      their shadows are the shapes of item 2.
// The hero is a three-quarter figure that stands on the floor (anim/tq.js). Its origin is at its feet.
// The room art is built once (buildStatic). A frame adds only the hero, its pool, its visor bar, the particles
// and the shell extras.
// Source for the painted floor light: the hand-painted light and shadow shapes of top-down pixel games (one
// shadow shape per wall, a lighter field in the middle, hard edges). No single talk or paper was adapted.

import { parseRoom, createTileWorld, createPlanController, createParticles, TILE } from '../phys/index.js';
import { loadBuiltinRig, createAnimator } from '../anim/index.js';
import { ROOMS, LOOK } from '../content/index.js';
import { mergeRects } from './common.js';
import { shownSides, liveEnds } from '../content/lens.js';

const T = 8;
const W = 480;
export const WALL_H = 24;                       // px: the height of the frame top, the bays and the block
const LEDGE = 4;                         // px: the inner ledge of the frame, a lower step along the floor edge
const LEDGE_H = 12;                      // px: its height. It is in shade on the top and right walls.
const B = (i) => i * 32 + 16;            // ramp entry (0..7) to the step field
// The hero neither casts nor takes the key shadow through its own pixels (noshadow): it is a figure that stands
// up from the floor, and a screen pixel of its head is not over the floor it would shade. Its shadow comes
// from one occluder at its feet (heroOcc), so the shadow starts at the feet and lies on the floor.
const HERO_MASK = Object.freeze(['outline', 'noglow', 'noshadow']);
const HERO_FLAT = Object.freeze(['noglow', 'noshadow']);
const WALL_MASK = Object.freeze(['outline', 'noshadow']);
const HERO_H = 16;                       // px: the height its pixels report to the light pass
// The key light. dir is the way the light travels on the screen (y down): to the lower left.
// maxLength 16 keeps the march at 1 px a sample on High (16 samples) and Medium (12), so a shadow edge moves
// 1 px at a time. Low (8 samples) walks 2 px. length 1.1: the hero's 15 px caster throws 10 px left and 10 px
// down. steps 1: a shadow is one ramp colour darker. intensity 0.598 gives a flat surface the same light as
// the round 5 key (0.75 at length 1.8).
export const PLAN_KEY = Object.freeze({ dir: 0.75 * Math.PI, length: 1.1, maxLength: 16, steps: 1, tip: 0, bias: 1, color: '#ffd08a', intensity: 0.598 });
export const PLAN_SHADOW = 24;           // px: a wall top throws its painted shadow this far left and this far down
const CYAN = '#3fe0ff';

// Floor ramps. Every floor shape uses ramp entry 3, and the entry below it is the key shadow of that shape.
// Stretched to 8 steps by the renderer: floor 1a 2b 2b 43 43 43 43 52, floorLit 1a 2b 2b 52 52 52 52 6e,
// pool 1a 2b 2b 62 62 62 62 62. So a key shadow is the dark violet #2b2536 on all three, which is also the
// colour of the painted wall shadows (shade, one colour: a key shadow inside it changes nothing).
// Round 6 added two colours to B1 (28): #524a60, the lit floor, and #62504f, the warm floor under the hero.
export const PLAN_LOOK = Object.freeze({
  floor: ['#1a1220', '#2b2536', '#433c50', '#433c50', '#524a60'],
  floorLit: ['#1a1220', '#2b2536', '#524a60', '#524a60', '#6e5f52'],
  shade: ['#2b2536', '#2b2536', '#2b2536'],
  pool: ['#1a1220', '#2b2536', '#62504f', '#62504f', '#62504f'],
  // Lamp light on the floor: one flat teal, a step lighter than the lit floor next to it.
  wedge: ['#2b7b86', '#2b7b86', '#2b7b86'],
  // The visor light on the floor ahead of the hero.
  glow: ['#2b7b86', '#2b7b86', '#2b7b86'],
  // A trace that lies in a painted wall shadow.
  traceShade: ['#3a1d10', '#3a1d10', '#3a1d10'],
  // Round 5 names, kept for the descent, which still draws the round 5 floor (see API.md, round 6 plan view).
  floorOut: ['#2b2536', '#2b2536', '#2b2536', '#433c50', '#4a555c'],
  floorMid: ['#1a1220', '#2b2536', '#433c50', '#4a555c', '#6e5f52'],
  floorCen: ['#1a1220', '#2b2536', '#4a555c', '#6e5f52', '#6e5f52'],
});
const F_BASE = 3;
// The floor is the octagon 24..456 by 24..248 with 56 px chamfers. Zones as [x0, y0, x1, y1, chamfer], in px:
// `mid` is the whole floor (the base tone), `cen` is the lit zone, one step lighter.
export const PLAN_ZONES = Object.freeze({ mid: [24, 24, 456, 248, 56], cen: [72, 60, 408, 212, 40] });
export const PLAN_POOL = Object.freeze({ radius: 30 });             // px
// The lamp wedge: half width at the wall, half width at the far end, length (the last px row is dithered).
export const PLAN_WEDGE = Object.freeze({ near: 9, far: 13, len: 16 });
// The frame tiles as [x0, y0, w, h, kind]. Every third tile is a wide one (52 px between two of 25 px).
// kind: '#' raised, 'o' raised with a bolt, '=' recessed panel, 'W' wide with two bolts, 'L' wide with a lamp,
// 'c' corner block.
const ROW_TOP = '=W#oL==Lo#W=', ROW_BOTTOM = '=L#oW==Wo#L=', COL = 'oW==Wo';
export const PLAN_TILES = Object.freeze((() => {
  const out = [];
  for (const [y0, row] of [[2, ROW_TOP], [252, ROW_BOTTOM]]) for (let g = 0; g < 4; g++) {
    const x0 = 25 + 108 * g;
    out.push([x0, y0, 25, 16, row[g * 3]], [x0 + 27, y0, 52, 16, row[g * 3 + 1]], [x0 + 81, y0, 25, 16, row[g * 3 + 2]]);
  }
  for (const x0 of [2, 462]) for (let g = 0; g < 2; g++) {
    const y0 = 25 + 112 * g;
    out.push([x0, y0, 16, 26, COL[g * 3]], [x0, y0 + 28, 16, 54, COL[g * 3 + 1]], [x0, y0 + 84, 16, 26, COL[g * 3 + 2]]);
  }
  for (const [x0, y0] of [[2, 2], [458, 2], [2, 248], [458, 248]]) out.push([x0, y0, 20, 20, 'c']);
  return out.map((t) => Object.freeze(t));
})());

// The 8 wall lamps: the lamp, the point of the floor edge in front of it (fx, fy), the unit vector into the
// room, and the turn of the slit. The two lamps of the top wall are on the wide tiles at x 186 and 294 and the
// slit of the top-left chamfer is 7 px down its tile, so the HUD panel (0..146 by 0..26 px) covers no lamp.
const DG = Math.SQRT1_2;
const CORNERS = [[24, 24, 1, 1], [456, 24, -1, 1], [24, 248, 1, -1], [456, 248, -1, -1]];
export const PLAN_LAMPS = Object.freeze((() => {
  const out = [];
  for (const t of PLAN_TILES) if (t[4] === 'L') { const top = t[1] < 100, x = t[0] + t[2] / 2; out.push({ x, y: t[1] + 8, fx: x, fy: top ? 24 : 248, nx: 0, ny: top ? 1 : -1, rot: 0 }); }
  for (const [cx, cy, sx, sy] of CORNERS) {
    const d = sx > 0 && sy > 0 ? 5 : 0;                 // the top-left slit: down the chamfer
    out.push({ x: cx + sx * 15 - d, y: cy + sy * 15 + d, fx: cx + sx * 28 - d, fy: cy + sy * 28 + d, nx: sx * DG, ny: sy * DG, rot: sx * sy > 0 ? -Math.PI / 4 : Math.PI / 4 });
  }
  return out.map((l) => Object.freeze(l));
})());

// Copper traces on the floor, in px. Each is a polyline with 0, 45 or 90 degree runs, as in the reference.
export const PLAN_TRACES = [
  [[30, 100], [86, 100], [108, 78], [150, 78]], [[216, 78], [300, 78]], [[300, 78], [300, 60], [216, 60]], [[330, 78], [420, 78], [442, 100], [452, 100]],
  [[330, 96], [330, 120], [300, 120]], [[40, 200], [120, 200], [130, 190], [200, 190], [214, 176]],
  [[190, 176], [190, 208]], [[240, 150], [180, 150], [166, 164]], [[200, 196], [330, 196], [336, 190], [440, 190]],
  [[230, 210], [230, 232], [140, 232]], [[270, 210], [270, 232], [300, 232]], [[300, 210], [300, 222]],
  [[360, 210], [360, 232]], [[40, 166], [110, 166], [120, 156]], [[400, 150], [452, 150]],
  [[60, 48], [60, 70], [150, 70]], [[250, 36], [250, 50]], [[396, 44], [396, 62], [430, 62]],
];

const inOct = (x, y, o) => x >= o[0] && x < o[2] && y >= o[1] && y < o[3]
  && (x - o[0]) + (y - o[1]) >= o[4] && (o[2] - x) + (y - o[1]) >= o[4] && (x - o[0]) + (o[3] - y) >= o[4] && (o[2] - x) + (o[3] - y) >= o[4];
// Which floor zone a px is in: 0 = not on the floor, 1 = the floor, 2 = the lit zone. Pure.
export function planZone(x, y) { return inOct(x, y, PLAN_ZONES.cen) ? 2 : (inOct(x, y, PLAN_ZONES.mid) ? 1 : 0); }

// Is the point inside the polygon [x0, y0, x1, y1, ...]? Even-odd rule. Pure.
function inPoly(x, y, p) {
  let on = false;
  for (let i = 0, j = p.length - 2; i < p.length; j = i, i += 2) {
    if ((p[i + 1] > y) !== (p[j + 1] > y) && x < (p[j] - p[i]) * (y - p[i + 1]) / (p[j + 1] - p[i + 1]) + p[i]) on = !on;
  }
  return on;
}

// The painted wall shadows of a room, as polygons in px ([x0, y0, x1, y1, ...], 6 or 8 points). Pure.
// The frame: the top wall, the top-right chamfer and the right wall, swept PLAN_SHADOW px left and down. The
// other two chamfers run along the light and throw nothing. A bay or the block (a wall rectangle 32 px wide)
// is swept the same way, which gives a hexagon.
export function planShadows(room) {
  const L = PLAN_SHADOW, out = [];
  out.push([80, 24, 400, 24, 456, 80, 456, 192, 456 - L, 192 + L, 456 - L, 80 + L, 400 - L, 24 + L, 80 - L, 24 + L]);
  const rects = mergeRects(room.w, room.h, (x, y) => room.tiles[y * room.w + x] === TILE.SOLID);
  for (const r of rects) {
    let ph = r.h * T;
    if (ph === 48) ph = 24;                              // a bay on the bottom wall is merged with the wall under it
    if (r.w * T !== 32 || ph > 32 || ph < 24) continue;  // not a bay: a step of a chamfer
    const x0 = r.x * T, y0 = r.y * T, x1 = x0 + 32, y1 = y0 + ph;
    out.push([x0, y0, x1, y0, x1, y1, x1 - L, y1 + L, x0 - L, y1 + L, x0 - L, y0 + L]);
  }
  return out;
}

// The visor bar as a polygon for each facing (points relative to the feet): 8 px long, 2 px thick, across the
// way the hero looks. It lies past the figure on the screen, so it also shows when the hero looks away.
const GLOW_AT = [[17, -3], [14, 9], [0, 6], [-14, 9], [-17, -3], [-16, -29], [0, -35], [16, -29]];
export const PLAN_GLOW = Object.freeze(GLOW_AT.map(([cx, cy], f) => {
  const a = f * Math.PI / 4, c = Math.round(Math.cos(a)), s = Math.round(Math.sin(a));
  if (c && s) {                                         // a diagonal: a 2 px stair across the facing
    const tx = -s, ty = c;                              // along the bar
    return Object.freeze({ x: cx, y: cy, pts: Object.freeze([-tx * 3 - c, -ty * 3 - s, tx * 3 - c, ty * 3 - s, tx * 3 + c, ty * 3 + s, -tx * 3 + c, -ty * 3 + s]) });
  }
  const hw = c ? 1 : 4, hh = c ? 4 : 1;
  return Object.freeze({ x: cx, y: cy, pts: Object.freeze([-hw, -hh, hw, -hh, hw, hh, -hw, hh]) });
}));

// ---------------------------------------------------------------- round 14: the lens (content/lens.js)
// The signal wiring on the floor: a 2 px line from the middle of a cell to each side it shows (content/lens.js
// shownSides: a cross shows its joined sides, so a turn reads as a turn). A dead wire is dark steel. A live one is
// cyan and glows. A source is a steel block with a cyan core.
// Round 16 (user: "How do I lay wire? It's not clear"): a port contact is a steel socket on the port pad, with a
// short lead on each side: dark while it has no power, cyan when it has. Each open end of the live wiring has a
// bright cap and a small arrow that points on, into the gap. Pure: pushes shapes to out.
const WIRE_DEAD = ['#1a1220', '#4a555c', '#7d8a90', '#b6c2c6'];
const WIRE_LIVE = ['#0b5a73', '#1596b8', '#3fe0ff', '#bff8ff'];
const WIRE_CAP = ['#1596b8', '#3fe0ff', '#bff8ff', '#bff8ff'];
const WIRE_SIDE = [[1, 0], [0, 1], [-1, 0], [0, -1]];
// An arrow of 3 px that points along side d, as poly points round its middle.
const ARROW = [[-1, -2, 1, 0, -1, 2], [-2, -1, 0, 1, 2, -1], [1, -2, -1, 0, 1, 2], [-2, 1, 0, -1, 2, 1]];
export function wireShapes(wires, live, out, hasSide) {
  const FL = { height: 1, normalMode: 'flat', mask: 'noshadow' };
  for (let y = 0; y < wires.h; y++) for (let x = 0; x < wires.w; x++) {
    const i = y * wires.w + x, c = wires.c[i];
    if (c === '.') continue;
    const on = !!live[i], cx = x * T + 4, cy = y * T + 4;
    if (c === 'S') {
      out.push({ type: 'rbox', x: cx, y: cy, w: 8, h: 8, r: 1, ramp: LOOK.steel, step: B(3), z: -38, ...FL });
      out.push({ type: 'rbox', x: cx, y: cy, w: 4, h: 4, r: 0, ramp: WIRE_LIVE, step: B(6), z: -37, ...FL, emissive: { color: CYAN, k: 0.9 } });
      continue;
    }
    if (c === 'P') {
      // On the port pad (z -30 to -27), so it shows: leads, a steel socket, a core.
      const P = { height: 3, normalMode: 'flat', mask: 'noshadow' }, ramp = on ? WIRE_LIVE : WIRE_DEAD;
      for (let d = 0; d < 4; d++) {
        const [dx, dy] = WIRE_SIDE[d];
        const r = { type: 'rbox', x: cx + dx * 6, y: cy + dy * 6, w: dx ? 5 : 2, h: dy ? 5 : 2, r: 0, ramp, step: B(5), z: -26, ...P };
        if (on) r.emissive = { color: CYAN, k: 0.55 };
        out.push(r);
      }
      out.push({ type: 'rbox', x: cx, y: cy, w: 10, h: 10, r: 1, ramp: LOOK.steel, step: B(3), z: -26, ...P });
      out.push({ type: 'rbox', x: cx, y: cy, w: 4, h: 4, r: 0, ramp, step: B(on ? 6 : 2), z: -25, ...P, ...(on ? { emissive: { color: CYAN, k: 0.9 } } : {}) });
      continue;
    }
    const ramp = on ? WIRE_LIVE : WIRE_DEAD, step = B(5), m = shownSides(wires, x, y);
    for (let d = 0; d < 4; d++) {
      if (!((m >> d) & 1)) continue;
      const [dx, dy] = WIRE_SIDE[d];
      const r = { type: 'rbox', x: cx + dx * 2, y: cy + dy * 2, w: dx ? 6 : 2, h: dy ? 6 : 2, r: 0, ramp, step, z: -38, ...FL };
      if (on) r.emissive = { color: CYAN, k: 0.55 };
      out.push(r);
    }
    if (c === '+') out.push({ type: 'rbox', x: cx, y: cy, w: 4, h: 4, r: 0, ramp, step: B(6), z: -37, ...FL });
  }
  // The open ends of the live wiring: a cap on the end, an arrow one cell on.
  for (const e of liveEnds(wires, live)) {
    const [dx, dy] = WIRE_SIDE[e.d], cx = e.x * T + 4, cy = e.y * T + 4;
    out.push({ type: 'rbox', x: cx + dx * 4, y: cy + dy * 4, w: dx ? 2 : 4, h: dy ? 2 : 4, r: 0, ramp: WIRE_CAP, step: B(7), z: -36, ...FL, emissive: { color: CYAN, k: 1 } });
    out.push({ type: 'poly', x: cx + dx * 9, y: cy + dy * 9, pts: ARROW[e.d], ramp: WIRE_CAP, step: B(6), z: -36, ...FL, emissive: { color: CYAN, k: 0.8 } });
  }
  return out;
}

// The lens frame on the floor: four corner brackets round the frame (fx, fy in cells), 2 px cyan with a dark edge,
// drawn over the hero so its sprite never hides them (round 16: 8 px arms; round 14 had 6 px arms of 1 px under the
// hero). With a picture held, its wiring shows inside the frame in faint cyan, where it would be laid. flash (0 to
// 1): the shutter, a pale fill for the first two ticks. Pure: pushes shapes to out.
const LENS_GHOST = ['#0b5a73', '#0b5a73', '#1596b8', '#1596b8'];
const LENS_EDGE = ['#0b0d14', '#0b0d14', '#0b0d14'];
export const LENS_Z = 1500;
export function lensShapes(fx, fy, n, pic, flash, tick, out, hasSide) {
  const x0 = fx * T, y0 = fy * T, S = n * T, L = 8, W = 2;
  const F = { normalMode: 'flat', mask: 'noshadow', height: 2, z: LENS_Z };
  const k = 0.6 + 0.3 * (((tick >> 3) & 1) ? 1 : 0);
  const bar = (x, y, w, h) => {
    out.push({ type: 'rbox', x: x + w / 2, y: y + h / 2, w: w + 2, h: h + 2, r: 0, ramp: LENS_EDGE, palette: '#0b0d14', ...F, z: LENS_Z - 1, mask: 'noglow' });
    out.push({ type: 'rbox', x: x + w / 2, y: y + h / 2, w, h, r: 0, ramp: WIRE_LIVE, step: B(6), ...F, emissive: { color: CYAN, k } });
  };
  for (const [cx, sx] of [[x0, 1], [x0 + S, -1]]) for (const [cy, sy] of [[y0, 1], [y0 + S, -1]]) {
    bar(sx > 0 ? cx : cx - L, sy > 0 ? cy : cy - W, L, W);
    bar(sx > 0 ? cx : cx - W, sy > 0 ? cy + W : cy - L, W, L - W);
  }
  if (pic) {
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
      const c = pic[y * n + x];
      if (c === '.') continue;
      const cx = x0 + x * T + 4, cy = y0 + y * T + 4;
      for (let d = 0; d < 4; d++) {
        if (!hasSide(c, d)) continue;
        const [dx, dy] = WIRE_SIDE[d];
        out.push({ type: 'rbox', x: cx + dx * 2, y: cy + dy * 2, w: dx ? 6 : 2, h: dy ? 6 : 2, r: 0, ramp: LENS_GHOST, step: B(5), ...F, z: 39 });
      }
    }
  }
  if (flash > 0.5) out.push({ type: 'rbox', x: x0 + S / 2, y: y0 + S / 2, w: S - 2, h: S - 2, r: 0, ramp: ['#bff8ff', '#bff8ff', '#bff8ff'], step: B(4), ...F, z: 41, emissive: { color: '#bff8ff', k: flash } });
  return out;
}

export function createPlanView() {
  let ctx = null, room = null, world = null, ctrl = null, anim = null, parts = null;
  let own = null, driven = false;        // as views/side.js: the shell's game may own the hero (setDriver)
  let tick = 0, curClip = '';
  const camera = { x: 0, y: 1, zoom: 1, view: 'plan', shake: { x: 0, y: 0 }, target: { x: 0, y: 0 } };
  const view = { id: 'plan', camera };
  const partRecs = [];
  let stFloor = [], stWalls = [], shadows = [], stWires = [];
  const dyn = [], lights = [];
  // The hero's shadow caster: a low disc under its feet, 12 px across. The key light sweeps it 10 px to the left
  // and 10 px down, so the shadow is a round-ended bar about the size of the body. The feet hide the disc itself.
  const heroOcc = { type: 'circle', x: 0, y: 0, w: 12, h: 12, height: 15 };
  const occluders = [heroOcc];
  // The warm pool under the hero: one flat disc on the floor, over the wall shadows and under the traces. The
  // hero's key shadow falls on it in the dark floor step. Reused every frame.
  const pool = { type: 'circle', x: 0, y: 0, w: PLAN_POOL.radius * 2, ramp: PLAN_LOOK.pool, step: B(F_BASE), normalMode: 'flat', z: -55, height: 0, id: 'pool' };
  // The visor light on the floor ahead of the hero. One record; a facing swaps its point list.
  const glow = { type: 'poly', x: 0, y: 0, pts: PLAN_GLOW[0].pts, ramp: PLAN_LOOK.glow, step: B(F_BASE), normalMode: 'flat', z: -50, height: 0, mask: 'noshadow', id: 'visorGlow' };
  const org = { x: 0, y: 0 };
  const heroOpts = { facing: 0, zBase: 100, biome: 'B1' };
  const heroShapes = [], heroLights = [];
  const frame = {
    camera: { x: 0, y: 1, zoom: 1, view: 'plan' }, time: 0, dt: 1 / 60, palette: 'B1',
    ambient: [0.56, 0.54, 0.6], lights, occluders, key: PLAN_KEY, clear: '#08121a',
  };

  function setup() {
    tick = 0; curClip = '';
    room = parseRoom(ROOMS.demo_plan);
    world = createTileWorld(room, { outside: { left: 'solid', right: 'solid', top: 'solid', bottom: 'solid' } });
    ctrl = own = createPlanController({}); driven = false;
    anim = createAnimator(loadBuiltinRig('hero_top'));
    parts = createParticles(512, 11);
    buildStatic();
    const sp = room.entities.find((e) => e.type === 'spawn');
    ctrl.spawn(sp.x * T + T / 2, sp.y * T + T / 2);
  }

  function chooseClip() {
    const s = ctrl.state;
    const want = view.clip || (s.rolling ? 'roll' : (Math.hypot(s.vx, s.vy) > 12 ? 'walk' : 'idle'));
    if (want !== curClip) { anim.play(want, { blend: 0.06 }); curClip = want; }
  }
  // As views/side.js: the shell's game gives its plan controller, and a clip id for a combat pose.
  view.clip = '';
  view.flash = false; view.shakeX = 0; view.shakeY = 0;
  view.setDriver = (c) => { if (c) { ctrl = c; driven = true; } else { ctrl = own; driven = false; } view.clip = ''; curClip = ''; };

  view.init = (c) => { ctx = c; setup(); };
  // No room SDF: it fed the point light shadows and the ambient occlusion, which drew ragged dark blobs along
  // the walls. The key light reads heights from the G-buffer and needs none.
  view.enter = () => { ctx.renderer.setRoomSDF(null); curClip = ''; chooseClip(); };
  view.exit = () => {};
  view.world = null;

  view.update = (dt) => {
    tick++;
    if (!driven) ctrl.step(ctx.core.input, world, dt);
    const s = ctrl.state;
    anim.setFacing(s.facing8);
    chooseClip();
    anim.setOrigin(s.x, -s.y);
    anim.update(dt);
    const rng = ctx.core.rng;
    if (tick % 6 === 0) {
      parts.emit({ n: 1, x: 30 + rng.float() * 420, y: 30 + rng.float() * 210, vx: (rng.float() - 0.5) * 4, vy: (rng.float() - 0.5) * 4, life: [1.5, 3], size: 1, color: CYAN, z: -20, emissive: { color: CYAN, k: 0.7 } });
    }
    parts.step(dt, null);
  };

  // ------------------------------------------------------------------ static art

  function rect(out, x0, y0, w, h, ramp, base, z, extra) {
    const r = { type: 'rbox', x: x0 + w / 2, y: y0 + h / 2, w, h, r: 0, ramp, step: B(base), normalMode: 'flat', z };
    if (extra) Object.assign(r, extra);
    out.push(r);
    return r;
  }
  const isSolid = (tx, ty) => tx < 0 || ty < 0 || tx >= room.w || ty >= room.h || room.tiles[ty * room.w + tx] === TILE.SOLID;
  const inShadow = (x, y) => { for (let i = 0; i < shadows.length; i++) if (inPoly(x, y, shadows[i])) return true; return false; };

  // A polygon from points in room px. The renderer puts a shape's centre on a whole px or on a half px by the
  // parity of its size, and the size of a polygon is twice its largest point distance. So the centre is picked
  // to agree with that rule, and every corner lands where the list says.
  function polyAt(out, abs, ramp, base, z, extra) {
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (let i = 0; i < abs.length; i += 2) { x0 = Math.min(x0, abs[i]); x1 = Math.max(x1, abs[i]); y0 = Math.min(y0, abs[i + 1]); y1 = Math.max(y1, abs[i + 1]); }
    let cx = Math.floor((x0 + x1) / 2), cy = Math.floor((y0 + y1) / 2);
    for (const half of [0, 0.5, 1, 1.5]) {
      const ax = Math.floor((x0 + x1) / 2) + half, ay = Math.floor((y0 + y1) / 2) + half;
      let m = 1;
      for (let i = 0; i < abs.length; i += 2) m = Math.max(m, Math.hypot(abs[i] - ax, abs[i + 1] - ay));
      if ((Math.floor(m * 2 + 0.5) % 2 === 1) === (half % 1 !== 0)) { cx = ax; cy = ay; break; }
    }
    const pts = [];
    for (let i = 0; i < abs.length; i += 2) pts.push(abs[i] - cx, abs[i + 1] - cy);
    const r = { type: 'poly', x: cx, y: cy, pts, ramp, step: B(base), normalMode: 'flat', z, height: 0 };
    if (extra) Object.assign(r, extra);
    out.push(r);
    return r;
  }
  const octPts = ([x0, y0, x1, y1, c]) => [x0 + c, y0, x1 - c, y0, x1, y0 + c, x1, y1 - c, x1 - c, y1, x0 + c, y1, x0, y1 - c, x0, y0 + c];

  function buildFloor(out) {
    const FL = { height: 0 };
    // 1. The floor and the lit zone, one step lighter.
    rect(out, -2, -2, W + 4, 276, PLAN_LOOK.floor, F_BASE, -60, FL);
    polyAt(out, octPts(PLAN_ZONES.cen), PLAN_LOOK.floorLit, F_BASE, -59, { id: 'lit' });
    // Plate seams: one line each, one tone darker than the floor it crosses. Under the wall shadows.
    const seam = (x0, y0, dx, dy, len) => {
      for (let i = 0, start = 0; i <= len; i++) {
        const zn = i < len ? planZone(x0 + dx * i, y0 + dy * i) : -1;
        const z0 = planZone(x0 + dx * start, y0 + dy * start);
        if (zn === z0) continue;
        if (z0 > 0) rect(out, x0 + dx * start, y0 + dy * start, dx ? i - start : 1, dy ? i - start : 1, PLAN_LOOK.floor, z0 === 2 ? F_BASE : 1, -58, FL);
        start = i;
      }
    };
    for (const x of [96, 192, 288, 384]) seam(x, 24, 0, 1, 224);
    seam(24, 136, 1, 0, 432);
    // Floor rivets at the plate corners.
    for (const x of [96, 192, 288, 384]) for (const y of [40, 130, 143, 232]) {
      for (const dx of [-5, 6]) rect(out, x + dx, y, 2, 2, PLAN_LOOK.floor, 1, -57, FL);
    }
    // 2. The wall shadows: one colour, so they are one shape where they meet.
    for (const p of shadows) polyAt(out, p, PLAN_LOOK.shade, F_BASE, -56, { id: 'shade' });
    // Dust: 1 px specks, one tone lighter than the floor under them, and a few teal ones (topdown.jpg).
    let seed = 0x2f6e2b1;
    const rnd = () => { seed = (Math.imul(seed, 1103515245) + 12345) & 0x7fffffff; return seed / 0x7fffffff; };
    for (let n = 0; n < 40;) {
      const x = 28 + Math.floor(rnd() * 424), y = 28 + Math.floor(rnd() * 216);
      if (isSolid(x >> 3, y >> 3) || isSolid((x + 4) >> 3, y >> 3) || isSolid((x - 4) >> 3, y >> 3) || isSolid(x >> 3, (y + 4) >> 3) || isSolid(x >> 3, (y - 4) >> 3)) continue;
      if (n % 5 === 4) rect(out, x, y, 1, 1, PLAN_LOOK.wedge, F_BASE, -53, FL);
      else if (inShadow(x + 0.5, y + 0.5)) rect(out, x, y, 1, 1, PLAN_LOOK.floor, F_BASE, -53, FL);
      else rect(out, x, y, 1, 1, planZone(x, y) === 2 ? PLAN_LOOK.floorLit : PLAN_LOOK.floor, 7, -53, FL);
      n++;
    }
    // 4. Lamp light, drawn after the shadows: a flat teal wedge in front of each lamp. Its last px row is
    // dithered (every second px). noshadow: the hero's shadow does not cut it.
    const WG = { height: 0, mask: 'noshadow' };
    const K = PLAN_WEDGE;
    for (const l of PLAN_LAMPS) {
      const tx = -l.ny, ty = l.nx;                 // along the wall
      const diag = l.nx !== 0 && l.ny !== 0;
      // The body ends between two px rows: 15 rows straight out, 21 diagonal rows (15.2 px) on a chamfer.
      const U = diag ? 21.5 * DG : K.len - 1, row = diag ? DG : 1;
      const at = (u, v) => [l.fx + l.nx * u + tx * v, l.fy + l.ny * u + ty * v];
      polyAt(out, [...at(0, -K.near), ...at(0, K.near), ...at(U, K.far), ...at(U, -K.far)], PLAN_LOOK.wedge, F_BASE, -52, { ...WG, id: 'wedge' });
      const R = K.len + K.far;
      for (let py = Math.floor(l.fy - R); py <= l.fy + R; py++) for (let px = Math.floor(l.fx - R); px <= l.fx + R; px++) {
        const dx = px + 0.5 - l.fx, dy = py + 0.5 - l.fy;
        const u = dx * l.nx + dy * l.ny, v = dx * tx + dy * ty;
        if (u <= U || u >= U + row + 1e-6 || Math.abs(v) > K.far) continue;
        if ((diag ? px : px + py) & 1) continue;
        rect(out, px, py, 1, 1, PLAN_LOOK.wedge, F_BASE, -52, { ...WG, id: 'wedgeDither' });
      }
    }
    // Traces: a 2 px line of dark red copper. Small 4 px pads at the ends. About one run in five has a 1 px glint.
    // The part of a trace that lies in a wall shadow is one copper darker.
    const TR = { height: 1 };
    let run = 0;
    for (const pl of PLAN_TRACES) {
      for (let i = 0; i < pl.length - 1; i++) {
        const [x0, y0] = pl[i], [x1, y1] = pl[i + 1];
        const dx = x1 - x0, dy = y1 - y0;
        const len = Math.hypot(dx, dy);
        const ang = Math.atan2(dy, dx);
        const n = Math.max(1, Math.round(len)), ux = dx / n, uy = dy / n;
        let dark = 0;
        for (let k = 0, start = 0; k <= n; k++) {
          const sh = k < n ? inShadow(x0 + ux * (k + 0.5), y0 + uy * (k + 0.5)) : null;
          const s0 = inShadow(x0 + ux * (start + 0.5), y0 + uy * (start + 0.5));
          if (sh === s0) continue;
          const ax = x0 + ux * start, ay = y0 + uy * start, bx = x0 + ux * k, by = y0 + uy * k;
          out.push({ type: 'capsule', x: (ax + bx) / 2, y: (ay + by) / 2, w: Math.hypot(bx - ax, by - ay) + 2, h: 2, rot: ang, ramp: s0 ? PLAN_LOOK.traceShade : LOOK.copperLo, step: B(s0 ? F_BASE : 5), normalMode: 'flat', z: s0 ? -43 : -42, ...TR });
          if (s0) dark += k - start;
          start = k;
        }
        const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2;
        // Only a straight, fully lit run of 16 px or more can carry a glint. Every second of those gets one.
        if (len >= 16 && dark === 0 && (Math.abs(dx) < 0.5 || Math.abs(dy) < 0.5) && run++ % 2 === 1) {
          const g = Math.abs(dy) < 0.5;                      // a flat run: the glint is on its upper px
          rect(out, g ? Math.round(cx) - 4 : Math.round(cx), g ? Math.round(cy) - 1 : Math.round(cy) - 4, g ? 8 : 1, g ? 1 : 8, LOOK.copper, 4, -41, TR);
        }
      }
      for (const [x, y] of [pl[0], pl[pl.length - 1]]) {
        const sh = inShadow(x, y);
        rect(out, x - 2, y - 2, 4, 4, LOOK.copper, sh ? 1 : 3, -40, { r: 1, height: 1 });
        if (!sh) rect(out, x, y - 1, 1, 1, LOOK.copper, 5, -39, TR);
      }
    }
  }

  // Edges of the wall mass that face open floor, as runs. side: 'n' (faces up), 's', 'w', 'e'.
  function wallEdges() {
    const runs = [];
    for (const [side, ox, oy, horiz] of [['n', 0, -1, true], ['s', 0, 1, true], ['w', -1, 0, false], ['e', 1, 0, false]]) {
      const A = horiz ? room.h : room.w, Bn = horiz ? room.w : room.h;
      for (let a = 0; a < A; a++) {
        let start = -1;
        for (let b = 0; b <= Bn; b++) {
          const x = horiz ? b : a, y = horiz ? a : b;
          const open = b < Bn && isSolid(x, y) && !isSolid(x + ox, y + oy);
          if (open && start < 0) start = b;
          if (!open && start >= 0) { runs.push({ side, a, b0: start, b1: b }); start = -1; }
        }
      }
    }
    return runs;
  }

  function buildWalls(out) {
    const Z = 10;
    const C = LOOK.copper, CL = LOOK.copperLo;
    // Tones of the frame (topdown.jpg: brick copper in three tones). GROUT is the body. FACE is a raised tile.
    // The light comes from the upper right, so the top and right edge of a raised tile are LITE and its bottom
    // and left edge are DARK. No part of the frame casts or takes the key shadow (noshadow): its shadows are
    // painted (planShadows), and the ledge under the top and right walls is drawn in its shaded tone.
    const GROUT = [C, 1], FACE = [C, 3], LITE = [C, 4], DARK = [CL, 1], LOW = [CL, 5];
    const WL = { height: WALL_H, mask: WALL_MASK, material: 1 };
    const P = { height: WALL_H, mask: 'noshadow' };
    const put = (x0, y0, w, h, tone, dz, extra) => rect(out, x0, y0, w, h, tone[0], tone[1], Z + dz, extra || P);
    const rects = mergeRects(room.w, room.h, (x, y) => room.tiles[y * room.w + x] === TILE.SOLID);
    for (const r of rects) rect(out, r.x * T, r.y * T, r.w * T, r.h * T, C, GROUT[1], Z, WL);
    // Chamfers. The tiles are steps; the art is a 45 degree face through the step corners.
    const CH = 56;
    for (const [cx, cy, sx, sy] of CORNERS) {
      out.push({ type: 'poly', x: cx, y: cy, pts: [0, 0, sx * CH, 0, 0, sy * CH], ramp: C, step: B(GROUT[1]), normalMode: 'flat', z: Z, ...WL });
    }
    // A raised tile: face, light top and right edge, dark bottom and left edge.
    const tile = (x0, y0, w, h) => {
      put(x0, y0, w, h, FACE, 1);
      put(x0, y0, w, 1, LITE, 2); put(x0 + w - 1, y0, 1, h, LITE, 2);
      put(x0, y0 + h - 1, w - 1, 1, DARK, 2); put(x0, y0 + 1, 1, h - 1, DARK, 2);
    };
    // A recessed panel: a dark face, in shade under its top and right rim, with a lit bottom and left rim.
    const panel = (x0, y0, w, h) => {
      put(x0, y0, w, h, DARK, 1);
      put(x0, y0 + h - 1, w, 1, FACE, 2); put(x0, y0, 1, h, FACE, 2);
      put(x0 + 3, y0 + 3, w - 6, h - 6, LOW, 2);
    };
    const bolt = (x, y) => { put(x - 1, y - 1, 3, 3, DARK, 3); put(x, y - 1, 2, 1, LITE, 4); };
    const slit = (x, y, w, h, rot = 0) => {
      out.push({ type: 'rbox', x, y, w: w + 6, h: h + 6, r: 2, rot, ramp: LOOK.steel, step: B(3), normalMode: 'flat', material: 3, z: Z + 5, height: WALL_H, mask: WALL_MASK });
      out.push({ type: 'rbox', x, y, w, h, r: 1, rot, ramp: LOOK.cyan, step: B(5), normalMode: 'flat', z: Z + 6, ...P, emissive: { color: CYAN, k: 0.9 } });
    };
    // The tiles of the four walls (PLAN_TILES): every third one is wide. A wide tile has a bolt near each end,
    // or carries a lamp.
    for (const [x0, y0, w, h, k] of PLAN_TILES) {
      if (k === 'c') continue;
      if (k === '=') panel(x0, y0, w, h); else tile(x0, y0, w, h);
      if (k === 'o') bolt(x0 + (w >> 1), y0 + (h >> 1));
      if (k === 'W') { if (w > h) { bolt(x0 + 7, y0 + 8); bolt(x0 + w - 8, y0 + 8); } else { bolt(x0 + 8, y0 + 7); bolt(x0 + 8, y0 + h - 8); } }
    }
    // Corner blocks: one tile with a round bolt head.
    for (const [cx, cy, sx, sy] of CORNERS) {
      const x0 = sx > 0 ? 2 : 458, y0 = sy > 0 ? 2 : 248;
      tile(x0, y0, 20, 20);
      out.push({ type: 'circle', x: x0 + 10, y: y0 + 10, w: 9, ramp: C, step: B(4), normalMode: 'flat', material: 4, z: Z + 3, height: WALL_H, mask: WALL_MASK });
      out.push({ type: 'circle', x: x0 + 11, y: y0 + 9, w: 3, ramp: C, step: B(5), normalMode: 'flat', z: Z + 4, ...P });
      // The chamfer: a raised tile turned 45 degrees that carries a lamp.
      const rot = sx * sy > 0 ? -Math.PI / 4 : Math.PI / 4;
      out.push({ type: 'rbox', x: cx + sx * 15, y: cy + sy * 15, w: 40, h: 16, r: 1, rot, ramp: C, step: B(FACE[1]), normalMode: 'flat', z: Z + 1, ...P });
      // Its two long edges: the upper one is lit, the lower one is dark.
      const ex = sx * 5.5, ey = sy * 5.5;
      out.push({ type: 'capsule', x: cx + sx * 15 - ex, y: cy + sy * 15 - ey, w: 38, h: 1, rot, ramp: sy > 0 ? C : CL, step: B(sy > 0 ? LITE[1] : DARK[1]), normalMode: 'flat', z: Z + 2, ...P });
      out.push({ type: 'capsule', x: cx + sx * 15 + ex, y: cy + sy * 15 + ey, w: 38, h: 1, rot, ramp: sy > 0 ? CL : C, step: B(sy > 0 ? DARK[1] : LITE[1]), normalMode: 'flat', z: Z + 2, ...P });
    }
    for (const l of PLAN_LAMPS) slit(l.x, l.y, l.rot ? 17 : 18, 4, l.rot);
    // The inner ledge: LEDGE px along every edge of the frame that faces the floor, LEDGE_H high, a darker
    // step than a tile face. Under the top and right walls it is in the shade of the frame top (DARK). On the
    // bottom and left walls it is lit (LOW) and has a light riser line where it meets the frame top.
    const LG = { height: LEDGE_H, mask: 'noshadow' };
    const frameEdge = (e) => (e.side === 's' && e.a === 2) || (e.side === 'n' && e.a === room.h - 3) || (e.side === 'e' && e.a === 2) || (e.side === 'w' && e.a === room.w - 3);
    for (const e of wallEdges()) {
      if (!frameEdge(e)) continue;
      const b0 = e.b0 * T, len = (e.b1 - e.b0) * T;
      if (e.side === 's') put(b0, 24 - LEDGE, len, LEDGE, DARK, 7, LG);
      else if (e.side === 'n') { put(b0, 248, len, LEDGE, LOW, 7, LG); put(b0, 248 + LEDGE - 1, len, 1, LITE, 8, P); put(b0, 248, len, 1, FACE, 8, LG); }
      else if (e.side === 'e') { put(24 - LEDGE, b0, LEDGE, len, LOW, 7, LG); put(24 - LEDGE, b0, 1, len, LITE, 8, P); put(23, b0, 1, len, FACE, 8, LG); }
      else put(456, b0, LEDGE, len, DARK, 7, LG);
    }
    // The same ledge along each chamfer face: a 4 px band. The top-right one is in shade.
    for (const [cx, cy, sx, sy] of CORNERS) {
      const shade = sx < 0 && sy > 0;
      out.push({ type: 'poly', x: cx, y: cy, pts: [sx * CH, 0, 0, sy * CH, 0, sy * (CH - 6), sx * (CH - 6), 0], ramp: CL, step: B(shade ? DARK[1] : LOW[1]), normalMode: 'flat', z: Z + 7, ...LG });
    }
    // The bays and the free block: a raised tile with a recessed plate and four rivets.
    for (const r of rects) {
      const pw = r.w * T, px = r.x * T, py = r.y * T;
      let ph = r.h * T;
      if (pw === 32 && ph === 48) ph = 24;       // a bay on the bottom wall is merged with the wall under it
      if (pw !== 32 || ph > 32 || ph < 24) continue;
      tile(px + 2, py + 2, pw - 4, ph - 4);
      const y0 = py + 7, hh = ph - 14;
      put(px + 7, y0, 18, hh, LOW, 3);
      put(px + 7, y0, 18, 1, DARK, 4); put(px + 24, y0, 1, hh, DARK, 4);
      put(px + 7, y0 + hh - 1, 17, 1, LITE, 4);
      for (const [dx, dy] of [[9, 2], [21, 2], [9, hh - 4], [21, hh - 4]]) put(px + dx, y0 + dy, 2, 2, LITE, 5);
    }
  }

  function buildStatic() {
    stFloor = []; stWalls = [];
    shadows = planShadows(room);
    buildFloor(stFloor);
    buildWalls(stWalls);
  }

  view.draw = (r, alpha) => {
    const s = ctrl.state;
    dyn.length = 0;
    const x = Math.round(s.px + (s.x - s.px) * alpha), y = Math.round(s.py + (s.y - s.py) * alpha);
    const pose = anim.pose();
    org.x = x; org.y = y;
    heroOpts.facing = s.facing8; heroOpts.flash = view.flash;
    // The warm pool lies on the floor round the feet, and the visor bar ahead of the hero.
    pool.x = x; pool.y = y - 2;
    dyn.push(pool);
    const g = PLAN_GLOW[((Math.round(s.facing8 || 0) % 8) + 8) % 8];
    glow.x = x + g.x; glow.y = y + g.y; glow.pts = g.pts;
    dyn.push(glow);
    const hero = anim.toShapes(pose, org, heroOpts, heroShapes);       // pooled lists (round 6 wiring)
    for (let i = 0; i < hero.length; i++) {
      const h = hero[i];
      h.mask = h.mask === 'outline' ? HERO_MASK : HERO_FLAT;
      h.height = HERO_H;
      dyn.push(h);
    }
    // The shadow caster follows the feet. In the roll the body is off the floor for a moment: a smaller shadow.
    const sc = pose.params && pose.params.shadowScale ? pose.params.shadowScale : 1;
    heroOcc.x = x; heroOcc.y = y - 2; heroOcc.w = heroOcc.h = Math.round(12 * sc);
    parts.draw(partRecs);
    for (let i = 0; i < partRecs.length; i++) dyn.push(partRecs[i]);
    partRecs.length = 0;
    lights.length = 0;
    for (let i = 0; i < room.lights.length; i++) lights.push(room.lights[i]);
    const hl = anim.toLights(pose, org, heroOpts, heroLights);
    for (let i = 0; i < hl.length; i++) lights.push(hl[i]);
    if (view.extras) view.extras(dyn, lights);   // shell hook: ports, caches, messages (game.js)
    frame.time = tick / 60; frame.camera.x = view.shakeX; frame.camera.y = 1 + view.shakeY;
    r.begin(frame);
    r.drawShape(stFloor);
    if (stWires.length) r.drawShape(stWires);
    r.drawShape(stWalls);
    r.drawShape(dyn);
    r.end();
  };

  view.state = () => {
    const s = ctrl.state;
    return {
      view: 'plan', room: room.id, tick, seed: ctx.core.rng.seed,
      hero: { x: s.x, y: s.y, vx: Math.round(s.vx * 100) / 100, vy: Math.round(s.vy * 100) / 100, hp: s.hp, ground: true, rolling: s.rolling, facing8: s.facing8, clip: curClip },
      camera: { x: 0, y: 1 }, lights: lights.length, particles: 0, entities: [], doors: [], biome: 'B1',
    };
  };
  view.reset = () => { const sp = room.entities.find((e) => e.type === 'spawn'); ctrl.spawn(sp.x * T + T / 2, sp.y * T + T / 2); };
  view.spawnAt = (x, y) => ctrl.spawn(x, y);
  view.hero = () => ctrl.state;
  view.roomData = () => room;
  view.staticCount = () => stFloor.length + stWalls.length;
  // Round 14: the shell gives the wiring shapes (wireShapes) when the wiring or its power changes. [] for none.
  view.setWires = (shapes) => { stWires = shapes || []; };
  view.wireCount = () => stWires.length;
  view.lamps = () => PLAN_LAMPS;
  view.shadows = () => shadows;
  view.inShadow = inShadow;
  return view;
}
