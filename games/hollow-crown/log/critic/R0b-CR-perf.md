# R0b CR-perf: Hollow Crown engine round R0 after fix round R0a (E1 to E9, EI)

Critic: CR-perf. Date: 2026-12-06. I changed no game, engine or test file. Machine: 4 cores, load average 0.7 to 0.9, no other heavy process. Headless Chromium from `/opt/node-tools/node_modules` (Playwright) with `--use-angle=swiftshader --enable-unsafe-swiftshader --ignore-gpu-blocklist`. The site was already up on 8765.

Score: 5 of 10. The one CI performance target now fails. `perf.e2e.mjs` gives a median of 36.2 to 36.7 ms against a limit of 33 ms. The new lone-pixel cleanup in the composite costs 3.6 to 3.9 ms a frame, and that alone breaks the check. The composite is still about 4 times its budget share. The glow pass doubled because the halo dilation now runs as two full-screen passes. Building the palette LUT takes about 270 ms per place on the main thread, so the 13 BIBLE places would take 3.4 s, which is more than the whole load target. The node checks are all in budget: sim, nav, flow, anim and the core loop.

## What I ran

All scripts are copied to `log/critic/shots/R0b/perf/scripts/`. Screenshots are in `log/critic/shots/R0b/perf/`.

- `qa/hollow-crown/perf.e2e.mjs`, 3 runs with `NODE_PATH=/opt/node-tools/node_modules` (`qa/browser/node_modules` is still missing in this checkout). It failed 1 of 8 checks each run:

  | Run | Median | p95 | Max | Draws | Triangles |
  | --- | --- | --- | --- | --- | --- |
  | 1 | **36.7 ms** (FAIL) | 44.1 ms | 52.6 ms | 38 | 59,680 |
  | 2 | **36.7 ms** (FAIL) | 48.7 ms | 67.3 ms | 38 | 59,680 |
  | 3 | **36.2 ms** (FAIL) | 48.6 ms | 61.4 ms | 38 | 59,680 |

  Load in every run: 200 units, 16 rigs, at least 367 particles, 20 damage numbers, 64 lights, no page errors.
- `__hc.stats()` probe (`probe.mjs`, `__hc.step(1)` plus a 1-pixel read each frame):

  | Scene | Quality | Size | Ready | Frame median / p95 | `cpuMs` median / p95 | `simMs` p95 | Draws | Triangles | Lights | Particles |
  | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
  | fight | Low | 640x360 | 1531 ms | 35.9 / 39.0 | 1.1 / 1.4 | 0.2 | 38 | 59.7k | 64 | 391 |
  | fight | High | 1280x720 | 1749 ms | 62.3 / 78.3 | 1.2 / 1.9 | 0.2 | 46 | 59.7k | 64 | 400 |
  | lane-dusk | High | 1280x720 | 1857 ms | 47.6 / 68.6 | 0.9 / 1.4 | 0.2 | 52 | 57.9k | 25 | 17 |
  | clash-night | Medium | 844x390 DPR 2 | 1790 ms | 57.8 / 64.3 | 1.3 / 2.2 | 0.2 | 42 | 50.9k | 30 | 16 |

  Under `?test`, `fps`, `frameMs`, `median`, `p95` and `gpuTotal` are null (R0a finding 7 fixed).
