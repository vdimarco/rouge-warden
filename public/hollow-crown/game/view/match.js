// The live match (package GI): level, nav grid, lane flow fields, sim context, G3 rules, the ten
// heroes and the G4 bots. The page and the checks share it; it has no GL and runs in node too.
// createMatch({ level, seed, side, hero, difficulty, allies, size, playerBot }) -> {
//   ctx, rules, bots, heroes: [{ id, heroId, team, player }], player: { id, heroId, team },
//   step(), queue(order), time(), winner(), thinkMs, simMs, stats(), goldEarned(id) }
// thinkMs and simMs are the last tick's; stats() has running sums and maxima (R1 CR-perf 11).
// goldEarned(id): gold a hero has gained in the match (spending does not lower it; R1 CR-game 7).
// side: 'emberhold' | 'veilwood'. hero: the player's hero id. playerBot: the player's hero is played by
// a bot too (match.e2e "the player as a bot").
// P4C (R4): difficulty is the enemy bots' tier; allies is the tier of the bots on the player's team
// (default 'normal'). size defaults to 3 (3v3, user decision D2) and the teams share no hero.
// P5C (R5): the teams come from the draft (content/draft.js matchDraft: bans, then role-aware snake
// picks). opts.bans: the player's ban (at most one, 3v3 only); the enemy bots answer with a ban of
// their own. opts.picks: [team0 ids, team1 ids] to play a given lineup. Without either, the menu's
// remembered draft (the loading card's, takeDraft) is used when it fits, else matchDraft from the seed.
// m.bans lists the bans of the match.
// The lane fields follow G4's headless.js (requests of G3 and G4): an eroded grid, building
// footprints at walk cost 60, fields that run on to the enemy Crownstone. Fountains on cells a hero
// cannot stand on are moved to open ground in this copy of the level (G4 request; G1 will move them).
import { createSimContext, stepSim, queueCommand } from '../../engine/sim/index.js';
import { createNavGrid, createPathfinder, buildLaneField, sample } from '../../engine/nav/index.js';
import { parseLevel } from '../../engine/level/index.js';
import * as CONTENT from '../content/index.js';
import { createRules } from '../rules/index.js';
import { createBots } from '../bots/index.js';
import { DEFAULT_SIZE } from '../bots/picks.js';
import { matchDraft, takeDraft } from '../content/draft.js';

export const SIDES = ['emberhold', 'veilwood'];
const now = () => (globalThis.performance ? performance.now() : Date.now());

export function createMatch(opts = {}) {
  const C = CONTENT;
  const level = opts.level.layers && opts.level.w ? opts.level : parseLevel(opts.level);
  const grid = createNavGrid(level);
  const moved = openFountains(level, grid);
  const path = createPathfinder(grid);
  const fields = laneFields(level, grid, C);
  // a unit with no lane field (ordField -1: a unit spawned by a check or a later rule) samples nothing
  const flow = { sample: (field, x, z, out) => (fields[field] ? sample(fields[field], x, z, out) : null) };
  const seed = opts.seed === undefined ? 1 : opts.seed >>> 0;
  const size = opts.size === 5 ? 5 : opts.size === 3 ? 3 : DEFAULT_SIZE;
  const ctx = createSimContext({ seed, level, content: C.simContent(), nav: grid, path, flow });
  const rules = createRules(ctx, C, { size, seed });
  rules.setup();
  const team = opts.side === 'veilwood' ? 1 : 0;
  const heroId = C.HEROES[opts.hero] ? opts.hero : C.HERO_IDS[team === 1 ? 3 : 0];
  const given = Array.isArray(opts.picks) && opts.picks.length === 2 && opts.picks.every((t) => t.length === size) ? { picks: opts.picks.map((t) => t.slice()), bans: (opts.bans || []).slice() } : null;
  const draft = given || (!opts.bans && takeDraft({ team, hero: heroId, size })) || matchDraft({ seed, side: team ? 'veilwood' : 'emberhold', hero: heroId, size, bans: opts.bans || [] });
  const picks = draft.picks.map((t) => t.slice()), bans = draft.bans.slice();
  // The player's hero is first in its team (the draft puts it in; make sure of it).
  const at = picks[team].indexOf(heroId);
  if (at >= 0) picks[team].splice(at, 1); else picks[team].pop();
  picks[team].unshift(heroId);
  const heroes = [];
  let player = null;
  for (const t of [0, 1]) for (const h of picks[t]) {
    const id = rules.spawnHero(h, t);
    const rec = { id, heroId: h, team: t, player: !player && t === team && h === heroId };
    if (rec.player) player = { id, heroId: h, team: t };
    heroes.push(rec);
  }
  const diff = opts.difficulty || 'normal';
  const allies = opts.allies || 'normal';
  const skip = opts.playerBot ? [] : [player.id];
  // One bot set per team: the player's allies at the allies setting, the enemy at the chosen difficulty.
  const bots = [0, 1].map((t) => createBots(ctx, C, { difficulty: t === team ? allies : diff, rules, team: t, skip }));
  const earned = new Float64Array(heroes.length), lastGold = new Float64Array(heroes.length);
  const recs = heroes.map((h) => rules.heroes.find((r) => r && r.id === h.id) || null);
  for (let k = 0; k < recs.length; k++) lastGold[k] = recs[k] ? recs[k].gold : 0;
  const sums = { ticks: 0, thinkMs: 0, simMs: 0, thinkMax: 0, simMax: 0 };
  const m = {
    ctx, rules, bots, heroes, picks, bans, player, grid, fields, moved, level, seed, size, difficulty: diff, allies: bots[team].knobs.name, playerBot: !!opts.playerBot,
    thinkMs: 0, simMs: 0, ticks: 0,
    stats: () => ({ ticks: sums.ticks, thinkMs: sums.thinkMs, simMs: sums.simMs, thinkMean: sums.ticks ? sums.thinkMs / sums.ticks : 0, simMean: sums.ticks ? sums.simMs / sums.ticks : 0, thinkMax: sums.thinkMax, simMax: sums.simMax }),
    goldEarned(id) { const k = heroes.findIndex((h) => h.id === id); return k >= 0 ? earned[k] : 0; },
    time: () => rules.time(),
    winner: () => rules.winner(),
    queue(order) { queueCommand(ctx, order); },
    // One match tick: bots think, then the sim and the rules step. Stops at the result.
    step() {
      if (rules.winner() >= 0) return false;
      const t0 = now();
      for (const b of bots) { const cmds = b.think(ctx.tick); for (let c = 0; c < cmds.length; c++) queueCommand(ctx, cmds[c]); }
      const t1 = now();
      stepSim(ctx);
      rules.step();
      const t2 = now();
      m.thinkMs = t1 - t0; m.simMs = t2 - t1; m.ticks++;
      sums.ticks++; sums.thinkMs += m.thinkMs; sums.simMs += m.simMs;
      if (m.thinkMs > sums.thinkMax) sums.thinkMax = m.thinkMs;
      if (m.simMs > sums.simMax) sums.simMax = m.simMs;
      for (let k = 0; k < recs.length; k++) {
        const r = recs[k]; if (!r) continue;
        if (r.gold > lastGold[k]) earned[k] += r.gold - lastGold[k];
        lastGold[k] = r.gold;
      }
      return true;
    },
  };
  return m;
}

