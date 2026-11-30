// Gloam Downs: one icon for every item (gloam-downs-walk-icons design.md "Icons"). Each is a <symbol> in one SVG sprite that mountIcons
// puts in the page once; every place that shows an item draws it with icon(kind, id), a small <svg><use></svg>. The look is the touch
// buttons' ink and lamp: bold, simple silhouettes on a 24 unit grid, a dark ink outline 1.6 units wide (no line under 1.2 units, so
// nothing turns to a hairline at 20 px), the item's colour family as its main fill (currentColor: Flame ember, Ward green, Gloam
// purple, or the kind's own amber), and a few fixed materials (steel, wood, wax, brass, fire). Each kind has its shape language:
//   blades by their silhouette (blade-looks.js), off-hands by what they are, abilities by their effect, drawn bare;
//   a pane is a lead-framed glass in its colour with its gift drawn in light; a wick has a small candle in its corner; a ware a small
//   up mark; an unlock a small open lock; a key is a key with its move in the bow; a relic a brass medallion; a trait a plum rune
//   diamond; an Ember level a coal with a flame that grows; the tiers one, two and three flames; and the run's things (glim, wisps,
//   flasks, caches, patterns) their own objects.
// No DOM at load, so the Node checks read SYMBOLS; mountIcons needs a document. run.js and relics.js are read only inside toastIcon.
import { BLADES, OFFHANDS } from './gear.js';
import { ABILITIES, PANES, LAMP_KEYS, COLOURS } from './growth.js';
import { WICKS, UNLOCKS } from './run.js';
import { RELICS } from './relics.js';

const INK = '#17110c', STEEL = '#dcd6c8', IRON = '#8d8a9c', WOOD = '#8a5a34', BRASS = '#e8c35a', FIRE = '#ffad42', FIRE2 = '#ff6a1a',
  LIGHT = '#fff3d0', WAX = '#efe2c2', DARK = '#2b2026', LEAD = '#3a2c24', C = 'currentColor';
// the line widths in use, in grid units at the icon's own size (the Node check reads the thinnest)
export const ICON_STATS = { minLine: Infinity };
let K = 1; // the scale of the motif being drawn (a motif in a frame is drawn smaller; its lines keep their width on the icon)
const W = w => { const v = w / K; ICON_STATS.minLine = Math.min(ICON_STATS.minLine, w); return +v.toFixed(3); };
// a shape with the ink outline; a shape with no outline; an ink line; a line cased in ink (a cord, a haft, a ray)
const P = (d, fill = C) => `<path d="${d}" fill="${fill}"/>`;
const F = (d, fill) => `<path d="${d}" fill="${fill}" stroke="none"/>`;
const L = (d, w = 1.6, col = INK) => `<path d="${d}" fill="none" stroke="${col}" stroke-width="${W(w)}"/>`;
const CL = (d, col = C, w = 2.2) => `<path d="${d}" fill="none" stroke="${INK}" stroke-width="${W(w + 1.8)}"/><path d="${d}" fill="none" stroke="${col}" stroke-width="${W(w)}"/>`;
const O = (cx, cy, r, fill = C) => `<circle cx="${cx}" cy="${cy}" r="${r}" fill="${fill}"/>`;
const E = (cx, cy, rx, ry, fill = C, rot = 0) => `<ellipse cx="${cx}" cy="${cy}" rx="${rx}" ry="${ry}" fill="${fill}"${rot ? ` transform="rotate(${rot} ${cx} ${cy})"` : ''}/>`;
// a motif drawn at scale s with its top left at (x, y); its lines keep the icon's widths
function at(x, y, s, motif) {
  const was = K;
  K = was * s;
  const body = motif();
  K = was;
  return `<g transform="translate(${x} ${y}) scale(${s})" stroke-width="${W(1.6)}">${body}</g>`;
}
const flip = body => `<g transform="matrix(-1 0 0 1 24 0)">${body}</g>`;

