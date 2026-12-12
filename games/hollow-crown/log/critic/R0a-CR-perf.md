# R0a CR-perf: Hollow Crown engine round R0 (E1 to E9, EI)

Critic: CR-perf. Date: 2026-12-06. I changed no game, engine or test file. Machine: 4 cores, load average about 0.3 at the start. Headless Chromium (Playwright from `/opt/node-tools`) with `--use-angle=swiftshader --enable-unsafe-swiftshader --ignore-gpu-blocklist`. The site was already up on 8765.

Score: 6 of 10. The CI target passes with about 8% headroom. The hot spots are the composite shader, foot planting at crowd scale, per-frame garbage, and nav calls with unbounded budgets. Nothing yet runs on a real GPU.

## What I ran

- `qa/hollow-crown/perf.e2e.mjs`, 3 runs. I ran a copy from the scratchpad because `qa/browser/node_modules` and the root `node_modules` links do not exist in this checkout. The test file was not changed. All 6 checks passed each time:

  | Run | Median | p95 | Max | Draws | Triangles |
  | --- | --- | --- | --- | --- | --- |
  | 1 | 30.3 ms | 37.9 ms | 46.0 ms | 30 | 63,704 |
  | 2 | 30.1 ms | 37.7 ms | 44.6 ms | 30 | 63,704 |
  | 3 | 30.5 ms | 39.5 ms | 44.6 ms | 30 | 63,704 |

  All runs: 200 units, 64 lights, no page errors.
- `__hc.stats()` probe (`scripts/perf/probe.mjs`). Each frame is `__hc.step(1)` plus a 1-pixel `readPixels` sync.

  | Scene | Quality | Size | Frame median / p95 | `cpuMs` median / p95 | `simMs` p95 | Draws | Triangles | Lights |
  | --- | --- | --- | --- | --- | --- | --- | --- | --- |
  | fight | Low | 640x360 | 30.6 / 40.0 ms | 0.7 / 1.2 ms | 0.2 ms | 30 | 63.7k | 64 |
  | fight | High | 640x360 | 40.4 / 53.3 ms | 0.8 / 1.2 ms | | 36 | | |
  | fight | High | 1280x720 | 56.6 / 76.8 ms | 0.8 / 1.3 ms | | 36 | | |
  | lane-dusk | High | 1280x720 | 43.0 / 59.9 ms | 0.6 ms | | 48 | 22.5k | 18 |
  | clash-night | Medium | 844x390 DPR 2 | 53.7 / 61.2 ms | 0.7 ms | | 34 | 21.0k | |

  Screenshots are in `log/critic/shots/R0a/perf/`.
- **Per-pass GPU time** (`scripts/perf/passes.mjs`). SwiftShader has no timer, so I made a stand-in for `EXT_disjoint_timer_query_webgl2`. It patches the WebGL calls in the page, not the engine. Each `beginQuery`/`endQuery` is fenced by a 1-pixel read of the default framebuffer, so each pass is timed from GPU idle to GPU idle. This also ran the engine's `gl/timer.js` path for the first time; it worked with no errors. Medians:

  | Scene, size | shadow | gbuffer | light | water | effects | glow | composite | upscale | Sum of passes |
  | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
  | fight, Low, 640x360 | 5.7 | 10.3 | 8.9 | 0.8 | 1.6 | 0.3 | 10.3 | 1.9 | 39.8 ms |
  | fight, High, 1280x720 | 8.3 | 9.9 | 14.8 | 0.9 | 1.5 | 2.5 | 20.4 | 4.6 | 62.9 ms |
  | lane-dusk, High, 1280x720 | 4.0 | 4.2 | 8.5 | 2.8 | 0.6 | 2.3 | 19.3 | 4.4 | 46.1 ms |
  | clash-night, Medium, 844x390 DPR 2 | 2.9 | 5.7 | 10.0 | 2.0 | 0.7 | 2.5 | 27.3 | 6.2 | 57.3 ms |

  Composite with features turned off (fight, High, 1280x720):

  | Setting | Composite |
  | --- | --- |
  | All on | 20.0 ms |
  | Glow off | 14.9 ms |
  | Outlines off | 13.6 ms |
  | Palette off | 14.5 ms |
  | Outlines and glow off | 7.8 ms |
  | Outlines, glow and palette off | 2.1 ms |
