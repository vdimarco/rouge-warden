// Level validator for hairline.level/1. Pure code: runs in node and in the browser.
//
// A level is a set of rooms plus a start and a goal:
//   { schema:'hairline.level/1', id, lot?, slot?, start:'room:door', goal:'roomId',
//     abilities?:[ids held at the start, added to the base set], secrets?:[roomIds], rooms:[hairline.room/1] }
// Nodes are "room:door" (a door id, or an entity id that a graph link names).
// Edges:
//   inside a room: each graph link [a, b, kind(s), opts?] goes both ways unless it is one way. kind is a string or a list. 'a+b' also works.
//     Kinds in BASE_KINDS need no ability. Any other kind names an ability (for example 'cling').
//     'drop' is one way (a, then b). opts may be { requires:'ability', oneway:true }.
//   between rooms: door.to = "room:door". The door's `requires` (and the far door's) must be held.
// Abilities come from pickup entities: args.grants is an ability id or a list.
// A pickup is at args.at (a door or entity id) when given, else at the entity id when a link names it, else anywhere in its room.

export const BASE_ABILITIES = ['walk', 'jump', 'hop', 'roll'];
const BASE_KINDS = new Set(['walk', 'jump', 'hop', 'roll', 'drop', 'fall', 'door']);
const ONE_WAY = new Set(['drop', 'fall']);

const nodeId = (room, id) => `${room}:${id}`;
const list = (v) => (v === undefined || v === null ? [] : Array.isArray(v) ? v : [v]);

function linkKinds(k) {
  return list(k).flatMap((s) => String(s).split('+')).filter(Boolean);
}

// Build the graph of a level. Returns { nodes:Set, edges:[{from,to,req:[ability], oneWay, kind, room, door}], pickups:[{node,room,id,grants:[]}], issues }.
export function buildGraph(level) {
  const issues = [];
  const nodes = new Set();
  const edges = [];
  const pickups = [];
  const rooms = new Map();
  for (const r of level.rooms || []) rooms.set(r.id, r);

  for (const r of rooms.values()) {
    const doorIds = new Set((r.doors || []).map((d) => d.id));
    const entIds = new Set((r.entities || []).map((e) => e.id).filter(Boolean));
    for (const id of doorIds) nodes.add(nodeId(r.id, id));
    const linked = new Set();
    for (const l of (r.graph && r.graph.links) || []) {
      const [a, b, kind, opts = {}] = l;
      for (const id of [a, b]) {
        if (!doorIds.has(id) && !entIds.has(id)) issues.push({ code: 'link_node', severity: 'error', room: r.id, door: id, msg: `room ${r.id}: link names ${id}, which is not a door or entity` });
      }
      linked.add(a); linked.add(b);
      nodes.add(nodeId(r.id, a)); nodes.add(nodeId(r.id, b));
      const kinds = linkKinds(kind);
      const req = [...kinds.filter((k) => !BASE_KINDS.has(k)), ...list(opts.requires)];
      const oneWay = !!opts.oneway || kinds.some((k) => ONE_WAY.has(k));
      edges.push({ from: nodeId(r.id, a), to: nodeId(r.id, b), req, oneWay, kind: kinds.join('+'), room: r.id, door: a });
      if (!oneWay) edges.push({ from: nodeId(r.id, b), to: nodeId(r.id, a), req, oneWay, kind: kinds.join('+'), room: r.id, door: b, dup: true });
    }
    for (const e of r.entities || []) {
      if (e.type !== 'pickup') continue;
      const grants = [...list(e.args && e.args.grants), ...list(e.args && e.args.ability)];
      if (!grants.length) continue;
      const at = e.args && e.args.at ? e.args.at : e.id && linked.has(e.id) ? e.id : null;
      pickups.push({ room: r.id, id: e.id || '(pickup)', at: at ? nodeId(r.id, at) : null, grants });
    }
    // Doors between rooms.
    for (const d of r.doors || []) {
      if (d.to === null || d.to === undefined) continue;
      const [tr, td] = String(d.to).split(':');
      const far = rooms.get(tr);
      if (!far) { issues.push({ code: 'door_dangling', severity: 'error', room: r.id, door: d.id, msg: `door ${d.id} (room ${r.id}) leads to room ${tr}, which is not in the level` }); continue; }
      const fd = (far.doors || []).find((x) => x.id === td);
      if (!fd) { issues.push({ code: 'door_dangling', severity: 'error', room: r.id, door: d.id, msg: `door ${d.id} (room ${r.id}) leads to door ${td} of room ${tr}, which does not exist` }); continue; }
      if (fd.to !== nodeId(r.id, d.id)) issues.push({ code: 'door_not_reciprocal', severity: 'error', room: r.id, door: d.id, msg: `door ${d.id} (room ${r.id}) leads to ${d.to}, but that door leads to ${fd.to || 'nothing'}` });
      const req = [...new Set([...list(d.requires), ...list(fd.requires)])];
      // One edge pair per door pair: the side with the smaller node id adds both directions.
      if (fd.to === nodeId(r.id, d.id) && nodeId(r.id, d.id) > d.to) { nodes.add(nodeId(tr, td)); continue; }
      edges.push({ from: nodeId(r.id, d.id), to: nodeId(tr, td), req, oneWay: !!d.oneway, kind: 'door', room: r.id, door: d.id });
      if (!d.oneway) edges.push({ from: nodeId(tr, td), to: nodeId(r.id, d.id), req, oneWay: false, kind: 'door', room: tr, door: td, dup: true });
      nodes.add(nodeId(tr, td));
    }
  }
  return { nodes, edges, pickups, rooms, issues };
}

