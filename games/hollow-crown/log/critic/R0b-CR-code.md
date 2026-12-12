# R0b CR-code: engine code review after fix round R0a (packages E1 to E9 and EI)

Critic: CR-code. Date: 2026-12-06. No game, engine or test file was edited.
Logs, shots and the scripts behind every number: `games/hollow-crown/log/critic/shots/R0b/cr-code/` (scripts in `scripts/`, reruns in `rerun/`).

## Verdict

Score: 6 of 10. All 12 node suites pass (199 checks). Three browser suites fail, and all three fail the same way on every run:
1. `perf.e2e`: median frame 36.2 to 37.0 ms against the 33 ms limit (4 of 4 runs).
2. `shimmer.e2e`: the lane-dusk pan has 1 renderer-only pixel change (4 of 4 runs).
3. `boot.e2e`: `engine/API.md` does not list 3 new nav exports.

Most R0a findings are fixed. The UI survives context loss. Event payloads are pooled. No file is over 1.5 MB. Commands and events are capped at 4,096. `endFrame` reports lights. World UI allocation fell from 164 KB to 7.6 KB a frame.

## What ran

| Check | Command | Result |
| --- | --- | --- |
| Node tests | `node qa/hollow-crown/<x>.test.mjs`, all 12 | all pass: ability 8/8, ai 9/9, anim 34/34, audio 8/8, core 27/27, input 16/16, level 8/8, light 11/11, mesh 22/22, nav 14/14 (13 s), render 19/19, sim 23/23 (mean tick 0.922 ms, max 2.50 ms; 0 B a tick sampled after 3,000 warm ticks; heap rise 16.2 KB per 1,000 ticks) |
| Browser tests (site on 8765, SwiftShader args) | `scripts/e2e.sh`, all 11 | gl 10/10, render 8/8, **shimmer 4/5**, light 10/10, ui 8/8, audio 7/7, anim-tool 6/6, model-tool 18/18, **boot 9/10**, layout 13/13, **perf 7/8** |
| Reruns of the failures | perf and shimmer 3 more times each (`rerun/`) | perf median 37.0, 36.2, 36.2 ms (fail each time); shimmer 1 px at row 65 each time |
| External imports, cycles | `scripts/graph.mjs public/hollow-crown` | 0 non-relative imports, 0 missing targets, 0 cycles |
| Imports past `index.js` | grep of cross-folder inner imports | 6 left (finding 5); E3's 10 are gone |
| GPU code in node modules | `scripts/closure.mjs` | mesh 20 modules, 0 GPU (fixed); input 47 modules, 35 GPU (finding 4) |
| API vs ARCHITECTURE 2 | `scripts/api.mjs`, `scripts/exports.mjs`, boot API.md check | `createSimContext` still has no `statuses` (finding 10); API.md misses 3 nav names (finding 3) |
| No allocation in `loop.tick` | core.test | pass (tick path 0 B; frame with render 1.15 B) |
| No allocation in the sim tick | sim.test, `scripts/prof.mjs`, `prof-warm.mjs`, `alloc.mjs`, `ev.mjs` | 0 B a tick after 3,000 ticks; 762 B a tick after 300 ticks; 153 B a tick after 1,500 ticks (finding 6) |
| Frame allocation (browser) | `scripts/frameprof.mjs` (30 warm steps), `frameprof-warm.mjs` (600 warm steps) | 120,247 and 59,028 B per step and frame (R0a: 279,954 B); findings 7 to 9 |
| Context loss on the game page | `scripts/lost.mjs`, boot.e2e | `gl.getError()` 0 after restore, 0 errors while lost, title UI intact (shots `cr-code/ctxloss-title-before.png`, `ctxloss-title-after.png`). The 30,807 changed pixels are units and torches: my script steps 3 ticks while lost. boot.e2e: 0 changed pixels on title and clash-night. |
| Stats and logs | `scripts/stats.mjs` | `endFrame().lights` 25 = `__hc.stats().lights` 25; 5,000 commands leave 4,096 commands and 4,096 events |
| File sizes | `find ... -size +1536k`, non-ignored | 0 files over 1.5 MB. Largest in `public/hollow-crown/`: `heroes-1.json` 238,548 B. Folder total 1.8 MB. |
| Ownership | HISTORY "Files" lists of all R0a fix entries vs BUILD_PLAN "Owns" | no package changed a file outside its list |
| Dead code | `scripts/dead.mjs`, grep TODO/FIXME/commented code | 0 TODO, 0 commented-out code; 9 exports with no caller and no test (finding 11) |
| Determinism hygiene | grep `Math.sin/cos/atan2/exp/pow/random` in sim, ai, nav; `Math.random` in engine and game | 0 uses |

