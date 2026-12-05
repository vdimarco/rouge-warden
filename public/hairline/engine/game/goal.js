// The objective marker (user: "I don't see the machine" ... "all"). Which thing the player must find or use next,
// by the quest state (quests.js trackLine), the print keys, the lens of the plan room and the cores of the solid
// rooms. The shell (views/game.js) draws a bobbing arrow over it, or an arrow at the screen edge when it is off
// screen. When the goal lies in another side room, the target is the hatch that leads toward it.
//
// Pure. Every place is in the spot coordinates of the view (views/common.js spotScreen): side and plan world px
// { x, y }; solid world px { x, y, z } (y up is negative). The caller gives what is in the room now:
//   s = { view, room, progress, abilities, swept,
//         foes: [{ x, y }] alive foes of the room, guardian: { x, y } | null (alive), boss: { x, y, z } | null,
//         key: { x, y } | null (a print key on the floor), doors: [{ x, y, to, angle? }], angle (turn view),
//         ports: [{ id, x, y, z? }], hero: { x, y, z? },
//         lens: { pic, bay: { x, y }, gap: { x, y } } (plan),
//         core: { kind: 'stack' | 'gate', done, held, block: spot | null, socket: spot } (solid),
//         hatches: [{ x, y, z, to }] (solid) }
// Returns { kind, name, x, y, z? } or null. kind: tender | foe | item | guardian | key | door | port | bay | gap |
// core | socket | hatch | boss.

import { currentQuest, TENDER, ITEMS, WIRED } from './quests.js';

// The side area in the order the hero walks it (content/rooms.js SIDE_AREA).
export const AREA = Object.freeze(['side_a', 'side_b', 'side_t', 'demo_side']);

const at = (kind, name, p) => (p ? (p.z === undefined ? { kind, name, x: p.x, y: p.y } : { kind, name, x: p.x, y: p.y, z: p.z }) : null);

// The nearest of a list to the hero (plan and side: x and y; solid: x and z).
function nearest(list, h) {
  let best = null, bd = Infinity;
  for (const e of list || []) {
    const d = Math.hypot(e.x - h.x, (e.z !== undefined ? e.z - (h.z || 0) : e.y - h.y));
    if (d < bd) { bd = d; best = e; }
  }
  return best;
}

// The hatch of this side room that leads toward the room `to`. A hatch of a turn room shows in its own view only.
function doorToward(s, to) {
  const i = AREA.indexOf(s.room), j = AREA.indexOf(to);
  if (i < 0 || j < 0 || i === j) return null;
  const next = AREA[i + (j > i ? 1 : -1)];
  const d = (s.doors || []).find((x) => x.to === next);
  if (!d || (d.angle !== undefined && d.angle !== (s.angle || 0))) return null;
  return at('door', 'HATCH', d);
}

// The goal in the side area, by the quests.
function sideGoal(s) {
  const p = s.progress, q = currentQuest(p);
  let room = null, goal = null;
  const tender = () => { room = TENDER.room; goal = at('tender', TENDER.name, TENDER); };
  if (q && !p.quests[q.id]) tender();
  else if (q && q.id === 'sweep') {
    if (s.swept) tender();
    else { room = TENDER.room; goal = at('foe', 'STRAY', nearest(s.foes, s.hero)); }
  } else if (q && q.id === 'capacitor') {
    if (p.items.capacitor) tender();
    else { room = ITEMS.capacitor.room; goal = at('item', ITEMS.capacitor.name, ITEMS.capacitor); }
  } else {
    // The cluster guards the print port: break it, take its print key, use port P1.
    room = 'demo_side';
    if (s.key) goal = at('key', 'PRINT KEY', s.key);
    else if (s.guardian && (q || !(s.abilities && s.abilities.shrink_1))) goal = at('guardian', 'CLUSTER', s.guardian);
    else goal = at('port', 'P1', (s.ports || []).find((x) => x.id === 'P1'));
  }
  if (room !== s.room) return doorToward(s, room);
  return goal;
}

