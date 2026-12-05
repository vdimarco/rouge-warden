// render/light/gi.js: the GI interface. Lane D.
// Two tiers behind one shape (SYNTHESIS 1.4 item 4):
//   'flood'     giFlood.js     144x88 occlusion-aware flood, RGBA8. Ships first, works without float targets.
//   'cascades'  giCascades.js  radiance cascades (G8), RGBA16F. Quality 'high'.
//
//   GI = { tier, run(g2Emissive, sdf, ambient: Float32Array), bind(unitBase), tex, draws }
//   run   computes emissive + ambient light for the padded view. `ambient` is linear rgb.
//   bind  binds the result on texture units unitBase and unitBase + 1 for the composite pass:
//           flood:    both units hold the 144x88 texture; radiance = t.rgb^2 * GI_RANGE
//           cascades: unitBase = fluence (radiance = t.rgb^2), unitBase + 1 = mean direction in rg
//
// Wiring: add giProgramDefs() to createProgramSet (both tiers, three programs), then
// createGI(ctx, registry, programs, quality.gi). To switch tier at run time create both once and
// pick per frame; each tier owns its own targets.

import { createGIFlood, giFloodProgramDefs, GI_RANGE } from './giFlood.js';
import { createGICascades, giCascadesProgramDefs } from './giCascades.js';

export { GI_RANGE };

/** Program definitions for both tiers. */
export function giProgramDefs() { return giFloodProgramDefs().concat(giCascadesProgramDefs()); }

/**
 * @param {import('../../gl/context.js').GLContext} ctx
 * @param {object} registry
 * @param {object} programs
 * @param {'flood'|'cascades'} tier 'cascades' falls back to 'flood' when float targets are missing
 * @returns {GI}
 */
export function createGI(ctx, registry, programs, tier) {
  if (tier === 'cascades' && ctx.caps.float) return createGICascades(ctx, registry, programs);
  if (tier !== 'flood' && tier !== 'cascades') throw new Error(`gi: unknown tier '${tier}'`);
  return createGIFlood(ctx, registry, programs);
}
