# R2 CR-perf: Hollow Crown perf critic, round R2

Critic: CR-perf. Date: 2026-12-11. I changed no game, engine or test file.

Build under test: the working tree on top of commit `1ec4ab8c` (26 changed files in `public/hollow-crown/`: GFX-light build, GFX-ground build, GFX-units build and the GFX-perf changes, which have no HISTORY entry yet). For same-machine A/B I served two copies of the game from `git archive` on my own ports: `r1` = commit `abfc1833` (R1 closed) on 8771, `head` = commit `1ec4ab8c` (R2 fix round) on 8772. I stopped both servers at the end.

Machine: 4 cores, SwiftShader (ANGLE Vulkan, Subzero), Playwright from `/opt/node22/lib/node_modules`. Load average 0.9 to 1.9 during my runs. No other browser check ran during the three `perf.e2e` runs (checked before each run). All numbers are SwiftShader CPU milliseconds. A real GPU and a phone were not checked.

Scripts: `log/critic/shots/R2/perf/scripts/` (R1 scripts with a `SITE_URL` option, plus new `live.mjs`, `perfab.mjs`, `same.mjs`). Raw output: `log/critic/shots/R2/perf/raw/`. Shots: `log/critic/shots/R2/perf/` (6 PNG, under 72 KB each).

## Verdict

Score: 5 of 10 (R1: 4).

- Better: on the same machine the R2 tree is about 10 ms faster than `head` and 12 to 25 ms faster than `r1` in `perf.e2e`. Triangles in the fight 213,614 -> 67,014, draws 64 -> 35. Live Low match frames 3 to 12 ms faster. JS garbage 62.4 -> 43.6 KB a frame. No picture change from the view cull or the shadow cache (0 px).
- Still failing: `perf.e2e` worst median 41.6 ms in 3 of 3 runs (limit 33). Composite group 2.1 to 2.8 times its budget share in every scene. G-buffer 1.79 times its share on Low in the fight.
- New risks: the gate scene has a still camera, so the new Low shadow cache hits in every frame. In live play it hits in 0 to 86% of frames at Low and 0 to 2% at High. The gate hides about 8 ms of shadow cost. Water at High is 1.84 times its share after the reflections. Cold start went back over 3 s in 3 of 6 runs.

## 1. `perf.e2e` three times alone

| Run | Medians (3 x 10 s) | Worst median | p95 | Max | High, 117 lights |
| --- | --- | --- | --- | --- | --- |
| 1 | 41.6, 40.9, 41.1 | **41.6** | 58.7 | 74.8 | 71.5 ms, p95 104.4 |
| 2 | 54.0, 52.2, 43.1 | **54.0** | 59.4 | 68.6 | see raw |
| 3 | 41.6, 39.4, 40.5 | **41.6** | 56.6 | 83.7 | see raw |

8 passed, 1 failed in each run. Draws max 35, triangles max 67,014, 36 units and 36 rigs, 53 lights, 20 damage numbers, no page errors. The 54.0 ms run had one slow block (other blocks 43.1 ms); I call it machine noise, but it shows the gate has no margin.

Same-machine A/B, interleaved, `perf.e2e` with `SITE_URL` (two rounds):

| Build | Run medians | Worst medians | High 117 lights | Triangles | Draws |
| --- | --- | --- | --- | --- | --- |
| r1 (abfc1833) | 54.7, 67.8, 52.6 / 51.9, 50.4, 53.6 | 67.8, 53.6 | 86.8, 90.2 ms | 213,614 | 64 |
| head (1ec4ab8c) | 49.9, 45.0, 49.3 / 46.4, 44.6, 52.9 | 49.9, 52.9 | 85.9, 94.7 ms | 156,814 | 64 |
| R2 tree | 38.7, 50.1, 40.2 / 40.6, 37.8, 41.9 | 50.1, 41.9 | 70.4, 67.2 ms | 67,014 | 35 |

Middle run median: r1 53.6, head 49.3, R2 40.6 ms. R2 is about 9 ms better than head and about 13 ms better than r1. R1 critic: 39.4 ms on a faster day. CR-code R2 baseline: 49.3 to 50.6 ms.