- JS allocation per frame in the browser (`scripts/perf/alloc.mjs`): CDP sampling heap profiler, also counting objects collected by minor and major GC, plus `performance.memory` with `--enable-precise-memory-info`.
- GL calls and bytes uploaded per frame (`scripts/perf/upload.mjs`).
- Play mode without `?test` (`scripts/perf/play.mjs`): gaps between `requestAnimationFrame` callbacks and long tasks over 10 s.
- Cold start and scene switching (`scripts/perf/switch.mjs`).
- Node timing checks for E6 and E7. Each was run 3 times:
  - `node qa/hollow-crown/sim.test.mjs`: 18/18 each run. Mean tick 0.585, 0.800 and 0.763 ms; max 2.26, 3.63 and 1.48 ms; heap growth 27, 28 and 27 KB.
  - `node qa/hollow-crown/nav.test.mjs`: 12/12 each run. One tick with 200 requests: median 2.61, 2.59 and 2.57 ms; max 2.79, 3.25 and 6.83 ms. All 200 requests finish after 193 ticks.
- My own node scripts:
  - `scripts/perf/flow.mjs`: flow-field refresh per call.
  - `simalloc.mjs` and `simalloc2.mjs`: `stepSim` allocation and allocation sites.
  - `combined.mjs`: `stepSim` plus `pathfinder.step()` in one tick.
  - `anim.mjs` and `anim2.mjs`: animator CPU for 130 units.
- `audio.e2e.mjs` from a copy: 7/7 pass. Bake of 20 patches: 32.8 ms, done off the main thread by `OfflineAudioContext`. No long tasks while playing; largest frame gap 17.1 ms.

## Checks I could not run

- **Every real-GPU budget.** There is no real GPU, so I could not check the laptop GPU (3.3 ms), the phone GPU (6.3 ms), or the 60 fps laptop target (p95 at most 16.7 ms at 1280x720 High). The per-pass numbers above come from SwiftShader, which is a CPU rasterizer. I use them only as each pass's share of the frame, compared with its share of the budget. They are not absolute milliseconds.
- **Real phone.** I could not check 30 fps at 844x390 DPR 2 on Medium.
- **The 128-light fight.** The `fight` scene gives 64 lights, and `__hc` cannot add lights.
- **Bot match timing.** I could not run the 5v5 to 20:00 bot match: `qa/hollow-crown/bot.mjs` does not exist yet (G-round). In the testbed the sim is a stand-in world, not `engine/sim`, so the browser `simMs` (p95 0.2 ms) is not the real sim.
- **Pass 1 (fog) and pass 10 (UI) GPU time.** The renderer has no timer around them (finding 6).
- **GC pause lengths in the browser.** I counted heap drops but did not trace their length. In node, scavenges took 0.16 to 0.28 ms.

## Result against ARCHITECTURE 5

