// The match HUD (BIBLE 13) on engine/ui (package G5). Positions come from hud-layout.js.
//   drawHud(ui, L, m, io) -> { look, level, autoLevel, item, ability, rects }
// m is the match view model (ARCHITECTURE 8.1): { time, cycle, mood, nextMoodIn, score, player, allies,
// enemies, minimap, shop, scoreboard }; extra optional fields: m.touch (force the touch layout),
// m.moodLength (seconds of the current day or night phase, for the dial), m.faction of the player.
// io = { input, touch } is optional: the raw input (for minimap drags with the mouse) and the
// engine/input touch controls (to draw the aim preview and the cancel zone on phones).
// Over-unit HP bars, damage numbers and ground markers are world UI (GI's view), not drawn here.
import { hudLayout, HEAD, SLOT, toUiRect } from './hud-layout.js';
import { text, textW, icon, slot, pips, box, dim, edgeProgress, coin, dial, fit } from './widgets.js';
import { drawMinimap } from './minimap.js';
import { clock, FACTION_OF_TEAM, styleOf, up } from './text.js';

const TEAM_COLOR = ['#e8a15a', '#5ff2e0'];
const KEYS = ['Q', 'W', 'E', 'R'];

export const factionOf = (m) => (m && m.faction) || FACTION_OF_TEAM[(m && m.player && m.player.team) | 0] || 'emberhold';

// One ally or enemy head with its bars. h: { hero, hp, hpMax, mana, manaMax, level, alive, respawnIn, seen }
function head(ui, x, y, h, enemy, id) {
  ui.rect(x, y, HEAD.w, 18, 'ink');
  icon(ui, 'head:' + h.hero, x + 1, y + 1, 16, id);
  const out = h.alive === false || (enemy && h.seen === false);
  if (out) dim(ui, x + 1, y + 1, 16, 16);
  if (h.alive === false && h.respawnIn > 0) {
    const t = String(Math.ceil(h.respawnIn));
    ui.fonts.num.draw(ui.batch, t, x + Math.floor((HEAD.w - ui.fonts.num.measure(t).w) / 2), y + 7, 0xfff1c9ff, { outline: 0x0b0e24ff });
  } else if (h.level) ui.fonts.num.draw(ui.batch, String(h.level), x + 2, y + 12, 0xfff1c9ff, { outline: 0x0b0e24ff });
  ui.bar(x, y + 18, HEAD.w, 4, h.alive === false ? 0 : h.hp / (h.hpMax || 1), enemy ? 'enemy' : 'ally', { id: id + ':hp' });
  ui.rect(x + 1, y + 22, HEAD.w - 2, 2, 'ink');
  const mw = Math.round((HEAD.w - 2) * Math.max(0, Math.min(1, (h.mana || 0) / (h.manaMax || 1))));
  if (mw && h.alive !== false) ui.rect(x + 1, y + 22, mw, 1, 'mana');
}

function heads(ui, r, list, enemy, idp) {
  const n = list ? list.length : 0;
  // allies grow from the left edge, enemies from the right edge
  for (let i = 0; i < n; i++) {
    const k = enemy ? n - 1 - i : i;
    const x = enemy ? r.x + r.w - (i + 1) * HEAD.w - i * HEAD.gap : r.x + i * (HEAD.w + HEAD.gap);
    head(ui, x, r.y, list[k], enemy, `${idp}:${k}`);
  }
}

function scorePanel(ui, r, m) {
  ui.panel(r.x, r.y, r.w, r.h, { style: styleOf(factionOf(m)), strip: true, id: 'hud:score' });
  const sc = m.score || [0, 0], cx = r.x + Math.floor(r.w / 2);
  text(ui, String(sc[0] | 0), cx - 12, r.y + 8, { align: 'right', color: TEAM_COLOR[0], id: 'hud:score:0' });
  text(ui, String(sc[1] | 0), cx + 12, r.y + 8, { color: TEAM_COLOR[1], id: 'hud:score:1' });
  const night = m.mood === 'night' || m.mood === 'dusk';
  const len = m.moodLength || 150;
  dial(ui, cx - 7, r.y + 5, night, Math.max(0, Math.min(1, (m.nextMoodIn || 0) / len)), 'hud:dial');
  const t = clock(m.time || 0), f = ui.fonts.num;
  f.draw(ui.batch, t, cx - Math.floor(f.measure(t).w / 2), r.y + 22, 0xfff1c9ff, {});
  const nt = clock(m.nextMoodIn || 0);
  f.draw(ui.batch, nt, r.x + r.w - 5 - f.measure(nt).w, r.y + 22, 0xbdb6a8ff, {});
  // tiny mark of what comes next: moon before night, sun before day
  ui.rect(r.x + r.w - 9 - f.measure(nt).w, r.y + 23, 3, 3, night ? 'gold' : '#9fb8ff');
}