Ablation in one page, `perfab.mjs`, match-fight Low, 3 rounds x 8 s, middle median:

| Variant | Medians | Middle |
| --- | --- | --- |
| all on | 41.2, 44.7, 53.4 | 44.7 |
| shadow cache off | 48.2, 52.4, 57.0 | 52.4 (+7.7) |
| view cull off | 45.5, 50.5, 52.5 | 50.5 (+5.8) |
| both off | 53.3, 68.7, 69.6 | 68.7 (+24) |

## 2. Pass shares against ARCHITECTURE 3.2

Method as R1: the R1 stand-in timer (`passes.mjs`, `EXT_disjoint_timer_query_webgl2` faked, each query fenced by a 1 px read). Medians in ms. Sum leaves out `fog` and the new `prep` (prep 0.6 to 0.8 ms). Group 8 is composite + pools + unitClean. A pass is a finding at over 1.25 times its budget share. Budget shares (laptop): shadow 18.5, gbuffer 24.6, light 15.4, water 6.2, effects 9.2, glow 4.6, composite 7.7, upscale 6.2, ui 6.2%.

R2 tree:

| Scene | shadow | gbuffer | light | water | effects | glow | group 8 | upscale | ui | Sum | Frame |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| match-fight Low 640x360 | 0.3 (cached) | **18.3 (44.0%, 1.79x)** | 7.0 | 2.6 | 2.2 | 0.2 | **8.7 (20.9%, 2.7x)** | 1.6 | 0.7 | 41.6 | 50.6 |
| match-fight High 1280x720 | 14.8 (15.3%) | **34.5 (35.6%, 1.45x)** | 12.0 | **8.4 (8.7%, 1.40x)** | 2.4 | 2.7 | **16.0 (16.5%, 2.1x)** | 5.2 | 0.9 | 96.9 | 107.0 |
| match-lane-dusk High 1280x720 | 6.9 (8.8%) | **24.5 (31.3%, 1.27x)** | 10.1 | **8.9 (11.4%, 1.84x)** | 0.8 | 3.2 | **16.9 (21.6%, 2.8x)** | **6.1 (7.8%, 1.26x)** | 1.0 | 78.4 | 91.4 |
| live match 8:00 Low 640x360 | 9.4 (21.1%) | 13.3 (29.9%) | 5.8 | 0.9 | 1.4 | 0.3 | **8.3 (18.7%, 2.4x)** | 1.8 | 3.3 (7.4%) | 44.5 | 51.8 |
| live match 8:00 High 1280x720 | **43.7 (34.3%, 1.85x)** | 31.7 (24.9%) | 11.0 | 2.5 | 2.3 | 3.1 | **18.1 (14.2%, 1.85x)** | 6.5 | 8.5 (6.7%) | 127.4 | 134.2 |

Same scenes, same session, on head and r1 (ms):

| Scene | Pass | r1 | head | R2 |
| --- | --- | --- | --- | --- |
| fight Low | shadow / gbuffer / group 8 | 10.6 / 20.5 / 8.2 | 10.2 / 27.5 / 11.5 | 0.3 / 18.3 / 8.7 |
| fight High | shadow / gbuffer / water / group 8 | 40.7 / 38.0 / 4.8 / 15.1 | 38.6 / 34.9 / 5.1 / 17.0 | 14.8 / 34.5 / 8.4 / 16.0 |
| lane-dusk High | shadow / water / light / group 8 | 34.8 / 4.9 / 7.4 / 14.2 | 33.6 / 5.1 / 7.8 / 15.1 | 6.9 / 8.9 / 10.1 / 16.9 |
| live Low | shadow / gbuffer / group 8 | 11.3 / 19.4 / 7.8 | 9.0 / 17.8 / 8.2 | 9.4 / 13.3 / 8.3 |
| live High | shadow / gbuffer / light / group 8 | 42.7 / 36.7 / 8.0 / 15.3 | 32.6 / 27.7 / 7.9 / 14.4 | 43.7 / 31.7 / 11.0 / 18.1 |

## 3. Live match (seed 1, Brannoc, Normal), `live.mjs`

