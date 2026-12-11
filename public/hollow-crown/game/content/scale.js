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
};
export function displayHeight(id) { return DISPLAY_HEIGHT[id] ?? null; }
