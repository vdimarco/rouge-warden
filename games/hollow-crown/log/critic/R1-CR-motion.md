# R1 CR-motion: Hollow Crown game round R1

Critic: CR-motion. Date: 2026-12-06. I did not change any game, engine or test file. `anim.test.mjs` runs `sync.mjs`, which rewrote `game/content/anim/*.json`. The copies came out byte-identical, so `git status` shows no change there.

## What I ran

All scripts are in `log/critic/shots/R1/motion-scripts/`, and their text output is in `log/critic/shots/R1/motion-logs/`.

- **Match harness (node), `match_harness.mjs`.** It runs the real match unchanged: `game/view/match.js` (sim, G3 rules, G4 bots, seed 1, Brannoc, both teams played by bots), `view/mirror.js` and `view/scene.js`.
  - It uses the G2 recipe models at lod 1, as on Low, and the merged pose tables.
  - The fake renderer only records the bone rows the view writes. Joint positions come from those rows, the drawn unit placement and the model display scale (`DISPLAY_HEIGHT` and recipe), at 14 px per tile.
  - Fog is lifted in the harness only, so every unit is measured.
  - Windows measured:
    - 3:00 to 3:20 at 30, 60 and 144 fps (144 fps for 8 s).
    - The first Cindermaw fight, 8:11 to 8:20, at 60 fps.
    - 1:00 to 2:30 at 30 fps for casts, dashes and deaths.
- **Isolated clips**, using the engine animator at the real display scale:
  - `m_iso.mjs`: slide, lift, pose step and joint rate at 30, 60 and 144 fps.
  - `m_duty*.mjs`: gait.
  - `m_sep.mjs`: part gaps at joints, from the real mesh vertices.
  - `m_grip3.mjs`: hand to weapon, as point-to-triangle distance.
- **Data checks:**
  - `casttable.mjs`: castPoint against the table cast events.
  - `fxtimes.mjs`: G6 key times against the sim effect delays.
  - `m_land.mjs`: the sim's attack land tick.
  - `m_unwarp.mjs`: unwarped hit times.
- **Playwright** (headless Chromium with the SwiftShader flags, site on 8765), script `cap_r1.cjs`:
  - The anim viewer.
  - A live bot match (`?test&quality=low`, `__hc.start({hero:'brannoc', bot:true, seed:1})`), fast-forwarded to tick 6470, then stepped one tick per frame for 110 frames, with the low-res buffer and `__hc.anim` of every unit saved each frame.
  - No page errors and no console errors.
- **Images I looked at** (all under 200 KB):
  - `motion-brannoc-casts-x4.png`: Brannoc around his Q (tick 6504) and W (tick 6525), with the clip and its time on each tile.
  - `motion-creep-attack-slide-x4.png`: a unit that keeps its attack clip while it travels.
  - `motion-grips-real-models.png`: vertex plots of the real models. Hands are red and weapons yellow, on a 1 low-res px grid.
  - `motion-viewer-brannoc-attackA.png` and `motion-viewer-wren-castQ.png`: the anim viewer.
  - `motion-match2-000/030/060/090.png`: full frames.
  - The frame data is in `motion-match2-info.json`. The raw buffers (300 MB) were kept out of the repo.

## Checks I could not run

- **Motion clips.** `refs/motion/` still has no clips, only `heroes-2/NOTES.md` and base crops. I judged poses against the tables and the still sheets only.
- **Real models in the anim viewer.** The viewer draws only stick figures and a box stand-in (finding 10). I stepped the clips on the real meshes in node instead.
- **Cast, death, hurt, stunned, recall and victory clips in the match.** The game never plays them (finding 1), so their in-game timing, slide and facing cannot be measured. Effect timing against the cast pose was checked as data only (findings 4 and 5).
- **Joint positions inside the browser.** The page exposes no bone data. I measured positions in node with the game's own view code and checked the browser frames by eye.
- **Hardware.** No real GPU, phone or 144 Hz screen. I simulated 144 fps in node.
- **Other scope.**
  - The Cindermaw spit and quake telegraphs against its clips: there were only 4 boss attacks in my window and no spit or quake.
  - Sela's and Wren's R channels in the match.
  - `anim-tool.e2e.mjs`: not run, because it overwrites the builder's shots.