Single-tick frames with a GPU sync, 120 frames (Low) or 50 frames (High) at each mark. `cached` is the share of frames where the static shadow depth was kept.

| Mark | Low R2 median / p95 | Low head median / p95 | Low cached | High R2 median / p95 | High head median / p95 | High cached |
| --- | --- | --- | --- | --- | --- | --- |
| 1:00 (day) | 40.4 / 55.0 | 41.9 / 61.1 | 34% | - | - | - |
| 4:00 (night) | 35.7 / 44.9 | 43.0 / 60.0 | 63% | 84.4 / 117.9 | 114.3 / 156.7 | 2% |
| 8:00 (night) | 35.7 / 53.1 | 42.8 / 64.5 | 0% | 104.5 / 163.7 | 100.0 / 141.7 | 0% |
| 12:00 (day) | 38.8 / 53.3 | 47.7 / 72.0 | 86% | - | - | - |

Main-thread CPU (CDP profile, 400 frames Low and 150 frames High from 7:10): JS and engine work 2.3 ms (Low) and 2.7 ms (High) a frame, inside the 3.7 ms CPU budget. The rest is the wait for the GPU (`readPixels` 45.2 ms Low, 106.8 ms High). New CPU cost: `viewCull` 0.16 to 0.22 ms, `casterKey` 0.05 ms a frame. The game is GPU-bound in SwiftShader, as in R1.

Picture check (`same.mjs`, live match at 4:00, 8:00, 10:00, 12:00, Low and High): in every frame where two plain draws are equal (control 0 px), view cull, shadow cache and both give 0 px of difference. In the other frames the control itself differs (moving content), so they prove nothing either way.

## 4. Garbage per frame (live match 7:10, Low, `alloc.mjs`, 300 frames, sampling heap profiler)

| Build | Sampled KB a frame | Heap growth KB a frame |
| --- | --- | --- |
| r1 | 60.7 | 80.1 |
| head | 62.4 | 77.3 |
| R2 | **43.6** | 58.2 |

Fixed: `drawFrame` 7.46 KB -> 0, `icon` 1.76 -> under 0.4, `panel` 1.55 -> under 0.4, `subarray` 3.31 -> 1.44. Largest left in R2 (KB a frame): `procedural.js:82` 3.05, `draw.js clear` 2.65, `Math.hypot` 2.65, `moods.js blend` 2.11, `procedural.js stepKeyed` 1.78, `gbuffer.js upload` 1.50, `subarray` 1.44, `tiles.js lightReach` 1.42, `animator.js:141` 1.37, `render/index.js fillFrame` 1.25, `hud-model.js read` 1.12, `ai/influence.js` 1.08, `rules heroInfoInto` 0.90, `ui/art.js drawCrescentSigil` 0.87, `shadow.js fit` 0.80. R1 target for the engine and UI: about 1 KB.

## 5. Cold start to the title (`load.mjs`, 2 rounds, interleaved)

| Build | 1280x720 `__hc.ready` (ms) | 640x360 (ms) | Runs over 3 s | Longest task before title | Title rAF median |
| --- | --- | --- | --- | --- | --- |
| head | 2746, 2733, 2577, 3027, 2764, 2908 | 2813, 2853, 2518, 2915, 2777, 2567 | 1 of 12 | 958 to 1021 ms | 83.2 to 83.3 ms |
| R2 | 2868, 2703, 2970, 3164, 3242, 3025 | 2885, 2892, 2903, 3060, 2821, 2849 | 4 of 12 | 982 to 1241 ms | 66.6 to 66.7 ms |

Load profile of R2 (`loadprof.mjs`, ready at 3292 ms), inclusive: `loadMap` 771, `buildPaletteAtlas` 456 (`buildPaletteLUT` 269), `buildMapScene` **416** (R1: 155), `buildTerrainChunks` 231, audio `bakeAll` 344 (still before the title), `showMapWorld` 339, `createRenderer` 305.

## Findings