// Abilities on the desktop panel. -> { level, ability }
function abilityRow(ui, x, y, p, out) {
  (p.abilities || []).forEach((a, i) => {
    const sx = x + i * (SLOT + 4), key = a.key || KEYS[i], id = 'hud:ability:' + key;
    if (slot(ui, sx, y, a.id, { id, key, cd: a.cd, cdMax: a.cdMax, ready: a.rank > 0 && a.ready !== false })) out.ability = key;
    pips(ui, sx, y + SLOT + 1, SLOT, a.rank, a.maxRank || 3);
    if (a.mana) { const t = String(a.mana); ui.fonts.num.draw(ui.batch, t, sx + Math.floor((SLOT - ui.fonts.num.measure(t).w) / 2), y + SLOT + 4, 0x4a8affff, {}); }
    if (a.canLevel) {
      const bx = sx + SLOT - 7, by = y - 3;
      if (ui.button('hud:level:' + key, bx, by, 8, 8, null)) out.level = key;
      ui.rect(bx, by, 8, 8, 'ink'); ui.rect(bx + 1, by + 1, 6, 6, 'gold');
      ui.rect(bx + 3, by + 2, 2, 4, 'ink'); ui.rect(bx + 2, by + 3, 4, 2, 'ink');
    }
  });
}

function portrait(ui, x, y, s, p) {
  ui.rect(x, y, s, s, 'ink');
  edgeProgress(ui, x, y, s, s, p.xpNext ? p.xp / p.xpNext : 1, 'xp', 'ink');
  icon(ui, 'head:' + p.hero, x + 1, y + 1, s - 2 >= 32 ? 32 : 16, 'hud:portrait');
  if (p.alive === false) dim(ui, x + 1, y + 1, s - 2, s - 2);
  // level badge
  const lt = String(p.level || 1), bw = Math.max(9, ui.fonts.num.measure(lt).w + 4);
  const bx = x + s - bw + 2, by = y + s - 5;
  ui.rect(bx, by, bw, 7, 'ink'); ui.rect(bx + 1, by + 1, bw - 2, 5, 'mid');
  ui.fonts.num.draw(ui.batch, lt, bx + Math.floor((bw - ui.fonts.num.measure(lt).w) / 2), by + 1, 0xffd27aff, {});
  return { x: bx, y: by, w: bw, h: 7 };
}

function bars(ui, x, y, w, p, hpH, mpH) {
  ui.bar(x, y, w, hpH, p.hpMax ? p.hp / p.hpMax : 0, 'self', { id: 'hud:hp', text: `${Math.ceil(p.hp || 0)}/${p.hpMax | 0}` });
  ui.bar(x, y + hpH + 1, w, mpH, p.manaMax ? p.mana / p.manaMax : 0, 'mana', { id: 'hud:mana', text: `${Math.floor(p.mana || 0)}/${p.manaMax | 0}` });
}

function heroPanel(ui, r, m, out) {
  const p = m.player || {};
  ui.panel(r.x, r.y, r.w, r.h, { style: styleOf(factionOf(m)), strip: true, id: 'hud:hero' });
  if (p.trait) icon(ui, p.trait, r.x + 5, r.y + 8, 8, 'hud:trait');
  const ps = 34;
  portrait(ui, r.x + 14, r.y + 6, ps, p);
  bars(ui, r.x + 52, r.y + 6, r.w - 56, p, 9, 7);
  abilityRow(ui, r.x + 52, r.y + 25, p, out);
  if (p.alive === false && p.respawnIn > 0) text(ui, 'Back in ' + Math.ceil(p.respawnIn), r.x + 4, r.y + r.h - 12, { color: 'dim', id: 'hud:respawn' });
}

