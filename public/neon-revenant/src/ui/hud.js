// ui/hud.js: the in-game HUD. Lane O. Spec: docs/REFERENCE_ANALYSIS.md "HUD", G2, G5, G17, G18.
//
// Crisp and flat, at backbuffer resolution: rounded-rect frames and bars, pixel text at a whole
// scale. Sizes below are in HUD units; one unit is ui.u px (half a game pixel at even present
// scales). Everything is pushed to BATCH.HUD through ui/draw.js, back to front, and drawn by
// ui.flush(). hud.draw() makes no objects and no strings.
//
//   top left      framed flame-skull portrait, red segmented health bar with numbers and the
//                 rally part, blue shield bar, 4-pip energy bar with a bolt, three item slots
//                 (medkit, skill 1, skill 2) with key caps R, Q, E
//   top right     minimap (room graph: coloured links, visited rooms, player dot), Bits,
//                 Neural Cells, run timer
//   bottom left   stat chips, two skill slots with key caps Q, E and cooldown rings
//   bottom right  weapon label, two weapon slots with orange cooldown rings, swap mark
//   centre        context prompt tag "[E] ACCESS terminal"; boss bar when hud.state.bossMax > 0
//
// What the game feeds it: `player` (hp, maxHp, recoverable, shield, maxShield, energy) and `run`
// (gold, cells, flask, scrolls[3], timeTicks) as in CONTRACTS, plus hud.state for the rest.

import { TICK_RATE } from '../config.js';
import { ICON } from './icons.js';

