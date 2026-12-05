// Helpers shared by the three views. Pure code except where noted.
// Ramps here are lists of palette colours (B1 and SHARED), dark to light.

export const RAMP = Object.freeze({
  pillar: ['#04080c', '#08121a', '#0c1c26', '#12303a'],
  deepCopper: ['#3a1d10', '#6b3216', '#a2501f', '#d9772c'],
  gold: ['#a2501f', '#d9772c', '#f2a24a', '#ffd08a'],
  trace: ['#3a1d10', '#6b3216', '#a2501f', '#d9772c'],
  tealLine: ['#12303a', '#1a4350', '#1f5a66', '#2b7b86'],
  dielectric: ['#1a4350', '#1f5a66', '#2b7b86', '#3fe0ff'],
  floorPlan: ['#08121a', '#0c1c26', '#12303a', '#2a3238'],
  panel: ['#04080c', '#08121a', '#0c1c26', '#12303a'],
});

// Merge solid tiles into rectangles (greedy, row by row, then grow down). Returns [{x,y,w,h}] in tiles.
export function mergeRects(w, h, isSolid) {
  const used = new Uint8Array(w * h);
  const out = [];
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (used[y * w + x] || !isSolid(x, y)) continue;
      let rw = 1;
      while (x + rw < w && !used[y * w + x + rw] && isSolid(x + rw, y)) rw++;
      let rh = 1;
      grow: while (y + rh < h) {
        for (let i = 0; i < rw; i++) if (used[(y + rh) * w + x + i] || !isSolid(x + i, y + rh)) break grow;
        rh++;
      }
      for (let j = 0; j < rh; j++) for (let i = 0; i < rw; i++) used[(y + j) * w + x + i] = 1;
      out.push({ x, y, w: rw, h: rh });
    }
  }
  return out;
}

// Runs of one tile kind in each row. Returns [{x,y,w}] in tiles.
export function rowRuns(w, h, kindAt) {
  const out = [];
  for (let y = 0; y < h; y++) {
    let x = 0;
    while (x < w) {
      if (!kindAt(x, y)) { x++; continue; }
      let n = 1;
      while (x + n < w && kindAt(x + n, y)) n++;
      out.push({ x, y, w: n });
      x += n;
    }
  }
  return out;
}

// Solid tile mask (1 = solid) from a parsed room. Only full solid tiles block light.
export function solidMask(room) {
  const m = new Uint8Array(room.w * room.h);
  for (let i = 0; i < m.length; i++) m[i] = room.tiles[i] === 1 ? 1 : 0;
  return m;
}

// Palette hex of a light colour name. Keeps lights in the biome.
export const LIGHT = Object.freeze({ warm: '#ffd08a', amber: '#ffb23d', cyan: '#3fe0ff', teal: '#1596b8', pale: '#ffe0a0' });

// ------------------------------------------------------------------ print ports and pattern caches
// A print port is where the tier changes (AUDIT A6). The lab's ion beam tool prints the next carrier there.
// Ports with the same id are the two ends of one link: side P1 <-> plan P1, plan P2 <-> solid P2.
// x, y (and z in the solid view) are world px of the pad centre, at floor level.
// needs: the ability that opens a port going down. A port going up needs nothing: you came through it.
export const PORTS = Object.freeze({
  side: [{ id: 'P1', x: 572, y: 224, to: 'plan', dir: 'down', needs: 'shrink_1' }],
  plan: [
    { id: 'P1', x: 96, y: 136, to: 'side', dir: 'up' },
    // power (round 14): in full play the port needs power from the room's wiring (content/lens.js).
    { id: 'P2', x: 392, y: 204, to: 'solid', dir: 'down', needs: 'shrink_2', power: true },
  ],
  // Round 15 c: in full play P2 stands on the Gate Deck (room). The plain test page shows it in the Stack Deck.
  solid: [{ id: 'P2', x: 14, y: 0, z: 150, to: 'plan', dir: 'up', room: 'solid_gate' }],
});

// A pattern cache holds the print pattern of the next carrier. Touch it to own the ability.
// AUDIT A8 (round 7): no cache lies in a room any more. A guardian drops the pattern as a print key (KEYS); the key
// is drawn with cacheShapes where the guardian fell. CACHES stays for rooms that want a fixed cache.
export const CACHES = Object.freeze({ side: [], plan: [], solid: [] });

