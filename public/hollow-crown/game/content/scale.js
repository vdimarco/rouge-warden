// Display heights in tiles by recipe id (ARCHITECTURE 0.2). Package G2a.
// A model's mesh is in model units (its rest height is proportions.height); the game scales it by
// displayHeight / height. Hero heights are set from measured screen pixels, not from the 2.4 tiles of
// ARCHITECTURE 0.2: the 50 deg camera also shows the model's depth (Brannoc's kiln, a weapon pointed at
// the camera), so the screen height changes with the facing and the pose.
// R1 fit (critic R1 CR-style 10, CR-code 4): heights are measured over 16 facings and every pose step of
// idle, run, attackA and attackB, weapon included. Each hero is scaled to a median of about 21 px with 90%
// of those frames at 25 px or less (a first fit at 90% <= 24 px put the median on 20 and the night clash
// scene at 19, under the band). The tallest frames (a weapon swung at the camera) reach 26 to 31 px;
// qa/hollow-crown/heroes-models.e2e.mjs reports them.
export const DISPLAY_HEIGHT = {
  brannoc: 1.4,
  sela: 1.53,
  oriel: 1.85,
  mirrow: 1.69,
  gorrum: 1.2,
  wren: 1.52,
  // R5 wave 1 (P5A request, added at R5 integration).
  pell: 1.6,
  hesper: 1.62,
  fenna: 1.5,
  ossery: 1.36,
  // R6 wave 2 (P6A request, added at R6 integration).
  corran: 1.69,
  ysolde: 1.68,
  dace: 1.63,
  hollin: 1.2,
  quill: 1.6,
  lisle: 1.49,
  // R4 P4A fix (D4, per unit): lane creeps whose drawn height fell under 16 px at the default zoom (the renderer's
  // charScale 1.4 on the recipe height) get a display height of their own here. Measured in fighters.e2e on
  // the map scenes (median per model, id pass): barkling 15 px at its recipe 0.95, sparkslinger 13.5 at 1.05,
  // sporecaster 13.5 at 1.08; kilnguard 17 at 1.1 is kept. The recipes keep their own values.
  barkling: 1.07,
  sparkslinger: 1.3,
  sporecaster: 1.32,
};
export function displayHeight(id) { return DISPLAY_HEIGHT[id] ?? null; }
// Hero stage scale (playtest "make it easier for me to see who the heroes are"): heroes are drawn this many
// times their display height in a match, so they stand clearly over the lane creeps (about 24 px against
// 16 to 18 px at the default zoom, from 21). DISPLAY_HEIGHT stays the recipe height (heroes-models.e2e).
// Track U (2026-12-14, "heroes still read small"): 1.15 -> 1.25 on desktop, and 1.35 on the phone layouts
// (short side 500 css px or less), where a tile is about 11 css px and a 1.15 hero was 19 css px tall. The
// meshes are drawn at the new size, so they are rasterized at the texel rate, not stretched. Creeps keep
// their height. phone: main.js passes the layout of the last relayout.
export const HERO_STAGE = 1.25, HERO_STAGE_PHONE = 1.35;
export function stageHeight(id, isHero, phone = false) { const h = DISPLAY_HEIGHT[id]; return h == null ? null : isHero ? h * (phone ? HERO_STAGE_PHONE : HERO_STAGE) : h; }