## Pass bar (BUILD_PLAN "Critics") and result

| Metric | Bar | Result |
| --- | --- | --- |
| Key poses vs table | within 5 deg | In game: PASS for 90 of 91 joints outside IK chains on step frames, with crossfade frames skipped. Sparkslinger slingCord is 14.8 deg off on 145/976 step frames (finding 13). Mirrow against her sheet is fixed: 32.1, 69.7 and 55.1 deg against 32, 70 and 55. |
| Hit and release | within one tick of the sim | 60 fps: 344/349 at +1 tick. 144 fps: 152/153 at +1. 30 fps: FAIL, 320/349 at +2 ticks (finding 3). Casts: FAIL, no cast clip is played (finding 1), and the castPoint misses the table by 1.5 to 17.5 ticks (finding 4). |
| Foot slide | at most 1 px | Isolated hero runs: PASS (0.00 to 0.33 px). In game: FAIL, up to 45.1 px from attack clips that keep playing while the unit travels (finding 2). Isolated Kilnguard walk: 1.70 px at 30 and 60 fps. At 144 fps six clips slide 1.17 to 4.11 px (findings 6 and 7). |
| Pose step at poseHz | visible | Body: PASS. In isolation, 0.0 chest moves between steps; in game, every chest move happens on a frame where some joint steps. Legs: IK re-solves every frame, 22 to 79 changes a second (finding 14). |
| Secondary settle | within 0.5 s | Amplitude is capped at 4.5 deg. Mirrow and Lampmoth wings and antennae stay over 0.5 deg for more than 2 s after 11 of 12 kicks in fights, because they are kicked again (finding 12). |
| Joint separation | 1 px | Most part gaps are within 1 px. Wren's hand is off her staff on 138/146 pose steps, by up to 4.74 px (finding 8). Some part gaps are 1.1 to 6.7 px (finding 9). |
| Effect timing vs cast point | the fx key matches the cast | Brannoc Q (0.4 s), Wren W (0.6 s) and Mirrow W (0.25 s) match the sim delays. Mirrow R does not: the damage lands at the cast tick, the fx impact comes 0.25 s later and the clip hit comes 0.30 s later (finding 5). No cast pose plays under any effect (finding 1). |

**Score: 4 of 10** (R0b: 5).

What is better than R0b:
- The engine and data layers are much better: Mirrow's lean is fixed, attack clips do not skate in isolation, there is no hip bob between steps, and key poses hold in game.
- Most attack hits land within a tick at 60 fps.
- Facing at the hit is right on 354 of 364 hits.
- The Cindermaw attack hits are on time (4/4), with facing within 2 deg and slide 0.

What drops the score:
- The match shows three clips out of the 13 that BIBLE 4 asks for. Casts and deaths have no body motion.
- Attack clips slide across the ground when units walk off.
- At 30 fps, the hit is two ticks after the damage.

## Findings

Severity:
- **blocker**: stops a metric from being checked.
- **major**: a measured defect over a pass bar.
- **minor**: inside the bar but fragile, or polish.

Units are low-res px at the default zoom (14 px per tile) and the real model display scale.

### 1. The match plays only idle, walk/run and attackA: no cast, death, hurt, stunned, recall, victory or attackB (GI, blocker)
- Measurement (`m_cast.mjs`, ticks 1800 to 4500, 30 fps):
  - 35 sim casts (11 abilities) and 0 frames of any `cast*` clip. During the casts the casters were drawn as idle 206 frames, attackA 227 and run 107.
  - 93 kills and 0 death clip frames. A killed unit is last drawn on the tick before its kill (median -1 tick).
  - 8 dash and blink events were drawn in walk or attack clips, at up to 10.3 tiles/s (4.8 px a frame at 30 fps).
