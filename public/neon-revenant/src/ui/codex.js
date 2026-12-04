// ui/codex.js: the codex page of the pause menu. Lane STORY.
//
// Four tabs, each a glyph and a count: memories (Rui's embers, n/18), the reckoning (Moru's recordings and
// the years his forecast leaves), people (who you have met, one line each), notes (terminals, chalk and
// objects read). Drawn by ui/menus.js in its 320 x 170 design space at a whole scale; taps come back as hit
// codes (CODE_TAB + i, CODE_UP, CODE_DOWN). The pages are built when the codex opens (that allocates);
// drawing allocates nothing.

import { ICON } from './icons.js';
import { SPEAKERS } from './speech.js';
import { PAL } from './style.js';

export const CODE_TAB = 20, CODE_UP = 30, CODE_DOWN = 31;
const TAB_GLYPH = [ICON.EMBER, ICON.HOURGLASS, ICON.KETTLE, ICON.HEXDOT];
const TAB_RGB = [SPEAKERS.rui.rgb, SPEAKERS.moru.rgb, SPEAKERS.nona.rgb, SPEAKERS.lattice.rgb];
const ROW = 23, LIST_Y = 52, LIST_H = 88;

/**
 * Lane ITEMS2: with opts.armory the codex has a fifth tab, ARMORY; its page is drawn by ui/armory.js
 * (ui/gearview.js), which also takes UP / DOWN through cx.onArmoryKey.
 * @param {() => object[]} pagesFn game/story.js story.codex @param {{armory?:boolean}} [opts]
 */
