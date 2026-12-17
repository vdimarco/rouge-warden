import { HERO_IDS, HEROES, ROLE_TEXT } from '../../content/heroes.js';
import { statLine, maxBans } from '../../content/draft.js';
import { text, textW, icon, box, sigil } from '../widgets.js';
import { abilityName, abilityLine, ROLE_NAME, DIFFICULTY, FACTIONS, styleOf, up } from '../text.js';
import { backButton, btnH, isTouch, defaultFocus, wrap } from './common.js';

export function heroOrder(side) {
  const own = HERO_IDS.filter((h) => HEROES[h].faction === side);
  return [...own, ...HERO_IDS.filter((h) => HEROES[h].faction !== side)];
}
// The longest form of an ability's numbers that fits w (content/draft.js statLine levels).
function statsFit(ui, aid, w) {
  for (let level = 0; level < 3; level++) { const t = statLine(aid, level); if (ui.fonts.word.measure(up(t)).w <= w) return t; }
  return statLine(aid, 2);
}

// A desktop has room for two pages side by side. Phones keep the whole roster at
// the top, with match options beside (landscape) or below (portrait) the hero.
function layout(L) {
  const S = L.safe, bh = btnH(L), big = S.w >= 460 && S.h >= 290;
  const w = Math.min(600, S.w - 6), x = S.x + ((S.w - w) >> 1);
  const head = big ? 37 : Math.max(20, bh + (S.h < 245 ? 3 : 5));
  const portrait = S.h > S.w;
  const h = Math.min(!portrait && w >= 382 ? 340 : 525, S.h - head - 3);
  const y = S.y + head + ((S.h - head - h - 3) >> 1);
  const desktop = !portrait && w >= 382 && h >= 218;
  const compact = !desktop && (portrait ? w < 170 || h < 300 : w < 352 || h < 158);
  const row = Math.max(bh, desktop ? 23 : 22) + 2;
  const ch = (compact ? 3 : 4) * row - 2;
  const common = { big, head, top: y - head, desktop, compact, row };
  if (desktop) {
    const gutter = big ? 10 : 4;
    const gw = Math.min(277, Math.floor(w * 0.47));
    const gh = h - row - 17 - gutter;
    return { ...common, grid: { x, y, w: gw, h: gh, cols: 4 },
      info: { x: x + gw + gutter, y, w: w - gw - gutter, h: gh },
      options: { x, y: y + gh + gutter, w, h: h - gh - gutter } };
  }
  // A short browser window can lose a row to the address bar. Move all
  // options into one or two rows so the buttons keep their touch size.
  if (portrait ? h < 226 : w < 274) {
    const oh = portrait ? 2 * row - 2 : row - 2;
    const gh = portrait ? 4 * (bh + 1) - 1 : 2 * (bh + 1) - 1;
    const base = y + h + 2;
    return { ...common, inline: !portrait, double: portrait,
      grid: { x, y, w, h: gh, cols: portrait ? 4 : 8 },
      info: { x, y: y + gh + 2, w, h: base - oh - y - gh - 4 },
      options: { x, y: base - oh, w, h: oh } };
  }
  if (portrait) {
    const gh = Math.max(4 * (bh + 1) - 1, Math.floor((h - ch - 6) * 0.56));
    return { ...common, grid: { x, y, w, h: gh, cols: 4 },
      info: { x, y: y + gh + 3, w, h: h - ch - gh - 6 },
      options: { x, y: y + h - ch, w, h: ch } };
  }
  const cw = compact ? Math.min(143, w - 174) : Math.max(168, Math.floor(w * 0.41));
  const lower = Math.max(ch, Math.floor((h - 3) * 0.57));
  return { ...common, grid: { x, y, w, h: h - 3 - lower, cols: 8 },
    info: { x, y: y + h - lower, w: w - cw - 3, h: lower },
    options: { x: x + w - cw, y: y + h - lower + ((lower - ch) >> 1), w: cw, h: ch } };
}

