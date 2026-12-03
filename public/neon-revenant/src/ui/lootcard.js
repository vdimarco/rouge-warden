// ui/lootcard.js: the take / compare card over a weapon or skill lying on the floor. Lane LOOT; restyled by
// lane UIBEAUTY (slimmer glass card, stat marks instead of words, clear of the touch buttons).
//
//   drawLootCard(ui, font, lo, view, touch)   in the 'hud' drawer after hud.draw(), while no menu is open
//     lo     game/loadout.js loadout: lo.state.focus is the floor item in reach (-1 = none)
//     view   the frame's view record (camX, camY: world px of the view's top left)
//     touch  true while the on-screen controls are in use: the card sits at the top centre, away from
//            the thumbs, and shows the USE glyph instead of a key
//
// The card: the item's icon in a frame of its colour, its name, three compare meters (a mark for
// damage, speed and reach, or power, energy cost and cooldown; the new item filled, the carried one
// as a white tick), the carried item it replaces, and the key that takes it. A skill when both skill
// slots are full shows both carried skills: Q (the skill 1 button) puts it in slot 1, E (USE) in slot 2.
// Draws only; makes no objects.

import { ICON } from './icons.js';
import { ITEM_INFO } from '../game/items.js';
import { PAL, brackets } from './style.js';

const RAMP_RGB = { flame: 0xff7a1a, neon_cyan: 0x35d6e8, neon_green: 0x3dff8a, neon_magenta: 0xff3fd0, neon_purple: 0x7a3cff, hud_blue: 0x2a8cff, danger_red: 0xff3340 };
const COL = { ink: 0x10151f, white: 0xffffff, key: 0xffd75a, empty: 0x1c2430, cap: 0xe6ebf2 };
const MARK_W = [ICON.I_DMG, ICON.I_SPD, ICON.I_RNG], MARK_S = [ICON.I_DMG, ICON.BOLT, ICON.I_CD];
const NAMES = {};
for (const id in ITEM_INFO) NAMES[id] = id.replace(/_/g, ' ').toUpperCase();

/** Item id held in the slot this floor item would replace ('' when it fills an empty slot). */
function replaced(S, slot, which) {
  if (slot === 'melee') return S.melee;
  if (slot === 'ranged') return S.ranged;
  if (which === 1) return S.skill1;
  if (which === 2) return S.skill2;
  return S.skill1 && S.skill2 ? S.skill2 : '';
}

/** A key cap (keyboard) or, on touch, the glyph of the button that takes it (`btnIcon`), at (x, y), 10 units square. */
function keyMark(ui, x, y, u, key, touch, btnIcon) {
  if (touch) { ui.icon(btnIcon === undefined ? ICON.USE : btnIcon, x - u, y - u, u, 0xffffff, 1); return; }
  ui.rect(x, y, 10 * u, 10 * u, 2 * u, COL.cap, 1);
  ui.text(key, x + 3 * u, y + 2 * u, COL.ink, 0, u);
}