### 1. `perf.e2e` still fails: worst median 41.6 ms against 33 ms (GFX-perf). Severity: blocker
- 3 of 3 runs fail: worst medians 41.6, 54.0, 41.6 ms; p95 56.6 to 59.4 ms; max 68.6 to 83.7 ms.
- R2 cut about 9 ms against head on the same machine (middle median 49.3 -> 40.6 ms). The gate still needs about 9 ms more, plus about 8 ms that the still-camera cache hides (finding 2).
- Fifth round with the gate open (R0a, R0b, R1, R2 fix, R2 build).
- Next cuts by size: the G-buffer fragment cost on Low (finding 3) and the composite group (finding 4).

### 2. The gate measures the shadow cache at a 100% hit rate; play gets 0 to 86% at Low and 0 to 2% at High (GFX-perf). Severity: major
- `perf.e2e` match-fight has a still camera, so the Low shadow is 0.3 ms (cached in every frame). Cache off: middle median 44.7 -> 52.4 ms (+7.7 ms).
- Live Low match: 34%, 63%, 0% and 86% of frames cached at 1:00, 4:00, 8:00 and 12:00. At 8:00 the shadow costs 9.4 ms (21.1% of the passes).
- Live High match: 2% and 0% cached. The cause: the light matrix snaps to shadow texels, so a following camera changes it almost every frame (`shadow.js` `sameView()`).
- Fix: the gate must also run with the camera moving (for example a pan of 1 tile a second, or the live match at 8:00), and report both. Do not count the cache gain as a frame-time gain for play. A cache that keeps the depth when the fit moves needs a larger fixed map that scrolls, or a re-projection; measure the hit rate in the live match.

### 3. G-buffer on Low is 1.79 times its budget share in the fight (GFX-ground, GFX-perf). Severity: major
- match-fight Low: 18.3 ms of 41.6 (44.0%; budget 24.6%; line 30.7%). High fight: 34.5 ms (35.6%, 1.45x). lane-dusk High: 24.5 ms (31.3%, 1.27x).
- Triangles in the fight fell 213,614 -> 67,014 (view cull), but the G-buffer fell only 20.5 -> 18.3 ms (r1 -> R2, same session). So the cost is in the fragment shader, not in the vertices. The new ground marks (two value-noise clumps and the staggered blades per pixel, GFX-ground change 2) run in the G-buffer fragment shader.
- Fix: measure the ground pattern on and off on Low. Bake the marks and the clump noise into a per-chunk texture or a vertex attribute at load, or skip the 3-tile clump on Low. Target: G-buffer under 30.7% on Low.

### 4. Composite group still 2.1 to 2.8 times its budget share (GFX-light, GFX-units). Severity: major
- Group 8 (composite + pools + unitClean): fight Low 8.7 ms (20.9%, 2.7x), fight High 16.0 (16.5%, 2.1x), lane-dusk High 16.9 (21.6%, 2.8x), live Low 8.3 (18.7%, 2.4x), live High 18.1 (14.2%, 1.85x).
- No absolute cut: fight Low r1 8.2 -> R2 8.7 ms; lane-dusk High r1 14.2 -> R2 16.9 ms (+2.7 ms). The GFX-light "composite cost cut" (change 1) removed the `pre` copy, but the glow on the material and the unit share mask added cost at High.
- The unit cleanup falls back to the full frame in the fight (boxes over 70%): unitClean 1.4 ms on Low, as before.
- Fix: R1 finding 2 stands. On Low, skip crease and rim and keep the 4-neighbour outline and the LUT. Give each GFX change a before and after composite time at High.

### 5. Water at High is 1.40 to 1.84 times its share after the reflections (GFX-ground). Severity: major
- lane-dusk High: water 4.9 (r1) / 5.1 (head) -> 8.9 ms (11.4%, budget 6.2%). Fight High: 4.8 / 5.1 -> 8.4 ms (8.7%, 1.40x).
- The 14-tap column march (GFX-ground change 10) costs about 3.5 to 4 ms at 1280x720 in SwiftShader. GFX-ground measured it on Low only (3 to 5 ms) and moved it to Medium and High; High has no before number in HISTORY.
- Fix: march fewer taps (for example 6 taps with a 2 px step), or only on water pixels whose column has a lit pixel above (a mask from the glow seed). Target water under 7.75% (1.25 x 6.2%) at High.