function roster(ui, order, p, grid) {
  const { x, y, w, h, cols } = grid;
  const rows = order.length / cols;
  const gap = h >= rows * 32 ? 2 : 1;
  const names = Math.floor((w + gap) / cols) - gap >= 45 && Math.floor((h + gap) / rows) - gap >= 31;
  order.forEach((hero, i) => {
    const c = i % cols, r = Math.floor(i / cols);
    const left = Math.floor(c * (w + gap) / cols), top = Math.floor(r * (h + gap) / rows);
    const cw = Math.floor((c + 1) * (w + gap) / cols) - left - gap;
    const ch = Math.floor((r + 1) * (h + gap) / rows) - top - gap;
    const cx = x + left, cy = y + top, mid = cx + (cw >> 1);
    const id = 'pick:hero:' + i, H = HEROES[hero], banned = p.ban === hero;
    if (ui.button(id, cx, cy, cw, ch, null, { style: styleOf(H.faction) })) {
      if (p.banMode) {
        p.ban = banned ? null : hero;
        p.banMode = false;
        if (p.ban === p.hero) p.hero = order.find(o => o !== p.ban);
        ui.setFocus('pick:ban');
      } else if (!banned) {
        p.hero = hero;
        ui.setFocus('pick:ready');
      }
    }
    const selected = p.hero === hero, light = FACTIONS[H.faction].color;
    const space = ch - (names ? 11 : 0);
    const size = Math.min(64, cw - 6, space - 4);
    const tx = mid - (size >> 1), ty = cy + ((space - size) >> 1) + (names ? 1 : 0);
    ui.rect(cx + 2, cy + 2, cw - 4, ch - 4, selected ? '#58422a' : H.faction === 'emberhold' ? '#332137' : '#112d3b');
    icon(ui, 'portrait:' + hero, tx, ty, size, 'pick:head:' + hero, banned);
    if (names) {
      ui.rect(cx + 2, cy + ch - 12, cw - 4, 10, selected ? '#58422a' : 'ink');
      text(ui, H.name.split(' ')[0], mid, cy + ch - 10,
        { align: 'center', color: banned ? 'enemy' : selected ? 'gold' : 'text', id: 'pick:name:' + hero });
    }
    const accent = banned || p.banMode ? 'enemy' : selected ? 'gold' : light;
    if (selected || banned || p.banMode) box(ui, cx, cy, cw, ch, accent);
    if (selected) box(ui, cx + 1, cy + 1, cw - 2, ch - 2, accent);
    if (ui.focus === id || ui.hot === id) box(ui, cx, cy, cw, ch, 'text');
    ui.rect(cx + 3, cy + 3, 3, 3, accent);
    if (banned) for (let j = 0; j < size; j++) {
      ui.rect(tx + j, ty + j, 2, 2, 'enemy');
      ui.rect(tx + j, ty + size - j - 1, 2, 2, 'enemy');
    }
  });
}

function profile(ui, hero, rect) {
  const H = HEROES[hero], { x, y, w, h } = rect;
  const color = FACTIONS[H.faction].color;
  ui.panel(x, y, w, h, { style: styleOf(H.faction), id: 'pick:info' });
  const rowH = h >= 194 ? Math.min(39, (h - 75) >> 2) : h >= 110 ? Math.min(29, (h - 37) >> 2)
    : Math.max(8, Math.min(16, (h - 30) >> 2));
  const rowY = y + h - 4 - rowH * 4;
  const size = Math.min(64, rowY - y - 9);
  const face = size >= 16 ? size : 0;
  if (face) {
    box(ui, x + 4, y + 4, face + 2, face + 2, color);
    icon(ui, 'portrait:' + hero, x + 5, y + 5, face, 'pick:portrait');
  }
  const left = x + (face ? face + 11 : 5), width = x + w - left - 5;
  const tag = ROLE_NAME[H.role] || ROLE_TEXT[H.role] || H.role;
  const level = tag + ' - ' + (H.difficulty || 'normal');
  const name = H.name + ' ' + (H.title || '');
  const title = face >= 25 && textW(ui, H.name, 'title') <= width;
  const story = !title && textW(ui, name) <= width;
  const nameY = y + (face >= 44 ? 8 : h < 50 ? 2 : 5);
  const large = title && face === 64 && rowY - y >= 90 && textW(ui, H.name, 'title', 2) <= width;
  text(ui, story ? name : textW(ui, H.name) <= width ? H.name : H.name.split(' ')[0], left, nameY,
    { color: 'gold', font: title ? 'title' : 'word', scale: large ? 2 : 1, id: 'pick:info:name' });
  let ty = nameY + (large ? 27 : title ? 15 : 10);
  if (ty + 7 <= rowY) {
    text(ui, textW(ui, level) <= width ? level : tag, left, ty, { color, id: 'pick:info:role' });
    ty += 12;
  }
  const lines = wrap(ui, H.pitch || '', width);
  if (ty + 10 * lines.length <= rowY) for (const line of lines) {
    text(ui, line, left, ty, { color: 'text', id: 'pick:info:pitch:' + ty });
    ty += 10;
  }
  if (ty + 11 <= rowY) {
    const st = H.kind.stats, base = 'HP ' + st.hpMax + '   Mana ' + st.manaMax + '   Attack ' + st.damage;
    if (textW(ui, base) <= width) text(ui, base, left, ty + 1, { color: 'dim', id: 'pick:info:base' });
    if (H.trait && rowY - y >= 96 && ty + 23 < rowY) {
      const t = 'Trait: ' + abilityName(H.trait);
      const detail = t + ' - ' + abilityLine(H.trait);
      text(ui, textW(ui, detail) < w - 14 ? detail : t, x + 7, rowY - 14, { color, id: 'pick:info:trait' });
    }
  }
  ['Q','W','E','R'].forEach((k, i) => {
    const aid = H.slots[k], top = rowY + i * rowH;
    const min = textW(ui, statLine(aid, 2));
    const multi = rowH >= 18, symbol = rowH >= 29 ? 24 : 16;
    const art = multi && min + symbol + 14 <= w;
    const sx = x + 5 + (art ? symbol + 4 : 0);
    const avail = x + w - 4 - sx, line = abilityLine(aid);
    const detail = rowH >= 29 && line && textW(ui, line) <= avail;
    const py = top + ((rowH - (detail ? 26 : multi ? 16 : 7)) >> 1);
    if (rowH >= 11) ui.rect(x + 4, top, w - 8, 1, 'mid');
    if (art) icon(ui, aid, x + 5, top + ((rowH - symbol) >> 1), symbol, 'pick:ab:' + k);
    const name = k + ' ' + abilityName(aid);
    const full = multi || textW(ui, name) + min + 6 <= avail;
    const key = full ? name : k;
    const gap = multi ? 0 : min + textW(ui, key) + 4 <= avail ? textW(ui, key) + 4 : 0;
    if (multi || gap) text(ui, key, sx, py, { color: 'gold', id: 'pick:ab:name:' + k });
    text(ui, statsFit(ui, aid, avail - gap), sx + gap, py + (multi ? 9 : 0), { id: 'pick:ab:stats:' + k });
    if (detail) text(ui, line, sx, py + 18, { color: 'dim', id: 'pick:ab:line:' + k });
  });
}

