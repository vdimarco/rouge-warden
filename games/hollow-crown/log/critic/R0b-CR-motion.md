# R0b CR-motion: Hollow Crown engine round R0, after fix round R0a

Critic: CR-motion. Date: 2026-12-06. I did not change any game, engine or test file.

## What I ran

- `node qa/hollow-crown/anim.test.mjs`: 34/34 pass, with the same numbers as in HISTORY.
- I re-ran the R0a scripts (m1 to m7) on the current code. They are copied to `log/critic/shots/R0b/scripts/`.
- **In-game motion, node.** `scripts/game_harness.mjs` runs the game's own `game/view/scene.js` without changes: the stand-in world, `SCENES`, the animators, springs, chains and look-at. Only the renderer is replaced, by one that records the bone rows the view writes. Joint positions in the world come from those skin matrices, the unit placement and 14 px per tile. 14 px per tile is the default zoom; the browser reports `texelWorld` 1/14.
  - `g2_game.mjs`: event timing, foot skate, and body moves between pose steps.
  - `g4_flip.mjs`: turn-arounds.
  - `g5_springs.mjs` and `g7_chain.mjs`: settle times.
  - `g6_keys.mjs`: in-game joint angles against the table.
  - `g8_facing.mjs`: attacker facing.
  - `g9_steprate.mjs`: per-joint change rate.
  - Scenes: clash-night, lane-dusk and fight, at 30, 60 and 144 fps.
- **Isolated engine runs.** `g3_iso.mjs` and `g3b.mjs` use `createAnimator` with the game's settings.
- **Playwright** (headless Chromium with the SwiftShader flags; site on 8765), script `scripts/cap_r0b.cjs`:
  - In the anim viewer, I captured the Mirrow and Brannoc key poses.
  - In the game, with `?test&quality=low`, I stepped clash-night 75 ticks and fight 20 ticks, one tick per frame (30 fps). I saved the low-res buffer of each frame, plus `__hc.anim`, `__hc.animEvents` and `__hc.events`.
  - There were no page errors in either page.
- I looked at these images:
  - `motion-mirrow-sheet-vs-viewer.png`: `mirrow-poses.webp` above, viewer stick and model below.
  - `motion-brannoc-sheet-vs-viewer.png`.
  - `motion-game-brannoc-turn.png`, `motion-game-mirrow-turn.png` and `motion-game-sela-attack.png`: 5x crops of the low-res frames, one tile per tick.
  - `motion-game-clash-night.png` and `motion-game-fight.png`.

## Checks I could not run

- **Motion clips.** `refs/motion/` is still empty because the fal balance is exhausted. I compared key poses with the tables and the still sheets only.
- **Sheet angles in pixels.** I did not measure angles on `mirrow-poses.webp` myself. The Mirrow numbers below use the panel angles written in the keys' `ref` text. By eye, panel 1 is a crouch of about 30 deg, which fits the ref.
- **Joint positions inside the browser.** The page exposes no joint data, so I measured joint positions in node with the game's own view code (harness above). In the browser I checked event timing (30 fps, one tick per frame) and looked at the frames. I did not measure positions there.
- **`anim-tool.e2e.mjs`.** I did not re-run it, because it overwrites the builder's shots in `log/shots/e5/`.
- **Hardware.** I had no real GPU, phone or 144 Hz screen. I simulated 144 fps in node.
- **Cindermaw display scale.** For Cindermaw I used height 4.3 over its table height (approximate). The game does not spawn it yet.

## Pass bar (BUILD_PLAN "Critics") and result