export function drawLootCard(ui, font, lo, view, touch) {
  const S = lo.state;
  if (!ui.layer || S.focus < 0 || S.focus >= S.drops.length) return;
  const it = S.drops[S.focus], info = ITEM_INFO[it.id];
  if (!info) return;
  const u = ui.u, both = S.focusSlot === 'both';
  const rgb = RAMP_RGB[info.ramp] || COL.white;
  const w = 150 * u, h = (both ? 46 : 34) * u;
  let x, y;
  if (touch) {
    // Over the item the card would sit under the right thumb: put it at the top centre, under the HUD.
    x = ((ui.left + ui.right) >> 1) - (w >> 1);
    const B = ui.hudBlocks;
    y = ui.top + 6 * u;
    if (B && B.boss[2] > 0) y = B.boss[1] + B.boss[3] + 4 * u;
    if (B && B.banner[2] > 0) y = Math.max(y, B.banner[1] + B.banner[3] + 4 * u);   // under a biome title, not over it
    if (B && B.vitals[2] > 0 && x < B.vitals[0] + B.vitals[2] + 4 * u) y = Math.max(y, B.vitals[1] + B.vitals[3] + 4 * u);
  } else {
    x = Math.round(ui.layer.viewToBackX(it.x - view.camX) - w / 2);
    y = Math.round(ui.layer.viewToBackY(it.y - 30 - view.camY) - h);
  }
  if (x < ui.left + 4 * u) x = ui.left + 4 * u;
  if (x + w > ui.right - 4 * u) x = ui.right - 4 * u - w;
  if (y < ui.top + 4 * u) y = ui.top + 4 * u;
  ui.rect(x, y, w, h, 3 * u, PAL.glass, 0.86);
  ui.frame(x, y, w, h, 3 * u, u, PAL.line, 1);
  brackets(ui, x, y, w, h, 6 * u, u, rgb, 0.9);
  // the new item
  const ic = ICON[info.icon];
  ui.rect(x + 4 * u, y + 4 * u, 26 * u, 26 * u, 3 * u, COL.empty, 0.9);
  ui.frame(x + 4 * u, y + 4 * u, 26 * u, 26 * u, 3 * u, u, rgb, 0.7);
  const s = ui.iconW(ic) > 13 ? u : 2 * u;
  ui.icon(ic, x + 4 * u + ((26 * u - ui.iconW(ic) * s) >> 1), y + 4 * u + ((26 * u - ui.iconH(ic) * s) >> 1), s, 0xffffff, 1);
  ui.text(NAMES[it.id], x + 35 * u, y + 6 * u, COL.white, 0, u);
  // compare meters: a mark, then five ticks; the carried item as a white cap
  const cur = replaced(S, info.slot, 0), curInfo = cur ? ITEM_INFO[cur] : null;
  const marks = info.slot === 'skill' ? MARK_S : MARK_W;
  for (let b = 0; b < 3; b++) {
    const bx = x + 35 * u + b * 29 * u, by = y + 19 * u;
    const mk = marks[b];
    ui.icon(mk, bx, by + ((7 * u - ui.iconH(mk) * u) >> 1), u, PAL.dim, 1);
    const px = bx + ui.iconW(mk) * u + 3 * u, v = info.stats[b], cv = curInfo ? curInfo.stats[b] : -1;
    for (let k = 0; k < 5; k++) {
      ui.rect(px + k * 3 * u, by, 2 * u, 7 * u, 0, k < v ? rgb : COL.empty, 1);
      if (k === cv - 1) ui.rect(px + k * 3 * u, by - 2 * u, 2 * u, u, 0, COL.white, 1);
    }
  }
  // the key that takes it, and what it replaces
  const hx = x + w - 5 * u;
  if (both) {
    const y2 = y + 33 * u;
    ui.rect(x + 4 * u, y2 - 2 * u, w - 8 * u, u, 0, PAL.line, 1);
    keyMark(ui, x + 6 * u, y2, u, 'Q', touch, ICON[ITEM_INFO[S.skill1].icon]);   // FIX7: the skill 1 button shows the carried skill
    ui.icon(ICON[ITEM_INFO[S.skill1].icon], x + 20 * u, y2 - u, u, 0xffffff, 1);
    keyMark(ui, x + 44 * u, y2, u, 'E', touch);
    ui.icon(ICON[ITEM_INFO[S.skill2].icon], x + 58 * u, y2 - u, u, 0xffffff, 1);
  } else {
    keyMark(ui, hx - 10 * u, y + 4 * u, u, 'E', touch);
    if (curInfo) {
      const ci = ICON[curInfo.icon];
      ui.icon(ICON.SWAP, hx - ui.iconW(ci) * u - ui.iconW(ICON.SWAP) * u - 2 * u, y + 20 * u, u, 0xffffff, 0.7);
      ui.icon(ci, hx - ui.iconW(ci) * u, y + 17 * u, u, 0xffffff, 0.6);
    }
  }
}
