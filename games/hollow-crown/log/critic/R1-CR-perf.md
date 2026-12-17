# R1 CR-perf: Hollow Crown game round R1 (G1 to G7, GI)

Critic: CR-perf. Date: 2026-12-06. I changed no game, engine or test file. Machine: 4 cores, load average 1.0 at the start (2.5 while two browsers ran). Headless Chromium from `/opt/node-tools/node_modules` (Playwright; `qa/browser/node_modules` is still missing in this checkout) with `--use-angle=swiftshader --enable-unsafe-swiftshader --ignore-gpu-blocklist`. The site was already up on 8765.

Score: 4 of 10. The one performance target CI can check still fails, and by more than at R0b. `perf.e2e.mjs` on the real fight gives a worst median of 39.4 ms against 33 ms. The composite is 2.0 to 2.65 times its budget share in every scene I timed. At High the shadow pass is about 1.6 times its share, and at Low the G-buffer is 1.32 times. Cold start to the title now misses 3 s at 1280x720, mostly because the palette LUTs are built on the main thread. The sim's mean tick is far inside its budget, but single ticks reach 13 to 16.5 ms against a max of 8 ms. A live match makes 132 to 155 KB of JS garbage a frame. Draws, triangles, bot think time on average and audio bake time all pass.

## What I ran

My scripts are in `log/critic/shots/R1/perf/scripts/`, and the raw output and screenshots are in `log/critic/shots/R1/perf/`.

- `qa/hollow-crown/perf.e2e.mjs`, default scene `match-fight`, Low, 640x360, 3 runs: 8 passed, 1 failed (table below).
- `passes.mjs`: the R0b timer stand-in. `EXT_disjoint_timer_query_webgl2` is faked, and each query is fenced by a 1-pixel read, so every pass is timed from GPU idle to GPU idle. The numbers are SwiftShader (CPU) milliseconds. I use them only as each pass's share of the summed passes and compare that with its share of the ARCHITECTURE 3.2 budget. I count `composite`, `pools` and `unitClean` together as pass 8, and I leave `fog` out of the sum, as R0b did. A pass is a finding when its share is above 1.25 times its budget share.
- `match.mjs`: a full bot match through `__hc.start({ bot: true })` (Brannoc, Normal, seed 1). It steps 30 ticks per frame, with `__hc.stats()` after each frame. At 1:00, 4:00, 8:00, 12:00 and 16:00 it times 150 single-tick frames, each with a GPU sync. I ran it twice at Low, 640x360. The first run had a second browser beside it, so I use only the second run's frame times.
- Fly-over, `match.mjs` in fly mode: High, 1280x720, a live match at 8:00 with the camera unlocked. The camera visits a 16 x 16 grid every 8 tiles over the 128-tile map, at zoom 0, 1 and 2, which is 768 spots.
- `flyspike.mjs` and `flyprof.mjs` check the CPU spikes seen in the fly-over (see "Not findings").
- `matchprof.mjs`: a CDP CPU profile of 600 single-tick frames of the live match from 7:10, Low, 640x360. Self time is split by file and function.
- `alloc.mjs` and `alloc2.mjs`: JS allocation per frame in the live match at 7:10, from `performance.memory` and the sampling heap profiler. They also measure retained growth over 3 x 600 frames, with a GC between each block.
- `load.mjs` and `loadprof.mjs`: cold start to `__hc.ready` (the title), 3 runs each at 1280x720 and at 640x360. Two real-mode loads (no `?test`) count long tasks. One CPU profile covers the time from navigation to the title.
- `simtick.mjs`: a full headless 5v5 bot match in node. It times every tick for bots, `stepSim` and `rules.step`, and checks the heap with `--expose-gc` every 900 ticks after the 1,800-tick warm-up. Seeds 1, 2 and 3 ran in parallel. Seeds 2, 1 and 4 then ran alone; I use the solo runs for the max figures.
- `heapsnap.mjs`: a heap snapshot diff of the headless match between tick 1,800 and tick 31,800.
- `recipes.mjs`: triangles and build time of all 66 recipes at lod 0 and lod 1.
- `qa/hollow-crown/sound.e2e.mjs`: 8/8, run for the bake time.

