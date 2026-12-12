# Hollow Crown: build plan

Role: lead engineer and planner. Date: 2026-12-06.
Contract: `design/ARCHITECTURE.md`. Game facts: `design/BIBLE.md`. Look: `refs/LOCKED.md`. OpenSpec change: `openspec/changes/add-hollow-crown/`.

Paths below are relative to the repo root unless they start with `engine/`, `game/` or `tools/` (then they are under `public/hollow-crown/`). `qa/hc/` means `qa/hollow-crown/`.

## Rules for every package

1. Read `STATUS.md`, `log/HISTORY.md`, `design/ARCHITECTURE.md`, and the inputs of your package. Look at every reference image you use with the Read tool.
2. Edit only the files your package owns. Each package also owns its tests, named in the table. If you need a change elsewhere, write it in your report and in `log/HISTORY.md` under "Requests".
3. Code against the APIs in `ARCHITECTURE.md`. If a dependency is not built yet, use a local stub inside your own test file, never in the other package's folder.
4. Done means every "done when" check passes and is recorded in your HISTORY entry with the command and its output summary.
5. Append one HISTORY entry when you finish: date, package id, role, what you made, files, checks, open issues.
6. A change that makes a critic metric worse is reverted in the next round (record the revert).
7. No file over 1.5 MB. No libraries. Plain short English in comments and docs.

## Rounds

| Round | Packages (run in parallel) | Then |
| --- | --- | --- |
| R0 Engine | E1 to E9 in parallel; EI (integrator) starts with stubs and wires them as they land | Critics CR-style, CR-perf, CR-code on the testbed scenes |
| R1 Game build | G1, G2a, G2b, G2c, G3, G4, G5, G6, G7 in parallel; GI (integrator) wires the match | All five critics |
| R2 Game fix | Same package split; each package fixes its critic findings first, then its remaining tasks | All five critics |
| R3 Polish | Same split, smaller; only critic findings and open spec scenarios | All five critics; final checks |
| R4 Ship | G8 arcade machine; GI writes the PR screenshots and runs the full check list | Final review |

E1 lands `engine/core` and `engine/gl` first (they are small); E2, E3, E4 and E9 build on them. Until then they test pure parts in node.

Between rounds the lead reads all critic reports, writes the next round's fix list into `STATUS.md` ("Round N fixes", one line per finding with its package), and goes back to research when a package is stuck on a missing reference or missing knowledge.

---

## Round R0: Engine

### E1 Core and GL
- Owns: `engine/core/*`, `engine/gl/*`, `qa/hc/core.test.mjs`, `qa/hc/gl.e2e.mjs`.
- Inputs: ARCHITECTURE 2.1, 2.2, 3.5; research/engine.md 2, 10; research/rendering.md 3.
- Done when:
  - `node qa/hc/core.test.mjs` passes: loop runs exactly 30 steps per simulated second at 30, 60, 144 Hz frame rates and never more than 4 per frame; RNG streams are reproducible from one seed and independent; `sinT/cosT/atan2T` within 1e-4 of `Math` and bit-identical across two runs; events flush once per tick.
  - `gl.e2e.mjs` (SwiftShader) creates the context, compiles a test program (an error shows the source line), renders to an MRT target, reads it back, and survives a forced `WEBGL_lose_context` lose and restore with the test texture rebuilt.
  - `caps` logs every `MAX_*` value from research/rendering.md 3.
- Critic metrics: code (API names match ARCHITECTURE, no allocation in `loop.tick`).

