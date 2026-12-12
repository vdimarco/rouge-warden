// Locomotion and idle switching in the match at 60 fps: clip changes between idle and walk/run per unit,
// and how many of them come back within 0.3 s (a restart of the clip that reads as a twitch).
import { runMatch } from './match_harness.mjs';
const last = new Map(); const agg = {};
runMatch({ seed: 1, fps: 60, seconds: 20, fromTick: 5400, seeAll: true, onFrame({ units, time }) {
  for (const u of units) { const L = last.get(u.simId) || { clip: u.a.clip, t: time, prevSwitch: -9 }; const a = agg[u.a.unit] || (agg[u.a.unit] = { frames: 0, sw: 0, quick: 0 }); a.frames++;
    const loco = (c) => c === 'walk' || c === 'run';
    if (u.a.clip !== L.clip && ((loco(u.a.clip) && L.clip === 'idle') || (u.a.clip === 'idle' && loco(L.clip)))) { a.sw++; if (time - L.prevSwitch < 0.3) a.quick++; L.prevSwitch = time; }
    L.clip = u.a.clip; last.set(u.simId, L); } } });
for (const [u, a] of Object.entries(agg)) console.log(`${u.padEnd(13)} idle<->loco switches ${a.sw} (${(a.sw / (a.frames / 60)).toFixed(2)} per unit-second), within 0.3 s of the last switch ${a.quick}`);