## Checks I could not run

- **Every real-GPU number.** There is no GPU, so the laptop budget (3.3 ms), the phone budget (6.3 ms) and the 60 fps laptop target with 128 lights (p95 at most 16.7 ms) are not measured. Pass figures are SwiftShader shares, not GPU milliseconds.
- **Real phone.** The 30 fps target at 844x390 DPR 2 on Medium was not run.
- **The fog pass.** The stand-in timer keeps the last value when a frame has no fog update, so I cannot tell whether the 10 Hz rate holds. Fog is left out of the shares.
- **A unit ablation of the G-buffer.** `__hc.debug({ units: false })` changes nothing in `match-fight` (finding 12), so I could not split the G-buffer between units and terrain.
- **Bot think and sim time inside the browser match** (finding 11). Node figures stand in for them.
- **Frame times in real play** (no `?test`) during a match. I measured only the title loop: rAF median 50.0 ms, p95 66.7 ms at 1280x720.
- **Listening.** It needs a person and is not a perf item.

## Result against ARCHITECTURE 5

| Target | Result |
| --- | --- |
| 60 fps laptop, High, 128 lights | Not run (no GPU). The 107-light High run in `perf.e2e`: median 69.8 ms, p95 84.8 ms in SwiftShader |
| SwiftShader 640x360 Low, median at most 33 ms (real fight) | **FAIL**: worst median 39.4 ms (39.1, 39.4, 35.6), p95 51.9 ms, max 70.0 ms. R0b: 36.2 to 36.7 ms on the testbed fight. GI reported 33.4 to 38.4 ms |
| Live bot match, Low 640x360 (not a stated target; context) | Medians 31.6 / 33.9 / 28.8 / 23.6 / 31.8 ms at 1:05, 4:05, 8:05, 12:05 and 16:05. p95 36.2 to 46.7 ms |
| 30 fps phone | Not run |
| Sim mean under 3 ms | PASS: mean 0.45 to 0.48 ms a tick (bots + sim + rules), p99 1.41 to 1.46 ms, solo runs |
| Sim max under 8 ms | **FAIL**: max 14.7 ms (seed 1) and 16.5 ms (seed 4). Seed 4 has 10 ticks over 8 ms, seed 1 has 3 (finding 6) |
| Heap growth under 1 MB after warm-up | **FAIL** as measured, 2.7 to 3.7 MB, but the growth is V8 code, not data (finding 7) |
| Bots under 1 ms a tick on average | PASS: 0.049 to 0.070 ms. The worst 1-second window mean is 0.42 to 0.67 ms solo |
| Load: cold start to title under 3 s | **FAIL** at 1280x720: 4.04, 3.54 and 3.07 s. PASS at 640x360: 2.66 to 2.76 s. R0b: 1.53 to 1.86 s (finding 5) |
| Under 150 draws, under 400k triangles | PASS. Match max 82 draws and 193k triangles (Low). Fly-over at High: max 126 draws (zoom 2, at 76,52), max 350k triangles (zoom 2, at 76,20), median 76 draws. That leaves 16% and 12.5% headroom |
| Audio bake all under 1.5 s (G7) | PASS: 152 patches in 423 ms (`sound.e2e`). The first `load()` took 335 ms; the load profile shows 245 ms in `bakeAll` |
| Particle upload under 300 KB a frame | PASS: at most 4000 x 32 B = 128 KB. The count sits at the 4000 cap (finding 10) |
| Recipe triangle caps (ARCHITECTURE 4.1) | PASS. Heroes 1,456 to 3,908 (cap 6k), creeps 1,222 to 1,956 (cap 2k), structures 724 to 2,460 (cap 12k). All 66 recipes build in 363 ms at lod 0 and 163 ms at lod 1 |

### perf.e2e.mjs (match-fight, Low, 640x360)

