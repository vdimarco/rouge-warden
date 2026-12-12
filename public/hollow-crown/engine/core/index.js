// Public API of engine/core (ARCHITECTURE 2.1).
export { CONFIG } from './config.js';
export { QUALITY, pickQuality, createAutoQuality } from './quality.js';
export { createLoop } from './loop.js';
export { createRng, prdChance, hashSeed } from './rng.js';
export { v2, v3, q4, m4, sinT, cosT, atan2T, clamp, lerp, smoothstep, angleDiff, wrapAngle, quantize, PI, TAU } from './math.js';
export { createEvents } from './events.js';
export { createPool, growTyped } from './pool.js';
export { hex, toOklab, oklabDist, mix } from './color.js';
export { createLog } from './log.js';
