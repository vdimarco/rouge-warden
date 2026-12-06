# R0a CR-code: engine code review (round R0, packages E1 to E9 and EI)

Critic: CR-code. Date: 2026-12-06. No game, engine or test file was edited.
Logs, shots and the scripts behind every number: `games/hollow-crown/log/critic/shots/R0a/cr-code/` (scripts in `scripts/`).

## Verdict

Score: 6 of 10. Every test suite passes (12 node, 11 browser). There are no libraries, no external imports and no import cycles, and the ARCHITECTURE API names are almost all present. Four things miss the pass bar or the contract:
1. After a WebGL context restore, the whole UI is gone on the game page.
2. The sim tick allocates on every tick, against ARCHITECTURE 0 ("No allocation in the sim tick after warm-up").
3. Two committed files are over 1.5 MB.
4. 13 imports bypass the folder `index.js` rule.

## What ran

| Check | Command | Result |
| --- | --- | --- |
| Node tests | `node qa/hollow-crown/<x>.test.mjs` for all 12 | all pass: ability 8/8, ai 8/8, anim 23/23, audio 8/8, core 27/27, input 14/14, level 8/8, light 10/10, mesh 17/17, nav 12/12 (13.4 s), render 14/14, sim 18/18 (mean tick 0.798 ms, max 3.54 ms; heap growth 27 KB) |
| Browser tests (server on 8765, SwiftShader) | `node qa/hollow-crown/<x>.e2e.mjs` for all 11, `SHOTS` set to the critic folder | all pass: gl 10/10, render 8/8, shimmer 4/4, light 8/8, ui 7/7, audio 7/7, anim-tool 6/6, model-tool all, boot 7/7, layout 13/13, perf 6/6 (median 30.3 ms, p95 41.1 ms, 30 draws, 63.7k tris) |
| External imports, cycles | `scripts/graph.mjs` | 0 non-relative imports, 0 missing targets, 0 module cycles, no folder-level cycles |
| API vs ARCHITECTURE 2 | `scripts/api.mjs`, `scripts/exports.mjs`, name scan | 250 call names in ARCHITECTURE 2: 249 found in code (only `drawGBuffer` missing, which is internal); object shapes of loop, events, rng, pool, world, hash, nav grid, pathfinder, influence, moods, renderer, lighting, audio, animator match; deviations in findings 9 and 10 |
| No allocation in `loop.tick` | core.test (E1) | pass: the loop's tick path does not allocate |
| No allocation in the sim tick | `scripts/alloc.mjs`, `scripts/prof.mjs`, `scripts/ev.mjs` | fails (finding 2) |
| File sizes | `find ... -size +1536k` | 2 non-ignored files over 1.5 MB (finding 3); `public/hollow-crown/` is 1.7 MB in total and its largest file is 238 KB |
| Ownership | HISTORY file lists vs BUILD_PLAN "Owns" | no file outside its package's list |
| Dead code | `scripts/dead.mjs`, grep for TODO, FIXME and commented-out code | none found; 10 exports are used nowhere (finding 12) |
| Context loss | `scripts/lost.mjs` on `/hollow-crown/?test` | fails (finding 1) |
| Determinism hygiene | grep `Math.sin/cos/atan2/exp/pow/random` in sim, ai and nav | 0 uses |

## Findings

### 1. UI vanishes after a WebGL context restore (EI, with E9). Severity: blocker
- Measurement: `scripts/lost.mjs` loads `/hollow-crown/?test` at 1280x720, calls `WEBGL_lose_context.loseContext()`, then `restoreContext()`, then `__hc.render()`. Results:
  - 131,550 of 921,600 canvas pixels changed. The title, the subtitle, all four menu buttons and the footer are gone.
  - `gl.getError()` returns 1282 (INVALID_OPERATION).
  - The console shows 26 warnings, among them `useProgram: object does not belong to this context`, `uniform2f: location is not from the associated program`, `bufferSubData: buffer overflow` and `bindVertexArray: object does not belong to this context`.
  - Shots: `shots/R0a/cr-code/ctxloss-title-before.png` and `ctxloss-title-after.png`.
  - The 3D scene comes back correctly. Only the UI batch is broken. The failing calls match `engine/ui/batch.js` lines 140 to 149 one for one: useProgram, uniform2f, two uniform1i, bufferSubData, bindVertexArray.
