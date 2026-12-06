// Structure models (package G2c): one recipe per file in this folder (ARCHITECTURE 4.1). Pure data, runs in node.
// IDS: the recipe ids GI looks up. They are the model names of content/structures.js
// (STRUCTURES[id].models[faction], `<structure>-<faction>`), so GI finds each one there.
// RECIPES[id] = the recipe. Every recipe has `stages` (66, 33, 0) and `variants.holdFast` (the shell).
// structureLights() gives the lights to draw for a building at a damage stage and time of day: the
// recipe lights dimmed per stage, plus the brazier beam of the Emberhold towers at night.
import watchEmberhold from './watch-emberhold.js';
import keepEmberhold from './keep-emberhold.js';
import gateEmberhold from './gate-emberhold.js';
import spireEmberhold from './spire-emberhold.js';
import crownstoneEmberhold from './crownstone-emberhold.js';
import fountainEmberhold from './fountain-emberhold.js';
import shopEmberhold from './shop-emberhold.js';
import watchVeilwood from './watch-veilwood.js';
import keepVeilwood from './keep-veilwood.js';
import gateVeilwood from './gate-veilwood.js';
import spireVeilwood from './spire-veilwood.js';
import crownstoneVeilwood from './crownstone-veilwood.js';
import fountainVeilwood from './fountain-veilwood.js';
import shopVeilwood from './shop-veilwood.js';
import { STAGES, STAGE_LIGHT, stageFor } from './_common.js';

export { STAGES, STAGE_LIGHT, stageFor };

const LIST = [watchEmberhold, keepEmberhold, gateEmberhold, spireEmberhold, crownstoneEmberhold, fountainEmberhold, shopEmberhold,
  watchVeilwood, keepVeilwood, gateVeilwood, spireVeilwood, crownstoneVeilwood, fountainVeilwood, shopVeilwood];
export const IDS = Object.freeze(LIST.map((r) => r.id));
export const RECIPES = Object.fromEntries(LIST.map((r) => [r.id, r]));

// Lights of one building. built: buildRecipe(recipe) (lights and sockets in model units).
// o: { stage: 100|66|33|0, t: seconds, nightness: 0..1 (engine/light moods sample) }.
// -> out, filled with { at: [x, y, z] (model units), color, radius (tiles), intensity, steps, flicker,
// pulse, pulseDepth, beam }. The objects in `out` are reused between calls (no garbage per frame).
// The beam (recipe.beam): `count` pools on the ground along a line from the lantern that turns once
// every `period` seconds; it shows only when nightness is over 0.5 and grows to full by 0.9.
export function structureLights(recipe, built, o = {}, out = []) {
  const stage = o.stage ?? 100, k = STAGE_LIGHT[stage] ?? 1, night = o.nightness ?? 0, t = o.t ?? 0;
  let n = 0;
  const slot = () => (out[n] || (out[n] = { at: [0, 0, 0] }));
  if (k > 0) for (const l of built.lights) {
    const s = slot();
    s.at[0] = l.at[0]; s.at[1] = l.at[1]; s.at[2] = l.at[2];
    s.color = l.color; s.radius = l.radius; s.intensity = (l.intensity ?? 1) * k; s.steps = l.steps || 3;
    s.flicker = l.flicker || 0; s.pulse = l.pulse || 0; s.pulseDepth = l.pulseDepth; s.beam = false;
    n++;
  }
  const b = recipe.beam;
  if (b && k > 0 && night > 0.5) {
    const so = built.sockets[b.socket], scale = built.displayScale || 1;
    const a = (t / b.period) * Math.PI * 2 + (b.phase || 0), c = Math.cos(a), sn = Math.sin(a);
    const fade = Math.min(1, (night - 0.5) / 0.4);
    for (let i = 0; i < b.count; i++) {
      const d = (b.start + ((b.length - b.start) * i) / Math.max(1, b.count - 1)) / scale, s = slot();
      s.at[0] = so.at[0] + c * d; s.at[1] = 0.1; s.at[2] = so.at[2] + sn * d;
      s.color = b.color; s.radius = b.radius; s.intensity = b.intensity * k * fade; s.steps = b.steps;
      s.flicker = 0; s.pulse = 0; s.pulseDepth = undefined; s.beam = true;
      n++;
    }
  }
  out.length = n;
  return out;
}
