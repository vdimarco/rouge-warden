// Spell windups you can read (P4B, finding M-SPELLREAD). From the sim's `castStart` (the start of the
// cast point) to the cast, every active hero ability marks its ground shape: a circle at the point or
// round the caster, a cone or a line from the caster, or a line to a unit target. The marks use
// viewer-relative colours (player.js SIDE: ally teal, enemy red-orange), alpha 1 (the fill shows at 0.45). The marks are
// `bold` (player.js): from the first frame the fill and a thick dotted rim with a dark outline are at
// full size, and a second fill grows to the rim as the windup runs out, so the rim says where and the
// fill says when. R4 fix: the first marks grew from half size and a crowd on a bridge hid them.
//
// Prior art: ground telegraphs that start before the hit and fill toward the edge are the common
// readable pattern in action games (WildStar's telegraph system, "Telegraphs" dev speak, 2013; the
// filling circle and cone in Guild Wars 2 and Lost Ark boss attacks). Colour by side, not by caster
// art, follows team-relative colour in team games (ally blue / enemy red health bars in most MOBAs).
// We take only the idea: our shapes, timing and palette are our own.
//
// Shapes and sizes come from the ability data (content/abilities.js, the same rule as abilityInfo:
// angle -> cone, width -> line, radius -> circle), so a balance change moves the mark with it.
import { ABILITY_BY_ID } from '../../content/abilities.js';
import { CONFIG } from '../../../engine/core/config.js';

export const AIM_ALPHA = 1; // the decal fill dithers at 0.45 x alpha (half the pixels), so a lower alpha vanished on grass
const GROW = [0.3, 1]; // the second fill: from 0.3 of the size at castStart to the rim at the cast
const top = (v) => (Array.isArray(v) ? Math.max(...v) : v || 0);
const low = (v) => (Array.isArray(v) ? v[0] : v || 0);

// The ground mark of one ability: { shape, at, r, spread, width } or null (passives, and toggles with no windup).
export function aimShape(id) {
  const a = ABILITY_BY_ID[id];
  if (!a || a.target === 'passive') return null;
  // a toggle with a windup is a cast the other side sees coming: a small ring round the caster
  if (a.target === 'toggle') return top(a.castPoint) > 0 ? { shape: 'circle', at: 'origin', r: 2 } : null;
  const range = low(a.range), radius = low(a.radius);
  if (a.angle) return { shape: 'cone', at: 'origin', r: range || 4, spread: (low(a.angle) * Math.PI) / 360 };
  if (a.width) return { shape: 'line', at: 'origin', r: range || 6, width: low(a.width) };
  if (a.target === 'point' && radius) return { shape: 'circle', at: 'point', r: radius };
  if (a.target === 'point') return { shape: 'line', at: 'origin', r: 'reach', width: 0.6 }; // a blink: the way there
  if (a.target === 'direction') return { shape: 'line', at: 'origin', r: range || 3, width: 0.6 }; // a dash
  if (a.target === 'unit') {
    return /ally/.test(a.targetMask || '') ? { shape: 'circle', at: 'target', r: 2 } : { shape: 'line', at: 'origin', r: 'reach', width: 0.6 };
  }
  return { shape: 'circle', at: 'origin', r: radius || 1.5 }; // round the caster
}

// The windup parts of one ability (from castStart; the cast stops them).
export function aimParts(id) {
  const s = aimShape(id);
  if (!s) return null;
  const a = ABILITY_BY_ID[id], dur = top(a.castPoint) + 0.05;
  const decal = { shape: s.shape, r: s.r, color: 'side', alpha: AIM_ALPHA, rim: true, bold: true, grow: GROW };
  if (s.spread) decal.spread = s.spread;
  if (s.width) decal.width = s.width;
  return [
    { t: 0, dur, at: s.at, decal, cull: typeof s.r === 'number' ? s.r + 1 : 12 },
    { t: 0, dur, at: 'source', y: glyphY(id), hideUnseen: true, cull: 2, draw: glyphOf(s.shape) },
  ];
}

// R6 P6A: a short cast (melee or round the caster: reach or radius up to SHORT tiles) has its ground mark
// under the crowd it hits, so its glyph is the only thing that reads. It stands higher, clear of the HP
// bar and the three lanes of hit numbers (hitfeel.js: 4 + 2 x 6 px over the bar, plus the pop).
export const GLYPH_Y_SHORT = 7.4;
const SHORT = 4.5;
export function glyphY(id) {
  const a = ABILITY_BY_ID[id];
  if (!a) return GLYPH_Y;
  const reach = Math.max(low(a.range), a.target === 'none' || a.target === 'toggle' ? low(a.radius) : 0);
  return reach <= SHORT ? GLYPH_Y_SHORT : GLYPH_Y;
}

