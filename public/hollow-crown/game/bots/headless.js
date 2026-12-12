// A headless match for node checks and bot runs: level, nav grid, pathfinder, lane flow fields,
// sim context, rules, heroes and bots, with no render. Package G4.
// createHeadlessMatch({ level, seed, difficulty, size, picks, botOpts }) -> {
//   ctx, rules, bots, heroes: [{ id, heroId, team }], step(n), time(), winner(), thinkMs, ticks }
// level: the level JSON (game/content/map/ardenmere.json). difficulty: a name or [team0, team1].
// picks: [team0 hero ids, team1 hero ids]; default BIBLE 4.7 team picks from the seed.
import { createSimContext, stepSim, queueCommand } from '../../engine/sim/index.js';
import { createNavGrid, createPathfinder, buildLaneField, sample } from '../../engine/nav/index.js';
import { parseLevel } from '../../engine/level/index.js';
import { createRng } from '../../engine/core/index.js';
import * as CONTENT from '../content/index.js';
import { createRules } from '../rules/index.js';
import { createBots } from './index.js';

export function createHeadlessMatch(opts = {}) {
  const C = opts.content || CONTENT;
  const level = opts.level.layers && opts.level.w ? opts.level : parseLevel(opts.level);
  const grid = createNavGrid(level);
  const moved = opts.keepFountains ? [] : openFountains(level, grid);
  const path = createPathfinder(grid);
  // Lane flow fields: field team * 4 + lane (rules.laneField). The fields are built on a copy of the
  // grid eroded to the creep radius: a field built on raw cells sends a creep into cells it cannot
  // stand on (clearance under its need), and it stops against the wall with no sideways slide.
  const need = grid.need(opts.creepRadius || 0.5);
  const walk = new Uint8Array(grid.w * grid.h);
  for (let i = 0; i < walk.length; i++) walk[i] = grid.clearance[i] >= need ? grid.base[i] : 0;
  // Buildings stand in the lanes as sim bodies, not nav blocks. Their footprints get a high walk cost,
  // so the fields go round them, yet a creep spawned inside a gate's body still has a way out.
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
  // Each field runs on past the lane's end to the enemy Crownstone, so waves that broke a gate walk
  // into the base by the spires instead of waiting at the end of the lane.
  const crown = [0, 1].map((t) => (level.entities || []).find((e) => e.prefab === 'crownstone' && (e.team ?? e.owner) === t));
  level.lanes.forEach((ln, k) => {
    const pts = ln.points.slice();
    if (crown[0] && crown[1]) { pts.unshift(crown[0].at.slice(0, 2)); pts.push(crown[1].at.slice(0, 2)); }
    for (const team of [0, 1]) fields[team * 4 + k] = buildLaneField(flowGrid, pts, team, { halfWidth: (ln.width || 8) / 2 });
  });
  const flow = { sample: (field, x, z, out) => sample(fields[field], x, z, out) };
  const seed = opts.seed === undefined ? 1 : opts.seed;
  const ctx = createSimContext({ seed, level, content: C.simContent(), nav: grid, path, flow });
  const rules = createRules(ctx, C, { size: opts.size || 5, seed });
  rules.setup();
  const size = opts.size || 5;
  const pickRng = createRng(seed * 7 + 3).stream('picks');
  const picks = opts.picks || C.pickTeams({ size, rng: () => pickRng.float() });
  const heroes = [];
  for (const team of [0, 1]) for (const heroId of picks[team]) heroes.push({ id: rules.spawnHero(heroId, team), heroId, team });
  const diff = Array.isArray(opts.difficulty) ? opts.difficulty : [opts.difficulty || 'normal', opts.difficulty || 'normal'];
  const bots = [0, 1].map((team) => createBots(ctx, C, {
    ...(opts.botOpts || {}), difficulty: diff[team], rules, team, skip: opts.skip || [],
  }));
  const m = {
    ctx, rules, bots, heroes, picks, grid, fields, moved, thinkMs: 0, ticks: 0,
    time: () => rules.time(),
    winner: () => rules.winner(),
    // One match tick: bots think, then the sim and the rules step.
    step(n = 1) {
      for (let k = 0; k < n; k++) {
        const t0 = performance.now();
        for (const b of bots) { const cmds = b.think(ctx.tick); for (let c = 0; c < cmds.length; c++) queueCommand(ctx, cmds[c]); }
        m.thinkMs += performance.now() - t0;
        m.ticks++;
        stepSim(ctx);
        rules.step();
      }
    },
  };
  return m;
}

// Heroes spawn and respawn within 1.5 tiles of their fountain. A fountain on cells a hero cannot
// stand on (Ardenmere 2026-12-06: both sit in a corner with clearance 1) traps every hero that
// spawns there. Until the map moves them, move each such fountain (in this copy of the level) to the
// nearest spot where the whole spawn ring is open ground. Returns the moves made.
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
    for (let dz = -10; dz <= 10; dz += 0.5) {
      for (let dx = -10; dx <= 10; dx += 0.5) {
        const d = dx * dx + dz * dz;
        if (d < bd && ringOpen(e.at[0] + dx, e.at[1] + dz)) { bd = d; best = [e.at[0] + dx, e.at[1] + dz]; }
      }
    }
    if (best) { moved.push({ team: e.team, from: e.at.slice(), to: best }); e.at = best; }
  }
  return moved;
}