// Fixed point. From `start` with `abilities`: walk the graph, pick up abilities, repeat until nothing new.
// Returns { reached:Map(node -> stage), abilities:Set, stages:[Set of abilities at the start of each stage] }.
export function closure(graph, start, abilities, opts = {}) {
  const have = new Set(abilities);
  const reached = new Map();
  const stages = [new Set(have)];
  const out = new Map();
  for (const e of graph.edges) { if (!out.has(e.from)) out.set(e.from, []); out.get(e.from).push(e); }
  const roomOf = (n) => n.slice(0, n.indexOf(':'));
  let stage = 0;
  for (;;) {
    // Walk from start (and from everything already reached) with the current abilities.
    const q = [...reached.keys()];
    if (!reached.has(start)) { reached.set(start, stage); q.push(start); }
    while (q.length) {
      const n = q.pop();
      for (const e of out.get(n) || []) {
        if (reached.has(e.to)) continue;
        if (!e.req.every((a) => have.has(a))) continue;
        reached.set(e.to, stage); q.push(e.to);
      }
    }
    // Pick up.
    let grew = false;
    const roomsReached = new Set([...reached.keys()].map(roomOf));
    for (const p of graph.pickups) {
      const here = p.at ? reached.has(p.at) : roomsReached.has(p.room);
      if (!here) continue;
      for (const g of p.grants) if (!have.has(g)) { have.add(g); grew = true; }
    }
    if (!grew) break;
    stage++;
    stages.push(new Set(have));
    if (opts.maxStages && stage > opts.maxStages) break;
  }
  return { reached, abilities: have, stages };
}

// Everything a pickup could give, ignoring where it lies. For structural checks.
function structuralReach(graph, start) {
  const seen = new Set([start]);
  const out = new Map();
  for (const e of graph.edges) { if (!out.has(e.from)) out.set(e.from, []); out.get(e.from).push(e.to); }
  const q = [start];
  while (q.length) for (const t of out.get(q.pop()) || []) if (!seen.has(t)) { seen.add(t); q.push(t); }
  return seen;
}

const roomOfNode = (n) => n.slice(0, n.indexOf(':'));