const COL = Object.freeze({
  panel: 0x0a0e16, void: 0x05070d, line: 0x4a5868, frame: 0x9aa7b8, text: 0xcfd8e3, dim: 0x8a97a8, white: 0xffffff, ink: 0x10151f,
  hp: 0xff3340, hpEmpty: 0x3a0d14, rally: 0xb8480c, shield: 0x2a8cff, shieldEmpty: 0x0c2238, shieldText: 0x8fc4ff,
  energy: 0x3dff8a, energyEmpty: 0x0d2a1c, energyLine: 0x1f5e63, bits: 0xffd75a, cells: 0x35d6e8,
  orange: 0xff7a1a, orangeDim: 0x4a2a10, cap: 0xe6ebf2, key: 0xffd75a,
  linkGreen: 0x3dff8a, linkBlue: 0x2a8cff, linkPurple: 0x7a3cff, magenta: 0xff3fd0,
});
const LINK_COL = [COL.linkGreen, COL.linkBlue, COL.linkPurple, COL.orange];
const CHIP_COL = [COL.hp, COL.linkPurple, COL.energy];
const MAX_NODES = 32, MAX_LINKS = 64;
const ENERGY_PIPS = 4;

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

  const state = {
    /** Label over the weapon slots. */
    weaponName: 'Plasma Saber & Laser Blaster',
    /** Cooldown left, 0 (ready) .. 1 (just used). */
    cdMelee: 0, cdRanged: 0, cdSkill1: 0, cdSkill2: 0,
    /** Charges shown on the skill slots. */
    skill1Count: 0, skill2Count: 0,
    /** Context prompt. An empty verb hides it. x, y are view px (0..480, 0..270) or NaN for the default spot. */
    promptKey: 'E', promptVerb: '', promptNoun: '', promptX: NaN, promptY: NaN,
    /** Boss bar. bossMax 0 hides it. */
    bossName: '', bossHp: 0, bossMax: 0,
    /** Index of the room the player is in (minimap). */
    mapCurrent: 0,
    /** Hide the whole HUD (title screen). */
    hidden: false,
  };

  function keyCap(x, y, letter, u) {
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

  function weapon(x, y, icon, key, cd, u) {
    const d = 44 * u;
    ui.disc(x, y, d, COL.panel, 0.85);
    ui.ring(x, y, d, 3 * u, 1, COL.orangeDim, 1);
    ui.ring(x, y, d, 3 * u, 1 - cd, COL.orange, 1);
    ui.icon(icon, x + 6 * u, y + 6 * u, 2 * u, 0xffffff, cd > 0 ? 0.5 : 1);
    keyCap(x - 2 * u, y - 2 * u, key, u);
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

      // ---- shield: 5 segments of 22 units
      const maxSh = player.maxShield > 0 ? player.maxShield : 0;
      if (maxSh > 0) {
        const sh = player.shield > 0 ? (player.shield < maxSh ? player.shield : maxSh) : 0;
        ui.rect(bx, py + 22 * u, 114 * u, 10 * u, 2 * u, COL.void, 0.9);
        ui.segments(bx + 2 * u, py + 24 * u, 110 * u, 6 * u, 22 * u, u, COL.shieldEmpty, 1);
        ui.segments(bx + 2 * u, py + 24 * u, Math.round(110 * u * sh / maxSh), 6 * u, 22 * u, u, COL.shield, 1);
        ui.frame(bx, py + 22 * u, 114 * u, 10 * u, 2 * u, u, COL.line, 1);
        ui.number(Math.ceil(sh), bx + 118 * u, py + 24 * u, COL.shieldText, 0, u, 1);
      }

      // ---- energy: bolt and 4 pips (a fractional pip fills from the left)
      ui.icon(ICON.BOLT, bx, py + 36 * u, u, 0xffffff, 1);
      const en = player.energy > 0 ? player.energy : 0;
      for (let i = 0; i < ENERGY_PIPS; i++) {
        const ex = bx + (11 + i * 27) * u, ey = py + 36 * u;
        ui.rect(ex, ey, 24 * u, 9 * u, 2 * u, COL.energyEmpty, 0.95);
        const f = en - i;
        if (f >= 1) ui.rect(ex + u, ey + u, 22 * u, 7 * u, u, COL.energy, 1);
        else if (f > 0) ui.rect(ex + u, ey + u, Math.round(22 * u * f), 7 * u, u, COL.energyLine, 1);
        ui.frame(ex, ey, 24 * u, 9 * u, 2 * u, u, f >= 1 ? COL.energy : COL.energyLine, 1);
      }

      // ---- item slots
      const sy = py + 66 * u;
      slot(px + 2 * u, sy, 32, ICON.MEDKIT, run ? run.flask | 0 : 0, 'R', 0, u);
      slot(px + 41 * u, sy, 32, ICON.GRENADE, state.skill1Count, 'Q', 0, u);
      slot(px + 80 * u, sy, 32, ICON.CANISTER, state.skill2Count, 'E', 0, u);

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

      // ---- bottom left: stat chips, skill slots
      const ky = B - 8 * u - 36 * u;
      if (run && run.scrolls) {
        for (let i = 0; i < 3; i++) {
          const cx = px + (2 + i * 28) * u, cy = ky - 16 * u;
          ui.rect(cx, cy, 8 * u, 8 * u, 2 * u, CHIP_COL[i], 1);
          ui.number(run.scrolls[i], cx + 11 * u, cy + u, COL.text, 0, u, 1);
        }
      }
      slot(px + 2 * u, ky, 36, ICON.GRENADE, -1, 'Q', state.cdSkill1, u);
      slot(px + 46 * u, ky, 36, ICON.CANISTER, -1, 'E', state.cdSkill2, u);

      // ---- bottom right: weapons
      const wy = B - 8 * u - 44 * u;
      const w2 = rx - 44 * u, w1 = w2 - 56 * u;
      ui.text(state.weaponName, rx - font.width(state.weaponName, 0, u), wy - 14 * u, COL.text, 0, u);
      weapon(w1, wy, ICON.SABER, 'J', state.cdMelee, u);
      weapon(w2, wy, ICON.BLASTER, 'K', state.cdRanged, u);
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
        const kw = (state.promptKey.length + 2) * adv;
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
        if (tagY < T + 4 * u) tagY = T + 4 * u;
        ui.rect(tagX, tagY, pw, th, 5 * u, COL.panel, 0.92);
        ui.frame(tagX, tagY, pw, th, 5 * u, u, COL.line, 1);
        let x = tagX + 7 * u;
        const y = tagY + 5 * u;
        x = ui.text('[', x, y, COL.key, 0, u);
        x = ui.text(state.promptKey, x, y, COL.key, 0, u);
        x = ui.text(']', x, y, COL.key, 0, u) + adv;
        x = ui.text(state.promptVerb, x, y, COL.white, 0, u);
        if (nw > 0) ui.text(state.promptNoun, x + adv, y, COL.text, 0, u);
      }
    },
  };
  return hud;
}
