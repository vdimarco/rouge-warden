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

// The ground mark of one ability: { shape, at, r, spread, width } or null (passives and toggles).
export function aimShape(id) {
  const a = ABILITY_BY_ID[id];
  if (!a || a.target === 'passive' || a.target === 'toggle') return null;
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
  return [{ t: 0, dur, at: s.at, decal, cull: typeof s.r === 'number' ? s.r + 1 : 12 }];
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