// AUDIT A8: the print key that the guardian of a room drops. ability: what taking it gives. port: the port that
// it opens, which the descent then runs at once. name: the banner. A new run owns no key.
export const KEYS = Object.freeze({
  demo_side: Object.freeze({ ability: 'shrink_1', port: 'P1', name: 'PRINT KEY P1' }),
  demo_plan: Object.freeze({ ability: 'shrink_2', port: 'P2', name: 'PRINT KEY P2' }),
});

// AUDIT A8: back-wall hatches between the side rooms. Hatches with the same id in two rooms are the two ends of one
// link. x, y: world px of the hatch foot, on the deck. dir: the arrow over it.
// Round 13: the Parallax Hall (side_t) lies between the Test Keys and the Bond Pad. Its way on is the hatch on the
// gallery, high in the front view. angle: the view of a turn room in which a hatch shows (content/turn.js).
export const DOORS = Object.freeze({
  side_a: [{ id: 'ab', x: 584, y: 224, to: 'side_b', dir: 'right' }],
  side_b: [{ id: 'ab', x: 56, y: 224, to: 'side_a', dir: 'left' }, { id: 'bt', x: 584, y: 224, to: 'side_t', dir: 'right' }],
  side_t: [{ id: 'bt', x: 40, y: 224, to: 'side_b', dir: 'left', angle: 0 }, { id: 'tc', x: 288, y: 64, to: 'demo_side', dir: 'right', angle: 0 }],
  demo_side: [{ id: 'tc', x: 56, y: 224, to: 'side_t', dir: 'left' }],
});

// Shapes and one light for a hatch in the back wall (side view): a steel frame round a dark way, a cyan lamp strip
// over it and an arrow for the way. Behind the hero and the foes. Pure.
export function doorShapes(door, tick, out, lights) {
  const { x, y } = door, Z = -40;
  out.push({ type: 'rbox', x, y: y - 24, w: 32, h: 48, r: 3, ramp: 'steel', bevel: 2, mask: 'outline', material: 3, z: Z });
  out.push({ type: 'rbox', x, y: y - 21, w: 22, h: 42, r: 2, ramp: RAMP.panel, normalMode: 'flat', z: Z + 1 });
  for (let i = 0; i < 4; i++) out.push({ type: 'rbox', x, y: y - 36 + i * 9, w: 18, h: 1, r: 0, ramp: RAMP.pillar, normalMode: 'flat', z: Z + 2 });
  const on = ((tick >> 4) & 1) === 0;
  out.push({ type: 'rbox', x, y: y - 50, w: 20, h: 2, r: 0, ramp: 'cool', normalMode: 'flat', z: Z + 2, emissive: { color: '#3fe0ff', k: on ? 0.9 : 0.6 } });
  const d = door.dir === 'left' ? -1 : 1;
  out.push({ type: 'poly', x, y: y - 58, pts: [-3 * d, -4, 3 * d, 0, -3 * d, 4], ramp: 'cool', normalMode: 'flat', z: Z + 2, emissive: { color: '#3fe0ff', k: 0.8 } });
  lights.push({ x, y: y - 48, z: 0, color: '#3fe0ff', radius: 44, intensity: 0.6, shadow: false, id: 'door' });
}