| Run | Median | p95 | Frames |
| --- | --- | --- | --- |
| 1 | 39.1 ms | 52.5 ms | 245 |
| 2 | **39.4 ms** | 51.9 ms | 245 |
| 3 | 35.6 ms | 49.4 ms | 268 |

Load in every run: 36 units, 36 rigs, 43 lights, at least 126 particles, 20 damage numbers, 70 draws, 104,992 triangles, no page errors. Low-res target 322x182, scale 2.

### Pass shares (stand-in timers, medians)

| Scene | shadow | gbuffer | light | water | effects | glow | comp+pools+clean | upscale | ui | Sum (no fog) |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| match-fight Low 640x360 (a) | 5.5 | 13.7 | 6.7 | 2.6 | 2.2 | 0.3 | 6.7+0.6+1.3 = 8.6 | 1.7 | 0.8 | 42.1 |
| match-fight Low 640x360 (b) | 5.3 | 12.8 | 6.1 | 2.6 | 2.1 | 0.2 | 6.0+0.6+1.3 = 7.9 | 1.7 | 0.8 | 39.5 |
| match-fight High 1280x720 | 24.2 | 21.3 | 8.3 | 4.3 | 2.0 | 3.1 | 10.1+0.8+1.6 = 12.5 | 4.4 | 0.7 | 80.8 |
| match-lane-dusk High 1280x720 | 17.5 | 13.3 | 6.0 | 4.0 | 0.6 | 2.8 | 9.4+0.5+1.5 = 11.4 | 4.4 | 0.8 | 60.8 |
| match-clash-night Medium 844x390 DPR 2 | 16.4 | 23.5 | 11.5 | 5.2 | 0.8 | 3.6 | 13.7+0.8+2.0 = 16.5 | 6.4 | 1.1 | 85.0 |

Budget shares:
- Laptop (3.25 ms): shadow 18.5%, gbuffer 24.6%, light 15.4%, water 6.2%, effects 9.2%, glow 4.6%, composite 7.7%, upscale 6.2%, ui 6.2%.
- Phone (6.2 ms): shadow 19.4%, gbuffer 24.2%, composite 8.1%, upscale 6.5%.

Measured shares over the 1.25 times line:

| Pass | Low fight | High fight | High lane-dusk | Medium phone clash-night |
| --- | --- | --- | --- | --- |
| Composite | 20.0 to 20.4% (2.6x) | 15.5% (2.0x) | 18.8% (2.4x) | 19.4% (2.4x) |
| Shadow | 13.1% | **30.0% (1.62x)** | **28.8% (1.56x)** | 19.3% |
| G-buffer | **32.4 to 32.5% (1.32x)** | 26.4% (1.07x) | 21.9% | 27.6% (1.14x) |

The other passes are inside the line: light 10 to 16%, water at most 6.6%, upscale at most 7.5% (1.17x on the phone), glow at most 4.2%, effects at most 5.2%.

## Findings

### 1. `perf.e2e.mjs` fails on the real fight: worst median 39.4 ms against 33 ms

- **Owner:** GI (owns the check and the render integration). Findings 2, 3 and 4 are the GPU parts, and they are also GI's.
- **Severity:** blocker. It is the only ARCHITECTURE 5 frame target CI can check.
- **Measurement:** medians 39.1, 39.4 and 35.6 ms, p95 49.4 to 52.5 ms, max 70.0 ms (table above). That is 19% over the limit and worse than R0b's 36.2 to 36.7 ms on the lighter testbed fight. The same scene measures 35.0 ms in `passes.mjs` with no timers. In the stand-in, the summed passes are 39.5 to 42.1 ms of a 49.1 to 50.4 ms frame. The JS work per frame is about 4.2 ms in the CPU profile (`matchprof.mjs`), so this is GPU-bound.
- **Fix:** cut about 7 ms of GPU time on Low. The two passes over their share on Low are composite (7.9 to 8.6 ms, finding 2) and G-buffer (12.8 to 13.7 ms, finding 4). Bringing the composite group down to its 7.7% share alone would save about 5 ms. Re-run the check 3 times on a calm machine after each change, and record all medians.

### 2. Composite, pools and unit cleanup take 2.0 to 2.65 times their budget share in every scene

