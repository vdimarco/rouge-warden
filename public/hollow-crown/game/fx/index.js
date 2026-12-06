// STUB made by GI at the start of round R1 so imports never fail.
// Owner: G6. Effect data (ARCHITECTURE 4.6) and the player for it.
// createFx({ rng, particles, reducedMotion }) -> {
//   play(id, at: { x, y, z, dx, dz, target, source, team }) -> handle,
//   onSimEvent(e), onAnimEvent(e),        // e as from ctx.events and the view's animEvents
//   update(dt, sink),                      // sink = { lights: [], decals: [], shake(px, s) }; GI hands lights and decals to the renderer
//   weather(id), clear()
// }. particles is the view's engine/render createParticles instance.
import { ABILITY_FX } from './abilities/index.js';
import { COMMON_FX } from './common.js';
import { DEATH_FX } from './deaths.js';
export const FX = { ...COMMON_FX, ...DEATH_FX, ...ABILITY_FX };
export function createFx() {
  return { play() { return -1; }, onSimEvent() {}, onAnimEvent() {}, update() {}, weather() {}, clear() {} };
}
export { createWeather } from './weather.js';
export { createLife } from './life.js';
