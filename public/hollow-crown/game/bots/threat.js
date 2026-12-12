// Telegraph threats for the bots (P3F, M-BOSS; P4C, M-MICRO). Package P3F, hero spells P4C.
// createThreats(ctx, content) -> { at(x, z, pad, team) -> threat or null, exit(threat, x, z, pad, out) -> out, count(), latest() }
// The rules emit a 'telegraph' event { x, z, radius, seconds, linger? } before an area lands (Cindermaw's Spit
// and Quake, the Cairnback slam). The bots keep each circle until it lands (plus linger: a burning zone that
// stays) and step out of it. Circles wider than MAX_R (the 6-tile Quake round the boss) are not dodged: a hero
// cannot leave one in time, and running would only stop the damage on the boss.
// P4C: an enemy hero's ground spell is a threat from its windup ('castStart'), as the player sees it (P4B
// decals start there too). A point spell with a radius is a circle at its point; a line or a skill shot
// (direction, width) is a strip from the caster along its aim. Each threat keeps the caster's team, and at()
// skips threats of the asking team, so bots never run from their own spells.
// REACT: the chance a bot reacts to a boss or camp circle it stands in, by difficulty: 50 / 80 / 100% at Easy,
// Normal, Hard. A hero spell uses the tier's knobs.dodge instead (brain.js). Each bot rolls once per threat.
// Prior art: area warnings that bots read and leave (Valve Developer Community, "Dota Bot Scripting":
// GetLinearProjectiles / GetAvoidanceZones, which hand a bot the circles and lines to step out of).
export const REACT = Object.freeze({ easy: 0.5, normal: 0.8, hard: 1 });
const TPS = 30;
const MAX = 48;
export const MAX_R = 4;

