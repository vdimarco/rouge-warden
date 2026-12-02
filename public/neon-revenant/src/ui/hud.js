// ui/hud.js: the in-game HUD. Lane O. Spec: docs/REFERENCE_ANALYSIS.md "HUD", G2, G5, G17, G18.
//
// Crisp and flat, at backbuffer resolution: rounded-rect frames and bars, pixel text at a whole
// scale. Sizes below are in HUD units; one unit is ui.u px (half a game pixel at even present
// scales). Everything is pushed to BATCH.HUD through ui/draw.js, back to front, and drawn by
// ui.flush(). hud.draw() makes no objects and no strings.
//
//   top left      framed flame-skull portrait, red segmented health bar with numbers and the
//                 rally part, blue shield bar with its number inside, 4-pip energy bar with a
//                 bolt, item slots: R medkit (count), Q grenade (energy cost, cooldown ring), and
//                 E skill 2 only while state.skill2Count > 0
//   top right     minimap (room graph: coloured links, visited rooms, player dot), Bits,
//                 Neural Cells, run timer
//   bottom left   stat chips, only once the run holds one
//   bottom right  weapon label, saber slot (orange cooldown ring), blaster slot (the ring is the
//                 heat meter, from player.heat / player.overheated), swap mark
//   map overlay   drawn through ui.mapOverlay() by the 'map' screen of ui/menus.js
//   centre        context prompt tag "[E] ACCESS terminal"; boss bar when hud.state.bossMax > 0
//
// What the game feeds it: `player` (hp, maxHp, recoverable, shield, maxShield, energy) and `run`
// (gold, cells, flask, scrolls[3], timeTicks) as in CONTRACTS, plus hud.state for the rest.

import { TICK_RATE } from '../config.js';
import { ICON } from './icons.js';

const COL = Object.freeze({
  panel: 0x0a0e16, void: 0x05070d, line: 0x4a5868, frame: 0x9aa7b8, text: 0xcfd8e3, dim: 0x8a97a8, white: 0xffffff, ink: 0x10151f,
  hp: 0xff3340, hpEmpty: 0x3a0d14, rally: 0xb8480c, shield: 0x2a8cff, shieldEmpty: 0x0c2238,
  heatLow: 0xffd75a, heatMid: 0xff7a1a, heatHigh: 0xff3340,
  energy: 0x3dff8a, energyEmpty: 0x0d2a1c, energyLine: 0x1f5e63, bits: 0xffd75a, cells: 0x35d6e8,
  orange: 0xff7a1a, orangeDim: 0x4a2a10, cap: 0xe6ebf2, key: 0xffd75a,
  linkGreen: 0x3dff8a, linkBlue: 0x2a8cff, linkPurple: 0x7a3cff, magenta: 0xff3fd0,
});
const LINK_COL = [COL.linkGreen, COL.linkBlue, COL.linkPurple, COL.orange];
const CHIP_COL = [COL.hp, COL.linkPurple, COL.energy];
const MAX_NODES = 32, MAX_LINKS = 64;
const ENERGY_PIPS = 4;
const LABEL_HOLD = 240, LABEL_FADE = 40;   // ticks the weapon label is solid, then fading
const PROMPT_FLIP = 54;                    // view px from the prompt anchor (46 above the feet) to under the feet
const BIOME_NAMES = { undercroft: 'UNDERCROFT', scaffold: 'SCAFFOLD ROW', bazaar: 'BAZAAR', foundry: 'FOUNDRY' };
const TAG_NAMES = { entrance: 'ENTRANCE', combat: 'COMBAT', exit: 'EXIT', treasure: 'TREASURE', terminal: 'TERMINAL', challenge: 'CHALLENGE' };

/**
 * @param {object} font ui/font.js font
 * @param {object} batcher gl/batch.js batcher (the one `ui` was made with)
 * @param {object} ui ui/draw.js createUi(...)
 * @returns {Hud}
 */
