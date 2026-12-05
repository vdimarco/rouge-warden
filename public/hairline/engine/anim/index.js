// Animation entry (API.md section 6). Exports are exact names from the contract.

import { loadRig } from './rig.js';
import { createAnimator } from './animator.js';
import { getRigData, RIG_IDS, HERO_RIGS, ENEMY_RIGS, BOSS_RIGS } from './data/index.js';

export { loadRig, createAnimator, getRigData, RIG_IDS, HERO_RIGS, ENEMY_RIGS, BOSS_RIGS };
export { buildShapes, buildLights, buildSolid, recordBounds } from './shapes.js';
export { createSpring, createChain } from './secondary.js';
export { twoBone, fabrik } from './ik.js';
export { rasterize, coverStats, ascii } from './raster.js';
export { createHitStop, createTrauma, createSquash, createWhip } from './fx.js';
export { EASE } from './math.js';

// Load one built-in rig by id.
export function loadBuiltinRig(id) { return loadRig(getRigData(id)); }
// Load all built-in rigs. Returns { id: Rig }.
export function loadAllRigs() { const o = {}; for (const id of RIG_IDS) o[id] = loadBuiltinRig(id); return o; }
