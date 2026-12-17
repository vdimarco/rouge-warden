// The Lantern wells and Beacon stones in the world (P5C, R5 carry-over): two prop recipes and their
// places, at the spots content/objectives.js gives the rules and the minimap.
// Each reads at the default zoom as a shape of its own, about 2 tiles across (at least 12 low-res px
// at 1280x720 and 390x844; qa/hollow-crown/objectives-world.e2e.mjs):
//   lantern-well   a round stone well on a plinth that stands in the river, under a wooden arch with a
//                  lantern hung from the beam. The plinth goes 0.8 tiles under the water line.
//   beacon-stone   a tall standing stone with a carved band and a pale crystal on top, on a round step,
//                  with two low side stones.
// Their state (a lit well, a taken stone) is a light and a ground ring in the state's colour, drawn
// each frame by game/view/objective-marks.js.
// objectiveProps(objectives) -> [{ recipe, at: [x, z], yaw, scale, y }] (y: the plinth sits at 0 on water)
import { PROP_PALETTE } from '../models/props/_palette.js';

export const LANTERN_WELL = {
  id: 'lantern-well', kind: 'prop', displayHeight: 3.4, materials: { stone: 'stone', wood: 'wood', glass: 'glass' }, palette: PROP_PALETTE,
  parts: [
    { name: 'plinth', op: 'cylinder', r: 1.3, h: 1.0, seg: 10, at: [0, -0.4, 0], material: 'stone', color: '#48464c',
      paint: { pattern: 'bricks', colors: ['#48464c', '#352f41'], scale: 0.4, rowHeight: 0.25, round: true, radius: 1.3 } },
    { name: 'wall', op: 'lathe', seg: 10, profile: [[1.0, 0.1], [1.0, 0.8], [0.74, 0.8], [0.74, 0.5], [0, 0.5]], material: 'stone', color: '#8e8a86',
      paint: { pattern: 'bricks', colors: ['#8e8a86', '#5d605c'], scale: 0.35, rowHeight: 0.2, round: true, radius: 1.0 } },
    { name: 'water', op: 'cylinder', r: 0.72, h: 0.04, seg: 10, at: [0, 0.6, 0], material: 'glass', color: '#1f3a5a' },
    { name: 'post-l', op: 'box', size: [0.16, 1.7, 0.16], at: [-0.88, 1.55, 0], material: 'wood', color: '#3a2a20' },
    { name: 'post-r', op: 'box', size: [0.16, 1.7, 0.16], at: [0.88, 1.55, 0], material: 'wood', color: '#3a2a20' },
    { name: 'beam', op: 'box', size: [2.1, 0.18, 0.2], at: [0, 2.4, 0], material: 'wood', color: '#6a4a30' },
    { name: 'chain', op: 'box', size: [0.05, 0.3, 0.05], at: [0, 2.15, 0], material: 'wood', color: '#352f41' },
    { name: 'lantern', op: 'box', size: [0.34, 0.42, 0.34], at: [0, 1.8, 0], material: 'glass', color: '#ffd27a', emissive: 0.5 },
    { name: 'lantern-cap', op: 'cone', r: 0.28, h: 0.18, seg: 4, at: [0, 2.08, 0], rot: [0, 45, 0], material: 'wood', color: '#352f41' },
  ],
};

export const BEACON_STONE = {
  id: 'beacon-stone', kind: 'prop', displayHeight: 3.4, materials: { stone: 'stone', glass: 'glass' }, palette: PROP_PALETTE,
  parts: [
    { name: 'step', op: 'cylinder', r: 1.15, h: 0.3, seg: 8, at: [0, 0.15, 0], material: 'stone', color: '#48464c' },
    { name: 'stone', op: 'roundBox', size: [0.8, 2.5, 0.55], r: 0.12, at: [0, 1.5, 0], material: 'stone', color: '#5d605c',
      bands: [{ y: [1.45, 1.7], color: '#979779' }, { y: [0.35, 0.5], color: '#48464c' }] },
    { name: 'crystal', op: 'cone', r: 0.34, h: 0.7, seg: 4, at: [0, 3.05, 0], rot: [0, 45, 0], material: 'glass', color: '#c8fff4', emissive: 0.45 },
    { name: 'crystal-foot', op: 'cone', r: 0.34, h: 0.3, seg: 4, at: [0, 2.85, 0], rot: [180, 45, 0], material: 'glass', color: '#a8e0e8', emissive: 0.3 },
    { name: 'side-l', op: 'roundBox', size: [0.45, 0.8, 0.4], r: 0.08, at: [-0.85, 0.55, 0.2], rot: [0, 0, 10], material: 'stone', color: '#8e8a86' },
    { name: 'side-r', op: 'roundBox', size: [0.4, 0.6, 0.4], r: 0.08, at: [0.8, 0.45, -0.25], rot: [0, 20, -8], material: 'stone', color: '#8e8a86' },
  ],
};

export const OBJECTIVE_RECIPES = { 'lantern-well': LANTERN_WELL, 'beacon-stone': BEACON_STONE };

// objectives: content/objectives.js OBJECTIVES ({ wells, beacons }). Both stones face the map's centre.
export function objectiveProps(objectives) {
  const out = [];
  for (const o of objectives.wells || []) out.push({ recipe: 'lantern-well', at: [o.at[0], o.at[1]], yaw: Math.PI / 4, scale: 1 });
  for (const o of objectives.beacons || []) out.push({ recipe: 'beacon-stone', at: [o.at[0], o.at[1]], yaw: Math.atan2(64 - o.at[0], 64 - o.at[1]), scale: 1 });
  return out;
}
