# R0a CR-motion: Hollow Crown engine round R0 (E5 animation and the game's use of it)

Critic: CR-motion. Date: 2026-12-06. No game, engine or test file was changed.

## What I ran

- `node qa/hollow-crown/anim.test.mjs`: 23/23 pass (re-run today, same numbers as HISTORY).
- My own measurements, in node against `public/hollow-crown/engine/anim/*` and the three tables in `games/hollow-crown/design/anim/`. Scripts are kept in `log/critic/shots/R0a/scripts/` (`m1_keys`, `m2_events`, `m3_step`, `m4b` (slide), `m4c` (transitions), `m5_settle`, `m6_sep`, `m6c`/`m6d`/`m6e` (grips), `m7` (sheet angles, shovel)). Low-res px are at default zoom (14 px per tile) and the display scale of `measure.js displayScaleFor`.
- Playwright (headless Chromium, SwiftShader flags) on `http://127.0.0.1:8765/hollow-crown/tools/anim.html`: scrubbed key times of 10 clips. Contact sheets (side and front stick, then the box-part stand-in at 2x) in `log/critic/shots/R0a/seq-*.png`; full viewer pages `viewer-brannoc-run-live.png` and `viewer-mirrow-attackA-impact.png`. No page errors.
- Looked at `refs/locked/heroes-2/mirrow-poses.webp` and `refs/locked/heroes-1/brannoc-sheet.webp` next to the captures.

## Checks I could not run

- **In-game captures**: no unit in the game is animated. `engine/anim` is imported only by `tools/anim.js` and `engine/render/bones.js`; `game/view/*` draws static primitive stand-ins (finding 14).
- **Motion clips**: `refs/motion/` has no clips (fal balance). Key poses are compared with the tables and the still pose sheet only.
- **Angles measured on the sheet by me in pixels**: not done. For the Mirrow panels I used the panel angles written in each key's `ref` (measured by the animator on the sheet) and checked by eye that they fit the panels (panel 1 crouch about 30 deg, panel 2 run near horizontal, panel 3 lunge about 55 to 60 deg). Brannoc's sheet is a turnaround, not poses, so only the shovel hold could be compared.
- Real GPU, phone and 144 Hz screens: frame rates 30, 50, 60 and 144 fps were simulated in node only.
- `anim-tool.e2e.mjs` was not re-run.

## Pass bar (BUILD_PLAN "Critics") and the result

| Metric | Bar | Result |
| --- | --- | --- |
| Key poses vs table | within 5 deg | FAIL: 29 of 506 keys never shown within 5 deg at 60 fps, 50 at 30 fps (finding 4); Mirrow torso 9 to 11 deg off the sheet panels (finding 6) |
| Hit and release | within one tick of the sim | Event: PASS (worst 30 ms at 30 fps). Pose: FAIL, 4 attack clips never show the hit or release key (finding 5) |
| Foot slide | at most 1 px | Planted: PASS (worst 0.89 px, Brannoc at 144 fps). Ground skate: FAIL, Thornback charge 4.0 px (finding 9). Transitions: FAIL, 7.4 px pops (finding 11) |
| Pose step at poseHz | visible | Body: PASS at 60 fps, uneven at 30 fps (finding 7). Feet: FAIL, move every frame (finding 8) |
| Secondary motion settle | within 0.5 s | FAIL at 30 fps (0.97 s), and not wired anywhere (findings 12, 13) |
| Joint separation | (no bar given; I used 1 px) | FAIL: hands off weapons up to 20 px, stand-in bodies split up to 18.5 px (findings 1, 15, 16) |

Score: 4 of 10. The engine math (sampling, events, warp, IK on reachable targets, planted stance lock) is sound and well tested. What a player would see is not: hands float off weapons, Mirrow's arms flap, key and hit poses are skipped by pose stepping, and nothing animates in the game yet.

## Findings

