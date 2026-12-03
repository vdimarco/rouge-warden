// ui/map.js: the room-graph minimap layout and the map screen. R5-meta.
//
//   const m = mapLayout(level); hud.setMap(m.nodes, m.links);   when a level is made (resets visited)
//   syncVisited(hud, level)                                     after a room swap or a resumed run
//   createMapScreen(ui, font, hud, run)                         after createHud: takes over ui.mapOverlay,
//                                                               which menus.js calls for the MAP screen
//
// The graph is the level's own: the main path left to right, side rooms (treasure above, terminal
// below, the rune room above) off the room whose side portal leads to them. Under it, the world
// route with the rune each way needs, the runes held, and the ways out of this biome.
// Strings are made once or when the level changes; drawing makes none.

import { WORLD_GRAPH_DEF, BIOME_IDS, RUNE } from '../contracts.js';
import { BIOMES } from '../world/biomes.js';
import { RUNE_NAMES } from '../game/interact.js';
import { ICON } from './icons.js';
import { panel } from './style.js';

const COL = Object.freeze({
  void: 0x05070d, panel: 0x0a0e16, ink: 0x10151f, line: 0x4a5868, text: 0xcfd8e3, dim: 0x8a97a8, white: 0xffffff,
  cyan: 0x35d6e8, green: 0x3dff8a, blue: 0x2a8cff, purple: 0x9a6cff, magenta: 0xff3fd0, orange: 0xff7a1a, yellow: 0xffd75a, red: 0xff3340,
  doneFill: 0x0d2a1c, hostileFill: 0x3a0d14,
});
const TAGS = { entrance: 'ENTRY', combat: 'FIGHT', exit: 'EXIT', treasure: 'CACHE', terminal: 'TERMINAL', rune: 'RUNE', challenge: 'TRIAL' };
const TAG_COL = { treasure: COL.yellow, terminal: COL.green, rune: COL.magenta, exit: COL.orange };
const title = (id) => String((BIOMES[id] && BIOMES[id].title) || id).toUpperCase();
/** World route boxes: [column, row]. */
const ROUTE = { undercroft: [0, 0.5], scaffold: [1, 0], bazaar: [1, 1], foundry: [2, 0.5], foreman: [3, 0.5] };

/**
 * @param {object} level generateLevel output
 * @returns {{nodes:{x:number,y:number}[], links:{a:number,b:number,kind:number}[]}} node i is room i (hud.setMap)
 */
export function mapLayout(level) {
  const rooms = level.rooms;
  const nodes = rooms.map(() => ({ x: 0, y: 0 }));
  const links = [];
  // Play-test (2026-12-03): the map follows the doors. A room left by its right door sits to the right, by
  // its left door to the left; side rooms sit above (or, terminals, below) the room they hang off.
  const taken = new Set();
  const placed = new Set();
  const put = (id, x, y, dy) => {
    while (taken.has(x + ',' + y)) y = dy ? y + dy : (y <= 0 ? -y + 1 : -y);
    taken.add(x + ',' + y); placed.add(id); nodes[id] = { x, y };
  };
  const start = (level.entrance && level.entrance.room) || 0;
  put(start, 0, 0, 0);
  const queue = [start];
  while (queue.length) {
    const from = queue.shift(), n = nodes[from];
    for (const l of level.links) {
      if (l.fromRoom !== from || placed.has(l.toRoom)) continue;
      const to = rooms[l.toRoom], door = rooms[from].portals[l.fromPortal];
      const dx = door && door.side === 'L' ? -1 : 1;
      if (to.onMainPath) put(l.toRoom, n.x + dx, n.y, 0);
      else put(l.toRoom, n.x, n.y + (to.tag === 'terminal' ? 1 : -1), to.tag === 'terminal' ? 1 : -1);
      queue.push(l.toRoom);
    }
  }
  rooms.forEach((r, i) => { if (!placed.has(i)) put(i, 0, 2, 1); });
  for (const l of level.links) links.push({ a: l.fromRoom, b: l.toRoom, kind: rooms[l.toRoom].onMainPath ? 1 : 0 });
  return { nodes, links };
}

/** Light the rooms the run has been in (a new setMap or a resumed save forgets them). */
export function syncVisited(hud, level) {
  for (let i = 0; i < level.rooms.length && i < hud.visited.length; i++) if (level.rooms[i].state && level.rooms[i].state.visited) hud.visited[i] = 1;
}

/**
 * @param {object} ui ui/draw.js  @param {object} font ui/font.js  @param {object} hud ui/hud.js
 * @param {object} run game/run.js run
 */
