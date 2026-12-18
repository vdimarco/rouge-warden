// Minimap (BIBLE 13): the 128 x 128 tile map in a square. Lanes, the Silverrun, both bases, towers,
// heroes as faction-colored dots with a ring for the player, creeps as single pixels, pings, the
// boss icon and its respawn timer, and the camera view box (package G5).
//   drawMinimap(ui, rect, m, io) -> { look: [x, z] } on a mouse press or drag inside, else null.
//   minimapPoint(ux, uy) -> [x, z] map tiles for a UI point on the last drawn map square, else null
//   (P3A: main.js turns a right click there into a move order).
// m.minimap = { units: [{ x, z, team, hero, self }], structures: [{ x, z, team, kind ('tower' | 'crownstone' | 'fountain' | 'shop'), alive }],
//   pings: [{ x, z, team, t, type }] (R5 P5D: type gather | danger | omw), boss: { x, z, alive, respawnIn }, view: { x, z, w, h } (tiles) }.
// io.input (engine/input raw) gives mouse drags; touch drags come from engine/input touch (`look`).
// The base picture is painted once per size into the G5 icon atlas, so the map costs one quad.
import { LAYOUT, mirror } from '../content/structures.js';
import { artOf, box, disc, N, nstr, OUT_O } from './widgets.js';
import { P, MINIMAP_ORIGIN } from './art.js';

const MAP = 128;
// Numeric colors and a reused panel option: no strings or objects made per frame (CR-perf R1 10a).
const ORIGIN = MINIMAP_ORIGIN; // atlas texels where the map picture lives (art.js atlas layout)
const PANEL_O = { id: 'minimap' };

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
const NONE = [];

// Pointer state for mouse drags, per UI.
const drags = new WeakMap();

// Map tile -> UI px in the current map square (module state, so no closures per frame).
let X0 = 0, Y0 = 0, NN = 64;
// Integer math (| 0) keeps the results small integers, so V8 does not box them as heap numbers.
const cell = (v) => { const i = ((v * NN) / MAP) | 0; return i < 0 ? 0 : i > NN - 1 ? NN - 1 : i; };
const sx = (x) => (X0 + cell(x)) | 0;
const sz = (z) => (Y0 + cell(z)) | 0;

// The fountain of health (playtest "make the fountain of health more obvious"): a plus, 7 px across, on an ink
// outline, in the side's colour with a white heart, so it reads apart from the square towers.
function fountainIcon(ui, cx, cy, ally) {
  ui.rect(cx - 2, cy - 4, 5, 9, N.ink); ui.rect(cx - 4, cy - 2, 9, 5, N.ink);
  const c = ally ? 0x5fd85fff : 0xff4b4bff;
  ui.rect(cx - 1, cy - 3, 3, 7, c); ui.rect(cx - 3, cy - 1, 7, 3, c);
  ui.rect(cx, cy - 1, 1, 3, 0xfff1c9ff); ui.rect(cx - 1, cy, 3, 1, 0xfff1c9ff);
}

// The shop (playtest follow-up: "players must see where the shop is"): a round gold coin, 7 px across, on an ink
// outline, with a darker stamp in the middle. The enemy's coin sits on a red edge instead of the ink one.
const SHOP_GAP = 8;
function shopIcon(ui, cx, cy, ally) {
  const e = ally ? N.ink : 0xff4b4bff;
  ui.rect(cx - 2, cy - 4, 5, 9, e); ui.rect(cx - 4, cy - 2, 9, 5, e); ui.rect(cx - 3, cy - 3, 7, 7, e);
  ui.rect(cx - 2, cy - 3, 5, 7, 0xf2c14eff); ui.rect(cx - 3, cy - 2, 7, 5, 0xf2c14eff);
  ui.rect(cx - 1, cy - 3, 3, 1, 0xfff1c9ff); // shine on the top edge
  ui.rect(cx, cy - 1, 1, 3, 0x9a6a1eff); // the stamp
}

// Keep the four tips clear of the hero dot in the middle. The two wells
// can be only four pixels apart on portrait phones, on opposite diagonals.
function wellSignal(ui, x, y, warning, contested) {
  const edge = warning ? N.bone : N.gold;
  ui.rect(x - 1, y - 5, 3, 11, N.ink);
  ui.rect(x - 5, y - 1, 11, 3, N.ink);
  ui.rect(x - 2, y - 2, 5, 5, N.ink);
  if (contested) {
    // Opposed blades. The ends remain visible when a hero stands on the well.
    for (let s = -1; s <= 1; s += 2) {
      const c = s < 0 ? N.amber : N.teal;
      ui.rect(x + 4 * s, y - 1, 1, 3, c);
      ui.rect(x + 3 * s, y, 1, 1, c);
      ui.rect(x - 1, y + 4 * s, 3, 1, N.enemy);
      ui.rect(x, y + 3 * s, 1, 1, N.enemy);
      ui.rect(x + s, y - 1, 1, 1, N.text);
      ui.rect(x + s, y + 1, 1, 1, N.text);
    }
    ui.rect(x, y, 1, 1, N.text);
  } else {
    ui.rect(x, y - 4, 1, 9, edge);
    ui.rect(x - 4, y, 9, 1, edge);
    ui.rect(x - 1, y - 2, 3, 5, edge);
    ui.rect(x - 2, y - 1, 5, 3, edge);
    ui.rect(x - 1, y - 1, 3, 3, warning ? N.ink : N.lava2);
    ui.rect(x, y, 1, 1, warning ? N.gold : N.text);
  }
}