export function createThreats(ctx, content) {
  // the authored ability defs (the sim's compiled list drops width, radius and telegraph)
  const DEFS = (content && content.ABILITY_BY_ID) || {};
  // A fixed ring of threats. A circle: x, z, radius. A strip: from (x, z) to (x2, z2), half width in radius.
  const X = new Float64Array(MAX), Z = new Float64Array(MAX), X2 = new Float64Array(MAX), Z2 = new Float64Array(MAX);
  const Rr = new Float64Array(MAX), END = new Int32Array(MAX).fill(-1), KEY = new Int32Array(MAX);
  const LINE = new Uint8Array(MAX), TEAM = new Int8Array(MAX).fill(-1), HERO = new Uint8Array(MAX);
  let next = 0, keys = 0;
  const T = { x: 0, z: 0, r: 0, end: 0, key: 0, line: false, hero: false, x2: 0, z2: 0, team: -1 };
  function add(x, z, x2, z2, r, ticks, line, team, hero) {
    const k = next; next = (next + 1) % MAX;
    X[k] = x; Z[k] = z; X2[k] = x2; Z2[k] = z2; Rr[k] = r; LINE[k] = line ? 1 : 0; TEAM[k] = team; HERO[k] = hero ? 1 : 0;
    END[k] = ctx.tick + Math.max(1, ticks); KEY[k] = ++keys;
  }
  if (ctx.events && ctx.events.on) {
    ctx.events.on('telegraph', (e) => {
      if (!(e.radius > 0) || e.radius > MAX_R || e.x === undefined) return;
      add(e.x, e.z, e.x, e.z, e.radius, Math.round(((e.seconds || 0.5) + (e.linger || 0)) * TPS), false, -1, false);
    });
    ctx.events.on('castStart', (e) => heroSpell(e));
  }
  // An enemy hero's spell at its windup: where it lands and when.
  function heroSpell(e) {
    const w = ctx.world, f = w.f;
    if (!w.alive(e.unit)) return;
    const i = w.idx(e.unit);
    if (!(f.mask[i] & 4)) return; // heroes only
    const def = DEFS[e.ability];
    if (!def || def.target === 'unit' || def.target === 'none') return;
    const wind = (e.ticks || 0) + Math.round((def.telegraph || 0) * TPS);
    if (def.target === 'point' && def.radius > 0 && def.radius <= 5.5) {
      add(e.x, e.z, e.x, e.z, def.radius, wind + 3, false, f.team[i], true);
    } else if (def.target === 'direction' && def.width > 0) {
      const dx = e.x - f.x[i], dz = e.z - f.z[i], l = Math.sqrt(dx * dx + dz * dz) || 1, range = rangeOf(def);
      const speed = projSpeed(def);
      // a skill shot is in the air range / speed seconds; the strip lasts until it has flown its length
      add(f.x[i], f.z[i], f.x[i] + dx / l * range, f.z[i] + dz / l * range, def.width / 2 + 0.2, wind + (speed > 0 ? Math.round(range / speed * TPS) : 3), true, f.team[i], true);
    }
  }
  function rangeOf(def) { const r = def.range; return Array.isArray(r) ? r[r.length - 1] : r || 8; }
  function projSpeed(def) {
    for (const e of def.effects || []) if (e.op === 'projectile' && e.speed) return e.speed;
    return 0;
  }
  // Distance from (x, z) to threat k's centre point or line, and the nearest point on it (into NP).
  const NP = [0, 0];
  function dist(k, x, z) {
    if (!LINE[k]) { NP[0] = X[k]; NP[1] = Z[k]; const dx = x - X[k], dz = z - Z[k]; return Math.sqrt(dx * dx + dz * dz); }
    const ax = X2[k] - X[k], az = Z2[k] - Z[k], l2 = ax * ax + az * az || 1;
    const t = Math.max(0, Math.min(1, ((x - X[k]) * ax + (z - Z[k]) * az) / l2));
    NP[0] = X[k] + ax * t; NP[1] = Z[k] + az * t;
    const dx = x - NP[0], dz = z - NP[1];
    return Math.sqrt(dx * dx + dz * dz);
  }
  // The live threat that holds (x, z) with pad (the unit's radius plus a margin), the one that lands first.
  // team: the asker's team; its own spells are skipped (omit for the P3F behaviour: every threat counts).
  function at(x, z, pad, team = -2) {
    let best = -1;
    for (let k = 0; k < MAX; k++) {
      if (END[k] < ctx.tick || (TEAM[k] >= 0 && TEAM[k] === team)) continue;
      if (dist(k, x, z) >= Rr[k] + pad) continue;
      if (best < 0 || END[k] < END[best]) best = k;
    }
    if (best < 0) return null;
    dist(best, x, z);
    T.x = NP[0]; T.z = NP[1]; T.r = Rr[best]; T.end = END[best]; T.key = KEY[best]; T.line = !!LINE[best]; T.hero = !!HERO[best];
    T.x2 = X2[best]; T.z2 = Z2[best]; T.team = TEAM[best];
    if (T.line) { T.lx = X2[best] - X[best]; T.lz = Z2[best] - Z[best]; }
    return T;
  }
  // The nearest point outside the threat (straight out from its centre, or sideways off a line), pad past the edge.
  function exit(t, x, z, pad, out) {
    let dx = x - t.x, dz = z - t.z;
    const l = Math.sqrt(dx * dx + dz * dz);
    if (l < 1e-3) {
      // on the centre: a line is left sideways, a circle along x
      if (t.line) { const ll = Math.sqrt(t.lx * t.lx + t.lz * t.lz) || 1; dx = -t.lz / ll; dz = t.lx / ll; } else { dx = 1; dz = 0; }
    } else { dx /= l; dz /= l; }
    out[0] = t.x + dx * (t.r + pad); out[1] = t.z + dz * (t.r + pad);
    return out;
  }
  function count() { let n = 0; for (let k = 0; k < MAX; k++) if (END[k] >= ctx.tick) n++; return n; }
  // the key of the newest threat: a bot that has not looked since thinks now, off its schedule
  return { at, exit, count, latest: () => keys };
}
