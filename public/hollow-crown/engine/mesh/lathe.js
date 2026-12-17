// Lathe: spin a profile [[r, y], ...] (bottom to top) around +Y (ARCHITECTURE 2.5).
// For towers, pots, kilns, lanterns and cage bars. Points with r = 0 become poles.
// cap: close the bottom and top rings with flat faces. twist: degrees turned from bottom to top.
// offset: turn the whole ring by this many segments (0.5 puts a flat side toward +Z, the camera).
// split: columns per facet (flat, see build.js revolve), for paint patterns.
import { revolve } from './build.js';

export function lathe(profile, seg = 8, { cap = true, twist = 0, offset = 0, split = 1 } = {}) {
  if (!Array.isArray(profile) || profile.length < 2) throw new Error('lathe: profile needs 2 or more points');
  const prof = profile.map(([r, y]) => [Math.max(0, r), y]);
  return revolve(prof, seg, { cap, twist, start: (offset * 2 * Math.PI) / seg, split }).finish();
}