function controls(ui, p, plan, side, canBan) {
  const { desktop, compact, row, options: { x, y, w } } = plan;
  const bh = row - 2, offset = desktop ? 14 : 0;
  if (desktop) ui.rect(x, y, w, bh + offset, 'ink');
  const packed = plan.inline || plan.double;
  const tierW = plan.inline ? Math.floor((w - 130) / 2) : Math.floor((w - 4) / 3);
  const group = desktop ? Math.max(121, Math.floor(w * 0.28)) : w;
  const labelW = desktop ? 0 : 40;
  const dw = Math.floor((group - labelW - 4) / 3);
  const button = (id, bx, by, bw, words, selected, tint) => {
    const clicked = ui.button(id, bx, by, bw, bh, up(words), { color: selected ? tint : 'text' });
    if (selected) box(ui, bx, by, bw, bh, tint);
    return clicked;
  };
  for (let i = 0; i < 2; i++) {
    const id = i ? 'pick:allies' : 'pick:diff', key = i ? 'allies' : 'difficulty';
    const color = i ? 'ally' : 'enemy', label = i ? 'Allies' : 'Foes';
    if (compact) {
      const width = packed ? tierW : (w - 2) >> 1, bx = x + i * (width + 2);
      if (ui.button(id, bx, y, width, bh, null)) p[key] = DIFFICULTY[(DIFFICULTY.indexOf(p[key]) + 1) % DIFFICULTY.length];
      text(ui, label, bx + (width >> 1), y + 3, { color, align: 'center', id: id + ':label' });
      text(ui, p[key], bx + (width >> 1), y + 12, { align: 'center', id: id + ':value' });
    } else {
      const bx = x + (desktop ? i * (group + 3) : 0), by = y + (desktop ? 0 : i * row);
      ui.rect(bx, by, desktop ? group : labelW - 1, desktop ? 12 : bh, 'ink');
      text(ui, desktop ? i ? 'Allied bots' : 'Enemy bots' : label, bx + 2, by + (desktop ? 2 : (bh - 7) >> 1),
        { color, id: id + ':label' });
      DIFFICULTY.forEach((d, j) => {
        if (button(id + ':' + d, bx + labelW + j * (dw + 2), by + offset, dw, d, p[key] === d, color)) p[key] = d;
      });
    }
  }
  const bx = desktop ? x + 2 * (group + 3) : packed ? x + 2 * (tierW + 2) : x;
  const by = y + (desktop ? offset : packed ? 0 : compact ? row : 2 * row);
  const sw = desktop ? Math.floor(w * 0.061) : (w >> 2) - 2;
  const bw = plan.inline ? 43 : plan.double ? tierW : desktop ? 2 * sw + 2 : compact ? w - 2 * (sw + 2) : w;
  const name = p.ban ? HEROES[p.ban].name.split(' ')[0] : null;
  let words = p.banMode ? 'Cancel' : !canBan ? 'No bans' : name ? 'Ban ' + name : bw >= 112 ? 'Optional ban' : 'Ban a hero';
  if (textW(ui, words) > bw - 6) words = name || (canBan ? 'Ban' : 'Off');
  if (ui.button('pick:ban', bx, by, bw, bh, up(words), { color: p.ban || p.banMode ? 'enemy' : 'text', disabled: !canBan })) {
    p.banMode = !p.banMode;
    if (p.banMode) ui.setFocus('pick:hero:' + heroOrder(side).indexOf(p.ban || p.hero));
  }
  const sy = plan.double ? y + row : desktop || compact ? by : by + row;
  const sx = plan.double ? x : compact || desktop ? bx + bw + 2 : bx;
  if (desktop) {
    text(ui, 'Draft', bx + 2, y + 2, { color: 'gold', outline: true, id: 'pick:banlabel' });
    text(ui, 'Teams', sx + 2, y + 2, { color: 'gold', outline: true, id: 'pick:teams' });
  }
  const teamW = plan.inline ? bh : desktop ? Math.max(22, Math.floor(w * 0.06)) : sw;
  [3,5].forEach((n, i) => {
    if (button('pick:size:' + n, sx + i * (teamW + 2), sy, teamW, n + 'V' + n, p.size === n, 'gold')) {
      p.size = n; p.banMode = false;
      if (!maxBans(n)) p.ban = null;
    }
  });
  const rx = compact && !packed ? x : sx + 2 * (teamW + 2), ry = compact && !packed ? sy + row : desktop ? y : sy;
  const rw = x + w - rx, rh = bh + offset;
  const ready = ui.button('pick:ready', rx, ry, rw, rh, 'READY',
    { style: styleOf(side), color: 'gold', font: rw >= 55 ? 'title' : 'word', disabled: p.banMode });
  if (!p.banMode && rw >= 68) {
    const tint = ui.focus === 'pick:ready' || ui.hot === 'pick:ready' ? 'text' : 'gold';
    box(ui, rx, ry, rw, rh, tint);
    for (const dir of [-1,1]) {
      const cx = rx + (rw >> 1) + dir * Math.floor(rw * 0.38), cy = ry + (rh >> 1);
      for (let k = -3; k <= 3; k++) ui.rect(cx - 3 + Math.abs(k), cy + k, 7 - 2 * Math.abs(k), 1, tint);
      ui.rect(cx - 1, cy - 1, 3, 3, FACTIONS[side].color);
    }
  }
  return ready;
}