- **Owner:** GI (engine render; E2 is closed and GI edited `composite.js` and `composite.glsl.js` in R1).
- **Severity:** major.
- **Measurement:** composite + pools + unitClean is 20.0 to 20.4% of the frame at Low (7.9 to 8.6 ms), 15.5% at High fight, 18.8% at High lane-dusk and 19.4% on the phone layout. The budget is 7.7% (laptop) and 8.1% (phone). GI's R1 cut took it from about 30% to about 24% on its own measure; that is still 2 to 2.6 times over.
- **Fix:** on Low, fold `pools` and `unitClean` into the composite shader rather than running them as their own full-screen passes. Each one reads and writes the whole low-res target. Also on Low, skip the crease and rim terms and keep only the 4-neighbour outline and the LUT. Keep the output pixel-identical on Medium and High, as GI did, and accept a documented difference on Low if the style critic signs it off.

### 3. Shadow pass at High: 1.56 to 1.62 times its budget share

- **Owner:** GI (engine light; E3 is closed).
- **Severity:** major.
- **Measurement:** shadow 24.2 ms of 80.8 (30.0%) in `match-fight` High 1280x720, and 17.5 of 60.8 (28.8%) in `match-lane-dusk` High. The budget share is 18.5%. On Low it is 13.1% because GI keeps terrain and skinned units out of it there (`noLowShadow`).
- **Fix:** the sun only changes with the mood, and the map is static. Render terrain and props into a cached shadow map that is redrawn only when the sun direction or the texel-snapped fit changes. Each frame, copy it and draw only units and moving fx casters on top. Another option is a 1024 map at High while the camera is moving. Measure the share again at High in both scenes.

### 4. G-buffer at Low: 1.32 times its budget share

