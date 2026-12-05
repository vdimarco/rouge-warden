// Neon Stack world: a heist block of atlas tiles. Tile coordinates are the ground
// plane. World XZ is tile * TILE. World Y is up. One atlas pixel is TILE/16 wide.

import frames from "./art/neon-atlas.json" with { type: "json" };

export const TILE = 32;
export const GRID = 6;
// East curb at the south end of the street, tile (3.5, 5.5), so both alleys stay open. One tile wide along the street, 1.4 tall.
export const MACHINE = { x: 3.82, y: 5.5, hx: 0.18, hz: 0.5, h: 1.4 };
export function hitsMachine(x, y) {
  return Math.abs(x - MACHINE.x) < MACHINE.hx + 0.15 && Math.abs(y - MACHINE.y) < MACHINE.hz + 0.15;
}
const ATLAS = 1024;
const PX = TILE / 16;

export const PALETTE = [
  [0, 0, 0],
  [0x1a, 0x1a, 0x22],
  [0x2b, 0x2a, 0x33],
  [0x4a, 0x48, 0x52],
  [0x8a, 0x83, 0x78],
  [0xff, 0x3d, 0x8b],
  [0x3d, 0xe0, 0xe8],
  [0xb6, 0xf2, 0x3a],
  [0xf2, 0xa3, 0x3a],
  [0xf3, 0xe9, 0xd6],
  [0xc9, 0x8b, 0x3c],
];

// Opaque box inside each 24×32 runner frame: top, bottom, left, right insets.
export const RUNNER_BOX = {
  runner_idle: { top: 5, bottom: 3, left: 4, right: 8 },
  runner_run_0: { top: 8, bottom: 3, left: 3, right: 6 },
  runner_run_1: { top: 6, bottom: 3, left: 4, right: 8 },
  runner_run_2: { top: 8, bottom: 3, left: 3, right: 6 },
  runner_run_3: { top: 6, bottom: 3, left: 4, right: 8 },
  runner_crouch: { top: 9, bottom: 3, left: 4, right: 7 },
  runner_hack: { top: 5, bottom: 3, left: 4, right: 0 },
  runner_spotted: { top: 6, bottom: 3, left: 3, right: 4 },
};

function uvOf(name) {
  const f = frames.frames[name];
  return [
    f.x / ATLAS,
    1 - (f.y + f.h) / ATLAS,
    (f.x + f.w) / ATLAS,
    1 - f.y / ATLAS,
  ];
}

function slice(x, z, y, hx, hz, uv, kind, sign, bid, low, orient) {
  return { x, z, y, hx, hz, uv, kind, sign, bid, low, orient: orient || 0 };
}

export function hackStep(state, dt, holding) {
  const flash = state.flash || 0;
  const cool = state.cool || 0;
  const held = state.held || 0;
  if (flash > 0) {
    const left = Math.max(0, flash - dt);
    return { held: 0, flash: left, cool: left === 0 ? 10 : 0 };
  }
  if (cool > 0) return { held: 0, flash: 0, cool: Math.max(0, cool - dt) };
  if (!holding) return { held: 0, flash: 0, cool: 0 };
  const next = held + dt;
  if (next >= 1) return { held: 0, flash: 4, cool: 0 };
  return { held: next, flash: 0, cool: 0 };
}

export function rayHits(x0, z0, x1, z1, box) {
  const dx = x1 - x0, dz = z1 - z0;
  let t0 = 0, t1 = 1;
  const slabs = [[dx, x0, box.x - box.hx, box.x + box.hx], [dz, z0, box.z - box.hz, box.z + box.hz]];
  for (const [d, o, min, max] of slabs) {
    if (Math.abs(d) < 1e-8) { if (o < min || o > max) return false; continue; }
    let a = (min - o) / d, b = (max - o) / d;
    if (a > b) { const s = a; a = b; b = s; }
    t0 = Math.max(t0, a); t1 = Math.min(t1, b);
    if (t0 > t1) return false;
  }
  return true;
}