| Metric | Bar | Result |
| --- | --- | --- |
| Key poses vs table | within 5 deg | Viewer: 2 of 506 keys never shown, 12 off at their own time (finding 10). Mirrow is 7.7 to 11.1 deg off the sheet (finding 9). In game: FAIL. Heads are 40 to 54 deg off on most attack frames (finding 2), and keyed loose parts are 12.7 to 20 deg off on 100% of moving frames (finding 3). |
| Hit and release | within one tick of the sim | Animation vs sim: PASS. 97/97 hits within 1 tick at 30, 60 and 144 fps in node, 16/16 in the browser. Sim vs BIBLE 35%: FAIL, the stand-in hits are 1.6 to 7.4 ticks early (finding 7). |
| Foot slide | at most 1 px | Locomotion: PASS, at most 0.73 px in game. Turn-arounds: FAIL, one-frame foot jumps of 4.8 to 6.8 px and a skate of 7.42 px (finding 1). Attack clips: FAIL, 1.4 to 2.25 px (finding 6). |
| Pose step at poseHz | visible | FAIL. The body moves between steps by up to 2.9 px (finding 5). Wings, scarves, halos and hats change on every frame, up to 143 times a second (finding 4). |
| Secondary motion settle | within 0.5 s | Spring kicks: PASS, 0.10 to 0.19 s. Scarf after a turn: PASS, 0.22 to 0.40 s. Scarf at spawn: FAIL, 0.57 s at 60 fps and 0.95 s at 144 fps (finding 12). |
| Joint separation | 1 px (my bar) | PASS for rigs: every chain gap is 0 px (m6a), and knees and feet never cross (m6b). Hands on grips are within 1 px in every non-death clip. Death clips release the grip by 12.3 to 19.1 px in one step (finding 11). |

Score: 5 of 10 (R0a: 4). R0a blocker 14 is fixed: units are animated in game, and event timing follows the sim. In R0a the engine checks were mostly sound and the game showed nothing. Now the game layer fights the tables:

- Attackers swing with their backs to the enemy.
- Springs push keyed parts 13 to 20 deg off their keys.
- Hip drops and secondary parts break pose stepping.
- Turn-arounds pop the feet.

None of the animators' data requests from R0a were done: `design/anim/` is unchanged since commit e778e861.

## Findings

Severity:
- **blocker**: stops a metric from being checked.
- **major**: a visible defect over a pass bar.
- **minor**: within the bar but fragile, or polish.

Measurements are in low-res px at default zoom (14 px per tile) and game display scale (`KINDS.height / def.height`).

### 1. Turn-arounds pop the feet: the stand-in world flips yaw 180 deg in one tick (EI, major)
- Measurement (`g4_flip.mjs`, clash-night): the largest one-frame move of a foot in the world, at a turn.
  - Barkling #3: 4.80 px at 30 and 60 fps, 4.76 px at 144 fps.
  - Brannoc #11: 6.78, 6.63 and 6.80 px at 30, 60 and 144 fps.
  - Mirrow #23: 2.83 px.
  - Each one is on the frame of the yaw flip (t 1.80, 2.83, 5.40, 8.50 s).
- Measurement (`g2_game.mjs`): the skate measure picks up the turns too.
  - Barkling walk: 4.72 px at 144 fps.
  - Fight Brannoc #6: 7.42 px.
  - Steady walking is at most 0.73 px.
- Seen in `motion-game-brannoc-turn.png`: at tick 54 the whole silhouette and the shovel jump to the other side in one frame.
- Cause, in `createStandinWorld().step`:
  - It sets `yaw = atan2(vx, vz)` right after the velocity flips at `range`.
  - `drawUnit` passes `f.yaw`, not a yaw interpolated from `f.pyaw`.
  - The spawn yaw (team default) also differs from the velocity yaw, so every mover flips on tick 1.
- Fix:
  - EI: give the stand-in world a turn rate. Use the sim's turn rate, or 720 deg/s until E7 is wired. Interpolate yaw with alpha in `drawUnit`, and spawn movers facing their velocity.
  - E5: in `anim.test`, add a 180 deg turn over 0.25 s while running. The check: no planted foot moves more than 1 px in the world in one frame.

### 2. Attackers face away from their target; heads are 40 to 54 deg off the table (EI, major)
- Measurement (`g8_facing.mjs`): the angle between facing and the nearest enemy for the 13 attackers in clash-night is 161 to 180 deg. The nearest enemy is 8.5 to 13.6 tiles away; melee range is 1.6 (BIBLE).
  - Team 0 spawns with yaw -45 deg, which points away from team 1.