### E2 Renderer
- Owns: `engine/render/*` (incl. `render/shaders/*`), `qa/hc/render.test.mjs`, `qa/hc/render.e2e.mjs`, `qa/hc/shimmer.e2e.mjs`.
- Inputs: ARCHITECTURE 2.3, 3; research/rendering.md 2.1 to 2.3, 2.7 to 2.9, 2.11 to 2.14; LOCKED.md style rules; `refs/locked/style/A-01-battlefield.webp`, `lock-A01-lane-units.webp`, `B-05-creep-clash.webp`.
- Done when:
  - `node qa/hc/render.test.mjs`: `lowResSize` gives 427x240 (+2 margin) at 1280x720, 262x565 at 390x844 DPR 2, 565x262 at 844x390 DPR 2, integer scale always; camera snap remainder in [-0.5, 0.5]; palette LUT maps each palette color to itself and any color to its OKLab-nearest.
  - `render.e2e.mjs` on a testbed (boxes, a lathe tower, a sphere unit, a lamp): outline pixels exist on the near side only and are never lighter than both neighbors; unit-flag objects have a dark border on 100% of silhouette pixels; with palette on, 100% of low-res pixels are palette colors; glow halo at most 2 px; water shows at least 3 depth bands and a foam line.
  - `shimmer.e2e.mjs`: 10 s pan at 3 tiles/s; static pixels identical between frames after undoing the integer shift; the on-screen shift changes by fractions of a texel (smooth).
  - Debug toggles (palette, outlines, glow, pass views) work through `setDebug`.
- Critic metrics: style (outline, no blur, colors at most 48), perf (passes 3, 5 to 9 inside the ARCHITECTURE 3.2 budget in `__hc.stats().gpuMs` where timers exist).

### E3 Lighting and shadows
- Owns: `engine/light/*`, `qa/hc/light.test.mjs`, `qa/hc/light.e2e.mjs`.
- Inputs: ARCHITECTURE 2.4, 3.2; research/rendering.md 2.4 to 2.6, 2.10; BIBLE 9; LOCKED.md "Shading" and "Light"; `refs/locked/places/mood-*.webp`, `B-05-creep-clash.webp`, `refs/locked/structures/emb-heart.webp` (best stepped pool).
- Done when:
  - `node qa/hc/light.test.mjs`: moods return the BIBLE 9.1 values at 1:00, 2:45, 4:00, 0:15 and blend over 20 s; tile lists put each light in exactly the tiles its radius touches, cap 32 per tile keeping the brightest; flicker is deterministic per seed.
  - `light.e2e.mjs`: one lamp on a flat plane at night gives 3 or 4 distinct rings along a ray (pool test); a lit sphere shows exactly 3 bands, a metal sphere 4; a cast shadow edge on the plane is hard (at most 1 px dither); 256 lights on screen render with no tile over 32; shadow edges do not move during a slow camera pan; fog of war shows 3 levels with an edge of at most 2 px.
  - Day, dusk and night renders of the testbed next to `mood-2-day`, `mood-3-dusk`, `mood-4-night` saved for the critic.