export function pathfind(blocked, x0, y0, x1, y1) {
  const sx = Math.floor(x0), sy = Math.floor(y0);
  const gx = Math.floor(x1), gy = Math.floor(y1);
  const inside = (x, y) => x >= 0 && y >= 0 && x < GRID && y < GRID;
  if (!inside(sx, sy) || !inside(gx, gy) || blocked(gx, gy)) return [];
  if (sx === gx && sy === gy) return [[gx + 0.5, gy + 0.5]];
  const key = (x, y) => x + y * GRID;
  const open = [[sx, sy]];
  const came = new Map();
  const g = new Map([[key(sx, sy), 0]]);
  const seen = new Set();
  while (open.length) {
    open.sort((a, b) => (g.get(key(a[0], a[1])) + Math.abs(a[0] - gx) + Math.abs(a[1] - gy))
      - (g.get(key(b[0], b[1])) + Math.abs(b[0] - gx) + Math.abs(b[1] - gy)));
    const [x, y] = open.shift();
    const k = key(x, y);
    if (seen.has(k)) continue;
    seen.add(k);
    if (x === gx && y === gy) {
      const out = [[gx + 0.5, gy + 0.5]];
      let cur = k;
      while (came.has(cur)) {
        cur = came.get(cur);
        const cx = cur % GRID, cy = (cur - cx) / GRID;
        out.push([cx + 0.5, cy + 0.5]);
      }
      out.reverse();
      return out;
    }
    const base = g.get(k);
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = x + dx, ny = y + dy;
      if (!inside(nx, ny) || blocked(nx, ny) || seen.has(key(nx, ny))) continue;
      const nk = key(nx, ny);
      const ng = base + 1;
      if (ng < (g.get(nk) ?? 1e9)) {
        g.set(nk, ng);
        came.set(nk, k);
        open.push([nx, ny]);
      }
    }
  }
  return [];
}

function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const BODY = ["wall_plain", "wall_dark", "side_face"];

