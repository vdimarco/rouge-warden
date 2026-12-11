import { MODELS, TABLES } from './match_harness.mjs';
const b = MODELS.build(MODELS.recipes.brannoc, { rig: TABLES.brannoc, lod: 0 });
console.log(Object.keys(b), b.displayHeight, b.displayScale);
const m = b.mesh; console.log(Object.keys(m)); for (const k of Object.keys(m)) { const v = m[k]; console.log(k, v && v.constructor && v.constructor.name, v && v.length); }