/* ---------------- the motifs: each a thunk drawn in a 24 unit box ---------------- */
const M = {
  flame: (fill = FIRE) => P('M12 2.2c1.4 3.8 6.6 6 6.6 11.6a6.6 6.6 0 0 1-13.2 0c0-3.4 2.1-5.2 3-7.6 1.1 1.9 1.5 3.1 2.2 4C11.5 7.6 12.9 5.2 12 2.2Z', fill) + F('M12 12.2c.8 1.6 2.9 2.6 2.9 4.7a2.9 2.9 0 0 1-5.8 0c0-1.7 1.9-2.7 2.9-4.7Z', LIGHT),
  heart: (fill = '#ff6a5a') => P('M12 20.5 4.2 12.8C1.6 10.2 2.6 5 6.8 5c2.2 0 3.6 1.4 5.2 3.2C13.6 6.4 15 5 17.2 5c4.2 0 5.2 5.2 2.6 7.8Z', fill) + L('M6.2 9c.4-1.2 1.4-1.8 2.6-1.6', 1.4, LIGHT),
  drop: (fill = C) => P('M12 2.5c2.6 4.4 6.6 8 6.6 12.2a6.6 6.6 0 0 1-13.2 0C5.4 10.5 9.4 6.9 12 2.5Z', fill) + L('M8.8 14.6a3.2 3.2 0 0 0 2 3', 1.4, LIGHT),
  star: (fill = LIGHT) => P('M12 1.8 14.2 9.8 22.2 12 14.2 14.2 12 22.2 9.8 14.2 1.8 12 9.8 9.8Z', fill),
  bolt: (fill = LIGHT) => P('M14.2 1.8 5 13.4h6l-1.6 8.8 9.4-12.2h-6.2Z', fill),
  cloud: (fill = C) => P('M6.8 19.4a4.4 4.4 0 0 1-.6-8.8 5.8 5.8 0 0 1 11.2-1.4 4.6 4.6 0 0 1 .4 10.2Z', fill) + L('M8.6 12.4a3 3 0 0 1 3-2.2', 1.4, LIGHT),
  eye: (fill = LIGHT) => P('M1.8 12C4.4 7.2 8 5.2 12 5.2s7.6 2 10.2 6.8C19.6 16.8 16 18.8 12 18.8S4.4 16.8 1.8 12Z', fill) + O(12, 12, 3.8, C) + F('M10.4 10.6a1.4 1.4 0 1 0 0 .1Z', INK),
  shut: () => L('M2.5 10.5C5.5 15 9 16.6 12 16.6s6.5-1.6 9.5-6.1', 2.2) + L('M6 14.6 4.4 17.4M12 16.8v3.2M18 14.6l1.6 2.8', 1.8),
  moth: (fill = C) => P('M12 6.5 4.2 3C1.8 4.6 2.4 9.6 6.6 11 3 12.8 3.6 18 7.4 18.4L12 13.8Z', fill) + P('M12 6.5 19.8 3c2.4 1.6 1.8 6.6-2.4 8 3.6 1.8 3 7-0.8 7.4L12 13.8Z', fill) + P('M10.6 6a1.4 1.4 0 0 1 2.8 0v11.8a1.4 1.4 0 0 1-2.8 0Z', DARK) + L('M11 5.2 9.2 2.4M13 5.2l1.8-2.8', 1.4),
  bell: (fill = STEEL) => P('M12 2.8c-3.4 0-5.2 2.8-5.2 6.6v3.8L4.6 16.6h14.8l-2.2-3.4V9.4c0-3.8-1.8-6.6-5.2-6.6Z', fill) + O(12, 19, 2.2, BRASS) + L('M8.8 8.8c.2-1.8 1-2.8 2.2-3.2', 1.4, LIGHT),
  shield: (fill = C) => P('M12 2.2 20.2 5.2V11c0 5.2-3.4 9-8.2 10.8C7.2 20 3.8 16.2 3.8 11V5.2Z', fill) + L('M7.4 7.2V11c0 2.2.8 4 2 5.4', 1.5, LIGHT),
  halfShield: () => P('M12 2.2 20.2 5.2V11c0 5.2-3.4 9-8.2 10.8C7.2 20 3.8 16.2 3.8 11V5.2Z', DARK) + P('M12 2.2V21.8C7.2 20 3.8 16.2 3.8 11V5.2Z', LIGHT),
  dome: (fill = C) => P('M2.6 19.4a9.4 9.4 0 0 1 18.8 0Z', fill) + L('M6.2 15.4a6 6 0 0 1 4-4.4', 1.5, LIGHT) + L('M1.8 19.6h20.4', 2),
  blade: (fill = STEEL) => P('M4.6 15.6 16.4 3.8l4.4-.6-.6 4.4L8.4 19.4Z', fill) + CL('M7 17 2.8 21.2', C, 2.4) + L('M3.6 13.6l6.8 6.8', 2.4),
  arrowUp: (fill = LIGHT) => P('M12 2.4 20.2 11h-5v10.6H8.8V11h-5Z', fill),
  arrowDown: (fill = LIGHT) => P('M12 18.6 20.2 10h-5V2.4H8.8V10h-5Z', fill) + L('M3 21.6h18', 2),
  chevrons: (fill = LIGHT) => P('M2.8 5.2h5.4l6.8 6.8-6.8 6.8H2.8L9.6 12Z', fill) + P('M11 5.2h5.4l6.8 6.8-6.8 6.8H11l6.8-6.8Z', fill),
  roll: (fill = LIGHT) => CL('M18.6 13.4a7 7 0 1 1-2.2-6.6', fill, 2.6) + P('M19.6 2.6v7h-7Z', fill),
  target: () => O(12, 12, 9.6, LIGHT) + O(12, 12, 6, C) + O(12, 12, 2.6, LIGHT),
  coal: (fill = '#4a3430') => P('M3 17.2 5.4 9.8l6-3.4 6.8 2.2 3 7.4-3.6 4.6H6.8Z', fill) + L('M8.4 11.6l2.4 3-1.2 3.2M14.6 10.2l-.6 3.6 2.8 2.4', 1.4, FIRE2),
  glim: (fill = '#ffd77a') => P('M12 1.8 19.4 9.2 12 22.2 4.6 9.2Z', fill) + F('M12 1.8 15 9.2H9Z', LIGHT) + L('M4.6 9.2h14.8', 1.4),
  shard: (fill = LIGHT) => P('M4 20.6 9.6 2.4l3.2 10.4Z', fill) + P('M12.4 21.4l2.4-13 6.4 6.8Z', fill),
  crack: () => L('M12.6 2.2 9.4 8.6l4.4 3-4.6 5 2 5.2', 2.4) + L('M13.8 11.6l5 1.6M9.4 8.6l-5-1.2', 1.8),
  burst: (fill = FIRE) => P('M12 1.6l2.2 5.6 5.4-2.6-2 5.6 5.8 1.8-5.8 1.8 2 5.6-5.4-2.6-2.2 5.6-2.2-5.6-5.4 2.6 2-5.6L.6 12l5.8-1.8-2-5.6 5.4 2.6Z', fill) + O(12, 12, 3.2, LIGHT),
  flask: (fill = '#ff6a5a') => P('M9 2.6h6v5.2l4.6 8.4a3.6 3.6 0 0 1-3.2 5.4H7.6a3.6 3.6 0 0 1-3.2-5.4L9 7.8Z', LIGHT) + F('M6.4 13.6h11.2l2 3.6a2.4 2.4 0 0 1-2.2 3.4H6.6a2.4 2.4 0 0 1-2.2-3.4Z', fill) + L('M9 2.6h6v5.2l4.6 8.4a3.6 3.6 0 0 1-3.2 5.4H7.6a3.6 3.6 0 0 1-3.2-5.4L9 7.8Z') + P('M8.2 1.4h7.6v2.6H8.2Z', WOOD),
  hook: (fill = STEEL) => CL('M8.2 2.6v9.8a5 5 0 0 0 10 0V10', fill, 3) + P('M15.4 10.6 18.2 6.4 21 10.6Z', fill),
  wind: (fill = LIGHT) => CL('M2.6 8.4h11.6a3 3 0 1 0-3-3', fill, 2.4) + CL('M2.6 13.4h15.6a3.2 3.2 0 1 1-3.2 3.2', fill, 2.4) + CL('M4.6 18.4h6', fill, 2.4),
  ring: (fill = FIRE) => `<circle cx="12" cy="13" r="7.6" fill="none" stroke="${INK}" stroke-width="${W(5.2)}"/><circle cx="12" cy="13" r="7.6" fill="none" stroke="${fill}" stroke-width="${W(3.4)}"/>` + F('M12 1.6c.8 2 3 3 3 5.2a3 3 0 0 1-6 0c0-2.2 2.2-3.2 3-5.2Z', FIRE2),
  thorn: (fill = C) => P('M2.6 19.4C8 18 12.6 14.8 15.6 9.4L21.6 2.4 19 10.6l3 1.4-5.2 2.4c-3.4 4.6-8.2 6.8-14.2 7.2Z', fill) + P('M9.8 16.6 8.2 10.6l4.4 3.4Z', fill),
  crow: (fill = C) => CL('M12 21V9.4M12 9.4 5 3.2M12 9.4V2.4M12 9.4l7-6.2', fill, 2.6) + L('M8.6 21h6.8', 2.2),
  dash: (fill = C) => P('M10 5.6h6.4l6 6.4-6 6.4H10l6-6.4Z', fill) + L('M2 8.4h5M1.4 12h5.6M2 15.6h5', 2.2),
  sack: (fill = '#b9875a') => P('M8.4 7.6C4.4 9.8 3 13.6 3.8 17.2 4.6 20.4 8 21.6 12 21.6s7.4-1.2 8.2-4.4c.8-3.6-.6-7.4-4.6-9.6Z', fill) + P('M8.4 7.6 7 3.2c3.4 1 6.6 1 10 0l-1.4 4.4Z', fill) + L('M8.2 7.8h7.6', 2) + F('M12 11.6 14.6 15 12 18.4 9.4 15Z', '#ffd77a'),
  weight: () => P('M5.6 9h12.8l2.4 11.8H3.2Z', IRON) + CL('M8.4 9a3.6 3.6 0 0 1 7.2 0', IRON, 2.4) + L('M7.6 15.2h8.8', 1.6, LIGHT),
  feather: (fill = LIGHT) => P('M20.8 2.6C12.4 3.6 6 9.6 5.4 18.2l2.6-.4c7.6-1 12-6.4 12.8-15.2Z', fill) + L('M3 21.4 13.8 10.6', 1.8),
  wide: (fill = LIGHT) => P('M1.6 12 7.4 6.2v3.6h9.2V6.2l5.8 5.8-5.8 5.8v-3.6H7.4v3.6Z', fill),
  sun: () => O(12, 12, 4.6, LIGHT) + L('M12 2.2v3M12 18.8v3M2.2 12h3M18.8 12h3M5 5l2.2 2.2M16.8 16.8 19 19M19 5l-2.2 2.2M7.2 16.8 5 19', 2.2),
  plus: (fill = LIGHT) => P('M9.4 3h5.2v6.4H21v5.2h-6.4V21H9.4v-6.4H3V9.4h6.4Z', fill),
  bomb: (fill = C) => O(10.6, 14.2, 7.4, fill) + L('M5.4 11.2h10.4', 2.4, LIGHT) + CL('M15.4 8.8 17.6 5.6', WOOD, 1.6) + P('M19.8 1.2l.8 2.4 2.4.8-2.4.8-.8 2.4-.8-2.4-2.4-.8 2.4-.8Z', FIRE),
  lantern: (glass = LIGHT, fill = C) => P('M7 7.6h10l1.4 11H5.6Z', glass) + P('M5.6 18.6h12.8v2.8H5.6Z', fill) + P('M8.4 3.6h7.2L17 7.6H7Z', fill) + CL('M10 3.6a2 2 0 0 1 4 0', fill, 1.4) + F('M12 10.4c.8 1.4 2 2.2 2 3.8a2 2 0 0 1-4 0c0-1.6 1.2-2.4 2-3.8Z', FIRE2),
  shelf: () => P('M2.4 15.4h19.2v2.8H2.4Z', WOOD) + CL('M5 18.2 6 21.6M19 18.2l-1 3.4', WOOD, 1.8) + P('M9.6 7.4h4.8v8H9.6Z', WAX) + F('M12 2c1 1.4 2.2 2.2 2.2 3.6a2.2 2.2 0 0 1-4.4 0C9.8 4.2 11 3.4 12 2Z', FIRE),
  crate: () => P('M3 6.4h18v14.4H3Z', WOOD) + L('M3 11.2h18M3 16h18M3 6.4l18 14.4', 1.6) + P('M8.4 2.6h7.2l-1.2 3.8H9.6Z', WAX),
  rack: () => P('M2.4 18.2h19.2v3H2.4Z', WOOD) + P('M5.2 3l2 3v12.2H3.2V6Z', STEEL) + P('M12 2.4l2 3.2v12.6h-4V5.6Z', STEEL) + P('M18.8 3l2 3v12.2h-4V6Z', STEEL),
  cloak: (fill = C) => P('M12 2.4c-2 0-3.4 1.2-3.6 3.2L3.6 21.4h16.8L15.6 5.6C15.4 3.6 14 2.4 12 2.4Z', fill) + P('M9.2 8.4c.8 1.8 4.8 1.8 5.6 0L14.4 6c-.8 1-4 1-4.8 0Z', DARK) + L('M12 10.4v10.8', 1.4, LIGHT),
  cup: (fill = C) => P('M4.6 3.4h14.8c0 5.6-2.6 9.4-7.4 9.4S4.6 9 4.6 3.4Z', fill) + CL('M12 12.8v6', BRASS, 2.2) + P('M6.8 19h10.4v2.6H6.8Z', BRASS) + F('M6.4 5.2h11.2c-.4 2.6-1.6 4.2-3.2 5H9.6c-1.6-.8-2.8-2.4-3.2-5Z', '#ff6a5a'),
  belt: (fill = C) => P('M1.6 8.6h20.8v6.8H1.6Z', fill) + P('M8.2 6h7.6v12H8.2Z', BRASS) + P('M10.6 8.6h2.8v6.8h-2.8Z', DARK) + L('M17.8 12h2.6', 1.6, LIGHT),
  whet: () => P('M2.4 14.8 13.6 5.4l8 4.6L10.8 19.8Z', '#8e8a84') + L('M6.4 14.6 14 8', 1.4, LIGHT) + P('M19.4 15.4l.8 2.4 2.4.8-2.4.8-.8 2.4-.8-2.4-2.4-.8 2.4-.8Z', FIRE) + P('M15.6 1.4l.6 1.8 1.8.6-1.8.6-.6 1.8-.6-1.8L13.2 3.8l1.8-.6Z', FIRE),
  horn: (fill = C) => P('M3 17.4c4-1 7.6-4.2 9.8-8.8L20.4 3l-1 9.4c-3.6 4.4-8.6 7.4-15.2 8Z', '#e2c48a') + L('M8.6 15.4l2.4 2.6M12.4 12l2.6 2.6M15.6 8.4l2.4 2.4', 1.5) + F('M19.6 1.6c.8 1.2 2 1.8 2 3.2a2 2 0 0 1-4 0c0-1.4 1.2-2 2-3.2Z', fill),
  window: () => P('M3.4 3.4h17.2v17.2H3.4Z', LEAD) + P('M5.6 5.6h5.4v5.4H5.6Z', '#ff9a4a') + P('M13 5.6h5.4v5.4H13Z', '#8fd6a0') + P('M5.6 13h5.4v5.4H5.6Z', '#a99cff') + P('M13 13h5.4v5.4H13Z', LIGHT),
  pouch: (fill = '#7a6a66') => P('M5.2 7.4h13.6l1.4 10.2a3.4 3.4 0 0 1-3.4 3.8H7.2a3.4 3.4 0 0 1-3.4-3.8Z', fill) + P('M4.4 4h15.2v4.2H4.4Z', DARK) + O(12, 14.2, 2.6, '#c9c2ae') + L('M9.4 18.6h5.2', 1.4, '#c9c2ae'),
  padlock: () => P('M4.6 11h14.8v10.6H4.6Z', BRASS) + CL('M8 11V7.4a4 4 0 0 1 8-.4', IRON, 2.4) + P('M10.8 14.4h2.4v4h-2.4Z', DARK)
};