// Lane flow fields, field team * 4 + lane (rules.laneField), as in bots/headless.js.
function laneFields(level, grid, C) {
  const need = grid.need(0.5);
  const walk = new Uint8Array(grid.w * grid.h);
  for (let i = 0; i < walk.length; i++) walk[i] = grid.clearance[i] >= need ? grid.base[i] : 0;
  for (const e of level.entities || []) {
    const S = C.STRUCTURES[e.prefab];
    if (!S || !(S.tier > 0)) continue;
    const r = S.kind.radius + need * grid.navCell, s = grid.navCell;
    for (let cy = Math.floor((e.at[1] - r) / s); cy <= Math.floor((e.at[1] + r) / s); cy++) {
      for (let cx = Math.floor((e.at[0] - r) / s); cx <= Math.floor((e.at[0] + r) / s); cx++) {
        const dx = (cx + 0.5) * s - e.at[0], dz = (cy + 0.5) * s - e.at[1];
        if (cx >= 0 && cy >= 0 && cx < grid.w && cy < grid.h && dx * dx + dz * dz <= r * r && walk[cy * grid.w + cx]) walk[cy * grid.w + cx] = 60;
      }
    }
  }
  const flowGrid = createNavGrid({ w: grid.w, h: grid.h, navCell: grid.navCell, walk });
  const fields = [];
  const crown = [0, 1].map((t) => (level.entities || []).find((e) => e.prefab === 'crownstone' && (e.team ?? e.owner) === t));
  level.lanes.forEach((ln, k) => {
    const pts = ln.points.slice();
    if (crown[0] && crown[1]) { pts.unshift(crown[0].at.slice(0, 2)); pts.push(crown[1].at.slice(0, 2)); }
    for (const team of [0, 1]) fields[team * 4 + k] = buildLaneField(flowGrid, pts, team, { halfWidth: (ln.width || 8) / 2 });
  });
  return fields;
}

// Move a fountain whose spawn ring is not open ground to the nearest open spot (bots/headless.js).
function openFountains(level, grid) {
  const s = grid.navCell, need = grid.need(0.5);
  const open = (x, z) => {
    const cx = Math.floor(x / s), cz = Math.floor(z / s);
    return cx >= 0 && cz >= 0 && cx < grid.w && cz < grid.h && grid.clearance[cz * grid.w + cx] >= need;
  };
  const ringOpen = (x, z) => {
    if (!open(x, z)) return false;
    for (let k = 0; k < 16; k++) { const a = k * Math.PI / 8; if (!open(x + Math.cos(a) * 2, z + Math.sin(a) * 2)) return false; }
    return true;
  };
  const moved = [];
  for (const e of level.entities || []) {
    if (e.prefab !== 'fountain' || ringOpen(e.at[0], e.at[1])) continue;
    let best = null, bd = Infinity;
    for (let dz = -10; dz <= 10; dz += 0.5) for (let dx = -10; dx <= 10; dx += 0.5) {
      const d = dx * dx + dz * dz;
      if (d < bd && ringOpen(e.at[0] + dx, e.at[1] + dz)) { bd = d; best = [e.at[0] + dx, e.at[1] + dz]; }
    }
    if (best) { moved.push({ team: e.team, from: e.at.slice(), to: best }); e.at = best; }
  }
  return moved;
}