// AUDIT A8: a locked port shows a small look down into the next scale, so the player wants it.
// Side: a porthole over the port with the cell rows of the plan scale: copper traces, pads, a row edge and one
// carrier that runs along a trace. Plan: the pad itself is the window, with the fins of the solid scale.
// Every colour is in B1. Pure.
export const LOOK_DOWN = Object.freeze({ side: Object.freeze({ dy: 96, w: 48, h: 28 }), plan: Object.freeze({ r: 11 }) });
const LD_TRACE = ['#3a1d10', '#6b3216', '#a2501f', '#d9772c'];
const LD_FIN = ['#1a1220', '#2a3238', '#4a555c', '#7d8a90'];
export function lookDownShapes(view, port, tick, out) {
  const p = spotScreen(view, port);
  const em = { color: '#3fe0ff', k: 0.9 };
  if (view === 'side') {
    const L = LOOK_DOWN.side, cx = p.x, cy = p.y - L.dy, Z = 8;
    out.push({ type: 'rbox', x: cx, y: cy, w: L.w + 6, h: L.h + 6, r: 3, ramp: 'steel', bevel: 2, mask: 'outline', material: 3, z: Z, lookDown: 1 });
    out.push({ type: 'rbox', x: cx, y: cy, w: L.w, h: L.h, r: 1, ramp: RAMP.panel, normalMode: 'flat', z: Z + 1, lookDown: 1 });
    const x0 = cx - L.w / 2, y0 = cy - L.h / 2;
    // A cell row edge, then three traces with pads at their ends.
    out.push({ type: 'rbox', x: cx, y: y0 + 4, w: L.w - 2, h: 1, r: 0, ramp: RAMP.tealLine, normalMode: 'flat', z: Z + 2, lookDown: 1 });
    for (const [ty, a, b] of [[9, 4, 30], [15, 12, 44], [21, 2, 26]]) {
      out.push({ type: 'rbox', x: x0 + (a + b) / 2, y: y0 + ty, w: b - a, h: 2, r: 0, ramp: LD_TRACE, normalMode: 'flat', z: Z + 2, lookDown: 1 });
      for (const e of [a, b]) out.push({ type: 'rbox', x: x0 + e, y: y0 + ty, w: 4, h: 4, r: 0, ramp: LD_TRACE, step: 200, normalMode: 'flat', z: Z + 3, lookDown: 1 });
    }
    const run = (tick >> 1) % 32;                         // the carrier runs along the middle trace, then again
    out.push({ type: 'rbox', x: x0 + 12 + run, y: y0 + 15, w: 2, h: 2, r: 0, ramp: 'cool', normalMode: 'flat', z: Z + 4, emissive: em, lookDown: 1 });
  } else if (view === 'plan') {
    const r = LOOK_DOWN.plan.r, Z = -28.5, h = { height: 2 };
    for (const dx of [-6, -2, 2, 6]) out.push({ type: 'rbox', x: p.x + dx, y: p.y, w: 2, h: Math.round(2 * Math.sqrt(r * r - dx * dx)) - 2, r: 0, ramp: LD_FIN, normalMode: 'flat', z: Z, ...h, lookDown: 1 });
    out.push({ type: 'rbox', x: p.x, y: p.y, w: 2 * r - 4, h: 2, r: 0, ramp: LD_TRACE, normalMode: 'flat', z: Z + 0.1, ...h, lookDown: 1 });
    const run = ((tick >> 2) % 16) - 8;
    out.push({ type: 'rbox', x: p.x + run, y: p.y, w: 2, h: 2, r: 0, ramp: 'cool', normalMode: 'flat', z: Z + 0.2, ...h, emissive: em, lookDown: 1 });
  }
}

export const ABILITY_NAME = Object.freeze({ shrink_1: 'RETICLE STEP I', shrink_2: 'RETICLE STEP II' });

// Is the hero in reach of a port or a cache? h is the controller state of that view. Pure.
export function nearSpot(view, h, spot, reach = 14) {
  if (view === 'side') return Math.abs(h.x - spot.x) <= reach && h.y <= spot.y + 2 && h.y >= spot.y - 30;
  if (view === 'plan') return Math.hypot(h.x - spot.x, h.y - spot.y) <= reach;
  return Math.hypot(h.x - spot.x, h.z - spot.z) <= reach + 2 && Math.abs(h.y - spot.y) <= 20;
}

// World to draw position. Side and plan draw world px as they are. Solid is 2:1 dimetric (as views/solid.js).
export function spotScreen(view, s) {
  if (view !== 'solid') return { x: s.x, y: s.y };
  return { x: s.x - s.z, y: Math.round((s.x + s.z) / 2 + s.y) };
}

const PORT_LAMP = { open: '#3fe0ff', locked: '#ff5a2a' };
const LOCKED_RAMP = ['#3a1d10', '#6b3216', '#ff5a2a', '#ffd36b'];