- Cause:
  - `game/main.js` line 201 (`renderer.onRestored`) restores lighting and fog but never calls `ui.batch.rebuild()`.
  - `engine/ui/batch.js` keeps its `prog`, `vao` and buffers and never checks `generation(gl)` from `engine/gl/registry.js`.
  - Neither `render.e2e` nor `gl.e2e` covers context loss on the game page with UI.
- Fix:
  - EI: in `onRestored`, call `ui.batch.rebuild()`, plus `rebuild()` on any icon atlas.
  - E9: in `batch.begin()`, compare `generation(gl)` with the generation the batch was built for, and rebuild when they differ, so the batch heals itself.
  - EI: add a lose and restore step to `boot.e2e.mjs` that compares the title screen before and after (0 changed pixels) and asserts `gl.getError() === 0`.

### 2. The sim tick allocates every tick (E7). Severity: major
- Measurement:
  - `scripts/prof.mjs` runs the sim.test fight scenario (120 creeps, 10 heroes, attack-move) for 600 ticks after 300 warm-up ticks, with no spawns inside the window, under V8 sampling heap profiling (256 B interval, minor-GC objects included). It records 9,128 bytes allocated per `stepSim`. The top sites are `move.js:246` `resolve` (3.6 KB per tick), `orders.js` `stepOrders` (2.0 KB), `move.js:239` `invMass` (1.4 KB), `combat.js:33` `resolveDamage` (0.6 KB) and `combat.js:150` `startAttack` (0.3 KB).
  - `scripts/alloc.mjs` measures heapUsed around each `stepSim` with a 256 MB semi-space, so no GC runs during the window. The mean is 50.8 KB per tick with 200 projectiles and 30.1 KB without. Only 17 of 600 ticks allocated nothing.
  - `scripts/ev.mjs` counts 6.92 event objects per tick (attack 930, damaged 813, projectile 150, projectileHit 145, killed 39 over 300 ticks).
  - 21 `ctx.events.emit(type, { ... })` calls build a fresh object literal (`combat.js` 48, 68, 124, 145, 158, 189; `projectile.js` 65, 90; `orders.js` 227, 256; `move.js` 236; `context.js` 112, 164; `ability.js` 423, 438, 465, 490, 566, 711, 769, 777).
  - The E7 test "no heap growth over 1 MB" runs `gc()` before reading the heap, so it measures memory kept, not memory allocated. It cannot catch this.
- Fix:
  - Emit events from a pooled typed record: for example `emit(type, a, b, c, d)` with numeric fields into a ring of preallocated objects or parallel typed arrays, read during `flush`.
  - Remove the double boxing in `resolve` and `invMass`: keep the per-pair values in locals or the existing `M.nT` scratch, so they are not returned as heap doubles across calls.
  - Change the heap test to the E1 method (core.test: no `gc()` between the two readings, a long warm-up, and a bound such as under 64 KB over 1,000 ticks), or add a sampling-profiler check.

### 3. Two committed log files over 1.5 MB (E3). Severity: major (pass bar: "no file over 1.5 MB")
- Measurement:
  - `games/hollow-crown/log/shots/e3/e3-day-vs-mood-2-day.png` is 2,102,377 B.
  - `e3-dusk-vs-mood-3-dusk.png` is 1,578,290 B. The limit is 1,572,864 B.
  - Both are written by `qa/hollow-crown/light.e2e.mjs`, and `.gitignore` does not cover them. (The 76 oversized files under `refs/_raw/` are ignored and are not counted.)
- Fix: write the mood comparisons as WebP or JPEG (`shots.mjs` already writes JPEG under 1.5 MB), or downscale the reference half. Add a size assert to `light.e2e.mjs`.

