// Telegraph threats for the bots (P3F, M-BOSS). Package P3F.
// createThreats(ctx) -> { at(x, z, pad) -> threat or null, exit(threat, x, z, pad, out) -> out, count() }
// The rules emit a 'telegraph' event { x, z, radius, seconds, linger? } before an area lands (Cindermaw's Spit
// and Quake, the Cairnback slam). The bots keep each circle until it lands (plus linger: a burning zone that
// stays) and step out of it. Circles wider than MAX_R (the 6-tile Quake round the boss) are not dodged: a hero
// cannot leave one in time, and running would only stop the damage on the boss.
// REACT: the chance a bot reacts to a circle it stands in, by difficulty: 50 / 80 / 100% at Easy, Normal,
// Hard. Each bot rolls once per circle (brain.js), so a miss stays a miss for that circle.
// Prior art: area warnings that bots read and leave (Valve Developer Community, "Dota Bot Scripting":
// GetLinearProjectiles / GetAvoidanceZones, which hand a bot the circles to step out of).
export const REACT = Object.freeze({ easy: 0.5, normal: 0.8, hard: 1 });
const TPS = 30;
const MAX = 32;
export const MAX_R = 4;

export function createThreats(ctx) {
  // a fixed ring of circles: x, z, radius, last tick, key
  const X = new Float64Array(MAX), Z = new Float64Array(MAX), Rr = new Float64Array(MAX), END = new Int32Array(MAX).fill(-1), KEY = new Int32Array(MAX);
  let next = 0, keys = 0;
  const T = { x: 0, z: 0, r: 0, end: 0, key: 0 };
  if (ctx.events && ctx.events.on) {
    ctx.events.on('telegraph', (e) => {
      if (!(e.radius > 0) || e.radius > MAX_R || e.x === undefined) return;
      const k = next; next = (next + 1) % MAX;
      X[k] = e.x; Z[k] = e.z; Rr[k] = e.radius; END[k] = ctx.tick + Math.max(1, Math.round(((e.seconds || 0.5) + (e.linger || 0)) * TPS)); KEY[k] = ++keys;
    });
  }
  // The live circle that holds (x, z) with pad (the unit's radius plus a margin), the one that lands first.
  function at(x, z, pad) {
    let best = -1;
    for (let k = 0; k < MAX; k++) {
      if (END[k] < ctx.tick) continue;
      const dx = x - X[k], dz = z - Z[k], r = Rr[k] + pad;
      if (dx * dx + dz * dz >= r * r) continue;
      if (best < 0 || END[k] < END[best]) best = k;
    }
    if (best < 0) return null;
    T.x = X[best]; T.z = Z[best]; T.r = Rr[best]; T.end = END[best]; T.key = KEY[best];
    return T;
  }
  // The nearest point outside the circle (straight out from its centre), pad past the edge.
  function exit(t, x, z, pad, out) {
    let dx = x - t.x, dz = z - t.z;
    const l = Math.sqrt(dx * dx + dz * dz);
    if (l < 1e-3) { dx = 1; dz = 0; } else { dx /= l; dz /= l; }
    out[0] = t.x + dx * (t.r + pad); out[1] = t.z + dz * (t.r + pad);
    return out;
  }
  function count() { let n = 0; for (let k = 0; k < MAX; k++) if (END[k] >= ctx.tick) n++; return n; }
  // the key of the newest circle: a bot that has not looked since thinks now, off its schedule
  return { at, exit, count, latest: () => keys };
}