/* ---------------- the kinds' frames ---------------- */
// a pane: a lead frame round its glass (the pane's colour) and the gift in light over it
// (the frame is thin and the gift fills most of the glass, so the gift still reads on a 20 px HUD tile)
const pane = motif => P('M2.4 2.4h19.2v19.2H2.4Z', LEAD) + P('M4.4 4.4h15.2v15.2H4.4Z', C) + at(4.6, 4.6, 0.62, motif);
// a wick: the gift, and a small lit candle in the bottom right corner
const candle = () => P('M17.4 16.6h4.4v6H17.4Z', WAX) + F('M19.6 11.4c1.2 1.6 2.4 2.4 2.4 3.8a2.4 2.4 0 0 1-4.8 0c0-1.4 1.2-2.2 2.4-3.8Z', FIRE) + L('M19.6 11.4c1.2 1.6 2.4 2.4 2.4 3.8a2.4 2.4 0 0 1-4.8 0c0-1.4 1.2-2.2 2.4-3.8Z', 1.3);
const wick = motif => at(0.6, 0.6, 0.76, motif) + candle();
// a ware: the thing, and a small up mark (a lasting upgrade) in the top right corner
const upMark = () => P('M19.4 .8 23.4 5.4h-2.4v3.4h-3.2V5.4h-2.4Z', '#ffd77a');
const ware = motif => at(0.4, 2.6, 0.84, motif) + upMark();
// an unlock: the thing, and a small open lock in the bottom right corner
const lockMark = () => P('M15.6 17.4h7.6v5.8h-7.6Z', BRASS) + CL('M17.4 17.4v-2a2 2 0 0 1 4-.4', IRON, 1.4);
const unlock = motif => at(0.4, 0.4, 0.74, motif) + lockMark();
// a key: a brass key, its move drawn in the bow
const key = motif => CL('M13.4 13.4 21.2 21.2', BRASS, 2.8) + L('M17.6 17.6l2.6-2.6M19.8 19.8l1.6-1.6', 2.4) + O(9, 9, 7.6, BRASS) + O(9, 9, 5.4, DARK) + at(4.4, 4.4, 0.38, motif);
// a relic: a brass medallion with a dark middle and its gift in light
const relic = motif => O(12, 12, 10.2, BRASS) + O(12, 12, 7.6, DARK) + L('M6 6.6a8 8 0 0 1 4-2.4', 1.4, LIGHT) + at(5.6, 5.6, 0.53, motif);
// a trait: a rune diamond with a light gift
// (a mid plum, not near black, with a light rim, so it stands out on the dark cards)
const TRAIT = '#6e5068';
const trait = motif => P('M12 .6 23.4 12 12 23.4 .6 12Z', TRAIT) + L('M12 3.4 20.6 12 12 20.6 3.4 12Z', 1.3, '#d9c3cf') + at(5.4, 5.4, 0.55, motif);