### 6. High shadow: two maps on a cache miss, no gain in play (GFX-perf). Severity: major
- On High, a miss draws the static casters into one map and the animated casters into a second map, and the light pass reads both. Hit rate in the live High match: 0 to 2%.
- Live High at 8:00, two A/B rounds: cache on shadow 36.0 and 47.0 ms, cache off 42.8 and 41.9 ms. No measured gain. Shadow is 43.7 ms of 127.4 (34.3%, 1.85x) in the live High match; head 32.6 ms in its run.
- Light pass at High grew: live 7.9 (head) -> 11.0 ms; fight 10.2 -> 12.0 ms (the second shadow tap, the lamp rim and the actor fill of GFX-units). Still inside its share (8.6 to 12.9%).
- Fix: keep the split only when the light matrix is still for N frames; else draw one map. Or measure a smaller map (1024) while the camera moves, as R1 finding 3 said.

### 7. Cold start is over 3 s again in 4 of 12 runs (GFX-ground, GI). Severity: major
- R2 `__hc.ready` at 1280x720: 2703 to 3242 ms (3 of 6 over 3 s); at 640x360: 2821 to 3060 ms (1 of 6 over). Head: 1 of 12 over.
- `buildMapScene` 416 ms (R1 critic: 155 ms): the 4 x 4 bank cell split and the water share field of GFX-ground change 9. `buildPaletteAtlas` 456 ms and audio `bakeAll` 344 ms are still before the title (R1 finding 5, GI, not done).
- Long tasks before the title: 982 to 1241 ms (R1 target: none over 200 ms).
- Fix: cache the bank geometry per chunk or build it after the title. GI: bake the palette LUT offline and bake audio after the first gesture.

### 8. JS garbage 43.6 KB a frame (GFX-perf, GI, G6, G5). Severity: minor
- Down 30% from head (62.4). Target about 1 KB for engine and UI (R1 finding 14).
- Engine (GFX-perf, GI): `procedural.js:82` 3.05, `draw.js clear` 2.65, `Math.hypot` 2.65, `stepKeyed` 1.78, `gbuffer.js upload` 1.50, `subarray` 1.44, `lightReach` 1.42, `animator.js:141` 1.37, `fillFrame` 1.25, `shadow.js fit` 0.80 KB a frame. Game: `moods.js blend` 2.11 (GI), `hud-model.js read` 1.12 and `ui/art.js drawCrescentSigil` 0.87 (G5), `fx/player.js runPart` 0.55 (G6).

### 9. Upscale and UI near the line at High (GI, G5). Severity: minor
- Upscale lane-dusk High 6.1 ms (7.8%, 1.26x). UI live Low 3.3 ms (7.4%, 1.19x), live High 8.5 ms (6.7%).

### 10. GFX-perf has no HISTORY entry (GFX-perf). Severity: minor
- The shadow cache, view cull, pass timers (`debug.passTimes`), and garbage fixes are in the tree with shots in `log/shots/R2/GFX-perf/build/`, but no before and after numbers in HISTORY or STATUS. The lead cannot see what was measured or reverted.

## Passes and fixed since R1

- Draws: fight 35 (R1 64-70), live max 56 Low and 90 High (cap 150). Triangles: fight 67,014 (r1 213,614), live High max 260,644 (cap 400k).
- Main-thread CPU 2.3 to 2.7 ms a frame (budget 3.7).
- Title loop rAF median 83.3 -> 66.6 ms (real mode, 1280x720).
- High with 117 lights: median 67.2 to 71.5 ms (head 85.9 to 94.7, r1 86.8 to 90.2).
- View cull and shadow cache: 0 px change in every stable frame.

## Not checked

- Real GPU (laptop 3.3 ms, 60 fps with 128 lights) and a real phone (30 fps).
- Sim tick max and heap growth in node (R1 findings 6 and 7): no sim change in R2, not run again.
- Fog pass rate (10 Hz): the stand-in timer cannot show it.
- Medium quality: not timed this round.

## Note on the tree

Tracked PNGs under `log/shots/ei/`, `g5/` and `gi/` were already modified when I started (other agents' checks). My scripts write no file under `log/shots/`, so I left them as they were.