export function build(seed) {
  const slices = [];
  const buildings = [];
  const lights = [];
  const signMeta = [];
  const blocked = Array.from({ length: GRID }, () => Array(GRID).fill(false));

  // Lots beside a two-tile street (tx 2–3). Rows 2 and 4 are the side alleys.
  // Low, so the camera sees into the street: the tower at the back corner is 4 storeys, the sign lots and the
  // rest of the back row 2, and the two front rows 1, so nothing near the camera hides the runner.
  const spots = [
    [0, 0], [1, 0], [4, 0], [5, 0],
    [0, 1], [1, 1], [4, 1], [5, 1],
    [0, 3], [1, 3], [4, 3], [5, 3],
    [0, 5], [1, 5], [4, 5], [5, 5],
  ];
  const nseed = (Number(seed) || 1) >>> 0;
  const rand = mulberry32(nseed || 1);
  // Plates sit on storeys 1–2. A non-sign lot between a plate and the camera is one storey.
  const signLots = [[1, 1], [4, 1], [0, 1], [5, 1]];
  const signKey = new Set(signLots.map(([x, y]) => x + "," + y));
  // rand() still runs once a lot, so a seed keeps the same walls, windows and props as before.
  const lots = spots.map(([tx, ty]) => { rand(); return [tx, ty, tx === 0 && ty === 0 ? 4 : ty <= 1 ? 2 : 1]; });
  const blockedFront = (tx, ty) => signLots.some(([sx, sy]) => tx === sx && ty > sy);
  const propNames = [];
  let ac = 0;
  for (let i = 0; i < lots.length; i++) {
    const r = rand();
    let name = r < 0.34 ? "ac_unit" : r < 0.67 ? "water_tank" : "antenna";
    if (name === "ac_unit" && ++ac > 6) name = rand() < 0.5 ? "water_tank" : "antenna";
    propNames.push(name);
  }
  const lotH = (ax, ay) => {
    for (let i = 0; i < lots.length; i++) if (lots[i][0] === ax && lots[i][1] === ay) return lots[i][2];
    return 0;
  };
  lots.forEach(([tx, ty, storeys], bi) => {
    blocked[tx][ty] = true;
    const x = (tx + 0.5) * TILE;
    const z = (ty + 0.5) * TILE;
    const b = { tx, ty, h: storeys, x, z, hx: TILE / 2 - 0.5, hz: TILE / 2 - 0.5, prop: propNames[bi] };
    buildings.push(b);
    const streetEast = tx < 3;
    const windows = Math.min(storeys, 2);
    const lit = new Set();
    while (lit.size < windows) lit.add(Math.floor(rand() * storeys));
    const tint = bi % 3;
    const wallKind = (s) => 8 + tint * 0.03 + (storeys === 1 || s === storeys - 1 ? 0.02 : s === 0 ? 0.01 : 0);
    // Orient 2 faces +Z when hx > 0. Orient 1 faces -X when hx > 0. East and north
    // flip hx so the front face points outward and back-face culling keeps it.
    const faces = [
      { nx: tx, ny: ty + 1, px: x, pz: (ty + 1) * TILE - 0.8, orient: 2, flip: false, shop: true },
      { nx: tx, ny: ty - 1, px: x, pz: ty * TILE + 0.8, orient: 2, flip: true, shop: false },
      { nx: tx + 1, ny: ty, px: (tx + 1) * TILE - 0.8, pz: z, orient: 1, flip: true, shop: streetEast },
      { nx: tx - 1, ny: ty, px: tx * TILE + 0.8, pz: z, orient: 1, flip: false, shop: !streetEast },
    ];
    const street = streetEast ? faces[2] : faces[3];
    if (lotH(street.nx, street.ny) > 0) {
      const outer = streetEast ? faces[3] : faces[2];
      if (lotH(outer.nx, outer.ny) === 0) outer.shop = true;
    }
    for (const f of faces) {
      const cover = lotH(f.nx, f.ny);
      for (let s = cover; s < storeys; s++) {
        const body = BODY[Math.floor(rand() * BODY.length)];
        const above = signKey.has(tx + "," + ty) && s >= 2 && f === faces[0];
        let tex = body;
        if (s === 0 && f.shop) tex = rand() < 0.5 ? "shopfront" : "door";
        else if (above) tex = "wall_lit2";
        else if (lit.has(s) || s === storeys - 1) tex = "wall_lit1";
        let uv = uvOf(tex);
        let hx = TILE / 2;
        if (f.flip) { uv = [uv[2], uv[1], uv[0], uv[3]]; hx = -hx; }
        slices.push(slice(f.px, f.pz, (s + 0.5) * TILE, hx, TILE / 2, uv, wallKind(s), 0, bi, s === 0, f.orient));
      }
    }
    slices.push(slice(x, z, storeys * TILE, TILE / 2, TILE / 2, uvOf("roof_cap"), 11, 0, bi, false, 0));
    const addProp = (name, ox, oz) => {
      const fr = frames.frames[name];
      const scale = Math.min(1, (TILE * 0.5) / (fr.h * PX), (TILE * 0.5) / (fr.w * PX));
      const ph = fr.h * PX * scale;
      slices.push(slice(x + ox, z + oz, storeys * TILE + ph / 2, fr.w * PX * scale / 2, ph / 2, uvOf(name), 12, 0, bi, false, 2));
    };
    if (!blockedFront(tx, ty)) addProp(propNames[bi], 0, 2);
    if (ty === 5 && storeys === 1) {
      addProp(propNames[bi] === "antenna" ? "ac_unit" : "antenna", -6, 4);
      if (tx === 1 || tx === 4) addProp("water_tank", 6, 3);
    }
  });

  // Filler ring outside the walkable grid, no taller than this block's tower.
  // Segments carry their own id so the camera cutaway can drop the one in front.
  const fillers = [];
  let bid = 16;
  let top = 1;
  for (const b of buildings) if (b.h > top) top = b.h;
  const dark = uvOf("wall_dark");
  const darkF = [dark[2], dark[1], dark[0], dark[3]];
  const wall = (px, pz, hx, y0, y1, orient) => {
    slices.push(slice(px, pz, (y0 + y1) / 2, hx, (y1 - y0) / 2, hx < 0 ? darkF : dark, 8, -1, bid, false, orient));
  };
  const box = (tx, ty, tw, td, s0, s1, ix, iz) => {
    const x = (tx + tw * 0.5) * TILE, z = (ty + td * 0.5) * TILE;
    const hx = tw * TILE * 0.5 - ix, hz = td * TILE * 0.5 - iz;
    const y0 = s0 * TILE, y1 = Math.min(s1, top) * TILE;
    fillers.push({ x, z, hx: hx + ix, hz: hz + iz, bid });
    wall(x, z + hz, hx + ix, y0, y1, 2);
    wall(x, z - hz, -(hx + ix), y0, y1, 2);
    wall(x + hx, z, -(hz + iz), y0, y1, 1);
    wall(x - hx, z, hz + iz, y0, y1, 1);
    // Sign 1 marks a filler roof: the shader draws it darker and gritty, so the lit block leads.
    slices.push(slice(x, z, y1, hx + ix, hz + iz, uvOf("roof_cap"), 11, 1, bid, false, 0));
    // Rooftop clutter in silhouette (kind 12), from the filler's own number so the block's seed is untouched.
    const kit = ["water_tank", "antenna", "ac_unit"];
    for (let k = 0; k < 2; k++) {
      const name = kit[(bid + k) % 3];
      const fr = frames.frames[name];
      const scale = Math.min(1, (TILE * 0.5) / (fr.h * PX), (TILE * 0.5) / (fr.w * PX));
      const ph = fr.h * PX * scale;
      const ox = ((bid * 7 + k * 13) % 5 - 2) / 5 * (hx + ix) * 0.8;
      const oz = (k ? -1 : 1) * ((bid * 3) % 4 + 1) / 5 * (hz + iz) * 0.7;
      slices.push(slice(x + ox, z + oz, y1 + ph / 2, fr.w * PX * scale / 2, ph / 2, uvOf(name), 12, 0, bid, false, 2));
    }
    bid++;
  };
  for (let i = 0; i < 6; i++) {
    const ty = -3 + i * 2;
    box(-2, ty, 2, 2, 0, 2, 0, 0.5);
    box(6, ty, 2, 2, 0, 2, 0, 0.5);
  }
  box(0, -3, 2, 3, 0, 3, 0.5, 0);
  box(4, -3, 2, 3, 0, 3, 0.5, 0);
  box(0, 6, 2, 3, 0, 1, 0.5, 0);
  box(4, 6, 2, 3, 0, 2, 0.5, 0);

  // Street and sidewalks. Outside the block the ground is the clear colour, #1A1A22.
  const gy0 = -2, gy1 = GRID + 16;
  for (let ty = gy0; ty < gy1; ty++) for (let tx = -6; tx < GRID + 4; tx++) {
    const street = tx === 2 || tx === 3;
    const alley = ty === 2 || ty === 4;
    const inside = tx >= 0 && ty >= 0 && tx < GRID && ty < GRID;
    const x = (tx + 0.5) * TILE;
    const z = (ty + 0.5) * TILE;
    if (!street && !inside) continue;
    let name = "asphalt_1";
    if (street && ty % 2 === 0) name = "lane_dash";
    else if (!alley && tx === 1) name = "curb_e";
    else if (!alley && tx === 4) name = "curb_w";
    else if (alley) name = "asphalt_2";
    else if (!street) name = "sidewalk";
    slices.push(slice(x, z, 0.15, TILE / 2, TILE / 2, uvOf(name), 0, 0, -1, true, 0));
  }

  // One skyline quad. Its width is fitted to the frame each orientation.
  slices.push(slice(
    3 * TILE, -1.2 * TILE, 3.7 * TILE,
    14 * TILE, 1.6 * TILE,
    uvOf("backdrop"), 5, 0, -1, true, 2,
  ));

  // 15×32 plates on storeys 1–2. Cross and arrow hang into the street from the
  // same lots as noodle and bar, so each plate stays 15 wide and the pairs do not overlap.
  const signs = [
    { name: "noodle", colour: "#FF3D8B", frame: "sign_0", tx: 1, ty: 1, street: true, lx: 1.7, ly: 0.25, x: 47 },
    { name: "cross", colour: "#B6F23A", frame: "sign_2", tx: 1, ty: 1, street: true, lx: 1.05, ly: 0.85, x: 79 },
    { name: "bar", colour: "#3DE0E8", frame: "sign_1", tx: 4, ty: 1, street: true, lx: 4.3, ly: 0.25, x: 144 },
    { name: "arrow", colour: "#F2A33A", frame: "sign_3", tx: 4, ty: 1, street: true, lx: 5.15, ly: 0.35, x: 114 },
    { name: "eye", colour: "#FF3D8B", frame: "sign_4", tx: 0, ty: 1, street: false, buzz: true, lx: 2.9, ly: 0.4, x: 16 },
    { name: "glyph", colour: "#3DE0E8", frame: "sign_5", tx: 5, ty: 1, street: false, lx: 5.8, ly: 0.3, x: 176 },
  ];
  signs.forEach((def, si) => {
    const fr = frames.frames[def.frame + "_on"];
    const hw = TILE / 2 - 1;
    const hh = TILE;
    const host = buildings.find((b) => b.tx === def.tx && b.ty === def.ty);
    const x = def.x;
    const z = (def.ty + 1) * TILE - 0.35;
    const y = TILE;
    slices.push(slice(x, z, y, hw, hh, uvOf(def.frame + "_on"), 3, si + 1, host ? buildings.indexOf(host) : -1, false, 2));
    signMeta.push({
      name: def.name, colour: def.colour, w: fr.w, h: fr.h, tx: def.tx, ty: def.ty,
      buzz: !!def.buzz, street: def.street, frame: def.frame, x: def.lx, y: def.ly,
      plate: { x, z, y, hx: hw, hz: hh, orient: 2 },
    });
    lights.push({
      x: def.lx, y: def.ly, z: y, colour: def.colour, type: "neon", street: !!def.street,
      on: true, sign: si, radius: TILE * 2, buzz: !!def.buzz, name: def.name,
    });
  });

  // The terminal is a kiosk at street level, on the far side of its tile, so the runner stands in front of it
  // to hack. The exit is a cyan door. The game moves both to each job's tiles.
  const term = { x: 3.5, y: 0.5 };
  const termFr = frames.frames.terminal_0;
  const termH = termFr.h * PX * 1.4;
  slices.push(slice(term.x * TILE, (term.y - 0.32) * TILE, termH / 2, termFr.w * PX * 0.7, termH / 2, uvOf("terminal_0"), 9, 0, -1, true, 2));
  const exit = { x: 0.5, y: 4.5 };
  const exitFr = frames.frames.exit_locked;
  const exitH = exitFr.h * PX;
  slices.push(slice(exit.x * TILE, exit.y * TILE, exitH / 2, exitFr.w * PX / 2, exitH / 2, uvOf("exit_locked"), 9, 0, -1, true, 2));

  const streetProps = [
    ["trash_bag", 1.15, 2.5],
    ["bike", 1.6, 4.5],
    ["steam_vent_0", 2.35, 1.2],
    ["vending", 3.55, 4.5],
  ];
  streetProps.forEach(([name, tx, ty]) => {
    const fr = frames.frames[name];
    const hh = fr.h * PX / 2;
    slices.push(slice(tx * TILE, ty * TILE, hh, fr.w * PX / 2, hh, uvOf(name), name.startsWith("steam") ? 6 : 9, 0, -1, true, 2));
  });

  const runner = frames.frames.runner_idle;
  slices.push(slice(0, 0, runner.h * PX / 2, runner.w * PX / 2, runner.h * PX / 2, uvOf("runner_idle"), 1, 0, -1, true, 2));

  // Corridor machine on the east edge of the street. Column 2 stays open.
  const mx = MACHINE.x * TILE, mz = MACHINE.y * TILE, mh = MACHINE.h * TILE;
  const boxX = MACHINE.hx * TILE, boxZ = MACHINE.hz * TILE;
  const face = (px, pz, y, hx, hz, orient, kind, sign) => {
    slices.push(slice(px, pz, y, hx, hz, uvOf("wall_dark"), kind, sign, -1, true, orient));
  };
  face(mx, mz + boxZ, mh / 2, boxX, mh / 2, 2, 14, 0);
  face(mx, mz - boxZ, mh / 2, -boxX, mh / 2, 2, 14, 0);
  face(mx + boxX, mz, mh / 2, -boxZ, mh / 2, 1, 14, 0);
  face(mx - boxX, mz, mh / 2, boxZ, mh / 2, 1, 14, 0);
  slices.push(slice(mx, mz, mh, boxX, boxZ, uvOf("wall_dark"), 14, 0, -1, true, 0));
  face(mx, mz + boxZ + 0.35, mh * 0.58, boxX * 0.72, mh * 0.34, 2, 15, 0);
  face(mx, mz + boxZ + 0.7, mh * 0.58, boxX * 0.5, mh * 0.22, 2, 16, 0);

  // Skyline cards sit on the filler tops and draw last, so the depth test drops what the block hides.
  const card = (px, pz, span, y0, y1, orient, flip) => {
    let hx = span * TILE * 0.5;
    fillers.push({
      x: px, z: pz,
      hx: orient < 1.5 ? 8 : hx,
      hz: orient < 1.5 ? hx : 8,
      bid,
    });
    if (flip) hx = -hx;
    slices.push(slice(px, pz, (y0 + y1) / 2, hx, (y1 - y0) / 2, flip ? darkF : dark, 8, -1, bid, false, orient));
    bid++;
  };
  const wide = 12, yTop = 8 * TILE;
  card(-2.6 * TILE, 3 * TILE, wide, 2 * TILE, yTop, 1, true);
  card(8.6 * TILE, 3 * TILE, wide, 2 * TILE, yTop, 1, false);
  card(3 * TILE, -3.6 * TILE, 10, 3 * TILE, yTop, 2, false);
  card(3 * TILE, 9.6 * TILE, 10, 1 * TILE, yTop, 2, true);

  return {
    seed: Number(seed) || 1,
    frames: frames.frames,
    slices,
    buildings,
    blocked,
    lights,
    signs: signMeta,
    spawn: { x: 2.5, y: 5.2 },
    // Where the kiosk and door stand when no job has placed them (scene checks); each job moves them.
    goals: { exit: { x: 0.5, y: 4.5 }, terminal: { x: 3.5, y: 0.5 } },
    machine: { x: mx, z: mz, hx: boxX, hz: boxZ, h: mh },
    fillers,
  };
}