- **Owner:** GI (draw path). G1 is needed if it turns out to be terrain or props.
- **Severity:** major.
- **Measurement:** 12.8 to 13.7 ms of 39.5 to 42.1 ms (32.4 to 32.5%) against 24.6% in `match-fight` Low. The scene draws 69 to 70 draws and 104,992 triangles with 36 rigs, and `report().statics` is 2,150 (the culling list, not the drawn count). I could not split units from terrain (finding 12). The recipes are light: the six heroes are 562 to 1,448 triangles at lod 1, so ten heroes and 26 creeps come to about 40k at most. That leaves roughly 60k or more for terrain and props.
- **Fix:** add a per-group triangle and draw count to `__hc.report()` (terrain chunks, props per recipe, units, structures). Then lower the larger one on Low, for example a coarser terrain chunk LOD on Low (G1's `map/scene.js`), or merge static props per chunk into one mesh. The target is a G-buffer share under 30.7% (1.25 x 24.6%) on Low.

### 5. Cold start to the title misses 3 s at 1280x720; the palette LUT build is the largest stall

- **Owner:** GI (engine render palette; `game/main.js` load order). G7 is named for the audio bake order only.
- **Severity:** major.
- **Measurement:**
  - `__hc.ready` at 1280x720 came at 4,037, 3,536 and 3,070 ms. At 640x360 it came at 2,690, 2,759 and 2,658 ms. R0b was 1.53 to 1.86 s.
  - A real-mode load (no `?test`) at 1280x720 has long tasks of 658 to 703 ms (from 439 ms), 860 to 920 ms (from 1,098 ms) and 670 to 683 ms (from 2,174 ms).
  - CPU profile to the title (2,813 ms run), inclusive times:
    - `makePalette` / `buildPaletteAtlas`: 640 ms, of which `buildPaletteLUT` takes 525 ms (`fillCells` 427 ms).
    - `loadMap`: 665 ms.
    - `showMapWorld`: 501 ms, which includes `setPalette` at 476 ms.
    - `bakeAll` (G7 audio): 245 ms.
    - `buildMapScene`: 155 ms.
  - At R0b the LUT for 13 places built in 219 ms. It now costs 525 ms on the main thread.
- **Fix:** build the 13 place LUTs offline into one PNG (the palettes are data in `content/palettes.js`) and upload it. If that is not done, cache the atlas in IndexedDB keyed by a hash of the palettes, or build it in a worker. Bake the audio patches after the title is drawn: sound cannot play before the first gesture, so G7's `load()` can wait for it. Target: `__hc.ready` under 3 s at 1280x720 in every run, and no long task over 200 ms before the title.

### 6. Single sim ticks reach 13 to 16.5 ms against a max of 8 ms

- **Owners:** G4 for the bot-think spikes; GI for the `stepSim` spikes (engine/sim; E7 is closed).
- **Severity:** major. The mean passes with 6 times headroom, but a 16 ms tick is a dropped frame at 60 fps.
- **Measurement:** `simtick.mjs`, one process alone. Ticks over 8 ms, given as [tick: total, think, stepSim, rules] in ms:
  - Seed 4, 10 ticks: [0: 16.5, 6.4, 9.2, 0.9], [4063: 9.5, 9.2, 0.3, 0], [4440: 13.2, 12.7, 0.5, 0], [4447: 8.9 with stepSim 8.8], [3188: 9.1 with stepSim 9.0], [19117: 10.8 with stepSim 10.7], [20732: 8.8 with stepSim 8.7], and others.
  - Seed 1, 3 ticks: [0: 14.7, 4.8, 8.1, 1.8], [379: 8.4 with stepSim 8.4], [495: 8.5 with stepSim 8.3].
  - Seed 2: [0: 10.4].
  - Think as a whole: mean 0.049 to 0.053 ms and p99 0.43 to 0.47 ms. The largest single think was 12.7 ms, against a 1 ms average budget at 5 Hz staggered thinking.
- **Fix:**
  - G4: find what the 9 to 13 ms thinks do (ticks 4063 and 4440 of seed 4). Spread that work over the stagger slots, or cap it per tick, as the 5 Hz staggered plan intends. Warm the brains in `createBots` so tick 0 is not a cold-start spike.
  - GI: profile `stepSim` at ticks 3188 and 19117 of seed 4, and at 379 and 495 of seed 1. Candidates are path requests (`engine/nav/astar.js step` shows in the browser profile), hash rebuilds and V8 deopts (finding 7). Re-check with `simtick.mjs` on seeds 1, 2 and 4 until no tick is over 8 ms after tick 0, and tick 0 is under 8 ms.

### 7. Heap growth after warm-up is 2.7 to 3.7 MB, all of it compiled code and deopt data

- **Owner:** GI (the target's measurement, and the sim if the deopts are real).
- **Severity:** minor.
- **Measurement:** `heapUsed` after a GC rises steadily: seed 2 goes from 10.48 MB at tick 2,700 to 13.77 MB at tick 36,000, and seeds 1, 3 and 4 add 2.71, 3.74 and 3.71 MB. The heap snapshot diff from tick 1,800 to 31,800:
  - Code objects: +106 (562 KB).
  - Code deopt data: +176 (258 KB).
  - TrustedFixedArray: +249 KB; relocation info: +235 KB.
  - Plain `Object`: +201 objects, 11 KB.

  Game data does not leak. The +176 deopt records over 30,000 ticks show code that keeps deoptimizing and recompiling all through the match. In the browser, retained heap over 3 blocks of 600 frames after a GC changed by -2,238, +112 and +32 KB, so there is no leak there either.
- **Fix:** run node with `--trace-deopt` on seed 2 and remove the repeating deopts (they also explain part of finding 6). Change the heap target's check to count data space only, or say in ARCHITECTURE 5 that code space is excluded.

### 8. A live match makes 132 to 155 KB of JS garbage a frame: G6 share

- **Owner:** G6.
- **Severity:** major (the shared total, findings 8 to 10b, gives 32 minor GCs in 300 frames).
- **Measurement:** `alloc.mjs` at 7:10, Low. `performance.memory` gives 132 KB a frame and the sampling profiler 154.8 KB a frame. G6 sites:

  | Site | KB a frame |
  | --- | --- |
  | `fx/weather.js:42` (`update`) | 9.55 |
  | `fx/pen.js:43` (`ring`) | 6.33 |
  | `fx/draw.js:45` (`shell`) | 3.70 |
  | `fx/draw.js:13` (`flameRing`) | 2.03 |
  | `fx/life.js:103` (`spawn`) | 1.77 |
  | `fx/player.js:198` (`runPart`) | 1.69 |
  | `fx/pen.js:11` (`hash2`) | 1.51 |
  | **Total** | **about 26.6** |

  In `alloc2.mjs`, `weather.update` alone gives 7.4 KB a frame. Its fallback closures on line 45 (`() => null`, `() => 0`, `() => false`) are made every frame when the view lacks those fields.
- **Fix:** hoist the fallback functions and every per-call array or object in `weather.update`, `pen.ring`, `hash2`, `draw.shell`, `flameRing`, `life.spawn` and `player.runPart` into module scratch. Target: under 2 KB a frame from `game/fx/` in the same probe.

### 9. Effects CPU is about 0.86 ms a frame against 0.4 ms

- **Owner:** G6.
- **Severity:** major (2.15 times the pass-6 CPU budget).
- **Measurement:** `matchprof.mjs`, 600 frames at 7:10 to 7:30, self time per frame:

  | Function | ms a frame |
  | --- | --- |
  | `fx/held.js` (nearly all `rgb`, line 15) | 0.484 |
  | `fx/player.js` | 0.124 |
  | `render/particles.js` (with `colorsOf` 0.053) | 0.080 |
  | `fx/draw.js` | 0.063 |
  | `core/color.js hex` (called from the fx color caches) | 0.058 |
  | **Total** | **about 0.86** |

  The G6 R1 entry already gave about 1.8 ms in SwiftShader. `rgb` does a `Map.get` on a `'#rrggbb'` string for every held pixel, and the held store is rebuilt each frame, with up to 4,096 pixels.
- **Fix:** turn effect colors into `[r, g, b]` arrays (or palette indices) once, when `FX` is loaded. Pass the arrays to `held.put` so the hot loop does no string lookup. Do not rebuild held shapes whose inputs did not change since the last frame (rings and domes of a still caster). Target: `game/fx/*` plus `particles.js` under 0.5 ms a frame in the same profile.

### 10. Particles sit at the 4000 cap in a normal match, and ambient effects hold 3000 or more with only 3 or 4 units in view

- **Owner:** G6.
- **Severity:** minor (upload size is inside budget; the cost is dropped effects and the fx CPU in finding 9).
- **Measurement:** in the match run, `stats().particles` reached 4,000 at 11:33 (27 units in view) and 3,984 at 11:38. 94 sampled frames were at 3,000 or more. Some of those were night frames with 3 to 6 units in view: 3,225 at 8:46, 3,645 at 9:17 and 3,375 at 4:35. The mean over the match was 1,034.
- **Fix:** give weather and ambient life a ceiling of their own, for example 1,500, so ability and death effects always have room under `CONFIG.maxParticles`. Report the store counts separately in `stats()`.

### 10a. Garbage, G5 share

- **Owner:** G5.
- **Severity:** minor.
- **Measurement:** the same probe as finding 8:

  | Site | KB a frame |
  | --- | --- |
  | `ui/minimap.js:52` (`drawMinimap`) | 3.48 |
  | `ui/hud-layout.js:32` (`toUiRect`) | 2.31 |
  | `ui/widgets.js:44` (`dim`) | 1.71 |
  | **Total** | **about 7.5** |

- **Fix:** reuse rect objects and arrays across frames (one scratch rect per widget slot). Target: under 1 KB a frame from `game/ui/`.

### 10b. Garbage, engine share

- **Owner:** GI (engine/ui, engine/anim, engine/light; the E packages are closed). G4 is named for the influence call.
- **Severity:** major.
- **Measurement:** the same probe as finding 8:
  - Engine UI, about 19.3 KB a frame: `ui/frames.js:50` (`drawFrame`) 9.03, `ui/imgui.js:34` (`rect`) 7.18, `panel` 1.56, `icon` 1.49.
  - Engine anim, 8.86 KB a frame: `anim/animator.js:141` 4.09, `anim/procedural.js:81` 3.27, `anim/ik.js:95` 1.50. The E5 target was 1 KB.
  - `light/tiles.js:35` (`lightReach`): 3.86 KB a frame.
  - `engine/ai/influence.js:31`: 4.39 KB a frame, a closure per `w.each` call, called from `game/bots/index.js:477` (`think`).
  - `render/draw.js:85` (`clear`): 2.50 KB a frame.
  - Native `subarray`: 7.03 KB a frame, and `Math.hypot` boxing: 4.26 KB a frame.
- **Fix:** move the UI immediate-mode rects and frames to a pooled scratch; replace `subarray` views made per frame with offsets; give `influence.update` a plain index loop over `w.live`, not a closure, and have G4 not force an update per think. Target: under 10 KB a frame for the whole match frame, measured as above.

### 11. Bot think and sim time cannot be read in the browser match

- **Owner:** GI.
- **Severity:** minor (it blocks a CR-perf check).
- **Measurement:** `game/view/match.js:70` sets `m.thinkMs = t1 - t0; m.simMs = t2 - t1` for the last tick only. `bots/headless.js:73` adds them up. So `__hc.state().match.thinkMs / ticks` gave 0.000 ms after 32,185 ticks, and `stats().thinkMs` is the last tick's value.
- **Fix:** keep running sums and maxima (`thinkMs`, `thinkMax`, `simMs`, `simMax`) in `match.js`, as `headless.js` does, and expose them in `stats()`.

### 12. `__hc.debug({ units: false })` has no effect in the map scenes

- **Owner:** GI.
- **Severity:** minor (it blocks the ablation in finding 4).
- **Measurement:** with the flag, `match-fight` Low has a G-buffer of 14.3 ms (12.8 ms without it), and the frame time is 33.6 ms (35.0 ms without it, untimed run), so the units are still drawn. `DEBUG_KEYS.F9` is `'units'`, but `RENDER_FLAGS` and `LIGHT_FLAGS` in `engine/debug/index.js` do not list it.
- **Fix:** wire `units` (and add `terrain` and `props`) to the view draw, so a critic can split the G-buffer and shadow costs.

## Not findings (checked)

- **Fly-over CPU spikes.** The unsynced fly-over showed `rendererCpuMs` of 267 to 1,018 ms on some frames, in both passes over the same path, so they are not lazy builds. With a GPU sync before each frame (`flyprof.mjs`), there were 0 frames over 50 ms in 256. The spikes were SwiftShader queue back-pressure: 17.6 s in `readPixels` for 256 frames, which is about 69 ms of GPU work a frame at High 1280x720.
- **Lights.** The match reaches 64 lights, the Low cap from ARCHITECTURE 3.5, so this is by design. The light pass share is 10 to 16%, inside budget.
- **Frame-prep and UI CPU.** Anim (rig, animator, procedural, sample) takes 0.49 ms, the scene 0.18 ms and the render submit about 0.5 ms with uploads, under the 2.0 ms budget. UI (engine/ui plus game/ui) takes about 0.25 ms, under 0.6 ms.
- **Match start.** `__hc.start` takes 224 to 251 ms. The first match frame has `animMs` 58.7 ms; this is a one-off at the loading screen.

## Status of the R0b CR-perf carry-overs

| R0b item | Now |
| --- | --- |
| perf.e2e median 36 to 39 ms | Worse on the real fight: worst 39.4 ms (finding 1) |
| Composite share 30.6% (target 9.6%) | 15.5 to 20.4% of the timed passes on the new grouping, still 2.0 to 2.65 times over (finding 2) |
| Light pass 20.1% (target 19.3%) | 10 to 16% on the map scenes: inside |
| Animators allocate 26 KB a frame (target 1 KB) | 8.9 KB a frame in the live match: better, still 9 times over (finding 10b) |
| Palette LUT on the main thread | 525 ms for the game's 13 places; R0b had 219 ms after its fix (finding 5) |
