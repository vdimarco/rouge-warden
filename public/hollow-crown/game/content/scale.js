// Display heights in tiles by recipe id (ARCHITECTURE 0.2). Package G2a.
// A model's mesh is in model units (its rest height is proportions.height); the game scales it by
// displayHeight / height. Hero heights are set from measured screen pixels, not from the 2.4 tiles of
// ARCHITECTURE 0.2: the 50 deg camera also shows the model's depth (Brannoc's kiln, Mirrow's wings), so
// each hero is fitted to land at 20 to 24 low-res px tall in its idle pose at the default zoom
// (qa/hollow-crown/heroes-models.e2e.mjs measures it).
export const DISPLAY_HEIGHT = {
  brannoc: 1.45,
  sela: 1.65,
  oriel: 1.9,
  mirrow: 2.3,
  gorrum: 1.6,
  wren: 1.75,
};
export function displayHeight(id) { return DISPLAY_HEIGHT[id] ?? null; }