- **Per-pass GPU time** (`passes2.mjs`). It uses the same `EXT_disjoint_timer_query_webgl2` stand-in as R0a: each query is fenced by a 1-pixel read of the default framebuffer, so each pass is timed from GPU idle to GPU idle. It can also serve patched copies of engine files through `page.route` for A/B tests. The files on disk are unchanged. The numbers are SwiftShader (CPU) milliseconds. I use them only as each pass's share of the summed passes, compared with its share of the ARCHITECTURE 3.2 budget. Medians:

  | Scene, size | shadow | gbuffer | light | water | effects | glow | composite | upscale | ui | Sum |
  | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
  | fight, Low, 640x360 (run 1) | 4.6 | 8.1 | 7.1 | 0.6 | 2.7 | 0.3 | 13.5 | 1.5 | 0.7 | 39.1 |
  | fight, Low, 640x360 (run 2) | 4.6 | 8.1 | 7.1 | 0.5 | 2.7 | 0.3 | 13.6 | 1.5 | 0.7 | 39.1 |
  | fight, High, 1280x720 (run 1) | 8.3 | 9.3 | 12.4 | 0.7 | 2.8 | 5.8 | 21.2 | 4.5 | 0.7 | 65.7 |
  | fight, High, 1280x720 (run 2) | 8.2 | 9.2 | 12.2 | 0.6 | 2.7 | 5.5 | 20.9 | 4.4 | 0.6 | 64.3 |
  | lane-dusk, High, 1280x720 (run 1) | 6.3 | 7.4 | 8.3 | 3.4 | 0.7 | 5.8 | 15.6 | 4.6 | 0.9 | 53.0 |
  | lane-dusk, High, 1280x720 (run 2) | 5.8 | 6.9 | 7.8 | 3.1 | 0.5 | 5.5 | 15.1 | 4.3 | 0.8 | 49.8 |
  | clash-night, Medium, 844x390 DPR 2 (run 1) | 5.1 | 12.0 | 13.7 | 2.8 | 0.9 | 9.9 | 27.5 | 7.1 | 1.3 | 80.3 |
  | clash-night, Medium, 844x390 DPR 2 (run 2) | 4.2 | 8.8 | 11.2 | 2.3 | 0.7 | 7.2 | 21.2 | 6.4 | 1.1 | 63.1 |

  Budget shares of the 9 timed passes:
  - Laptop, out of 3.25 ms: shadow 18.5%, gbuffer 24.6%, light 15.4%, water 6.2%, effects 9.2%, glow 4.6%, composite 7.7%, upscale 6.2%, ui 6.2%.
  - Phone, out of 6.2 ms: glow 4.8%, composite 8.1%, upscale 6.5%, light 16.1%.

  The rule is that a pass is a finding when its share is above 1.25 times its budget share.
- A/B runs on patched served copies: composite feature toggles through `__hc.debug`, the lone-pixel loop removed, the halo passes removed, and 128 and 256 lights. For the light counts I added `stressLights` to the debug bridge's `LIGHT_FLAGS` in a served copy.
- JS allocation per frame (`alloc.mjs`, 2 runs). This is the CDP sampling heap profiler, which also counts collected objects, plus `performance.memory`, over 300 frames of `fight` at Low.
- GL calls and upload per frame (`upload.mjs`).
- Play mode without `?test` (`play.mjs`): gaps between `requestAnimationFrame` callbacks and long tasks over 10 s. I also took a CDP CPU profile of startup and play (`prof.mjs`).
- Cold start and scene switching (`switch.mjs`, 2 runs).
- Palette LUT build time in node (`lut2.mjs`): all 13 BIBLE place palettes from `tools/palette/build.mjs`.
- Node timing checks for E6 and E7, and the related R0a scripts:
  - `sim.test.mjs` 23/23: mean tick 0.841 ms, max 1.55 ms, heap growth 29 KB, 0 B sampled per tick, heap rise 16.2 KB per 1,000 ticks.
  - `nav.test.mjs` 14/14:
    - 200 requests in one tick: median 1.00 ms, max 1.62 ms.
    - First three steps after load: 1.42, 1.27 and 1.02 ms.
    - Flow refresh at the default budget of 2000: worst call 1.21 ms.
    - `refreshAll`: worst call 0.40 ms.
  - `level.test.mjs` 8/8: instantiate 122.4 ms.
  - `ability.test.mjs` 8/8, `ai.test.mjs` 9/9.
  - `core.test.mjs` 27/27: the loop tick does not allocate after warm-up.
  - `anim.test.mjs`: 130 animators, median 0.75 ms, p95 1.32 ms.
  - `combined.mjs`, 4 runs. The sim crowd plus `pathfinder.step()` at the default budget each tick:
    - Whole tick: mean 1.10 to 1.34 ms, p95 1.44 to 1.68 ms, max 4.36 to 5.48 ms.
    - No path step over 8 ms.
  - `flow.mjs`: `buildLaneField` 11.4 to 15.2 ms per field. That is load time.
  - `anim2.mjs`, 3 runs: 130 animators at 60 fps with feet on, median 0.66 to 0.70 ms, p95 1.18 to 1.25 ms.
  - `simalloc.mjs`: 4.17 KB per tick after 300 warm-up ticks. With 6000 warm-up ticks (`simalloc3.mjs`, 3 runs) it is 0.34 KB per tick, with 0 to 2 scavenges in 3000 ticks.
- `audio.e2e.mjs` 7/7: bake of 20 patches 33.9 ms, 0 long tasks while playing, largest frame gap 17.0 ms.