Severity: blocker (stops the metric from being checked or ruins the read), major (visible defect over a pass bar), minor (within the bar but fragile, or a polish issue).
Pose-table numbers come from the generators (`tools/anim/heroes-1.py`, `heroes_2_poses.py`, `units_poses.py`); I list E5 as the owner because E5 owns the loader, `check_anim.py` and the anim test that should catch them. The animators re-run the generators.

### 1. Grip IK targets are out of arm reach: hands float off the weapon (E5, major)
- Measurement (`m6c`, `m6d`, pose step off): frames with a hand more than 1 px from its grip point while the key asks for grip IK. Brannoc attackA 122/190 frames (worst 16.8 px), castR 136/182 (19.1 px), stunned 71/71 (20.2 px), victory 242/242 (18.4 px). Sela idle 292/292 (7.7 px), castW 57/57. Oriel castE 76/89 (18.3 px), victory 121/121 (16.9 px).
- Cause: shoulder-to-grip distance is far beyond the arm: Brannoc attackA@0.6 handR needs 1.113 vs reach 0.450 model units; Oriel castE@0.18 handR 1.328 vs 0.510; Sela idle handL 0.824 vs 0.490. `twoBone` clamps, so the hand stops short.
- Seen in `seq-brannoc-attackA.png`: the shovel stands apart from both hands at t 0.417 and 0.5.
- Fix: check the units of `weaponPos` and `rig.grips` in heroes-1 against the rig (chest space, tiles at sheet scale vs model units), and the origin of the weapon (butt or blade). Then add a test: every grip target in every ik key within 0.98 of arm reach; the hand within 0.5 px of its grip on every frame.

### 2. Brannoc's shovel goes 15 px into the ground at the hit (E5, major)
- Measurement (`m7`): lowest shovel tip in attackA is -15.1 px under the ground at t 0.583 (the hit key); attackHeat shares the key. castQ -1.4 px at t 0.25.
- Seen in `seq-brannoc-attackA.png` t 0.583 to 0.9: the blade runs below the feet.
- Fix: in `heroes-1.py`, lower the swing arc so the blade stops on the ground (tip height 0 to +1 px) at the hit; add a ground-clamp check for the weapon tip to `check_anim.py` (allow it only on death).

### 3. Mirrow's run drops both arms to rest four times per cycle (E5, major)
- Measurement: in `heroes-2.json` mirrow.run, `upperArmL/R` are keyed only at t 0, 0.25 and 0.5 (100 and 120 deg). The keys at 0.0833, 0.1667, 0.3333, 0.4167 do not list them and the clip has no `base` for them, so they fall to rest 0. The arms swing 100 to 120 deg in 83 ms and back. Same trap in mirrow.death `upperArmL/R` at 0.5833 (35 deg between -20 and 150) and sparkslinger.death `foreArmR` at 0.45.
- Seen in `seq-mirrow-run.png`: claws forward at t 0 and 0.25, hanging at 0.083 to 0.167 and 0.333 to 0.417.
- Fix: put `upperArmL/R` into the run `base` or into every key; add a lint to `check_anim.py`: a joint keyed in some keys of a clip and missing in others (with no base) is an error unless the key says so.

### 4. Pose stepping skips keys: 230 of 506 keys sit off the poseHz grid (E5, major)
- Measurement (`m1_keys`, feet off): a key counts as shown when some held pose within one pose period of its time is within 5 deg on every joint. Never shown: 29 keys at 60 fps, 50 at 30 fps, 51 at 50 fps, 28 at 144 fps. At the key's own time, 54 keys are more than 5 deg off at 60 fps. Worst: sparkslinger.attack@0.25 90 deg (slingCord), @0.35 64 deg, @0.15 35 deg; wren.castQ@0.1667 30.7 deg; cindermaw.attack@0.6 26.4 deg; thornback.charge@0.27 16.7 deg; gorrum.victory@0.9167 15.5 deg. Heroes-1 (all keys on the 12 fps grid, poseHz 12) and the rest of Brannoc, Sela, Oriel: 0 misses.
- Cause: holds are sampled at multiples of 1/poseHz from `play()`. Keys in heroes-2 and units.json are on a 12 fps grid while poseHz is 10 (Gorrum, Wren, creeps) or 8 (Cindermaw).
- Fix: either (a) `check_anim.py` requires every key on the unit's poseHz grid (re-time the keys), or (b) the animator samples the first held pose of a span at the key time when a key falls inside it (snap the sample time to the key). Then add the M1 check to `anim.test.mjs` at 30 and 60 fps.

