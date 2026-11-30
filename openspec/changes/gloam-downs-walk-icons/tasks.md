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
- [x] 2.1 `icons.js`: one symbol per item id in one sprite (120), the kinds' frames and badges, `icon()`, `mountIcons()`, `toastIcon()`.
- [x] 2.2 `hud-gear.js`: the marks, the HUD tiles and the Gear list draw the item's icon; the tier and trait icons in the Gear list; `useOf` and `useHtml` for the off-hand and abilities; the off-hand tile's key.
- [x] 2.3 `cards.js` and `main.js`: lamp cards (wicks, sparks, Belt's abilities) hold the icon in the glass; toasts, relic marks, the colour row, Ember levels, the recap's patterns; station and quick list rows with use lines; touch buttons use the sprite.
- [x] 2.4 `screens.js`: ware, unlock and key rows pass their ids; the recap lists its patterns with their kinds.
- [x] 2.5 Help lines: the off-hand's key with keys and touch; the pad line says RB off-hand, R3 face the foe.
- [x] 2.6 `qa/lab/gloam-downs-icons.test.mjs` (new), shown to fail on the code before the change.
- [x] 2.7 `qa/lab/gloam-downs-icons.e2e.mjs` (new) at the six layouts with reduced motion at 360x640, shown to fail on the code before the change.
- [x] 2.8 Run every `qa/lab/gloam-downs*.test.mjs`, the e2e `touch`, `hub`, `hub-layout`, `gear-hud`, `screens`, `run.abilities` and `quiet.mjs`.
- [x] 2.9 Screenshots at 390x844 and 1280x720 (device scale 2) of a station card, the quick list, the Gear list, a run choice card and the HUD.