export function createCodex(pagesFn, opts) {
  const armory = !!(opts && opts.armory);
  const nTabs = armory ? 5 : 4, TAB_STEP = armory ? 53 : 66, TAB_W = armory ? 50 : 62;
  let pages = [], tab = 0, scroll = 0;
  const yearsText = ['YEARS LEFT: 7', 'YEARS LEFT:'];
  const counts = [];
  const cx = {
    /** Lane ITEMS2: true while the ARMORY tab is up. */
    get armory() { return armory && tab === 4; },
    onArmoryKey: null,
    get tab() { return tab; },
    get scroll() { return scroll; },
    get pages() { return pages; },
    open() {
      pages = pagesFn ? pagesFn() : [];
      counts.length = 0;
      for (const p of pages) counts.push(p.of > 0 ? p.count + '/' + p.of : String(p.count));
      scroll = 0;
      if (tab >= pages.length && !(armory && tab === 4)) tab = 0;
    },
    /** Arrow keys: LEFT/RIGHT change the tab, UP/DOWN scroll. dir: 'l' | 'r' | 'u' | 'd'. */
    key(dir) {
      const n = armory ? 5 : pages.length || 1;
      // Round 10: the armory takes all four arrows; LEFT on its first item and RIGHT on its last change the tab.
      if (cx.armory && cx.onArmoryKey && cx.onArmoryKey(dir)) return;
      if (cx.armory && (dir === 'u' || dir === 'd')) return;
      if (dir === 'l') { tab = (tab + n - 1) % n; scroll = 0; }
      else if (dir === 'r') { tab = (tab + 1) % n; scroll = 0; }
      else if (dir === 'u') scroll = Math.max(0, scroll - 1);
      else if (dir === 'd') scroll = Math.min(Math.max(0, cx.entryCount() - visible()), scroll + 1);
    },
    tapCode(code) {
      if (code >= CODE_TAB && code < CODE_TAB + nTabs) { tab = code - CODE_TAB; scroll = 0; }
      else if (code === CODE_UP) cx.key('u');
      else if (code === CODE_DOWN) cx.key('d');
    },
    entryCount() { const p = pages[tab]; return p ? p.entries.length : 0; },

    /**
     * Draw inside the menus' design space. ui, font; mu: px per design unit; (ox, oy) its origin;
     * addHit(x, y, w, h, code) in design units; button(label, x, y, w, h, code, sel) the menus' button.
     */
    draw(ui, font, mu, ox, oy, addHit, button) {
      const t = (s, x, y, rgb, a) => ui.text(s, ox + x * mu, oy + y * mu, rgb, 0, mu, a);
      ui.icon(ICON.CODEX, ox + 18 * mu, oy + 14 * mu, mu, PAL.amber, 1);
      // tabs
      for (let i = 0; i < 4 && i < pages.length; i++) {
        const x = 40 + i * TAB_STEP, sel = i === tab;
        ui.rect(ox + x * mu, oy + 10 * mu, TAB_W * mu, 18 * mu, 2 * mu, sel ? TAB_RGB[i] : PAL.glassHi, sel ? 0.2 : 0.9);
        ui.frame(ox + x * mu, oy + 10 * mu, TAB_W * mu, 18 * mu, 2 * mu, mu, sel ? TAB_RGB[i] : PAL.line, 1);
        ui.icon(TAB_GLYPH[i], ox + (x + 5) * mu, oy + 14 * mu, mu, TAB_RGB[i], sel ? 1 : 0.6);
        t(counts[i] || '', x + (armory ? 15 : 18), 15, sel ? PAL.white : PAL.dim, 1);
        addHit(x, 10, TAB_W, 18, CODE_TAB + i);
      }
      if (armory) {                                          // lane ITEMS2: the fifth tab, a blade glyph
        const x = 40 + 4 * TAB_STEP, sel = tab === 4;
        ui.rect(ox + x * mu, oy + 10 * mu, TAB_W * mu, 18 * mu, 2 * mu, sel ? PAL.amber : PAL.glassHi, sel ? 0.2 : 0.9);
        ui.frame(ox + x * mu, oy + 10 * mu, TAB_W * mu, 18 * mu, 2 * mu, mu, sel ? PAL.amber : PAL.line, 1);
        ui.icon(ICON.KATANA, ox + (x + 19) * mu, oy + 13 * mu, mu, 0xffffff, sel ? 1 : 0.7);
        addHit(x, 10, TAB_W, 18, CODE_TAB + 4);
        if (sel) return;                                     // ui/armory.js draws the page
      }
      const p = pages[tab];
      let y = LIST_Y - 16;
      if (p && p.key === 'reckoning') { t(p.years >= 0 ? yearsText[0] : yearsText[1], 18, y, SPEAKERS.moru.rgb, 1); }
      ui.rect(ox + 14 * mu, oy + (LIST_Y - 5) * mu, 292 * mu, mu, 0, PAL.line, 0.8);
      if (!p || p.entries.length === 0) { t('...', 150, LIST_Y + 30, PAL.faint, 1); }
      else {
        const vis = visible();
        for (let k = 0; k < vis && scroll + k < p.entries.length; k++) {
          const e = p.entries[scroll + k], sp = SPEAKERS[e.speaker] || SPEAKERS.none, ry = LIST_Y + k * ROW;
          if (sp.icon >= 0) ui.icon(sp.icon, ox + 16 * mu, oy + ry * mu, mu, sp.rgb, 1);
          for (let j = 0; j < e.lines.length; j++) t(e.lines[j], 30, ry + j * 9, sp.rgb, 0.95);
        }
        if (p.entries.length > vis) {
          const up = scroll > 0, down = scroll + vis < p.entries.length;
          button('^', 270, 142, 18, 16, CODE_UP, false); button('v', 292, 142, 18, 16, CODE_DOWN, false);
          if (!up) ui.rect(ox + 270 * mu, oy + 142 * mu, 18 * mu, 16 * mu, 2 * mu, PAL.void, 0.6);
          if (!down) ui.rect(ox + 292 * mu, oy + 142 * mu, 18 * mu, 16 * mu, 2 * mu, PAL.void, 0.6);
        }
      }
    },
  };
  function visible() { return Math.floor(LIST_H / ROW); }
  return cx;
}
