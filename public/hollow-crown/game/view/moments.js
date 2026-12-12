// Kill moments (R4 P4E, M-MOMENTS): double, triple and quad kills, shutdowns and team wipes, read from
// the rules' heroKilled events. Pure bookkeeping, no drawing; main.js turns each moment into a banner
// and a sound.
//   createMoments({ window, streakFor, teams }) -> { onKill(e, t, aliveOf) -> moments[], reset(), streak(id) }
// e: heroKilled { unit, hero, team, killer } (killer: unit id, -1 for none). t: match seconds.
// aliveOf(team) -> heroes of that team still alive after this kill (for the wipe).
// A moment: { kind: 'double'|'triple'|'quad'|'shutdown'|'wipe', killer, team (the side that earned it),
//   victim, streak (the victim's streak for a shutdown), count (kills in the chain) }.
// Rules: a chain is kills by one hero, each within WINDOW s of the last (10 s; long enough for a small
// fight in a lane battle that has 3v3 teams). A shutdown is a kill on a hero with SHUTDOWN_AT or more
// kills since its last death. A wipe is the last living hero of a team going down while the team has
// at least 2 heroes; it is called once until someone on that team respawns.
export const WINDOW = 10;
export const SHUTDOWN_AT = 3;
const CHAIN = [null, null, 'double', 'triple', 'quad'];

export function createMoments(opts = {}) {
  const win = opts.window ?? WINDOW;
  const streaks = new Map(); // unit id -> kills since last death
  const chains = new Map(); // unit id -> { n, at }
  const wiped = [false, false];
  return {
    streak: (id) => streaks.get(id) || 0,
    reset() { streaks.clear(); chains.clear(); wiped[0] = wiped[1] = false; },
    // A hero of `team` is back: a later wipe of that team counts again.
    onRespawn(team) { if (team === 0 || team === 1) wiped[team] = false; },
    onKill(e, t, aliveOf, size = 2) {
      const out = [];
      const victimStreak = streaks.get(e.unit) || 0;
      streaks.set(e.unit, 0);
      chains.delete(e.unit);
      const k = e.killer;
      const side = 1 - (e.team | 0);
      if (k != null && k >= 0) {
        streaks.set(k, (streaks.get(k) || 0) + 1);
        let c = chains.get(k);
        if (!c || t - c.at > win) { c = { n: 0, at: t }; chains.set(k, c); }
        c.n++; c.at = t;
        const kind = CHAIN[Math.min(c.n, 4)];
        if (kind) out.push({ kind, killer: k, team: side, victim: e.unit, count: c.n, streak: 0 });
      }
      if (victimStreak >= SHUTDOWN_AT) out.push({ kind: 'shutdown', killer: k ?? -1, team: side, victim: e.unit, streak: victimStreak, count: 1 });
      if (aliveOf && size >= 2 && !wiped[e.team] && aliveOf(e.team) === 0) {
        wiped[e.team] = true;
        out.push({ kind: 'wipe', killer: k ?? -1, team: side, victim: e.unit, count: 0, streak: 0 });
      }
      return out;
    },
  };
}