export function createHud(font, batcher, ui) {
  const nodeX = new Int16Array(MAX_NODES), nodeY = new Int16Array(MAX_NODES);
  const linkA = new Uint8Array(MAX_LINKS), linkB = new Uint8Array(MAX_LINKS), linkKind = new Uint8Array(MAX_LINKS);
  const known = new Uint8Array(MAX_NODES);
  let nodes = 0, links = 0, minX = 0, minY = 0, maxX = 0, maxY = 0;
  let frame = 0;
  let lastRun = null;        // the run record of the last draw(), for the map overlay
  // The weapon label shows for a while after a run starts or the weapons change, then fades out.
  let labelName = '', labelRun = null, labelFrom = 0, labelLast = 0;

  const state = {
    /** Label over the weapon slots. */
    weaponName: 'Plasma Saber & Laser Blaster',
    /** Cooldown left, 0 (ready) .. 1 (just used). */
    cdMelee: 0, cdRanged: 0, cdSkill1: 0, cdSkill2: 0,
    /** Energy pips skill 1 (the grenade) costs: shown on the Q slot, which dims when short. */
    skill1Cost: 1,
    /** Charges of the skill slots. The E slot is drawn only while skill2Count > 0; skill1Count is not drawn. */
    skill1Count: 0, skill2Count: 0,
    /** Context prompt. An empty verb hides it. x, y are view px (0..480, 0..270) or NaN for the default spot. */
    promptKey: 'E', promptVerb: '', promptNoun: '', promptX: NaN, promptY: NaN,
    /** Boss bar. bossMax 0 hides it. */
    bossName: '', bossHp: 0, bossMax: 0,
    /** Index of the room the player is in (minimap). */
    mapCurrent: 0,
    /** Hide the whole HUD (title screen). */
    hidden: false,
    /** The on-screen touch controls are in use: no keyboard key caps, the prompt names the USE button. */
    touch: false,
  };

  function keyCap(x, y, letter, u) {
    if (state.touch) return;                 // a phone has no J, K, Q or R key
    ui.rect(x, y, 11 * u, 11 * u, 2 * u, COL.ink, 1);
    ui.rect(x + u, y + u, 9 * u, 9 * u, u, COL.cap, 1);
    ui.text(letter, x + 3 * u, y + 2 * u, COL.ink, 0, u);
  }

  function slot(x, y, size, icon, count, key, cd, u) {
    ui.rect(x, y, size * u, size * u, 4 * u, COL.panel, 0.85);
    ui.frame(x, y, size * u, size * u, 4 * u, u, COL.line, 1);
    const iw = ui.iconW(icon) * 2 * u, ih = ui.iconH(icon) * 2 * u;
    ui.icon(icon, x + ((size * u - iw) >> 1), y + ((size * u - ih) >> 1), 2 * u, 0xffffff, count === 0 ? 0.35 : 1);
    if (cd > 0) {
      ui.rect(x + u, y + u, (size - 2) * u, (size - 2) * u, 3 * u, COL.void, 0.6);
      ui.ring(x + 3 * u, y + 3 * u, (size - 6) * u, 3 * u, cd, COL.orange, 1);
    }
    if (count >= 0) ui.number(count, x + size * u - 2 * u - font.numberWidth(count, 1, u, 1), y + size * u - 11 * u, COL.white, 1, u, 1);
    if (key) keyCap(x - 3 * u, y - 3 * u, key, u);
  }

  /** Caption under an item slot, centred on cx. */
  function label(s, cx, y, u) {
    const w = font.width(s, 0, u);
    ui.rect(cx - (w >> 1) - 2 * u, y - u, w + 4 * u, 9 * u, 2 * u, COL.void, 0.75);
    ui.text(s, cx - (w >> 1), y, COL.text, 0, u);
  }

  /** The Q slot: the grenade, its energy cost (bolt and number), dim when the energy is short. */
  function grenadeSlot(x, y, energy, u) {
    const cost = state.skill1Cost, short = energy < cost;
    slot(x, y, 32, ICON.GRENADE, -1, '', state.cdSkill1, u);
    if (short) ui.rect(x + u, y + u, 30 * u, 30 * u, 3 * u, COL.void, 0.65);
    ui.rect(x + 15 * u, y + 20 * u, 17 * u, 12 * u, 2 * u, COL.void, 0.95);
    ui.frame(x + 15 * u, y + 20 * u, 17 * u, 12 * u, 2 * u, u, short ? COL.hp : COL.energyLine, 1);
    ui.icon(ICON.BOLT, x + 16 * u, y + 22 * u, u, 0xffffff, 1);
    ui.number(cost, x + 24 * u, y + 22 * u, short ? COL.hp : COL.energy, 1, u, 1);
    keyCap(x - 3 * u, y - 3 * u, 'Q', u);
  }

  function weapon(x, y, icon, key, cd, u) {
    const d = 44 * u;
    ui.disc(x, y, d, COL.panel, 0.85);
    ui.ring(x, y, d, 3 * u, 1, COL.orangeDim, 1);
    ui.ring(x, y, d, 3 * u, 1 - cd, COL.orange, 1);
    ui.icon(icon, x + 6 * u, y + 6 * u, 2 * u, 0xffffff, cd > 0 ? 0.5 : 1);
    keyCap(x - 2 * u, y - 2 * u, key, u);
  }

  /** The blaster slot: cold it looks ready (full orange ring); warm, the ring is the heat meter. */
  function blaster(x, y, key, heat, locked, tick, u) {
    const d = 44 * u, h = heat > 1 ? 1 : heat > 0 ? heat : 0;
    const col = locked || h >= 0.7 ? COL.heatHigh : h >= 0.45 ? COL.heatMid : COL.heatLow;
    ui.disc(x, y, d, COL.panel, 0.85);
    if (h <= 0 && !locked) ui.ring(x, y, d, 3 * u, 1, COL.orange, 1);
    else {
      ui.ring(x, y, d, 5 * u, 1, COL.orangeDim, 1);
      ui.ring(x, y, d, 5 * u, h, col, locked && ((tick >> 3) & 1) ? 0.55 : 1);
    }
    ui.icon(ICON.BLASTER, x + 6 * u, y + 6 * u, 2 * u, 0xffffff, locked ? 0.35 : 1);
    if (locked) {
      ui.rect(x + 9 * u, y + 17 * u, 26 * u, 11 * u, 2 * u, COL.void, 0.9);
      ui.text('HOT', x + 13 * u, y + 19 * u, (tick >> 3) & 1 ? COL.white : COL.heatHigh, 0, u);
    }
    keyCap(x - 2 * u, y - 2 * u, key, u);
  }

  /** Full-screen map: the room graph, large, with the state of every room. */
  function drawOverlay(tick) {
    if (!ui.layer) return;
    const base = ui.u, L = ui.left, T = ui.top, R = ui.right, B = ui.bottom;
    const u = (R - L) >= 900 * base ? 2 * base : base;
    const w = 440 * u, h = 190 * u, x = (L + R - w) >> 1, y = (T + B - h) >> 1;
    ui.rect(0, 0, ui.backW, ui.backH, 0, COL.void, 0.72);
    ui.rect(x, y, w, h, 6 * u, COL.panel, 0.95);
    ui.frame(x, y, w, h, 6 * u, 2 * u, COL.line, 1);
    ui.rect(x + 2 * u, y + 2 * u, w - 4 * u, 3 * u, 0, COL.cells, 1);
    ui.text('MAP', x + 14 * u, y + 14 * u, COL.cells, 1, 2 * u);
    const level = lastRun && lastRun.level ? lastRun.level : null;
    const biome = level && BIOME_NAMES[lastRun.biomeId];
    if (biome) ui.text(biome, x + w - 14 * u - font.width(biome, 1, u), y + 17 * u, COL.text, 1, u);
    const visited = hud.visited, cur = state.mapCurrent;
    const nw = 34 * u, nh = 24 * u;
    const cols = maxX - minX, rows = maxY - minY;
    let stepX = cols > 0 ? Math.floor((w - 40 * u - nw) / cols) : 0;
    let stepY = rows > 0 ? Math.floor((h - 100 * u - nh) / rows) : 0;
    if (stepX > 72 * u) stepX = 72 * u;
    if (stepY > 36 * u) stepY = 36 * u;
    const ox = x + ((w - cols * stepX - nw) >> 1), oy = y + 52 * u + ((h - 100 * u - rows * stepY - nh) >> 1);
    const t = 3 * u;
    for (let i = 0; i < links; i++) {
      const a = linkA[i], b = linkB[i];
      const ax = ox + (nodeX[a] - minX) * stepX + (nw >> 1), ay = oy + (nodeY[a] - minY) * stepY + (nh >> 1);
      const bx = ox + (nodeX[b] - minX) * stepX + (nw >> 1), by = oy + (nodeY[b] - minY) * stepY + (nh >> 1);
      const al = (visited[a] || a === cur) && (visited[b] || b === cur) ? 1 : 0.35;
      ui.rect(Math.min(ax, bx) - (t >> 1), ay - (t >> 1), Math.abs(bx - ax) + t, t, 0, LINK_COL[linkKind[i] & 3], al);
      ui.rect(bx - (t >> 1), Math.min(ay, by) - (t >> 1), t, Math.abs(by - ay) + t, 0, LINK_COL[linkKind[i] & 3], al);
    }
    let cleared = 0;
    for (let i = 0; i < nodes; i++) {
      const nx = ox + (nodeX[i] - minX) * stepX, ny = oy + (nodeY[i] - minY) * stepY;
      const room = level ? level.rooms[i] : null;
      const seen = visited[i] || i === cur;
      const done = seen && !!(room && room.state && room.state.cleared);
      if (done) cleared++;
      ui.rect(nx, ny, nw, nh, 3 * u, COL.ink, 1);
      if (seen) ui.rect(nx + 3 * u, ny + 3 * u, nw - 6 * u, nh - 6 * u, u, done ? COL.energyEmpty : COL.hpEmpty, 1);
      ui.frame(nx, ny, nw, nh, 3 * u, u, done ? COL.energy : seen ? COL.hp : COL.line, 1);
      if (!seen) ui.text('?', nx + (nw >> 1) - 3 * u, ny + (nh >> 1) - 4 * u, COL.dim, 1, u);
      if (i === cur) {
        ui.frame(nx - 3 * u, ny - 3 * u, nw + 6 * u, nh + 6 * u, 4 * u, 2 * u, COL.white, 1);
        ui.rect(nx + (nw >> 1) - 4 * u, ny + (nh >> 1) - 4 * u, 8 * u, 8 * u, 2 * u, (tick >> 4) & 1 ? COL.orange : COL.bits, 1);
        ui.text('YOU', nx + (nw >> 1) - 8 * u, ny - 13 * u, COL.white, 0, u);
      }
      const tag = seen && room ? TAG_NAMES[room.tag] : null;
      if (tag) ui.text(tag, nx + ((nw - font.width(tag, 0, u)) >> 1), ny + nh + 7 * u, i === cur ? COL.white : COL.dim, 0, u);
    }
    const fy = y + h - 36 * u;
    let tx = ui.text('ROOMS CLEARED ', x + 14 * u, fy, COL.dim, 0, u);
    tx = ui.number(cleared, tx, fy, COL.white, 0, u, 1);
    tx = ui.text(' / ', tx, fy, COL.dim, 0, u);
    ui.number(nodes, tx, fy, COL.white, 0, u, 1);
    ui.rect(x + w - 196 * u, fy, 7 * u, 7 * u, u, COL.energy, 1);
    ui.text('CLEARED', x + w - 186 * u, fy, COL.dim, 0, u);
    ui.rect(x + w - 132 * u, fy, 7 * u, 7 * u, u, COL.hp, 1);
    ui.text('HOSTILE', x + w - 122 * u, fy, COL.dim, 0, u);
    ui.frame(x + w - 68 * u, fy, 7 * u, 7 * u, u, u, COL.line, 1);
    ui.text('UNSEEN', x + w - 58 * u, fy, COL.dim, 0, u);
    if (!state.touch) ui.text('TAB / ESC  CLOSE', x + ((w - font.width('TAB / ESC  CLOSE', 0, u)) >> 1), y + h - 18 * u, COL.orange, 0, u);
  }

  function drawMap(x, y, w, h, u, tick) {
    ui.rect(x, y, w, h, 4 * u, COL.void, 0.7);
    ui.frame(x, y, w, h, 4 * u, u, COL.line, 1);
    if (nodes === 0) return;
    const visited = hud.visited, cur = state.mapCurrent;
    for (let i = 0; i < nodes; i++) known[i] = visited[i] || i === cur ? 2 : 0;
    for (let i = 0; i < links; i++) {
      const a = linkA[i], b = linkB[i];
      if (known[a] === 2 && known[b] === 0) known[b] = 1;
      if (known[b] === 2 && known[a] === 0) known[a] = 1;
    }
    const nw = 10 * u, nh = 6 * u, pad = 8 * u;
    const cols = maxX - minX, rows = maxY - minY;
    let stepX = cols > 0 ? Math.floor((w - 2 * pad - nw) / cols) : 0;
    let stepY = rows > 0 ? Math.floor((h - 2 * pad - nh) / rows) : 0;
    if (stepX > 22 * u) stepX = 22 * u;
    if (stepY > 16 * u) stepY = 16 * u;
    const ox = x + ((w - cols * stepX - nw) >> 1), oy = y + ((h - rows * stepY - nh) >> 1);
    const t = 2 * u;
    for (let i = 0; i < links; i++) {
      const a = linkA[i], b = linkB[i];
      if (known[a] !== 2 && known[b] !== 2) continue;
      const ax = ox + (nodeX[a] - minX) * stepX + (nw >> 1), ay = oy + (nodeY[a] - minY) * stepY + (nh >> 1);
      const bx = ox + (nodeX[b] - minX) * stepX + (nw >> 1), by = oy + (nodeY[b] - minY) * stepY + (nh >> 1);
      const c = LINK_COL[linkKind[i] & 3], al = known[a] === 2 && known[b] === 2 ? 1 : 0.55;
      // an L: along x at a's row, then along y at b's column
      ui.rect(Math.min(ax, bx) - (t >> 1), ay - (t >> 1), Math.abs(bx - ax) + t, t, 0, c, al);
      ui.rect(bx - (t >> 1), Math.min(ay, by) - (t >> 1), t, Math.abs(by - ay) + t, 0, c, al);
    }
    for (let i = 0; i < nodes; i++) {
      if (!known[i]) continue;
      const nx = ox + (nodeX[i] - minX) * stepX, ny = oy + (nodeY[i] - minY) * stepY;
      ui.rect(nx, ny, nw, nh, u, COL.ink, 1);
      if (i === cur) {
        ui.rect(nx + u, ny + u, nw - 2 * u, nh - 2 * u, 0, COL.text, 1);
        ui.frame(nx - u, ny - u, nw + 2 * u, nh + 2 * u, 2 * u, u, COL.white, 1);
        const blink = (tick >> 4) & 1;
        ui.rect(nx + (nw >> 1) - 2 * u, ny + (nh >> 1) - 2 * u, 4 * u, 4 * u, u, blink ? COL.orange : COL.bits, 1);
      } else {
        ui.frame(nx, ny, nw, nh, u, u, known[i] === 2 ? COL.frame : COL.line, 1);
        if (known[i] === 2) ui.rect(nx + 2 * u, ny + 2 * u, nw - 4 * u, nh - 4 * u, 0, COL.line, 1);
      }
    }
  }

  const hud = {
    state,
    /** Set visited[i] = 1 when room i has been entered (minimap). */
    visited: new Uint8Array(MAX_NODES),

    /**
     * Give the minimap its graph. Call when a level is made, not per frame.
     * @param {{x:number, y:number}[]} nodeList room positions on a whole-number grid
     * @param {{a:number, b:number, kind?:number}[]} linkList room index pairs; kind 0 green, 1 blue, 2 purple, 3 orange
     */
    setMap(nodeList, linkList) {
      nodes = Math.min(nodeList.length, MAX_NODES);
      links = 0;
      minX = minY = 32767; maxX = maxY = -32768;
      for (let i = 0; i < nodes; i++) {
        nodeX[i] = nodeList[i].x; nodeY[i] = nodeList[i].y;
        if (nodeX[i] < minX) minX = nodeX[i];
        if (nodeX[i] > maxX) maxX = nodeX[i];
        if (nodeY[i] < minY) minY = nodeY[i];
        if (nodeY[i] > maxY) maxY = nodeY[i];
      }
      for (let i = 0; i < linkList.length && links < MAX_LINKS; i++) {
        const l = linkList[i];
        if (!(l.a >= 0 && l.a < nodes && l.b >= 0 && l.b < nodes)) continue;
        linkA[links] = l.a; linkB[links] = l.b; linkKind[links] = l.kind | 0; links++;
      }
      hud.visited.fill(0);
    },

    /** Show the prompt tag. x, y in view px (the thing's top centre) or omitted for the default spot. */
    prompt(key, verb, noun, x, y) {
      state.promptKey = key; state.promptVerb = verb; state.promptNoun = noun || '';
      state.promptX = x === undefined ? NaN : x; state.promptY = y === undefined ? NaN : y;
    },
    clearPrompt() { state.promptVerb = ''; },

    /**
     * Push the HUD for this frame. Call inside the 'hud' drawer after ui.begin(frameGraph.hud).
     * @param {{tick?: number}} view  @param {object} player  @param {object} run
     */
    draw(view, player, run) {
      frame++;
      lastRun = run;
      if (state.hidden || !ui.layer || !player) return;
      const u = ui.u, L = ui.left, T = ui.top, R = ui.right, B = ui.bottom;
      const tick = view && view.tick !== undefined ? view.tick : frame;

      // ---- top left: portrait
      const px = L + 8 * u, py = T + 8 * u;
      ui.rect(px, py, 58 * u, 58 * u, 5 * u, COL.panel, 0.92);
      ui.icon(ICON.PORTRAIT0 + ((tick >> 3) & 3), px + 3 * u, py + 3 * u, 2 * u, 0xffffff, 1);
      ui.frame(px, py, 58 * u, 58 * u, 5 * u, 2 * u, COL.frame, 1);
      ui.frame(px + 2 * u, py + 2 * u, 54 * u, 54 * u, 3 * u, u, COL.ink, 1);

      // ---- health: 15 segments of 11 units, rally part behind the fill
      const bx = L + 72 * u;
      const maxHp = player.maxHp > 0 ? player.maxHp : 1;
      const hp = player.hp > 0 ? (player.hp < maxHp ? player.hp : maxHp) : 0;
      const hpW = 165 * u;
      const low = hp / maxHp < 0.25 && ((tick >> 3) & 1);
      ui.rect(bx, py + 2 * u, 169 * u, 16 * u, 3 * u, COL.void, 0.9);
      ui.segments(bx + 2 * u, py + 4 * u, hpW, 12 * u, 11 * u, u, COL.hpEmpty, 1);
      const rally = player.recoverable > 0 ? Math.min(maxHp, hp + player.recoverable) : hp;
      if (rally > hp) ui.segments(bx + 2 * u, py + 4 * u, Math.round(hpW * rally / maxHp), 12 * u, 11 * u, u, COL.rally, 1);
      ui.segments(bx + 2 * u, py + 4 * u, Math.round(hpW * hp / maxHp), 12 * u, 11 * u, u, COL.hp, 1);
      ui.segments(bx + 2 * u, py + 4 * u, Math.round(hpW * hp / maxHp), 2 * u, 11 * u, u, 0xff8088, 1);
      ui.frame(bx, py + 2 * u, 169 * u, 16 * u, 3 * u, u, low ? COL.hp : COL.frame, 1);
      let tx = ui.number(Math.ceil(hp), bx + 6 * u, py + 6 * u, COL.white, 1, u, 1);
      tx = ui.text('/', tx, py + 6 * u, COL.white, 1, u);
      ui.number(maxHp, tx, py + 6 * u, COL.white, 1, u, 1);

      // ---- shield: 5 segments of 22 units, the number inside on a dark plate
      const maxSh = player.maxShield > 0 ? player.maxShield : 0;
      if (maxSh > 0) {
        const sh = player.shield > 0 ? (player.shield < maxSh ? player.shield : maxSh) : 0;
        ui.rect(bx, py + 21 * u, 114 * u, 13 * u, 2 * u, COL.void, 0.95);
        ui.segments(bx + 2 * u, py + 23 * u, 110 * u, 9 * u, 22 * u, u, COL.shieldEmpty, 1);
        ui.segments(bx + 2 * u, py + 23 * u, Math.round(110 * u * sh / maxSh), 9 * u, 22 * u, u, COL.shield, 1);
        const n = Math.ceil(sh), nw = font.numberWidth(n, 1, u, 1);
        ui.rect(bx + u, py + 22 * u, nw + 9 * u, 11 * u, 2 * u, COL.void, 1);
        ui.frame(bx, py + 21 * u, 114 * u, 13 * u, 2 * u, u, COL.line, 1);
        ui.number(n, bx + 6 * u, py + 23 * u, COL.white, 1, u, 1);
      }

      // ---- energy: bolt and 4 pips (a fractional pip fills from the left)
      ui.icon(ICON.BOLT, bx, py + 38 * u, u, 0xffffff, 1);
      const en = player.energy > 0 ? player.energy : 0;
      for (let i = 0; i < ENERGY_PIPS; i++) {
        const ex = bx + (11 + i * 27) * u, ey = py + 38 * u;
        ui.rect(ex, ey, 24 * u, 9 * u, 2 * u, COL.energyEmpty, 0.95);
        const f = en - i;
        if (f >= 1) ui.rect(ex + u, ey + u, 22 * u, 7 * u, u, COL.energy, 1);
        else if (f > 0) ui.rect(ex + u, ey + u, Math.round(22 * u * f), 7 * u, u, COL.energyLine, 1);
        ui.frame(ex, ey, 24 * u, 9 * u, 2 * u, u, f >= 1 ? COL.energy : COL.energyLine, 1);
      }

      // ---- item slots: medkit, grenade; the second skill only when there is one
      const sy = py + 66 * u;
      slot(px + 2 * u, sy, 32, ICON.MEDKIT, run ? run.flask | 0 : 0, 'R', 0, u);
      grenadeSlot(px + 46 * u, sy, player.energy, u);
      label('MEDKIT', px + 18 * u, sy + 35 * u, u);
      label('GRENADE', px + 62 * u, sy + 35 * u, u);
      if (state.skill2Count > 0) slot(px + 90 * u, sy, 32, ICON.CANISTER, state.skill2Count, 'E', state.cdSkill2, u);

      // ---- top right: minimap, currencies, timer
      const mw = 132 * u, mh = 74 * u, mx = R - 8 * u - mw;
      drawMap(mx, py, mw, mh, u, tick);
      const rx = R - 8 * u;
      let ry = py + mh + 6 * u;
      if (run) {
        const adv = font.advance(0, u);
        let w = font.numberWidth(run.gold, 0, u, 1) + adv + font.width('Bits', 0, u);
        ui.icon(ICON.BIT, rx - w - 10 * u, ry, u, 0xffffff, 1);
        tx = ui.number(run.gold, rx - w, ry, COL.bits, 0, u, 1);
        ui.text('Bits', tx + adv, ry, COL.bits, 0, u);
        ry += 12 * u;
        w = font.numberWidth(run.cells, 0, u, 1) + adv + font.width('Neural Cells', 0, u);
        ui.icon(ICON.GEAR, rx - w - 12 * u, ry - u, u, 0xffffff, 1);
        tx = ui.number(run.cells, rx - w, ry, COL.cells, 0, u, 1);
        ui.text('Neural Cells', tx + adv, ry, COL.cells, 0, u);
        ry += 12 * u;
        const secs = Math.floor((run.timeTicks > 0 ? run.timeTicks : 0) / TICK_RATE);
        const mm = Math.floor(secs / 60), ss = secs % 60;
        w = font.width('TIME: ', 0, u) + adv + font.numberWidth(mm, 0, u, 2) + adv + font.width(':', 0, u) + adv + font.numberWidth(ss, 0, u, 2);
        tx = ui.text('TIME: ', rx - w, ry, COL.text, 0, u);
        tx = ui.number(mm, tx, ry, COL.white, 0, u, 2);
        tx = ui.text(':', tx, ry, COL.white, 0, u);
        ui.number(ss, tx, ry, COL.white, 0, u, 2);
      }

      // ---- bottom left: stat chips, once the run holds any
      const sc = run ? run.scrolls : null;
      if (sc && sc[0] + sc[1] + sc[2] > 0) {
        for (let i = 0; i < 3; i++) {
          const cx = px + (2 + i * 28) * u, cy = B - 18 * u;
          ui.rect(cx, cy, 8 * u, 8 * u, 2 * u, CHIP_COL[i], 1);
          ui.number(sc[i], cx + 11 * u, cy + u, COL.text, 0, u, 1);
        }
      }

      // ---- bottom right: weapons
      const wy = B - 8 * u - 44 * u;
      const w2 = rx - 44 * u, w1 = w2 - 56 * u;
      // A tick that jumps backwards is a new load: start the label again.
      if (state.weaponName !== labelName || run !== labelRun || tick < labelLast) { labelName = state.weaponName; labelRun = run; labelFrom = tick; }
      labelLast = tick;
      const shown = tick - labelFrom;
      if (shown < LABEL_HOLD + LABEL_FADE) {
        const la = shown <= LABEL_HOLD ? 1 : 1 - (shown - LABEL_HOLD) / LABEL_FADE;
        ui.text(state.weaponName, rx - font.width(state.weaponName, 0, u), wy - 14 * u, COL.text, 0, u, la);
      }
      weapon(w1, wy, ICON.SABER, 'J', state.cdMelee, u);
      if (player.heat === undefined) weapon(w2, wy, ICON.BLASTER, 'K', state.cdRanged, u);
      else blaster(w2, wy, 'K', player.heat, !!player.overheated, tick, u);
      ui.icon(ICON.SWAP, w1 + 46 * u + (u >> 1), wy + 19 * u, u, 0xffffff, 0.9);

      // ---- boss bar
      if (state.bossMax > 0) {
        let bw = R - L - 240 * u;
        if (bw > 280 * u) bw = 280 * u;
        if (bw > 40 * u) {
          const bbx = ((L + R - bw) >> 1), bby = B - 22 * u;
          const f = state.bossHp > 0 ? Math.min(1, state.bossHp / state.bossMax) : 0;
          ui.text(state.bossName, ((L + R - font.width(state.bossName, 1, u)) >> 1), bby - 13 * u, COL.white, 1, u);
          ui.rect(bbx, bby, bw, 10 * u, 2 * u, COL.void, 0.9);
          ui.rect(bbx + 2 * u, bby + 2 * u, Math.round((bw - 4 * u) * f), 6 * u, 0, COL.hp, 1);
          ui.frame(bbx, bby, bw, 10 * u, 2 * u, u, COL.frame, 1);
        }
      }

      // ---- context prompt: "[E] ACCESS terminal"
      if (state.promptVerb.length > 0) {
        const adv = font.advance(0, u);
        // On touch the tag names the USE button instead of a keyboard key in brackets.
        const key = state.touch ? 'USE' : state.promptKey;
        const kw = (key.length + (state.touch ? 0 : 2)) * adv;
        const vw = state.promptVerb.length * adv;
        const nw = state.promptNoun.length > 0 ? (state.promptNoun.length + 1) * adv : 0;
        const tw = kw + adv + vw + nw - u, th = 17 * u, pw = tw + 14 * u;
        let tagX, tagY;
        if (state.promptX === state.promptX) {
          tagX = Math.round(ui.layer.viewToBackX(state.promptX) - pw / 2);
          tagY = Math.round(ui.layer.viewToBackY(state.promptY) - th - 4 * u);
        } else {
          tagX = (L + R - pw) >> 1; tagY = T + Math.round((B - T) * 0.66);
        }
        if (tagX < L + 4 * u) tagX = L + 4 * u;
        if (tagX + pw > R - 4 * u) tagX = R - 4 * u - pw;
        // A tag over a high thing would cover the corner HUD (item labels top left, minimap and
        // currencies top right): put it under the player's feet instead.
        const underCorner = tagY < py + 112 * u && (tagX < px + 126 * u || tagX + pw > R - 150 * u);
        if (underCorner && state.promptX === state.promptX) tagY = Math.round(ui.layer.viewToBackY(state.promptY + PROMPT_FLIP));
        if (tagY < T + 4 * u) tagY = T + 4 * u;
        ui.rect(tagX, tagY, pw, th, 5 * u, COL.panel, 0.92);
        ui.frame(tagX, tagY, pw, th, 5 * u, u, COL.line, 1);
        let x = tagX + 7 * u;
        const y = tagY + 5 * u;
        if (state.touch) x = ui.text(key, x, y, COL.key, 0, u) + adv;
        else {
          x = ui.text('[', x, y, COL.key, 0, u);
          x = ui.text(key, x, y, COL.key, 0, u);
          x = ui.text(']', x, y, COL.key, 0, u) + adv;
        }
        x = ui.text(state.promptVerb, x, y, COL.white, 0, u);
        if (nw > 0) ui.text(state.promptNoun, x + adv, y, COL.text, 0, u);
      }
    },
  };
  ui.mapOverlay = () => drawOverlay(frame);
  return hud;
}
