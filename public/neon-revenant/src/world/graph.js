// world/graph.js: the per-biome concept graph (G3) and the run's route. Lane K, then R5-meta.
// A biome is a graph of separate rooms joined by portals. The main path is
//   entrance -> combat x (combatMin..combatMax) -> exit
// joined by `forward` portals (cyan). One treasure room and one terminal room hang off two
// different combat rooms on `side` portals (green). A rune room (RUNE_ROOMS) hangs off a third
// combat room while the player does not hold its rune. The exit room carries one `exit` portal
// (orange) per exit of the biome in the world graph.
//
// LevelGraph = { nodes: Node[], edges: Edge[], entrance: number, exit: number }
// Node = { id, type (ROOM_TYPE), typeName, tag, depth, onMainPath, parent, rune?, fitType?,
//          need: { in, forward, side, challenge, exit } }   // portal roles the template must cover
// Edge = { from, to, role (PORTAL_ROLE of the portal in `from`; the portal in `to` is its `in`) }

import { ROOM_TYPE, PORTAL_ROLE, ROOM_TYPE_NAMES, RUNE } from '../contracts.js';

/** Combat rooms on the main path in the played game, [min, max] (generateLevel opts.run). Biomes not listed use biome.graph. */
export const RUN_PLAN = Object.freeze({
  undercroft: Object.freeze([2, 3]),
  scaffold: Object.freeze([3, 4]),
  bazaar: Object.freeze([3, 4]),
  foundry: Object.freeze([3, 4]),
});
/** The secret Foundry entrance is a shortcut: this many combat rooms. */
export const SECRET_COMBAT = 2;

/** Where each rune lies: behind an elite, in a side room of this biome. */
export const RUNE_ROOMS = Object.freeze({
  undercroft: Object.freeze({ rune: RUNE.MAG_GRIPS, guard: 'bruiser' }),
  bazaar: Object.freeze({ rune: RUNE.PHASE_DASH, guard: 'bruiser' }),
});

/** The rune room this biome still has to offer to a player holding `runes`, or null. */
export function runeRoomFor(biomeId, runes) {
  const r = RUNE_ROOMS[biomeId];
  return r && (runes & r.rune) === 0 ? r : null;
}

function node(id, type, tag, depth, onMainPath, parent) {
  return { id, type, typeName: ROOM_TYPE_NAMES[type], tag, depth, onMainPath, parent, need: { in: 0, forward: 0, side: 0, challenge: 0, exit: 0 } };
}

/**
 * @param {object} biome BiomeDef (world/biomes.js)
 * @param {{int:(n:number)=>number}} stream seeded stream (core/rng.js)
 * @param {{combat?: number[], rune?: {rune:number, guard:string}|null, runeStream?: {int:(n:number)=>number}}} [opts]
 *        combat: [min, max] combat rooms instead of biome.graph. rune: add a rune room, drawn from runeStream
 *        so the rest of the level is the same with and without it.
 * @returns {{nodes:object[], edges:object[], entrance:number, exit:number}}
 */
export function expandGraph(biome, stream, opts = {}) {
  const g = biome.graph;
  const rune = opts.rune || null;
  let lo = g.combatMin, hi = g.combatMax;
  if (opts.combat && biome.graph.combatMax > 1) { lo = opts.combat[0]; hi = opts.combat[1]; }
  let combat = lo + stream.int(hi - lo + 1);
  const wantSides = (g.terminal ? 1 : 0) + (g.treasure ? 1 : 0) + (rune ? 1 : 0);
  if (rune && combat < wantSides) combat = wantSides;        // every side room needs its own combat room
  const nodes = [], edges = [];
  nodes.push(node(0, ROOM_TYPE.ENTRANCE, 'entrance', 0, true, -1));
  for (let i = 1; i <= combat; i++) nodes.push(node(i, ROOM_TYPE.COMBAT, 'combat', i, true, i - 1));
  const exit = nodes.length;
  nodes.push(node(exit, ROOM_TYPE.EXIT, 'exit', combat + 1, true, exit - 1));
  for (let i = 0; i < exit; i++) {
    edges.push({ from: i, to: i + 1, role: PORTAL_ROLE.FORWARD });
    nodes[i].need.forward++; nodes[i + 1].need.in++;
  }
  nodes[exit].need.exit = biome.exits.length;

  // Side branches off different combat rooms. The treasure sits in the later half of the path,
  // the terminal in the earlier half, so a run meets the terminal first.
  const used = new Set();
  const attach = (at, type, tag) => {
    const id = nodes.length;
    nodes.push(node(id, type, tag, nodes[at].depth + 1, false, at));
    edges.push({ from: at, to: id, role: PORTAL_ROLE.SIDE });
    nodes[at].need.side++; nodes[id].need.in++;
    used.add(at);
    return nodes[id];
  };
  const branch = (type, tag, a, b) => {
    let at = a + stream.int(Math.max(1, b - a + 1));
    if (used.has(at)) at = at < b ? at + 1 : (at > a ? at - 1 : at);
    if (used.has(at) || at < 1 || at > combat) {
      at = -1;
      for (let i = 1; i <= combat; i++) if (!used.has(i)) { at = i; break; }
    }
    if (at >= 0) attach(at, type, tag);
  };
  if (combat > 0) {
    const mid = Math.ceil(combat / 2);
    if (g.terminal) branch(ROOM_TYPE.VENDOR, 'terminal', 1, mid);
    if (g.treasure) branch(ROOM_TYPE.TREASURE, 'treasure', Math.min(combat, mid + 1), combat);
    if (rune) {
      const free = [];
      for (let i = 1; i <= combat; i++) if (!used.has(i)) free.push(i);
      if (free.length) {
        const rs = opts.runeStream || stream;
        const n = attach(free[rs.int(free.length)], ROOM_TYPE.RUNE, 'rune');
        n.fitType = 'treasure';                              // rune rooms use the treasure templates
        n.rune = rune.rune;
      }
    }
  }
  return { nodes, edges, entrance: 0, exit };
}
