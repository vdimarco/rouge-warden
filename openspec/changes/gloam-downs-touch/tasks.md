# Tasks

## 1. Input
- [x] 1.1 `touch.js` (new): `touchLayout`, `pickButton`, `stickMove`, `usePlace`, `touchKind`.
- [x] 1.2 `input.js`: a button held while any finger holds it; a touch just off a button's edge is that button's; a finger still down after `clear()` takes the stick or the look again when it moves; the stick rests (`.live` while held) instead of hiding.
- [x] 1.3 `main.js`: `placeTouch` on resize and when the HUD shows, `pickTouch`, the first-run hint (`coachTick`), the ability icons, `__gloam.inputs()` and `__gloam.touchPlan()` for the checks.

## 2. Look
- [x] 2.1 `index.html`: the dark iron buttons, the icon sprite, the resting stick with MOVE, the hint, the Use prompt's places, the tools' surface, no tap highlight.
- [x] 2.2 `hud-gear.js`: the off-hand's icon and name on its button; `gear.css`: the marks inside the rim.

## 3. Checks
- [x] 3.1 `qa/lab/gloam-downs-touch.test.mjs` (new).
- [x] 3.2 `qa/lab/gloam-downs-touch.e2e.mjs` (new), shown to fail on the code before the change.
- [x] 3.3 Update `qa/lab/gloam-downs.e2e.mjs` for the resting stick.
- [x] 3.4 Run the Node tests, the relevant e2e and `quiet.mjs`.
- [x] 3.5 Before and after screenshots at 390x844 and 844x390, in a run and in the hall, and a press.

## 4. Repair after review
- [x] 4.1 Heal third in `TOUCH_ORDER`, slots sorted by reach from the corner; Node check for Heal's reach.
- [x] 4.2 The stick rests over the gear row on a tablet (`GEAR_CLEAR`); e2e checks for the stick and the Use prompt against the gear row, in a run and in the hall.
- [x] 4.3 The hint sits low and wide on a phone on its side and gives way to the Use prompt; e2e part `coach` at the six layouts and in the hall.
- [x] 4.4 Button words 10 px (12 on Attack), the Buckler's word PARRY; e2e check that every word fits its disc.
- [ ] 4.5 Run the Node tests, the touch, hub, hub-layout, screens, run.fight and gear-hud e2e and `quiet.mjs` again.