## Findings

### 1. `perf.e2e` fails: median frame 36.2 to 37.0 ms (EI, with E2 and E3). Severity: major
- Measurement: `perf.e2e.mjs` (SwiftShader, 640x360, Low, 200 units, 64 lights, 10 s) fails in 4 of 4 runs.
  - Medians: 36.2, 37.0, 36.2 and 36.2 ms. The limit is 33 ms.
  - p95: 45.8 to 50.3 ms. Max: 59.1 to 95.0 ms.
  - Draws are 38 and triangles 59,680, both far under their limits. So the cost is per-pixel pass cost and CPU time, not draw count.
  - `stats.mjs` on lane-dusk: `rendererCpuMs` 7.8 ms and `animMs` 7 ms for 7 rigs.
  - STATUS says `perf.e2e` 8/8 at 32.3 to 33.0 ms. E3's HISTORY entry already records 36.1 ms (old light code) and 36.6 ms (new). The pass was within 1 ms of the limit, and the later E3 and E5 changes (files changed 08:51 to 09:39) pushed it over.
  - This is a done-when of EI (BUILD_PLAN "EI").
- Fix:
  - EI: split the frame with `__hc.stats()` per pass under SwiftShader and record the before and after in HISTORY. Get the median to 31 ms or less, so a 2 ms margin holds across runs.
  - E2: the composite is still 31 to 33% of summed pass time (target 10.4%, STATUS E2).
  - E3: the light pass on Low is +0.5 ms over budget (STATUS E3).
  - EI: make `perf.e2e` run 3 times and report the worst median, so a 1 ms margin cannot pass by luck.

### 2. `shimmer.e2e` lane-dusk check fails, 1 renderer-only pixel (E2). Severity: major
- Measurement: the check "lane-dusk pan: the final image changes only where the lit input changed" fails in 4 of 4 runs with the same output: `1 pixels changed with no lit change within 2 texels (rows {"65":1})`. The other 4 shimmer checks pass (0 of 14,014,815 pixel pairs changed in the 10 s pan).
  - E2's HISTORY entry reports 5/5 and "0 renderer-only changes". The `engine/light/*` files (08:51 to 09:19) and `engine/anim/*` files (09:27 to 09:39) changed after `shimmer.e2e.mjs` (08:45). A change in the lit input reaches a composite, palette or outline step that is not tied to that input.
- Fix: E2 dumps the pixel at row 65 (final, lit, and the 2-texel neighborhood) for the failing frame pair. Then bisect by restoring the E3 files of 08:45 in a scratch copy. If the cause is in the light pass, E2 files the case for E3 in HISTORY. Do not widen the 2-texel window to make the test pass.

### 3. `engine/API.md` misses 3 nav exports, so `boot.e2e` fails (EI owns API.md; E6 added the exports). Severity: major (a done-when check fails)
- Measurement: `boot.e2e.mjs` check 1 fails with `engine/nav/index.js: not documented STEP_BUDGET, refreshAll, REFRESH_BUDGET`. E6 added these in its R0a fix (`nav/index.js` "exports `refreshAll`, `REFRESH_BUDGET`, `STEP_BUDGET`"). E6 lists `nav.test` and `level.test` as its checks but did not run `boot.e2e`, and its HISTORY entry files no API.md request.
- Fix: EI adds the three names to the nav `Exports:` line of `engine/API.md`. Rule for all packages: a package that changes the exports of an `index.js` runs `boot.e2e.mjs` and files an API.md request in HISTORY. E3 did this in R0a (TILE_ROW and POOL_DROP).