### 4. Imports that bypass `index.js` (E3, E2, E9). Severity: minor
- Measurement: ARCHITECTURE 0 says "A module imports only from `core/` and the `index.js` of the folders it needs". `scripts/graph.mjs` finds 13 cross-folder imports of inner files:
  - E3: `light/fog.js` imports `gl/shader.js`, `gl/target.js`, `gl/buffer.js` and `gl/fullscreen.js`. `light/lightpass.js` imports `gl/shader.js`, `gl/texture.js` and `gl/fullscreen.js`. `light/shadow.js` imports `gl/texture.js` and `gl/target.js`. `light/index.js` imports `gl/target.js`. That is 10 imports.
  - E2: `render/particles.js` and `render/meshes.js` import `gl/registry.js`, although `gl/index.js` re-exports `track` and `generation`.
  - E9: `input/touch.js` imports `ui/layout.js`.
- Fix: import from `../gl/index.js` and `../ui/index.js`. Every name used is already re-exported.

### 5. Node-pure modules pull in GPU code (E4, E9). Severity: minor
- Measurement (`scripts/closure.mjs`):
  - `engine/mesh/index.js` loads 34 modules, 15 of them from `gl/` and `light/` (lightpass, shadow, fog and others). The only reason is `import { MATERIALS } from '../light/index.js'` in `mesh/recipe.js` line 9.
  - `engine/input/index.js` loads 47 modules, 35 of them renderer or GL (the whole `engine/render`, all shaders included). The chain is `input/touch.js` to `ui/layout.js` to `render/index.js`, used only for `lowResSize`.
  - ARCHITECTURE 0 lists `engine/mesh` as pure code that runs in node. It works today only because no GPU module touches the DOM at load.
- Fix:
  - E3: move `MATERIALS` to a pure file (`light/ramps.js` already holds it) and re-export it from `light/index.js`. E4 then imports the pure part only. Alternatively, the lead can add a small `light/materials.js` export path to the contract.
  - E9: take `lowResSize` from `render/size.js` through a pure re-export (a request to E2: export size from a pure entry), or pass the size into `computeLayout`.

### 6. World UI allocates about 160 KB per frame (E2). Severity: major
- Measurement: `scripts/frameprof.mjs` uses the CDP sampling heap profiler on `?test&quality=low`, scene `fight` (200 units), at 640x360. Each `__hc.step(1)` allocates 279,954 B. Of that, 163,662 B comes from `buildWorldUI` (`render/worldui.js` line 26): a fresh `rects` array grows by `push` for every bar and glyph rect, plus a closure per call.
  - `projectLow` (`render/index.js` line 261) returns a new `[x, y]` for every bar (6.2 KB per frame).
  - At 60 fps this comes to about 10 MB per second of short-lived garbage from world UI alone.
- Fix: write the rects straight into the persistent `out` Float32Array, growing it by doubling only when it is too small. Give `project` an `out` array argument, the same way `flow.sample` does.

### 7. The view and the integrator allocate per frame and per tick (EI). Severity: minor
- Measurement (same profile as finding 6):
  - `game/view/scene.js` line 147, the `world.each` closure in `draw`: 25.5 KB per frame.
  - `game/main.js` line 161, where `unitList.push({ id, x, z, height, radius })` makes one object per unit per frame: 18.0 KB.
  - `standins.js` line 10, `mat(... out = new Float32Array(16))`: 7.1 KB.
  - `core/color.js` `hex()`, called per frame: 4.6 KB.
  - In the tick path, `main.js` `step()` calls `view.fogDiscs()` every third tick, which pushes a new `{ x, z, r }` per unit (`scene.js` line 120, 2.1 KB).
  - Also per frame: `selection.decals(...).slice()`, the `rect: [r0..r3]` array and `fi = { events }`.
- Fix: reuse per-unit records in `unitList` and `discs` (pools sized to `world.count`), pass `out` matrices to `mat`, precompute `hex` colors at load, and drop the `.slice()`.

### 8. Command and event logs grow without bound (EI). Severity: minor
- Measurement: `scripts/stats.mjs` sends 5,000 `__hc.command({ type: 'move' })`. Afterwards `__hc.commands().length` is 5,000 and `__hc.events(0).length` is 5,004.
  - `main.js` line 117 pushes every non-camera command into both `commands` and `events`, and nothing ever empties them. This also happens in play mode.
  - ARCHITECTURE 7.2 refreshes the touch move order every tick, which is about 108,000 retained objects per hour, each kept twice.
