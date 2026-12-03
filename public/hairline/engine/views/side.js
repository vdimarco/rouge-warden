// Side view (tier A). Hero on a B1 hall: copper deck and stage, teal dielectric, cyan sparks.
// Look target: games/hairline/refs/locked/anchor.jpg. Views only fill the G-buffer and the light list.
//
// Layers, back to front (the parallax factor is how much of the camera move a layer follows):
//   back wall (1.0), wall traces (0.3), far machines and ducts (0.45), mid pipes and tanks (0.7),
//   level (1.0), hero and particles, near silhouettes (1.25).
// The far layer is flat dark copper with no outline and no lamp light (palette fog). The mid layer is
// lit copper with no outline. Level pieces have a 1 px outline in one colour (OUTLINE).
// The stage lamp is a cone light (API.md, round 4): a beam in flat steps on the back wall, behind
// every other layer, and a warm pool on the top face of the stage.
// The level art is built once per room (buildStatic). A frame only moves the parallax layers and adds
// the hero, the particles and the shell extras.

import { parseRoom, createTileWorld, createSideController, createParticles, renderPos, TILE } from '../phys/index.js';
import { loadBuiltinRig, createAnimator } from '../anim/index.js';
import { ROOMS, LOOK } from '../content/index.js';
import { mergeRects, rowRuns } from './common.js';

const T = 16;
const W = 480, H = 270;
const B = (i) => i * 32 + 16;            // ramp entry (0..7) to the step field
const HERO_MASK = Object.freeze(['outline', 'noglow']);
const HERO_MASK_OCC = Object.freeze(['outline', 'occluder', 'noglow']);
const HERO_NOGLOW = Object.freeze(['noglow']);
// The visor core keeps its colour here but throws no halo: at k 1 its halo left stray pixels in front of the face.
const CORE_EM = Object.freeze({ color: '#e8ffff', k: 0.3 });
const CYAN = '#3fe0ff';
// Every outlined level piece starts its ramp with this colour, so all level outlines are the same.
export const OUTLINE = '#1a1220';
// Gold for outlined pieces (LOOK.gold starts with a brown, which gave a brown outline).
const GOLD = Object.freeze([OUTLINE, '#a2501f', '#d9772c', '#f2a24a', '#ffd08a', '#ffd08a']);
// The stage lamp hangs over the centre of the stage. The beam plane is just in front of the back wall.
export const LAMP = Object.freeze({ x: 320, y: 63, beamZ: -90 });
// Far layer colours: copper seen through a lot of fluid. Dark to light.
const FAR = Object.freeze({ shade: '#1a1220', body: '#3a1d10', lit: '#6b3216' });
export const FAR_COLUMNS = Object.freeze([40, 148, 404, 540]);
// Mid layer ramp: one tone brighter than the far layer and one darker than the level copper. No outline.
const MID = Object.freeze(['#04080c', '#3a1d10', '#6b3216', '#a2501f', '#d9772c']);

