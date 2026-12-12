// Public API of engine/ai (ARCHITECTURE 2.8): utility scoring, behavior trees, influence map, lane rules.
export { curve, createBrain, scoreOptions } from './utility.js';
export { seq, sel, cond, act, timer, invert, tick } from './bt.js';
export { createInfluence } from './influence.js';
export { laneAcquire, towerAcquire, useLaneRules } from './lane.js';