/* ---------------- the icons ---------------- */
const KNIFE = () => P('M10.6 13.4 16.8 5.6c1.4-1 3.2-.8 3.4.2.2 1.4-.6 2.6-1.8 3.6L11.8 15.6Z', STEEL) + CL('M10.4 15.4 4.6 21', C, 2.6) + L('M8.6 12.2l4.6 4.6', 2.2);
const DRAW = {
  blade: {
    // the cleaver: a broad blade with a squared tip
    lamp: () => P('M5.6 12.6 14.8 3.4c1.2-1.2 2.6-1.2 3.6-.2l2.4 2.4c1 1 1 2.4-.2 3.6l-9.2 9.2Z', STEEL) + L('M8.2 15.2l8.6-8.6', 1.4, IRON) + L('M4.4 12.2l7.4 7.4', 2.6) + CL('M7.4 16.6 2.8 21.2', C, 2.8),
    // long and narrow, the hook turned back at the tip
    hook: () => P('M5 16 16.2 4.8l2.4 2.4L7.4 18.4Z', STEEL) + CL('M17.4 6C19.4 3.4 22.6 4.8 21.6 8L19.8 10', STEEL, 2.6) + L('M3.8 14.6l5.6 5.6', 2.4) + CL('M6.2 17.8 2.4 21.6', C, 2.6),
    // two short knives, crossed
    twin: () => KNIFE() + flip(KNIFE()),
    // a long haft and a heavy bell-shaped head
    bell: () => CL('M3.2 20.8 12.6 11.4', WOOD, 2.6) + `<g transform="rotate(45 15.6 8.4)">${P('M15.6 1.4c-3 0-4.6 2.4-4.6 5.8v3.2L9 13.6h13.2l-2-3.2V7.2c0-3.4-1.6-5.8-4.6-5.8Z', STEEL)}${P('M9 13.6h13.2v2.2H9Z', C)}</g>`
  },
  offhand: {
    // a round wooden shield: a steel rim, the face in its colour crossed by two steel bands, a lit steel boss where they meet, and a spark
    // where a blow glances off it (the parry). The bands keep it from reading as a target's rings
    buckler: () => O(12, 12.4, 10.2, STEEL) + O(12, 12.4, 7.6, C) + F('M10.8 4.8h2.4v15.2h-2.4ZM4.4 11.2h15.2v2.4H4.4Z', STEEL)
      + F('M12 12.4m-3 0a3 3 0 1 0 6 0a3 3 0 1 0-6 0', '#b9b4a6') + F('M10.6 11.4a1.4 1.2 0 1 0 2.4-.8 2.4 2.4 0 0 0-2.4.8Z', LIGHT)
      + P('M19.6 .4l.9 2.4 2.5.4-2 1.6.6 2.5-2-1.4-2 1.4.6-2.5-2-1.6 2.5-.4Z', FIRE),
    // a bracer seen from the side: a band of light iron with its open end, a coloured strap and studs, and the bash lines
    cuff: () => E(4.4, 12, 2.6, 6.2, IRON) + P('M4.4 5.8h10.8v12.4H4.4Z', '#c8c4ba') + P('M4.4 10h10.8v4H4.4Z', C) + E(15.2, 12, 2.6, 6.2, '#e2ddd0') + E(15.2, 12, 1.2, 4, DARK)
      + F('M7.6 7.8m-1 0a1 1 0 1 0 2 0a1 1 0 1 0-2 0M11.6 7.8m-1 0a1 1 0 1 0 2 0a1 1 0 1 0-2 0M7.6 16.2m-1 0a1 1 0 1 0 2 0a1 1 0 1 0-2 0M11.6 16.2m-1 0a1 1 0 1 0 2 0a1 1 0 1 0-2 0', LEAD)
      + L('M19.2 6.4l2.8-1.6M19.6 12h2.8M19.2 17.6l2.8 1.6', 2),
    sling: () => CL('M2.8 3.2C8 4 11.6 8.8 13 13.4M2.8 3.2C3.6 8.4 8.4 12 13 13.4', WOOD, 1.6) + P('M11.4 11.6c2.8-.6 5.4 2 4.8 4.8l-2.8.8-2.8-2.8Z', C) + O(18.6, 18.6, 3.2, '#a9a49c') + L('M20.6 12.6l1.8-1M13.4 20.6l-1 1.8', 1.8),
    pot: () => O(12, 15.2, 6.8, '#b8643a') + P('M8.6 6.4h6.8v3H8.6Z', '#8a4a2a') + L('M6 14.2h12', 1.6, C) + F('M12 .8c1.2 2 3.6 3.2 3.6 5.6a3.6 3.6 0 0 1-7.2 0C8.4 4 10.8 2.8 12 .8Z', FIRE) + L('M12 .8c1.2 2 3.6 3.2 3.6 5.6a3.6 3.6 0 0 1-7.2 0C8.4 4 10.8 2.8 12 .8Z', 1.3),
    chain: () => E(6.4, 17.6, 4.4, 2.6, STEEL, -45) + E(11.6, 12.4, 4.4, 2.6, C, -45) + E(16.8, 7.2, 4.4, 2.6, STEEL, -45) + CL('M19.6 4.4 21.4 2.6', STEEL, 2) + L('M5 19 7.8 16.2M15.4 8.6l2.8-2.8', 1.4, DARK),
    shade: () => F('M14 9.6 23 4.6v14.8L14 14.4Z', '#fff3d099') + P('M4.4 8h8.4l1.4 9.4H3Z', LIGHT) + P('M2 8.6 8.6 2.6l6.6 6Z', C) + P('M3 17.4h11.2v2.6H3Z', C) + F('M8.6 10.6c.8 1.2 1.8 2 1.8 3.2a1.8 1.8 0 0 1-3.6 0c0-1.2 1-2 1.8-3.2Z', FIRE2)
  },
  ability: {
    bomb: () => M.bomb(),
    step: () => M.cloud() + P('M14.8 14.6c1.6-.4 3 .6 3.2 2.2l.4 3.4c.2 1.2-.6 2-1.8 2-1.6 0-2.4-1.6-2.6-3.6Z', LIGHT) + L('M2.4 21.6h5', 2),
    snare: () => `<ellipse cx="11" cy="14.6" rx="8" ry="5" fill="none" stroke="${INK}" stroke-width="${W(5)}"/><ellipse cx="11" cy="14.6" rx="8" ry="5" fill="none" stroke="${WOOD}" stroke-width="${W(3.2)}"/>` + CL('M17.4 11.4 21.6 3.2', WOOD, 2.2) + O(5.6, 9, 1.8, FIRE) + O(13, 8.2, 1.6, FIRE) + O(18.4, 18.6, 1.6, FIRE),
    moth: () => M.moth() + O(12, 21, 1.6, LIGHT),
    crook: () => CL('M6 22V8.6a5 5 0 0 1 10 0v1.6', WOOD, 2.8) + CL('M16 10.2c0 3.6 2.4 4.4 5.6 4.4', LIGHT, 1.4),
    rime: () => CL('M12 2.2v19.6M3.6 7.1l16.8 9.8M3.6 16.9l16.8-9.8', LIGHT, 2.2) + O(12, 12, 3.6, C) + L('M9.6 3.8 12 5.8l2.4-2M9.6 20.2l2.4-2 2.4 2', 1.6),
    flare: () => M.burst(LIGHT) + O(12, 12, 3.2, C),
    pitch: () => E(12, 18.6, 9.6, 3.4, DARK) + P('M3.6 4.2 10.8 2l2.6 7.4-6.8 2.4Z', IRON) + CL('M10.4 9.8 11.8 14', DARK, 2) + F('M15.8 10.6c1 1.6 2.4 2.4 2.4 4a2.4 2.4 0 0 1-4.8 0c0-1.6 1.4-2.4 2.4-4Z', FIRE) + L('M15.8 10.6c1 1.6 2.4 2.4 2.4 4a2.4 2.4 0 0 1-4.8 0c0-1.6 1.4-2.4 2.4-4Z', 1.3),
    guard: () => M.shield(C) + at(6, 5.4, 0.5, () => M.bell()),
    lash: () => CL('M2.4 21.6 6 18', WOOD, 2.8) + CL('M6 18c3.4-3.8 1-7.6 4.6-10.6S18 7.6 21.6 3', FIRE, 2.2) + O(21.6, 3, 1.8, LIGHT),
    fan: () => P('M12 22 6.2 4.2 10.2 3Z', LIGHT) + P('M12 22l1.8-19h4Z', C) + P('M12 22 19 6.2l3.2 2.6Z', LIGHT) + P('M12 22 1.8 8.8 5 6.2Z', C),
    slick: () => E(12, 18.4, 10, 3.6, '#3a3040') + L('M6 18.2c2-.8 4-.8 6 0', 1.4, C) + at(6.6, 0.6, 0.48, () => M.drop(C)),
    tacks: () => [[6.6, 7], [17.4, 6.4], [5.6, 17], [16.8, 17.6]].map(([x, y]) => P(`M${x} ${y - 4.2}l3.4 5.8h-6.8Z`, LIGHT)).join('') + O(12, 12, 2, C),
    toll: () => at(4.4, 2.6, 0.64, () => M.bell()) + L('M3.2 7.4a10 10 0 0 0 0 9.2M20.8 7.4a10 10 0 0 1 0 9.2', 2.2, C),
    shell: () => M.dome(C) + O(7.4, 7.2, 1.6, FIRE) + O(12, 4.2, 1.6, FIRE) + O(16.6, 7.2, 1.6, FIRE),
    post: () => CL('M12 22V11', WOOD, 3) + P('M7.8 4.4h8.4l1 6.6H6.8Z', LIGHT) + P('M7 2h10l-.8 2.4H7.8Z', C) + P('M6.4 11h11.2v2.2H6.4Z', C) + P('M10.8 5.6h2.4v1.4h1.4v2.4h-1.4v1.4h-2.4V9.4H9.4V7h1.4Z', '#8fd6a0'),
    shutter: () => P('M3 3.4h18v17.2H3Z', DARK) + P('M5.2 5.6h13.6v3.2H5.2ZM5.2 10.4h13.6v3.2H5.2ZM5.2 15.2h13.6v3.2H5.2Z', C),
    swarm: () => at(0.4, 0.4, 0.5, () => M.moth()) + at(11.6, 2.4, 0.46, () => M.moth()) + at(5.4, 11.2, 0.54, () => M.moth()),
    blink: () => P('M5.8 7.6 10 12l-4.2 4.4L1.6 12Z', '#a99cff66') + P('M12.4 4.6 19.8 12l-7.4 7.4L5 12Z', C) + L('M12.4 8.6v6.8', 1.6, LIGHT) + P('M19.6 9.4 23 12l-3.4 2.6Z', LIGHT)
  },
  pane: {
    thick: () => pane(() => M.heart(LIGHT)),
    hot: () => pane(() => M.flame(LIGHT)),
    smoked: () => pane(() => M.cloud(LIGHT)),
    ember: () => pane(() => M.coal(LIGHT)),
    lead: () => pane(() => M.halfShield()),
    storm: () => pane(() => M.bolt()),
    tallow: () => pane(() => M.drop(WAX)),
    clear: () => pane(() => M.star()),
    cinder: () => pane(() => M.arrowUp()),
    spill: () => pane(() => M.burst(LIGHT)),
    rush: () => pane(() => M.chevrons()),
    thirst: () => pane(() => M.drop('#ff6a5a')),
    shard: () => pane(() => M.shard()),
    cracked: () => pane(() => M.crack())
  },
  wick: {
    long: () => wick(() => M.heart()),
    keen: () => wick(() => M.blade()),
    heels: () => wick(() => M.roll()),
    heavy: () => wick(() => M.arrowDown()),
    oil: () => wick(() => M.flask()),
    shave: () => wick(() => CL('M3 17A12 12 0 0 1 19 4.6', LIGHT, 2.4) + P('M16 2.2l5.6 1.4-2.2 5.2Z', LIGHT) + O(8.6, 17.4, 3.4, C)),
    tongue: () => wick(() => M.flame()),
    heart: () => wick(() => M.glim()),
    last: () => wick(() => M.coal() + at(6, 0, 0.5, () => M.arrowUp(FIRE))),
    sure: () => wick(() => M.target()),
    charw: () => wick(() => M.coal()),
    count: () => wick(() => M.bomb()),
    shellw: () => wick(() => M.dome())
  },
  ware: {
    mantle: () => ware(() => M.cloak()),
    flask: () => ware(() => M.flask()),
    edge: () => ware(() => M.blade()),
    draught: () => ware(() => M.cup()),
    ash: () => ware(() => M.pouch()),
    belt: () => ware(() => M.belt()),
    keen: () => ware(() => M.eye()),
    panes: () => ware(() => M.window()),
    first: () => ware(() => M.star(FIRE)),
    whet: () => ware(() => M.whet()),
    horn: () => ware(() => M.horn())
  },
  unlock: {
    tongue: () => unlock(() => M.flame()),
    heart: () => unlock(() => M.glim()),
    last: () => unlock(() => M.coal() + at(6, 0, 0.5, () => M.arrowUp(FIRE))),
    shelf: () => unlock(() => M.shelf()),
    kflask: () => unlock(() => M.flask() + at(12, 0, 0.5, () => M.flame())),
    rising: () => unlock(() => M.blade() + CL('M14.4 21.4c4.4-1.4 6.4-4.4 6.6-8.6', LIGHT, 2) + P('M17.8 13.6l3.2-4.4 2.6 4.8Z', LIGHT)),
    parry: () => unlock(() => M.blade() + flip(M.blade()) + at(7.2, 4.4, 0.4, () => M.star(FIRE))),
    rack: () => unlock(() => M.rack()),
    crate: () => unlock(() => M.crate())
  },
  key: {
    leap: () => key(() => M.crow(LIGHT)),
    drop: () => key(() => M.arrowDown()),
    dash: () => key(() => M.dash(LIGHT))
  },
  relic: {
    trail: () => relic(() => M.flame() + L('M1 20.6h5M1.6 16.6h3.2', 2.2, FIRE)),
    spark: () => relic(() => M.star(FIRE)),
    heel: () => relic(() => M.ring()),
    hooked: () => relic(() => M.hook(LIGHT)),
    bellows: () => relic(() => M.wind()),
    moth: () => relic(() => M.moth(LIGHT)),
    tinder: () => relic(() => CL('M3.4 20.6 15.4 8.6M20.6 20.6 8.6 8.6', WOOD, 2.6) + at(6.6, 0, 0.45, () => M.flame())),
    echo: () => relic(() => at(-2.4, 2.4, 1, () => M.blade(IRON)) + M.blade(LIGHT)),
    charedge: () => relic(() => M.blade(LIGHT) + L('M5.8 16.4 17 5.2', 2.2, '#4a3430')),
    soot: () => relic(() => M.cloud('#6a6070')),
    glass: () => relic(() => M.flask('#8fd6a0') + at(9.6, 0, 0.6, () => M.dome(LIGHT))),
    thorn: () => relic(() => M.thorn(LIGHT))
  },
  colour: {
    flame: () => M.flame(C),
    ward: () => M.shield(C),
    gloam: () => P('M12 1.4 21.8 12 12 22.6 2.2 12Z', C) + P('M14.6 7.6a5 5 0 1 0 0 8.8 4.2 4.2 0 1 1 0-8.8Z', LIGHT)
  },
  tier: {
    plain: () => at(4.8, 4, 0.6, () => M.flame('#c9a77a')),
    bright: () => at(1, 5.6, 0.56, () => M.flame(BRASS)) + at(10.6, 1.6, 0.6, () => M.flame(FIRE)),
    blazing: () => at(0, 8.4, 0.5, () => M.flame(BRASS)) + at(12, 8.4, 0.5, () => M.flame(BRASS)) + at(5.4, 0, 0.56, () => M.flame(FIRE))
  },
  trait: {
    smoulder: () => trait(() => M.flame()),
    steady: () => trait(() => M.target()),
    glean: () => trait(() => M.heart()),
    char: () => trait(() => M.coal(LIGHT)),
    quick: () => trait(() => M.feather()),
    wide: () => trait(() => M.wide()),
    weight: () => trait(() => M.weight()),
    hoard: () => trait(() => M.glim()),
    shelling: () => trait(() => M.dome(LIGHT)),
    dim: () => trait(() => M.sun())
  },
  // the Ember levels 0 to 5: a coal, and a flame on it that grows with the level
  ember: Object.fromEntries([0, 1, 2, 3, 4, 5].map(n => [String(n), () => {
    const coal = P('M3.4 21.4 5.2 16.8l4.4-2.2 5 1.2 3.6-1 2.6 4.8-1.4 1.8Z', '#4a3430') + L('M8.4 17.4l1.6 2.4M14.6 17l-.4 2.6', 1.4, n ? FIRE2 : IRON);
    if (!n) return coal;
    const s = 0.34 + n * 0.08;
    return at(12 - 12 * s, 17.4 - 22 * s, s, () => M.flame(n >= 4 ? FIRE2 : FIRE)) + coal;
  }])),
  // the run's things: glim, a wisp, a flask, a cache, a pattern lamp, a spark, an ability lamp
  thing: {
    glim: () => M.glim(),
    wisp: () => P('M12 1.8c2.2 4 7 6.4 7 12a7 7 0 0 1-14 0c0-5.6 4.8-8 7-12Z', '#8cf0cc') + O(12, 14.4, 3.2, '#eefff6'),
    flask: () => M.flask(),
    cache: () => P('M2.6 9.8h18.8v11H2.6Z', WOOD) + P('M2.6 9.8C2.6 5 6.4 3 12 3s9.4 2 9.4 6.8Z', '#a8703e') + P('M10 8.4h4v5h-4Z', BRASS) + L('M2.6 13.6h7.4M14 13.6h7.4', 1.6),
    pattern: () => M.lantern('#4a3a44') + L('M8.2 12.2 12 16l3.8-3.8M8.6 16.6 12 13.2l3.4 3.4', 1.3, '#e6defc'),
    spark: () => M.star(FIRE) + O(12, 12, 2.6, LIGHT),
    ability: () => M.lantern(LIGHT)
  }
};
// the kinds, and the colour of a kind with no colour of its own
export const ICON_KINDS = Object.keys(DRAW);
const KIND_HUE = { blade: '#ff9a4a', offhand: '#8fd6a0', ability: '#ff9a4a', pane: '#ffbe4a', wick: '#ff9a32', ware: '#ffbe4a', unlock: '#ffd77a', key: '#e8c35a', relic: '#ff9a4a', colour: '#ff9a4a', tier: '#e8c35a', trait: '#e8e2d0', ember: '#ff9a32', thing: '#ffd77a' };
export const iconId = (kind, id) => `ic-${kind}-${id}`;
export const hasIcon = (kind, id) => !!DRAW[kind]?.[id];

