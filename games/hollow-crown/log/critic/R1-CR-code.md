# R1 CR-code: game build round R1 (packages G1 to G7 and GI, engine through GI)

Critic: CR-code. Date: 2026-12-06. No game, engine or test file was edited.
Logs, shots and the scripts behind every number: `games/hollow-crown/log/critic/shots/R1/cr-code/` (probe scripts in `scripts/`).

## Verdict

Score: 6 of 10.

The match runs end to end with no libraries and no console errors. It survives a context loss in a live match with 0 changed pixels at Low and at High. No file is over 1.5 MB, and every contract export is present.

These fail:
- 6 of 42 test files fail: 1 node file and 5 browser files (20 failed checks of 893).
- The perf gate is still missed: worst median 35.6 ms against 33 ms.
- `shimmer.e2e` has regressed.
- The sim tick allocates again in the real match: 1 to 2 KB a tick in the sim and 8 to 10 KB in the bots, with 1.5 MB spikes.
- A match frame allocates 158 KB.
- A failed map load leaves the player on the loading screen for good, with no message.
- Three `__hc` hooks do nothing in a match.

The working tree has uncommitted edits in `engine/render/*` (`git status`: composite.js, draw.js, gbuffer.js, index.js, shaders/composite.glsl.js). The browser results below are for that tree.

## What ran

| Check | Command | Result |
| --- | --- | --- |
| Node tests, all 18 | `node qa/hollow-crown/<x>.test.mjs` | 17 files pass. **anim 36/37** (finding 7). Others: ability 8/8, ai 9/9, audio 8/8, bots 9/9, contracts 6/6, core 28/28, input 16/16, kits 31/31, level 8/8, light 11/11, map 8/8, mesh 22/22, nav 14/14, render 21/21, rules 18/18, sim 27/27, sound 13/13 |
| Browser tests, all 24 (site on 8765, SwiftShader args, `NODE_PATH=/opt/node-tools/node_modules`) | `node qa/hollow-crown/<x>.e2e.mjs`; perf ran alone at the end | 19 files pass: anim-tool 6/6, audio 7/7, boot 11/11, contracts 3/3, fx 10/10, gl 10/10, hud 26/26, input 22/22, layout 13/13, light 11/11, match 3/3 (winner 0 at 17:52, 41 s wall), model-tool all, places 6/6, screens 9/9, sound 8/8, structures-models all, touch 18/18, ui 9/9. **Fail: perf 8/9, shimmer 4/5, render 14/15, style 11/16, heroes-models 77 ok / 5 failed, units-models 160 ok / 4 failed** |
| G4 bot check | `node qa/hollow-crown/bot.mjs 10 normal 1` | exit 1 (finding 8) |
| Engine names vs ARCHITECTURE 2 | `scripts/apinames.mjs` | 145 of 148 names exported. `drawGBuffer`, `writeBones` and `boneRow` exist only as renderer methods or under other names (finding 15) |
| API.md vs code, `__hc` keys | boot.e2e check 1 and check 4 | pass |
| Game contracts (ARCHITECTURE 8.1) | contracts.test, contracts.e2e | pass |
| Libraries, import graph | `scripts/graph.mjs public/hollow-crown`; grep for URLs and CDN names | 288 modules. 0 non-relative imports, 0 missing targets, 0 external URLs. 1 cycle (finding 16) |
| Stubs left in place | grep for stub/TODO/FIXME/placeholder/"until G"; `scripts/hooks-match.cjs` | 0 TODO or FIXME. GI's stubs are all replaced. Three test hooks do nothing in a match (finding 13) |
| Sim tick allocation, real match | `scripts/tickalloc.mjs` (heapUsed per tick, no-GC ticks only, 256 B baseline of the probe call) and `scripts/heapsample.mjs` (CDP-style sampling, 256 B interval) | Findings 9 to 11 |
| ARCHITECTURE 5 "Sim" target | `scripts/simtarget.mjs` (`--expose-gc`, seeds 1 and 2), `scripts/spikes.mjs` | mean 0.43 to 0.46 ms (pass). Max and heap growth fail (finding 12) |
| Frame allocation in a match | `scripts/frameprof-match.cjs 300 low` | 158.1 KB per frame (finding 14) |
| Context loss in a live match | `scripts/ctxloss-match2.cjs low` and `high`: two twin sessions without loss and one with lose and restore, same seed and the same step and render calls | Low: control 0 px, lost vs control **0 px**. High: control 0 px, lost vs control **0 px**. `gl.getError()` 0, 0 page errors. 300 ticks of play after the restore work. A step and render while the context is lost throws nothing. Shots: `ctxloss-match-{low,high}-{A,A2,B-lost}.png` |
| Map load failure | `scripts/mapfail.cjs` (404 on `ardenmere.json`) | finding 5 |
| File sizes | `find public/hollow-crown qa/hollow-crown games/hollow-crown -size +1500k` | 0 tracked files over 1.5 MB (the 98 over it are all in git-ignored `refs/_raw/`). Largest served file: `heroes-1.json` 238,548 B. `public/hollow-crown` is 3.5 MB in total |
| Ownership | HISTORY "Files" lists of every R1 entry vs BUILD_PLAN "Owns" | 1 breach (finding 17) |