// Validate a level. Returns { ok, errors, warnings, issues, abilities:[...], reached:[roomIds], stages:n }.
export function validateLevel(level) {
  const issues = [];
  const add = (severity, code, msg, extra = {}) => issues.push({ severity, code, msg, ...extra });
  const finish = (extra = {}) => ({
    ok: !issues.some((i) => i.severity === 'error'),
    errors: issues.filter((i) => i.severity === 'error'), warnings: issues.filter((i) => i.severity === 'warn'), issues, ...extra,
  });
  if (!level || level.schema !== 'hairline.level/1') { add('error', 'schema', 'schema must be hairline.level/1'); return finish(); }
  if (!Array.isArray(level.rooms) || !level.rooms.length) { add('error', 'rooms', 'level has no rooms'); return finish(); }

  const ids = new Set();
  for (const r of level.rooms) { if (ids.has(r.id)) add('error', 'room_dup', `room id ${r.id} is used twice`, { room: r.id }); ids.add(r.id); }

  const g = buildGraph(level);
  issues.push(...g.issues);

  // Start and goal.
  const start = level.start;
  if (!start || !g.nodes.has(start)) { add('error', 'start_missing', `start ${start} is not a door of a room in the level`, { room: start ? roomOfNode(start) : undefined }); return finish(); }
  if (!ids.has(level.goal)) { add('error', 'goal_missing', `goal room ${level.goal} is not in the level`); return finish(); }
  const goalRoom = level.goal;
  const secrets = new Set(level.secrets || []);

  // Orphans: rooms that nothing leads to, even if every door were open.
  const struct = structuralReach(g, start);
  const structRooms = new Set([...struct].map(roomOfNode));
  for (const r of level.rooms) if (!structRooms.has(r.id) && !secrets.has(r.id)) add('error', 'orphan_room', `room ${r.id} is not reachable from the start by any door, and it is not marked secret`, { room: r.id });

  // Fixed point with the abilities the level starts with.
  const base = [...BASE_ABILITIES, ...(level.abilities || [])];
  const fp = closure(g, start, base);
  const reachedRooms = new Set([...fp.reached.keys()].map(roomOfNode));

  // Providers of each ability.
  const providers = new Map();
  for (const p of g.pickups) for (const a of p.grants) { if (!providers.has(a)) providers.set(a, []); providers.get(a).push(p); }

  // Locks on the frontier: an edge from a reached node to an unreached node that needs an ability we never get.
  const reportedLocks = new Set();
  for (const e of g.edges) {
    if (e.dup) continue;
    const missing = e.req.filter((a) => !fp.abilities.has(a));
    if (!missing.length) continue;
    const touchesReached = fp.reached.has(e.from) || fp.reached.has(e.to);
    if (!touchesReached) continue;
    for (const m of missing) {
      const key = `${m}|${e.room}|${e.door}`;
      if (reportedLocks.has(key)) continue;
      reportedLocks.add(key);
      const prov = providers.get(m) || [];
      if (!prov.length) add('error', 'ability_no_source', `door ${e.door} (room ${e.room}) needs ${m}, and no pickup in the level gives it`, { room: e.room, door: e.door, ability: m });
      else {
        const rooms = [...new Set(prov.map((p) => p.room))];
        add('error', 'key_behind_lock', `${m} is only in room ${rooms.join(', ')}, which cannot be reached without ${m}: door ${e.door} (room ${e.room}) needs it`, { room: rooms[0], door: e.door, lockRoom: e.room, ability: m });
      }
    }
  }
  // Rooms that are structurally linked but not reached, and no frontier lock explained it.
  const explained = issues.some((i) => i.code === 'key_behind_lock' || i.code === 'ability_no_source');
  for (const r of level.rooms) {
    if (reachedRooms.has(r.id) || secrets.has(r.id) || !structRooms.has(r.id)) continue;
    if (!explained) add('error', 'room_unreachable', `room ${r.id} cannot be reached even after every pickup that can be reached`, { room: r.id });
  }
  if (!reachedRooms.has(goalRoom)) add('error', 'goal_unreachable', `goal room ${goalRoom} cannot be reached from ${start}`, { room: goalRoom });

  // Softlock: a reached node from which the player cannot return to the start or reach the goal, with what the player holds on arrival.
  const trapped = new Map();
  for (const [n, stage] of fp.reached) {
    const r = roomOfNode(n);
    if (r === goalRoom || n === start) continue;
    const have = fp.stages[stage] || fp.stages[0];
    const c = closure(g, n, have);
    const back = c.reached.has(start) || [...c.reached.keys()].some((k) => roomOfNode(k) === goalRoom);
    if (!back) trapped.set(n, stage);
  }
  const trappedRooms = new Set();
  for (const n of trapped.keys()) {
    const r = roomOfNode(n);
    if (trappedRooms.has(r)) continue;
    trappedRooms.add(r);
    add('error', 'softlock', `softlock: a player who enters door ${n.slice(n.indexOf(':') + 1)} of room ${r} cannot get back to the start or on to the goal`, { room: r, door: n.slice(n.indexOf(':') + 1) });
  }

  // Each ability should open at least two doors (gates spec). A warning only.
  for (const [a] of providers) {
    let count = 0;
    for (const e of g.edges) if (!e.dup && e.req.includes(a)) count++;
    if (count < 2) add('warn', 'ability_few_gates', `ability ${a} opens ${count} gate${count === 1 ? '' : 's'} (the spec wants at least 2)`, { ability: a });
  }
  return finish({ abilities: [...fp.abilities], reached: [...reachedRooms], stages: fp.stages.length });
}

// Stable text of a level: keys sorted, so equal data gives equal text.
export function canonical(v) {
  if (Array.isArray(v)) return '[' + v.map(canonical).join(',') + ']';
  if (v && typeof v === 'object') return '{' + Object.keys(v).sort().map((k) => JSON.stringify(k) + ':' + canonical(v[k])).join(',') + '}';
  return JSON.stringify(v);
}
export function levelHash(level) {
  const s = canonical(level);
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; }
  return h.toString(16).padStart(8, '0');
}

// Golden seed check. build(lot, slot) -> level. Same lot and slot must give the same level twice. A new slot must differ.
export function checkGolden(build, lot, slot) {
  const a = levelHash(build(lot, slot)), b = levelHash(build(lot, slot));
  const other = levelHash(build(lot, slot + 1));
  return { ok: a === b, same: a === b, slotDiffers: other !== a, hash: a, hash2: b, hashNextSlot: other };
}
