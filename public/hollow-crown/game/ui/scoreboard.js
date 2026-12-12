// Scoreboard (BIBLE 13, held Tab or Back on a pad), package G5: both teams, each hero's head, name,
// level, net worth, hero damage, kills / deaths / assists, last hits and items (R4 P4E: NW and DMG).
//   drawScoreboard(ui, L, m)
// Rows come from m.scoreboard.rows when GI gives them ([{ hero, team, name, level, kills, deaths,
// assists, lastHits, items: [ids], self }]); otherwise from m.player, m.allies and m.enemies.
import { HEROES } from '../content/heroes.js';
import { text, icon, fit, box, textW } from './widgets.js';
import { styleOf, FACTIONS, FACTION_OF_TEAM } from './text.js';
import { factionOf } from './hud.js';

export function rowsOf(m) {
  if (m.scoreboard && m.scoreboard.rows) return m.scoreboard.rows;
  const p = m.player || {};
  const me = { ...p, self: true, items: (p.items || []).filter(Boolean).map((i) => i.id) };
  return [me, ...(m.allies || []), ...(m.enemies || [])].map((h) => ({
    hero: h.hero, team: h.team ?? (h === me ? p.team : 0), name: h.name || (HEROES[h.hero] ? HEROES[h.hero].name : h.hero),
    level: h.level, kills: h.kills | 0, deaths: h.deaths | 0, assists: h.assists | 0, lastHits: h.lastHits | 0,
    netWorth: h.netWorth | 0, damage: h.heroDamage | 0,
    items: (h.items || []).map((i) => (typeof i === 'string' ? i : i && i.id)).filter(Boolean), self: !!h.self,
  }));
}

export function drawScoreboard(ui, L, m) {
  if (!m) return;
  const rows = rowsOf(m), s = L.safe;
  const narrow = s.w < 260;
  const headH = 12;
  const w = Math.min(s.w - 4, narrow ? s.w - 4 : 320);
  const teams = [0, 1].map((t) => rows.filter((r) => (r.team | 0) === t));
  // Full rows have 16 px heads; short screens (landscape phones) use 8 px heads and 10 px rows.
  const fit19 = 8 + teams.reduce((a, t) => a + headH + t.length * 19 + 4, 0) <= s.h - 4;
  const rowH = fit19 ? 19 : 10, hs = fit19 ? 16 : 8, ty = fit19 ? 6 : 1, ny = fit19 ? 7 : 2;
  const h = 8 + teams.reduce((a, t) => a + headH + t.length * rowH + 4, 0);
  const x = s.x + Math.floor((s.w - w) / 2), y = s.y + Math.max(2, Math.floor((s.h - h) / 2));
  ui.panel(x, y, w, h, { style: styleOf(factionOf(m)), strip: true, id: 'scoreboard' });
  // columns from the right: items (6 x 9), LH, K/D/A, hero damage, net worth (R4 P4E), level
  const nf = ui.fonts.num, gap = 6;
  const colW = (head, vals) => Math.max(textW(ui, head), ...vals.map((v) => nf.measure(String(v)).w)) + gap;
  const kdaW = colW('K/D/A', rows.map((r) => `${r.kills}/${r.deaths}/${r.assists}`)), lhW = colW('LH', rows.map((r) => r.lastHits));
  const dmgW = colW('DMG', rows.map((r) => r.damage)), nwW = colW('NW', rows.map((r) => r.netWorth));
  const itemsX = x + w - 6 - 6 * 9, lhX = itemsX - 6, kdaX = lhX - lhW;
  // Narrow screens drop NW and DMG before the names lose their room.
  const wide = kdaX - kdaW - dmgW - nwW - 12 >= x + 28 + 40;
  const dmgX = kdaX - kdaW, nwX = dmgX - dmgW, lvX = wide ? nwX - nwW - 12 : kdaX - kdaW - 12;
  let cy = y + 6;
  teams.forEach((list, t) => {
    const f = FACTIONS[FACTION_OF_TEAM[t]];
    text(ui, f.name, x + 6, cy + 2, { color: f.color, id: 'scoreboard:team:' + t });
    if (wide) {
      text(ui, 'NW', nwX, cy + 2, { align: 'right', color: 'dim', id: 'scoreboard:nw:' + t });
      text(ui, 'DMG', dmgX, cy + 2, { align: 'right', color: 'dim', id: 'scoreboard:dmg:' + t });
    }
    text(ui, 'K/D/A', kdaX, cy + 2, { align: 'right', color: 'dim', id: 'scoreboard:kda:' + t });
    text(ui, 'LH', lhX, cy + 2, { align: 'right', color: 'dim', id: 'scoreboard:lh:' + t });
    cy += headH;
    for (const r of list) {
      if (r.self) box(ui, x + 3, cy - 1, w - 6, rowH, 'gold');
      ui.rect(x + 6, cy, hs + 2, hs + 2, 'ink');
      icon(ui, 'head:' + r.hero, x + 7, cy + 1, hs, 'scoreboard:head:' + r.hero + ':' + t);
      const nameW = lvX - (x + 28) - 4;
      if (nameW > 12) text(ui, fit(ui, r.name, nameW), x + 28, cy + ty, { id: 'scoreboard:name:' + r.hero + ':' + t });
      const lv = String(r.level || 1);
      nf.draw(ui.batch, lv, lvX, cy + ny, 0xffd27aff, {});
      const kda = `${r.kills}/${r.deaths}/${r.assists}`;
      nf.draw(ui.batch, kda, kdaX - nf.measure(kda).w, cy + ny, 0xfff1c9ff, {});
      const nw = String(r.netWorth), dm = String(r.damage);
      if (wide) { nf.draw(ui.batch, nw, nwX - nf.measure(nw).w, cy + ny, 0xffd27aff, {}); nf.draw(ui.batch, dm, dmgX - nf.measure(dm).w, cy + ny, 0xbdb6a8ff, {}); }
      const lh = String(r.lastHits);
      nf.draw(ui.batch, lh, lhX - nf.measure(lh).w, cy + ny, 0xbdb6a8ff, {});
      (r.items || []).slice(0, 6).forEach((id, i) => icon(ui, id, itemsX + i * 9, cy + (fit19 ? 5 : 1), 8, `scoreboard:item:${r.hero}:${t}:${i}`));
      cy += rowH;
    }
    cy += 4;
  });
}