### 5. Hit and release poses never appear on screen for 4 attacks (E5, major)
- Measurement (`m2_events`, played with `warpEventTo` the sim's hit at 35% of the BIBLE interval): the frame where the pose is first within 5 deg of the hit or release key. Never: sparkslinger.attack (at x1 and at a 0.6 interval), oriel.attackB (both), sela.attackA at a 0.6 interval, brannoc.attackB at a 0.6 interval (60 fps), brannoc.attackA and attackB at 0.6 (30 fps). Late: oriel.attackA 58 ms at 60 fps, 75 ms at 30 fps (more than two ticks).
- Cause: impact detection is a regex on the free-text `ref` (`/impact/i`). Wren, Sela, Oriel, Sparkslinger, Bellows Ram hit keys are plain, so the hold is not broken. "impact hold" keys after the hit also match.
- Fix: an explicit `impact: true` (or "key at hitAt/releaseAt") flag set by the generators; the animator also forces a sample exactly at the `hit` and `release` event time. Test: for every attack clip at intervals x1 and x0.6, the hit pose is within 5 deg on the event frame.

### 6. Mirrow key poses do not match the locked pose sheet within 5 deg (E5, major)
- Measurement (`m7`, torso = spine joint to neck joint in the side plane, from vertical): idle@0 (panel 1, 32 deg) shows 41.1 deg (+9.1); run@0 (panel 2, 70 deg) shows 77.7 (+7.7); attackA@0.4725 (panel 3, 55 deg) shows 66.1 (+11.1).
- Cause: the spine and chest tips already lean forward at rest (`spine` tip [0, 0.18, 0.04], `chest` tip [0, 0.2, 0.06]), and the keys add the full sheet angle on top (spine 20 + chest 12 = 32; attackA adds root pitch 8 to 35 + 20).
- Fix: in `heroes_2_poses.py` subtract the rest lean (about 9 deg) from the spine and chest pitch of each panel key, or measure panel angles against the rest stance; add a test that solves FK for each key with a `ref` naming a panel and compares the torso angle with the number in the ref.

### 7. Pose steps are uneven at 30 and 50 fps (E5, minor)
- Measurement (`m3_step`): hold lengths at 30 fps: Brannoc run (12 Hz) 2 and 3 frames alternating (12 and 11 holds); Cindermaw run (8 Hz) 3 and 4; Mirrow run 2, 3 and 5. At 60 fps they are even (5 frames at 12 Hz, 6 at 10 Hz; Cindermaw 7 and 8).
- Fix: on phones at 30 fps use poseHz values that divide the frame rate (10 or 15), or hold for a whole number of display frames (round the period to frames, measured from the actual frame times).

### 8. Feet are not pose-stepped: they move every frame (E5, major)
- Measurement (`m3_step`): during the run and walk cycles a foot moves by more than 0.05 px in model space on 119 of 119 frames at 60 fps, 59/59 at 30 fps, 287/287 at 144 fps, while the body changes only 8 to 12 times per second. The driven swing foot and the leg IK run on every frame in `procedural.js stepDriven`.
- Effect: legs glide smoothly under a body that snaps at 10 to 12 Hz, which breaks ARCHITECTURE's "poses step at poseHz".
- Fix: update the swing targets (and the knee pole) only on pose-step frames and hold them in between; keep the stance foot locked in the world (that part has to run every frame, but it does not move the foot on screen).

### 9. Thornback charge skates along the ground (E5, major)
- Measurement (`m4b`): travel of a foot that the planter calls unplanted but that is within 0.5 px of its lowest height, i.e. a foot dragging over the ground. Thornback charge footL: 4.08 px (30 fps), 4.02 (60), 4.97 (144), 5.59 at 1.4x speed, 3.74 while turning. Sparkslinger walk footR: 2.69 px at 144 fps, 1.41 at 1.4x speed. Everything else at most 0.65 px.
- Fix: raise the swing lift for the charge, or count the low part of the swing as stance (extend beta to cover it). Add this skate measure next to `footSlide` in `measure.js` and the test.

### 10. Planted slide grows 20x from 60 to 144 fps; the test checks only 60 fps (E5, minor)
- Measurement (`m4b`, planted slide): Brannoc 0.04 px (60 fps) to 0.89 px (144 fps), Thornback walk 0.02 to 0.67, Cindermaw 0.02 to 0.59, Bellows Ram 0.08 to 0.51. All still under 1 px, but Brannoc is at 89% of the budget.
- Likely cause: frame-rate dependent smoothing in `animator.js gait` (`a = min(1, dt * 20)`, linear not exponential) and the hip-drop spring in `procedural.js` (`dt * 60`).
- Fix: use exponential smoothing (`1 - exp(-20 dt)`); run `footSlide` at 30, 60 and 144 fps in the test.

### 11. Feet pop when one clip hands over to another (E5, major)
- Measurement (`m4c`): largest single-frame foot move in the world after a switch with the default 0.12 s fade, against the largest frame move while running: Mirrow run to attackA 7.4 px (footR, 0.083 s after) vs 2.5; Sela run to attackA 7.2 px (footR, first frame) vs 2.3; Cindermaw run to idle 4.6 vs 2.4; Brannoc run to idle 3.7 vs 2.3.
- Cause: `play()` calls `planter.reset()` unless `keepFeet`, so the locked stance foot jumps to the keyed foot at once, while the body crossfades over 0.12 s.
- Fix: keep the planted feet locked through the fade and blend each foot from its lock to the new clip's keyed position over the fade time (or until its next lift-off).

### 12. The verlet chain settles in 0.97 s at 30 fps and its speed depends on the frame rate (E5, major)
- Measurement (`m5_settle`, 4 points, 0.15 tile segments, anchor runs 1 s at 5.2 tiles/s then stops; settled = every point within 0.5 px of rest): 0.97 s at 30 fps, 0.48 s at 60 fps, 0.07 s at 144 fps. While running, the tip leads the anchor by 0.76 px (30 fps) instead of trailing. The `spring` default (k 120, d 14, zeta 0.64) passes: 0.43 s to within 0.5 px of a 1-tile kick, 6% overshoot.
- Cause: `createChain` applies `damping` 0.9 and `stiffness` 0.2 per update, not per second.
- Fix: fixed 1/60 s substeps (or per-second constants: damping^(dt*60), 1 - (1 - stiffness)^(dt*60)); test settle time at 30, 60 and 144 fps against 0.5 s.

### 13. No secondary motion is driven anywhere (E5 viewer, EI game; major)
- Measurement: `grep` finds no use of `createChain`, `spring`, `lookAt` or `createRagdoll` outside `engine/anim/` (only the tests). Mirrow's wings and antennae, Wren's robe, Gorrum's moss, Brannoc's and Sela's coats move only by their keys, so their settle time is undefined. HISTORY also lists look-at, lean and recoil springs as not driven.
- Fix: E5 drives the chains and springs in the anim viewer (the rig names them: wing, antenna, coat, robe, moss, tail) so this critic can measure them; EI drives them in `game/view/scene.js` with the animators.

### 14. No unit is animated in the game, so in-game motion cannot be checked (EI, blocker for this critic)
- Measurement: `engine/anim` is imported by `tools/anim.js` and `engine/render/bones.js` only; `game/view/scene.js` has no animator. The testbeds draw primitives that do not move their limbs.
- Fix: EI creates one animator per unit in `view/scene.js` (`play` by sim state, `setGroundSpeed` from the sim speed, `update(dt, { place })`, `warpEventTo` the sim's attack point, bone rows to `render/bones.js`) for at least the stand-in heroes and creeps in `lane-dusk` and `clash-night`, and adds `__hc` hooks to read a unit's clip, time and events, so R0b can capture motion in the game.

### 15. The stand-in rig splits quadruped bodies in two (E5, major)
- Measurement (`m6_sep`, gap between a parent bone tip and its child joint at display scale): Cindermaw spine to chest 18.5 px, Thornback 14.7 px, Bellows Ram spine to chest 11.7 px and chest to neck 9.0 px; table rigs: Gorrum chest to neck 2.2 px, Oriel chest to neck 0.7 px.
- Seen in `seq-cindermaw-run.png` and `seq-bellows-ram-walk.png`: the body draws as two separate blocks with ground between them.
- Fix: in `rig.js standInLayout` (quadruped branch) make the spine tip equal the chest offset ([0, 0, 0.56 L]) and the chest tip equal the neck offset; for Gorrum, make the chest tip end at the neck offset in `heroes_2_poses.py`. Test: every chain gap under 0.5 px.

### 16. Wren's hands never hold the staff (E5, major)
- Measurement (`m6e`): Wren's rig has no `grips` and no key has `ik`, although `design/anim/README.md` says her hands solve by IK to the staff. Distance from handR to the staff segment: idle 3.8 px, attackA mean 3.4 and worst 8.1 px, castQ mean 5.7 and worst 8.3 px.
- Fix: add `rig.grips` (handR at the grip, handL 0.25 above) and `ik` on the two-handed keys in `heroes_2_poses.py`, then cover Wren in the grip test of finding 1.

### 17. The event timing test checks the clip, not the BIBLE interval (E5, minor)
- Measurement (`m2_events`): played without a warp over the BIBLE interval, the hit lands at Brannoc 0.589 s vs 0.560 (+0.88 tick), Oriel 0.500 vs 0.525 (-0.75 tick), Sela +0.12 tick; the others exact. Within one tick, but Brannoc is at 88% of it. The test prints Brannoc 36.8% and passes because it compares the hit with the clip length (1.583 s), not with the interval (1.6 s).
- With `warpEventTo`, the event is delivered on the first frame after the sim time: worst 30 ms at 30 fps, 16 ms at 60 fps. PASS.
- Fix: test `hitAt / length` against 0.35 x the BIBLE interval of the unit (Brannoc 1.6, Sela 1.4, Oriel 1.5, ...), and make Brannoc's clip 1.6 s or move its hit.

### 18. Walk cycles have long flight phases (E5 with the lead, minor)
- Measurement (`anim.test.mjs` gait log): stance duty factor beta and the share of a cycle with both feet off the ground (1 - 2 beta): Barkling walk 0.18 (64%), Sparkslinger walk 0.19 (62%), Sela run 0.23 (54%), Oriel run 0.21 (58%), Mirrow 0.20 (60%), Brannoc 0.27 (46%). A walk has beta above 0.5. The lane creeps "walk" with more time in the air than on the ground.
- Fix (needs the lead's choice, as HISTORY asks): raise the cadence toward the rate cap for creep walks so the stance reaches 0.35 or more, or call these clips runs and re-key them as runs.

## Files

- Report: `games/hollow-crown/log/critic/R0a-CR-motion.md`
- Captures: `games/hollow-crown/log/critic/shots/R0a/seq-{mirrow-run,mirrow-attackA,brannoc-attackA,sela-idle,oriel-castE,sparkslinger-attack,cindermaw-run,bellows-ram-walk,gorrum-run,wren-castQ}.png`, `viewer-brannoc-run-live.png`, `viewer-mirrow-attackA-impact.png`
- Measurement scripts: `games/hollow-crown/log/critic/shots/R0a/scripts/` (run with `node <script>` from that folder; `common.mjs` loads the engine from the repository).