// the symbols, built once: { 'ic-blade-lamp': '<g ...>...</g>' }
export const SYMBOLS = {};
for (const [kind, ids] of Object.entries(DRAW)) for (const [id, draw] of Object.entries(ids)) {
  K = 1;
  SYMBOLS[iconId(kind, id)] = `<g fill="none" stroke="${INK}" stroke-width="1.6" stroke-linejoin="round" stroke-linecap="round">${draw()}</g>`;
}
export const SPRITE = `<svg id="gdIcons" width="0" height="0" style="position:absolute" aria-hidden="true" focusable="false"><defs>${Object.entries(SYMBOLS).map(([id, body]) => `<symbol id="${id}" viewBox="0 0 24 24">${body}</symbol>`).join('')}</defs></svg>`;

// the colour of an item's icon: its colour's hue, else its kind's
const HUES = Object.fromEntries(COLOURS.map(c => [c.id, c.hue]));
const TABLE = { blade: BLADES, offhand: OFFHANDS, ability: ABILITIES, pane: PANES, key: LAMP_KEYS, wick: WICKS };
export function iconHue(kind, id, colour = null) {
  if (kind === 'colour') return HUES[id] || KIND_HUE.colour;
  const c = colour || TABLE[kind]?.find(x => x.id === id)?.colour;
  return HUES[c] || KIND_HUE[kind] || '#e8e2d0';
}
/* an item's icon as HTML: <svg class="ico k-<kind>"><use href="#ic-<kind>-<id>"/></svg>, in its hue. An item with no icon gets none
   (the Node check keeps every item drawn). o.colour: the item's colour when the tables do not hold it (a wick, a ware). o.cls: more classes */