| Target | Result |
| --- | --- |
| 60 fps laptop, High, 128 lights | Not run (no GPU) |
| SwiftShader 640x360 Low, median at most 33 ms | PASS: 30.1 to 30.6 ms (p95 37.7 to 40.0 ms) |
| 30 fps phone | Not run |
| Sim mean under 3 ms, max under 8 ms, heap under 1 MB | PASS for the E7 test: mean 0.59 to 0.80 ms, max 3.63 ms, 27 KB. With path load, the first ticks of the pathfinder exceed 8 ms (finding 5). |
| Cold start to title under 3 s | PASS: 1.08 s in test mode (two startup long tasks of 471 and 425 ms in play mode) |
| Under 150 draws, under 400k triangles | PASS: at most 48 draws, 63.7k triangles |
| Pixel stability | Not mine (shimmer.e2e is E2's check; not re-run) |

## Findings

### 1. Composite pass costs 3 to 6 times its share of the frame budget

- **Owner:** E2.
- **Severity:** major.
- **Measurement:** The composite's budget is 0.25 of 3.0 ms on the laptop, about 8.3% of the timed passes. Its measured share in SwiftShader:

  | Scene | Composite | Share | Times its budget share |
  | --- | --- | --- | --- |
  | fight, Low, 640x360 | 10.3 of 39.8 ms | 25.9% | 3.1 |
  | fight, High, 1280x720 | 20.4 of 62.9 ms | 32.4% | 3.9 |
  | lane-dusk, High | 19.3 of 46.1 ms | 41.9% | 5.0 |
  | clash-night, Medium | 27.3 of 57.3 ms | 47.6% | 5.7 |

  Cost per pixel gives the same picture:
  - At 1280x720, composite costs 0.193 µs per low-res pixel (20.0 ms over 429x242).
  - The plain upscale costs 0.005 µs per device pixel, so composite is 39 times the upscale's per-pixel cost.
  - The budget allows composite about 11 times the upscale's per-pixel cost.

  Split of the 20.0 ms, from the feature toggles: outlines about 6.4 ms, glow halo about 5.1 ms, palette LUT about 5.5 ms, base 2.1 ms.

  The shader in `render/shaders/composite.glsl.js` does all of this for every pixel:
  - The outline loop fetches depth twice, the normal once, and lit color once per neighbor, plus `worldAt` per neighbor.
  - A 5x5 halo loop makes 24 `uSeed` fetches. It runs on every non-outline pixel, even where the glow pass leaves nothing.
  - The palette step makes 1 OKLab conversion (cube roots) and 4 `uPalLab` fetches.
  - The dither test makes 5 lit fetches.
- **Fix:**
  1. Read the glow from the half and quarter glow targets the glow pass already makes, and drop the 5x5 `uSeed` loop. If a hard halo needs a dilation, add one small dilate in the glow pass at half resolution.
  2. In the outline loop, fetch each neighbor's depth once and reuse it for both `D(q)` and the opposite side. Skip `worldAt` and the normal fetch unless `idn == id`.
  3. Precompute OKLab per palette entry (already in `uPalLab`). Store the nearest index in the LUT atlas, and keep the 4-candidate distance search only when dither is on and `grad` is true.

  Done when the composite is at most 1.25 times its budget share in the `fight`, High, 1280x720 run of `scripts/perf/passes.mjs`, which means 10.4% or less of the summed passes.

### 2. Foot planting on a lane crowd uses more than the whole frame-prep CPU budget

- **Owner:** E5.
- **Severity:** major.
- **Measurement:** I ran 130 animators at 60 fps in node: 10 heroes and 120 creeps of the 5 unit kinds, each on its walk or run loop, moving along x (`scripts/perf/anim.mjs`, `anim2.mjs`).

  | Case | Median | p95 | Max |
  | --- | --- | --- | --- |
  | Feet on, 130 animators (`update(dt, { place })`), run 1 | 3.53 ms | 4.54 ms | 5.15 ms |
  | Feet on, 130 animators, run 2 | 2.25 ms | 3.43 ms | 5.22 ms |
  | Same 130, feet off (`update(dt, null)`) | 0.19 ms | 0.40 ms | |
  | 10 heroes, feet on | 0.17 ms | | |

  Pass 0 (frame prep) has a CPU budget of 2.0 ms for everything: camera, culling, instance buffers, bone upload, light lists and particles. Planting alone is 1.1 to 1.8 times that at the median and 1.7 to 2.3 times at p95. The gait and planter run every frame, even though the body pose only changes at `poseHz`.
- **Fix:**
  - Plant feet only for heroes, plus creeps that are on screen and within the zoom where 1 px of slide can be seen.
  - Other creeps use the keyed feet: the clip only, with the gait remap still applied.
  - Run gait and planter updates at `poseHz` for creeps. For example, stagger them so each creep updates on 1 of 5 frames.

  Done when 120 creeps and 10 heroes at 60 fps take a median of 1.0 ms or less in `anim2.mjs`.

### 3. World UI bars allocate about 149 KB per frame

- **Owner:** E2.
- **Severity:** major.
- **Measurement:** The sampling heap profile over 300 frames of `fight`, Low counts collected objects too. Total JS allocation is 230 KB per frame. `performance.memory` agrees: 241 KB per frame, with 21 heap drops (GCs) in 300 frames. Of that, `buildWorldUI` (`engine/render/worldui.js:26`) allocates 148.7 KB per frame, 65% of the total. The causes:
  - `const rects = []` grows a plain JS array of up to 8000 doubles for 200 bars. It reallocates as it grows and is copied with `data.set(rects)`.
  - There is a `rect` closure on each call.
  - `project()` returns an array for each bar.
  - `String(b.level)` and `String(n.text)` build strings.

  At 60 fps this is about 9 MB/s of garbage from one function, and it grows with damage numbers in a real fight.
- **Fix:** Write straight into a persistent `Float32Array` (grow it by doubling, keep it between frames) with a write index. Make `project` write into a reused 2-element out array. Draw level and number glyphs from the digits of the number, with no `String()`. Done when `buildWorldUI` takes 0 KB per frame in `scripts/perf/alloc.mjs`.

### 4. Flow-field refresh with its default budget stalls a tick for up to 18.7 ms

- **Owner:** E6.
- **Severity:** major.
- **Measurement:** On the sample level (256x256), I blocked a 3x3-tile wall on each lane and refreshed with the default budget, `refresh(field, rect)` (`scripts/perf/flow.mjs`, 5 repeats x 3 lanes).

  | Budget | Worst single call | Calls needed |
  | --- | --- | --- |
  | `Infinity` (the default in `engine/nav/flow.js:87`) | 18.74 ms; 2.95 ms on unblock | 1 |
  | 4000 heap pops | 2.08 ms | 4 |
  | 1000 heap pops | 1.52 ms | 15 |

  18.7 ms is over the 8 ms tick maximum (ARCHITECTURE 5). It is also over E8's 16 ms stall rule, which BUILD_PLAN applies to play. `nav.test.mjs` passes only because it passes 4000 by hand ("refresh 13.06 to 16.43 ms in 4 calls", including JIT warm-up). A full `buildLaneField` takes 12.2 to 14.0 ms each, and there are 6 per match. That is load time, but it is a stall if fields are rebuilt mid-match.
- **Fix:** Make the default budget finite: 1000 to 2000 pops, which keeps calls at 1.5 ms or less. Document in API.md that callers spread the refresh over ticks. Add a test that one default call stays under 2 ms. Never call `buildLaneField` after load, only `refresh`.

### 5. The pathfinder's default per-tick budget uses most of the sim tick, and its first ticks take 11 to 18 ms

- **Owner:** E6.
- **Severity:** minor.
- **Measurement:** `scripts/perf/combined.mjs` ran the E7 crowd: 120 creeps, 10 heroes and 200 projectiles kept in flight. Each tick it also ran `pathfinder.step()` at the default budget of 6000 expansions on the sample level, with 200 requests always pending. 3 runs:
  - After 30 warm-up ticks:
    - Path step: mean 1.63 to 2.03 ms, p95 2.00 to 2.83 ms, max 5.15 to 5.89 ms.
    - Whole tick: mean 1.96 to 2.47 ms, p95 2.34 to 3.39 ms, max 5.52 to 6.29 ms.
  - The first two path ticks of each run took 14.9 and 10.9 ms, 18.1 ms, and 11.3 and 8.4 ms. That is over the 8 ms tick maximum, and it comes from cold JIT plus the open-list setup.
  - Path search is 70 to 85% of the measured tick. In `nav.test` the median tick is 2.6 ms of a 3 ms sim budget, and a burst of 200 requests takes 193 ticks (6.4 s) to finish on the 256x256 test grid.
- **Fix:** Lower the default to about 3000 expansions, or take a time budget in ms. Warm up the search at load with a few throwaway requests on the real grid, so the first match tick is not cold. Serve lane creeps from flow fields so A* only serves heroes and off-lane orders. Add a test: the first `step()` after `createPathfinder` stays under 8 ms.

### 6. GPU timers do not cover pass 1 (fog) or pass 10 (UI), so two budget rows cannot be checked

- **Owner:** E2. Fog is E3's.
- **Severity:** minor.
- **Measurement:** With the timer stand-in active, `__hc.stats().gpuMs` has 8 keys: `shadow, gbuffer, light, water, effects, glow, composite, upscale`. ARCHITECTURE 3.2 has 10 GPU rows. Not timed:
  - UI: drawn in `renderer.endFrame` after the `upscale` timer (`engine/render/index.js` "if (ui) ...").
  - Fog: `fog.update`, 10 Hz, called from `step()` in `game/main.js`.

  The unaccounted time is the frame minus the passes minus the readback: 45.4 − 39.8 ms at Low, 640x360. I cannot split it.
- **Fix:**
  - E2: wrap the UI draw in `timed('ui', ...)`.
  - E3: accept the `timer` option already listed in `createLighting(gl, renderer, { timer })` and time `fog.update` as `fog`.
  - EI: pass the renderer's timer to lighting.

### 7. `__hc.stats()` frame figures are wrong in `?test`

- **Owner:** EI.
- **Severity:** minor.
- **Measurement:** In `fight`, Low, after 150 stepped frames that each took a median 30.6 ms to the GPU sync, `__hc.stats()` returned:
  - `fps: 1250`
  - `frameMs: 0.6`
  - `median: 0.8`
  - `p95: 1.5`

  In test mode `st.frameMs = now - t0` measures only the CPU of `render()`, without the GPU, and `fps` is derived from that. Any check or HUD that reads `fps` or `median` in test mode is off by about 40 times.
- **Fix:** In test mode, name the CPU figure `cpuMs` only. Either leave `fps`, `median` and `p95` null, or measure them from `step()` entry to the next `step()` entry. Document this in API.md.

### 8. Light pass costs about 1.4 times its budget share in the fight scene

- **Owner:** E3.
- **Severity:** minor.
- **Measurement:** The light pass's budget share is 0.5 of 3.0 ms, 16.7%.

  | Scene | Light pass | Share | Times its budget share |
  | --- | --- | --- | --- |
  | fight, High, 1280x720, 64 lights | 14.8 of 62.9 ms | 23.5% | 1.41 |
  | fight, Low, 640x360 | 8.9 of 39.8 ms | 22.4% | 1.34 |
  | lane-dusk (18 lights) | | 18.4% | 1.10 |
  | clash-night (8 lights) | | 17.5% | 1.05 |

  The cost grows with lights per tile (the `TILE_CAP` = 32 loop in `light/lightpass.js`). The ARCHITECTURE condition is 128 lights, so the real overrun will be larger. I could not test it (no hook to add lights).
- **Fix:**
  - End the tile loop at the tile's real count. Check that it is a uniform-count loop broken early, not a full 32.
  - Reject lights whose stepped-ring radius misses the pixel before the ramp math.
  - Add a `?scene=fight&lights=128` or `__hc` light hook so the 128-light condition can be measured.

### 9. Per-frame garbage in the testbed bridge and frame code

- **Owner:** EI.
- **Severity:** minor.
- **Measurement:** These are from the same heap profile as finding 3, totalling about 54 KB per frame outside `worldui.js`.

  | Site | Allocation | Cause |
  | --- | --- | --- |
  | `game/view/scene.js:147` | 26.1 KB/frame | `world.each` closure per frame; `Object.assign(L, k.light)` |
  | `game/main.js:161` | 17.8 KB/frame | `unitList.push({ id, x, z, height, radius })`: 200 new objects per frame for the picker |
  | `game/view/scene.js:136` | 4.8 KB/frame | |
  | `selection.decals(...).slice()` | | new array each frame |
  | `debug.decals({... rect: [..] })` | | new array each frame |
  | `{ decals }`, `fi = { events }` | | new objects each frame |
  | `standins.js:10 mat` | 7.1 KB/frame | |
  | `lightsRGB` (E2) | 4.0 KB/frame | |

- **Fix:** Keep the picker list as reused objects, or as typed arrays the picker reads. Hoist the closures to module level. Reuse the decal list, rect and frame-input objects. These parts are stand-ins until GI wires the sim world, so GI should keep the rule when it replaces them.

### 10. `stepSim` allocates about 36 KB per tick

- **Owner:** E7.
- **Severity:** minor.
- **Measurement:** These were measured on the E7 crowd (`scripts/perf/simalloc.mjs`, `simalloc2.mjs`): 3000 ticks with no GC in between, plus a sampling heap profile that counts collected objects.
  - Total: 35.7 KB per tick, with 51 ticks that contained a scavenge.
  - Sites: `stepProjectiles` (`sim/projectile.js:116`) 15.7 KB per tick, `stepMovement` (`sim/move.js:42`) 10.8 KB per tick, `resolve` (`move.js:246`) 3.0 KB per tick, `invMass` 0.8 KB per tick.
  - Retained growth stays small (27 KB over 7500 ticks), and node scavenges were 0.16 to 0.28 ms. So this is churn, not a leak. It still breaks the BUILD_PLAN rule of no allocation in the tick, and it is about 1 MB/s at 30 Hz.
- **Fix:** Find the boxed doubles with `node --trace-deopt` and `--allow-natives-syntax %HaveSameMap`. Likely causes:
  - `Infinity` returned from `ttc` mixed with small integers.
  - Locals captured by closures in these loops.
  - Event payload objects (`ctx.events.emit('stuck', { ... })` in `trackStuck`).

  Pool event payloads. Add an allocation check to `sim.test.mjs`: under 1 KB per tick, using the sampling profiler or the heap delta without GC.

### 11. The perf scene does not stress effects or bones, and checks only the median

- **Owner:** EI.
- **Severity:** minor.
- **Measurement:** `__hc.report()` in `fight` gives:
  - 200 units, 64 lights.
  - **9 particles**, so the effects pass measured 1.5 to 1.6 ms, 4% of the passes.
  - No animated rigs: `engine/anim` is not used by `game/view`, so there is no bone texture upload.
  - No damage numbers.

  The ARCHITECTURE condition is a "5v5 team fight at night with 128 lights". `perf.e2e.mjs` asserts the median only. The p95 was 37.7 to 40.0 ms, so about 1 frame in 20 runs under 26 fps even when the check passes. The headroom is 2.5 to 2.9 ms (8%).
- **Fix:**
  - Add to `fight` a burst of about 400 particles and 20 floating damage numbers.
  - Once E5 is wired, add 10 rigs with bone uploads.
  - Log the p95 against 50 ms as a warning line.
  - Keep the median check.

## Notes, not findings (inside budget)

- **Draws:** 30 to 48 per frame (budget 150). **Triangles:** at most 63.7k (budget 400k).
- **CPU per frame** (`cpuMs`, `beginFrame` to `endFrame`, including `view.draw`): median 0.6 to 0.8 ms, p95 at most 1.3 ms. The combined CPU budget of passes 0, 3, 6 and 10 is 3.4 ms.
- **GL calls per frame:**
  - 509 calls at `fight` Low, 690 at `lane-dusk` High.
  - Of those, 160 to 226 are `vertexAttribPointer`, re-specified every frame instead of baked into VAOs. This is cheap now (inside `cpuMs` above). It is worth fixing when the real map adds props.
- **Upload:** 70 to 80 KB per frame (`bufferSubData` 51 KB, `texSubImage2D` 18 to 30 KB), under the 300 KB particle-upload line.
- **Shadow pass share:** 13 to 14% against 20% budget. **G-buffer share:** 10 to 26% against 27%. **Water, effects, glow:** under their shares.
- **Upscale share:** up to 10.8% against 6.7% in clash-night at DPR 2. I did not count this as a finding. The shader is one `texelFetch` per device pixel, and the share is SwiftShader's fill cost at 1.7 Mpx, not shader work.
- **Scene switch with first frame:** 20 to 60 ms (stand-ins).
- **Startup in play mode:** two long tasks of 471 and 425 ms. Load to title is 1.08 s, under 3 s.
- **Play mode at 1280x720 High in SwiftShader:** 157 long tasks in 10 s, and the rAF median is 66.7 ms. This is expected for software rendering. It is not a target.
- **Audio:** bake of 20 patches in 32.8 ms, async. No long tasks while playing.
- **`engine/core/loop.js`** keeps its state in typed arrays and allocates nothing per frame (read). The `gl/timer.js` result path ran correctly under the emulated extension.
- **Environment:** `qa/browser/node_modules` and the root `node_modules` links are missing in this checkout, so `NODE_PATH=qa/browser/node_modules node qa/hollow-crown/perf.e2e.mjs` fails with "Cannot find module 'playwright'". Playwright exists at `/opt/node-tools/node_modules`.
