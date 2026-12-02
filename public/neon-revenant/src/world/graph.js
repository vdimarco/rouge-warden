// world/graph.js: the per-biome concept graph (G3). Lane K.
// A biome is a graph of separate rooms joined by portals. The main path is
//   entrance -> combat x (combatMin..combatMax) -> exit
// joined by `forward` portals (cyan). One treasure room and one terminal room hang off two
// different combat rooms on `side` portals (green). The exit room carries one `exit` portal
// (orange) per exit of the biome in the world graph.
//
// LevelGraph = { nodes: Node[], edges: Edge[], entrance: number, exit: number }
// Node = { id, type (ROOM_TYPE), typeName, tag, depth, onMainPath, parent,
//          need: { in, forward, side, challenge, exit } }   // portal roles the template must cover
// Edge = { from, to, role (PORTAL_ROLE of the portal in `from`; the portal in `to` is its `in`) }

import { ROOM_TYPE, ROOM_TYPE_NAMES, PORTAL_ROLE } from '../contracts.js';

function node(id, type, tag, depth, onMainPath, parent) {
  return { id, type, typeName: ROOM_TYPE_NAMES[type], tag, depth, onMainPath, parent, need: { in: 0, forward: 0, side: 0, challenge: 0, exit: 0 } };
}

/**
 * @param {object} biome BiomeDef (world/biomes.js)
 * @param {{int:(n:number)=>number}} stream seeded stream (core/rng.js)
 * @returns {{nodes:object[], edges:object[], entrance:number, exit:number}}
 */
export function expandGraph(biome, stream) {
  const g = biome.graph;
  const combat = g.combatMin + stream.int(g.combatMax - g.combatMin + 1);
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

  // Side branches off two different combat rooms. The treasure sits in the later half of the
  // path, the terminal in the earlier half, so a run meets the terminal first.
  const branch = (type, tag, lo, hi, taken) => {
    let at = lo + stream.int(Math.max(1, hi - lo + 1));
    if (at === taken) at = at < hi ? at + 1 : (at > lo ? at - 1 : at);
    if (at === taken || at < 1 || at > combat) return -1;
    const id = nodes.length;
    nodes.push(node(id, type, tag, nodes[at].depth + 1, false, at));
    edges.push({ from: at, to: id, role: PORTAL_ROLE.SIDE });
    nodes[at].need.side++; nodes[id].need.in++;
    return at;
  };
  let taken = -1;
  if (combat > 0) {
    const mid = Math.ceil(combat / 2);
    if (g.terminal) taken = branch(ROOM_TYPE.VENDOR, 'terminal', 1, mid, -1);
    if (g.treasure) branch(ROOM_TYPE.TREASURE, 'treasure', Math.min(combat, mid + 1), combat, taken);
  }
  return { nodes, edges, entrance: 0, exit };
}