- Measurement (`g6_keys.mjs`, clash-night at 60 fps): head angle vs every table pose within one pose period, on pose-step frames.

  | Unit | Worst | Step frames over 5 deg |
  | --- | --- | --- |
  | Sela | 53.9 deg | 232/284 |
  | Wren | 41.4 deg | 226/245 |
  | Sparkslinger | 41.7 deg | 1731/2156 |
  | Bellows Ram | 40.1 deg | 179/233 |
  | Barkling | 40.1 deg | 670/5670 |

  - `lookAt(rig, head, target, 40)` runs into its 40 deg limit because the target is behind.
- Seen in `motion-game-sela-attack.png`: Sela's swing goes toward the camera; the enemy is up and to the right.
- Fix:
  - In `clashNight()`, spawn each attacker facing its target (or turn it at attack start), within its attack range.
  - Call `lookAt` only for the turn left after facing. A unit facing its target turns its head by less than 5 deg.
  - Add a `boot.e2e` check: every attack starts with the target within 30 deg of the facing.

### 3. Springs move keyed joints 13 to 29 deg off their keys (EI, major)
- Measurement (`g6_keys.mjs`, fight at 60 fps, heroes moving at 0.6 to 1.4 tiles/s): keyed loose parts against every table pose within one pose period.

  | Joint | Worst | Step frames over 5 deg |
  | --- | --- | --- |
  | Oriel apron | 20.0 deg | 895/895 |
  | Mirrow antennaL and antennaR | 20.0 deg | 897/897 |
  | Sela coatB | 19.5 deg | 783/791 |
  | Sela coatF, hat and lantern | 18.8 deg | 791/791 |
  | Gorrum mossCap | 18.2 deg | 429/429 |
  | Wren robeF, robeB and halo | 15.5 deg | 139/139 |
  | Mirrow wingL and wingR | 13.9 deg | 474/897 |

  - The tables key these joints: Sela hat, coatF and coatB 66 keys each; Oriel apron 64; Mirrow wings 26 each; Wren robe 47; Gorrum mossCap 14.
- Cause, in `scene.js driveUnit`:
  - The spring target is `-0.06 * fwdAcc - 0.25 * min(2, fwdSpeed)` rad, a steady lean that grows with speed. At the BIBLE move speeds (4.5 to 5.8 tiles/s) it sits at -0.5 rad, which is 28.6 deg off every key, all the time.
  - Mirrow's wings get `0.25 sin(14 t) + 0.1` rad for ever: 14 deg of flap at 2.2 Hz plus a 5.7 deg bias, also at idle and during castE, whose keys open the wings 60 deg.
  - Peak tip offset: wings 4.1 to 4.2 px, Wren robe 2.7 to 2.9 px, Gorrum moss 2.68 px (`g5_springs.mjs`).
- Fix:
  - Make the spring a zero-mean layer around the keyed angle. Drive it from acceleration and turn rate only, with no steady term from speed, and cap it at 5 deg on joints the current clip keys.
  - Or put the lean on unkeyed child joints.
  - Drop the timer flap; Mirrow's flap is in her keys.
  - Check: re-run `g6_keys.mjs` on fight. The bar is no keyed joint over 5 deg on step frames.

### 4. Secondary parts and look-at are not pose-stepped (EI, major)
- Measurement (`g9_steprate.mjs`): rotation changes per second of single joints, against poseHz 10 to 12.

  | Joint | clash-night 60 fps | clash-night 144 fps | fight 60 fps |
  | --- | --- | --- | --- |
  | Mirrow wingL | 59.8 | 143.2 | 60.0 |
  | Sparkslinger scarf1 | 60.0 | 83.9 | (not in scene) |
  | Wren halo | 29.3 | 53.5 | 5.0 |
  | Sela hat | 25.7 | 48.3 | 13.6 |
  | Wren head (look-at) | 15.5 | 18.6 | 0.0 |

  - Keyed-only joints step correctly, for example Mirrow upperArmL at 12.0/s.
- ARCHITECTURE 5 says poses step at `poseHz`. The springs, chains and `lookAt` in `driveUnit` run on every draw.
- Fix:
  - Update the spring, chain and look-at outputs only on the animator's pose-step frames, and hold them in between. E5 must expose `anim.stepped`; HISTORY names it, but `animOf` does not show it.
  - Check: no joint changes more than poseHz times a second at 60 and 144 fps.