### 4. `engine/input` still loads the whole renderer (E9). Severity: minor (R0a finding 5, not fixed)
- Measurement: `scripts/closure.mjs engine/input/index.js` loads 47 modules, and 35 of them are `gl/` or `render/` (every shader included). The chain is `input/touch.js:9` to `ui/layout.js`, then `ui/layout.js:5` imports `lowResSize` from `../render/index.js`. ARCHITECTURE 0 treats input as pure code that runs in node. By contrast, `engine/mesh` now loads 20 modules and 0 GPU modules (fixed).
- Fix: `ui/layout.js` imports `lowResSize` from a pure file (ask E2 for a pure `render/size` entry in the contract), or `computeLayout` takes the low-res size as an argument. `touch.js` takes `MIN_TOUCH_CSS` from `ui/index.js` or `core/config`.

### 5. Six imports still bypass `index.js` (E2, E9, E4). Severity: minor (R0a finding 4, partly fixed)
- Measurement: ARCHITECTURE 0: "A module imports only from `core/` and the `index.js` of the folders it needs". Grep of cross-folder imports to inner files, outside `core/`:
  - E2: `render/particles.js:8` and `render/meshes.js:7` import `../gl/registry.js`. `gl/index.js` exports `track` and `generation`.
  - E9: `input/touch.js:9` imports `../ui/layout.js`.
  - E4: `tools/model.js:12` imports `../engine/render/meshes.js` (`packVertices`, `VERTEX_BYTES`, both exported by `render/index.js`).
  - E4: `mesh/recipe.js:9` imports `../light/ramps.js`. This is on purpose, to keep mesh free of GPU code, but the contract does not allow it.
  - E3's 10 imports from R0a are gone.
- Fix: E2, E9 and E4 (tools/model.js) switch to the `index.js` paths. For `recipe.js`, the lead adds `light/ramps.js` (or a `light/materials.js`) to ARCHITECTURE 0 as a pure entry that may be imported directly.

### 6. The sim tick still allocates for the first 1,500+ ticks of a fight (E7). Severity: minor (R0a finding 2, mostly fixed)
- Measurement: `scripts/prof.mjs` is the V8 sampling heap profiler at a 256 B interval, on the R0a fight (120 creeps, 10 heroes, attack-move, no spawns in the window).
  - After 300 warm ticks: 762 B a tick (R0a: 9,128). The top sites are `resolveDamage` at `combat.js:34` (379 B), `startAttack` at `combat.js:159` (187 B), `armorMult` at `stats.js:20` (67 B) and `spawnProjectile` at `projectile.js:28` (46 B).
  - `prof-warm.mjs`, after 1,500 warm ticks, with 30 units still alive: 153 B a tick, of which `trackStuck` at `move.js:287` is 103 B.
  - `alloc.mjs` (heapUsed per tick, no GC) after 300 ticks: mean 13,956 B with projectiles and 11,408 B without. Only 5 and 3 of 600 ticks allocated nothing.
  - sim.test measures 0 B a tick after 3,000 warm ticks.
  - So "after warm-up" means after 100 s of game time. E7 puts this down to JIT tier-up. The named lines are still the places where numbers get boxed in the lower tier.
- Fix: in `resolveDamage`, `startAttack`, `armorMult` and `trackStuck`, pass numbers through the existing `Float64Array` scratch (as `trig.js` does) instead of as arguments and returns. Add a sim.test case that samples ticks 300 to 900 with a limit (for example under 256 B a tick), so the early match is covered.

