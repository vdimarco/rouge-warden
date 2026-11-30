# Tasks

Each fix's test was written first and shown to fail on the code before the fix.

## 1. Camera fixes
- [x] 1.1 Fix 1 `play.js` `follow()`: the swing aims at `s.yaw + π + a` for a move held at angle a. Test: `gloam-downs-camera-calm.test.mjs drift` (88° in 7 s before). `gloam-downs-camera.test.mjs` "the swing eases in" now coasts with no move held.
- [x] 1.2 Fix 2 `input.js` `input.looking`, `play.js` counts it as look input. Tests: `gloam-downs-camera-calm.test.mjs held` (1.24 rad before), e2e `gloam-downs-camera-calm.e2e.mjs touch` (boss arena).
- [x] 1.3 Fix 3 `cameras.js` `makeBossCam`: raise solved on a blocked step, hold then 15 m/s, the eye out by a raise or 0.55 m a step, look-ahead, out past thin things, the blend over the hill. Test: `gloam-downs-camera-calm.test.mjs boss` (49 to 70 jumps per layout before).
- [x] 1.4 Fix 4 `input.js` no self-retry; `main.js` `retake()` only for a real mouse click (`clicking`). Tests: e2e `gloam-downs-camera-calm.e2e.mjs refuse`, `desk` (Enter on Resume), `boss` (loading screen).
- [x] 1.5 Fix 5 `input.js` `canLock()` false in the hall. Test: e2e `gloam-downs-camera-calm.e2e.mjs hall`.
- [x] 1.6 Fix 6 and C1: `mouseAsk` left only; the Mouse lock switch (`main.js` `lockPref`, `index.html` `#bLock`), the hint, the left drag (`DRAG_START`). Tests: `gloam-downs-mouse.test.mjs`, e2e `gloam-downs-camera-calm.e2e.mjs desk` and `shots`.
- [x] 1.7 Fix 7 and C5 `cameras.js` hall yaw at 2.5 rad/s, read 0.3 s ahead, never by itself with reduced motion. Test: `gloam-downs-hub-rules.test.mjs` "fix 7".
- [x] 1.8 Fix 8 `cameras.js` `hallRoom`: an aim past the front is free. Test: `gloam-downs-hub-rules.test.mjs` "fix 8".
- [x] 1.9 Fix 9 `cameras.js` the hall's pitch written back and eased over 0.06 s. Test: `gloam-downs-camera-calm.test.mjs hallpitch`.
- [x] 1.10 Fix 10 and C3 `input.js` `lookStick`. Test: `gloam-downs-camera-calm.test.mjs pad`.
- [x] 1.11 Fix 11 and C7 `touch.js` `stickTakes`; C6 `touchYaw`; the touch help lines. Tests: `gloam-downs-touch.test.mjs`, e2e `gloam-downs-camera-calm.e2e.mjs touch`.
- [x] 1.12 Fix 12 `play.js` the calm step in with no turn. Test: `gloam-downs-camera-calm.test.mjs step` (1.55 m before).
- [x] 1.13 Fix 13 `feel.js` the kick squeezed with `tanh`. Test: `gloam-downs-feel.test.mjs` "fix 13" (0.179 m a frame before).

## 1b. Review fixes (each test shown to fail first on the reviewed commit)
- [x] 1b.1 A held free-mouse look drag counts as looking (`input.js`). Test: e2e `gloam-downs-camera-calm.e2e.mjs held` (45.5° before).
- [x] 1b.2 A left drag past 4 px stops the held attack. Test: e2e `gloam-downs-camera-calm.e2e.mjs leftdrag` (5 strikes before).
- [x] 1b.3 Reduced motion in the hall: the eye rises over a wall instead of standing behind it (`cameras.js` `makeHallCam`). Tests: `gloam-downs-hub-rules.test.mjs` "C5" (939 blocked steps before), e2e `gloam-downs-camera-calm.e2e.mjs hallrm` (2.56 m under the wall top before).
- [x] 1b.4 The pause card's second row two by two at 520 px or less (`index.html`). Test: e2e `gloam-downs-camera-calm.e2e.mjs shots` at six layouts (failed at 390x844 before).
- [x] 1b.5 The switch's label at load (`main.js` `lockLabel`); the reload check reads the page; the touch-only check reads the pause card; the "Reduced motion" scenario has its own check (`rmbuy`); the fix 7 bound is 2.5 rad/s.
- [x] 1b.6 `gloam-downs-camera.e2e.mjs` (it failed on the reviewed commit too): its Barrows fade case turns 1 rad each way (the gentler pull-in no longer brought the eye near enough at 0.6 rad), and its locked-mouse check turns Mouse lock on first.

## 2. Tests that pinned the old lock
- [x] 2.1 `gloam-downs-mouse.test.mjs`: the right button never asks.
- [x] 2.2 `gloam-downs-mouse.e2e.mjs` and `gloam-downs-clicks.e2e.mjs` turn Mouse lock on first; no ask by itself after a refusal; the fallback's left drag turns the view; the hint shows without pointer lock.

## 3. Specs
- [x] 3.1 This change's delta for `gloam-downs-run` (canonical: the hall camera, reduced motion in the hall, a finger keeps its job; added: Mouse lock switch, the Lamp-room keeps the mouse free, the boss camera never plunges, the pad's look stick, stacked kicks, no one-step pull-in, the hall camera turns gently).
- [x] 3.2 The requirements that live in the active `add-gloam-downs` change, edited in place there: `gloam-downs` Look, Mouse look, Every click acts, The mouse in the explorer, The mouse without pointer lock, A refused pointer lock, The mouse hint, The help's mouse lines, A calm camera (the boss waits 0.6 s; a held finger counts); `gloam-downs-run` Mouse in a run, The free mouse in a run, The mouse and the run's cards, Touch in a run.
- [x] 3.3 `openspec validate gloam-downs-calm-camera --strict` (CLI 2.2.0 from the session scratchpad).

## 4. Checks
- [x] 4.1 Every `qa/lab/gloam-downs*.test.mjs`, and `qa/lab/gloam-downs-boss.sim.mjs`.
- [x] 4.2 One at a time: `gloam-downs-camera-calm.e2e.mjs`, `gloam-downs-touch.e2e.mjs`, `gloam-downs-hub.e2e.mjs`, `gloam-downs-run.boss.e2e.mjs`, `gloam-downs-run.fight.e2e.mjs`, `gloam-downs.e2e.mjs`, `quiet.mjs --only=lab/gloam-downs`.
- [x] 4.3 Screenshots of the pause card at 1280x720, 390x844, 844x390 and 320x640 (device scale 2), the desktop hint, the boss camera and the hall.
- [ ] 4.4 A real phone, a GPU and a real gamepad were not tried (CDP touch, a fake `getGamepads`, software WebGL).
