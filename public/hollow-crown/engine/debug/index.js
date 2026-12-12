// engine/debug (package EI): perf HUD, pass and overlay toggles, limits log.
// createDebug({ renderer, lighting }) -> { frames, flags, set(flags), toggleKey(code), hud(ui, layout, stats), decals(src), limits() }
// Flags: palette, outlines, glow, shadows, lights, fog, dither, pass (renderer and lighting), stressLights
// (lighting: n extra test lights), hud,
// lightRadii, units, hash (overlays), nav, flow, ai (kept for game packages; drawn when they give data).
import { createFrameStats } from './perf.js';
import { limitsOf, limitLines } from './limits.js';
import { overlayDecals } from './overlays.js';
import { drawPerfHud } from './hud.js';

export { createFrameStats } from './perf.js';
export { limitsOf, limitLines } from './limits.js';
export { overlayDecals } from './overlays.js';
export { drawPerfHud } from './hud.js';

const RENDER_FLAGS = ['palette', 'outlines', 'glow', 'shadows', 'lights', 'fog', 'dither', 'pass', 'wind', 'bars', 'passTimes', 'viewCull', 'shadowCache', 'teamRims', 'hiddenHeroes'];
// stressLights: n extra test lights over the view (perf checks at 128 lights; R0b CR-perf 6).
const LIGHT_FLAGS = ['shadows', 'lights', 'fog', 'clouds', 'stressLights'];
// F-keys while `?debug` or `?test` is on (code -> flag).
export const DEBUG_KEYS = { F1: 'hud', F2: 'palette', F3: 'outlines', F4: 'glow', F6: 'shadows', F7: 'fog', F8: 'lightRadii', F9: 'units' };
const PASS_CYCLE = [null, 'albedo', 'normal', 'id', 'depth', 'lit', 'glow', 'edges', 'water'];

export function createDebug({ renderer, lighting } = {}) {
  const frames = createFrameStats(300);
  // units (F9) is the unit overlay. drawUnits, drawTerrain, drawProps (default on) leave those groups out
  // of the frame, so the G-buffer and shadow costs can be split (R1 CR-perf 12; the app wires them).
  const flags = { hud: false, stressLights: 0, lightRadii: false, units: false, hash: false, nav: false, flow: false, ai: false,
    drawUnits: true, drawTerrain: true, drawProps: true, ...(renderer ? renderer.setDebug({}) : {}) };
  const scratch = [];
  const dbg = {
    frames, flags,
    set(f = {}) {
      Object.assign(flags, f);
      const r = {}, l = {};
      for (const k of Object.keys(f)) { if (RENDER_FLAGS.includes(k)) r[k] = f[k]; if (LIGHT_FLAGS.includes(k)) l[k] = f[k]; }
      if (renderer && Object.keys(r).length) Object.assign(flags, renderer.setDebug(r));
      if (lighting && Object.keys(l).length) lighting.setDebug(l);
      return { ...flags };
    },
    toggleKey(code) {
      if (code === 'F5') { const i = PASS_CYCLE.indexOf(flags.pass ?? null); return dbg.set({ pass: PASS_CYCLE[(i + 1) % PASS_CYCLE.length] }); }
      const k = DEBUG_KEYS[code];
      return k ? dbg.set({ [k]: !flags[k] }) : null;
    },
    hud(ui, layout, s) { return flags.hud ? drawPerfHud(ui, layout, s) : null; },
    decals(src) { return overlayDecals(flags, src, scratch); },
    limits() { return renderer ? limitsOf(renderer.caps) : null; },
    limitLines() { return renderer ? limitLines(renderer.caps) : []; },
  };
  return dbg;
}