export function drawMinimap(ui, rect, m, io = NONE) {
  const mmData = (m && m.minimap) || NONE;
  const b = 4, n = Math.min(64, rect.w - 2 * b);
  const x0 = rect.x + Math.floor((rect.w - n) / 2), y0 = rect.y + Math.floor((rect.h - n) / 2);
  ui.panel(rect.x, rect.y, rect.w, rect.h, PANEL_O);
  const atlas = artOf(ui);
  if (atlas) {
    if (painted.get(atlas) !== n) { paintBase(atlas, n); painted.set(atlas, n); }
    ui.batch.icon(x0, y0, n, n, ORIGIN[0], ORIGIN[1], n, n, 0xffffffff);
  } else ui.rect(x0, y0, n, n, N.moss1);
  X0 = x0; Y0 = y0; NN = n;
  const myTeam = (m && m.player && m.player.team) | 0;
  const structs = mmData.structures || NONE, units = mmData.units || NONE;
  for (let i = 0; i < structs.length; i++) {
    const s = structs[i];
    if (s.alive === false) continue;
    if (s.kind === 'fountain') { fountainIcon(ui, sx(s.x), sz(s.z), s.team === myTeam); continue; }
    if (s.kind === 'shop') {
      // the shop stands 6 tiles from its fountain (3 map px): push the coin out along that line until the
      // two icons sit side by side (SHOP_GAP px apart), so neither hides the other
      let cx = sx(s.x), cy = sz(s.z);
      for (let j = 0; j < structs.length; j++) {
        const o = structs[j];
        if (o.kind !== 'fountain' || o.team !== s.team) continue;
        const fx = sx(o.x), fy = sz(o.z), dx = cx - fx, dy = cy - fy, d = Math.hypot(dx, dy);
        if (d < SHOP_GAP) { const k = d > 0.5 ? SHOP_GAP / d : 0; cx = d > 0.5 ? Math.round(fx + dx * k) : fx + SHOP_GAP; cy = d > 0.5 ? Math.round(fy + dy * k) : fy; }
        // the coin (4 px round its centre) stays on the map square: a push past its edge (a fountain in a
        // corner, 390x844) goes along the edge instead, still SHOP_GAP px from the fountain when it can
        const lo = 4, hiX = n - 5, hiY = n - 5;
        if (cx - x0 < lo || cx - x0 > hiX || cy - y0 < lo || cy - y0 > hiY) {
          const ix = Math.min(x0 + hiX, Math.max(x0 + lo, cx)), iy = Math.min(y0 + hiY, Math.max(y0 + lo, cy));
          const ox = ix - fx, oy = iy - fy, need = SHOP_GAP * SHOP_GAP - ox * ox - oy * oy;
          cx = ix; cy = iy;
          if (need > 0) {
            const s2 = Math.ceil(Math.sqrt(need)), onX = cx - x0 === lo || cx - x0 === hiX; // on a side edge: slide up or down
            if (onX) cy = Math.min(y0 + hiY, Math.max(y0 + lo, cy + (cy - y0 < n / 2 ? s2 : -s2)));
            else cx = Math.min(x0 + hiX, Math.max(x0 + lo, cx + (cx - x0 < n / 2 ? s2 : -s2)));
          }
        }
      }
      shopIcon(ui, cx, cy, s.team === myTeam);
      continue;
    }
    const big = s.kind === 'crownstone' ? 3 : 2;
    ui.rect(sx(s.x) - 1, sz(s.z) - 1, big + 2, big + 2, N.ink);
    if (s.team === myTeam) ui.rect(sx(s.x), sz(s.z), big, big, 0x5fd85fff); // ally
    else ui.rect(sx(s.x), sz(s.z), big, big, 0xff4b4bff); // enemy
  }
  for (let i = 0; i < units.length; i++) {
    const u = units[i];
    if (u.hero) continue;
    // Color literals, not a table read: a literal is a constant, while a read of a color over 2^30
    // makes V8 box a new heap number on each call.
    if (u.team === 0) ui.rect(sx(u.x), sz(u.z), 1, 1, 0xe8a15aff);
    else if (u.team === 1) ui.rect(sx(u.x), sz(u.z), 1, 1, 0x5ff2e0ff);
    else ui.rect(sx(u.x), sz(u.z), 1, 1, 0xbdb6a8ff);
  }
  // Lantern wells (gold when lit, grey when dark) and Beacon stones (owner's color, grey when nobody
  // holds one) as small diamonds (R4 P4E; P4D objectives).
  const objs = mmData.objectives || NONE;
  for (let i = 0; i < objs.length; i++) {
    const o = objs[i], ox = sx(o.x), oz = sz(o.z);
    if (o.kind === 'well' && (o.featured || (o.lit && o.contestNow))) {
      wellSignal(ui, ox, oz, o.warning, o.lit && o.contestNow);
      continue;
    }
    const c = o.kind === 'well' ? (o.lit ? N.gold : N.grey) : o.owner === 0 ? 0xe8a15aff : o.owner === 1 ? 0x5ff2e0ff : N.bone;
    ui.rect(ox - 1, oz - 2, 3, 5, N.ink); ui.rect(ox - 2, oz - 1, 5, 3, N.ink);
    ui.rect(ox, oz - 1, 1, 3, c); ui.rect(ox - 1, oz, 3, 1, c);
  }
  const boss = mmData.boss;
  if (boss) {
    const bx = sx(boss.x) - 2, bz = sz(boss.z) - 2;
    ui.rect(bx - 1, bz - 1, 7, 7, N.ink);
    ui.rect(bx, bz, 5, 5, boss.alive === false ? N.grey : N.lava1);
    ui.rect(bx + 1, bz + 1, 1, 1, N.ink); ui.rect(bx + 3, bz + 1, 1, 1, N.ink); ui.rect(bx + 1, bz + 3, 3, 1, N.ink);
    if (boss.alive === false && boss.respawnIn > 0) {
      const t = nstr(Math.ceil(boss.respawnIn)), f = ui.fonts.num;
      f.draw(ui.batch, t, Math.min(x0 + n - f.measure(t).w, bx + 6), Math.max(y0, bz - 6), 0xfff1c9ff, OUT_O);
    }
  }
  for (let i = 0; i < units.length; i++) {
    const u = units[i];
    if (!u.hero) continue;
    const ux = sx(u.x) - 1, uz = sz(u.z) - 1;
    if (u.self) { box(ui, ux - 2, uz - 2, 7, 7, N.self); }
    ui.rect(ux - 1, uz - 1, 5, 5, N.ink);
    if (u.team === 1) ui.rect(ux, uz, 3, 3, 0x5ff2e0ff); else ui.rect(ux, uz, 3, 3, 0xe8a15aff);
  }
  // Lantern flares (R5 P5D): a box that closes in on the spot as it lands, then blinks, in the flare's
  // colour (gold gather, red danger, green on my way; colour literals, see above).
  const pings = mmData.pings || NONE;
  for (let i = 0; i < pings.length; i++) {
    const p = pings[i], t = p.t || 0, px = sx(p.x), pz = sz(p.z);
    const c = p.type === 'danger' ? 0xff4b4bff : p.type === 'omw' ? 0x5fd85fff : 0xffd27aff; // UI_COLORS enemy, ally, gold (the HUD palette)
    if (t < 0.5) { const R = 3 + (((1 - t * 2) * 5) | 0); box(ui, px - R, pz - R, 2 * R + 1, 2 * R + 1, c); }
    if ((t * 4) % 2 < 1.4) { box(ui, px - 3, pz - 3, 7, 7, N.ink); box(ui, px - 2, pz - 2, 5, 5, c); ui.rect(px, pz, 1, 1, c); }
  }
  const v = mmData.view;
  if (v) {
    const vx = sx(v.x - v.w / 2), vz = sz(v.z - v.h / 2), vw = Math.max(3, Math.round((v.w / MAP) * n)), vh = Math.max(3, Math.round((v.h / MAP) * n));
    box(ui, Math.max(x0, vx), Math.max(y0, vz), Math.min(vw, x0 + n - Math.max(x0, vx)), Math.min(vh, y0 + n - Math.max(y0, vz)), N.text);
  }
  // Mouse press or drag inside the map: look there.
  const input = io.input, L = ui.layout;
  if (!input || !L) return null;
  let d = drags.get(ui) || false, look = null;
  const evs = input.events;
  for (let i = 0; i < evs.length; i++) {
    const ev = evs[i];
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

export function minimapPoint(ux, uy) {
  if (ux < X0 || uy < Y0 || ux >= X0 + NN || uy >= Y0 + NN) return null;
  return [((ux - X0 + 0.5) / NN) * MAP, ((uy - Y0 + 0.5) / NN) * MAP];
}

export { disc };