## Checks I could not run

- **Every real-GPU budget.** There is no real GPU, so the laptop budget (3.3 ms), the phone budget (6.3 ms) and the 60 fps laptop target (p95 at most 16.7 ms) are not measured. The per-pass figures are SwiftShader shares, not milliseconds on a GPU.
- **Real phone.** The 30 fps target at 844x390 DPR 2 on Medium is not measured.
- **Bot match.** `qa/hollow-crown/bot.mjs` does not exist yet (G round), so the 5v5 to 20:00 sim target was not run. The browser `simMs` is the stand-in world, not `engine/sim`.
- **The fog pass GPU time** (finding 7).
- **128 lights through the real `__hc`.** I could only measure it with a patched served copy of `engine/debug/index.js` (finding 6).
- **GC pause lengths.** The play profile shows the garbage collector under 3.8 ms of self time in 6 s. I did not trace individual pauses.

## Result against ARCHITECTURE 5

| Target | Result |
| --- | --- |
| 60 fps laptop, High, 128 lights | Not run (no GPU) |
| SwiftShader 640x360 Low, median at most 33 ms | **FAIL**: 36.2 to 36.7 ms (p95 44.1 to 48.7 ms). R0a was 30.1 to 30.5 ms; EI reported 32.3 to 33.0 ms before the E2 and E3 fixes landed. |
| 30 fps phone | Not run |
| Sim mean under 3 ms, max under 8 ms, heap under 1 MB | PASS (E7 test and the combined sim plus path tick): mean 0.84 to 1.34 ms, max 5.48 ms, 29 KB |
| Cold start to title under 3 s | PASS with less margin: 1.53 to 1.86 s (R0a 1.08 s); see finding 4 for the 13-place game |
| Under 150 draws, under 400k triangles | PASS: at most 52 draws, 59.7k triangles |
| Pixel stability | Not mine (E2's `shimmer.e2e`) |

## Status of the R0a CR-perf findings

| R0a | Owner | Now |
| --- | --- | --- |
| 1 composite share | E2 | Not fixed, and worse at Low: 4.2 to 4.5 times its share (finding 2) |
| 2 foot planting | E5 | Fixed: 130 animators median 0.66 to 0.75 ms (target 1.0) |
| 3 world UI garbage | E2 | Partly: 148.7 KB to 7.4 KB a frame in `fight`, not 0 (finding 9) |
| 4 flow refresh stall | E6 | Fixed: worst default call 1.21 ms |
| 5 path step first ticks | E6 | Fixed: first steps 1.02 to 1.42 ms; combined max 5.48 ms |
| 6 untimed passes | E2, E3 | UI fixed (0.6 to 1.3 ms, inside its share); fog still untimed (finding 7) |
| 7 test-mode stats | EI | Fixed |
| 8 light pass share | E3 | Inside the rule at 64 lights (1.18 to 1.23 times), over it at the ARCHITECTURE 128 lights (finding 5) |
| 9 testbed garbage | EI | Partly: `game/view/scene.js` 9.4 KB a frame (finding 8) |
| 10 sim allocation | E7 | Fixed when warm: 0.34 KB per tick after 6000 warm-up ticks |
| 11 perf scene load | EI | Fixed: 16 rigs, about 400 particles, 20 numbers |

## Findings

### 1. `perf.e2e.mjs` fails: median 36.2 to 36.7 ms against 33 ms, caused by the composite's lone-pixel loop

- **Owner:** E2. EI owns the check and must re-run it after each package lands.
- **Severity:** blocker. The only ARCHITECTURE 5 target that CI can check now fails.
- **Measurement:**
  - `perf.e2e.mjs`, 3 runs: median 36.7, 36.7 and 36.2 ms. p95 44.1 to 48.7 ms, just under the 50 ms warning line.
  - A/B in the same harness (`passes2.mjs`, no timer stand-in, 250 frames, `fight`, Low, 640x360):

    | Composite | Run 1 | Run 2 |
    | --- | --- | --- |
    | As shipped | 36.0 ms | 36.1 ms |
    | Lone-pixel block removed (`if (unit && !idEdge && outline == 0 && !rim) {` served as `if (false) {`) | 32.1 ms | 32.5 ms |

    With the timer stand-in, the composite at Low falls from 13.5 to 9.5 ms without that block.
  - The block was added in E2's R0a fix for CR-style 7. For each interior unit pixel it runs 4 neighbours, and for each neighbour:
    - a 4-neighbour border test (4 depth fetches and 4 normal fetches);
    - a lit fetch, an albedo fetch and a `homeRamp` LUT fetch;
    - a full `pick()`.

    That is about 50 texel fetches and 4 palette picks per unit pixel. `fight` covers a large part of the screen with units (screenshot `fight-low-640x360.png`).
- **Fix:**
  - Move the speckle cleanup out of the per-pixel composite into a cheap separate step. One way: write the picked palette index into the `oEdge` or a spare R8 target in the composite, then run a 4-neighbour majority pass over unit pixels only. That pass reads 4 indices and the id, not 50 fetches.
  - Or drop the border sub-loop. Mark border pixels once in the outline loop (`idEdge` is already computed per pixel) and store that flag in the edge target, so neighbours read one flag instead of 8 fetches.
  - Done when `perf.e2e.mjs` gives a median of 33 ms or less in 3 runs on this machine with the speckle metric of CR-style unchanged.

### 2. Composite pass is still 3.8 to 4.5 times its share of the frame budget

- **Owner:** E2.
- **Severity:** major (carried from R0a finding 1, not fixed).
- **Measurement:** The composite's budget share is 7.7% on the laptop and 8.1% on the phone.

  | Scene | Composite | Share | Times its budget share | R0a |
  | --- | --- | --- | --- | --- |
  | fight, Low, 640x360 | 13.5 of 39.1 ms | 34.5% | 4.5 | 25.9% |
  | fight, High, 1280x720 | 21.2 of 65.7; 20.9 of 64.3 ms | 32.3 to 32.5% | 4.2 | 32.4% |
  | lane-dusk, High | 15.6 of 53.0; 15.1 of 49.8 ms | 29.4 to 30.3% | 3.8 to 3.9 | 41.9% |
  | clash-night, Medium, DPR 2 (phone share) | 27.5 of 80.3; 21.2 of 63.1 ms | 33.6 to 34.2% | 4.1 to 4.2 | 47.6% |

  Split of the 21.2 ms at fight, High, 1280x720, from the toggles:

  | Setting | Composite |
  | --- | --- |
  | All on | 21.2 ms |
  | Outlines off | 14.7 ms (outlines about 6.5 ms) |
  | Palette off | 10.9 ms (palette block about 10.3 ms, including the lone-pixel loop) |
  | Glow off | 20.6 ms (halo read 0.6 ms) |
  | Lone-pixel loop removed | 16.9 ms (4.3 ms) |
  | All three off | 2.4 ms |

  The R0a fix moved the halo out (finding 3) but added the lone-pixel loop and the ramp picks (`homeRamp` plus a second `pick()` when a halo step is rejected). So the share did not move.
- **Fix:** As in R0a, plus:
  1. Fix 1 above (lone-pixel loop).
  2. Precompute the material ramp per pixel in the G-buffer, so the composite does not do a `homeRamp` LUT lookup from the albedo. A spare byte of `uNrm.b`, or the albedo alpha, can carry the ramp index.
  3. Skip the second `pick()` on a rejected halo step by testing the halo luminance against the ramp's light half before picking.
  4. In the outline loop, read the neighbour lit color only for hits (already done). Stop fetching `uAlb` twice when an outline pixel is also a lone-pixel candidate.

  Done when the composite is at most 1.25 times its share (9.6% laptop) in `passes2.mjs` for fight, High, 1280x720. If the lead thinks SwiftShader distorts this pass, it needs a real-GPU timing before the next round. That is already an open issue in STATUS.

### 3. The glow pass doubled because the halo dilation runs as two full-screen low-res passes: 1.9 to 2.6 times its share

- **Owner:** E2.
- **Severity:** major.
- **Measurement:**

  | Scene | Glow | Share | Times its budget share | R0a glow |
  | --- | --- | --- | --- | --- |
  | fight, High, 1280x720 | 5.8 of 65.7; 5.5 of 64.3 ms | 8.6 to 8.8% | 1.86 to 1.91 | 2.5 ms |
  | lane-dusk, High | 5.8 of 53.0; 5.5 of 49.8 ms | 10.9 to 11.0% | 2.37 to 2.39 | 2.3 ms |
  | clash-night, Medium, DPR 2 (phone 4.8%) | 9.9 of 80.3; 7.2 of 63.1 ms | 11.4 to 12.3% | 2.38 to 2.57 | 2.5 ms |

  With the halo block in `render/glow.js` removed in a served copy, the glow pass is 2.9 ms in fight High (the halo costs 2.9 ms) and 3.0 ms in clash-night (the halo costs 6.9 ms in that run). The halo passes run at full low res, 5 taps each, on every pixel. In these scenes the glow seed covers a small part of the screen.

  Medium is set to 1 glow level (ARCHITECTURE 3.5), yet the halo passes still cost more than the levels.
- **Fix:**
  - Run the dilation only where it can be non-zero. The half-res max downsample already exists. Do the 5x5 dilation at half res on the 2x2-max seed, which keeps the at-most-2-px limit within a texel, and read it in the composite with the world-anchored half grid it already uses for `uGlowH`. That is a quarter of the pixels and one pass fewer.
  - Or keep full res but scissor both halo passes to the bounding rectangle of the emitters, padded by 2 px. The renderer knows the emissive draws.

  Done when glow is at most 5.8% of the summed passes in fight, High, 1280x720.

### 4. The palette LUT build takes about 270 ms per place on the main thread, so 13 places would take 3.4 s, more than the 3 s load target

- **Owner:** E2.
- **Severity:** major. The testbed passes now; it fails as soon as G1 sets the 13 place palettes ARCHITECTURE 3.4 asks for.
- **Measurement:**
  - Node, `lut2.mjs`. `buildPaletteLUT` over the 13 BIBLE place palettes from `tools/palette/build.mjs` took 274, 314, 276, 255, 251, 254, 253, 254, 255, 270, 262, 255 and 254 ms, **3,428 ms in total**. The 46-color default palette took 329 to 435 ms (4 runs).
  - Browser startup, CPU profile of `?scene=fight&quality=low` in play mode. The palette code takes about 316 ms of self time inside the startup long tasks:

    | Function | Self time |
    | --- | --- |
    | `cellPick` (`palette.js:198`) | 107.6 ms |
    | `buildPaletteLUT` | 81.9 ms |
    | `d2` | 41.6 ms |
    | `toOklab` | 30.1 ms |
    | `toLinear` | 20.2 ms |
    | `cachedLut` key building | 16.8 ms |
    | `packInto` | 10.3 ms |

  - Startup long tasks: 516 and 926 ms (`play.mjs`), and 541 and 992 ms (`prof.mjs`). R0a had 471 and 425 ms.
  - Time to `__hc.ready`: 1.53 to 1.86 s (R0a 1.08 s). Cold start to title in `switch.mjs`: 1767 and 1796 ms.
- **Fix:**
  - Bake the LUT tiles offline. `tools/palette/build.mjs` already writes the game palette module, so it can also write the packed atlas tiles: a PNG or base64 typed array per place, 2048 x 128 RGBA8 per place. The engine then only uploads them.
  - If it must stay at runtime:
    - Compute the OKLab of the 32^3 cell grid once and share it across places; it does not depend on the palette.
    - Prune `cellPick` with a k-d split or per-cell candidate lists.
    - Build places in a worker, or across idle frames, before the match.
  - Add a node check: all 13 places in under 300 ms in total, or loaded from the baked file.

### 5. The light pass at the ARCHITECTURE 128 lights is 1.56 times its share, and 2.03 times at 256

- **Owner:** E3.
- **Severity:** major. ARCHITECTURE 5 sets the laptop condition at 128 lights; E3's metric is the light pass at most 0.5 ms.
- **Measurement:** fight, High, 1280x720, `passes2.mjs`, with `stressLights` reached through a patched served copy of the debug bridge (finding 6):

  | Lights | Light pass | Share | Times its budget share (15.4%) |
  | --- | --- | --- | --- |
  | 64 (the scene) | 12.2 of 64.3 ms | 19.0% | 1.23 |
  | 128 (64 + 64 stress) | 16.5 of 68.7 ms | 24.0% | **1.56** |
  | 256 (64 + 192 stress, the High cap) | 24.6 of 78.7 ms | 31.3% | 2.03 |

  At 64 lights the pass is just inside the rule: 1.18 times at Low and 1.11 times in clash-night. The cost grows by about 0.07 ms of SwiftShader time per extra light at this size. So the per-tile loop is still bounded by the light count in the tile, not by the pixels a light reaches.
- **Fix:**
  - Cull per pixel before the ramp math. Compare the squared distance with the radius squared and `continue` before any `pow`, `normalize` or ring quantization.
  - Shrink each light's tile footprint to its stepped-ring radius. The outermost ring is cut off; the falloff tail must not count.
  - Split the tile lists by depth (2.5D, two depth bins per tile), so lights on the ground do not run for unit pixels far in front.
  - Done when the 128-light row is at most 19.3% of the summed passes.

### 6. `stressLights` cannot be reached through `__hc.debug`, so the 128-light condition cannot be checked in the game page

- **Owner:** EI.
- **Severity:** minor.
- **Measurement:** `__hc.debug({ stressLights: 64 })` in `fight`, High, left the light pass at 12.1 and 12.2 ms, the same as no flag (12.2 ms), and `stats().lights` at 64. `engine/debug/index.js` has `LIGHT_FLAGS = ['shadows', 'lights', 'fog', 'clouds']`, so the flag never reaches `lighting.setDebug`. With `stressLights` added to that list in a served copy, the pass rose to 16.5 ms (finding 5).
- **Fix:**
  - Add `stressLights` to `LIGHT_FLAGS` and report the stress lights in `stats().lights`.
  - Give `perf.e2e.mjs` a 128-light run at fight, High that logs the light pass when timers exist. On SwiftShader it should log the frame median as information.

### 7. The fog pass (ARCHITECTURE 3.2 row 1) is still not timed

- **Owner:** E3.
- **Severity:** minor (carried from R0a finding 6).
- **Measurement:** With the timer stand-in active, `stats().gpuMs` has 9 keys: `shadow, gbuffer, light, water, effects, glow, composite, upscale, ui`. There is no `fog`. `engine/light/index.js` times only `shadow` and `light`. The R0a E2 report asked E3 for a fog timer, and the E3 R0a entry does not list it as done.
- **Fix:** Wrap the fog update draw in `timer.begin('fog')` and `timer.end('fog')` with the renderer's timer, which is already picked up in `createLighting`. Its CPU part goes in `stats().fogCpuMs`.

### 8. A frame of `fight` still allocates 65 KB sampled (81 to 83 KB raw), 43% of it in the animator

- **Owner:** E5. EI owns the `game/view/scene.js` part (9.4 KB).
- **Severity:** minor.
- **Measurement:** `alloc.mjs`, 2 runs, 300 frames of fight at Low:
  - Sampled allocation: 64.8 and 65.5 KB per frame. Raw heap growth: 83.2 and 80.9 KB per frame. 5 and 10 heap drops (GCs).
  - At 60 fps that is about 4.9 MB/s.
  - By owner:

    | Owner | KB per frame | Main sites |
    | --- | --- | --- |
    | E5 | 28.3 | `animator.js` 20.9 (`reachGrips` 4.4, `crossesImpact` 4.2, `update` 3.5, `keyInSpan` 3.0, the closure at line 227 2.2, `weights` 1.4, `setGroundSpeed` 0.8, `emit` 0.8), `procedural.js:70` `update` 5.2, `ik.js` 2.1 |
    | EI | 9.4 | `scene.js` `draw` 3.9, `drawUnit` 2.8, `driveUnit` 2.8 |
    | E2 | 11.5 | `worldui.js:54` 7.4, `particles.emit` 1.2, `fillFrame` 1.1, `camera.invert` 0.9, `gbuffer.upload` 0.9 |
    | E3 | 2.6 | `flicker.lightLevel` 1.2, `shadow.fit` 0.9, `evalLights` 0.6 |
    | E9 | 0.6 | `frames.drawFrame` |

  - Causes I read in `animator.js`:
    - `crossesImpact` builds a `test` closure on each call.
    - `reachGrips` loops with `for (const hand in ik)`, a string key loop.
    - `keyInSpan` and `update` return or box doubles.
  - The GC self time in a 6 s play profile is under 3.8 ms, so this is not yet a stall. It grows with the unit count: 16 rigs here, and a match will have more.
- **Fix:**
  - E5: hoist `test` into a module-level function that takes `(s, prev, next, t, best)` and returns the best. Iterate grips over a precomputed array of hand indices. Keep the per-animator scratch in typed arrays. Add an allocation check to `anim.test.mjs`: 130 animators for 600 frames, under 1 KB per frame after warm-up, sampled the way `sim.test.mjs` does it.
  - EI: hoist the `world.each` closures in `scene.js` (`draw`, `nearestEnemy`) to module level.

### 9. World UI still allocates 7.4 KB a frame in `fight`, not the 0 to 32 B E2 reported

- **Owner:** E2.
- **Severity:** minor.
- **Measurement:**
  - `alloc.mjs` puts 7.35 and 7.40 KB per frame at `buildWorldUI` (`engine/render/worldui.js:54`, the `project(b.x, b.y, b.z, P)` line in the bar loop) with 200 bars and 20 numbers.
  - E2's R0a check in `render.test.mjs` used 110 rects in node and reported under 32 B. The in-game call goes through `projectLow` in `render/index.js` (a closure that reads `camInfo` and `size`) and through `b.hp ?? 1`, `b.mana`, `b.level` on the view's bar objects. The sampled bytes at that line are the inlined projection and number results.
- **Fix:** Profile `buildWorldUI` with the real `projectLow` and the EI bar objects (the shape of `barPool` in `scene.js`), not a node stub. Check that `P` stays a double array: initialize it as `new Float64Array(2)`, or as `[0.5, 0.5]` so it starts as doubles. Make `render.test.mjs` call it through the renderer's projection with 200 bars and 20 numbers.

### 10. Upscale at DPR 2 is 1.36 to 1.56 times its share

- **Owner:** E2.
- **Severity:** minor.
- **Measurement:** clash-night, Medium, 844x390 DPR 2 (1688x780 device pixels): upscale 7.1 of 80.3 ms (8.8%) and 6.4 of 63.1 ms (10.1%), against the phone share of 6.5%. That is 1.36 to 1.56 times. At 1280x720 it is 6.7 to 6.8%, 1.1 times the laptop share, so the overrun comes from fill at 1.3 Mpx. The shader is one `texelFetch` per device pixel. R0a left this as a note; I count it now because the rule is any pass over 1.25 times.
- **Fix:** Try `gl.blitFramebuffer` with `NEAREST` from the cropped low-res rectangle to the canvas. At an integer scale the sub-texel shift is a whole number of device pixels, so the blit source and destination rectangles can carry it. Keep the shader only where a blit cannot express the shift. Measure both at 844x390 DPR 2. If the blit is not faster, close this with that measurement.

## Notes, not findings (inside budget)

- **Draws:** 38 to 52 per frame (budget 150). **Triangles:** at most 59.7k (budget 400k).
- **CPU per frame** (`cpuMs`): median 0.9 to 1.3 ms, p95 at most 2.2 ms. `animMs` is 0.2 to 0.5 ms. The CPU budget of passes 0, 3, 6 and 10 is 3.4 ms. In play mode the JS self time was 257 ms over 6 s at Low, about 1.3 ms a frame. Top entries: `gbuffer.drawGroups` 16.6 ms, `main.render` 9.2 ms, `rig.mul34` 8.2 ms.
- **Upload:** 160 to 173 KB per frame in fight (`bufferSubData` 92 KB, `texSubImage2D` 68 to 80 KB) and 67 KB in lane-dusk, under 300 KB. That is up from 70 to 80 KB in R0a because of the rigs and particles.
- **GL calls:** 598 to 739 per frame. Of those, 208 to 238 are `vertexAttribPointer`, still re-specified each frame (R0a note). They are cheap inside `cpuMs` today.
- **Shares inside the rule:**

  | Pass | Measured share | Budget share |
  | --- | --- | --- |
  | Shadow | 6.7 to 12.7% | 18.5% |
  | G-buffer | 13.9 to 20.7% | 24.6% |
  | Light at 64 lights | 15.7 to 19.0% | up to 1.23 times |
  | Water | 0.9 to 6.4% | 6.2%; lane-dusk 1.03 times |
  | Effects | 1.0 to 6.9% | 9.2% |
  | UI | 0.9 to 1.8% | 6.2% |

- **Scene switch with first frame:** 27 to 95 ms.
- **Play mode at Low in SwiftShader:** 16 long tasks of 50 to 92 ms in 10 s after startup, and the rAF median is 33.4 ms. The JS self time is small (above), so these are waits on SwiftShader's GPU process, not engine stalls. The audio check had 0 long tasks during play.
- **Node:** sim, nav, flow, anim and the loop are in budget (see "What I ran"). The combined sim plus path tick maximum is 5.48 ms against 8 ms.
- **Environment:** `qa/browser/node_modules` and the root `node_modules` links are missing. `NODE_PATH=/opt/node-tools/node_modules` works for every browser check.