function itemsPanel(ui, r, m, out) {
  const p = m.player || {};
  ui.panel(r.x, r.y, r.w, r.h, { style: styleOf(factionOf(m)), strip: true, id: 'hud:items' });
  const items = p.items || [];
  for (let i = 0; i < 6; i++) {
    const it = items[i], sx = r.x + 4 + (i % 3) * (SLOT + 2), sy = r.y + 6 + Math.floor(i / 3) * (SLOT + 2);
    if (slot(ui, sx, sy, it ? it.id : null, { id: 'hud:item:' + (i + 1), cd: it && it.cd, cdMax: it && it.cdMax, charges: it && it.charges })) out.item = i + 1;
  }
  coin(ui, r.x + 6, r.y + 49);
  text(ui, String(p.gold | 0), r.x + 13, r.y + 48, { color: 'gold', id: 'hud:gold' });
}

// Touch hero strip: portrait with XP ring and level, HP and mana bars, trait, gold. A tap on it
// levels the next ability (rules.autoLearn) when a point is free.
function heroStrip(ui, r, m, out) {
  const p = m.player || {};
  const canLevel = (p.abilities || []).some((a) => a.canLevel);
  if (ui.button('hud:hero', r.x, r.y, r.w, r.h, null, { style: styleOf(factionOf(m)) }) && canLevel) out.autoLevel = true;
  ui.panel(r.x, r.y, r.w, r.h, { style: styleOf(factionOf(m)), strip: true, focus: ui.focus === 'hud:hero' });
  portrait(ui, r.x + 4, r.y + 4, 18, p);
  const right = 34;
  bars(ui, r.x + 25, r.y + 5, r.w - 25 - right, p, 8, 7);
  const cx = r.x + r.w - right + 2;
  if (p.trait) icon(ui, p.trait, cx, r.y + 5, 8, 'hud:trait');
  if (canLevel) { ui.rect(cx + 11, r.y + 5, 8, 8, 'ink'); ui.rect(cx + 12, r.y + 6, 6, 6, 'gold'); ui.rect(cx + 14, r.y + 7, 2, 4, 'ink'); ui.rect(cx + 13, r.y + 8, 4, 2, 'ink'); }
  coin(ui, cx, r.y + 15);
  ui.label(String(p.gold | 0), cx + 7, r.y + 15, { font: 'num', color: 'gold', id: 'hud:gold' });
  ui.rect(cx, r.y + 15, 1, 1, 'ink'); // keeps the coin edge crisp on the strip
  out.goldRect = { x: cx, y: r.y + 15, w: 30, h: 5 };
}