// The plan room: the Keep Lens, the wire to P2 (keep the bay, lay it on the gap), the guardian's key, then P2.
function planGoal(s) {
  const p = s.progress, L = s.lens || {};
  if (s.key) return at('key', 'PRINT KEY', s.key);
  if (!p.items.keep_lens && ITEMS.keep_lens.room === s.room) return at('item', ITEMS.keep_lens.name, ITEMS.keep_lens);
  if (!p.items[WIRED] && L.bay) return L.pic ? at('gap', 'GAP', L.gap) : at('bay', 'BAY', L.bay);
  if (!(s.abilities && s.abilities.shrink_2) && s.guardian) return at('guardian', 'CLUSTER', s.guardian);
  return at('port', 'P2', (s.ports || []).find((x) => x.id === 'P2'));
}

// A solid room: lift the core, carry it to the socket. Then the Gate Deck's hatch, or the boss of the Stack Deck.
function solidGoal(s) {
  const c = s.core;
  if (!c) return null;
  if (!c.done) {
    if (c.held) return at('socket', 'SOCKET', c.socket);
    return at('core', 'CORE', c.block);
  }
  if (c.kind === 'gate') return at('hatch', 'HATCH', (s.hatches || [])[0]);
  return at('boss', 'LATCH-UP', s.boss);
}

export function pickGoal(s) {
  if (!s || !s.progress) return null;
  if (s.view === 'side') return sideGoal(s);
  if (s.view === 'plan') return planGoal(s);
  if (s.view === 'solid') return solidGoal(s);
  return null;
}

// How far above its spot (screen px) the marker's tip sits, by the kind and the view: just over the thing's top.
export function markerLift(view, kind) {
  if (view === 'side') return { tender: 68, foe: 30, item: 26, guardian: 40, key: 26, door: 64, port: 60 }[kind] ?? 24;
  if (view === 'plan') return { item: 26, guardian: 18, key: 10, port: 30, bay: 22, gap: 6, foe: 16 }[kind] ?? 12;
  return { core: 6, socket: 6, hatch: 6, boss: 48, port: 62 }[kind] ?? 8;
}

// Where the marker goes on the screen. tip: the draw px of the arrow's tip over the goal. view: the camera's box
// in draw px { x, y, w, h }. inset: the margin of the edge arrow ({ l, r, t, b }). Returns { on, x, y, dir } with dir
// 0..7 (0 east, 2 south, 4 west, 6 north: the way the arrow points). On screen the arrow points down (2).
export function markerPlace(tip, view, inset = { l: 10, r: 10, t: 24, b: 10 }) {
  const x0 = view.x + inset.l, x1 = view.x + view.w - inset.r, y0 = view.y + inset.t, y1 = view.y + view.h - inset.b;
  if (tip.x >= x0 && tip.x <= x1 && tip.y >= y0 && tip.y <= y1) return { on: true, x: tip.x, y: tip.y, dir: 2 };
  // Off screen: the arrow sits where the line from the screen's middle to the goal leaves the box.
  const cx = view.x + view.w / 2, cy = view.y + view.h / 2, dx = tip.x - cx, dy = tip.y - cy;
  let k = Infinity;
  if (dx > 0) k = Math.min(k, (x1 - cx) / dx); else if (dx < 0) k = Math.min(k, (x0 - cx) / dx);
  if (dy > 0) k = Math.min(k, (y1 - cy) / dy); else if (dy < 0) k = Math.min(k, (y0 - cy) / dy);
  if (!Number.isFinite(k)) k = 0;
  const dir = ((Math.round(Math.atan2(dy, dx) / (Math.PI / 4)) % 8) + 8) % 8;
  return { on: false, x: Math.round(cx + dx * k), y: Math.round(cy + dy * k), dir };
}