export const screen = {
  id: 'pick',
  draw(ui, L, s) {
    const p = s.params ||= {};
    const side = p.side || 'emberhold', order = heroOrder(side);
    p.hero ||= order[0];
    p.difficulty ||= 'normal';
    p.allies ||= 'normal';
    p.size ||= 3;
    if (p.ban === undefined) p.ban = p.bans?.[0] || null;
    const canBan = maxBans(p.size) > 0;
    if (!canBan) { p.ban = null; p.banMode = false; }
    if (backButton(ui, L, 'pick:back') || ui.back) {
      if (p.banMode) p.banMode = false;
      else return { back: true };
    }
    defaultFocus(ui, 'pick:hero:' + order.indexOf(p.hero));
    const plan = layout(L), S = L.safe, scale = plan.big ? 2 : 1;
    const font = S.w >= 190 ? 'title' : 'word';
    text(ui, p.banMode ? 'Ban a hero' : 'Choose a hero', S.x + (S.w >> 1), plan.top + ((plan.head - scale * (font === 'title' ? 11 : 7)) >> 1),
      { id: 'pick:heading', color: p.banMode ? 'enemy' : 'gold', align: 'center', font, scale, bevel: S.w > 270, outline: true });
    // Both rosters are available. Keep the chosen team visible even when
    // inspecting a character from the opposing faction.
    const badgeX = S.x + S.w - 16, badgeY = plan.top + (plan.head >> 1);
    sigil(ui, side, badgeX, badgeY, plan.big ? 11 : 8);
    if (S.w >= 350) text(ui, FACTIONS[side].name, badgeX - 16, badgeY - 3,
      { id: 'pick:team', color: FACTIONS[side].color, align: 'right', outline: true });
    roster(ui, order, p, plan.grid);
    profile(ui, p.hero, plan.info);
    if (controls(ui, p, plan, side, canBan) && !p.banMode) return {
      start: { side, hero: p.hero, difficulty: p.difficulty, allies: p.allies, size: p.size,
        bans: p.ban && maxBans(p.size) ? [p.ban] : [], draftSeed: (Math.random() * 4294967296) >>> 0 },
    };
    return null;
  },
};
export { isTouch };