// Touch controls drawn with HUD facts: icons, cooldowns, pips; attack; items; top buttons; the
// cancel zone and the stick while held. tl: css layout; tc: engine/input touch controls (optional).
export function drawTouchControls(ui, L, tl, m, tc) {
  const p = (m && m.player) || {};
  const U = (c) => toUiRect(L, c);
  const aim = tc && tc.aiming;
  const styl = styleOf(factionOf(m));
  for (const ab of tl.abilities) {
    const r = U(ab), a = (p.abilities || [])[KEYS.indexOf(ab.slot)] || {};
    const on = aim && aim.slot === ab.slot;
    ui.panel(r.x, r.y, r.w, r.h, { style: styl, focus: on, id: 'touch:' + ab.slot });
    const ix = r.x + Math.floor((r.w - 16) / 2), iy = r.y + Math.floor((r.h - 16) / 2) - 1;
    if (a.id) icon(ui, a.id, ix, iy, 16, 'touch:' + ab.slot + ':icon'); else text(ui, ab.slot, r.x + r.w / 2, iy + 4, { align: 'center' });
    if (a.cdMax > 0 && a.cd > 0) ui.cooldown(ix, iy, 16, 16, a.cd / a.cdMax, { seconds: a.cd, color: 'deep', alpha: 1 });
    else if (a.id && (a.rank === 0 || a.ready === false)) dim(ui, ix, iy, 16, 16);
    pips(ui, r.x + 2, iy + 17, r.w - 4, a.rank || 0, a.maxRank || 3);
  }
  const at = U(tl.attack);
  ui.panel(at.x, at.y, at.w, at.h, { style: styl, id: 'touch:attack' });
  // attack mark: crossed blades as rects
  const cx = at.x + Math.floor(at.w / 2), cy = at.y + Math.floor(at.h / 2);
  for (let i = -6; i <= 6; i++) { ui.rect(cx + i, cy + i, 2, 2, 'text'); ui.rect(cx - i, cy + i, 2, 2, 'text'); }
  for (const it of tl.items) {
    const r = U(it), v = (p.items || [])[it.slot - 1];
    ui.panel(r.x, r.y, r.w, r.h, { id: 'touch:' + it.id });
    if (v) {
      const ix = r.x + Math.floor((r.w - 16) / 2), iy = r.y + Math.floor((r.h - 16) / 2);
      icon(ui, v.id, ix, iy, 16, 'touch:' + it.id + ':icon');
      if (v.cdMax > 0 && v.cd > 0) ui.cooldown(ix, iy, 16, 16, v.cd / v.cdMax, { seconds: v.cd, color: 'deep', alpha: 1 });
    }
  }
  const MARK = { holdFast: 'G', shop: 'B', pause: 'II' };
  for (const b of tl.buttons) {
    const r = U(b);
    ui.panel(r.x, r.y, r.w, r.h, { style: styl, id: 'touch:' + b.id });
    if (b.id === 'shop') { coin(ui, r.x + Math.floor(r.w / 2) - 2, r.y + Math.floor(r.h / 2) - 2); continue; }
    if (b.id === 'pause') { ui.rect(r.x + Math.floor(r.w / 2) - 4, r.y + Math.floor(r.h / 2) - 4, 3, 8, 'text'); ui.rect(r.x + Math.floor(r.w / 2) + 1, r.y + Math.floor(r.h / 2) - 4, 3, 8, 'text'); continue; }
    if (b.id === 'holdFast') { // a small shield
      const sx = r.x + Math.floor(r.w / 2) - 4, sy = r.y + Math.floor(r.h / 2) - 5;
      ui.rect(sx, sy, 9, 6, 'text'); ui.rect(sx + 1, sy + 6, 7, 2, 'text'); ui.rect(sx + 3, sy + 8, 3, 2, 'text'); ui.rect(sx + 3, sy + 2, 3, 3, 'brass');
      continue;
    }
    text(ui, MARK[b.id] || b.id, r.x + r.w / 2, r.y + Math.floor(r.h / 2) - 3, { align: 'center' });
  }
  if (aim) {
    const c = U(tl.cancel);
    ui.panel(c.x, c.y, c.w, c.h, { style: 'plain', focus: aim.cancel, id: 'touch:cancel' });
    text(ui, 'Cancel', c.x + c.w / 2, c.y + Math.floor(c.h / 2) - 3, { align: 'center', color: aim.cancel ? 'enemy' : 'text' });
  }
  const st = tc && tc.stick;
  if (st) { // ring where the thumb landed and a knob under it, as outlines (no alpha)
    const R = tl.stickRadius, n = U({ x: st.x0 - R, y: st.y0 - R, w: 2 * R, h: 2 * R });
    box(ui, n.x, n.y, n.w, n.h, 'ink'); box(ui, n.x + 1, n.y + 1, n.w - 2, n.h - 2, 'tan');
    const k = U({ x: st.x - 12, y: st.y - 12, w: 24, h: 24 });
    ui.panel(k.x, k.y, k.w, k.h, { state: 'hot', id: 'touch:knob' });
  }
}

export function drawHud(ui, L, m, io = {}) {
  const out = { look: null, level: null, autoLevel: false, item: null, ability: null, rects: null };
  if (!m) return out;
  const H = hudLayout(L, { touch: m.touch, allies: Math.max(4, (m.allies || []).length), enemies: Math.max(5, (m.enemies || []).length) });
  const r = H.ui;
  scorePanel(ui, r.score, m);
  heads(ui, r.allies, m.allies, false, 'hud:ally');
  heads(ui, r.enemies, m.enemies, true, 'hud:enemy');
  const mm = drawMinimap(ui, r.minimap, m, io);
  if (mm) out.look = mm.look;
  if (H.touch) {
    heroStrip(ui, r.hero, m, out);
    drawTouchControls(ui, L, H.tl, m, io.touch);
  } else {
    heroPanel(ui, r.hero, m, out);
    itemsPanel(ui, r.items, m, out);
  }
  out.rects = r;
  out.touch = H.touch;
  out.tl = H.tl;
  return out;
}

export { up };
