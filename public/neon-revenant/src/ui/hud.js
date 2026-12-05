// ui/hud.js: the in-game HUD. Lane O; redrawn by lane UIBEAUTY after play-test 1 ("the UI takes up too
// much space, it should be almost invisible; symbols instead of text").
//
// Crisp and flat at backbuffer resolution, pushed to BATCH.HUD through ui/draw.js, back to front.
// Sizes are HUD units (ui.u px, about one CSS px on a phone). No words in play, and what is not
// changing fades back:
//
//   top left      heart, a slim segmented health bar (rally part behind it), a shield line and four
//                 energy pips; stat chips under them once the run holds one. Bright when something
//                 changes or health is low, then back to half strength.
//   top right     the minimap: room graph, no box, faint until the room changes. Under it Bits and
//                 Neural Cells (icon and number) that show only for a while after they change.
//   bottom right  (keyboard and pad only) round slots: medkit R, skills Q and E, melee J, ranged K
//                 (the ring is the heat meter), OVERDRIVE F. On touch the buttons of ui/touch.js show
//                 the same things, so these are not drawn.
//   top centre    the boss bar while hud.state.bossMax > 0
//   over the hero the use mark: a key cap and the verb on a keyboard, the use glyph on touch
//   drawBanner()  a biome title or ROOM CLEAR, placed where it overlaps no other block
//   drawRunInfo() time, Bits and Neural Cells, for the pause screen
//   map overlay   drawn by ui/map.js (ui.mapOverlay); this file keeps a plain fallback
//
// The rectangles of what was drawn are in hud.blocks (backbuffer px [x, y, w, h], w 0 = not drawn),
// also as ui.hudBlocks, so the touch controls and banners keep clear of them. draw() makes no
// objects and no strings.
//
// What the game feeds it: `player` (hp, maxHp, recoverable, shield, maxShield, energy, heat,
// overheated) and `run` (gold, cells, flask, scrolls[3], timeTicks), plus hud.state for the rest.

import { TICK_RATE } from '../config.js';
import { ICON } from './icons.js';
import { PAL, panel, diamond, title as styleTitle } from './style.js';

const COL = Object.freeze({
  panel: 0x0a0e16, void: 0x05070d, line: 0x4a5868, frame: 0x9aa7b8, text: 0xcfd8e3, dim: 0x8a97a8, white: 0xffffff, ink: 0x10151f,
  hp: 0xff3340, hpHi: 0xff8a92, hpEmpty: 0x2a0a10, rally: 0xb8480c, shield: 0x2a8cff, shieldEmpty: 0x0a1a2c,
  heatLow: 0xffd75a, heatMid: 0xff7a1a, heatHigh: 0xff3340,
  energy: 0x3dff8a, energyPart: 0x1f6e4a, energyEmpty: 0x0b2016, bits: 0xffd75a, cells: 0x35d6e8,
  orange: 0xff7a1a, cap: 0xe6ebf2, key: 0xffd75a, cyan: 0x35d6e8,
  linkGreen: 0x3dff8a, linkBlue: 0x2a8cff, linkPurple: 0x7a3cff, magenta: 0xff3fd0, ultDim: 0x3a1030,
});
const LINK_COL = [COL.linkGreen, COL.linkBlue, COL.linkPurple, COL.orange];
const CHIP_COL = [COL.hp, COL.linkPurple, COL.energy];
const MAX_NODES = 32, MAX_LINKS = 64;
const ENERGY_PIPS = 4;
const SHOW = 150, FADE = 45;               // frames a changed block stays bright, then fades to its idle strength
const IDLE_VITALS = 0.55, IDLE_MAP = 0.5, IDLE_SLOTS = 0.6;
const PROMPT_FLIP = 54;                    // view px from the prompt anchor (46 above the feet) to under the feet
const BIOME_NAMES = { undercroft: 'UNDERCROFT', scaffold: 'SCAFFOLD ROW', bazaar: 'BAZAAR', foundry: 'FOUNDRY' };
const TAG_NAMES = { entrance: 'ENTRANCE', combat: 'COMBAT', exit: 'EXIT', treasure: 'TREASURE', terminal: 'TERMINAL', challenge: 'CHALLENGE' };

/** Alpha of a block `since` frames after its last change: 1, then a fade down to `idle`. */
function fadeAlpha(since, idle) {
  if (since < SHOW) return 1;
  if (since < SHOW + FADE) return 1 - (1 - idle) * (since - SHOW) / FADE;
  return idle;
}