### 7. World UI still allocates 7.6 KB a frame in the browser (E2). Severity: minor (R0a finding 6, mostly fixed)
- Measurement: `frameprof-warm.mjs` (scene `fight`, 200 units, 600 warm steps, then 1 step plus 1 frame each). `buildWorldUI` (`render/worldui.js:54`) has a self size of 7,572 B per frame (R0a: 163,662 B). The node test "no allocation per frame" passes because node inlines differently. About 38 B per bar means boxed doubles: `rect(x, y, w, h, c, a)` takes fractional arguments, plus `b.hp ?? 1` and `p[0] - w / 2`.
- Fix: write the rect fields into `W.data` inline in `buildWorldUI`, or pass them through a `Float64Array` scratch. Add a browser check (CDP sampling, as in `frameprof.mjs`) to `render.e2e`.

### 8. The animator allocates about 16 KB a frame with 200 units (E5). Severity: minor
- Measurement: same profile as finding 7, per frame:
  - `reachGrips` (`anim/animator.js:391`, `for (const hand in ik)`): 4,714 B.
  - `update` (`animator.js:129`): 3,531 B.
  - `keyInSpan` (`animator.js:275`): 2,960 B.
  - The closure at `animator.js:227`: 2,396 B.
  - `weights` (`animator.js:120`): 1,516 B.
  - `procedural.js:70`: 1,897 B.
  - `ik.js` `dist` (line 151) and `turnJoint` (line 76): 2,202 B.
  - The total, 19.2 KB, is the largest share of the 59 KB a frame. At 60 fps that is about 1.1 MB/s of garbage, and it adds to the GC pauses behind the 95 ms max frame in finding 1.
- Fix: replace `for...in` over `ik` with a fixed hand list (`HANDS = ['handL', 'handR']`). Hoist the closure at line 227 to module scope. Return numbers from `keyInSpan` and `weights` through a scratch `Float64Array`. Add an anim.test check that samples 1,000 `update` calls on 130 animators with a limit.

### 9. The game view allocates about 10 KB a frame (EI). Severity: minor (R0a finding 7, partly fixed)
- Measurement: same profile, per frame: `draw` (`game/view/scene.js:432`) 3,855 B, `driveUnit` (`scene.js:228`) 2,974 B and `drawUnit` (`scene.js:312`) 2,956 B, for 9,785 B in total. With only 30 warm steps, `drawUnit` is 11,781 B and `driveUnit` 7,517 B. R0a measured 25.5 KB in `scene.js:147` and 18.0 KB in `main.js:161`.
- Fix: check these three sites for numbers passed as arguments or returned, and for literals made per unit. Reuse per-unit records as R0a suggested.

### 10. Contract names still differ in `createSimContext` and replay (E7). Severity: minor (R0a finding 10, E7 part not fixed)
- Measurement: `scripts/api.mjs` reports `createSimContext MISSING statuses`. The ctx has `statusDefs` and `status`, where ARCHITECTURE 2.8 says `statuses`. Replay is `createReplay().record` and `playReplay().each`, where the contract says `record, play`. E7's R0a HISTORY entry neither fixes this nor files a request. (E2's `team` and `alphaCut` were filed as a request and wait on the lead. That part is not a package fault now.)
- Fix: E7 either adds `statuses` (an alias of `statusDefs`) and a `play` name, or files a HISTORY request so the lead changes ARCHITECTURE 2.8. Do it before G3 writes content against the ctx.

### 11. Nine public exports have no caller and no test (E7, E6, E9). Severity: minor (R0a finding 12, partly fixed)
- Measurement: `scripts/dead.mjs` plus grep in `qa/hollow-crown/` (0 matches each):
  - E7: `abilityAt`, `rankAt`, `getBase`, `seenCell`, `visionDiscs` (named in ARCHITECTURE for fog) and `EV_NAMES` (new in R0a).
  - E6: `skipAhead`.
  - E9: `QUAD_BYTES` and `LAYOUTS` (new).
  - Fixed since R0a: `createIconAtlas` now has a test, and `queueCommand` has callers.
- Fix: one node test each for `visionDiscs` (against `stepVision`), `skipAhead` (against `pull`), `abilityAt`, `rankAt` and `getBase`. Remove from the index `EV_NAMES`, `QUAD_BYTES` and `LAYOUTS` unless a G package needs them.