- Critic metrics: style (bands, pool rings, hue-shifted shadows toward the mood's shadow tint), perf (shadow at most 0.6 ms and light pass at most 0.5 ms laptop budget).

### E4 Model builder and model tools
- Owns: `engine/mesh/*`, `tools/index.html`, `tools/model.html`, `tools/model.js`, `games/hollow-crown/tools/serve.mjs`, `games/hollow-crown/tools/model/*`, `games/hollow-crown/tools/palette/*`, `qa/hc/mesh.test.mjs`, `qa/hc/model-tool.e2e.mjs`.
- Inputs: ARCHITECTURE 2.5, 4.1 to 4.3, 4.5; research/engine.md 13; `refs/locked/heroes-1/brannoc-sheet.webp`, `refs/locked/structures/emb-towers.webp`, `refs/locked/structures/props-trees.webp`.
- Done when:
  - `node qa/hc/mesh.test.mjs`: every primitive and op gives closed, consistent-winding meshes with valid normals; lathe, extrude, sweep, SDF surface nets and greedy voxels match vertex and triangle counts for fixed inputs; `buildRecipe` is deterministic by seed; `validateRecipe` rejects an unknown op, a missing bone and an off-palette color.
  - Three proof recipes in `games/hollow-crown/tools/model/proof/` (kept out of `game/`): an Emberhold Watch (from `emb-towers`), a pine (from `props-trees`), and Brannoc's kiln body (from `brannoc-sheet`).
  - `node games/hollow-crown/tools/model/compare.mjs proof` writes side-by-side PNGs and metrics; the Watch proof reaches silhouette IoU at least 0.85 and palette fit at least 90%.
  - The model viewer runs under `serve.mjs`, shows model and reference side by side for all four views, rebuilds on recipe edit within 200 ms for a 6k-triangle model.
  - `palette/build.mjs` prints the color count per place, every place at most 48.
- Critic metrics: style (the proof models vs their references), code (recipe format exactly as ARCHITECTURE 4.1).

### E5 Animation
- Owns: `engine/anim/*`, `tools/anim.html`, `tools/anim.js`, `games/hollow-crown/tools/anim/sync.mjs`, `game/content/anim/*.json` (synced copies only), `qa/hc/anim.test.mjs`, `qa/hc/anim-tool.e2e.mjs`.
- Inputs: ARCHITECTURE 2.6, 4.4; research/engine.md 12; `design/anim/README.md` and the three JSON files; `refs/locked/heroes-2/mirrow-poses.webp`, `refs/locked/heroes-1/brannoc-sheet.webp`.
- Done when:
  - `node qa/hc/anim.test.mjs`: all three tables load (both rest modes) with zero errors; sampling at each key time returns the key angles within 0.01 deg; `step` ease holds; events fire once per pass, also across loop wrap and at large dt; crossfade weights sum to 1; `warpEventTo` puts `hit` exactly on the requested time; pose step changes the pose only at `poseHz`; two-bone IK reaches a reachable target within 0.001 tiles; stride matching caps playback rate.
  - The anim viewer plays every clip of every unit with stick figures and a box-part stand-in model; foot slide on run cycles at most 1 low-res px per step at default zoom (shown in the viewer, logged in the test).
  - `sync.mjs` copies every `design/anim/*.json` (so later tables such as `units-2.json` need no change), writes `game/content/anim/index.json` with the file list, and runs `python3 -I games/hollow-crown/tools/anim/check_anim.py` on each.
- Critic metrics: motion (key poses vs `mirrow-poses` and the sheet panels named in each key's `ref`; event timing at 35% of the BIBLE interval within one tick; foot slide).

### E6 Navigation and level
- Owns: `engine/nav/*`, `engine/level/*`, `qa/hc/nav.test.mjs`, `qa/hc/level.test.mjs`.
- Inputs: ARCHITECTURE 2.7; research/engine.md 4 to 6, 15; BIBLE 8.
- Done when:
  - `node qa/hc/nav.test.mjs`: on a 256x256 test grid A* finds optimal octile paths (checked against Dijkstra on 200 random pairs); no path cuts a blocked corner; budgeted search gives the same result as sync; string pulling keeps line of sight with clearance; flow fields lead every walkable cell of the lane band to the goal; a dynamic block rebuilds only touched tiles; 200 path requests in one tick stay under 4 ms in node.
  - `node qa/hc/level.test.mjs`: RLE round-trips; `validate` reports a disconnected lane, an unreachable cell and a prefab on a blocked cell; a sample level instantiates.
- Critic metrics: perf (timings above), code.

### E7 Simulation framework and AI runtime
- Owns: `engine/sim/*`, `engine/ai/*`, `qa/hc/sim.test.mjs`, `qa/hc/ability.test.mjs`, `qa/hc/ai.test.mjs`.
- Inputs: ARCHITECTURE 2.8; research/engine.md 3, 6 to 11, 14; BIBLE 4 (ability shapes), 7 (tower rules), 14.
- Done when:
  - `node qa/hc/sim.test.mjs`: generational ids reject stale ids; hash queries equal brute force on 1000 random units; 120 units in a crowd have no overlap above 5% of radius after 300 ticks and no stuck unit; tracking projectiles hit, free projectiles do not tunnel at 40 tiles/s; damage queue order is fixed; armor uses `15/(15+a)`; status stacking follows each rule; same seed and commands give the same `stateHash` after 9000 ticks in two runs; no heap growth over 1 MB after warm-up in a 9000-tick run (`--expose-gc`).
  - `node qa/hc/ability.test.mjs`: every op runs; a sample of four BIBLE abilities as data (Shovelful of Coals, Fuse Bolt, Root Snare, Echo Note) behave as written (radius, delay, damage per rank, statuses); a bad definition fails with id and path.
  - `node qa/hc/ai.test.mjs`: curves and scoring are deterministic; hysteresis prevents flip-flop in a two-option test; behavior tree runtime returns correct states; influence map threat peaks at enemy positions.
- Critic metrics: perf (mean tick under 3 ms with 120 units, 10 heroes and 200 projectiles in node), code.

### E8 Audio engine
- Owns: `engine/audio/*`, `qa/hc/audio.test.mjs`, `qa/hc/audio.e2e.mjs`.
- Inputs: ARCHITECTURE 2.9; research/engine.md 16; BIBLE 15.
- Done when:
  - `node qa/hc/audio.test.mjs`: patch validation; music scheduler (with a fake clock) schedules notes ahead by 100 ms and never twice; voice limit and 40 ms repeat guard hold.
  - `audio.e2e.mjs`: no audio before a gesture; after a click the context runs; `bakeAll` of 20 test patches takes under 300 ms; hidden tab suspends the context; shown tab resumes it.
- Critic metrics: perf (bake time, no main-thread stalls over 16 ms during play), code. Listening needs a person; say so.

### E9 Input and UI
- Owns: `engine/input/*`, `engine/ui/*`, `qa/hc/input.test.mjs`, `qa/hc/ui.e2e.mjs`.
- Inputs: ARCHITECTURE 2.10, 7; BIBLE 13; research/gameplay.md 4.14; `refs/locked/ui-fx/title.webp`; unlocked `refs/ui-fx/hud*` for layout only.
- Done when:
  - `node qa/hc/input.test.mjs`: the desktop key map produces the right command objects (stamped with the tick) from synthetic events; remap saves and loads; touch drag-to-aim gives a direction and a cancel; gamepad mapping from a fake pad state.
  - `ui.e2e.mjs`: fonts render 5x7, 3x5 and 7x11 glyphs pixel-exact (compare to the glyph bitmaps); a panel, button, bar and cooldown sweep (16 steps) draw in at most 2 draw calls; keyboard focus moves with arrows; layouts at 1280x720, 390x844 and 844x390 place test widgets inside the safe area; touch buttons measure at least 44 css px on the shorter side.
- Critic metrics: style (UI frames vs `title.webp` panel: 1 px dark outline, 1 px light top edge, flat fills, no smooth text), code.

### EI Engine integrator
- Owns: `index.html`, `engine/API.md`, `engine/debug/*`, `game/main.js`, `game/test.js`, `game/view/*`, `games/hollow-crown/tools/shots.mjs`, `qa/hc/boot.e2e.mjs`, `qa/hc/perf.e2e.mjs`, `qa/hc/layout.e2e.mjs`.
- Inputs: all of ARCHITECTURE; the E packages' reports.
- Done when:
  - `boot.e2e.mjs`: `/hollow-crown/?test` reaches `__hc.ready`; no console errors; `__hc.limits()` lists caps.
  - Testbed scenes `lane-dusk` and `clash-night` render primitive stand-ins in the A-01 and B-05 framings with lights, shadows, fog, water, particles and debug overlays.
  - `perf.e2e.mjs`: SwiftShader, 640x360, Low, 200 moving stand-in units and 64 lights: median frame time at most 33 ms over 10 s; draws under 150.
  - `engine/API.md` matches the built code (names checked by a script in the test).
- Critic metrics: perf, code.

---

## Rounds R1 to R3: Game

Before R1 starts, GI creates every game file named below as a stub with the agreed exports, so imports never fail. Owners replace the stubs.

### G1 Map and places
- Owns: `game/content/map/*`, `game/content/places.js`, `game/content/moods.js`, `game/content/weather.js`, `game/content/palettes.js`, `game/content/models/props/*`, `tools/map.html`, `tools/map.js`, `games/hollow-crown/tools/map/*`, `qa/hc/map.test.mjs`, `qa/hc/places.e2e.mjs`.
- Inputs: BIBLE 8 to 11; LOCKED.md "places"; all of `refs/locked/places/`, `refs/locked/structures/props-*.webp`, `refs/locked/style/*`; unlocked `refs/places/river-wellstone-ford-dawn.webp` (layout only).
- Done when:
  - `node qa/hc/map.test.mjs`: the level validates; every BIBLE 8.2 position is within 0.5 tile; the map is point-symmetric around (64, 64) for walk, height and entities; lane lengths are about 140 (middle) and 190 (sides) within 10%; each jungle has 2 entrances from each neighbor lane and 1 to the river; secret paths are 2 tiles wide and fully brushed.
  - Props recipes for every prop in `props-trees`, `props-rocks`, `props-ruins`, `props-bridges`, lamp post, brazier, torch, pod lantern, reeds, mushrooms, crystals, the Crown ring.
  - `places.e2e.mjs`: a screenshot of each of the 13 places at its signature mood (BIBLE 18 item 2) and the four `mood-*` framings of A-01, saved for the critic; color count at most 48 per place; light pools stepped.
- Critic metrics: style (each place vs its locked image: layout reads the same, palette fit at least 90%, tree and lamp scale per LOCKED.md; the Crown ring hollow with thin crack light), perf (whole map: draws under 150 at any camera spot, measured by a scripted fly-over).

### G2a Hero models
- Owns: `game/content/models/heroes/*`, `game/content/scale.js`, `qa/hc/heroes-models.e2e.mjs`.
- Inputs: BIBLE 4; `refs/locked/heroes-1/*`, `refs/locked/heroes-2/*`; `refs/heroes-1/NOTES.md`, `refs/heroes-2/NOTES.md` (Sela, Oriel and Wren were not locked; follow BIBLE text and the notes); `design/anim/heroes-1.json`, `heroes-2.json` (joint names, proportions).
- Done when:
  - Six recipes pass `validateRecipe`; every bone named in the pose table has parts or is a pure pivot.
  - `compare.mjs heroes`: Brannoc, Mirrow, Gorrum silhouette IoU at least 0.80 on their locked turnarounds; Wren at least 0.75 on `wren-closeup` front; Sela and Oriel reviewed by the critic against the BIBLE text (no locked sheet).
  - In game camera each hero is 20 to 24 low-res px tall; each carries its personal light (BIBLE 4) as a stepped pool; signature color distance under 0.08.
  - Every clip of the hero plays in the anim viewer on the real model with no part separation at joints larger than 1 low-res px.
- Critic metrics: style (IoU, palette, height, outline, signature shapes: Brannoc's kiln and shovel, Sela's candle hat and lantern crossbow, Oriel's goggles up and blowpipe bead, Mirrow's wing eye-spots and claws, Gorrum's knuckle stance and stone fists, Wren's bell robe with no feet, two-prong staff and three shards), motion (clips on the model read at game scale).

### G2b Creep, monster and boss models
- Owns: `game/content/models/units/*`, `games/hollow-crown/tools/anim/units2_poses.py`, `design/anim/units-2.json` (new table for the units that have none), `qa/hc/units-models.e2e.mjs`.
- Inputs: BIBLE 5, 6; `refs/locked/units/*`; LOCKED.md "units" (Kilnguard, Sporecaster and Cindermaw sheets are not locked; follow the notes there); `refs/units/cindermaw-ingame.webp` for the single crescent shard; `design/anim/units.json`.
- Done when:
  - Recipes for Kilnguard, Sparkslinger, Bellows Ram, Barkling, Sporecaster, Geode Beetle, Thornback, Lampmoth, Cairnback, Pebbling, Mirefin, Cindermaw, each with its empowered variant where BIBLE 5 has one.
  - `units-2.json` in the shared format for Kilnguard, Sporecaster, Geode Beetle, Lampmoth, Cairnback, Pebbling, Mirefin passes `check_anim.py`; `sync.mjs` copies it on the next run.
  - `compare.mjs units`: IoU at least 0.80 on every locked sheet; creeps 12 to 15 px, siege and camp monsters 18 to 26 px, Cindermaw about 60 px long in game camera.
- Critic metrics: style (as above; Kilnguard shield emblem is a plain broken ring; Sporecaster lilac spots, no halos), motion (walk cycles on the lane: stride matched, foot slide at most 1 px).

### G2c Structure models
- Owns: `game/content/models/structures/*`, `qa/hc/structures-models.e2e.mjs`.
- Inputs: BIBLE 7; `refs/locked/structures/*`; LOCKED.md "structures" (Veilwood towers, Gate and Bloomstone not locked; follow the notes there).
- Done when:
  - Recipes for both factions' Watch, Keep, Gate (arch along the lane), Spire, Crownstone with four damage stages, fountain, shop; Hold Fast shell variant.
  - `compare.mjs structures`: IoU at least 0.85 on locked images; Watches 55 to 70 px, Crownstone about 90 px tall in game camera; Hearthstone pool matches the 4-step pool of `emb-heart`.
  - Brazier beam of Emberhold towers sweeps only at night; Veilwood pods pulse.
- Critic metrics: style (IoU, palette, pool steps, the Bloomstone lifted about one tile with only hard halos).

### G3 Rules and content data
- Owns: `game/content/index.js`, `game/content/heroes.js`, `game/content/abilities.js`, `game/content/items.js`, `game/content/units.js`, `game/content/structures.js`, `game/content/economy.js`, `game/rules/*`, `qa/hc/rules.test.mjs`, `qa/hc/kits.test.mjs`.
- Inputs: BIBLE 4 to 7, 14, 16; research/gameplay.md 4 and 5; ARCHITECTURE 2.8, 8.
- Done when:
  - `node qa/hc/kits.test.mjs`: each of the 24 abilities and 6 traits matches its BIBLE row (target type, radius, range, damage per rank, cooldown, mana, statuses, durations) in a scripted scenario.
  - `node qa/hc/rules.test.mjs`: wave timing and composition at 0:15, 3:00, 6:00, 10:00; scaling every 2:00 capped at 7; tower order and backdoor guard; tower ramp +20% per hit to +60%; Hold Fast; camps at 0:45 and respawn rule and 8-tile leash; Mirefin at 3:00 and Cindermaw at 6:00 with rewards; gold and XP; respawn; shop within 14 tiles; sell rules; finishing rule from 13:00; hard stop at 20:00; vision 13 by day and 7 by night.
- Critic metrics: gameplay (BIBLE conformance), code.

### G4 Bots
- Owns: `game/bots/*`, `qa/hc/bot.mjs`, `qa/hc/bots.test.mjs`.
- Inputs: BIBLE 4, 14, 16, 17; research/engine.md 11; research/gameplay.md 4.12.
- Done when:
  - `node qa/hc/bot.mjs 10 normal 1`: at least 8 of 10 matches end between 11:00 and 16:00; no unit stuck over 5 s; every hero casts every ability at least once per match on average; bots buy in BIBLE order; Cindermaw is fought in at least half of the matches.
  - Easy wins less than Hard against the same Normal team in a 10-match series each.
  - Bot think time under 1 ms per tick on average.
- Critic metrics: gameplay (lanes held, last-hit rate by difficulty, retreats at low HP), perf.

### G5 HUD and menus
- Owns: `game/ui/*` (incl. `game/ui/screens/*`, `game/ui/touch-layout.js`), `qa/hc/hud.e2e.mjs`, `qa/hc/screens.e2e.mjs`, `qa/hc/touch.e2e.mjs`.
- Inputs: BIBLE 13, 16; ARCHITECTURE 7; `refs/locked/ui-fx/title.webp`; unlocked `refs/ui-fx/hud*`, `hero-select*`, `victory-*` for layout only.
- Done when:
  - `screens.e2e.mjs`: title, side, pick, loading, pause, settings, how to play, result reach each other by keyboard only, by mouse, by touch and by a fake gamepad; settings persist after a reload.
  - `hud.e2e.mjs` at 1280x720, 390x844 and 844x390: every HUD element of BIBLE 13 present, inside the safe area, no overlaps (bounding boxes from `__hc`); text only from the pixel fonts.
  - `touch.e2e.mjs`: move stick, attack, drag-to-aim and cancel work with synthetic touches; every touch control at least 44 css px on its shorter side.
  - Title screen screenshot next to `title.webp`.
- Critic metrics: style (frames, fonts, faction trims, title vs `title.webp`), layout (the three sizes).

### G6 Effects
- Owns: `game/fx/*`, `qa/hc/fx.e2e.mjs`.
- Inputs: BIBLE 4 to 7, 11; `refs/locked/ui-fx/fx-*.webp` (8 strips) and `fx-all.webp`; LOCKED.md "ui-fx" notes.
- Done when:
  - Effects for all 24 abilities, both basic projectiles, creep and tower shots, hits, deaths (shards, embers, spores), building stages and collapse, Cindermaw attacks and telegraphs, Hold Fast shell, recall, level up, weather (rain, mist, ash, spores, wind) and ambient life (crows, fireflies, frogs, fish, moths, rabbits, beetles, smoke).
  - `fx.e2e.mjs` records each locked FX strip's effect as a frame strip at the same zoom, saved next to the reference for the critic; every effect adds stepped light pools where it glows; no particle is blended across two pixels.
  - At most 4000 particles and 256 lights in the `fight` scene.
- Critic metrics: style (each strip vs its locked reference: shapes, colors, stepped halos), motion (timing matches the ability's cast point and the anim events), perf (effects pass at most 0.3 ms laptop).

### G7 Audio and music content
- Owns: `game/audio/*`, `qa/hc/sound.e2e.mjs`. Writes in its report how a player starts sound, for G8's `quiet.mjs` entry.
- Inputs: BIBLE 15; research/engine.md 16; the anim event and sound ids in `design/anim/README.md`.
- Done when:
  - Patches for every sound id in the pose tables and every ability, hit, tower shot, building fall, UI click, coin; songs for menu, Emberhold day, Veilwood day, night, fight layer, boss, victory, defeat; beds for each place.
  - `sound.e2e.mjs`: no sound before a gesture; music state follows the mood and the fight layer turns on during a scripted hero fight; at most 32 voices; hidden page silent.
  - Loudness check of each song and bed through an `OfflineAudioContext` render: peaks under -1 dBFS, beds 10 to 14 dB under music.
- Critic metrics: audio (mix rules of BIBLE 15), perf (bake all under 1.5 s on desktop). Listening by a person is noted as not done if no one can.

### GI Game integrator
- Owns: everything EI owns, plus the stubs before R1, `qa/hc/match.e2e.mjs`, `qa/hc/style.e2e.mjs`, `qa/hc/input.e2e.mjs`.
- Done when:
  - `match.e2e.mjs`: `__hc.start()` then 20 minutes of game time with the player as a bot reaches a result screen with a winner and no console errors.
  - `style.e2e.mjs`: in `lane-dusk`, `clash-night` and `day` scenes, hero height 20 to 24 px, creep 12 to 15 px, unit outline 100%, at most 48 colors, pools of 3 or 4 rings; screenshots saved next to A-01, B-05 and C-01.
  - `input.e2e.mjs`: every desktop control in the spec issues its command in a match.
  - `perf.e2e.mjs` on the real `fight` scene meets the SwiftShader target.
- Critic metrics: all.

### G8 Arcade machine (R4 only)
- Owns: `public/index.html` (one cabinet article and the `strategy` group entry), `public/arcade/switch.js` (one `GAMES` entry), `public/corridor/index.html` (one `PIECES` entry, `ART`, counts, `DATES`), `public/arcade/game-dates.json` (one entry), `public/arcade/hollow-crown.webp` (cabinet screen art), `qa/arcade/machines.mjs` (`ADDED`), `qa/arcade/quiet.mjs` (one `PAGES` entry, using G7's note on how sound starts).
- Inputs: `AGENTS.md` "New games"; `.agents/skills/arcade-machine/SKILL.md`; a game screenshot in the A-01 framing.
- Done when: `node qa/arcade/machines.mjs` passes with the site served; the cabinet sits at the end of the Strategy row after Silent Depth; marquee shows the whole title and subtitle at 1280, 390 and 320 (subtitle hidden in short windows 360x640 and 800x600); screenshots at the three widths saved for the PR; the Corridor cabinet follows Silent Depth with renumbered counts; All Games search finds it.
- Critic metrics: arcade checks.

---

## Critics

Critics never edit game files. They write a report to `log/critic/<round>-<name>.md` with numbered findings, each naming the package that owns the fix and the measurement behind it.

| Critic | Checks | Pass bar |
| --- | --- | --- |
| CR-style | Screenshots and model compares vs `refs/locked/` and LOCKED.md "How to check a frame" | All ARCHITECTURE 4.5 metrics; side-by-side reads as the same world as A-01 (critic's 1 to 10 score at least 7 per scene) |
| CR-motion | Anim viewer and in-game captures vs pose tables, locked pose sheets and (when they exist) motion clips | Key poses within 5 deg of the table; hit and release within one tick of the sim; foot slide at most 1 px; pose step visible at poseHz; secondary motion settles within 0.5 s |
| CR-perf | `perf.e2e.mjs`, `__hc.stats()`, node bot timings | ARCHITECTURE 5 targets; any pass over its budget by 25% is a finding |
| CR-code | API conformance, ownership, tests, no libraries, no allocation in the tick, file sizes | All E and G tests green; no file over 1.5 MB; no import outside the contract |
| CR-game | Bot matches, BIBLE conformance, originality (no borrowed names or terms), spec scenarios | Every spec scenario has a passing check or a stated reason |

---

## Open risks

1. **No motion clips.** The fal balance is exhausted, so all pose tables are authored, not measured. Motion critics judge against pose sheets only. When image or video credits return, run `tools/motion/` and re-key; the engine does not change.
2. **Unlocked references.** Sela, Oriel and Wren sheets, Kilnguard, Sporecaster, Cindermaw sheets, Veilwood towers, Gate and Bloomstone, the HUD, hero select and victory screens, Wellstone Ford, Moth Run and Reed Tunnel have no locked image. Builders follow BIBLE text and the notes; critics judge those by rules, not IoU.
3. **SwiftShader speed.** A full 5v5 fight with shadows and 64 lights may miss 30 fps at 640x360 in software. Fallback: `?test` steps the game by ticks for checks, and the perf target in CI is measured on Low.
4. **48-color limit.** Shared ramps, faction keys and a place palette add up to more than 48. The palette tool merges; the style critic must accept the merges or ask for fewer ramps.
5. **Generated references vs real-time light.** The image models could not draw hard stepped pools or halo-free crystals. Engine light rules win over pictures; critics must not mark the engine down for differing from a picture's soft halo.
6. **Scale.** The locked sizes need display heights larger than true scale (hero 2.4 tiles tall on a 1-tile body). Sim radii stay true; crowded lanes may overlap visually. CR-style watches readability in `clash-night`.
7. **Pose-table rest modes.** `heroes-1.json` uses a bind rest pose; the others use the sheet pose. The loader handles both; a mistake here shows as twisted limbs, so E5's test checks one key per unit against a stick render.
8. **No real GPU or phone in CI.** The 60 fps laptop target and phone targets must be checked by a person; reports must say when they were not.
9. **Scope.** 6 heroes, 13 places and a full match is large. If R2 ends with gaps, cut in this order: weather variety, ambient life species, secret path art, 3v3 option. Never cut: the match loop, the six heroes, the pixel look, the three layouts.