- Fix: keep `events` as a ring buffer (for example the last 4,096) and keep `commands` only when `?test` is set, or empty them when the sim consumes them.

### 9. `endFrame()` reports 0 lights (E2). Severity: minor
- Measurement: `scripts/stats.mjs` loads scene `lane-dusk` and runs one step. `renderer.endFrame()` returns `{ lights: 0, draws: 40 }`, while `lighting.stats().lights` (what `__hc.stats()` reports) is 18.
  - ARCHITECTURE 2.3 says `endFrame() -> stats { cpuMs, gpuMs, draws, tris, lights }`. EI reported this in HISTORY and worked around it.
- Fix: when a lighting module is attached, fill `stats.lights` from `lighting.stats().lights` inside `endFrame`.

### 10. Small API deviations from ARCHITECTURE (E2, E7). Severity: minor
- Measurement:
  - E2, `render/draw.js` line 13: draw opts accept `outline: 'unit'|'none'` and `emissive`. ARCHITECTURE 2.3 says `outline: 'unit'|'world'`, plus `team` and `alphaCut`. Neither of those is read: grep finds 0 uses of `alphaCut` or `team` in `draw.js`. `API.md` records the code's form, but no change request to the contract is in HISTORY.
  - E7: `createSimContext` returns `statusDefs` and `status` instead of `statuses` (`scripts/api.mjs`: "MISSING statuses"). The replay API is `createReplay().record` and `playReplay().each`, where the contract says `record, play`.
- Fix: either rename to match the contract, or file the change in HISTORY "Requests" so the lead updates ARCHITECTURE 2.3 and 2.8. Note that `alphaCut` is needed for cutout foliage cards (3.2 pass 3).

### 11. Folder rule in `game/view` (EI). Severity: minor
- Measurement: ARCHITECTURE 0 says "Each folder has an index.js". `game/view/` has none. `main.js` imports `view/scene.js`, `camera.js`, `select.js` and `scenes.js` directly, and `test.js` imports `view/scenes.js`. That is 5 imports.
- Fix: add `game/view/index.js` and import through it before GI starts adding views.

### 12. Public API with no test and no caller (E9, E7, E6). Severity: minor
- Measurement (`scripts/dead.mjs`; grep in `qa/hollow-crown/` finds 0 matches for each):
  - E9: `createIconAtlas` (`ui/icons.js`). ARCHITECTURE 2.10 says icons are rendered with the full pixel renderer, but `addRecipe` throws without an outside `render` and nothing passes one.
  - E7: `visionDiscs` (the sim export meant for `light/fog.js`).
  - E6: `skipAhead` (`nav/smooth.js`).
  - Also never called: `abilityAt`, `rankAt`, `getBase`, `seenCell`, `queueCommand` (E7).
- Fix: add one node test each (icon atlas add, uv and rebuild; `visionDiscs` against `stepVision`; `skipAhead` against `pull`), or remove what the contract does not name.

## Checks I could not run or that ran with changes
- The documented Playwright path `qa/browser/node_modules` does not exist in this container. That is the environment, not a package fault. I ran every browser test with `NODE_PATH=/opt/node-tools/node_modules`, the preinstalled Playwright, with the SwiftShader flags the tests set themselves.
- GPU pass times (`gpuMs`): SwiftShader has no `EXT_disjoint_timer_query_webgl2`, so these were not measured.
- Real GPU, phone, gamepad and listening: not tried.
- Context loss in `tools/model.html` and `tools/anim.html`: read only. `model.js` passes `onRestored`. Not run in a browser.
- The perf margin belongs to CR-perf, but for the record: `perf.e2e` measured a median of 30.3 ms against the 33 ms target (92% used). EI's own run gave 30.0 ms, and an earlier run gave 33.5 ms (fail).
- I removed my own copies of the two oversized E3 shots from the critic folder, so the critic folder itself stays under the size limit.
