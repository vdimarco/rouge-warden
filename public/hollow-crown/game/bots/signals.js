// Signals (R5 P5D, M-PINGS): lantern flares a team drops on the map, and how bots read them.
// Three kinds: gather (come here), danger (keep away), omw (on my way; a note, no order).
// One bus per match, kept on the sim context (signalsOf(ctx)), so the player's pings (main.js) and the
// bots of both teams (bots/index.js) share it without a new hook in view/match.js or bots/headless.js.
//   signalsOf(ctx) -> { ping(team, type, x, z, from, opts) -> ping | null, active(team, out) -> out,
//     latest(team), list, stats }
//   A ping is { seq, team, type, x, z, from (unit id or -1), tick, until (tick), bot (true when a bot sent it) }.
//   ping() emits the sim event 'ping' with the record (main.js draws the flare and plays the sound for the
//   player's team only; the other team never sees it). It refuses spam: one ping a sender every PING_GAP s,
//   and at most PING_BURST in PING_WINDOW s (as a flare costs a match's attention, not a click's).
// Bot response (bots/index.js applySignals, brain.js): allied bots within GATHER_REACH tiles of a gather
// ping walk to it and fight there while it lasts; allied bots within DANGER_REACH of a danger ping back
// off from it. Bots send danger pings when they see two or more enemy heroes close to an exposed ally.
export const PING_TYPES = Object.freeze(['gather', 'danger', 'omw']);
export const PING_LIFE = 6; // s a ping steers bots
export const PING_SHOW = 4; // s a flare shows on the ground and the minimap
export const GATHER_REACH = 40; // tiles: allied bots this close answer a gather ping
export const DANGER_REACH = 14; // tiles: allied bots this close back off from a danger ping
export const DANGER_CLEAR = 16; // tiles: a backing-off bot stops once this far from the ping
export const PING_GAP = 1; // s between two pings of one sender
export const PING_BURST = 3, PING_WINDOW = 6; // at most this many pings of one sender in this many s
// Original colours (not team colours): gold for gather, red for danger, leaf green for on my way.
export const PING_COLORS = Object.freeze({ gather: '#ffd25a', danger: '#ff4a3a', omw: '#9af07a' });
const TPS = 30;

export function createSignals(ctx) {
  const list = [];
  const bySender = new Map(); // sender key -> ticks of its recent pings
  let seq = 0;
  const latest = [null, null];
  const stats = { sent: [0, 0], refused: 0, byBots: [0, 0], types: { gather: 0, danger: 0, omw: 0 } };
  function prune() {
    for (let k = list.length - 1; k >= 0; k--) if (list[k].until <= ctx.tick) list.splice(k, 1);
  }
  return {
    list, stats,
    // team 0 or 1; type one of PING_TYPES; (x, z) map tiles; from: the sending unit id (-1: none).
    // opts.bot: a bot sent it. opts.force: no spam check (tests).
    ping(team, type, x, z, from = -1, opts = {}) {
      if ((team !== 0 && team !== 1) || !PING_TYPES.includes(type) || !Number.isFinite(x) || !Number.isFinite(z)) return null;
      const t = ctx.tick;
      const key = from >= 0 ? from : 'team' + team;
      const recent = bySender.get(key) || [];
      while (recent.length && t - recent[0] > PING_WINDOW * TPS) recent.shift();
      if (!opts.force && recent.length && (t - recent[recent.length - 1] < PING_GAP * TPS || recent.length >= PING_BURST)) { stats.refused++; return null; }
      recent.push(t);
      bySender.set(key, recent);
      prune();
      const p = { seq: ++seq, team, type, x, z, from, tick: t, until: t + Math.round(PING_LIFE * TPS), bot: !!opts.bot };
      list.push(p);
      latest[team] = p;
      stats.sent[team]++; stats.types[type]++;
      if (p.bot) stats.byBots[team]++;
      if (ctx.events && ctx.events.emit) ctx.events.emit('ping', p);
      return p;
    },
    // The team's live pings, oldest first (into out, which is cleared).
    active(team, out = []) {
      out.length = 0;
      for (let k = 0; k < list.length; k++) { const p = list[k]; if (p.team === team && p.until > ctx.tick) out.push(p); }
      return out;
    },
    latest: (team) => latest[team],
    get seq() { return seq; },
  };
}

export function signalsOf(ctx) {
  if (!ctx.signals) ctx.signals = createSignals(ctx);
  return ctx.signals;
}
