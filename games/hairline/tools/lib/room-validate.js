// Validator for hairline.room/1. Pure code: runs in node and in the browser.
// It collects every problem (the engine parseRoom stops at the first one).
// Issue: { code, severity:'error'|'warn', msg, door?, entity?, x?, y? }. x,y are tile units, for marks on the editor canvas.

export const VIEWS = ['side', 'plan', 'solid'];
export const EDGES = ['left', 'right', 'top', 'bottom'];
export const KINDS = ['empty', 'solid', 'oneway', 'slope_r', 'slope_l', 'hazard', 'liquid'];
export const ENTITY_TYPES = ['spawn', 'enemy', 'pickup', 'port', 'checkpoint', 'prop'];
// Entity types that must not stand inside a solid tile.
const OPEN_ONLY = new Set(['spawn', 'enemy', 'pickup', 'port', 'checkpoint']);
const HEX = /^#[0-9a-fA-F]{6}$/;
const DOOR_TO = /^[A-Za-z0-9_.-]+:[A-Za-z0-9_.-]+$/;

const isInt = (n) => Number.isInteger(n);

export function validateRoom(json) {
  const issues = [];
  const add = (severity, code, msg, extra = {}) => issues.push({ code, severity, msg, ...extra });
  const err = (code, msg, extra) => add('error', code, msg, extra);
  const warn = (code, msg, extra) => add('warn', code, msg, extra);
  const done = () => ({
    ok: issues.every((i) => i.severity !== 'error'),
    errors: issues.filter((i) => i.severity === 'error'),
    warnings: issues.filter((i) => i.severity === 'warn'),
    issues,
  });

  if (!json || typeof json !== 'object') { err('schema', 'room is not an object'); return done(); }
  if (json.schema !== 'hairline.room/1') err('schema', 'schema must be hairline.room/1');
  const rid = typeof json.id === 'string' && json.id ? json.id : '(no id)';
  if (rid === '(no id)') err('id', 'room id is missing');
  if (!VIEWS.includes(json.view)) err('view', `room ${rid}: view must be side, plan or solid`);
  const size = json.size;
  if (!Array.isArray(size) || size.length < 2 || !size.every((n) => isInt(n) && n > 0)) {
    err('size', `room ${rid}: size must be [w,h] of positive whole numbers`);
    return done();
  }
  const [w, h] = size;
  const tileSize = json.tileSize ?? (json.view === 'plan' ? 8 : 16);
  if (!isInt(tileSize) || tileSize < 1) err('tileSize', `room ${rid}: bad tileSize`);

  // Tiles.
  let grid = null; // grid[y][x] = kind name
  if (json.view !== 'solid') {
    const legend = json.legend || {};
    const map = {};
    for (const [ch, name] of Object.entries(legend)) {
      if (!KINDS.includes(name)) err('legend', `room ${rid}: legend '${ch}' has unknown kind ${name}`);
      else map[ch] = name;
    }
    const rows = json.tiles;
    if (!Array.isArray(rows)) err('tiles', `room ${rid}: tiles must be a list of row strings`);
    else {
      if (rows.length !== h) err('tiles_rows', `room ${rid}: tiles has ${rows.length} rows, size says ${h}`);
      grid = [];
      for (let y = 0; y < Math.min(rows.length, h); y++) {
        const row = rows[y];
        if (typeof row !== 'string') { err('tiles_row', `room ${rid}: row ${y} is not a string`, { y }); grid.push(new Array(w).fill('empty')); continue; }
        if (row.length !== w) err('tiles_row', `room ${rid}: row ${y} has ${row.length} chars, size says ${w}`, { y });
        const line = [];
        for (let x = 0; x < w; x++) {
          const c = row[x];
          if (c === undefined) { line.push('empty'); continue; }
          if (!(c in map)) { err('tile_char', `room ${rid}: char '${c}' at ${x},${y} is not in the legend`, { x, y }); line.push('empty'); } else line.push(map[c]);
        }
        grid.push(line);
      }
      while (grid.length < h) grid.push(new Array(w).fill('empty'));
    }
  }
  const kindAt = (x, y) => (grid && y >= 0 && y < h && x >= 0 && x < w ? grid[y][x] : 'empty');
  const solidAt = (x, y) => kindAt(x, y) === 'solid';

  // Doors.
  const doors = Array.isArray(json.doors) ? json.doors : [];
  if (json.doors !== undefined && !Array.isArray(json.doors)) err('doors', `room ${rid}: doors must be a list`);
  const doorIds = new Set();
  for (const d of doors) {
    if (!d || typeof d.id !== 'string' || !d.id) { err('door_id', `room ${rid}: a door has no id`); continue; }
    const id = d.id;
    if (doorIds.has(id)) err('door_dup', `door ${id}: id is used twice`, { door: id });
    doorIds.add(id);
    if (!EDGES.includes(d.edge)) { err('door_edge', `door ${id}: edge must be left, right, top or bottom`, { door: id }); continue; }
    const span = d.edge === 'left' || d.edge === 'right' ? h : w;
    if (!isInt(d.at) || d.at < 0 || d.at >= span) { err('door_at', `door ${id}: position ${d.at} is outside the ${d.edge} edge (0 to ${span - 1})`, { door: id }); continue; }
    const tx = d.edge === 'left' ? 0 : d.edge === 'right' ? w - 1 : d.at;
    const ty = d.edge === 'top' ? 0 : d.edge === 'bottom' ? h - 1 : d.at;
    // A door that carries tile coordinates must lie on its edge ("placed away from the edge").
    if (d.x !== undefined || d.y !== undefined) {
      if (d.x !== tx || d.y !== ty) err('door_off_edge', `door ${id}: at ${d.x},${d.y} is not on the ${d.edge} edge (it must be ${tx},${ty})`, { door: id, x: d.x, y: d.y });
    }
    if (grid && solidAt(tx, ty)) err('door_blocked', `door ${id}: the door tile ${tx},${ty} is solid`, { door: id, x: tx, y: ty });
    if (d.requires !== undefined && d.requires !== null && (typeof d.requires !== 'string' || !d.requires)) err('door_requires', `door ${id}: requires must be null or an ability id`, { door: id });
    if (d.to !== undefined && d.to !== null && !(typeof d.to === 'string' && DOOR_TO.test(d.to))) err('door_to', `door ${id}: to must be null or "room:door"`, { door: id });
  }

  // Entities.
  const entIds = new Set();
  for (const e of Array.isArray(json.entities) ? json.entities : []) {
    const label = e && (e.id || e.type) ? e.id || e.type : '(entity)';
    if (!e || !ENTITY_TYPES.includes(e.type)) { err('entity_type', `entity ${label}: type must be one of ${ENTITY_TYPES.join(', ')}`, { entity: label }); continue; }
    if (e.id) { if (entIds.has(e.id)) err('entity_dup', `entity ${e.id}: id is used twice`, { entity: e.id }); entIds.add(e.id); }
    if (typeof e.x !== 'number' || typeof e.y !== 'number' || e.x < 0 || e.y < 0 || e.x >= w || e.y >= h) {
      err('entity_outside', `entity ${label}: position ${e.x},${e.y} is outside the room`, { entity: label, x: e.x, y: e.y });
      continue;
    }
    if (grid && OPEN_ONLY.has(e.type) && solidAt(Math.floor(e.x), Math.floor(e.y))) err('entity_in_solid', `entity ${label}: ${e.type} is inside a solid tile at ${Math.floor(e.x)},${Math.floor(e.y)}`, { entity: label, x: Math.floor(e.x), y: Math.floor(e.y) });
  }

  // Lights.
  const lights = Array.isArray(json.lights) ? json.lights : [];
  if (lights.length > 16) err('lights_max', `room ${rid}: ${lights.length} lights, the engine takes 16`);
  if (lights.filter((l) => l && l.shadow).length > 8) warn('lights_shadow', `room ${rid}: more than 8 shadow lights, only the first 8 cast shadows`);
  lights.forEach((l, i) => {
    const tag = `light ${l && l.id ? l.id : i}`;
    if (!l || typeof l.x !== 'number' || typeof l.y !== 'number') { err('light_pos', `${tag}: needs numeric x and y`); return; }
    if (!(l.radius > 0)) err('light_radius', `${tag}: radius must be above 0`);
    const okColor = (typeof l.color === 'string' && HEX.test(l.color)) || (Array.isArray(l.color) && l.color.length === 3 && l.color.every((n) => typeof n === 'number'));
    if (!okColor) err('light_color', `${tag}: color must be #rrggbb or [r,g,b]`);
    if (l.intensity !== undefined && !(l.intensity >= 0)) err('light_intensity', `${tag}: intensity must be 0 or more`);
    if (l.kind === 'spot' && (typeof l.dir !== 'number' || typeof l.cone !== 'number')) err('light_spot', `${tag}: a spot light needs dir and cone`);
    const px = l.x * (json.view === 'solid' ? 1 : tileSize), py = l.y * (json.view === 'solid' ? 1 : tileSize);
    void px; void py;
  });

  // Graph.
  const graph = json.graph;
  const nodeIds = new Set([...doorIds, ...entIds]);
  if (!graph) warn('graph_missing', `room ${rid}: no traversal graph`);
  else {
    for (const key of ['enter', 'exit']) {
      for (const id of graph[key] || []) if (!doorIds.has(id)) err('graph_door', `door ${id}: is in graph.${key} but not in doors`, { door: id });
    }
    for (const l of graph.links || []) {
      if (!Array.isArray(l) || l.length < 3) { err('graph_link', `room ${rid}: a link must be [from, to, kind]`); continue; }
      for (const id of l.slice(0, 2)) if (!nodeIds.has(id)) err('graph_link_door', `door ${id}: is in a graph link but not in doors`, { door: id });
    }
    const inGraph = new Set([...(graph.enter || []), ...(graph.exit || []), ...(graph.links || []).flatMap((l) => (Array.isArray(l) ? l.slice(0, 2) : []))]);
    for (const id of doorIds) if (!inGraph.has(id)) warn('door_no_graph', `door ${id}: is not in the traversal graph`, { door: id });
  }

  // Variants.
  const slots = new Set();
  for (const v of Array.isArray(json.variants) ? json.variants : []) {
    if (!v || typeof v.slot !== 'string') { err('variant_slot', `room ${rid}: a variant has no slot`); continue; }
    if (slots.has(v.slot)) err('variant_dup', `room ${rid}: variant slot ${v.slot} is used twice`);
    slots.add(v.slot);
    if (!Array.isArray(v.options) || !v.options.length) err('variant_options', `room ${rid}: variant ${v.slot} has no options`);
  }

  // Plan view: a corridor of one tile (8 px) is too narrow for the circle r 4 (phys decision: corridors are 2 tiles or wider).
  if (grid && json.view === 'plan') {
    const seen = new Set();
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      if (solidAt(x, y)) continue;
      const narrowX = solidAt(x - 1, y) && solidAt(x + 1, y) && !(solidAt(x, y - 1) && solidAt(x, y + 1));
      const narrowY = solidAt(x, y - 1) && solidAt(x, y + 1) && !(solidAt(x - 1, y) && solidAt(x + 1, y));
      if ((narrowX || narrowY) && x > 0 && y > 0 && x < w - 1 && y < h - 1 && !seen.has(x + ',' + y)) {
        seen.add(x + ',' + y);
        if (seen.size <= 20) warn('plan_corridor', `plan corridor at ${x},${y} is 1 tile wide (use 2 or more)`, { x, y });
      }
    }
  }
  return done();
}

// One line per issue, for the CLI.
export function formatIssues(res) {
  return res.issues.map((i) => `${i.severity === 'error' ? 'ERROR' : 'warn '} ${i.code}: ${i.msg}`);
}
