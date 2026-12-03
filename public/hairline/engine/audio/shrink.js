// The sound of the shrink zoom. Pure math. Runs in node.
// A Shepard tone (Shepard, 1964): sine partials one octave apart under a fixed bell-shaped loudness curve. All partials
// glide down together. A partial that leaves at the bottom comes back at the top, where it is silent. The ear hears a
// tone that falls for as long as the zoom runs. The glide is tied to the scale of the picture: one decade of zoom is
// OCT_PER_DECADE octaves, so the same scale always has the same sound, and the way up plays the tone rising.
// A tick sounds each time the ladder marker of the descent HUD passes a ladder stop.
import { n } from './notes.js';

export const PARTIALS = 6;
export const OCT_PER_DECADE = 1.5;
export const REF_NM_PER_PX = 400;            // the start of the lead-in shot (descent/scale.js LEAD_IN)
export const BASE_HZ = n(0, 0);              // D1. The partials are D1 to D6 at rest.
export const PARTIAL_GAIN = 0.075;
export const LADDER_PX = 100;                // the ladder marker shows the length of 100 px (descent/hud.js)
// The ladder stops in nm (descent/hud.js LADDER; a test compares the two) and the note of each tick.
// The notes go down the key with the scale: A, F, D, A, D.
export const LADDER_NM = Object.freeze([70000, 10000, 1000, 100, 5]);
export const TICK_HZ = Object.freeze([n(4, 4), n(2, 4), n(0, 4), n(4, 3), n(0, 3)]);

// Octaves fallen at a scale of s nm per px. 0 at the reference, larger when smaller.
export const octavesAt = (nmPerPx) => OCT_PER_DECADE * Math.log10(REF_NM_PER_PX / nmPerPx);

// shepard(octaves, freq, gain, wrapped) fills the frequency and the gain of each partial.
// pos is the place of a partial in the stack, 0 (bottom) to PARTIALS (top). The gain is a raised cosine over pos.
export function shepard(octaves, freq, gain) {
  for (let i = 0; i < PARTIALS; i++) {
    let pos = (i - octaves) % PARTIALS;
    if (pos < 0) pos += PARTIALS;
    freq[i] = BASE_HZ * Math.pow(2, pos);
    gain[i] = PARTIAL_GAIN * (0.5 - 0.5 * Math.cos((2 * Math.PI * pos) / PARTIALS));
  }
}
// The place of partial i in the stack, for wrap detection.
export function partialPos(i, octaves) {
  const pos = (i - octaves) % PARTIALS;
  return pos < 0 ? pos + PARTIALS : pos;
}

// crossings(prevNmPerPx, nmPerPx, out) -> count. out[k] is the index of a ladder stop that the marker passed.
// Going down the stops come in falling order, going up in rising order.
export function crossings(prev, now, out) {
  let c = 0;
  if (!(prev > 0) || !(now > 0) || prev === now) return 0;
  const a = prev * LADDER_PX, b = now * LADDER_PX;
  if (b < a) { for (let i = 0; i < LADDER_NM.length; i++) if (a > LADDER_NM[i] && b <= LADDER_NM[i]) out[c++] = i; }
  else for (let i = LADDER_NM.length - 1; i >= 0; i--) if (a <= LADDER_NM[i] && b > LADDER_NM[i]) out[c++] = i;
  return c;
}

// The dive (views/transitions.js DIVE, audio/engine.js dive). rise: the buildup tone glides D1 to D3. topSpeed: the
// dive speed (decades of zoom a second, descent/drafts.js state.speed) at which the rush is full; the B2 dive peaks
// near 2. Gains are at the sfx bus, below the shrink tone's six partials together.
export const DIVE_SOUND = Object.freeze({ rise: [n(0, 1), n(0, 3)], riseGain: 0.11, rushGain: 0.3, topSpeed: 2 });