// Shapes and one light for a port. state: 'open' | 'locked'. tick drives the scan line. Pure.
// The form is a print stage: a pad, two beam posts with lamps, a scan line between them, and an arrow for the way.
export function portShapes(view, port, state, tick, out, lights) {
  const open = state === 'open';
  const lamp = PORT_LAMP[state];
  const ramp = open ? 'cool' : LOCKED_RAMP;
  const em = { color: lamp, k: open ? 0.9 : 0.6 };
  const p = spotScreen(view, port);
  const scan = Math.abs(((tick >> 1) % 32) - 16);          // 0..16..0
  const up = port.dir === 'up';
  if (view === 'side') {
    const { x, y } = p;
    out.push({ type: 'rbox', x, y: y - 2, w: 54, h: 5, r: 2, ramp: 'steel', bevel: 2, mask: 'outline', material: 3, z: 7 });
    out.push({ type: 'rbox', x, y: y - 4, w: 36, h: 2, r: 1, ramp: RAMP.panel, normalMode: 'flat', z: 8 });
    for (const sx of [-22, 22]) {
      out.push({ type: 'rbox', x: x + sx, y: y - 21, w: 6, h: 34, r: 2, ramp: 'steel', bevel: 2, mask: 'outline', material: 3, z: 7 });
      out.push({ type: 'rbox', x: x + sx, y: y - 12, w: 8, h: 3, r: 1, ramp: 'steel', step: 60, bevel: 1, mask: 'outline', material: 3, z: 8 });
      out.push({ type: 'rbox', x: x + sx, y: y - 39, w: 8, h: 5, r: 2, ramp, normalMode: 'flat', mask: 'outline', material: 4, z: 9, emissive: em });
    }
    if (open) out.push({ type: 'rbox', x, y: y - 7 - scan * 1.75, w: 36, h: 1, r: 0, ramp, normalMode: 'flat', z: 6, emissive: { color: lamp, k: 0.5 } });
    const ay = y - 50;
    out.push({ type: 'poly', x, y: ay, pts: up ? [-4, 3, 0, -3, 4, 3] : [-4, -3, 4, -3, 0, 3], ramp, normalMode: 'flat', z: 9, emissive: em });
    lights.push({ x, y: y - 22, z: 0, color: lamp, radius: open ? 70 : 48, intensity: open ? 0.9 : 0.6, shadow: false, id: 'port' });
  } else if (view === 'plan') {
    const { x, y } = p;
    out.push({ type: 'circle', x, y, w: 26, ramp: RAMP.panel, normalMode: 'flat', height: 1, z: -30 });
    out.push({ type: 'ring', x, y, w: 30, h: 4, ramp: 'steel', bevel: 2, height: 6, mask: 'outline', material: 3, z: -29 });
    for (const [dx, dy] of [[-13, -13], [13, -13], [-13, 13], [13, 13]]) {
      out.push({ type: 'rbox', x: x + dx, y: y + dy, w: 5, h: 5, r: 2, ramp, normalMode: 'flat', height: 10, mask: 'outline', material: 4, z: -28, emissive: em });
    }
    if (open) out.push({ type: 'ring', x, y, w: 6 + scan, h: 1, ramp, normalMode: 'flat', height: 2, z: -28, emissive: { color: lamp, k: 0.5 } });
    out.push({ type: 'poly', x, y: y - 24, pts: up ? [-4, 3, 0, -3, 4, 3] : [-4, -3, 4, -3, 0, 3], ramp, normalMode: 'flat', height: 12, z: -27, emissive: em });
    lights.push({ x, y, z: 10, color: lamp, radius: open ? 56 : 40, intensity: open ? 0.9 : 0.6, shadow: false, id: 'port' });
  } else {
    const { x, y } = p;
    const Z = -1890;                                         // on the slab top, over its wires
    out.push({ type: 'poly', x, y, pts: [-30, 0, 0, -15, 30, 0, 0, 15], ramp: 'steel', step: 170, normalMode: 'flat', mask: 'outline', material: 3, z: Z });
    out.push({ type: 'poly', x, y, pts: [-23, 0, 0, -11.5, 23, 0, 0, 11.5], ramp: RAMP.panel, step: 120, normalMode: 'flat', z: Z + 1 });
    const k = 4 + scan;
    if (open) out.push({ type: 'poly', x, y, pts: [-k, 0, 0, -k / 2, k, 0, 0, k / 2], ramp, step: 220, normalMode: 'flat', z: Z + 2, emissive: { color: lamp, k: 0.5 } });
    for (const [dx, dy] of [[-30, 0], [30, 0], [0, -15], [0, 15]]) {
      out.push({ type: 'rbox', x: x + dx, y: y + dy - 3, w: 4, h: 7, r: 1, ramp, normalMode: 'flat', mask: 'outline', material: 4, z: Z + 3, emissive: em });
    }
    // The arrow hangs over the pad at the pad's own depth (the hero's depth key in views/solid.js is 4 * (x + z) + 3),
    // so a hero in front of the port covers it and a hero behind it does not.
    out.push({ type: 'poly', x, y: y - 56, pts: up ? [-4, 3, 0, -3, 4, 3] : [-4, -3, 4, -3, 0, 3], ramp, normalMode: 'flat', z: 4 * (port.x + port.z) + 2, emissive: em });
    // A pool on the slab, not a round point light: an ellipse twice as wide as it is high is a circle on the slab in
    // this projection (the cone light with no beam, as the stack pool of views/solid.js).
    const pr = open ? 44 : 30;
    lights.push({ kind: 'cone', x, y: y - 1, dir: Math.PI / 2, cone: 0.1, length: 1, z: -2000, color: lamp, intensity: 1, steps: 1, light: 0, beam: 0,
      pool: { color: lamp, radius: pr, depth: pr / 2, intensity: open ? 1.0 : 1.2 }, shadow: false, id: 'port' });
  }
}

