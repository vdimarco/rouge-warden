// Choose a hero (BIBLE 16 step 3), package G5; the draft by P5C (R5). Ten heroes, own faction first,
// as head cards in two rows of five (three rows of four on a portrait phone). The info panel shows the
// role, a one-line pitch and the four abilities, each with its numbers (cooldown, mana, range and
// damage, heal or shield; content/draft.js statLine) and, where there is room, its short text.
// Then the enemy bots' difficulty (Easy, Normal, Hard), the allied bots' difficulty (P4C), an optional
// ban (3v3 only: ten heroes leave no spare hero at 5v5), team size (3v3 default, D2) and READY.
// Ban: BAN turns the cards into ban cards; the next card clicked is banned (crossed out, it cannot be
// picked by either team) or, if it was banned, freed. The enemy bots answer a ban with one of their own
// on the loading card (content/draft.js matchDraft).
// Enter or a click on a card picks the hero and moves focus to READY.
// Actions: { start: { side, hero, difficulty, allies, size, bans, draftSeed } }, { back: true }.
// draftSeed: a new seed for the bots' draft each time READY is pressed, so lineups vary between matches.
// The choices live on s.params (hero, difficulty, allies, size, ban), so "Change hero" returns to them.
import { HERO_IDS, HEROES, ROLE_TEXT } from '../../content/heroes.js';
import { statLine, maxBans } from '../../content/draft.js';
import { text, icon, fit, box, FIT } from '../widgets.js';
import { abilityName, abilityLine, ROLE_NAME, DIFFICULTY, FACTIONS, styleOf, up } from '../text.js';
import { backButton, heading, btnH, isTouch, defaultFocus, wrap } from './common.js';

export function heroOrder(side) {
  const own = HERO_IDS.filter((h) => HEROES[h].faction === side);
  return [...own, ...HERO_IDS.filter((h) => HEROES[h].faction !== side)];
}
// The longest form of an ability's numbers that fits w (content/draft.js statLine levels).
function statsFit(ui, aid, w) {
  for (let level = 0; level < 3; level++) { const t = statLine(aid, level); if (ui.fonts.word.measure(up(t)).w <= w) return t; }
  return statLine(aid, 2);
}
const gridFits = (ui, H, w) => w > 40 && ['Q', 'W', 'E', 'R'].every((k) => ui.fonts.word.measure(up(statLine(H.slots[k], 2))).w <= w);
const newSeed = () => (Math.random() * 4294967296) >>> 0;