## Findings

### 1. `perf.e2e` still fails on the real fight (GI). Severity: blocker
- Measurement: `perf.e2e.mjs` ran alone after every other suite (match-fight, Low, 640x360, 10 s, 3 runs). The worst median is **35.6 ms** (medians 33.8, 34.2 and 35.6), p95 47.8 ms and max 71.9 ms. The limit is 33 ms.
  - None of the 3 medians is under 33 ms.
  - Draws are 70 at most and triangles 104,992, far under their caps. The cost is per-pixel passes and CPU.
  - GI's HISTORY records 38.4 ms. R0b CR-code finding 1 recorded 36.2 to 37.0 ms. This is the third round with the gate open.
- Fix: GI splits the fight frame per pass with the stand-in CPU timers and with `__hc.stats()`, and records the split in HISTORY. Cut first where GI's own ablation points: the shadow pass on Low and the unit pass. Also remove the per-frame allocation (findings 13 and 14), which adds GC pauses to the p95 and the max. Target a 31 ms worst median, so a 2 ms margin holds from run to run.

### 2. `shimmer.e2e` lane-dusk pan regressed to 3 renderer-only pixels (GI, engine render). Severity: major
- Measurement: the check "lane-dusk pan: the final image changes only where the lit input changed" fails with `3 pixels changed with no lit change within 2 texels (rows {"192":2,"212":1})`. STATUS E2 R0b says `shimmer.e2e.mjs` 5/5, and R0b CR-code finding 2 was a single pixel at row 65.
  - The only render-path changes since then are GI's composite rewrite (unrolled outline, gated crease and rim, the new `unitClean` pass) and the uncommitted edits in `engine/render/*` now in the tree.
- Fix: GI runs `shimmer.e2e` on HEAD~ and on the current tree to find which composite change brings the pixels in. Dump the final, lit and edge values of the 3 pixels and their 2-texel neighborhood for the failing frame pair. Do not widen the 2-texel window.

### 3. `render.e2e` speckle check fails: 5.3% lone unit pixels in lane-dusk (GI, engine render). Severity: major
- Measurement: `render.e2e.mjs` gives 14/15. "unit interiors stay above ink, outlines darker than the inside, speckle under 3%" fails with `lane-dusk: lone unit pixels 5.3%`. STATUS E2 R0b gives 1.4 to 2.6%. GI's HISTORY says the same failure shows with the HEAD composite, so it came in before the composite rewrite but after R0b.
- Fix: GI bisects the R1 render and view changes (G2 recipes at lod 1, `noLowShadow`, `unitClean` as its own pass) on the lane-dusk testbed. Restore 3% or less without loosening the test.

### 4. `style.e2e` fails 5 of 16 on the map frames (G2a hero height, G1 colors, GI pools). Severity: major
- Measurement: `style.e2e.mjs` gives 11/16.
  - `match-lane-dusk` and `match-day`: heroes measure [29, 23] px, median 29, against 20 to 24 px (owner G2a). Creeps pass at a median of 15.
  - `match-lane-dusk`: 51 colors. `match-day`: 68 colors. The cap is 48 (owner G1).
  - `match-lane-dusk` pools: median 2 rings over 137 rays, 3 or 4 rings on 42% (owner GI, engine light).
  - `match-clash-night` passes every check.
