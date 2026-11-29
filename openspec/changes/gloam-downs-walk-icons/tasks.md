# Tasks

## 1. Walking with the blade
- [x] 1.1 `moves.js`: `stride()` walks the body with the stick after the wind-up's lunge, in the air too, with the facing held; no stick keeps the dead stop. `HITS[].stride` 0.9, 0.9, 0.8.
- [x] 1.2 `gear.js`: `BLADES[].stride` (0.85 for the Bell maul), multiplied into each `bladeHit` row.
- [x] 1.3 `play.js`: the legs step in a walked cut (`strideK`, set only while `s.stride`); no camera code.
- [x] 1.4 `qa/lab/gloam-downs-walk.test.mjs` (new), shown to fail on the code before the change.
- [x] 1.5 `qa/lab/gloam-downs-walk.e2e.mjs` (new): touch at 390x844 and keys at 1280x720, shown to fail on the code before the change.
- [x] 1.6 `qa/lab/gloam-downs-fair.test.mjs`: a hook from a Snuffer whose last cut found it braced counts as braced.
- [x] 1.7 Pacing before and after at skill 0.3 and 0.5 (`design.md` "Pacing").
- [x] 1.8 Run every `qa/lab/gloam-downs*.test.mjs` and the e2e `gloam-downs-walk`, `gloam-downs-run.fight`, `gloam-downs-touch`, `gloam-downs-run.swing`.

## 2. Icons
(Added by the icons part of this change.)