// An outlined piece starts its ramp with the level outline colour (OUTLINE in views/side.js), so its outline is not brown.
const CACHE_GOLD = ['#1a1220', '#a2501f', '#d9772c', '#f2a24a', '#ffd08a', '#ffd08a'];
// Shapes and one light for a pattern cache: a small gold reticle plate with a cyan window. It bobs 2 px.
export function cacheShapes(view, cache, tick, out, lights) {
  const p = spotScreen(view, cache);
  const bob = Math.round(Math.sin(tick / 20) * 2);
  const x = p.x, y = p.y - (view === 'side' ? 14 : 0) + bob;
  const h = view === 'plan' ? { height: 14 } : {};
  const z = view === 'solid' ? 3000 : view === 'plan' ? -26 : 9;
  out.push({ type: 'rbox', x, y, w: 13, h: 11, r: 2, ramp: CACHE_GOLD, bevel: 2, mask: 'outline', material: 5, z, ...h });
  out.push({ type: 'rbox', x, y, w: 7, h: 5, r: 1, ramp: 'cool', normalMode: 'flat', z: z + 1, ...h, emissive: { color: '#3fe0ff', k: 0.9 } });
  out.push({ type: 'rbox', x, y, w: 1, h: 5, r: 0, ramp: RAMP.panel, normalMode: 'flat', z: z + 2, ...h });
  out.push({ type: 'rbox', x, y, w: 7, h: 1, r: 0, ramp: RAMP.panel, normalMode: 'flat', z: z + 2, ...h });
  glintShapes(x - 4, y - 3, tick, z + 3, out, h);
  lights.push({ x, y, z: view === 'side' ? 0 : 12, color: '#ffd08a', radius: 46, intensity: 0.8, shadow: false, id: 'cache' });
}

const TENDER_RIM = Object.freeze(['#a2501f', '#ffb23d', '#ffb23d', '#ffd36b']);
const TENDER_RIM_EM = Object.freeze({ color: '#ffb23d', k: 0.35 });
// A glint that runs over a thing to take (an item, a print key), so it does not read as floor detail: a small white
// cross that shows for 12 ticks of every 90 at the thing's upper left. Pure.
export const GLINT = Object.freeze({ every: 90, ticks: 12 });
const GLINT_EM = Object.freeze({ color: '#e8ffff', k: 0.9 });
export function glintShapes(x, y, tick, z, out, extra) {
  const t = tick % GLINT.every;
  if (t >= GLINT.ticks) return;
  const big = t >= 3 && t < GLINT.ticks - 3;
  out.push({ type: 'rbox', x, y, w: 1, h: big ? 5 : 3, r: 0, palette: '#e8ffff', normalMode: 'flat', z, emissive: GLINT_EM, ...extra });
  out.push({ type: 'rbox', x, y, w: big ? 5 : 3, h: 1, r: 0, palette: '#e8ffff', normalMode: 'flat', z, emissive: GLINT_EM, ...extra });
}