// R5 P5A: a glyph over the caster's head for the windup, in the side colour: a ring for a circle, a fan
// for a cone, an arrow along the aim for a line. The ground mark hides under a crowd and under the
// caster's own bright art; the glyph stands above both, so shape and side read in a teamfight.
// Prior art: overhead cast and threat icons in team games (the "!" over an enemy about to act in many
// action RPGs, and the ability icon over a caster in Heroes of the Storm's and Smite's cast bars). We
// take only the idea; the shapes and colours are ours (the side colours of player.js).
// R5 fix: a bigger glyph on a dark side-coloured plate, lifted clear of the head, the HP bar and most hit
// numbers. The R5 glyph (2-texel cells of 3x3 blocks) hid under Brannoc's head and bar in a crowd.
// The plate is the glyph's outline one cell wide, in the dark side colour (player.js SIDE_DARK), so the
// shape reads over bright art and over grass alike, and every plate pixel still counts as the side colour.
// Prior art for the dark keyline round a bright icon: sprite and icon outlines in pixel art ("selout" and
// the 1 px dark keyline, Pixel Logic by Michal Dvorak, 2018); world-space overhead icons with a plate,
// as in the ping and threat markers of team games. The shapes and colours are ours.
export const GLYPH_Y = 5.6; // tiles over the caster's feet: the plate's bottom clears the HP bar and the first row of hit numbers
const CELL = 3; // texels a cell; each cell is a (CELL + 1) block, so neighbours overlap by a texel (no gap from rounding)
// cell list -> texel offsets of the glyph and its plate (the 8-neighbour ring round the glyph cells, and
// `inner` cells: the ring's hole is plate too, a dark centre that reads as an O)
function glyphCells(test, R = 3, inner = null) {
  const on = new Set(), glyph = [], plate = [];
  for (let gy = -R; gy <= R; gy++) for (let gx = -R; gx <= R; gx++) if (test(gx, gy)) { on.add(gx + ',' + gy); glyph.push(gx * CELL, gy * CELL); }
  for (let gy = -R - 1; gy <= R + 1; gy++) for (let gx = -R - 1; gx <= R + 1; gx++) {
    if (on.has(gx + ',' + gy)) continue;
    let near = false;
    for (let j = -1; j <= 1 && !near; j++) for (let i = -1; i <= 1; i++) if (on.has(gx + i + ',' + (gy + j))) { near = true; break; }
    if (near || (inner && inner(gx, gy))) plate.push(gx * CELL, gy * CELL);
  }
  // R6 P6A: a second plate ring one cell round the plate (the `line` cells), so the plate keeps its edge over
  // bright numbers, bars and the other side's colour. R6 P6A fix: drawn in the dark side colour, not
  // near-black: the renderer's own outline ink already draws a black edge round it, and a black keyline
  // inside that doubled the black and left a phone frame's mark under half side colour (fenna.q 48%).
  const onP = new Set(); for (let k = 0; k < plate.length; k += 2) onP.add(plate[k] / CELL + ',' + plate[k + 1] / CELL);
  const line = [];
  for (let gy = -R - 2; gy <= R + 2; gy++) for (let gx = -R - 2; gx <= R + 2; gx++) {
    const key = gx + ',' + gy;
    if (on.has(key) || onP.has(key)) continue;
    let near = false;
    for (let j = -1; j <= 1 && !near; j++) for (let i = -1; i <= 1; i++) { const n = gx + i + ',' + (gy + j); if (onP.has(n)) { near = true; break; } }
    if (near) line.push(gx * CELL, gy * CELL);
  }
  return { glyph, plate, line };
}
const RING = glyphCells((x, y) => { const d = Math.hypot(x, y); return d > 1.9 && d < 3.3; }, 3, (x, y) => Math.hypot(x, y) <= 1.9);
// a fan: a solid wedge opening upward from a point (an outlined wedge read as a cup)
const FAN = glyphCells((x, y) => Math.abs(x) <= (y + 3) * 0.5 + 0.3);
// distance from (px, py) to the segment (ax, ay)-(bx, by)
function segDist(px, py, ax, ay, bx, by) {
  const vx = bx - ax, vy = by - ay, t = Math.max(0, Math.min(1, ((px - ax) * vx + (py - ay) * vy) / (vx * vx + vy * vy || 1)));
  return Math.hypot(px - ax - vx * t, py - ay - vy * t);
}
// an arrow along the aim as seen on screen (+x right, +z down the screen by sin 50, y up), in 8 steps (45 degree arrows sit cleanly on the cell grid)
const ARROWS = [];
const SIN50 = Math.sin((50 * Math.PI) / 180);
function arrowOf(dx, dz) {
  const sx = dx, sy = -dz * SIN50, k = (Math.round((Math.atan2(sy, sx) / (2 * Math.PI)) * 8) + 8) % 8;
  if (ARROWS[k]) return ARROWS[k];
  const a = (k / 8) * 2 * Math.PI, ux = Math.cos(a), uy = Math.sin(a), L = 3.2;
  // a shaft and a filled head (a thin barb is lost on a 3-texel cell grid)
  return (ARROWS[k] = glyphCells((x, y) => {
    const along = x * ux + y * uy, across = Math.abs(-x * uy + y * ux);
    if (along > 0.3 && along <= L && across <= (L - along) * 1.0 + 0.15) return true;
    return along >= -L && along <= 0.6 && across < 0.62;
  }));
}
// Glowing blocks (glowing held pixels are not shaded by the scene light, so both keep the side colours).
// The cells step along the screen's up axis in the world (up and away from the camera, so every cell has
// the same depth): stepped in plain height, each row was nearer the camera than the one below, and the
// composite drew its outline ink under every row (a striped glyph). The plate sits a little further back,
// so where a glyph block and a plate block overlap the glyph wins.
const PITCH = (CONFIG.pitchDeg * Math.PI) / 180, UPY = Math.cos(PITCH), UPZ = -Math.sin(PITCH);
const BACK = 0.06; // tiles along the view (0, -sin, -cos): the plate behind the glyph
function cellsAt(pen, x, y, z, G, side, dark) {
  const tw = pen.tw, P = G.plate, L = G.glyph, K = G.line;
  const by = y - BACK * Math.sin(PITCH), bz = z - BACK * Math.cos(PITCH);
  const ky = y - 2 * BACK * Math.sin(PITCH), kz = z - 2 * BACK * Math.cos(PITCH);
  for (let k = 0; k < K.length; k += 2) { const v = K[k + 1] * tw; pen.px(x + K[k] * tw, ky + v * UPY, kz + v * UPZ, dark, 1, CELL + 1); }
  for (let k = 0; k < P.length; k += 2) { const v = P[k + 1] * tw; pen.px(x + P[k] * tw, by + v * UPY, bz + v * UPZ, dark, 1, CELL + 1); }
  for (let k = 0; k < L.length; k += 2) { const v = L[k + 1] * tw; pen.px(x + L[k] * tw, y + v * UPY, z + v * UPZ, side, 1, CELL + 1); }
}
const GLYPHS = {};
function glyphOf(shape) {
  if (GLYPHS[shape]) return GLYPHS[shape];
  const draw = shape === 'line'
    ? (pen, x, y, z, u, I) => cellsAt(pen, x, y, z, arrowOf(I.dx || 1, I.dz || 0), I.side, I.sideDark || '#0b0e24')
    : (pen, x, y, z, u, I) => cellsAt(pen, x, y, z, shape === 'cone' ? FAN : RING, I.side, I.sideDark || '#0b0e24');
  return (GLYPHS[shape] = draw);
}
export const GLYPH_CELLS = { RING, FAN, arrowOf }; // for the node check

// Add the windup mark to every active hero ability in `fx` (ids `<hero>.q|w|e|r`): the mark is its own
// effect `<id>:aim` (windup: the cast stops it), played by `<id>:windup` on castStart. A hero's own
// windup (Lens Beam's bead, Lampsnuffer's dive) keeps its parts and length and gains the play part.
export function withAims(fx) {
  const out = { ...fx };
  for (const id of Object.keys(fx)) {
    if (!/^[a-z]+\.[qwer]$/.test(id)) continue;
    const parts = aimParts(id);
    if (!parts) continue;
    const w = id + ':windup', had = out[w];
    out[id + ':aim'] = { id: id + ':aim', windup: true, aim: true, parts };
    const play = { t: 0, play: id + ':aim', at: 'target', keepOrigin: true }; // the child keeps the target and origin
    out[w] = had ? { ...had, windup: true, parts: [...had.parts, play] } : { id: w, windup: true, parts: [play] };
  }
  return out;
}