### 5. The hip drop moves the whole body between pose steps (E5, major)
- Measurement (`g3b.mjs`, engine animator alone, at the clip's own move speed): the chest joint moves in model space on frames where no joint rotation changes.

  | Clip | Speed | 30 fps | 60 fps | 144 fps |
  | --- | --- | --- | --- | --- |
  | Mirrow run | 5.8 tiles/s | 2.89 px (16.7/s) | 2.28 px | 1.18 px |
  | Cindermaw run | 3.5 tiles/s | 2.87 px | 3.33 px | 3.50 px (32.7/s) |
  | Sela run | 5.59 tiles/s | 1.04 px | 1.30 px | 1.26 px (26.7/s) |
  | Brannoc run | 5.2 tiles/s | 1.23 px | 1.18 px | 1.27 px (31.7/s) |
  | Gorrum run | 5.4 tiles/s | 0.88 px | 1.10 px | 1.13 px |
  | Barkling walk | 4.5 tiles/s | 0.69 px | 1.11 px | 0.98 px |

- In game (`g2_game.mjs`, fight at 60 fps), the largest between-step move:
  - Gorrum 3.99 px.
  - Mirrow 2.89 px, on 18.8 frames a second.
  - Brannoc 2.82 px.
- Cause: in R0a the swing foot was moved onto pose steps (motion 8), but `procedural.js` still lets the hip drop go down at once on any frame. The body bobs at frame rate under a pose held at 10 to 12 Hz.
- Fix:
  - Apply hip drop changes only on step frames, as the held swing foot does. If a landing between steps needs the drop at once, move the landing to the next step, but keep slide at most 1 px.
  - In `anim.test`, add a check: the chest moves at most 0.5 px between steps at 30, 60 and 144 fps.

### 6. Attack clips drag a foot along the ground (E5 with the units animator, major)
- Measurement (`g3_iso.mjs`, unit in place, planting on and off): a foot that moves while within 0.5 px of its lowest height.

  | Clip | Isolated | In game (`g2_game.mjs`) |
  | --- | --- | --- |
  | Barkling attack | 2.24 px (footL) | 1.38 to 2.25 px |
  | Sparkslinger attack | 2.23 px | 1.57 to 2.26 px |
  | Bellows Ram attack | 0.70 to 0.91 px | 1.61 px |

  - Sela and Wren attacks: 0.00 px.
- Cause: the keys move the foot forward about 2.2 px (foot z range 2.24 and 2.17 px) without lifting it 0.5 px. `anim.test` measures slide on locomotion clips only.
- Fix:
  - In `units_poses.py`, either lift the stepping foot at least 1 px in the middle key or keep it in place.
  - Run the skate measure in `anim.test` on every clip of every unit, not only stride clips.

### 7. The stand-in sim does not hit at 35% of the BIBLE attack interval (EI, major)
- Measurement (`scenes.js clashNight`, against BIBLE "Attack windup 35% of the interval" and the clip intervals):
  - Creeps: hit at 0.4 s of 1.4 s (28.6%), 2.7 ticks early; of 1.3 s (30.8%), 1.6 ticks early.
  - Casters: 0.42 of 1.5 s (28.0%), 3.2 ticks early.
  - Siege: 0.875 of 3.2 s (27.3%), 7.4 ticks early.
  - Sela: 0.5 of 1.6 s (31.3%), 1.8 ticks early.
  - Wren: 0.5 of 1.8 s (27.8%), 3.9 ticks early.
  - The intervals are not the BIBLE ones either: Sela 1.6 vs 1.4, Barkling 1.3 or 1.4 vs 1.0, Sparkslinger 1.5 vs 1.2, Bellows Ram 3.2 vs 2.5, Wren 1.8 vs 1.5.
- Animation vs sim passes:
  - In node: 97/97 hits within 1 tick at 30, 60 and 144 fps.
  - In the browser: 16/16, 15 on the same tick.
  - So in game the critic bar (hit at 35% of the interval, within one tick) fails only because of the stand-in numbers.
- Fix: in `clashNight()`, take `attack` = the BIBLE interval and `atkPoint` = 0.35 x interval, or `hitAt` from the unit's clip. Add a `boot.e2e` check that compares each `hit` tick with `attack` tick + 0.35 x interval.

### 8. Testbed units move at 4% to 31% of their move speed, so their legs run in place (EI, major; E5 minor)
- Measurement:
  - Stand-in speeds against the BIBLE and clip speeds:
    - clash-night heroes 0.28 tiles/s, against Brannoc 5.2 and Mirrow 5.8.
    - clash-night creeps 0.21 tiles/s, against 4.5.
    - lane-dusk creeps 0.99 tiles/s.
    - fight heroes 0.6 to 1.4 tiles/s.
  - `setGroundSpeed` stops the playback rate at 0.7 (`g3_iso.mjs`: rate 0.70). The ground covered per cycle against the keyed stride:
    - Brannoc 0.20 of 2.6 tiles (7.8%).
    - Mirrow 0.20 of 2.9 tiles.
    - Barkling in lane-dusk 0.71 of 2.25 tiles (31%).
- Seen in `motion-game-brannoc-turn.png`: a full run cycle while the body moves about one low-res pixel.
- Fix:
  - EI: use the BIBLE speeds in the testbeds (creeps 4.5, siege 4.0, heroes 5.2 to 5.8), with `range` long enough for 2 or more cycles between turns.
  - E5 (minor): below the 0.7 rate floor, blend the stride clip toward idle by speed, or step in place at the clip rate with the stance shortened. Do not cycle at 0.7 x.

### 9. Mirrow's key poses still miss the locked sheet (E5 with the heroes-2 animator, major)
- Measurement (m7 and the `anim.test` log): torso lean, from the spine to the neck, measured from vertical.
  - idle@0: 41.1 deg against panel 1's 32 (+9.1).
  - run@0: 77.7 deg against panel 2's 70 (+7.7).
  - attackA@0.4725: 66.1 deg against panel 3's 55 (+11.1).
  - These are the same numbers as in R0a. `design/anim/heroes-2.json` has not changed since commit e778e861.
- Seen in `motion-mirrow-sheet-vs-viewer.png`: the side stick at idle leans further forward than the panel 1 crouch. The box stand-in at run@0 lies almost flat, where panel 2 keeps the head up above the legs.
- Fix (as in R0a 6): in `heroes_2_poses.py`, subtract the about 9 deg rest lean of the spine and chest tips from each panel key, re-run `sync.mjs`, and make the `anim.test` torso check fail above 5 deg.
- The same log shows two panel-1 refs that are far off: attackA@1.35 (+34.1) and castR@0.9 (+39.1). Either correct their `ref` text or the poses.

### 10. Two keys are never shown and 12 are off at their own time (E5 with the animators, minor)
- Measurement (m1 at 60 fps):
  - 2 of 506 keys are never shown within 5 deg:
    - gorrum.run@0.0833: best 20.0 deg (shinL).
    - thornback.charge@0.09: best 50.0 deg (foreArmR).
  - 12 keys are off at their own time. The worst are:
    - mirrow.castE@0.35 wingL: 30.0 deg.
    - gorrum run: 20 deg.
    - wren.castR_in@0.3333 robeF: 6.0 deg.
  - 230/506 keys are off the poseHz grid.
- Fix: re-time the two keys to at least one pose period after the key before (R0a request, not done). In `check_anim.py`, add a lint for keys closer than one pose period.

### 11. The grip data is still out of reach, and death clips drop the grip in one step (E5 with the heroes-1 and heroes-2 animators, minor)
- Measurement (m6 c, m6 e): hands are within 1 px of their grip on every frame of non-death clips. The engine bends the weapon to fit, so the drawn weapon is not the table's weapon; HISTORY counts 233 of 359 keyed grips out of reach.
- Death clips let go in one frame:
  - Brannoc death@0.183 handL: 12.26 px.
  - Sela death@0.100 handL: 16.52 px.
  - Oriel death@0.767 handR: 19.10 px.
- Wren still holds the staff with the right hand only; handL is not on the staff in any key.
- Fix:
  - `heroes-1.py`: bring the grips inside 0.98 of arm reach.
  - Ease the IK weight to 0 over one or two pose steps at the release key.
  - `heroes_2_poses.py`: give Wren `rig.grips.handL` and handL IK.

### 12. A chain settles slowly after spawn, and slower at higher frame rates (EI, minor)
- Measurement (`g7_chain.mjs`, Sparkslinger scarf tip in lane-dusk, settled = within 0.5 px of its walking state 1 s later):

  | Event | 60 fps | 144 fps | 30 fps |
  | --- | --- | --- | --- |
  | Spawn turn, t=0.03 | 0.57 s (peak 3.0 px) | 0.95 s (peak 2.8 px) | not seen (the first frame has no time step) |
  | Later turn, t=3.57 | 0.40 s | 0.22 s | 0.27 s |

  - The bar is 0.5 s.
- Fix:
  - In `makeSlot`, start each chain at its hanging rest (`B3` direction from the joint). Today it starts from the rig rest.
  - Check settle from spawn at 30, 60 and 144 fps.

### 13. The animation's hit is drawn one tick before the sim's hit (EI, minor)
- Measurement (`g2_game.mjs`): anim hit tick minus sim hit tick.
  - 144 fps: -1 on 55/97 hits, 0 on 42.
  - 60 fps: -1 on 16/97.
  - 30 fps: 0 on 89 and +1 on 8.
  - All are within the bar.
- Cause: the attack clip is caught up to sim time (`udt = atkT`), but positions are drawn one interpolation step behind (alpha), so the strike pose comes up to one tick before the sim's hit tick.
- Fix: advance the clip on the drawn time, `atkT - (1 - alpha) * dt`, so the hit pose and the sim hit share a tick at every frame rate.

### 14. Walk cycles still spend most of the time with both feet in the air (lead and E5, minor; open from R0a 18)
- Measurement (`anim.test` gait log): stance duty factor 0.16 to 0.35. For example, Barkling walk is airborne for 64% of its cycle.
- Fix: the lead chooses the creep walk cadence (R0a request, open).

## What R0a fixed (checked again)

- R0a 1, 2, 3, 4, 5, 7, 8, 9, 10, 11, 12, 15, 16 and 17: the engine fixes hold, with the R0a numbers in HISTORY. Three exceptions:
  - 3 and 16 are fixed only in the loader. The data still lacks the Mirrow arm keys and Wren's left hand.
  - 8 is fixed for the swing foot but not the hips (finding 5).
- R0a 13 (secondary motion driven): done in the game, but with the defects in findings 3, 4 and 12.
- R0a 14 (blocker): fixed. `__hc.anim` and `__hc.animEvents` work, and 25 rigs are animated in clash-night.

## Files

- Report: `games/hollow-crown/log/critic/R0b-CR-motion.md`
- Captures in `games/hollow-crown/log/critic/shots/R0b/`:
  - `motion-mirrow-sheet-vs-viewer.png`
  - `motion-brannoc-sheet-vs-viewer.png`
  - `motion-game-brannoc-turn.png`
  - `motion-game-mirrow-turn.png`
  - `motion-game-sela-attack.png`
  - `motion-game-clash-night.png`
  - `motion-game-fight.png`
  - `motion-viewer-page.png`
  - Raw frames and hook dumps in `raw/`.
- Measurement output: `g2-*.txt`, `g6-*.txt`.
- Scripts in `shots/R0b/scripts/`. Run them with `node <script>` from that folder.
  - In-game harness: `game_harness.mjs`, then `g2_game.mjs <scene> <seconds> <fps list>`, `g4_flip.mjs`, `g5_springs.mjs`, `g6_keys.mjs`, `g7_chain.mjs`, `g8_facing.mjs` and `g9_steprate.mjs`.
  - Engine only: `g3_iso.mjs` and `g3b.mjs`.
  - Captures: `cap_r0b.cjs` (needs the site on 8765), then `python3 compose.py`.
  - R0a scripts: m1 to m7.
