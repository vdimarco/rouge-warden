// Kill moments (R4 P4E, M-MOMENTS): double, triple and quad kills, shutdowns and team wipes, read from
// the rules' heroKilled events. Pure bookkeeping, no drawing; main.js turns each moment into a banner
// and a sound.
//   reset(playerId) starts a match. meet(f, i, j) consumes one visible reunion.
//   onKill(e, t, aliveOf, size) also recognises sustained streaks and personal revenge.
// e: heroKilled { unit, hero, team, killer } (killer: unit id, -1 for none). t: match seconds.
// aliveOf(team) -> heroes of that team still alive after this kill (for the wipe).
// A moment: { kind, killer, team (the side that earned it),
//   victim, streak (the victim's streak for a shutdown), count (kills in the chain) }.
// Rules: a chain is kills by one hero, each within WINDOW s of the last (10 s; long enough for a small
// fight in a lane battle that has 3v3 teams). A shutdown is a kill on a hero with SHUTDOWN_AT or more
// kills since its last death. A wipe is the last living hero of a team going down while the team has
// at least 2 heroes; it is called once until someone on that team respawns.
import { STREAKS } from '../content/streaks.js';

export const WINDOW = 10;
export const SHUTDOWN_AT = 3;
const STREAK = Object.fromEntries(Object.entries(STREAKS).map(([kind, run]) => [run.count, kind]));
const ENCOUNTER_RANGE = 9;
const CHAIN = [null, null, 'double', 'triple', 'quad'];

export function createMoments(opts = {}) {
  const win = opts.window ?? WINDOW;
  const streaks = new Map(); // unit id -> kills since last death
  const chains = new Map(); // unit id -> { n, at }
  const wiped = [false, false];
  let player = -1, rival = -1, met = false, nearby = false;
  return {
    streak: (id) => streaks.get(id) || 0,
    reset(id = -1) {
      player = id; rival = -1; met = nearby = false;
      streaks.clear(); chains.clear(); wiped[0] = wiped[1] = false;
    },
    get rival() { return rival; },
    get nearby() { return nearby; },
    // Never read positions until the visible mirror confirms both living heroes.
    meet(f, i, j) {
      nearby = false;
      if (rival < 0 || !f.alive[i] || !f.alive[j] || !f.seen[j] ||
          f.simId[i] !== player || f.simId[j] !== rival || f.team[i] === f.team[j]) return false;
      const dx = f.x[i] - f.x[j], dz = f.z[i] - f.z[j];
      if (dx * dx + dz * dz > ENCOUNTER_RANGE * ENCOUNTER_RANGE) return false;
      nearby = true;
      if (met) return false;
      met = true;
      return true;
    },
    // A hero of `team` is back: a later wipe of that team counts again.
    onRespawn(team) { if (team === 0 || team === 1) wiped[team] = false; },
    onKill(e, t, aliveOf, size = 2) {
      const out = [];
      const victimStreak = streaks.get(e.unit) || 0;
      streaks.set(e.unit, 0);
      chains.delete(e.unit);
      const k = e.killer;
      const side = 1 - (e.team | 0);
      if (k != null && k >= 0 && k !== e.unit) {
        const streak = (streaks.get(k) || 0) + 1;
        streaks.set(k, streak);
        if (e.unit === player) {
          rival = k; met = nearby = false;
        } else if (k === player && e.unit === rival) {
          out.push({ kind: 'revenge', killer: k, team: side, victim: rival, streak, count: 1 });
          rival = -1; met = nearby = false;
        }
        if (STREAK[streak]) out.push({ kind: STREAK[streak], killer: k, team: side, victim: e.unit, streak, count: 1 });
        let c = chains.get(k);
        if (!c || t - c.at > win) { c = { n: 0, at: t }; chains.set(k, c); }
        c.n++; c.at = t;
      }
      if (aliveOf && size >= 2 && !wiped[e.team] && aliveOf(e.team) === 0) {
        wiped[e.team] = true;
        out.push({ kind: 'wipe', killer: k ?? -1, team: side, victim: e.unit, count: 0, streak: 0 });
      }
      if (victimStreak >= SHUTDOWN_AT) out.push({ kind: 'shutdown', killer: k ?? -1, team: side, victim: e.unit, streak: victimStreak, count: 1 });
      // Highest-priority call first. A single kill can also complete a chain.
      const c = chains.get(k);
      const kind = c && CHAIN[Math.min(c.n, 4)];
      if (kind) out.push({ kind, killer: k, team: side, victim: e.unit, count: c.n, streak: 0 });
      return out;
    },
  };
}