- Fix:
  - G2a: fit `displayHeight` to the tallest pose of walk and attack, not only idle, so Brannoc walking is 24 px or less.
  - G1: trim the Day and lane-dusk place palettes so the final frame has 48 colors or fewer after the LUT. Check with `style.e2e`, not only with `palette/build.mjs`.
  - GI (E3): cap overlapping lamp pools so a ray shows 3 or 4 steps.

### 5. A failed map load leaves the player on the loading screen for good, with no message (GI). Severity: major
- Measurement: `scripts/mapfail.cjs` answers `ardenmere.json` with a 404.
  - `main.js:253` reads the body without checking `res.ok`. `JSON.parse` throws, and `main.js:832` only logs `[main] map not loaded`.
  - `#fail` stays hidden, so the title shows as if all were well.
  - Enter x12 reaches `loading`. After 900 more ticks (30 s) the screen is still `loading`, with the progress bar half full (`mapfail-after-enter.png`).
  - `__hc.start()` throws `the map is not loaded yet`.
  - `loadAnimTables` (`main.js:61` to `63`) does not check `res.ok` either.
- Fix: GI checks `res.ok` in both loaders. When the map fails, show the `#fail` note (or a G5 error screen) with a Retry action. PLAY must not go to `loading` while `st.mapReady` is false. Add a check to `boot.e2e` that routes a 404 and expects the message.