- Measurement (`m_match.mjs`, 20 s at 60 fps): about 79,000 unit frames were drawn, and the only clips were `idle`, `run`, `walk`, `attack` and `attackA`. `attackB`, `hurt`, `stunned`, `recall` and `victory` never play.
- Seen in `motion-brannoc-casts-x4.png`: Brannoc casts Q at tick 6504 and W at tick 6525 in `idle` (time 0.03 to 0.70). His body does not move while the coals and the cone fire.
- Cause: `scene.js driveUnit` only knows `attack` (the mirror's `atkSeq`), loco and idle. The mirror drops a unit as soon as `sf.dead` is set.
- Fix (GI):
  - Mirror `castStart`: unit, ability, and `ticks` from the event. Play the ability's `anim` clip, warped so its `cast` or `release` event lands on the sim cast tick, as attacks already do.
  - Keep killed units in the mirror for the death clip length with a `dying` flag, and play `death`.
  - Play `stunned` while `FLAG.STUN` is set, `recall` while recalling, and `hurt` as an additive flinch on `damaged`.
  - Alternate `attackA` and `attackB`.
  - Play Thornback `charge` and the dash clips (Sela `castE`, Brannoc `castR`) while the sim moves the unit.
  - Add a `match.e2e` check: every sim `cast` has an anim `cast` or `release` within one tick, and every `killed` unit is drawn in `death` for at least 0.3 s.

### 2. Attack clips keep playing while the unit walks away, and the feet skate up to 45 px (GI, major)
- Measurement (`m_atkmove.mjs`, 20 s at 60 fps): attack-clip frames with the unit travelling faster than 1 tile/s.

  | Unit | Attack frames travelling | Top speed (tiles/s) |
  | --- | --- | --- |
  | Barkling | 519/6770 (7.7%) | 4.9 |
  | Kilnguard | 422/5492 (7.7%) | 5.6 |
  | Sporecaster | 325/5729 (5.7%) | 4.6 |
  | Sparkslinger | 355/3726 (9.5%) | 5.0 |
  | Oriel | 222/926 (24%) | 5.9 |
  | Gorrum | 126/786 (16%) | 6.1 |
  | Mirrow | 132/1279 (10%) | 7.0 |
  | Sela | 97/1058 (9%) | 6.2 |
  | Lampmoth | 92/258 (36%) | 4.5 |
  | Thornback | 70/140 (50%) | 10.0 |

- Measurement (`m_match.mjs`, `m_trace.mjs`): the worst skate per unit, as foot travel while within 0.5 px of the ground.
  - Kilnguard: 45.1 px. Tick 14751 to 14776, both feet flat for a whole `attack` clip at 4.5 tiles/s.
  - Sporecaster: 34.3 px. Bellows Ram: 20.8 px. Barkling: 10.8 px. Sparkslinger: 9.4 px. Mirrow: 7.1 px (at 144 fps). Sela: 5.1 px.
  - In 20 s, 15/21 Barklings and 21/22 Kilnguards skate more than 1 px.
  - `m_bob.mjs`: these are also the frames where the chest moves on a non-step frame (`stepped:false`). For example, 58 Barkling and 50 Kilnguard frames have their legs re-solving under a held attack pose.
- Seen in `motion-creep-attack-slide-x4.png`: the ground moves under a unit held in `attackA` (time 1.28 to 1.50).
- Cause: `driveUnit` stays in `mode = 'attack'` until `a.done`. It ignores the speed the sim gives the unit after the hit, or after a cancelled windup when the target dies or leaves.
- Fix (GI): leave attack mode when the speed is over 0.5 tiles/s and either the hit or release event has fired or the sim's windup was cancelled (mirror `atkWind[i] < 0` before the land). Crossfade to loco in 0.08 s. Check: rerun `m_atkmove.mjs`. The bar is 0 attack-clip frames above 1 tile/s, and the skate is at most 1 px in `m_match.mjs`.

### 3. Attack hits are drawn 1 tick late, and 2 ticks late at 30 fps (GI, major)
- Measurement (`m_match.mjs`): the anim `hit` or `release` tick minus the sim land tick (melee `damaged` or ranged `projectile`).

  | Frame rate | Hits | +1 tick | +2 ticks |
  | --- | --- | --- | --- |
  | 60 fps | 349 | 344 | 0 |
  | 144 fps | 153 | 152 | 0 |
  | 30 fps | 349 | 24 | 320 |

  - So 92% of the hits at 30 fps break the one-tick bar. The HP bar and the G6 hit spark (sim `damaged`) show 67 ms before the swing connects.
- Measurement (`m_land.mjs`, 4 min of match): the sim lands an attack `windTicks - 1` ticks after its `attack` event. For example, wind 11 lands after 10 ticks (2294/2294) and wind 13 after 12 (1327/1327). `mirror.js` sets `atkPoint = windTicks * dt`, so the view is one tick late by construction. At 30 fps the draw lag adds the second tick.
  - The same off-by-one makes the windup 33.3% instead of 35% for a 1.0 s creep, and `castStart` to `cast` is castPoint - 1 ticks (7 for 0.25 s).
- Fix (GI):
  - Set `atkPoint = (windTicks - 1) * dt` in the mirror, or better, record the sim land tick.
  - Start the warped clip at `atkT` measured from the attack tick, without the `(1 - alpha)` lag at alpha 0.
  - Either decrement the windup from the next tick in `startAttack` / `stepAttacks`, or document `windTicks - 1`.
  - Add a 30 fps case to the timing check.

### 4. Ability castPoint does not match the pose tables (G3, major)
- Measurement (`casttable.mjs`): the table's first `cast`, `release` or `hit` event against `castPoint`.
  - 19 of 22 hero abilities that name a clip miss by more than 1 tick. The worst:

    | Ability | Clip event | castPoint | Off by |
    | --- | --- | --- | --- |
    | `brannoc.r` | land 0.833 s | 0.25 s | +17.5 ticks |
    | `oriel.r` | 0.583 s | 0.25 s | +10 ticks |
    | `gorrum.e` | 0.333 s | 0 | +10 ticks |
    | `mirrow.r` | 0.55 s | 0.25 s | +9 ticks |
    | `gorrum.w` | | | +6 ticks |
    | `gorrum.r` | | | +6 ticks |
    | `brannoc.q`, `brannoc.w`, `sela.w`, `oriel.w`, `mirrow.e`, `wren.e` | | | +4.5 to +5 ticks |

  - Only `oriel.q` (0.0), `sela.e` (-0.5) and `mirrow.w` (+1.5) are close.
  - `sela.r` and `wren.r` name `anim: 'castR'`, but their tables have `castR_in`, `castR_loop` and `castR_out`.
- Warping a clip to the castPoint would squeeze `brannoc.r` 3.3x and `oriel.r` 2.3x, so fixing finding 1 alone does not solve this.
- Fix (G3, with the animators): set `castPoint` to the table event time rounded to ticks (0.417, 0.333, 0.833, ...). Or ask the animators to re-time the keys to the agreed points (BIBLE gives none). Map R to `castR_in`, then `castR_loop` while channeling. Add a `contracts.test` check: castPoint within one tick of the clip's `cast` or `release`.

### 5. Mirrow R: damage, effect impact and clip hit are three different times (G6, major)
- Measurement (`fxtimes.mjs` and the data):
  - `mirrow.r` applies blink and damage at the cast tick (no delay op).
  - The G6 effect draws the streak from 0 to 0.25 s and the wings on the target at 0.25 s.
  - The table's `hit` is at 0.55 s, 0.30 s after castPoint 0.25.
  - So the damage number shows 7.5 ticks before the effect's impact and 9 ticks before the body's.
- The other abilities match the sim:
  - Brannoc Q: fx impact 0.4, sim delay 0.4.
  - Wren W: 0.6 and 0.6.
  - Mirrow W: 0.25 and 0.25.
- Fix (G6, with G3): either put the impact keys of `mirrow.r` at t = 0, with the streak before the cast (on `castStart`), or have G3 add `delay 0.25` before the damage. Then re-time the clip's hit to the same point (finding 4).

### 6. Kilnguard walk slides 1.7 px at 30 and 60 fps (G2b, major)
- Measurement (`m_iso.mjs` and `m_kg.mjs`, isolated at stride speed 4.5 tiles/s, display scale 1.15):
  - Slide 1.70 px at 30 and 60 fps, 4.11 px at 144 fps.
  - The left foot lifts off at height 0.38 px while it has already moved 1.70 px (`t 0.300 L h 0.38 z 79.99`). The stance is 2 frames long.
- The anim viewer's table shows `kilnguard.walk slide 0.00 skate 0.00 pass` (`motion-viewer-brannoc-attackA.png`), so its test misses this contact.
- Fix (G2b, `units2_poses.py`): lift the trailing foot at least 1 px in the first swing pose, or hold it one more pose. Then rerun `m_iso.mjs kilnguard` at 30, 60 and 144 fps.

### 7. Slide grows with frame rate: six clips pass at 60 fps and fail at 144 fps (GI, major)
- Measurement (`m_iso.mjs`, isolated at stride speed), slide in px at 30, 60 and 144 fps:

  | Clip | 30 fps | 60 fps | 144 fps |
  | --- | --- | --- | --- |
  | Thornback charge | 0.00 | 0.91 | 2.97 |
  | Sporecaster walk | 0.00 | 0.82 | 1.85 |
  | Pebbling walk | 0.00 | 0.00 | 1.53 |
  | Bellows Ram walk | 0.09 | 0.67 | 1.31 |
  | Geode Beetle walk | 0.00 | 0.62 | 1.17 |
  | Kilnguard walk | 1.70 | 1.70 | 4.11 |

- The game measures fail the same way: at 144 fps, Sporecaster walk skates 3.41 px (`m_match_144.txt`).
- Cause: the planter releases or catches the foot on a frame, not on a pose step, so the near-ground part of the swing is sampled more often at high frame rates.
- Fix (GI, engine planter): release a planted foot only on a pose step, and hold the swing foot's ground point until it has cleared 0.5 px. Add 144 fps to the viewer table and to `anim.test`.

### 8. Wren's hand is off her staff on 95% of pose steps, and two other heroes' second hands let go (G2a, major)
- Measurement (`m_grip3.mjs`): the hand vertices to the weapon triangles, on the real meshes, over every pose step of every clip except death and victory.
  - Wren handR: 2.43 px in idle, up to 4.74 px in `castQ@0.12`, and over 1 px on 138/146 steps. G2a's own e2e reports the same (4.75 px FAIL). Her table has `grips: { handR: 0 }` only.
  - Oriel handL: 12.70 px in idle, over 1 px on 80/175 steps (grip handL 0.75 is declared).
  - Sela handL: up to 15.14 px (`recall@0.60`), over 1 px on 64/156 steps.
  - Brannoc handL: 8.37 px in `stunned@0.52`, on 15/174 steps.
  - Every main hand (Brannoc, Oriel and Sela handR) is within 0.26 px.
- Seen in `motion-grips-real-models.png`: Wren's red hands sit beside the yellow staff in front and side views.
- Fix:
  - G2a with the heroes-2 animator: give Wren `grips.handR` at the staff and `handL` 0.25 above it, and move the weapon origin to x -0.35 (G2a's own request).
  - Oriel and Sela: either add `ik` keys for handL in idle, run and recall, or say in the table that the off hand is free there. Then rerun `m_grip3.mjs`.

### 9. Some body parts open gaps larger than 1 px at joints (G2b; one G2a, minor)
- Measurement (`m_sep.mjs`): the growth of the closest vertex distance between parts that touch at rest, over every pose step.
  - Brannoc chest to shovel: +6.73 px at `recall@0.02`. That is G2a: the shovel jumps off the back as recall starts.
  - Bellows Ram chest to weapon: +2.16 px (`attack@0.88`).
  - Barkling chest to upperArmL: +1.31 px, and to upperArmR +1.18 px (death).
  - Sporecaster handR and handL to weapon: +1.36 and +1.24 px (death).
  - Cindermaw chest to upperArmR: +1.16 px (`run@0.37`).
  - Geode Beetle upperArmR to foreArmR: +1.09 px (death).
  - All the other touching pairs, 245 of them, are within 1 px.
- Caveat: this is vertex based, so on long boxes it can under-read contact.
- Fix (G2b, G2a): extend the shoulder and weapon mounts (a sphere or a longer box over the pivot), or limit the keyed angle at those keys.

### 10. The anim viewer cannot show the real models (GI, major)
- Measurement: `tools/anim.html` and `anim.js` draw "box-part stand-in, game camera" only (`motion-viewer-brannoc-attackA.png`, `motion-viewer-wren-castQ.png`). There is no recipe path in `anim.js`.
- Impact:
  - G2a's done-when "every clip of the hero plays in the anim viewer on the real model" cannot be checked.
  - The viewer's slide table disagrees with the real-scale numbers (findings 6 and 7).
- G2a asked E5 for this in R1 (HISTORY), and E5 is now GI's.
- Fix (GI): build the unit's recipe with `buildRecipe(rec, { rig, lod })` and skin it with the animator's `rig.solve()`, at `DISPLAY_HEIGHT` scale. Use the same scale for the slide table, and add a 144 fps column.

### 11. Idle and locomotion flicker: half the switches come back within 0.3 s (GI, minor)
- Measurement (`m_thrash.mjs`, 20 s at 60 fps): 160 idle and locomotion switches, of which 76 return within 0.3 s.
  - Barkling: 24 of 48. Sporecaster: 12 of 19. Kilnguard: 11 of 25.
  - Seen in `motion-brannoc-casts-x4.png`, ticks 6487 to 6495: run 0.06, idle 0.07, run 0.02. The clip restarts each time.
- Cause: one threshold (`speed > 0.1`) on a speed that the sim's steering makes jittery.
- Fix (GI): add hysteresis. Enter loco above 0.6 tiles/s, leave below 0.3 tiles/s held for 0.15 s. Keep the loco phase when coming back within 0.3 s.

### 12. Wing and antenna springs are kicked again before they settle (GI, minor)
- Measurement (`m_settle.mjs`, 15 s at 60 fps): after a spring passes 2 deg, the time until it stays under 0.5 deg.
  - Mirrow wingL and wingR: over 0.5 s after 11 of 12 kicks.
  - Mirrow antennae, Lampmoth wings and antennae, and Sparkslinger slingCord: up to 2.0 s, the window's limit.
  - Peak 4.5 deg, the cap.
- Measurement (`m_settle2.mjs`): 88 of 404 Mirrow frames with no turn still had the wing over 0.5 deg.
- Cause: `driveUnit` calls `kick(1)` on every frame of an attack's lag, and a new attack starts every 1.0 to 1.4 s in a fight.
- Fix (GI): kick once per attack start, not once per lag frame. Check: a spring settles under 0.5 deg within 0.5 s of its last kick.

### 13. Sparkslinger slingCord is 14.8 deg off its keys (GI, minor)
- Measurement (`m_keys.mjs`, match at 60 fps): `slingCord` is 14.8 deg off the table at `attack@0.26` and over 5 deg on 145/976 step frames. It is the only joint out of 91 over the bar.
- Cause: the chain turns both its joints by up to 4.5 deg each (`SPRING_CAP`) on top of a keyed attack swing, and the child takes the parent's turn too.
- Fix (GI): cap the chain against the keyed direction of the child joint, not each joint alone, or skip chains on joints the current clip keys.

### 14. Leg IK changes the legs on every frame, not at poseHz (GI, minor)
- Measurement (`m_iso.mjs`, isolated): thigh and shin rotations change at about 26 times a second at 60 fps and 37 to 79 times a second at 144 fps, against poseHz 10 to 12. Examples: Barkling 65/s, Thornback charge 78.6/s, Brannoc 46.5/s.
- The keyed joints step correctly (chest move between steps 0.00 px).
- This trade is how slide stays at 1 px, but ARCHITECTURE 5 says poses step at poseHz.
- Fix (GI or the lead): either document that planted legs are exempt, or solve the legs only on steps and move the body in steps of `speed / poseHz`. The second is visible as a jitter of up to 5 px at 5 tiles/s, so I would keep the exemption and write it down.

### 15. The sim sometimes turns a unit faster than its turn rate (GI, minor)
- Measurement (`m_yaw.mjs`, 20 s at 60 fps): drawn turns faster than 720 deg/s are 0.1% to 1.6% of frames.
  - Mirrow 38/2396, Barkling 24, Kilnguard 18, Sporecaster 16, Gorrum 14.
  - The largest one-frame turns are 87 deg (Sela), 80 deg (Thornback) and 61 deg (Barkling).
- Likely cause: `face()` at cast start and blinks set yaw directly.
- Fix (GI, engine sim): turn through `turnRate` in `face()` too, or let the view ease yaw over 2 frames when a turn is over 30 deg.

### 16. Walks spend 33% to 66% of frames with no foot down (GI with G2b, minor)
- Measurement (`m_duty1.mjs`, isolated, a foot down = within 1 px of its ground):
  - Barkling 33%, Sporecaster 45%, Kilnguard 50%, Sparkslinger 61%, Cairnback 61%, Pebbling 66%.
  - The quadrupeds: Geode Beetle 34%, Bellows Ram 43%.
  - The hero runs: 40% to 62%. The viewer lists stance 0.15 to 0.27.
- At 4.5 tiles/s and a 2.2 to 2.8 px lift, the creeps hop rather than walk.
- Fix (GI, gait picker): for `walk` clips, cap the lift at 1 px so the airborne phase reads as a shuffle at this scale, or raise cadence within poseHz. Report the airborne share in the viewer table.

### 17. A few attacks hit while facing away (GI, minor)
- Measurement (`m_facehit.mjs`): angle between the drawn yaw and the target on the frame of the anim hit.
  - 10 of 364 hits are over 30 deg: Barkling 5 (max 68.8), Kilnguard 2 (53.1), Sela 1 (73.1), Lampmoth 1 (42.7).
  - The median is 0.0 deg for every unit.
- Fix (GI): with finding 15, make the sim finish the turn before the windup counts down, or hold the windup until the unit faces within 30 deg.

### 18. anim.test fails on missing data, not on timing (GI, minor)
- Measurement: `anim.test` is 36/37. The failure is "kilnguard: BIBLE interval known".
- `m_unwarp.mjs`: every units-2 unwarped hit or release is 0.3 to 1.0 ticks from the sim land tick.
  - Kilnguard 0.5, Sporecaster 0.6, Geode Beetle 0.3, Lampmoth 0.7, Cairnback 0.9, Pebbling 0.5, Mirefin 0.8.
- Fix (GI, the owner of the E5 tests): add the INTERVAL entries G2b listed (kilnguard 1.0, sporecaster 1.2, geode-beetle 2.5, lampmoth 1.4, cairnback 1.8, pebbling 1.0, mirefin 1.5).

## What passes (for the record)

- Key poses in the match: 90 of 91 joints outside IK chains are within 5 deg of the table on every step frame after a crossfade.
- R0b findings fixed:
  - Mirrow's lean, finding 9: 32.1, 69.7 and 55.1 deg against the panels' 32, 70 and 55.
  - Attack skate in isolation, finding 6: 0.00 to 0.28 px.
  - Hip bob, finding 5: 0.00 px between steps in isolation.
  - Facing, finding 2: the median is 0 deg at the hit.
  - Spring offsets, finding 3: at most 4.5 deg.
- Cindermaw in the match: 4 of 4 hits within 1 tick, facing within 2 deg, slide 0.00 px.
- Isolated hero runs slide 0.00 to 0.33 px at 30, 60 and 144 fps. Wren and Lampmoth glide as designed.