// Round 12 (game/quests.js): the Tender, an old repair drone of the fab that gives the quests of the side area.
// A round steel body with a dome, one amber eye that looks at the hero, two short arms and a cyan thruster under
// it. It hovers 2 px up and down. news: an amber mark over its head when it has something new to say. Pure.
export function tenderShapes(spot, heroX, tick, out, lights, news) {
  const bob = Math.round(Math.sin(tick / 24) * 2);
  const x = spot.x, y = spot.y - 26 + bob, Z = 7;
  const look = heroX < x - 6 ? -1 : heroX > x + 6 ? 1 : 0;
  out.push({ type: 'rbox', x, y: y + 15, w: 6, h: 3, r: 1, ramp: 'cool', normalMode: 'flat', z: Z, emissive: { color: '#3fe0ff', k: 0.5 + 0.3 * ((tick >> 3) & 1) } });
  out.push({ type: 'rbox', x, y: y + 11, w: 10, h: 4, r: 1, ramp: RAMP.pillar, normalMode: 'flat', z: Z + 0.1 });
  // The rim (user: "I don't see the machine"): an amber ring round the body and the dome, a colour the far machines
  // do not use, so the drone reads apart from the grey-teal columns and the hanging cabinet behind it. The body's own
  // dark outline lies inside it.
  out.push({ type: 'rbox', x, y: y - 1, w: 28, h: 24, r: 8, ramp: TENDER_RIM, normalMode: 'flat', step: 255, z: Z + 0.05, emissive: TENDER_RIM_EM });
  out.push({ type: 'rbox', x, y: y - 9, w: 16, h: 10, r: 4, ramp: TENDER_RIM, normalMode: 'flat', step: 255, z: Z + 0.05, emissive: TENDER_RIM_EM });
  out.push({ type: 'rbox', x, y, w: 22, h: 18, r: 6, ramp: 'steel', bevel: 2, mask: 'outline', material: 3, z: Z + 0.2 });
  out.push({ type: 'rbox', x, y: y - 9, w: 12, h: 6, r: 3, ramp: RAMP.deepCopper, bevel: 1, mask: 'outline', material: 1, z: Z + 0.15 });
  out.push({ type: 'rbox', x: x + look * 3, y: y - 1, w: 12, h: 7, r: 2, ramp: RAMP.panel, normalMode: 'flat', z: Z + 0.3 });
  out.push({ type: 'rbox', x: x + look * 4, y: y - 1, w: 4, h: 3, r: 1, ramp: 'warm', normalMode: 'flat', z: Z + 0.4, emissive: { color: '#ffb23d', k: 1 } });
  for (const d of [-1, 1]) {
    out.push({ type: 'rbox', x: x + d * 13, y: y + 3, w: 4, h: 2, r: 0, ramp: 'steel', normalMode: 'flat', z: Z + 0.1 });
    out.push({ type: 'rbox', x: x + d * 15, y: y + 5 + (d > 0 ? bob : -bob) * 0.5, w: 2, h: 4, r: 0, ramp: RAMP.deepCopper, normalMode: 'flat', z: Z + 0.1 });
  }
  if (news) {
    const ny = y - 22 + ((tick >> 4) & 1);
    out.push({ type: 'rbox', x, y: ny, w: 3, h: 7, r: 1, ramp: 'warm', normalMode: 'flat', z: Z + 1, emissive: { color: '#ffb23d', k: 1 } });
    out.push({ type: 'rbox', x, y: ny + 7, w: 3, h: 2, r: 0, ramp: 'warm', normalMode: 'flat', z: Z + 1, emissive: { color: '#ffb23d', k: 1 } });
  }
  lights.push({ x, y, z: 0, color: '#ffb23d', radius: 40, intensity: 0.6, shadow: false, id: 'tender' });
}

// Round 12: the spare capacitor (game/quests.js ITEMS). A small can with two legs and a cyan band that pulses,
// so the player sees it from the deck and wants it. Pure.
export function capacitorShapes(spot, tick, out, lights) {
  const bob = Math.round(Math.sin(tick / 18) * 1.5);
  const x = spot.x, y = spot.y - 12 + bob, Z = 9;
  for (const d of [-3, 3]) out.push({ type: 'rbox', x: x + d, y: y + 9, w: 1, h: 5, r: 0, ramp: RAMP.gold, normalMode: 'flat', z: Z });
  out.push({ type: 'rbox', x, y, w: 11, h: 15, r: 3, ramp: CACHE_GOLD, bevel: 2, mask: 'outline', material: 5, z: Z + 0.1 });
  out.push({ type: 'rbox', x, y: y - 1, w: 11, h: 3, r: 0, ramp: 'cool', normalMode: 'flat', z: Z + 0.2, emissive: { color: '#3fe0ff', k: 0.6 + 0.4 * Math.abs(Math.sin(tick / 15)) } });
  out.push({ type: 'rbox', x, y: y - 8, w: 5, h: 2, r: 0, ramp: RAMP.panel, normalMode: 'flat', z: Z + 0.2 });
  glintShapes(x - 4, y - 5, tick, Z + 0.3, out);
  lights.push({ x, y, z: 0, color: '#3fe0ff', radius: 50, intensity: 0.9, shadow: false, id: 'capacitor' });
}