### 12. At speed above 1 the loop runs more than 4 steps a frame (E1). Severity: minor
- Measurement: ARCHITECTURE 2.1 says `loop.js` runs "at most 4 steps per frame", and BUILD_PLAN E1 says "never more than 4 per frame". `setSpeed(k)` sets `maxSteps = 4 * ceil(k)` (`core/loop.js`). A node run with one 250 ms frame gives 4, 8 and 12 steps at speeds 1, 2 and 3. core.test checks speed 1 only.
- Fix: either keep the cap at 4 and let the extra time drop, or file a request so the lead writes "4 x speed" into ARCHITECTURE 2.1. Add a core.test case for speed 2 in either case.

### 13. The UI batch does not heal itself after a context restore (E9). Severity: minor
- Measurement: boot.e2e passes only because `game/main.js:235` calls `ui.batch.rebuild()`. `engine/ui/` contains 0 calls to `generation(gl)`, whereas `render/particles.js:91` checks it. A second UI user (the G5 HUD or the tools pages) that does not call `rebuild()` brings back R0a finding 1, the vanished UI.
- Fix: in `batch.begin()`, compare `generation(gl)` with the generation the batch was built for, and call `rebuild()` when they differ. Add a ui.e2e lose and restore check that does not call `rebuild()` by hand.

## R0a findings: state now
| R0a | Owner | State | Measurement |
| --- | --- | --- | --- |
| 1 UI gone after context restore | EI, E9 | fixed (robustness gap: finding 13) | GL error 0, UI intact, boot 0 px changed |
| 2 sim tick allocates | E7 | mostly fixed (finding 6) | 9,128 to 762 B a tick at 300 warm ticks; 0 B at 3,000 |
| 3 files over 1.5 MB | E3 | fixed | 0 files; E3 comparisons are now JPEG, 193 to 331 KB |
| 4 imports past index.js | E3, E2, E9 | partly fixed (finding 5) | 13 to 6 |
| 5 GPU code in node modules | E4, E9 | E4 fixed, E9 not (finding 4) | mesh 0 GPU modules; input 35 |
| 6 world UI 160 KB a frame | E2 | mostly fixed (finding 7) | 7.6 KB |
| 7 view allocations | EI | partly fixed (finding 9) | about 10 KB |
| 8 logs grow without bound | EI | fixed | capped at 4,096 |
| 9 `endFrame` lights 0 | E2 | fixed | 25 = 25 |
| 10 API deviations | E2, E7 | E2 filed; E7 open (finding 10) | `statuses` missing |
| 11 no `game/view/index.js` | EI | fixed | index exists; 0 direct imports of view files |
| 12 untested exports | E9, E7, E6 | partly fixed (finding 11) | 10 to 9, 3 of them new |

## Checks I could not run or that ran with changes
- `qa/browser/node_modules` does not exist in this container. I ran every browser test with `NODE_PATH=/opt/node-tools/node_modules` (the preinstalled Playwright) and the SwiftShader args. This is the environment, not a package fault.
- GPU pass times (`gpuMs`): SwiftShader has no `EXT_disjoint_timer_query_webgl2`, so I could not measure them. I could not try a real GPU, a phone or a gamepad. Listening needs a person.
- I did not run context loss in `tools/model.html` or `tools/anim.html` in a browser. I only read the code: `model.js` passes `onRestored`, and `anim.js` uses only 2D canvases.
- OpenSpec validation: the CLI is not installed, so I did not run it.
- My R0a profiling scripts warm up for 300 ticks or 30 frames. For findings 6 to 9 I added longer warm-ups (`prof-warm.mjs` 1,500 ticks, `frameprof-warm.mjs` 600 steps) and report both.
- Not a package finding, for the lead: `log/critic/shots/R0b/raw/` (another critic's) holds 112 JSON files of about 1.39 MB each, 125 MB in all. Each file is under the limit, but the folder is large for the PR. BUILD_PLAN writes test paths as `qa/hc/`, while the tests live in `qa/hollow-crown/`.