export function createMapScreen(ui, font, hud, run) {
  let level = null, layout = null, minX = 0, maxX = 0, minY = 0, maxY = 0, runes = -1, runeText = '', exits = [], frame = 0;

  function rebuild() {
    level = run.level; runes = run.meta.runes | 0;
    layout = mapLayout(level);
    minX = Math.min(...layout.nodes.map((n) => n.x)); maxX = Math.max(...layout.nodes.map((n) => n.x));
    minY = Math.min(0, ...layout.nodes.map((n) => n.y)); maxY = Math.max(0, ...layout.nodes.map((n) => n.y));
    const held = Object.values(RUNE).filter((b) => runes & b).map((b) => RUNE_NAMES[b]);
    runeText = held.length ? held.join(', ') : 'NONE YET';
    exits = (level.exits || []).map((e) => {
      const need = e.rune && (runes & e.rune) !== e.rune;
      const name = e.to ? title(e.to) : 'THE WAY OUT';
      return { text: (e.secret ? 'HIDDEN WAY TO ' : 'TO ') + name + (need ? ': NEEDS ' + RUNE_NAMES[e.rune] : ': OPEN'), col: need ? COL.purple : COL.orange };
    });
  }

  function center(s, cx, y, rgb, size, u) { ui.text(s, Math.round(cx - font.width(s, size, u) / 2), y, rgb, size, u); }

  /** A dotted or solid L: along x first, then along y. */
  function wire(ax, ay, bx, by, t, rgb, alpha) {
    ui.rect(Math.min(ax, bx) - (t >> 1), ay - (t >> 1), Math.abs(bx - ax) + t, t, 0, rgb, alpha);
    ui.rect(bx - (t >> 1), Math.min(ay, by) - (t >> 1), t, Math.abs(by - ay) + t, 0, rgb, alpha);
  }

  function drawRooms(x, y, w, h, u) {
    const rooms = level.rooms, nodes = layout.nodes, cur = run.roomIndex;
    const nw = 30 * u, nh = 18 * u, cols = maxX - minX, rows = maxY - minY;
    const stepX = cols > 0 ? Math.min(64 * u, Math.floor((w - nw - 20 * u) / cols)) : 0;
    const stepY = rows > 0 ? Math.min(40 * u, Math.floor((h - nh - 14 * u) / rows)) : 0;
    const ox = x + ((w - cols * stepX - nw) >> 1), oy = y + ((h - rows * stepY - nh - 8 * u) >> 1);
    const seen = (i) => i === cur || !!(rooms[i].state && rooms[i].state.visited);
    for (const l of layout.links) {
      if (!seen(l.a) && !seen(l.b)) continue;
      wire(ox + (nodes[l.a].x - minX) * stepX + (nw >> 1), oy + (nodes[l.a].y - minY) * stepY + (nh >> 1),
        ox + (nodes[l.b].x - minX) * stepX + (nw >> 1), oy + (nodes[l.b].y - minY) * stepY + (nh >> 1),
        2 * u, l.kind ? COL.blue : COL.green, seen(l.a) && seen(l.b) ? 1 : 0.45);
    }
    for (let i = 0; i < rooms.length; i++) {
      let near = seen(i);
      if (!near) for (const l of layout.links) if ((l.a === i && seen(l.b)) || (l.b === i && seen(l.a))) near = true;
      if (!near) continue;
      const nx = ox + (nodes[i].x - minX) * stepX, ny = oy + (nodes[i].y - minY) * stepY;
      const r = rooms[i], done = !!(r.state && r.state.cleared);
      ui.rect(nx, ny, nw, nh, 3 * u, COL.ink, 1);
      if (seen(i)) ui.rect(nx + 3 * u, ny + 3 * u, nw - 6 * u, nh - 6 * u, u, done ? COL.doneFill : COL.hostileFill, 1);
      ui.frame(nx, ny, nw, nh, 3 * u, u, seen(i) ? (done ? COL.green : COL.red) : COL.line, 1);
      if (!seen(i)) center('?', nx + (nw >> 1), ny + 5 * u, COL.dim, 0, u);
      if (i === cur) {
        ui.frame(nx - 3 * u, ny - 3 * u, nw + 6 * u, nh + 6 * u, 4 * u, 2 * u, COL.white, 1);
        ui.rect(nx + (nw >> 1) - 3 * u, ny + (nh >> 1) - 3 * u, 6 * u, 6 * u, 2 * u, (frame >> 4) & 1 ? COL.orange : COL.yellow, 1);
      }
      const tag = seen(i) ? TAGS[r.tag] : null;
      if (tag) {
        // A plate under the label: a link that runs down from this room passes behind the word, not through it.
        const tw = font.width(tag, 0, u);
        ui.rect(nx + (nw >> 1) - (tw >> 1) - 2 * u, ny + nh + 2 * u, tw + 4 * u, 9 * u, u, COL.panel, 1);
        center(tag, nx + (nw >> 1), ny + nh + 3 * u, TAG_COL[r.tag] || COL.dim, 0, u);
      }
    }
  }

  function drawRoute(x, y, w, u) {
    const bw = 82 * u, bh = 13 * u, stepX = Math.floor((w - bw) / 3), rowH = 24 * u;
    const bx = (id) => x + ROUTE[id][0] * stepX, by = (id) => y + Math.round(ROUTE[id][1] * rowH);
    for (const from of BIOME_IDS) {
      for (const e of WORLD_GRAPH_DEF[from].exits) {
        if (e.secret) continue;
        const need = (e.rune | 0) !== 0 && (runes & e.rune) !== e.rune;
        const mid = bx(from) + bw + ((bx(e.to) - bx(from) - bw) >> 1), ay = by(from) + (bh >> 1), cy = by(e.to) + (bh >> 1), t = 2 * u;
        const col = need ? COL.purple : COL.line;
        ui.rect(bx(from) + bw, ay - u, mid - bx(from) - bw, t, 0, col, 1);
        ui.rect(mid - u, Math.min(ay, cy) - u, t, Math.abs(cy - ay) + t, 0, col, 1);
        ui.rect(mid - u, cy - u, bx(e.to) - mid, t, 0, col, 1);
        if (need) { ui.rect(mid - 4 * u, cy - 4 * u, 8 * u, 8 * u, 2 * u, COL.purple, 1); ui.rect(mid - 2 * u, cy - u, 4 * u, 3 * u, 0, COL.ink, 1); }
      }
    }
    for (const id of BIOME_IDS) {
      const here = id === run.biomeId;
      ui.rect(bx(id), by(id), bw, bh, 3 * u, here ? COL.orange : COL.ink, 1);
      ui.frame(bx(id), by(id), bw, bh, 3 * u, u, here ? COL.white : COL.line, 1);
      center(TITLES[id], bx(id) + (bw >> 1), by(id) + 3 * u, here ? COL.ink : COL.text, 0, u);
    }
    ui.text('MAG GRIPS', x + stepX - 4 * u, y + rowH + 16 * u, runes & RUNE.MAG_GRIPS ? COL.dim : COL.purple, 0, u);
  }

  const TITLES = Object.fromEntries(BIOME_IDS.map((id) => [id, title(id)]));

  function draw() {
    if (!ui.layer || !run.level) return;
    if (run.level !== level || (run.meta.runes | 0) !== runes) rebuild();
    frame++;
    // The whole page (a portrait phone gives the map all of it); on touch the top band holds TAP TO CLOSE (menus.js).
    const touchOn = !!(hud && hud.state && hud.state.touch);
    const L = 0, T = touchOn ? 26 * ui.u : 0, R = ui.backW, B = ui.backH;
    const u = (R - L) >= 900 * ui.u ? 2 * ui.u : ui.u;
    const w = Math.min(440 * u, R - L - 8 * u), h = Math.min(246 * u, B - T - 8 * u);
    const x = (L + R - w) >> 1, y = (T + B - h) >> 1;
    ui.rect(0, 0, ui.backW, ui.backH, 0, COL.void, 0.78);
    panel(ui, x, y, w, h, u, COL.cyan, 0.97);
    ui.icon(ICON.MAP, x + 10 * u, y + 9 * u, u, 0xffffff, 1);
    ui.text('MAP', x + 26 * u, y + 11 * u, COL.cyan, 1, u);
    ui.text(TITLES[run.biomeId] || '', x + w - 12 * u - font.width(TITLES[run.biomeId] || '', 1, u), y + 11 * u, COL.white, 1, u);
    drawRooms(x + 6 * u, y + 26 * u, w - 12 * u, 112 * u, u);
    let ey = y + 140 * u;
    for (let i = 0; i < exits.length; i++) { center(exits[i].text, x + (w >> 1), ey, exits[i].col, 0, u); ey += 10 * u; }
    ui.rect(x + 12 * u, y + 162 * u, w - 24 * u, u, 0, COL.line, 1);
    ui.text('WORLD ROUTE', x + 12 * u, y + 167 * u, COL.dim, 0, u);
    drawRoute(x + 12 * u, y + 180 * u, w - 24 * u, u);
    const tx = ui.text('RUNES: ', x + 12 * u, y + h - 12 * u, COL.dim, 0, u);
    ui.text(runeText, tx, y + h - 12 * u, runes ? COL.green : COL.dim, 0, u);
    // On touch menus.js puts a TAP TO CLOSE plate at the top instead of the keyboard footer.
    if (!touchOn) ui.text('TAB / ESC CLOSE', x + w - 12 * u - font.width('TAB / ESC CLOSE', 0, u), y + h - 12 * u, COL.orange, 0, u);
  }

  const screen = { draw, hud };
  ui.mapOverlay = draw;
  return screen;
}