export function createSideView() {
  let ctx = null, room = null, world = null, ctrl = null, anim = null, parts = null;
  let tick = 0, landT = 0, hopT = 0, curClip = '';
  const camera = { x: 0, y: 1, zoom: 1, view: 'side', shake: { x: 0, y: 0 }, target: { x: 0, y: 0 } };
  const view = { id: 'side', camera };
  const partRecs = [];
  let lookAhead = 0;
  // Built once per room.
  let stBack = [], stLevel = [], stNear = [], moving = [];
  // Reused each frame.
  const dyn = [], lights = [];
  const fill = { x: 0, y: 0, z: 0, color: '#f2e6d0', radius: 34, intensity: 0.7, shadow: false, id: 'fill' };
  const shadowRec = { type: 'rbox', x: 0, y: 0, w: 16, h: 2, r: 1, palette: '#3a1d10', normalMode: 'flat', z: 99 };
  const occluders = [];
  const frame = {
    camera: { x: 0, y: 1, zoom: 1, view: 'side' }, time: 0, dt: 1 / 60, palette: 'B1',
    ambient: [0.2, 0.22, 0.26], lights, occluders, clear: '#04080c',
  };

  function setup() {
    tick = 0; curClip = ''; landT = 0; hopT = 0; lookAhead = 0;
    room = parseRoom(ROOMS.demo_side);
    world = createTileWorld(room);
    ctrl = createSideController({});
    const rig = loadBuiltinRig('hero_side');
    anim = createAnimator(rig);
    parts = createParticles(768, 7);
    buildStatic();
    const sp = room.entities.find((e) => e.type === 'spawn');
    ctrl.spawn(sp.x * T + T / 2, sp.y * T);
    ctrl.events.on('land', (e) => { landT = 6; dust(e.x, e.y, 5); });
    ctrl.events.on('jump', (e) => dust(e.x, e.y, 3));
    ctrl.events.on('hop', (e) => { hopT = 14; spark(e.x, e.y - 4, 6); });
    ctrl.events.on('roll', (e) => dust(e.x, e.y, 4));
  }

  function dust(x, y, n) {
    parts.emit({ n, x, y: y - 1, vx: 0, vy: -8, angle: -Math.PI / 2, arc: Math.PI * 0.9, speed: [10, 34], life: [0.25, 0.5], size: 2, color: '#7d8a90', gravity: 20, drag: 2, shrink: true, z: 60 });
  }
  function spark(x, y, n) {
    parts.emit({ n, x, y, speed: [20, 60], life: [0.2, 0.45], size: 2, color: '#bff8ff', gravity: 60, drag: 1, shrink: true, z: 62, emissive: { color: CYAN, k: 0.9 } });
  }

  // ------------------------------------------------------------------ static art

  // A rectangle from its top-left corner.
  function rect(out, x0, y0, w, h, ramp, base, z, extra) {
    const r = { type: 'rbox', x: x0 + w / 2, y: y0 + h / 2, w, h, r: 0, ramp, step: B(base), normalMode: 'flat', z };
    if (extra) Object.assign(r, extra);
    out.push(r);
    return r;
  }
  // A flat-sided metal block with a bevel: lit top edge, lit left edge, dark right edge, dark underside.
  // All pieces share z, mask and material, so the outline goes round the whole block only.
  function block(out, x0, y0, w, h, o = {}) {
    const ramp = o.ramp || LOOK.copper, base = o.base ?? 4, z = o.z ?? 0, lip = o.lip ?? 2, under = o.under ?? 2;
    const ex = { mask: o.mask || 'outline', material: o.material ?? 1 };
    if (o.height != null) ex.height = o.height;
    rect(out, x0, y0, w, h, ramp, base, z, { ...ex, r: o.r ?? 1 });
    if (h > lip + under + 1) {
      if (o.side !== false && w > 6) {
        rect(out, x0, y0 + 1, 1, h - 2, ramp, base + 1, z, ex);
        rect(out, x0 + w - 1, y0 + 1, 1, h - 2, ramp, base - 1, z, ex);
      }
      if (under) rect(out, x0 + 1, y0 + h - under, w - 2, under, ramp === LOOK.copper ? LOOK.copperLo : ramp, ramp === LOOK.copper ? 5 : base - 2, z, ex);
      if (lip) rect(out, x0 + 1, y0, w - 2, lip, ramp, Math.min(7, base + 2), z, ex);
    }
  }
  // A rivet: a 2 px bright head with a 1 px shade under it.
  function rivet(out, x, y, ramp, base, z, material = 1) {
    rect(out, x - 1, y, 2, 2, LOOK.copperLo, 5, z, { material });
    rect(out, x - 1, y - 1, 2, 2, ramp, Math.min(7, base + 2), z, { material });
  }
  // A dark inset panel: a recess with a shaded top (the lip above it shades it) and a lit bottom edge.
  function inset(out, x0, y0, w, h, z, material = 1) {
    rect(out, x0, y0, w, h, LOOK.panel, 4, z, { material });
    rect(out, x0, y0, w, 1, LOOK.panel, 1, z, { material });
    rect(out, x0, y0 + h, w, 1, LOOK.copper, 6, z, { material });
  }
  // A cyan light window in a steel frame. It glows (emissive) and gets a halo from the lighting module.
  function lampWindow(out, cx, cy, w, h, z, k = 0.9, ramp = LOOK.steel) {
    out.push({ type: 'rbox', x: cx, y: cy, w: w + 6, h: h + 6, r: 3, ramp, step: B(3), normalMode: 'flat', mask: 'outline', material: 2, z });
    out.push({ type: 'rbox', x: cx, y: cy, w, h, r: 2, ramp: LOOK.cyan, step: B(5), normalMode: 'flat', z: z + 1, emissive: { color: CYAN, k } });
    out.push({ type: 'rbox', x: cx - w / 2 + 1.5, y: cy, w: 1, h: h - 4, r: 0, ramp: LOOK.cyan, step: B(7), normalMode: 'flat', z: z + 2, emissive: { color: '#bff8ff', k } });
  }
  // A pipe run: straight pieces through the points, 2 tones (body and a lit line on the top or left).
  function pipe(out, pts, th, ramp, base, z, tag) {
    const a = out.length;
    for (let i = 0; i < pts.length - 1; i++) {
      const [x0, y0] = pts[i], [x1, y1] = pts[i + 1];
      const horiz = y0 === y1;
      const lx = Math.min(x0, x1) - (horiz ? th / 2 : th / 2), ly = Math.min(y0, y1) - th / 2;
      const w = horiz ? Math.abs(x1 - x0) + th : th, h = horiz ? th : Math.abs(y1 - y0) + th;
      rect(out, lx, ly, w, h, ramp, base, z, { r: 1 });
      if (horiz) rect(out, lx + 1, ly, w - 2, 1, ramp, base + 2, z);
      else rect(out, lx, ly + 1, 1, h - 2, ramp, base + 2, z);
    }
    for (const [x, y] of pts.slice(1, -1)) rect(out, x - th / 2 - 1, y - th / 2 - 1, th + 2, th + 2, ramp, base + 1, z + 1, { r: 2 });
    if (tag) for (let i = a; i < out.length; i++) tag(out[i]);
  }

  // A rectangle of one palette colour. No light changes it. Used for the far layers (palette fog).
  function flat(out, x0, y0, w, h, hex, z, extra) {
    const r = { type: 'rbox', x: x0 + w / 2, y: y0 + h / 2, w, h, r: 0, palette: hex, normalMode: 'flat', z };
    if (extra) Object.assign(r, extra);
    out.push(r);
    return r;
  }

  function buildBackdrop(out) {
    // The back wall is as wide as the room. Flat teal bands. The lamp beam is drawn on it by the cone light,
    // so every shape here has a z under LAMP.beamZ.
    flat(out, -8, -8, room.widthPx + 16, H + 16, '#12303a', -95);
    flat(out, -8, -8, room.widthPx + 16, 26, '#0c1c26', -94);
    // Wall plates: a dark seam every 128 px and a dark skirting band low on the wall.
    for (let x = 64; x < room.widthPx; x += 128) flat(out, x, 18, 1, 190, '#0c1c26', -94);
    flat(out, -8, 196, room.widthPx + 16, 40, '#0c1c26', -94);
    flat(out, -8, 195, room.widthPx + 16, 1, '#1a4350', -94);
  }

  // Far layer piece: a flat-sided machine column with two collars and a dim lamp. One flat colour per face.
  function farColumn(out, bx) {
    flat(out, bx - 22, -8, 44, H + 16, FAR.body, -70);
    flat(out, bx - 22, -8, 1, H + 16, FAR.lit, -70);
    flat(out, bx + 17, -8, 5, H + 16, FAR.shade, -70);
    for (const cy of [52, 138]) {
      flat(out, bx - 27, cy, 54, 12, FAR.body, -68);
      flat(out, bx - 27, cy, 54, 2, FAR.lit, -68);
      flat(out, bx - 27, cy + 10, 54, 2, FAR.shade, -68);
      flat(out, bx - 22, cy + 12, 44, 3, FAR.shade, -69);
      flat(out, bx - 19, cy + 5, 2, 2, FAR.lit, -67); flat(out, bx + 17, cy + 5, 2, 2, FAR.lit, -67);
    }
    // A dim lamp. It is far away, so it is small and weak.
    flat(out, bx - 5, 88, 10, 22, FAR.shade, -68, { r: 3 });
    flat(out, bx - 2, 92, 4, 14, '#0b5a73', -67, { r: 2 });
    out.push({ type: 'rbox', x: bx, y: 99, w: 2, h: 10, r: 1, palette: '#1596b8', normalMode: 'flat', z: -66, emissive: { color: '#1596b8', k: 0.3 } });
  }
  // Far layer piece: a duct between two columns with a machine box that hangs from it.
  function farDuct(out, x0, x1, y, boxX) {
    flat(out, x0, y, x1 - x0, 9, FAR.body, -72);
    flat(out, x0, y, x1 - x0, 2, FAR.lit, -72);
    flat(out, x0, y + 7, x1 - x0, 2, FAR.shade, -72);
    for (let x = x0 + 14; x < x1 - 8; x += 26) flat(out, x, y - 1, 4, 11, FAR.shade, -71);
    // The box: a cabinet with a dark door, a lit top edge and one amber pilot light.
    flat(out, boxX - 3, y + 9, 6, 8, FAR.shade, -71);
    flat(out, boxX - 17, y + 17, 34, 30, FAR.body, -71, { r: 2 });
    flat(out, boxX - 16, y + 17, 32, 2, FAR.lit, -70);
    flat(out, boxX - 12, y + 24, 16, 17, FAR.shade, -70);
    flat(out, boxX + 8, y + 24, 5, 2, FAR.lit, -70);
    flat(out, boxX + 8, y + 29, 5, 2, FAR.lit, -70);
    out.push({ type: 'rbox', x: boxX + 10.5, y: y + 38, w: 3, h: 3, r: 1, palette: '#a2501f', normalMode: 'flat', z: -69, emissive: { color: '#a2501f', k: 0.3 } });
    // A drain pipe from the box to the floor.
    flat(out, boxX - 9, y + 47, 4, H, FAR.body, -72);
    flat(out, boxX - 9, y + 47, 1, H, FAR.lit, -72);
  }

  // Mid layer piece: a copper tank on legs with two bands, a gauge and a feed pipe to the ceiling. Lit.
  function midTank(out, cx, top, w, h, tag) {
    const a = out.length, z = -52, R = MID;
    rect(out, cx - 2, -8, 5, top + 10, R, 5, z - 1);
    rect(out, cx - 2, -8, 1, top + 10, R, 7, z - 1);
    rect(out, cx - w / 2, top, w, h, R, 5, z, { r: 5 });
    rect(out, cx - w / 2 + 2, top + 3, 2, h - 8, R, 7, z);                       // lit left side
    rect(out, cx + w / 2 - 5, top + 3, 4, h - 6, R, 4, z);                       // shaded right side
    for (const by of [top + 10, top + h - 14]) { rect(out, cx - w / 2 - 1, by, w + 2, 3, R, 6, z + 1); rect(out, cx - w / 2 - 1, by + 3, w + 2, 1, R, 3, z + 1); }
    out.push({ type: 'circle', x: cx - 1, y: top + h / 2, w: 11, ramp: R, step: B(3), normalMode: 'flat', z: z + 1 });
    out.push({ type: 'circle', x: cx - 1, y: top + h / 2, w: 7, ramp: LOOK.panel, step: B(4), normalMode: 'flat', z: z + 2 });
    out.push({ type: 'rbox', x: cx - 0.5, y: top + h / 2 - 1, w: 1, h: 3, r: 0, palette: '#ffb23d', normalMode: 'flat', z: z + 3, emissive: { color: '#ffb23d', k: 0.3 } });
    for (const lx of [cx - w / 2 + 3, cx + w / 2 - 7]) rect(out, lx, top + h, 4, H, R, 4, z - 1);
    for (let i = a; i < out.length; i++) tag(out[i]);
  }
  // Mid layer piece: a valve wheel on a pipe.
  function midValve(out, x, y, tag) {
    const a = out.length;
    rect(out, x - 6, y - 5, 12, 10, MID, 5, -48, { r: 1 });
    rect(out, x - 6, y - 5, 12, 2, MID, 7, -48);
    out.push({ type: 'ring', x, y, w: 17, h: 2, ramp: MID, step: B(6), normalMode: 'flat', z: -47 });
    rect(out, x - 7, y - 1, 14, 2, MID, 6, -47);
    rect(out, x - 2, y - 2, 4, 4, MID, 7, -46, { r: 1 });
    for (let i = a; i < out.length; i++) tag(out[i]);
  }

  function buildFar(out, tag) {
    // Wall traces (the anchor has thin routed lines on the back wall). Dark, so they show on every band
    // and on the lamp beam.
    const lines = [
      [[30, 40], [30, 96], [78, 96]], [[150, 0], [150, 58], [182, 90], [182, 150]], [[262, 20], [262, 120]],
      [[392, 0], [392, 70], [420, 98], [420, 170]], [[470, 60], [520, 60], [520, 130]], [[560, 0], [560, 44]],
      [[96, 150], [96, 200]], [[330, 90], [330, 140]],
    ];
    const t0 = out.length;
    for (const pl of lines) {
      for (let i = 0; i < pl.length - 1; i++) {
        const [x0, y0] = pl[i], [x1, y1] = pl[i + 1];
        const len = Math.hypot(x1 - x0, y1 - y0);
        out.push({ type: 'capsule', x: (x0 + x1) / 2, y: (y0 + y1) / 2, w: len + 2, h: 2, rot: Math.atan2(y1 - y0, x1 - x0), palette: '#0c1c26', normalMode: 'flat', z: -86 });
      }
      const e = pl[pl.length - 1];
      out.push({ type: 'circle', x: e[0], y: e[1], w: 5, palette: '#0c1c26', normalMode: 'flat', z: -85 });
    }
    for (let i = t0; i < out.length; i++) tag(out[i], 0.3);
    // Far layer (0.45): machine columns, and ducts with a hanging cabinet between them. Dark copper,
    // flat colours, no outline, no lamp light. The bay over the stage stays open for the beam.
    const p0 = out.length;
    // This layer moves up to 88 px against the level. No column may cross the beam at any camera place,
    // because the beam is on the wall behind it: columns stay out of world x 285 to 355.
    for (const bx of FAR_COLUMNS) farColumn(out, bx);
    farDuct(out, 62, 126, 22, 94);
    farDuct(out, 426, 518, 30, 472);
    for (let i = p0; i < out.length; i++) tag(out[i], 0.45);
    // Mid layer (0.7): copper pipes, valves and tanks between the far machines and the level. Lit by the lamps.
    const m0 = out.length;
    const mt = (r) => { r.height = 20; };
    const mid = (pts, th = 6) => pipe(out, pts, th, MID, 5, -50, mt);
    mid([[-20, 30], [34, 30], [34, 0]]);
    mid([[-20, 104], [22, 104], [22, 150], [-20, 150]]);
    mid([[176, 0], [176, 72]]);
    mid([[450, 0], [450, 36], [478, 36], [478, 150], [462, 150], [462, 216]]);
    mid([[620, 60], [580, 60], [580, 0]]);
    // A long feed line low on the wall, with an elbow down behind the deck at each end.
    mid([[52, 240], [52, 184], [206, 184], [206, 240]], 4);
    mid([[540, 240], [540, 176], [640, 176]], 4);
    for (const [x, y] of [[176, 72], [462, 204]]) block(out, x - 6, y - 4, 12, 8, { ramp: MID, base: 6, z: -48, mask: 'none', height: 20 });
    for (const [x, y] of [[478, 60], [478, 128], [22, 126], [100, 184], [160, 184], [590, 176]]) {
      const horiz = y === 184 || y === 176;
      block(out, x - (horiz ? 3 : 5), y - (horiz ? 4 : 3), horiz ? 6 : 10, horiz ? 8 : 6, { ramp: MID, base: 6, z: -48, mask: 'none', height: 20, lip: 1, under: 1 });
    }
    midValve(out, 478, 96, mt);
    midTank(out, 132, 108, 30, 58, mt);
    midTank(out, 596, 92, 26, 50, mt);
    for (let i = m0; i < out.length; i++) tag(out[i], 0.7);
  }

  function buildLevel(out) {
    const rects = mergeRects(room.w, room.h, (x, y) => room.tiles[y * room.w + x] === TILE.SOLID);
    const oneways = rowRuns(room.w, room.h, (x, y) => room.tiles[y * room.w + x] === TILE.ONEWAY);
    const RW = room.widthPx;
    for (const r of rects) {
      const px = r.x * T, py = r.y * T, pw = r.w * T, ph = r.h * T;
      const isPillar = (r.x === 0 || r.x + r.w === room.w) && r.h >= 8;
      if (isPillar) {
        // A flat-sided copper pillar with collars and a cyan window.
        const left = px === 0;
        block(out, px, -8, pw, H + 16, { base: 5, lip: 0, under: 0, z: 0, mask: ['outline', 'occluder'] });
        rect(out, left ? px + 4 : px + 3, -8, 3, H + 16, LOOK.copper, 6, 0, { mask: 'outline', material: 1 });
        rect(out, left ? px + pw - 7 : px + pw - 9, -8, 6, H + 16, LOOK.copper, 4, 0, { mask: 'outline', material: 1 });
        for (const cy of [18, 112, 198]) {
          block(out, px - 4, cy, pw + 8, 13, { base: 5, z: 3, under: 3 });
          rivet(out, px + 6, cy + 6, LOOK.copper, 5, 3); rivet(out, px + pw - 6, cy + 6, LOOK.copper, 5, 3);
          rect(out, px, cy + 13, pw, 3, LOOK.copperLo, 5, 1, { mask: 'outline', material: 1 });   // the collar shades the pillar under it
        }
        lampWindow(out, px + pw / 2, 72, 10, 34, 4);
        lampWindow(out, px + pw / 2, 160, 4, 9, 4, 0.7);
        inset(out, px + 9, 134, 14, 10, 1);
      } else if (ph > 20) {
        // The deck: a lit lip, a riveted face, a band of dark inset panels, then a dark underside.
        block(out, px, py, pw, ph + 8, { base: 4, lip: 2, under: 0, z: 0, mask: ['outline', 'occluder'], side: false });
        rect(out, px, py + 2, pw, 1, LOOK.copper, 6, 0, { mask: 'outline', material: 1 });
        rect(out, px, py + 13, pw, 2, LOOK.copperLo, 5, 0, { mask: 'outline', material: 1 });
        rect(out, px, py + 34, pw, 22, LOOK.copperLo, 5, 0, { mask: 'outline', material: 1 });
        rect(out, px, py + 34, pw, 1, LOOK.copper, 6, 0, { mask: 'outline', material: 1 });
        for (let x = px + 40; x + 46 <= px + pw - 32; x += 56) {
          inset(out, x, py + 18, 46, 11, 0);
          rivet(out, x - 5, py + 23, LOOK.copper, 5, 0);
        }
        for (let x = px + 44; x < px + pw - 32; x += 28) rivet(out, x, py + 8, LOOK.copper, 5, 0);
        // Struts under the deck.
        for (let x = px + 60; x < px + pw - 40; x += 112) {
          rect(out, x, py + 36, 10, 20, LOOK.copper, 4, 0, { mask: 'outline', material: 1 });
          rect(out, x, py + 36, 1, 20, LOOK.copper, 5, 0, { mask: 'outline', material: 1 });
        }
      }
    }
    // The stage (the anchor's centre piece): a drum, a plate rim, and a lit top face seen from a little above.
    const SX0 = 14 * T, SX1 = 26 * T, SY = 13 * T, SW = SX1 - SX0, SCX = (SX0 + SX1) / 2;
    block(out, SX0 + 6, SY + 7, SW - 12, 56, { base: 4, z: 2, lip: 0, under: 0, r: 2 });
    rect(out, SX0 + 7, SY + 7, SW - 14, 3, LOOK.copperLo, 5, 2, { mask: 'outline', material: 1 });      // the plate shades the drum
    rect(out, SX0 + 7, SY + 46, SW - 14, 17, LOOK.copperLo, 5, 2, { mask: 'outline', material: 1 });
    rect(out, SX0 + 7, SY + 46, SW - 14, 1, LOOK.copper, 6, 2, { mask: 'outline', material: 1 });
    for (let i = 0; i < 4; i++) inset(out, SX0 + 16 + i * 42, SY + 20, 34, 14, 2);
    for (let i = 0; i < 5; i++) rivet(out, SX0 + 11 + i * 42, SY + 27, LOOK.copper, 4, 2);
    for (let x = SX0 + 14; x < SX1 - 8; x += 21) rivet(out, x, SY + 14, LOOK.copper, 4, 2);
    for (let x = SX0 + 24; x < SX1 - 8; x += 21) rivet(out, x, SY + 41, LOOK.copper, 4, 2);
    // A round hatch on the drum.
    out.push({ type: 'circle', x: SX0 + 150, y: SY + 54, w: 15, ramp: LOOK.copper, step: B(5), normalMode: 'flat', mask: 'outline', material: 6, z: 3 });
    out.push({ type: 'ring', x: SX0 + 150, y: SY + 54, w: 11, h: 2, ramp: LOOK.copper, step: B(3), normalMode: 'flat', z: 4 });
    rect(out, SX0 + 148, SY + 49, 4, 2, LOOK.copper, 7, 4);
    // The rim of the plate: its edge, with a dark underside. The top face lies over its upper half.
    block(out, SX0, SY - 1, SW, 9, { base: 5, z: 4, lip: 0, under: 2, r: 2, mask: 'outline', material: 7 });
    for (let x = SX0 + 10; x < SX1 - 4; x += 24) rect(out, x, SY + 5, 2, 1, LOOK.copperLo, 5, 4, { mask: 'outline', material: 7 });
    // The top face: a flat octagon 10 px high (a disc seen from a little above). The walk line (SY) runs
    // through it, so the hero stands on the face, not on its far edge. A groove and a gold inner disc
    // are the rings of the anchor's stage. The pool of the stage lamp lights it in flat steps.
    const face = (hw, hh, cut, ramp, base, z) => out.push({
      type: 'poly', x: SCX, y: SY - 1, pts: [-hw, 0, -hw + cut, -hh, hw - cut, -hh, hw, 0, hw - cut, hh, -hw + cut, hh],
      ramp, step: B(base), normalMode: 'flat', mask: 'outline', material: 7, z,
    });
    // The z steps are under 0.25, so the outline pass draws no line between the rim, the face and its rings.
    face(SW / 2 - 1, 5, 10, LOOK.copper, 4, 4.05);
    face(SW / 2 - 17, 3, 7, LOOK.copper, 2, 4.1);
    face(SW / 2 - 21, 2, 6, GOLD, 4, 4.15);
    for (const dx of [-84, -56, -28, 28, 56, 84]) rect(out, SCX + dx - 1, SY - 5, 2, 1, LOOK.copperLo, 5, 4.2, { mask: 'outline', material: 7 });
    // Ramps up to the stage: a wedge with a lit slope edge.
    for (let y = 0; y < room.h; y++) for (let x = 0; x < room.w; x++) {
      const k = room.tiles[y * room.w + x];
      if (k !== TILE.SLOPE_R && k !== TILE.SLOPE_L) continue;
      const cx = x * T + T / 2, cy = y * T + T / 2, up = k === TILE.SLOPE_R;
      out.push({ type: 'poly', x: cx, y: cy, pts: up ? [-8, 8, 8, 8, 8, -8] : [-8, -8, -8, 8, 8, 8], ramp: LOOK.copper, step: B(4), normalMode: 'flat', mask: 'outline', material: 1, z: 1 });
      out.push({ type: 'poly', x: cx, y: cy, pts: up ? [-8, 8, 8, -8, 8, -5, -5, 8] : [-8, -8, 8, 8, 5, 8, -8, -5], ramp: LOOK.copper, step: B(6), normalMode: 'flat', mask: 'outline', material: 1, z: 1 });
    }
    // One way platforms: a flat copper plate on two brackets, with a cyan strip in its underside.
    for (const o of oneways) {
      const pw = o.w * T, px = o.x * T, py = o.y * T;
      block(out, px, py, pw, 7, { base: 5, z: 6, lip: 2, under: 2, mask: ['outline', 'occluder'], material: 8 });
      rect(out, px + 5, py + 7, pw - 10, 2, LOOK.cyan, 5, 7, { emissive: { color: CYAN, k: 0.8 } });
      for (const bx of [px + 2, px + pw - 5]) rect(out, bx, py + 7, 3, 4, LOOK.copperLo, 5, 6, { mask: 'outline', material: 8 });
      for (let x = px + 7; x < px + pw - 3; x += 12) rect(out, x, py + 3, 2, 1, LOOK.copperLo, 5, 6, { mask: 'outline', material: 8 });
    }
    // The probe that hangs over the stage (the anchor has it at the top centre). It ends in a lamp shade.
    // The bulb is the mouth of the cone light in the room data (LAMP). All of it is in front of the beam.
    const PZ = LAMP.beamZ + 50;
    pipe(out, [[LAMP.x - 12, -8], [LAMP.x - 12, 20], [LAMP.x, 20], [LAMP.x, LAMP.y - 14]], 6, LOOK.copperLo, 5, PZ, (r) => { r.mask = 'outline'; r.material = 9; r.z = PZ; });
    block(out, LAMP.x - 4, LAMP.y - 14, 8, 4, { base: 4, z: PZ + 1, lip: 1, under: 1, material: 9 });
    out.push({ type: 'poly', x: LAMP.x, y: LAMP.y - 5, pts: [-4, -5, 4, -5, 9, 4, -9, 4], ramp: LOOK.copper, step: B(3), normalMode: 'flat', mask: 'outline', material: 9, z: PZ + 1 });
    out.push({ type: 'poly', x: LAMP.x, y: LAMP.y - 5, pts: [-4, -5, -1, -5, -4, 4, -9, 4], ramp: LOOK.copper, step: B(5), normalMode: 'flat', mask: 'outline', material: 9, z: PZ + 1 });
    out.push({ type: 'rbox', x: LAMP.x, y: LAMP.y, w: 12, h: 2, r: 0, ramp: GOLD, step: B(7), normalMode: 'flat', z: PZ + 2, emissive: { color: '#ffd08a', k: 0.7 } });
    void RW;
  }

  // Near silhouettes at the frame edge. One flat colour, so no light changes them.
  function buildNear(out, tag) {
    const dark = '#04080c';
    const n = (r) => { out.push(r); tag(r, 1.25); };
    // Slack cables across the top edge.
    for (const bx of [70, 430, 760]) {
      n({ type: 'capsule', x: bx - 52, y: 3, w: 112, h: 5, rot: Math.PI / 12, palette: dark, normalMode: 'flat', z: 300 });
      n({ type: 'capsule', x: bx + 52, y: 3, w: 112, h: 5, rot: -Math.PI / 12, palette: dark, normalMode: 'flat', z: 300 });
      n({ type: 'rbox', x: bx, y: 18, w: 9, h: 7, r: 2, palette: dark, normalMode: 'flat', z: 300 });
    }
  }

  function buildStatic() {
    stBack = []; stLevel = []; stNear = []; moving = [];
    const tag = (r, f) => { r._bx = r.x; r._f = f; moving.push(r); };
    buildBackdrop(stBack);
    buildFar(stBack, tag);
    buildLevel(stLevel);
    buildNear(stNear, tag);
  }

  // Parallax: a layer with factor f follows f of the camera move. Whole px, so layers do not shimmer.
  function placeLayers() {
    const cx = Math.round(camera.x);
    for (let i = 0; i < moving.length; i++) { const r = moving[i]; r.x = r._bx + Math.round(cx * (1 - r._f)); }
  }

  // The floor under a point, for the contact shadow. Returns the y of the first walk surface, or -1.
  function floorUnder(x, y) {
    const tx = Math.floor(x / T);
    for (let ty = Math.max(0, Math.floor(y / T)); ty < room.h; ty++) {
      const k = world.tileAt(tx, ty);
      if (k === TILE.SOLID || k === TILE.ONEWAY) return ty * T;
      if (k === TILE.SLOPE_R) return ty * T + T - ((x - tx * T) | 0);
      if (k === TILE.SLOPE_L) return ty * T + ((x - tx * T) | 0);
    }
    return -1;
  }

  function chooseClip() {
    const s = ctrl.state;
    let want;
    if (s.rolling) want = 'roll';
    else if (!s.ground) want = hopT > 0 ? 'air_hop' : s.vy < -45 ? 'jump_up' : s.vy < 45 ? 'jump_apex' : 'fall';
    else if (landT > 0) want = 'land';
    else want = Math.abs(s.vx) > 15 ? 'run' : 'idle';
    if (want !== curClip) { anim.play(want, { blend: want === 'roll' ? 0.03 : 0.07 }); curClip = want; }
  }

  view.init = (c) => { ctx = c; setup(); };
  view.enter = (from) => {
    void from;
    // No room SDF and no occluders in this view. The camera sees the front faces of the deck and the stage.
    // A shadow marched in the picture plane falls on those faces and on the solid mass itself, which is wrong:
    // it gave dark streaks on the stage. Shadows here are drawn: the contact shadow and the shaded undersides.
    ctx.renderer.setRoomSDF(null);
    curClip = '';
    chooseClip();
    followCamera(true);
  };
  view.exit = () => {};
  view.world = null;

  function followCamera(snap) {
    const s = ctrl.state;
    lookAhead += ((s.facing * 36) - lookAhead) * 0.05;
    const tx = Math.max(0, Math.min(room.widthPx - W, s.x + lookAhead - W / 2));
    camera.target.x = tx; camera.target.y = 1;
    camera.x = snap ? tx : camera.x + (tx - camera.x) * 0.12;
    camera.y = 1;
  }

  view.update = (dt) => {
    tick++;
    const input = ctx.core.input;
    ctrl.step(input, world, dt);
    const s = ctrl.state;
    if (landT > 0) landT--;
    if (hopT > 0) hopT--;
    anim.setFacing(s.facing);
    chooseClip();
    anim.setOrigin(s.x, -s.y);
    anim.update(dt);
    // Cool sparks drift up through the hall. Most rise from the deck, as in the anchor.
    const rng = ctx.core.rng;
    if (tick % 3 === 0) {
      const px = camera.x + rng.float() * W;
      const low = rng.chance(0.6);
      parts.emit({ n: 1, x: px, y: low ? 170 + rng.float() * 50 : 30 + rng.float() * 150, vx: (rng.float() - 0.5) * 6, vy: -(5 + rng.float() * 11), life: [2, 4.5], size: rng.chance(0.3) ? 2 : 1, color: rng.chance(0.4) ? '#bff8ff' : CYAN, z: -30, emissive: { color: CYAN, k: 0.8 } });
    }
    parts.step(dt, null);
    followCamera(false);
  };

  view.draw = (r, alpha) => {
    const s = ctrl.state;
    placeLayers();
    dyn.length = 0;
    const p = renderPos(s.px, s.py, s.x, s.y, alpha);
    const pose = anim.pose();
    const org = { x: p.x, y: p.y };
    const hero = anim.toShapes(pose, org, { facing: s.facing, squash: s.squash, zBase: 100, biome: 'B1' });
    for (let i = 0; i < hero.length; i++) {
      const h = hero[i];
      // No lamp halo and no beam is drawn over the hero, so it stays readable next to a window.
      // That holds for the details too (bezel, cuff, pipe): a halo over them hid the visor frame and the antenna.
      if (h.mask === 'outline') h.mask = HERO_MASK; else if (h.mask === 'none') h.mask = HERO_NOGLOW;
      if (h.id === 'visorCore' && h.emissive) h.emissive = CORE_EM;
      else if (Array.isArray(h.mask) && h.mask.length === 2 && h.mask[1] === 'occluder') h.mask = HERO_MASK_OCC;
      dyn.push(h);
    }
    // Contact shadow: a dark line on the floor under the feet. It shrinks as the hero rises.
    const fy = floorUnder(p.x, p.y - 1);
    if (fy >= 0 && fy - p.y < 72) {
      const k = Math.max(0, fy - p.y);
      shadowRec.x = p.x; shadowRec.y = fy + 1; shadowRec.w = Math.max(6, 18 - (k >> 2) * 2);
      dyn.push(shadowRec);
    }
    lights.length = 0;
    for (let i = 0; i < room.lights.length; i++) lights.push(room.lights[i]);
    const hl = anim.toLights(pose, org, { facing: s.facing, biome: 'B1' });
    for (let i = 0; i < hl.length; i++) lights.push(hl[i]);
    // A small lamp that follows the hero, so the cream body never goes dark in a corner.
    fill.x = p.x; fill.y = p.y - 16;
    lights.push(fill);
    parts.draw(partRecs);
    for (let i = 0; i < partRecs.length; i++) dyn.push(partRecs[i]);
    partRecs.length = 0;
    if (view.extras) view.extras(dyn, lights);   // shell hook: ports, caches, messages (game.js)
    frame.camera.x = camera.x; frame.camera.y = camera.y; frame.time = tick / 60;
    r.begin(frame);
    r.drawShape(stBack);
    r.drawShape(stLevel);
    r.drawShape(dyn);
    r.drawShape(stNear);
    r.end();
  };

  view.state = () => {
    const s = ctrl.state;
    return {
      view: 'side', room: room.id, tick, seed: ctx.core.rng.seed,
      hero: { x: s.x, y: s.y, vx: Math.round(s.vx * 100) / 100, vy: Math.round(s.vy * 100) / 100, hp: s.hp, ground: s.ground, rolling: s.rolling, facing: s.facing, clip: curClip },
      camera: { x: camera.x, y: camera.y }, lights: room.lights.length + 2, particles: parts.count ?? 0, entities: [],
      doors: [], biome: 'B1',
    };
  };
  view.reset = () => { const sp = room.entities.find((e) => e.type === 'spawn'); ctrl.spawn(sp.x * T + T / 2, sp.y * T); };
  view.spawnAt = (x, y) => ctrl.spawn(x, y);
  view.hero = () => ctrl.state;
  view.staticCount = () => stBack.length + stLevel.length + stNear.length;
  return view;
}