### 6. Hero and unit model checks still fail (G2a, G2b). Severity: major
- Measurement:
  - `heroes-models.e2e.mjs`: 77 ok, 5 failed.
    - Mirrow IoU: threeQuarter 0.719, side 0.683 (pass 0.80).
    - Wren: the weapon joint gap is 4.75 px in castQ at 0.1 s (limit 1).
    - Game-camera signature: Oriel 0.082 and Gorrum 0.385 (#798a58 vs #271920; pass under 0.08).
  - `units-models.e2e.mjs`: 160 ok, 4 failed, all Mirefin IoU: front 0.771, threeQuarter 0.661, side 0.662, back 0.640 (pass 0.80).
  - These are the numbers STATUS reports, so nothing has moved since the packages finished.
- Fix:
  - G2a: rework Mirrow's wing span in the side and threeQuarter views. Give Wren's staff a grip socket and ask E5 (through GI) for `rig.grips` on Wren. Bring Gorrum's game-camera body color toward #271920.
  - G2b: rebuild Mirefin's body outline from the locked sheet's silhouette.

### 7. `anim.test` fails: the units-2 table has no BIBLE attack interval for kilnguard (GI for the E5 test, data from G2b). Severity: major
- Measurement: `anim.test.mjs` gives 36/37. `FAIL critic metric: unwarped hit or release at 35% of the BIBLE interval, within one sim tick`, detail `kilnguard: BIBLE interval known`. The units G2b added in `units-2.json` have no entry in the test's interval table. G2b reported the same gap in STATUS.
- Fix: GI (E5 test) adds the BIBLE 5 attack intervals for kilnguard, sporecaster, geode-beetle, lampmoth, cairnback, pebbling and mirefin. Better, read them from `game/content/units.js` so new units need no test edit. G2b then re-times any clip that misses 35%.

### 8. `bot.mjs 10 normal 1` fails on match length and stuck units (G4, with G3 and GI for the sim). Severity: major
- Measurement: exit 1 in 52 s.
  - Match length: 3 of 10 end between 11:00 and 16:00 (need 8). 5 matches run to the 20:00 hard stop, and the mean is 17:57.
  - Stuck: the worst stuck event is 69 s (Thornback, seed 5). Standing still while moving: hero 42 s (Brannoc, seed 5), creep 34 s (Kilnguard, seed 10), neutral 70 s (Thornback, seed 5).
  - Cindermaw is fought in 10 of 10 matches and killed in 0.
  - Casts, buy order and think time (0.061 ms) pass.
- Fix:
  - G3: give Cindermaw HP and damage from a 30 to 40 s kill-time budget, and make the camp leash check the target's distance from home.
  - GI (E7): a pathed chase for creeps and neutrals, and a push-out from blocked cells.
  - G4: rerun on 40 seeds after both land.

### 9. The sim tick allocates again in a real match (GI, engine sim). Severity: major
- Measurement, `scripts/tickalloc.mjs` on the headless match, seed 1. Medians are per no-GC tick, with the probe's own 256 B subtracted:

  | Part | After 3,000 warm ticks | After 15,000 warm ticks |
  | --- | --- | --- |
  | `stepSim` median | 784 B | 1,312 B |
  | `stepSim` mean | about 1.9 KB | about 2.4 KB |
  | `stepSim` max | 26.6 KB | 37.2 KB |

  - No tick allocated 0 B (0 of 897 in both runs).
  - R0b measured 210 to 235 B on the critic's synthetic fight. `sim.test` still passes because it uses that synthetic fight, not the match.
  - `scripts/heapsample.mjs` (ticks 3,000 to 6,000, allocation per tick by function):

    | Function | Allocation per tick |
    | --- | --- |
    | `moveUnit` (`engine/sim/move.js:82`) | 945 B |
    | `recompute` (`engine/sim/stats.js:54`) | 617 B |
    | `pullInto` (`engine/nav/smooth.js:47`) | 557 B |
    | `step` (`engine/nav/astar.js:120`) | 438 B |
    | `stepSim` (`engine/sim/context.js:196`) | 306 B |
    | `engage` (`engine/sim/orders.js:123`) | 305 B |
    | `stepOrders` (`engine/sim/orders.js:150`) | 264 B |
    | `losXZ` (`engine/nav/smooth.js:7`) | 169 B |

  - These functions build no object literals at these lines, so most of this is boxed doubles (heap numbers) and returned temporary arrays in the nav path.
- Fix: GI (E7 and E6 code):
  - Return path and LOS results through preallocated out-arrays.
  - Keep float temporaries in `Float64Array` scratch slots instead of locals that escape.
  - Add a node check that runs `createHeadlessMatch` for 3,000 warm ticks and fails above 256 B a tick. The rule in ARCHITECTURE 0 is "No allocation in the sim tick after warm-up".

### 10. The bots allocate 8 to 10 KB a tick, with a 1.5 MB spike (G4). Severity: major
- Measurement, `scripts/tickalloc.mjs` (bots `think`, seed 1):
  - Median 10,008 B a tick after 3,000 warm ticks and 7,584 B after 15,000.
  - Max **1,453,640 B** and **1,607,920 B** in a single tick.
  - From `heapsample.mjs`:

    | Function | Allocation per tick |
    | --- | --- |
    | `info` (`bots/index.js:59`; it calls `rules.heroInfo`, a new object and `items.map` per hero per tick) | 1,124 B |
    | `think` (`brain.js:217`) | 769 to 842 B |
    | `clearOfBuildings` and `stand` (`bots/index.js:200`, `232`), `Math.hypot` with boxed results | 658 B |
    | `laneState` (`bots/index.js:157`): `new Array(lanes.count).fill(-1)` and `ownTowers = []` every call, plus a `sort` | 582 + 395 B |
    | `missingParts` (`shop.js:32`): a new `Set` and array per call | 343 + 163 B |

  - Think time itself is fine (0.05 to 0.06 ms a tick).
- Fix: G4 reuses the `front` and `ownTowers` arrays (set `.length = 0`), and caches `heroInfo` in a per-bot record updated in place. It replaces `Set` in `missingParts` with a bitmask, and replaces `Math.hypot` with `Math.sqrt(dx*dx+dz*dz)`. G4 also finds the 1.5 MB tick: the heap profile of that one tick will name it (likely a plan or path rebuild). Then add a 2 KB a tick average bound to `bots.test`.

### 11. The rules allocate about 0.5 to 0.9 KB a tick (G3). Severity: minor
- Measurement: `rules.step()` median 872 and 480 B (after 3,000 and 15,000 ticks, before the 256 B probe baseline is taken off) and max 198,712 B in one tick.
  - `cycleInfo` (`rules/index.js:793`) returns a new object every tick from `stepDay` (`:803`), 278 B a tick.
  - `step` (`:834`) uses `for (const r of heroes)` with an iterator, 267 B and 177 B for `next`.
  - `heroInfo` (`:856`) builds an object and an `items.map` array per call, 505 B a tick, called by the bots.
- Fix: G3 writes `cycleInfo` into a reused object (or exposes `night()` and `daylight()` numbers). G3 uses indexed loops in `step`, and adds a `heroInfoInto(id, out)` that fills a caller's object.

### 12. ARCHITECTURE 5 "Sim" target fails on max tick and heap growth (GI, engine sim). Severity: minor
- Measurement: `scripts/simtarget.mjs`, full matches after 3,000 warm ticks, with GC before and after. Tick = bots + `stepSim` + rules.

  | Seed | End | Mean tick | p99 | Max tick | Ticks over 8 ms | Heap growth |
  | --- | --- | --- | --- | --- | --- | --- |
  | 1 | 13:05 | 0.46 ms | 1.47 ms | **31.2 ms** at 10:27 | 3 | 0.97 MB |
  | 2 | 20:00 | 0.43 ms | 1.34 ms | 8.43 ms | 1 | **1.33 MB** |

  - The targets are max under 8 ms and heap growth under 1 MB.
  - `scripts/spikes.mjs` splits the slowest ticks. Seed 2's worst is 18.7 ms, all in `stepSim`. 7 ticks are over 8 ms, and one of them is 8.6 ms in the bots.
  - Caveat: browser suites were running on the same 4 cores during these runs, so part of the max can be contention or GC. The heap growth does not depend on that.
- Fix: GI finds what keeps growing after warm-up (heap snapshot diff at 3:00 and 20:00: likely event logs, path caches or bot memory) and bounds it. Fixing finding 9 removes most of the GC pauses behind the max. Add the ARCHITECTURE 5 numbers as a check in `bot.mjs`.

### 13. Three `__hc` hooks do nothing in a match (GI, G3 for the XP hook). Severity: major
- Measurement: `scripts/hooks-match.cjs`, live match, seed 3.
  - `__hc.spawn('kilnguard', 1, 64, 64)` returns `0`. The unit count stays 29 and no new unit is in `state().units`.
  - `__hc.kill(enemyHeroId)` leaves that hero `alive: true` after 2 ticks.
  - `__hc.level(3)` returns `{ ok: false, reason: 'rules export no xp hook (G3 request)', level: 1 }`.
  - In `game/test.js:64` to `65`, `spawn` and `kill` act on the menu stand-in `world`, not on `m.ctx` (ARCHITECTURE 6 lists them as match hooks).
  - `setTime(240)` and `setMood('night')` do work in the match.
- Fix:
  - GI: in a match, route `spawn` to the rules or the sim (`spawn(kind, props)` on `m.ctx.world` with the unit's kind def) and `kill` to a sim death (`queueDamage` with true damage, or a rules `kill`), so deaths, bounties and fx run.
  - G3: export `giveXp(id, amount)` (the private `addXp` at `rules/index.js:193` already does the work).
  - GI: add a check for each hook to `input.e2e` or `match.e2e`.

### 14. A match frame allocates 158 KB (G5, G6, GI). Severity: major
- Measurement: `scripts/frameprof-match.cjs 300 low`: live match, seed 3, after 2:00 plus 200 warm frames, 300 frames of `step(1)` + `render()`, sampled at 512 B. The total is **158.1 KB per frame**, at 35.1 ms per frame in SwiftShader.
  - By file and line (owner):

    | Owner | File and line | Per frame |
    | --- | --- | --- |
    | GI (E9 code) | `engine/ui/imgui.js` | 26.4 KB |
    |  | `rect` (`:34`): `col(c, a ?? 1)` per rect | 13.3 KB |
    |  | `icon` (`:210`) | 5.3 KB |
    | GI (E9 code) | `engine/ui/frames.js` `drawFrame:50` (`{ ...STYLES[...], ...STATES[...] }` and a `C` closure on every frame drawn) | 14.7 KB |
    | G6 | `game/fx/pen.js` | 13.5 KB |
    |  | `disc:68` | 5.5 KB |
    |  | `hash2:11` | 4.8 KB |
    | G6 | `game/fx/draw.js` `shell:45` | 8.7 KB |
    | G6 | `game/fx/player.js` | 4.8 KB |
    | G5 | `game/ui/widgets.js` | 10.9 KB |
    |  | `dim:44` | 6.0 KB |
    |  | `edgeProgress:49` | 2.1 KB |
    | G5 | `game/ui/minimap.js` `drawMinimap:52` | 6.1 KB |
    | G5 | `game/ui/hud.js` | 5.3 KB |
    | G5 | `hud-layout.js` `hudLayout:67` | 1.8 KB |
    | GI (E2 code) | `engine/render/gbuffer.js` `upload:24` (`subarray` per draw) | 6.3 KB |
    | GI (E2 code) | `engine/render/draw.js` `clear:85` | 4.3 KB |
    | GI (E2 code) | `engine/render/index.js` `fillFrame:207` | 2.3 KB |
    | GI (E3 code) | `engine/light/tiles.js` `lightReach:35` | 2.5 KB |
    | GI | `game/view/scene.js` `draw:656` | 2.8 KB |
    | G2c | `content/models/structures/index.js` `structureLights:36` | 2.6 KB |
    | G1 | `content/moods.js` `placeMood:28` | 2.1 KB |

  - R0b measured the world UI at 7.6 KB and then 0 KB (`render.e2e` "worldui.js 0.00 KB a frame" passes), so the new HUD and fx layers brought it back.
- Fix, each package in its own files, with the goal of under 8 KB a frame in total:
  - GI: hoist the merged frame style per style and state into a table built once. Cache `col()` results per key and alpha. Pass `gl.bufferSubData` with `srcOffset` and `length` instead of `subarray`.
  - G5: reuse the layout object per size and draw `dim` as one checker icon.
  - G6: no closures or arrays inside `disc`, `shell` and `runPart`, and integer math in `hash2`.
  - G2c and G1: write `structureLights` and `placeMood` into reused objects.
  - GI: add a CDP-sampled frame-allocation check on `match-fight` to `perf.e2e`, the way `render.e2e` checks the world UI.

### 15. ARCHITECTURE disagrees with itself and with the code on a few names (GI). Severity: minor
- Measurement:
  - Section 8 gives `createRules(ctx, content) -> { step(), onDeath, onBuy, winner }` and `createBots(ctx, content, difficulty)`. Section 8.1 and the code have `createRules(ctx, content, { size, seed }) -> { setup, spawnHero, step, onBuy, onSell, holdFast, winner, state, ... }` and `createBots(ctx, content, { difficulty, skip, rules, team })`.
  - Section 2.3 names module functions `drawGBuffer`, `writeBones` and `boneRow`. The code has `createGBufferPass` and renderer methods `boneRow` and `writeBones` (`scripts/apinames.mjs`: render 8/11).
  - Section 2.3 gives draw `opts.outline: 'unit'|'world'`, and API.md gives `'unit'|'none'`.
  - BUILD_PLAN names every test `qa/hc/...`, but the folder is `qa/hollow-crown/` (G4 hit this).
- Fix: GI updates ARCHITECTURE 2.3 and 8 to the built names, keeping 8.1 as the source of truth, and replaces `qa/hc/` with `qa/hollow-crown/` in BUILD_PLAN.

### 16. Import cycle in the G5 screens (G5). Severity: minor
- Measurement: `scripts/graph.mjs` finds 1 cycle in 288 modules: `game/ui/screens/index.js -> flow.js -> index.js` (`flow.js:13` imports `SCREENS` from `./index.js`, which re-exports `createFlow` from `./flow.js`). It works only because `SCREENS` is read after both modules have run.
- Fix: G5 passes `SCREENS` into `createFlow(screens, ...)`, or moves `SCREENS` to `screens/list.js` and imports that from both files.

### 17. GI changed E2-owned engine files (GI). Severity: minor
- Measurement: GI's HISTORY entry "GI game integrator, continued (round R1)" lists `engine/render/composite.js`, `index.js`, `draw.js`, `gbuffer.js` and `shaders/composite.glsl.js`. The same files are modified and uncommitted in the tree now.
  - BUILD_PLAN gives `engine/render/*` to E2. GI owns "everything EI owns", which is `index.html`, `engine/API.md`, `engine/debug/*`, `game/main.js`, `game/test.js` and `game/view/*`.
  - The entry says "These engine render files are EI's", which is wrong. The shimmer regression (finding 2) and the speckle failure (finding 3) are in this code.
  - Every other R1 entry stays inside its "Owns" list.
- Fix: in R2 the lead either names GI the owner of the engine packages, because the E packages are closed (write it in BUILD_PLAN), or the render edits go through an E2 request. Either way, `render.e2e` and `shimmer.e2e` must pass before a render edit is committed.

### 18. Smaller test-hook and view shortcuts left in GI files (GI). Severity: minor
- Measurement:
  - `game/test.js:30` reads sim slots with `h.id & 4095` instead of `world.idx(id)`.
  - `game/test.js:28` reports `cycle: m.time() % 300` instead of `ECONOMY.cycle.length`, the value `rules.cycleInfo` uses.
  - `game/view/scene.js:34` is still `TURN_RATE ... // rad/s until GI wires the sim's turn rate`. `hc.give` writes `rec.gold` on `m.rules.heroes` directly.
- Fix: GI uses `m.ctx.world.idx`, `rules.cycleInfo(t).pos`, the sim's turn rate from the kind def, and a rules `giveGold` (ask G3), so the hooks cannot drift from the rules.

## What passed (no finding)

- No libraries: 0 non-relative imports, 0 external URLs, and `index.html` has one inline module.
- No file over 1.5 MB in `public/hollow-crown/`, `qa/hollow-crown/` or tracked `games/hollow-crown/`.
- `engine/API.md` matches the exports and the `__hc` keys (boot 11/11). The ARCHITECTURE 8.1 contracts hold (contracts.test 6/6, contracts.e2e 3/3).
- Context loss:
  - Live match: 0 changed pixels against a twin session at Low and at High.
  - Title and clash-night: 0 changed pixels (boot.e2e). UI batch (ui.e2e).
  - The page calls `preventDefault` on `webglcontextlost` (`engine/gl/context.js:97`).
  - Lighting, fog, UI and meshes rebuild from CPU copies (`main.js:748`).
  - No exception when stepping and rendering while lost.
- `loop.tick` does not allocate (core.test). World UI 0 KB a frame (render.e2e).
- The bots think in 0.061 ms a tick. Mean match tick 0.43 to 0.46 ms.

## Checks I could not run

- No real GPU: GPU pass timers are absent in SwiftShader, and the 60 fps laptop target was not measured.
- No phone, no physical gamepad, no audio listening by a person.
- `bot.mjs 10 series 1` and the 40-seed bot runs were not run.
- `compare.mjs heroes|units|structures` was not run: it stops with `no recipe "<group>"`, as STATUS records (E4 tool gap). The model e2e suites ran the same measures.
- The node tests and the sim probes shared the 4 cores with browser suites (mine and another critic's). The timing numbers in findings 9 to 12 may include contention. The allocation and heap numbers do not depend on it.
- `perf.e2e` ran alone among my jobs, but I cannot rule out other sessions' load.
- The OpenSpec CLI is not installed, so the spec structure is not validated.

## Owner summary

| # | Owner | Severity | Short |
| --- | --- | --- | --- |
| 1 | GI | blocker | perf worst median 35.6 ms > 33 |
| 2 | GI | major | shimmer: 3 renderer-only pixels |
| 3 | GI | major | speckle 5.3% > 3% |
| 4 | G2a, G1, GI | major | style.e2e 11/16 (29 px heroes, 51 and 68 colors, pools median 2) |
| 5 | GI | major | map 404: no message, loading hangs |
| 6 | G2a, G2b | major | Mirrow, Wren, Oriel, Gorrum; Mirefin IoU |
| 7 | GI (E5 test), G2b | major | anim.test kilnguard interval |
| 8 | G4 (G3, GI) | major | bot length 3/10, stuck 69 s |
| 9 | GI | major | sim tick 0.8 to 1.3 KB median |
| 10 | G4 | major | bots 8 to 10 KB a tick, 1.5 MB spike |
| 11 | G3 | minor | rules 0.5 to 0.9 KB a tick |
| 12 | GI | minor | max tick 31 ms, heap +1.33 MB |
| 13 | GI, G3 | major | spawn, kill and level inert in a match |
| 14 | G5, G6, GI (G2c, G1) | major | 158 KB a match frame |
| 15 | GI | minor | ARCHITECTURE names out of date |
| 16 | G5 | minor | screens import cycle |
| 17 | GI | minor | GI edited E2's render files |
| 18 | GI | minor | hard-coded masks and cycle in hooks |
