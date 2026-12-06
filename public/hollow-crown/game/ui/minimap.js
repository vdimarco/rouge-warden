// Minimap (BIBLE 13): the 128 x 128 tile map in a square. Lanes, the Silverrun, both bases, towers,
// heroes as faction-colored dots with a ring for the player, creeps as single pixels, pings, the
// boss icon and its respawn timer, and the camera view box (package G5).
//   drawMinimap(ui, rect, m, io) -> { look: [x, z] } on a mouse press or drag inside, else null.
// m.minimap = { units: [{ x, z, team, hero, self }], structures: [{ x, z, team, kind, alive }],
//   pings: [{ x, z, team, t }], boss: { x, z, alive, respawnIn }, view: { x, z, w, h } (tiles) }.
// io.input (engine/input raw) gives mouse drags; touch drags come from engine/input touch (`look`).
// The base picture is painted once per size into the G5 icon atlas, so the map costs one quad.
import { LAYOUT, mirror } from '../content/structures.js';
import { artOf, box, disc } from './widgets.js';
import { P } from './art.js';

const MAP = 128;
const TEAM_COLOR = ['#e8a15a', '#5ff2e0'];
const ORIGIN = [0, 64]; // atlas texels where the map picture lives (rows 4 to 7 are free of icons)

const segDist = (px, pz, a, b) => {
  const dx = b[0] - a[0], dz = b[1] - a[1], l2 = dx * dx + dz * dz || 1;
  const t = Math.max(0, Math.min(1, ((px - a[0]) * dx + (pz - a[1]) * dz) / l2));
  return Math.hypot(px - a[0] - t * dx, pz - a[1] - t * dz);
};

// Color of the map at tile (x, z): the same rules as the level (BIBLE 8.1), drawn flat.
export function mapColor(x, z) {
  const ember = LAYOUT.crownstone, veil = mirror(LAYOUT.crownstone);
  if (Math.hypot(x - ember[0], z - ember[1]) < 15) return P.clay0;
  if (Math.hypot(x - veil[0], z - veil[1]) < 15) return P.vio0;
  for (const lane of LAYOUT.lanes) {
    for (let i = 0; i + 1 < lane.points.length; i++) if (segDist(x, z, lane.points[i], lane.points[i + 1]) < lane.width / 2) return P.stone;
  }
  // the Silverrun from the north-west corner to the south-east corner
  if (Math.abs(x - z) < 4.5) return P.water1;
  if (Math.abs(x - z) < 6) return P.water0;
  if (Math.hypot(x - LAYOUT.lair.at[0], z - LAYOUT.lair.at[1]) < LAYOUT.lair.radius + 1) return P.lava0;
  return (x + z) < 128 ? P.moss1 : P.moss0;
}

function paintBase(atlas, n) {
  const W = atlas.w, d = atlas.data;
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const c = mapColor(((i + 0.5) * MAP) / n, ((j + 0.5) * MAP) / n);
    const k = ((ORIGIN[1] + j) * W + ORIGIN[0] + i) * 4;
    d[k] = parseInt(c.slice(1, 3), 16); d[k + 1] = parseInt(c.slice(3, 5), 16); d[k + 2] = parseInt(c.slice(5, 7), 16); d[k + 3] = 255;
  }
  atlas.rebuild();
}
const painted = new WeakMap();

// Pointer state for mouse drags, per UI.
const drags = new WeakMap();