/** True when rectangle (x, y, w, h) overlaps block b ([x, y, w, h], w 0 = none). */
function hits(x, y, w, h, b) {
  return b[2] > 0 && x < b[0] + b[2] && x + w > b[0] && y < b[1] + b[3] && y + h > b[1];
}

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
  let brkSeen = 0, brkFlash = 0;   // FIX11: the break bar's last fill, and frames left of its white flash after it grew
  let lastRun = null;       // the run record of the last draw(), for the map overlay
  // What changed when: the frame of the last change of each block.
  let pRun = null, pHp = -1, pSh = -1, pEn = -1, pMax = -1, vitAt = -9999;
  let pGold = -1, pCells = -1, monAt = -9999, pRoom = -1, mapAt = -9999, slotAt = -9999, pUlt = -1;
  const blocks = { vitals: [0, 0, 0, 0], map: [0, 0, 0, 0], money: [0, 0, 0, 0], slots: [0, 0, 0, 0], boss: [0, 0, 0, 0], prompt: [0, 0, 0, 0], banner: [0, 0, 0, 0] };
  // The same arrays in a list (no per-frame key walk). A banner avoids the first AVOID (not the use mark, not itself).
  const blockList = [blocks.vitals, blocks.map, blocks.money, blocks.slots, blocks.boss, blocks.prompt, blocks.banner];
  const AVOID = 5;
  ui.hudBlocks = blocks;
  // Lane ITEMS2: where each round slot was drawn (backbuffer px x, y, diameter; 0 = not drawn), by key cap F K J E Q R.
  const slotRects = new Int32Array(18), SLOT_KEYS = 'FKJEQR';

  const state = {
    /** Name of the carried weapons (kept for callers; not drawn: play-test 1 asked for no words). */
    weaponName: 'Plasma Saber & Laser Blaster',
    /** Cooldown left, 0 (ready) .. 1 (just used). */
    cdMelee: 0, cdRanged: 0, cdSkill1: 0, cdSkill2: 0,
    /** Energy pips skill 1 costs (its slot dims when short). */
    skill1Cost: 1,
    /** Charges of the skill slots. Without a skill 2 icon, the E slot shows a canister while skill2Count > 0. */
    skill1Count: 0, skill2Count: 0,
    // Lane LOOT: what the slots hold (ui/icons.js ICON ids, -1 = empty), the skill captions (not drawn) and costs,
    // OVERDRIVE: ult = charge 0..1, ultActive = time left 0..1 while it runs (0 = off).
    meleeIcon: ICON.SABER, rangedIcon: ICON.BLASTER, skill1Icon: ICON.GRENADE, skill2Icon: -1,
    skill1Label: 'GRENADE', skill2Label: '', skill2Cost: 1, ult: 0, ultActive: 0,
    /** Context prompt. An empty verb hides it. x, y are view px (0..480, 0..270) or NaN for the default spot. */
    promptKey: 'E', promptVerb: '', promptNoun: '', promptX: NaN, promptY: NaN,
    /** Boss bar. bossMax 0 hides it. */
    bossName: '', bossHp: 0, bossMax: 0,
    /** Wave 1B: the thin break bar under it (bossBreakOn), filled 0..1; a break's time left 0..1 (0 = not broken);
     *  armour plates left of bossPlatesMax (0 = no armour). */
    bossBreakOn: false, bossBreak: 0, bossBroken: 0, bossPlates: 0, bossPlatesMax: 0,
    /** FIX11: the mark on the break bar (0..1) that light hits and rolls stop at; past it a strong hit is needed. */
    bossBreakCap: 1,
    /** Wave 1B: the boss hint's time left 0..1 (game/tutor.js; 0 = not up): the melee slot, its ring filling over and over. */
    bossHint: 0,
    /** Index of the room the player is in (minimap). */
    mapCurrent: 0,
    /** Hide the whole HUD (title screen). */
    hidden: false,
    /** The on-screen touch controls are in use: no key caps, no bottom-right slots (the buttons show them). */
    touch: false,
  };

  /** A small key cap over the lower left of a slot. */
  function keyCap(x, y, letter, u, a) {
    if (state.touch) return;
    ui.rect(x, y, 9 * u, 9 * u, 2 * u, COL.ink, 0.9 * a);
    ui.frame(x, y, 9 * u, 9 * u, 2 * u, u, PAL.lineHi, a);
    ui.text(letter, x + 2 * u, y + u, COL.cap, 0, u, a);
  }

  /** A round slot: disc, hairline ring, the icon; `frac` of a coloured ring (cooldown progress or a meter). */
  function roundSlot(x, y, d, icon, u, a, frac, ringCol, iconA, key) {
    if (key) { const k = SLOT_KEYS.indexOf(key) * 3; if (k >= 0) { slotRects[k] = x; slotRects[k + 1] = y; slotRects[k + 2] = d; } }   // lane ITEMS2
    ui.disc(x, y, d, COL.void, 0.5 * a);
    ui.ring(x, y, d, u, 1, PAL.lineHi, 0.8 * a);
    if (frac > 0) ui.ring(x, y, d, 2 * u, frac, ringCol, a);
    if (icon >= 0) {
      const iw = ui.iconW(icon) * u, ih = ui.iconH(icon) * u;
      ui.icon(icon, x + ((d - iw) >> 1), y + ((d - ih) >> 1), u, 0xffffff, iconA * a);
    }
    if (key) keyCap(x - 3 * u, y + d - 7 * u, key, u, a);
  }

  /** The minimap: the room graph without a box, faint (alpha a) except the room the hero is in. */
  function drawMap(x, y, w, h, u, tick, a, compact) {
    ui.rect(x - 2 * u, y - 2 * u, w + 4 * u, h + 4 * u, 4 * u, COL.void, 0.28 * a);
    const bl = 4 * u;
    ui.rect(x - 2 * u, y - 2 * u, bl, u, 0, PAL.lineHi, a); ui.rect(x - 2 * u, y - 2 * u, u, bl, 0, PAL.lineHi, a);
    ui.rect(x + w + 2 * u - bl, y + h + u, bl, u, 0, PAL.lineHi, a); ui.rect(x + w + u, y + h + 2 * u - bl, u, bl, 0, PAL.lineHi, a);
    if (nodes === 0) return;
    const visited = hud.visited, cur = state.mapCurrent;
    for (let i = 0; i < nodes; i++) known[i] = visited[i] || i === cur ? 2 : 0;
    for (let i = 0; i < links; i++) {
      const la = linkA[i], lb = linkB[i];
      if (known[la] === 2 && known[lb] === 0) known[lb] = 1;
      if (known[lb] === 2 && known[la] === 0) known[la] = 1;
    }
    const nw = (compact ? 7 : 8) * u, nh = (compact ? 4 : 5) * u, pad = 3 * u;
    const cols = maxX - minX, rows = maxY - minY;
    let stepX = cols > 0 ? Math.floor((w - 2 * pad - nw) / cols) : 0;
    let stepY = rows > 0 ? Math.floor((h - 2 * pad - nh) / rows) : 0;
    if (stepX > 15 * u) stepX = 15 * u;
    if (stepY > 10 * u) stepY = 10 * u;
    const ox = x + ((w - cols * stepX - nw) >> 1), oy = y + ((h - rows * stepY - nh) >> 1);
    const t = u, aFull = 0.8 * a, aPart = 0.35 * a, aNode = 0.85 * a;   // alphas hoisted out of the loops
    for (let i = 0; i < links; i++) {
      const la = linkA[i], lb = linkB[i];
      if (known[la] !== 2 && known[lb] !== 2) continue;
      const ax = ox + (nodeX[la] - minX) * stepX + (nw >> 1), ay = oy + (nodeY[la] - minY) * stepY + (nh >> 1);
      const bx = ox + (nodeX[lb] - minX) * stepX + (nw >> 1), by = oy + (nodeY[lb] - minY) * stepY + (nh >> 1);
      const c = LINK_COL[linkKind[i] & 3], al = known[la] === 2 && known[lb] === 2 ? aFull : aPart;
      ui.rect(Math.min(ax, bx), ay, Math.abs(bx - ax) + t, t, 0, c, al);
      ui.rect(bx, Math.min(ay, by), t, Math.abs(by - ay) + t, 0, c, al);
    }
    for (let i = 0; i < nodes; i++) {
      if (!known[i]) continue;
      const nx = ox + (nodeX[i] - minX) * stepX, ny = oy + (nodeY[i] - minY) * stepY;
      if (i === cur) {
        ui.rect(nx - u, ny - u, nw + 2 * u, nh + 2 * u, u, COL.white, 1);
        ui.rect(nx + (nw >> 1) - u, ny + (nh >> 1) - u, 2 * u, 2 * u, 0, (tick >> 4) & 1 ? COL.orange : COL.bits, 1);
      } else if (known[i] === 2) ui.rect(nx, ny, nw, nh, u, COL.frame, aNode);
      else ui.frame(nx, ny, nw, nh, u, u, COL.line, a);
    }
  }

  /** Fallback full-screen map (ui/map.js replaces ui.mapOverlay with its own). */
  function drawOverlay(tick) {
    if (!ui.layer) return;
    const base = ui.u, L = ui.left, T = ui.top, R = ui.right, B = ui.bottom;
    const u = (R - L) >= 900 * base ? 2 * base : base;
    const w = Math.min(440 * u, R - L - 8 * u), h = Math.min(190 * u, B - T - 8 * u), x = (L + R - w) >> 1, y = (T + B - h) >> 1;
    ui.rect(0, 0, ui.backW, ui.backH, 0, COL.void, 0.72);
    panel(ui, x, y, w, h, u, COL.cyan, 0.95);
    ui.text('MAP', x + 14 * u, y + 12 * u, COL.cyan, 1, u);
    const level = lastRun && lastRun.level ? lastRun.level : null;
    const biome = level && BIOME_NAMES[lastRun.biomeId];
    if (biome) ui.text(biome, x + w - 14 * u - font.width(biome, 1, u), y + 12 * u, COL.text, 1, u);
    const visited = hud.visited, cur = state.mapCurrent;
    const nw = 34 * u, nh = 24 * u;
    const cols = maxX - minX, rows = maxY - minY;
    let stepX = cols > 0 ? Math.floor((w - 40 * u - nw) / cols) : 0;
    let stepY = rows > 0 ? Math.floor((h - 80 * u - nh) / rows) : 0;
    if (stepX > 72 * u) stepX = 72 * u;
    if (stepY > 36 * u) stepY = 36 * u;
    const ox = x + ((w - cols * stepX - nw) >> 1), oy = y + 40 * u + ((h - 80 * u - rows * stepY - nh) >> 1);
    const t = 2 * u;
    for (let i = 0; i < links; i++) {
      const a = linkA[i], b = linkB[i];
      const ax = ox + (nodeX[a] - minX) * stepX + (nw >> 1), ay = oy + (nodeY[a] - minY) * stepY + (nh >> 1);
      const bx = ox + (nodeX[b] - minX) * stepX + (nw >> 1), by = oy + (nodeY[b] - minY) * stepY + (nh >> 1);
      const al = (visited[a] || a === cur) && (visited[b] || b === cur) ? 1 : 0.35;
      ui.rect(Math.min(ax, bx) - (t >> 1), ay - (t >> 1), Math.abs(bx - ax) + t, t, 0, LINK_COL[linkKind[i] & 3], al);
      ui.rect(bx - (t >> 1), Math.min(ay, by) - (t >> 1), t, Math.abs(by - ay) + t, 0, LINK_COL[linkKind[i] & 3], al);
    }
    for (let i = 0; i < nodes; i++) {
      const nx = ox + (nodeX[i] - minX) * stepX, ny = oy + (nodeY[i] - minY) * stepY;
      const room = level ? level.rooms[i] : null;
      const seen = visited[i] || i === cur;
      const done = seen && !!(room && room.state && room.state.cleared);
      ui.rect(nx, ny, nw, nh, 3 * u, COL.ink, 1);
      ui.frame(nx, ny, nw, nh, 3 * u, u, done ? COL.energy : seen ? COL.hp : COL.line, 1);
      if (!seen) ui.text('?', nx + (nw >> 1) - 3 * u, ny + (nh >> 1) - 4 * u, COL.dim, 1, u);
      if (i === cur) {
        ui.frame(nx - 3 * u, ny - 3 * u, nw + 6 * u, nh + 6 * u, 4 * u, 2 * u, COL.white, 1);
        ui.rect(nx + (nw >> 1) - 4 * u, ny + (nh >> 1) - 4 * u, 8 * u, 8 * u, 2 * u, (tick >> 4) & 1 ? COL.orange : COL.bits, 1);
      }
      const tag = seen && room ? TAG_NAMES[room.tag] : null;
      if (tag) ui.text(tag, nx + ((nw - font.width(tag, 0, u)) >> 1), ny + nh + 7 * u, i === cur ? COL.white : COL.dim, 0, u);
    }
  }

  /** Right-aligned icon and number at (rx, y). Returns the left edge. */
  function iconNumber(icon, v, rx, y, rgb, u, a) {
    const w = font.numberWidth(v, 0, u, 1);
    ui.number(v, rx - w, y, rgb, 0, u, 1, a);
    const iw = ui.iconW(icon) * u;
    ui.icon(icon, rx - w - iw - 3 * u, y + ((7 * u - ui.iconH(icon) * u) >> 1), u, 0xffffff, a);
    return rx - w - iw - 3 * u;
  }

  const hud = {
    state,
    /** Set visited[i] = 1 when room i has been entered (minimap). */
    visited: new Uint8Array(MAX_NODES),
    /** Rectangles of the blocks of the last draw, backbuffer px [x, y, w, h] (w 0 = not drawn). */
    blocks,
    slotRects,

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
      mapAt = frame;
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
      slotRects.fill(0);                                   // lane ITEMS2
      for (let i = 0; i < blockList.length; i++) blockList[i][2] = 0;
      if (state.hidden || !ui.layer || !player) return;
      const u = ui.u, L = ui.left, T = ui.top, R = ui.right, B = ui.bottom;
      const tick = view && view.tick !== undefined ? view.tick : frame;
      const compact = (R - L) < 600 * u;
      const m = (compact ? 5 : 8) * u;
      const touch = state.touch;

      // ---- what changed
      const maxHp = player.maxHp > 0 ? player.maxHp : 1;
      const hp = player.hp > 0 ? (player.hp < maxHp ? player.hp : maxHp) : 0;
      const maxSh = player.maxShield > 0 ? player.maxShield : 0;
      const sh = player.shield > 0 ? (player.shield < maxSh ? player.shield : maxSh) : 0;
      const en = player.energy > 0 ? player.energy : 0;
      if (run !== pRun) { pRun = run; vitAt = frame; monAt = -9999; pGold = run ? run.gold : 0; pCells = run ? run.cells : 0; }
      const hpI = Math.ceil(hp), shI = Math.ceil(sh), enI = Math.floor(en);
      if (hpI !== pHp || shI !== pSh || enI !== pEn || maxHp !== pMax) { pHp = hpI; pSh = shI; pEn = enI; pMax = maxHp; vitAt = frame; }
      if (run && (run.gold !== pGold || run.cells !== pCells)) { pGold = run.gold; pCells = run.cells; monAt = frame; }
      if (state.mapCurrent !== pRoom) { pRoom = state.mapCurrent; mapAt = frame; }
      const low = hp / maxHp < 0.3;
      const va = low ? 1 : fadeAlpha(frame - vitAt, IDLE_VITALS);

      // ---- top left: heart, health, shield, energy
      const x0 = L + m, y0 = T + m;
      const hpW = (compact ? 78 : touch ? 104 : 120) * u, bx = x0 + 10 * u;
      const sc = run ? run.scrolls : null, chips = !!(sc && sc[0] + sc[1] + sc[2] > 0);
      const vh = (chips ? 27 : 18) * u;
      ui.rect(x0 - 3 * u, y0 - 3 * u, hpW + 16 * u, vh + 5 * u, 4 * u, COL.void, 0.3 * va);
      const pulse = low && ((tick >> 3) & 1) ? 1 : 0.75;
      ui.icon(ICON.HEART, x0, y0 + u, u, 0xffffff, low ? pulse : va);
      ui.rect(bx, y0, hpW, 7 * u, 2 * u, COL.hpEmpty, 0.8 * va);
      ui.frame(bx - u, y0 - u, hpW + 2 * u, 9 * u, 3 * u, u, PAL.lineHi, 0.55 * va);
      const fillW = Math.round(hpW * hp / maxHp);
      const rally = player.recoverable > 0 ? Math.min(maxHp, hp + player.recoverable) : hp;
      if (rally > hp) ui.segments(bx, y0, Math.round(hpW * rally / maxHp), 7 * u, 8 * u, u, COL.rally, va);
      ui.segments(bx, y0, fillW, 7 * u, 8 * u, u, COL.hp, va);
      ui.segments(bx, y0, fillW, u, 8 * u, u, COL.hpHi, va);
      if (low) ui.frame(bx - u, y0 - u, hpW + 2 * u, 9 * u, 3 * u, u, COL.hp, pulse);
      const sw = Math.round(hpW * 0.62), vaDim = 0.85 * va;
      if (maxSh > 0) {
        ui.rect(bx, y0 + 9 * u, sw, 3 * u, u, COL.shieldEmpty, vaDim);
        ui.segments(bx, y0 + 9 * u, Math.round(sw * sh / maxSh), 3 * u, sw / 5, u, COL.shield, va);
      }
      const pw = Math.floor((sw - (ENERGY_PIPS - 1) * 2 * u) / ENERGY_PIPS), ey = y0 + 14 * u;
      for (let i = 0; i < ENERGY_PIPS; i++) {
        const ex = bx + i * (pw + 2 * u), f = en - i;
        ui.rect(ex, ey, pw, 3 * u, u, COL.energyEmpty, vaDim);
        if (f >= 1) ui.rect(ex, ey, pw, 3 * u, u, COL.energy, va);
        else if (f > 0) ui.rect(ex, ey, Math.round(pw * f), 3 * u, u, COL.energyPart, va);
      }
      if (chips) {
        let cx = bx;
        for (let i = 0; i < 3; i++) {
          ui.rect(cx, y0 + 20 * u, 4 * u, 4 * u, u, CHIP_COL[i], va);
          cx = ui.number(sc[i], cx + 6 * u, y0 + 19 * u, COL.text, 0, u, 1, va) + 6 * u;
        }
      }
      const vb = blocks.vitals; vb[0] = x0 - 3 * u; vb[1] = y0 - 3 * u; vb[2] = hpW + 16 * u; vb[3] = vh + 5 * u;

      // ---- top right: minimap, then Bits and Neural Cells while they are news
      const mw = (compact ? 54 : 72) * u, mh = (compact ? 30 : 40) * u, mx = R - m - mw, my = T + m;
      drawMap(mx, my, mw, mh, u, tick, fadeAlpha(frame - mapAt, IDLE_MAP), compact);
      const mb = blocks.map; mb[0] = mx - 2 * u; mb[1] = my - 2 * u; mb[2] = mw + 4 * u; mb[3] = mh + 4 * u;
      const rx = R - m;
      const ma = fadeAlpha(frame - monAt, 0);
      if (run && ma > 0.01) {
        const ry = my + mh + 5 * u;
        iconNumber(ICON.BIT, run.gold, rx, ry, COL.bits, u, ma);
        iconNumber(ICON.GEAR, run.cells, rx, ry + 10 * u, COL.cells, u, ma);
      }
      const nb = blocks.money; nb[0] = rx - 50 * u; nb[1] = my + mh + 3 * u; nb[2] = 50 * u; nb[3] = 20 * u;

      // ---- bottom right: round slots (keyboard and pad; on touch the buttons carry these)
      if (!touch) {
        const busy = state.cdMelee > 0 || player.heat > 0 || state.cdSkill1 > 0 || state.cdSkill2 > 0 || state.ultActive > 0 || state.ult !== pUlt;
        pUlt = state.ult;
        if (busy) slotAt = frame;
        const sa = fadeAlpha(frame - slotAt, IDLE_SLOTS);
        const d = (compact ? 20 : 28) * u, gap = 5 * u, y = B - m - d;
        let x = R - m - d;
        // OVERDRIVE: fills with kills, pulses when full, drains while it runs
        const on = state.ultActive > 0, full = state.ult >= 1;
        roundSlot(x, y, d, ICON.ULT, u, full || on ? 1 : sa, on ? state.ultActive : state.ult, COL.magenta, full || on ? (on || (tick >> 3) & 1 ? 1 : 0.6) : 0.45, 'F');
        x -= d + gap;
        const heat = player.heat === undefined ? -1 : player.heat > 1 ? 1 : player.heat > 0 ? player.heat : 0, hot = !!player.overheated;
        if (heat < 0) roundSlot(x, y, d, state.rangedIcon, u, sa, state.cdRanged > 0 ? 1 - state.cdRanged : 0, COL.orange, state.cdRanged > 0 ? 0.5 : 1, 'K');
        else {
          const hc = hot || heat >= 0.7 ? COL.heatHigh : heat >= 0.45 ? COL.heatMid : COL.heatLow;
          roundSlot(x, y, d, state.rangedIcon, u, hot ? 1 : sa, heat, hc, hot ? ((tick >> 3) & 1 ? 0.3 : 0.6) : 1, 'K');
        }
        x -= d + gap;
        roundSlot(x, y, d, state.meleeIcon, u, sa, state.cdMelee > 0 ? 1 - state.cdMelee : 0, COL.orange, state.cdMelee > 0 ? 0.5 : 1, 'J');
        x -= d + gap + 4 * u;
        if (state.skill2Icon >= 0) {
          const short = player.energy < state.skill2Cost;
          roundSlot(x, y, d, state.skill2Icon, u, sa, state.cdSkill2 > 0 ? 1 - state.cdSkill2 : 0, COL.orange, short || state.cdSkill2 > 0 ? 0.4 : 1, 'E');
          if (short) ui.rect(x + d - 5 * u, y + u, 4 * u, 4 * u, 2 * u, COL.hp, sa);
          x -= d + gap;
        } else if (state.skill2Count > 0) { roundSlot(x, y, d, ICON.CANISTER, u, sa, 0, COL.orange, 1, 'E'); x -= d + gap; }
        if (state.skill1Icon >= 0) {
          const short = player.energy < state.skill1Cost;
          roundSlot(x, y, d, state.skill1Icon, u, sa, state.cdSkill1 > 0 ? 1 - state.cdSkill1 : 0, COL.orange, short || state.cdSkill1 > 0 ? 0.4 : 1, 'Q');
          if (short) ui.rect(x + d - 5 * u, y + u, 4 * u, 4 * u, 2 * u, COL.hp, sa);
          x -= d + gap;
        }
        const flask = run ? run.flask | 0 : 0;
        roundSlot(x, y, d, ICON.MEDKIT, u, sa, 0, COL.orange, flask > 0 ? 1 : 0.3, 'R');
        if (flask > 0) ui.number(flask, x + d - 4 * u, y - u, COL.white, 0, u, 1, sa);   // top right: the next key cap sits bottom left
        const sb = blocks.slots; sb[0] = x - 4 * u; sb[1] = y - 2 * u; sb[2] = R - m - x + 4 * u; sb[3] = d + 4 * u;
      }

      // ---- boss bar: top centre between the corner blocks, or under them when that gap is narrow
      if (state.bossMax > 0) {
        const gl = vb[0] + vb[2] + 10 * u, gr = mb[0] - 10 * u;
        let bw = Math.min(200 * u, gr - gl), by = T + m;
        if (bw < 90 * u) { bw = Math.min(200 * u, R - L - 2 * m); by = Math.max(vb[1] + vb[3], nb[1] + nb[3]) + 6 * u; }
        const bbx = (L + R - bw) >> 1;
        const f = state.bossHp > 0 ? Math.min(1, state.bossHp / state.bossMax) : 0;
        ui.text(state.bossName, ((L + R - font.width(state.bossName, 0, u)) >> 1), by, COL.white, 0, u, 0.9);
        ui.rect(bbx, by + 10 * u, bw, 5 * u, 2 * u, COL.hpEmpty, 0.85);
        ui.segments(bbx, by + 10 * u, Math.round(bw * f), 5 * u, bw / 10, u, COL.hp, 1);
        ui.rect(bbx, by + 10 * u, Math.round(bw * f), u, 0, COL.hpHi, 1);
        diamond(ui, bbx - 4 * u, by + 12 * u, 2 * u, u, COL.hp, 1);
        diamond(ui, bbx + bw + 4 * u, by + 12 * u, 2 * u, u, COL.hp, 1);
        let bh = 16 * u;
        if (state.bossBreakOn) {
          // Wave 1B: the break bar, thin, under the health bar. Broken: it blinks white and drains with the time
          // left; nearly full: it pulses. Armour plates: small steel squares on its left, dark when cracked.
          // FIX11 (round 11, finding 7): 4u tall with a BREAK label, a white flash each time it grows, and a tick at
          // the mark light hits and rolls stop at (bossBreakCap); at the mark it pulses: a strong hit finishes it.
          // Plates are bigger steel blocks, with a crack across a lost one.
          const ky = by + 17 * u, kh = 4 * u, broken = state.bossBroken > 0;
          const kf = broken ? state.bossBroken : Math.min(1, state.bossBreak), cap = state.bossBreakCap;
          if (!broken && kf > brkSeen + 0.001) brkFlash = 8;
          brkSeen = broken ? 0 : kf;
          if (brkFlash > 0) brkFlash--;
          const atCap = !broken && cap < 1 && kf >= cap - 0.001;
          const kc = broken ? ((frame >> 2) & 1 ? COL.white : COL.key) : brkFlash > 0 ? COL.white : (kf > 0.8 || atCap) && ((frame >> 3) & 1) ? COL.white : COL.cyan;
          ui.rect(bbx, ky, bw, kh, u, COL.shieldEmpty, 0.9);
          if (kf > 0) ui.rect(bbx, ky, Math.max(u, Math.round(bw * kf)), kh, u, kc, 1);
          if (!broken && cap < 1) ui.rect(bbx + Math.round(bw * cap) - (u >> 1), ky - u, u, kh + 2 * u, 0, COL.key, 0.9);
          const lab = broken ? 'BROKEN' : 'BREAK';
          ui.text(lab, bbx + bw - font.width(lab, 0, u), ky + kh + 2 * u, broken ? COL.key : COL.cyan, 0, u, 0.9);
          for (let i = 0; i < state.bossPlatesMax; i++) {
            const px = bbx + i * 8 * u, on = i < state.bossPlates;
            ui.rect(px, ky + kh + 2 * u, 7 * u, 5 * u, u, on ? COL.frame : COL.panel, on ? 1 : 0.75);
            if (on) ui.rect(px + u, ky + kh + 3 * u, 5 * u, u, 0, COL.white, 0.6);
            else ui.rect(px + u, ky + kh + 4 * u, 5 * u, u, 0, COL.orange, 0.9);
          }
          bh = 31 * u;
          if (state.bossHint > 0) {
            // the hint: hold to charge. The melee slot under the bar, its ring filling as a charge does (0.6 s),
            // a white flash when full, then again; it fades out over its last half second.
            const d = 18 * u, hx = (L + R - d) >> 1, hy = by + bh + 3 * u, ha = Math.min(1, state.bossHint * 12);
            const cf = (frame % 48) / 36, full = cf >= 1;
            roundSlot(hx, hy, d, state.meleeIcon, u, ha, full ? 1 : cf, full ? COL.white : COL.cyan, 1, '');
            keyCap(hx - 3 * u, hy + d - 7 * u, 'J', u, ha);
            ui.text('HOLD', hx + d + 4 * u, hy + ((d - 7 * u) >> 1), full ? COL.white : COL.cyan, 0, u, ha);
            bh += d + 5 * u;
          }
        }
        const bb = blocks.boss; bb[0] = bbx - 8 * u; bb[1] = by; bb[2] = bw + 16 * u; bb[3] = bh;
      }

      // ---- the use mark over the thing: a key cap and the verb, or on touch the use glyph alone
      if (state.promptVerb.length > 0) {
        const adv = font.advance(0, u);
        const vw = touch ? 0 : state.promptVerb.length * adv - u;
        const th = 14 * u, pw = touch ? 16 * u : 9 * u + 4 * u + vw + 10 * u;
        let tagX, tagY;
        if (state.promptX === state.promptX) {
          tagX = Math.round(ui.layer.viewToBackX(state.promptX) - pw / 2);
          tagY = Math.round(ui.layer.viewToBackY(state.promptY) - th - 2 * u);
        } else { tagX = (L + R - pw) >> 1; tagY = T + Math.round((B - T) * 0.66); }
        if (tagX < L + 4 * u) tagX = L + 4 * u;
        if (tagX + pw > R - 4 * u) tagX = R - 4 * u - pw;
        // A mark over a high thing would cover a corner block: put it under the hero's feet instead.
        if (state.promptX === state.promptX && (hits(tagX, tagY, pw, th, vb) || hits(tagX, tagY, pw, th, mb) || hits(tagX, tagY, pw, th, nb))) {
          tagY = Math.round(ui.layer.viewToBackY(state.promptY + PROMPT_FLIP));
        }
        if (tagY < T + 4 * u) tagY = T + 4 * u;
        const bob = ((tick >> 4) & 1) * u;
        if (touch) {
          ui.disc(tagX, tagY + bob, pw, COL.void, 0.6);
          ui.ring(tagX, tagY + bob, pw, u, 1, COL.key, 0.9);
          ui.icon(ICON.USE, tagX + 2 * u, tagY + 2 * u + bob, u, 0xffffff, 1);
        } else {
          ui.rect(tagX, tagY + bob, pw, th, 4 * u, COL.void, 0.62);
          ui.frame(tagX, tagY + bob, pw, th, 4 * u, u, PAL.lineHi, 0.8);
          const kx = tagX + 3 * u, ky = tagY + 2 * u + bob;
          ui.rect(kx, ky, 10 * u, 10 * u, 2 * u, COL.cap, 1);
          ui.text(state.promptKey, kx + 3 * u, ky + 2 * u, COL.ink, 0, u);
          ui.text(state.promptVerb, kx + 14 * u, ky + 2 * u, COL.white, 0, u, 0.92);
        }
        const pb = blocks.prompt; pb[0] = tagX; pb[1] = tagY; pb[2] = pw; pb[3] = th + u;
      }
    },

    /**
     * A one-line banner (a biome title, ROOM CLEAR), centred and pushed down until it covers no
     * HUD block nor ui.touchTop (the touch controls' top buttons). Call after draw().
     */
    drawBanner(text, alpha) {
      if (!ui.layer || !text) return;
      const u = ui.u, L = ui.left, T = ui.top, R = ui.right, B = ui.bottom;
      const compact = (R - L) < 600 * u;
      let scale = compact ? u : 2 * u;
      let tw = font.width(text, 1, scale);
      if (tw + 80 * u > R - L) { scale = u; tw = font.width(text, 1, scale); }
      const th = 9 * scale, w = tw + 80 * u, x = ((L + R) >> 1) - (w >> 1);
      const tb = ui.touchTop || null;
      let y = T + (compact ? 5 : 8) * u;
      for (let i = 0; i < 80; i++) {
        const yy = y - 4 * u, hh = th + 8 * u;
        let clear = true;
        for (let i = 0; i < AVOID; i++) if (hits(x, yy, w, hh, blockList[i])) { clear = false; break; }
        if (clear && tb && hits(x, yy, w, hh, tb)) clear = false;
        if (clear) break;
        y += 3 * u;
      }
      ui.rect(x + 20 * u, y - 4 * u, w - 40 * u, th + 8 * u, 4 * u, COL.void, 0.35 * alpha);
      styleTitle(ui, font, text, (L + R) >> 1, y, 1, scale, u, COL.cyan, alpha);
      const bn = blocks.banner; bn[0] = x; bn[1] = y - 4 * u; bn[2] = w; bn[3] = th + 8 * u;
    },

    /** A line of text over the lower middle (a terminal's message), clear of the slots. */
    drawMessage(text) {
      if (!ui.layer || !text) return;
      const u = ui.u, cx = (ui.left + ui.right) >> 1;
      const w = font.width(text, 0, u) + 20 * u, y = ui.bottom - (state.touch ? 40 : 46) * u;
      panel(ui, cx - (w >> 1), y - 6 * u, w, 19 * u, u, COL.cyan, 0.85);
      ui.text(text, cx - (font.width(text, 0, u) >> 1), y, COL.text, 0, u);
    },

    /** Time, Bits and Neural Cells at the top right, at full strength (the pause screen). */
    drawRunInfo(run) {
      if (!ui.layer || !run) return;
      const u = ui.u, compact = (ui.right - ui.left) < 600 * u, m = (compact ? 5 : 8) * u;
      const rx = ui.right - m, y = ui.top + m;
      const secs = Math.floor((run.timeTicks > 0 ? run.timeTicks : 0) / TICK_RATE), mm = Math.floor(secs / 60), ss = secs % 60;
      const w = font.numberWidth(mm, 0, u, 2) + font.advance(0, u) + font.numberWidth(ss, 0, u, 2);
      ui.rect(rx - w - 16 * u, y - 3 * u, w + 19 * u, 37 * u, 4 * u, COL.void, 0.6);
      let tx = ui.number(mm, rx - w, y, COL.white, 0, u, 2);
      tx = ui.text(':', tx, y, COL.white, 0, u);
      ui.number(ss, tx, y, COL.white, 0, u, 2);
      ui.icon(ICON.I_CD, rx - w - 10 * u, y, u, 0xffffff, 0.8);
      iconNumber(ICON.BIT, run.gold, rx, y + 11 * u, COL.bits, u, 1);
      iconNumber(ICON.GEAR, run.cells, rx, y + 22 * u, COL.cells, u, 1);
    },
  };
  ui.mapOverlay = () => drawOverlay(frame);
  return hud;
}