export function icon(kind, id, o = {}) {
  if (!hasIcon(kind, String(id))) return '';
  return `<svg class="ico k-${kind}${o.cls ? ` ${o.cls}` : ''}" viewBox="0 0 24 24" aria-hidden="true" focusable="false" style="color:${iconHue(kind, String(id), o.colour)}"><use href="#${iconId(kind, String(id))}"/></svg>`;
}
// puts the sprite in the page once (main.js, at load)
export function mountIcons(doc = typeof document === 'undefined' ? null : document) {
  if (!doc || doc.getElementById('gdIcons')) return;
  doc.body.insertAdjacentHTML('afterbegin', SPRITE);
}

/* the icon of the item a run toast names (main.js toast): the first <b>name</b> that is an item's name (an ability, an off-hand, a
   blade, a pane, a key, a relic, a wick), or a relic's line after the ✦, else the cache's thing (glim, a spark, a flask) or nothing */
let BY_NAME = null;
export function toastIcon(html) {
  BY_NAME ||= new Map([['unlock', UNLOCKS], ['relic', RELICS], ['wick', WICKS], ['key', LAMP_KEYS], ['pane', PANES], ['blade', BLADES], ['offhand', OFFHANDS], ['ability', ABILITIES]]
    .flatMap(([kind, rows]) => rows.map(r => [r.name.toLowerCase(), [kind, r.id]])));
  const text = String(html);
  const names = [...text.matchAll(/<b>([^<]+)<\/b>/g)].map(m => m[1].trim().toLowerCase());
  if (names[0] === '✦') names.push(text.replace(/<[^>]+>/g, '').replace('✦', '').split(' · ')[0].trim().toLowerCase());
  for (const n of names) { const hit = BY_NAME.get(n); if (hit) return icon(hit[0], hit[1], { cls: 'ti' }); }
  if (/A cache/.test(text)) return icon('thing', /glim/.test(text) ? 'glim' : /spark/.test(text) ? 'spark' : /flask/.test(text) ? 'flask' : 'cache', { cls: 'ti' });
  if (/A pattern/.test(text)) return icon('thing', 'pattern', { cls: 'ti' });
  return '';
}