export function drawMinimap(ui, rect, m, io = {}) {
  const mmData = (m && m.minimap) || {};
  const b = 4, n = Math.min(64, rect.w - 2 * b);
  const x0 = rect.x + Math.floor((rect.w - n) / 2), y0 = rect.y + Math.floor((rect.h - n) / 2);
  ui.panel(rect.x, rect.y, rect.w, rect.h, { id: 'minimap' });
  const atlas = artOf(ui);
  if (atlas) {
    if (painted.get(atlas) !== n) { paintBase(atlas, n); painted.set(atlas, n); }
    ui.batch.icon(x0, y0, n, n, ORIGIN[0], ORIGIN[1], n, n, 0xffffffff);
  } else ui.rect(x0, y0, n, n, P.moss1);
  const sx = (x) => x0 + Math.max(0, Math.min(n - 1, Math.floor((x / MAP) * n)));
  const sz = (z) => y0 + Math.max(0, Math.min(n - 1, Math.floor((z / MAP) * n)));
  const myTeam = (m && m.player && m.player.team) | 0;
  for (const s of mmData.structures || []) {
    if (s.alive === false) continue;
    const big = s.kind === 'crownstone' ? 3 : 2;
    ui.rect(sx(s.x) - 1, sz(s.z) - 1, big + 2, big + 2, 'ink');
    ui.rect(sx(s.x), sz(s.z), big, big, s.team === myTeam ? 'ally' : 'enemy');
  }
  for (const u of mmData.units || []) {
    if (u.hero) continue;
    ui.rect(sx(u.x), sz(u.z), 1, 1, TEAM_COLOR[u.team] || 'dim');
  }
  const boss = mmData.boss;
  if (boss) {
    const bx = sx(boss.x) - 2, bz = sz(boss.z) - 2;
    ui.rect(bx - 1, bz - 1, 7, 7, 'ink');
    ui.rect(bx, bz, 5, 5, boss.alive === false ? P.grey : P.lava1);
    ui.rect(bx + 1, bz + 1, 1, 1, 'ink'); ui.rect(bx + 3, bz + 1, 1, 1, 'ink'); ui.rect(bx + 1, bz + 3, 3, 1, 'ink');
    if (boss.alive === false && boss.respawnIn > 0) {
      const t = String(Math.ceil(boss.respawnIn)), f = ui.fonts.num;
      f.draw(ui.batch, t, Math.min(x0 + n - f.measure(t).w, bx + 6), Math.max(y0, bz - 6), 0xfff1c9ff, { outline: 0x0b0e24ff });
    }
  }
  for (const u of mmData.units || []) {
    if (!u.hero) continue;
    const ux = sx(u.x) - 1, uz = sz(u.z) - 1;
    if (u.self) { box(ui, ux - 2, uz - 2, 7, 7, 'self'); }
    ui.rect(ux - 1, uz - 1, 5, 5, 'ink');
    ui.rect(ux, uz, 3, 3, TEAM_COLOR[u.team] || 'text');
  }
  for (const p of mmData.pings || []) {
    const blink = ((p.t || 0) * 4) % 2 < 1;
    if (blink) box(ui, sx(p.x) - 3, sz(p.z) - 3, 7, 7, 'gold');
  }
  const v = mmData.view;
  if (v) {
    const vx = sx(v.x - v.w / 2), vz = sz(v.z - v.h / 2), vw = Math.max(3, Math.round((v.w / MAP) * n)), vh = Math.max(3, Math.round((v.h / MAP) * n));
    box(ui, Math.max(x0, vx), Math.max(y0, vz), Math.min(vw, x0 + n - Math.max(x0, vx)), Math.min(vh, y0 + n - Math.max(y0, vz)), 'text');
  }
  // Mouse press or drag inside the map: look there.
  const input = io.input, L = ui.layout;
  if (!input || !L) return null;
  let d = drags.get(ui) || false, look = null;
  for (const ev of input.events) {
    if (!ev.type.startsWith('pointer') || ev.ptype !== 'mouse') continue;
    const [px, py] = L.toUi(ev.x, ev.y);
    const inside = px >= x0 && py >= y0 && px < x0 + n && py < y0 + n;
    if (ev.type === 'pointerdown' && ev.button === 0 && inside) d = true;
    if (ev.type === 'pointerup' || ev.type === 'pointercancel') { if (d && inside) look = [((px - x0) / n) * MAP, ((py - y0) / n) * MAP]; d = false; continue; }
    if (d) look = [Math.max(0, Math.min(MAP, ((px - x0) / n) * MAP)), Math.max(0, Math.min(MAP, ((py - y0) / n) * MAP))];
  }
  drags.set(ui, d);
  return look ? { look } : null;
}

export { disc };
