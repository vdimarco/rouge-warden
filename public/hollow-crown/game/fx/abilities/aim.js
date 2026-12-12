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

export const AIM_ALPHA = 1; // the decal fill dithers at 0.45 x alpha (half the pixels), so a lower alpha vanished on grass
const GROW = [0.3, 1]; // the second fill: from 0.3 of the size at castStart to the rim at the cast
const top = (v) => (Array.isArray(v) ? Math.max(...v) : v || 0);
const low = (v) => (Array.isArray(v) ? v[0] : v || 0);

// The ground mark of one ability: { shape, at, r, spread, width } or null (passives, and toggles with no windup).
export function aimShape(id) {
  const a = ABILITY_BY_ID[id];
  if (!a || a.target === 'passive') return null;
  // a toggle with a windup is a cast the other side sees coming: a small ring round the caster
  if (a.target === 'toggle') return top(a.castPoint) > 0 ? { shape: 'circle', at: 'origin', r: 1.5 } : null;
  const range = low(a.range), radius = low(a.radius);
  if (a.angle) return { shape: 'cone', at: 'origin', r: range || 4, spread: (low(a.angle) * Math.PI) / 360 };
  if (a.width) return { shape: 'line', at: 'origin', r: range || 6, width: low(a.width) };
  if (a.target === 'point' && radius) return { shape: 'circle', at: 'point', r: radius };
  if (a.target === 'point') return { shape: 'line', at: 'origin', r: 'reach', width: 0.6 }; // a blink: the way there
  if (a.target === 'direction') return { shape: 'line', at: 'origin', r: range || 3, width: 0.6 }; // a dash
  if (a.target === 'unit') {
    return /ally/.test(a.targetMask || '') ? { shape: 'circle', at: 'target', r: 1.5 } : { shape: 'line', at: 'origin', r: 'reach', width: 0.6 };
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
    { t: 0, dur, at: 'source', y: GLYPH_Y, hideUnseen: true, cull: 2, draw: glyphOf(s.shape) },
  ];
}

// R5 P5A: a glyph over the caster's head for the windup, in the side colour: a ring for a circle, a fan
// for a cone, an arrow along the aim for a line. The ground mark hides under a crowd and under the
// caster's own bright art; the glyph stands above both, so shape and side read in a teamfight.
// Prior art: overhead cast and threat icons in team games (the "!" over an enemy about to act in many
// action RPGs, and the ability icon over a caster in Heroes of the Storm's and Smite's cast bars). We
// take only the idea; the shapes and colours are ours (the side colours of player.js).
export const GLYPH_Y = 4; // clear of the head and the HP bar at every zoom (a tile up is 7 to 9 px)
// texel offsets on a 2-texel grid (each cell a 2x2 block), centred on (0, 0)
function cells(test) {
  const out = [];
  for (let gy = -4; gy <= 4; gy++) for (let gx = -4; gx <= 4; gx++) if (test(gx, gy)) out.push(gx * 2, gy * 2);
  return out;
}
const RING_CELLS = cells((x, y) => { const d = Math.hypot(x, y); return d > 2.9 && d < 4.2; });
const FAN_CELLS = cells((x, y) => y >= -4 && y <= 3 && (Math.abs(Math.abs(x) - (y + 4) * 0.55) < 0.6 || (y === 3 && Math.abs(x) <= 4)));
// 3x3 glowing blocks in the side colour (glowing held pixels are not shaded by the scene light, so they keep the side colour); the engine's 1 px outline gives the dark edge (a second, dark
// pass at the same depth hid the colour)
function blocks(pen, x, y, z, list, color) {
  for (let k = 0; k < list.length; k += 2) pen.bb(x, y, z, list[k], list[k + 1], color, 1, 3);
}
function seg(pen, x0, y, z0, x1, z1, c, add, size) {
  const n = Math.max(1, Math.ceil(Math.hypot(x1 - x0, z1 - z0) / pen.tw));
  for (let k = 0; k <= n; k++) pen.px(x0 + (x1 - x0) * k / n, y, z0 + (z1 - z0) * k / n, c, add, size);
}
function arrow(pen, x, y, z, I, color) {
  // along the aim in the world (so it points where the line goes), with a 2-texel stroke and a head
  const dx = I.dx || 1, dz = I.dz || 0, L = 0.9, hx = x + dx * L, hz = z + dz * L;
  const bx = hx - dx * 0.5, bz = hz - dz * 0.5, px = -dz * 0.42, pz = dx * 0.42;
  seg(pen, x - dx * L, y, z - dz * L, hx, hz, color, 1, 3);
  seg(pen, hx, y, hz, bx + px, bz + pz, color, 1, 3);
  seg(pen, hx, y, hz, bx - px, bz - pz, color, 1, 3);
}
const GLYPHS = {};
function glyphOf(shape) {
  if (GLYPHS[shape]) return GLYPHS[shape];
  const draw = shape === 'line'
    ? (pen, x, y, z, u, I) => arrow(pen, x, y, z, I, I.side)
    : (pen, x, y, z, u, I) => blocks(pen, x, y, z, shape === 'cone' ? FAN_CELLS : RING_CELLS, I.side);
  return (GLYPHS[shape] = draw);
}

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