export const screen = {
  id: 'pick',
  draw(ui, L, s) {
    const p = s.params || (s.params = {});
    const side = p.side || 'emberhold';
    const order = heroOrder(side);
    if (!p.hero) p.hero = order[0];
    if (!p.difficulty) p.difficulty = 'normal';
    if (!p.allies) p.allies = 'normal';
    if (!p.size) p.size = 3;
    if (p.ban === undefined) p.ban = (p.bans && p.bans[0]) || null;
    const canBan = maxBans(p.size) > 0;
    if (!canBan) { p.ban = null; p.banMode = false; }
    if (backButton(ui, L, 'pick:back') || ui.back) { if (p.banMode) p.banMode = false; else return { back: true }; }
    const top = heading(ui, L, p.banMode ? 'Ban a hero' : 'Choose a hero', { id: 'pick:heading', color: p.banMode ? 'enemy' : 'gold' }) + 2;
    const S = L.safe, portrait = S.h > S.w, bh = btnH(L);
    defaultFocus(ui, 'pick:hero:' + order.indexOf(p.hero));
    let act = null;
    // Controls column (right) or rows (portrait bottom).
    // compact (phones under 190 UI px wide, or under 200 tall): the bot tiers are one cycling button each
    // ('pick:diff', 'pick:allies'), with no label rows, so the ten cards and the info keep their room.
    const compact = S.w < 190 || S.h < 190;
    // R6 P6F: sixteen heroes. On a phone the tier rows keep their buttons but lose the label rows,
    // so the cards and the info panel (with every ability's numbers) fit.
    const tight = isTouch(L) && !compact;
    // Wide enough for NORMAL inside its button frame (it overran its frame at 1280x720).
    const diffW = Math.max(...DIFFICULTY.map((d) => ui.fonts.word.measure(up(d)).w)) + 8;
    const cycW = ui.fonts.word.measure('ALLIES NORMAL').w + 12;
    // tight: the row's name sits left of its three tier buttons ('FOES', 'ALLIES') instead of above them
    const labW = tight ? Math.max(ui.fonts.word.measure('FOES').w, ui.fonts.word.measure('ALLIES').w) + 6 : 0;
    const ctlW = portrait ? S.w - 8 : compact ? Math.max(cycW, ui.fonts.word.measure('3V3').w * 2 + ui.fonts.word.measure('READY').w + 36) : Math.max(Math.min(132, Math.floor(S.w * 0.32)), 3 * diffW + 4 + labW);
    const dw = Math.floor((ctlW - 4 - labW) / 3);
    const labelH = compact || tight ? 0 : 10, rowH = bh + (compact ? 3 : tight ? 2 : 4) + labelH; // a (labelled) row of buttons
    const ctlH = 3 * rowH + bh; // enemy row, allied row, ban row, then size and READY share one row
    // Cards: two rows of five, or rows of four on a portrait phone (names need about 42 px). Cards too
    // narrow for a name show the head only; the info panel names the hero.
    let nameW = 0;
    for (const h of order) nameW = Math.max(nameW, ui.fonts.word.measure(up(HEROES[h].name.split(' ')[0])).w);
    // NAME_PAD: the card frame and one clear px each side, so a name never sits on the frame (R5 P5C fix:
    // BRANNOC ran over its frame at 390x844 with 4 columns). A portrait phone takes the most columns whose
    // cards fit the longest name: 5, 4, else 3.
    const NAME_PAD = 8;
    // The most columns from a list whose cards keep the longest name (R6 P6F: sixteen heroes).
    const fitCols = (w, list) => list.find((n) => Math.min(64, Math.floor((w - 4 - (n - 1) * 2) / n)) - NAME_PAD >= nameW);
    // big heads only where the info panel keeps room for the four abilities
    const big = !portrait && S.h >= 200;
    // A short landscape screen (a phone on its side): the controls go beside the cards, from the top.
    // Cards across the whole width (R6 P6F): up to 8 a row on a phone on its side, so they take two rows.
    const wideCols = !portrait && tight ? Math.max(5, fitCols(S.w, [8, 7, 6]) || 5) : 5;
    // a phone on its side: the name row is the compact one (15 px), so two rows of cards and the controls fit
    const nameRow = compact || (tight && !portrait) ? 15 : 18;
    const beside = !portrait && (compact || top + Math.ceil(order.length / wideCols) * ((big ? 32 : 16) + nameRow + 3) + 2 + ctlH > S.y + S.h - 4);
    const areaW = beside ? S.w - ctlW - 8 : S.w, areaX = S.x;
    // A small portrait phone (heads only): as many 22 px cards a row as fit, so the info panel keeps the numbers.
    const cols = portrait && !compact ? (fitCols(S.w, [5, 4]) || 3) : portrait ? Math.max(5, Math.floor((S.w - 5) / 25))
      : beside ? (fitCols(areaW, [8, 7, 6]) || 5) : wideCols;
    const rows = Math.ceil(order.length / cols);
    let gap = 3, cw = Math.min(64, Math.floor((areaW - 8 - (cols - 1) * gap) / cols));
    if (cw - NAME_PAD < nameW) { gap = 2; cw = Math.min(64, Math.floor((areaW - 4 - (cols - 1) * gap) / cols)); }
    const names = cw - NAME_PAD >= nameW;
    const nameRoom = cw - NAME_PAD;
    const ch = (big ? 32 : 16) + (names ? nameRow : 8);
    const gx = areaX + Math.floor((areaW - (cols * cw + (cols - 1) * gap)) / 2);
    order.forEach((h, i) => {
      const x = gx + (i % cols) * (cw + gap), y = top + Math.floor(i / cols) * (ch + gap);
      const id = 'pick:hero:' + i, H = HEROES[h], banned = p.ban === h;
      if (ui.button(id, x, y, cw, ch, null, { style: styleOf(H.faction) })) {
        if (p.banMode) { p.ban = banned ? null : h; p.banMode = false; if (p.ban === p.hero) p.hero = order.find((o) => o !== p.ban); ui.setFocus('pick:ban'); }
        else if (!banned) { p.hero = h; ui.setFocus('pick:ready'); }
      }
      const on = p.hero === h;
      ui.panel(x, y, cw, ch, { style: styleOf(H.faction), strip: on, focus: ui.focus === id });
      const is = big ? 32 : 16;
      icon(ui, (big ? 'portrait:' : 'head:') + h, x + Math.floor((cw - is) / 2), y + 4, is, 'pick:head:' + h, banned); // one art px per UI px
      if (names) text(ui, fit(ui, H.name.split(' ')[0], nameRoom), x + Math.floor(cw / 2), y + ch - (nameRow === 15 ? 10 : 11), { align: 'center', color: banned ? 'enemy' : on ? 'gold' : 'dim', id: 'pick:name:' + h });
      if (banned) {
        // a red cross over the head: two stepped diagonals, 2 px thick
        const cx = x + Math.floor(cw / 2), cy = y + 4 + Math.floor(is / 2), r = Math.floor(is / 2);
        for (let k = -r; k < r; k++) { ui.rect(cx + k, cy + k, 2, 2, 'enemy'); ui.rect(cx + k, cy - k - 1, 2, 2, 'enemy'); }
        box(ui, x - 1, y - 1, cw + 2, ch + 2, 'enemy');
      } else if (on) box(ui, x - 1, y - 1, cw + 2, ch + 2, 'gold');
      else if (p.banMode) box(ui, x, y, cw, ch, 'enemy');
    });
    const cardsBottom = top + rows * (ch + gap);
    const H = HEROES[p.hero];
    const cx = portrait ? S.x + 4 : S.x + S.w - 4 - ctlW;
    const cy = portrait ? S.y + S.h - 4 - ctlH : beside ? top : cardsBottom + 2;
    const label = (words, x, y, id) => text(ui, fit(ui, words, ctlW), x, y, { color: 'dim', id });
    const next = (d) => DIFFICULTY[(DIFFICULTY.indexOf(d) + 1) % DIFFICULTY.length];
    if (compact) {
      if (ui.button('pick:diff', cx, cy, ctlW, bh, 'ENEMY ' + up(p.difficulty), { color: 'gold' })) p.difficulty = next(p.difficulty);
      if (ui.button('pick:allies', cx, cy + rowH, ctlW, bh, 'ALLIES ' + up(p.allies), { color: 'gold' })) p.allies = next(p.allies);
    } else {
      const ty = (bh - 7) >> 1, bx = cx + labW;
      if (tight) { ui.rect(cx, cy, labW - 2, bh, 'ink'); label('Foes', cx + 1, cy + ty, 'pick:bots'); } else label('Enemy bots', cx, cy, 'pick:bots');
      DIFFICULTY.forEach((d, i) => {
        const id = 'pick:diff:' + d, on = p.difficulty === d;
        if (ui.button(id, bx + i * (dw + 2), cy + labelH, dw, bh, up(d), { color: on ? 'gold' : 'dim' })) p.difficulty = d;
        if (on) box(ui, bx + i * (dw + 2), cy + labelH, dw, bh, 'gold');
      });
      // P4C: the allied bots' tier (they used to be fixed at Normal)
      if (tight) { ui.rect(cx, cy + rowH, labW - 2, bh, 'ink'); label('Allies', cx + 1, cy + rowH + ty, 'pick:allies'); } else label('Allied bots', cx, cy + rowH, 'pick:allies');
      DIFFICULTY.forEach((d, i) => {
        const id = 'pick:allies:' + d, on = p.allies === d;
        if (ui.button(id, bx + i * (dw + 2), cy + rowH + labelH, dw, bh, up(d), { color: on ? 'gold' : 'dim' })) p.allies = d;
        if (on) box(ui, bx + i * (dw + 2), cy + rowH + labelH, dw, bh, 'gold');
      });
    }
    // P5C: the optional ban (3v3). The button names the banned hero, or asks for one in ban mode.
    const by = cy + 2 * rowH;
    if (!compact && !tight) label(canBan ? 'Ban (enemy bans one too)' : 'No bans at 5v5', cx, by, 'pick:banlabel');
    const banName = p.ban ? HEROES[p.ban].name.split(' ')[0] : null;
    const short = compact || tight;
    const banWords = p.banMode ? 'Pick one' : !canBan ? (short ? 'No ban 5v5' : 'Ban a hero') : banName ? (short ? 'Ban ' + banName : banName) : 'Ban a hero';
    if (ui.button('pick:ban', cx, by + labelH, ctlW, bh, fit(ui, banWords, ctlW - 8), { color: p.banMode || p.ban ? 'enemy' : 'dim', disabled: !canBan })) p.banMode = !p.banMode;
    if (p.banMode) box(ui, cx, by + labelH, ctlW, bh, 'enemy');
    // Team size left of READY on the last row.
    const ry = by + rowH;
    const sw = Math.max(ui.fonts.word.measure('5V5').w + 8, Math.floor((ctlW - 4) / 4));
    [3, 5].forEach((n, i) => {
      const id = 'pick:size:' + n, on = p.size === n;
      if (ui.button(id, cx + i * (sw + 2), ry, sw, bh, `${n}V${n}`, { color: on ? 'gold' : 'dim' })) { p.size = n; p.banMode = false; }
      if (on) box(ui, cx + i * (sw + 2), ry, sw, bh, 'gold');
    });
    const rx = cx + 2 * (sw + 2);
    if (ui.button('pick:ready', rx, ry, cx + ctlW - rx, bh, 'READY', { style: styleOf(side) }) && !p.banMode) {
      act = { start: { side, hero: p.hero, difficulty: p.difficulty, allies: p.allies, size: p.size, bans: p.ban && canBan ? [p.ban] : [], draftSeed: newSeed() } };
    }
    // Info panel
    const ix = S.x + 4, iy = cardsBottom + 2;
    const iw = portrait ? S.w - 8 : cx - 4 - ix, ih = (portrait ? cy - 4 : S.y + S.h - 4) - iy;
    if (ih > 24) {
      ui.panel(ix, iy, iw, ih, { style: styleOf(H.faction), id: 'pick:info' });
      let y = iy + 6;
      const tag = `${ROLE_NAME[H.role] || ROLE_TEXT[H.role] || H.role} - ${H.difficulty || 'normal'}`;
      // R6 P6F: a short panel (a phone on its side) puts the name and the role on one line, so the four
      // abilities' number lines fit under it.
      if (y + 19 + 2 + 4 * 10 > iy + ih - 3) { // one header line saves 10 px
        const rw = ui.fonts.word.measure(up(tag)).w;
        text(ui, fit(ui, H.name + ' ' + (H.title || ''), iw - 12 - rw - 6), ix + 6, y, { color: 'gold', id: 'pick:info:name' });
        text(ui, tag, ix + iw - 6 - rw, y, { color: FACTIONS[H.faction].color, id: 'pick:info:role' });
        y += 9;
      } else {
        text(ui, fit(ui, H.name + ' ' + (H.title || ''), iw - 12), ix + 6, y, { color: 'gold', id: 'pick:info:name' });
        y += 9;
        text(ui, fit(ui, tag, iw - 12), ix + 6, y, { color: FACTIONS[H.faction].color, id: 'pick:info:role' });
        y += 10;
      }
      // The whole pitch, then the four abilities: name, numbers and short text in 28 px rows where there
      // is room, name and numbers in 20 px rows, else one row of icons with the slot keys.
      let lines = wrap(ui, H.pitch || '', iw - 12);
      const bottom = iy + ih - 3;
      const tw = iw - 34;
      const rowFull = 28, rowNum = 19, rowLine = 10;
      const pick = (n) => (y + n * 9 + 2 + 4 * rowFull <= bottom && tw >= 90 ? 'full'
        : y + n * 9 + 2 + 4 * rowNum <= bottom && tw >= 90 ? 'numbers'
          : y + n * 9 + 2 + 2 * rowNum <= bottom && gridFits(ui, H, Math.floor((iw - 12) / 2) - 24) ? 'grid'
            // R5 P5C fix: one text line of numbers per ability (a phone on its side, a narrow portrait
            // panel), under a row of icons where there is room. Before, these fell back to icons only.
            : y + n * 9 + 2 + 20 + 4 * rowLine <= bottom ? 'iconLines'
              : y + n * 9 + 2 + 4 * rowLine <= bottom ? 'lines'
                : y + n * 9 + 2 + 18 <= bottom ? 'icons' : 'none');
      let mode = pick(lines.length);
      // R6 P6F: the four abilities' numbers come before the pitch; drop pitch lines until they fit.
      while (lines.length && (mode === 'icons' || mode === 'none')) { lines = lines.slice(0, -1); mode = pick(lines.length); }
      for (const l of lines) {
        if (y + 7 > bottom) { FIT.cuts++; break; }
        text(ui, l, ix + 6, y, { color: 'dim', id: 'pick:info:pitch:' + y }); y += 9;
      }
      y += 2;
      if (mode === 'full' || mode === 'numbers') {
        for (const key of ['Q', 'W', 'E', 'R']) {
          const aid = H.slots[key];
          ui.rect(ix + 5, y, 18, 18, 'ink');
          icon(ui, aid, ix + 6, y + 1, 16, 'pick:ab:' + key);
          text(ui, fit(ui, key + ' ' + abilityName(aid), tw), ix + 27, y + 1, { id: 'pick:ab:name:' + key });
          text(ui, fit(ui, statsFit(ui, aid, tw), tw), ix + 27, y + 10, { color: 'gold', id: 'pick:ab:stats:' + key });
          if (mode === 'full') text(ui, fit(ui, abilityLine(aid), tw), ix + 27, y + 19, { color: 'dim', id: 'pick:ab:line:' + key });
          y += mode === 'full' ? rowFull : rowNum;
        }
        // Base numbers and the trait, where the panel has room for them.
        const st = H.kind.stats;
        const base = `HP ${st.hpMax}  Mana ${st.manaMax}  Armor ${st.armor}  Attack ${st.damage} every ${st.atkInterval}s  Range ${st.range}  Move ${st.speed}`;
        if (y + 2 + 9 <= bottom && ui.fonts.word.measure(up(base)).w <= iw - 12) { y += 2; text(ui, base, ix + 6, y, { color: 'text', id: 'pick:info:base' }); y += 10; }
        if (H.trait && abilityName(H.trait) !== H.trait && y + 9 <= bottom) {
          const long = 'Trait: ' + abilityName(H.trait) + (abilityLine(H.trait) ? ' - ' + abilityLine(H.trait) : '');
          const words = ui.fonts.word.measure(up(long)).w <= iw - 12 ? long : 'Trait: ' + abilityName(H.trait);
          if (ui.fonts.word.measure(up(words)).w <= iw - 12) text(ui, words, ix + 6, y, { color: 'dim', id: 'pick:info:trait' });
        }
      } else if (mode === 'grid') {
        // two abilities a row (a phone on its side): icon, name and the shortest numbers
        const colW = Math.floor((iw - 12) / 2), gw = colW - 24;
        ['Q', 'W', 'E', 'R'].forEach((key, i) => {
          const aid = H.slots[key], ax = ix + 5 + (i % 2) * colW, ay = y + Math.floor(i / 2) * rowNum;
          ui.rect(ax, ay, 18, 18, 'ink');
          icon(ui, aid, ax + 1, ay + 1, 16, 'pick:ab:' + key);
          text(ui, fit(ui, key + ' ' + abilityName(aid), gw), ax + 22, ay + 1, { id: 'pick:ab:name:' + key });
          text(ui, statsFit(ui, aid, gw), ax + 22, ay + 10, { color: 'gold', id: 'pick:ab:stats:' + key });
        });
      } else if (mode === 'icons' || mode === 'iconLines' || mode === 'lines') {
        if (mode !== 'lines') {
          ['Q', 'W', 'E', 'R'].forEach((key, i) => {
            const ax = ix + 5 + i * 30;
            ui.rect(ax, y, 18, 18, 'ink');
            icon(ui, H.slots[key], ax + 1, y + 1, 16, 'pick:ab:' + key);
            text(ui, key, ax + 21, y + 6, { id: 'pick:ab:key:' + key });
          });
          y += 20;
        }
        if (mode !== 'icons') {
          const kw = ui.fonts.word.measure('Q ').w, lw = iw - 12 - kw;
          for (const key of ['Q', 'W', 'E', 'R']) {
            text(ui, key, ix + 6, y, { id: 'pick:ab:line:key:' + key });
            text(ui, fit(ui, statsFit(ui, H.slots[key], lw), lw), ix + 6 + kw, y, { color: 'gold', id: 'pick:ab:stats:' + key });
            y += rowLine;
          }
        }
      } else FIT.cuts++;
    }
    return act;
  },
};
export { isTouch };
