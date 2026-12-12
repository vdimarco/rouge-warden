# R2 graphics research: pixelcore methods for our engine

Package: GFX-research, round R2. Date: 2026-12-11.
Input: the user asked to "level up the graphics" and installed the pixelcore skill. We keep our own WebGL2 engine. We port pixelcore's methods into our passes. We do not use its engine.

Read for this file:
- pixelcore: `SKILL.md`, `references/light.md`, `surfaces.md`, `style.md`, `checks.md`, `primitives.md`, `scenes.md`, and `scripts/look.mjs`. pixelfx `SKILL.md` (skimmed: fx strips, not world light).
- Critics: `log/critic/R1-CR-style.md`, `R1-CR-perf.md`, `R2-CR-game.md`, `R2-CR-code.md`.
- Anchor: `refs/locked/style/A-01-battlefield.webp` and `refs/LOCKED.md`.
- Code: `engine/render/` (composite, palette, poolmap, water, glow, decals, gbuffer), `engine/light/` (lightpass, tiles, moods), `game/content/map/scene.js` (the map build; there is no `game/map/`), `game/view/`.
- The R2 fix entries of 2026-12-11 in `log/HISTORY.md`: GFX-light (night lift, shimmer fix), GFX-ground (calmer day ground), G5 (player mark). The plan below builds on them and undoes none of them.

Finding ids: `R1-style-N` (R1-CR-style), `R1-perf-N` (R1-CR-perf), `R2-game-N` (R2-CR-game), `R2-code-N` (R2-CR-code), `lead-N` (STATUS "Lead notes for GI", N in order).

## 1. Baseline

Grader: `qa/hollow-crown/look.mjs` (new, this package). Method and metric list: its header. Run:

```sh
NODE_PATH=/opt/node22/lib/node_modules node qa/hollow-crown/look.mjs --moods dawn,day,dusk,night --shots <dir>
NODE_PATH=/opt/node22/lib/node_modules node qa/hollow-crown/look.mjs --fog off --no-title ...
NODE_PATH=/opt/node22/lib/node_modules node qa/hollow-crown/look.mjs --quality high --moods day,dusk,night
node qa/hollow-crown/look.mjs a.png b.png    # image-only metrics of saved frames or screenshots
```

Setup: live bot match, seed 3, Sela (Emberhold), 1280x720, SwiftShader, 900 warm-up ticks, then each mood (150 ticks) on 7 camera spots: `hero` (on the player's hero), `crossing` (the A-01 and title view, 64, 66) and the 5 `ground.e2e` spots. Low-res frame 429 x 242. One run takes 14 to 16 s. The same seed gives the same numbers (the hero frames of the fog-on and fog-off runs are equal to the digit).

Shots and raw JSON: `log/shots/R2/baseline/` (92 PNG, 3.1 MB, none over 1.5 MB; `base-low-fog.json`, `base-low-nofog.json`, `base-high-fog.json`). Each frame has a low-res PNG (1 px per world px). The title and the `hero` spot of each mood also have a 1280x720 screenshot.

### Means over the 7 spots, Low, fog of war on (as a player sees it)

| Metric | dawn | day | dusk | night | Target or reference |
| --- | --- | --- | --- | --- | --- |
| colors (low-res frame) | 36.0 | 36.6 | 34.1 | 31.9 | at most 48 (LOCKED) |
| runs.meanRun (px) | 3.5 | 3.2 | 4.3 | 4.8 | A-01 1.74 |
| runs.share8 (%) | 41.8 | 37.0 | 53.1 | 58.5 | A-01 13.3 |
| runs.groundMeanRun (px) | 3.6 | 3.1 | 4.1 | 4.2 | at most 3 (R1-style-1) |
| runs.groundShare8 (%) | 38.1 | 29.6 | 47.3 | 47.2 | at most 30 (R1-style-1) |
| steps25 (%) | 12.5 | 20.1 | 8.5 | 7.5 | day at most 12 (R2-game-6) |
| isolated (%) | 4.2 | 4.8 | 3.2 | 2.6 | at most 2.5 (pixelcore band), 1 (lone-px item) |
| nearBlack.luma40 (%) | 52.3 | 28.3 | 71.7 | 71.7 | night at most 55 (R2-game-3); light.e2e gate 75 |
| mood.meanL | 0.331 | 0.434 | 0.289 | 0.278 | A-01 0.311; C-01 0.649; mood-4-night 0.183 |
| mood.green (%) | 25.9 | 45.4 | 5.2 | 7.4 | day: C-01 73.0, mood-2-day 62.4 |
| mood.warm (%) | 15.9 | 17.0 | 16.2 | 16.7 | dawn 12.3, dusk 16.6 (mood refs) |
| mood.violet (%) | 21.0 | 3.5 | 15.9 | 1.2 | dusk: mood-3-dusk 53.8 |
| pools.share34 (%) | 30.4 | 43.8 | 45.5 | 43.8 | at least 80 (R1-style-5) |
| pools.median (shades) | 5.1 | 3.9 | 4.0 | 4.3 | 3 or 4 |
| units.sharedGround (%) | 10.3 | 9.7 | 20.4 | 27.4 | under 20 (R1-style-8) |
| units.lone (%) | 3.8 | 7.7 | 2.6 | 2.1 | under 3 (render.e2e) |
| units.contrastL | 0.120 | 0.068 | 0.099 | 0.093 | no reference; higher is better |
| outline.flagged (%) | 100 | 100 | 100 | 100 | 100 |
| outline.rule (%) | 78.6 | 63.9 | 79.6 | 62.8 | 100 (ARCHITECTURE 4.5) |
| water.tones | 11.0 | 10.5 | 8.5 | 8.0 | at least 4 depth bands, no flat blobs |
| water.flat8 (%) | 88.3 | 85.5 | 93.7 | 83.4 | no reference; lower is better |
| water.foamStraight (%) | 4.8 | 4.0 | 4.5 | 4.5 | under 10 (R1-style-2) |

Unit and water rows are means over the frames that hold units or water (2 to 3 spots).

Other runs:
- Fog of war off (the art under the fog): night near black 69.6% (fog on 71.7%), dusk 67.3%, day 18.0%. Fog is not the cause of the dark night. Day steps25 23.8%, isolated 5.3%.
- High: day colors 38.4, steps25 19.2%, pools.share34 40.6%, units.sharedGround 22.9%, outline.rule 66.7%; dusk 36.9, 8.7%, 44.1%, 18.3%, 78.4%; night 34.9, 8.0%, 43.8%, 20.8%, 61.9%.
- Title (High): 40 colors, mean run 3.82 px, share8 44.0%, isolated 2.86%, near black 60.8%, violet 24.1%.
- Unit heights (`hero` spot, box height by object id): median 13 to 15 px, p90 19 to 24 px, max 19 to 24 px. Heroes are in the LOCKED 20 to 24 band in these frames.
- Cross-check: pixelcore `scripts/look.mjs` on `day-crossing-lowres-low-nofog.png`: isolated 3.41% FAIL, largest flat region 4.49% FAIL (the river `#3d818c`, 147 x 128 box), local contrast 0.370 PASS, 44 colors. On `night-crossing-lowres-low.png --dark`: 9 of 9 bands pass.
- `ground.e2e` measures the same day steps (15.7 to 24.2% after GFX-ground). Our `steps25` on its 5 spots is 16.3 to 23.7%: the two tools agree.

### What the shots show (4x crops of the low-res frames)
- Pools: each lamp pool is three color families in rings: an orange disc (the light ramp), a green ring (the lit grass ramp), a grey ring. The rings read as targets or balls. A-01 pools blend into the grass and the road. This is the missing lamp-mixed ramp (pixelcore light.md 14).
- A straight diagonal line of lighter pixels runs lower left to upper right through the pool rings in the title view (lead-2).
- Ground: the grain is vertical strips (the map's `grain()` lays 0.125-tile strips along z). At night the strips are navy bars. Texture does not follow structure.
- River: flat navy or teal with large one-color blobs (`water.flat8` 83 to 94%). A 1 px cyan foam line runs along a stair-stepped bank. No reflection of the ring, the pines or the lamps (A-01 shows all three).
- Crown ring over the river: a grey slab with 1 px magenta brackets at the block joints (R2-game-7; the halo of the violet crack seed, per the GFX-light entry).
- Units at night: small, dark, close to the ground in value (`units.sharedGround` 27%).

## 2. Ranked changes

Costs are estimates for the gate, `perf.e2e` (match-fight, Low, 640x360, SwiftShader), from the R1-CR-perf pass shares: composite 6.0 to 6.7 ms, pools 0.6 ms, unit cleanup 1.3 ms, light 6.1 to 6.7 ms, water 2.6 ms, glow 0.2 to 0.3 ms, G-buffer 12.8 to 13.7 ms. The gate is open now (R2-code-1: worst median 49.3 to 50.6 ms against 33 ms). So change 1 comes first, and each later change must show its cost in a per-pass split before and after.

### 1. Composite cost cut (GFX-light). Pays for the rest
- Method: no pixelcore source fits. pixelcore has no deferred composite to fold. It gives only the rule to measure each pass (light.md 9, `r.bench`). The method is R1-perf-2: fold the pools pass and the unit cleanup pass into the composite on Low, and keep Medium and High pixel-identical.
- Where: `engine/render/composite.js`, `shaders/composite.glsl.js` (`UNIT_CLEAN_FS` into the main shader as a second branch on unit pixels only), `engine/render/poolmap.js` (read the pool map in the composite, no own copy pass), `engine/render/index.js` (frame graph). Also drop the 5 x 5 halo loop (change 7).
- Fixes: R2-code-1, R1-perf-1, R1-perf-2.
- Proof: `perf.e2e` worst median and the composite share, 3 runs. `look.mjs` on Medium and High gives the same JSON (equal to the digit). On Low it may differ only in unit rows, and `units.lone` stays at or under the baseline.
- Cost: saves about 1.5 to 2.5 ms on Low (two full-screen reads and writes of the low-res target).

### 2. Ground material pattern in the G-buffer, not in geometry (GFX-ground)
- Method: pixelcore surfaces.md 6 (`patternOf`: a pattern is a function of the surface's u, v; `grain` at three scales, patches, lumps and flecks; `marks`: sparse 2 px flecks; `clumps` and `tiles` for paving), light.md 13 (texture follows structure: patches are unions of the surface's own units, `textureStep` aligned to courses), style.md 3 and 9 (marks 2 px or more; clusters, not speckle), surfaces.md 10 (noise blobs read as mould).
- Where: `engine/render/shaders/gbuffer.glsl.js` (a pattern per ground material id from world x, z: albedo step 0, 1 or 2 of the material's ramp), `game/content/map/scene.js` (`grain()` and `patch()` stop making strip quads; the cell keeps one base step and a pattern id). Grass: 2 px tufts in clumps and a 3-tile patch drift. Lane road: dark paving `tiles` with joints (A-01 road; LOCKED lane paving `#151c33 #241c34 #352f41`). Calm lane: fewer marks on walk cells, with the 2 px rule kept.
- Fixes: R2-game-6, R1-style-1, R2-code-5 (palette fit, with change 12), the GFX-ground open conflict (calm lane against the 3 px grain-run rule: a 2-D pattern has short runs both ways, the strips did not).
- Proof: `look.mjs` day `steps25` 20.1% (fog on) and 23.8% (fog off) to at most 12%; `isolated` 4.8% to at most 2.5%; `runs.groundMeanRun` at most 3 and `runs.groundShare8` at most 30% at every mood (night now 4.2 px and 47%). `ground.e2e` and `places.e2e` (fit not worse).
- Cost: G-buffer fragment work +0.3 to 0.6 ms. Fewer terrain triangles, because the strips go: R2-code-1 counts 213,614 triangles, 2.0 x R1. The net cost can be zero or a saving; measure `__hc.report().groups`.

### 3. Lamp-mixed ramps and pool edges that follow the ground (GFX-light)
- Method: pixelcore light.md 14 (`mixRamps`, `litRamp`: each material in a lamp's radius mixed up to the lamp's full core strength; "a lamp over a key": fold the key into the fill for lit faces), light.md 13 steps 4 and 5 and 10 ("contour rings": standing lights stay smooth; on textured ground the material breaks the bands), style.md 8 ("light falloff is bent, not dithered").
- Where: `engine/render/palette.js` (per place, a mixed ramp for each ground material under each faction light: grass, paving and stone x amber and teal, 3 steps each from the material's body step to the lamp's core), `shaders/composite.glsl.js` (the light-ramp pick takes the mixed ramp of the pixel's home ramp and the pool's light, from a small table, in place of the light's own ramp), `engine/light/lightpass.js` floor branch (`RING_JIT` Bayer jitter replaced by a world-anchored offset per ground pattern unit from change 2, so ring edges run along tufts and paving joints).
- Fixes: R1-style-5, lead-4 (pools as flat orange discs), R2-code-5 (lamp rays with 3 or 4 shades 51%), R1-style-12 (base pools).
- Proof: `look.mjs` `pools.share34` 43.8 to 45.5% (day to night) to at least 80%; `pools.median` 3 or 4 (dawn now 5.1); `isolated` not up. `places.e2e` lamp rays and fit. `colors` at most 48 a frame: the base is 31.9 to 36.6, so 12 mixed colors fit; check `colors` after.
- Cost: 0 to 0.1 ms a frame (one more table fetch on pool pixels only). The LUT build grows by about 20 ms at load (219 ms now for 13 places).
- Note: the shared palette is at its 48-color limit (GFX-ground entry). The mixed ramps need a lead decision: 48 per frame (LOCKED) or 48 per place palette.

### 4. Units keep their own ramp under pools, and an actor light at night (GFX-units)
- Method: pixelcore surfaces.md 7 (`receive` 0.3 to 0.6: a thing keeps its own ramp under a colored light and shows the light as gloss), light.md 10 ("murk" row: `actorLight`; "silhouettes near strong lights need the darkest steps"), SKILL.md lever 5 (the rim is a lit plane).
- Where: `engine/light/lightpass.js` wall and unit branch (unit pixels, material bit 7: the point light moves the pixel at most one band inside its own ramp, never to the pool color), `shaders/composite.glsl.js` (units are never picked in a light ramp; the unit floor `uPoolInfo.z` becomes a small actor fill by mood, higher at night), `game/view/scene.js` (actor fill value per mood).
- Fixes: R1-style-8, R2-game-5 (the hero is hard to find; G5 added the mark), R2-game-3 (night readability of units).
- Proof: `look.mjs` `units.sharedGround` dusk 20.4% and night 27.4% to under 10%; `units.contrastL` up at night (0.093 now); `outline.rule` not down; `mark.e2e` 5/5.
- Cost: about 0.05 ms (a branch on unit pixels).

### 5. Night look: lamp-lit darks and a navy-green night ramp (GFX-light, with GFX-ground)
- Method: pixelcore light.md 10 ("murk": a toe of about the linear value of the second-darkest dark step; "dim warm-lit darks snap to a cool hue": a `litRamp` per light color x dark material from its darkest steps, `from: 0, to: 0.5`), light.md 14 (the colors light makes must be in the palette), light.md 4 (night carries mood by point lights).
- Where: `game/content/moods.js` (ALL night), `engine/render/palette.js` (a night ramp of navy greens for grass and pines: the GFX-light entry found that lifted grass leaves the green ramp for `#2d5837` and `#406d48`, and the locked night refs have no such greens), `engine/light/index.js` (grade: a toe in place of a flat lift).
- Fixes: R2-game-3, the GFX-light open lead decision.
- Proof: `look.mjs` night `nearBlack.luma40` 71.7% (fog on) to at most 55%; `light.e2e` night check (gate 75, target 55); `places.e2e` night fit at least 90% in every night frame; night `pools.share34` not down; `mood.meanL` night/dusk at most 0.75 (now 0.278 / 0.289 = 0.96, so the dusk must stay darker than night is lifted: check both).
- Cost: 0 ms (uniforms and palette).
- Note: needs the lead decision from the GFX-light entry (keep the locked night look, or accept a brighter night with a navy-green ramp).

### 6. Contact occlusion: baked for the map, a contact shadow for units (GFX-light)
- Method: pixelcore light.md 20 (`bakeOcclusion`: contact = a px within `reach` of a px at least `gap` depth bytes nearer; crevice = nearer px on two or more sides; flat levels, 2; the composite dims the fill by it, 0.6, and the key less, 0.3; "things that sit ON the picture and not IN it"), scenes.md 8.25 (`contactShadow`: 2 or 3 nested ellipse steps, alpha 0.5 to 0.7, drawn on the ground band only).
- Where: `game/content/map/scene.js` (bake one occlusion bit per terrain vertex at map build: within about 0.3 tiles of a prop, structure or cliff foot, and in crevices between rocks), `shaders/gbuffer.glsl.js` (write the bit in material byte bit 5: bits 7 and 6 are taken, the material id needs 5 bits), `engine/light/lightpass.js` (fill x 0.6 and key x 0.85 where the bit is set). Units: a `contact` decal shape in `engine/render/decals.js` (a stepped dark oval, 2 steps, under each unit; LOCKED "Shading": units get a small dark oval contact shadow).
- Fixes: R1-style-8 (units read as stickers on the ground), LOCKED contact shadows, the A-01 dark bases of ruins, pines and posts.
- Proof: `look.mjs` `units.contrastL` up and `units.sharedGround` down; a new row to add: the luma of a 2 px ring under each unit box against the ground ring at 3 px. `isolated` not up (levels 2, no dither).
- Cost: 0 ms a frame for the bake (one bit); the unit decals about 0.1 to 0.2 ms in the effects pass for 40 units.

### 7. Glow lands on the material, no drawn 5 x 5 halo (GFX-light)
- Method: pixelcore light.md 7 ("glow round emitters lands on the wall": `bloom.land` 0.85, glow x albedo, so the surface round a lamp brightens in its own hue; `bloom.halo` 0 and radius 5 to 8 for small emitters), light.md 10 ("soap-bubble halos", "grey or violet ring round a lamp"), SKILL.md law 8 (glow from bloom, never a drawn halo).
- Where: `shaders/composite.glsl.js` halo block. Read the half-res glow level once (it is already world-anchored and stable after the GFX-light texelFetch fix). Lift the pixel inside its own home ramp (`homeRamp(alb)`), not the emitter's ramp, within at most 2 px (LOCKED "Glow": at most a 1 to 2 px stepped halo). Emissive pixels keep their color.
- Fixes: R2-game-7 (magenta and pink 1 px lines on the ring and bridge edges), R1-style-4 (the ring reads as a violet band), and part of R2-code-1.
- Proof: `look.mjs` day `mood.violet` (3.5%, all of it should be ring cracks and Veilwood lights) and `isolated`; `shimmer.e2e` stays 5/5; the crossing crop shows no magenta line on non-emissive stone. A new row to add: pixels in a violet or magenta hue whose albedo ramp is stone.
- Cost: saves about 0.3 to 0.6 ms (25 seed fetches per halo pixel go to 1 or 2).
- Conflict: pixelcore's bloom is a wide soft veil. LOCKED bans bloom haze. We take only the "land on the material" part and keep the 2 px limit.

### 8. Unit outlines darker than the inside, less speckle (GFX-units)
- Method: no pixelcore source fits the outline: pixelcore law 7 says no outlines on world art unless the style has them, and our style has them (LOCKED "Outlines"). For the speckle: pixelcore style.md 3 and 16 (lone px under 1%; clusters of 2 px or more), light.md 10 ("speckle" row: thin parts, no dither).
- Where: `shaders/composite.glsl.js` outline color (the unit outline is capped below the darkest inner neighbour, not only below the far side; a 1 px part takes its material's darkest ramp step, not ink), `UNIT_CLEAN_FS` (merged by change 1).
- Fixes: R1-style-9, R2-code-3 (speckle 5.3% in render.e2e).
- Proof: `look.mjs` `outline.rule` 62.8 to 79.6% to 100%; `units.lone` day 7.7% to under 3%; `render.e2e` speckle under 3%; the model checks (R2-code-7) not worse.
- Cost: about 0.05 ms.

### 9. River bank from the spline, foam in the mood's light (GFX-ground)
- Method: pixelcore surfaces.md 2 (a shape's edge is broken on purpose, `shapeEdge`), style.md 9 (silhouettes by subtraction, edges chipped 1 to 2 px; built edges straight, organic edges not), scenes.md 8.15 (ripples on dark water are reflections in the sky's tones, unlit).
- Where: `game/content/map/scene.js` (`buildWater` and the bank cells: put terrain vertices on the bank contour from the river line, with 1 to 2 px of world-anchored jitter, in place of the cell staircase), `shaders/water.glsl.js` (foam from the distance to the river line with a 1 to 2 px band, in the mood's water color, never the near-white `#e8fbff` at dusk and night; LOCKED: never a light outline).
- Fixes: R1-style-2, R2-game-7 (flat water blobs with no bank edge).
- Proof: `look.mjs` `water.foamStraight` stays under 10% (4.0 to 4.8% now); a new row to add: the share of foam pixels in a regular 1-step diagonal stair (the bank staircase now reads as a 1 px line on a stair); `water.flat8` down with change 10.
- Cost: 0 ms if the bank is geometry; about 0.1 ms if the foam reads a distance to 9 river segments in the water pass.

### 10. Water reflections: banks, pines, the ring and lamp streaks (GFX-ground)
- Method: pixelcore light.md 19 (reflection: a surface shows what stands across a line, flipped; `stretch`, `gap`, `jitter`, `tone` a step darker toward the water color; lights show as broken streaks in their own color, at most 16), scenes.md 8.15 (each plane mirrors itself; lights as broken vertical streaks; floating things cut at the line), surfaces.md 7 (a reflective surface shows what is above it, low `receive`).
- Where: `shaders/water.glsl.js`. pixelcore mirrors across a screen row or column on a side view. Our camera is orthographic at 50 degrees, so a point at height h reflects to a screen point 2 h x (px per tile, vertical) lower. The water pass marches up the pixel column from each water pixel (at most 12 taps on the low-res target), takes the first scene pixel whose height above the water plane matches the offset, and mixes it in, one ramp step darker, with row breaks (`gap`, `jitter`) keyed to world texels and stepped time. Lamp streaks: for each light within 2 tiles of the river, a broken vertical streak in its ramp below its screen point (the pool map already holds the lights).
- Fixes: R1-style-2 (no depth bands, flat color), R2-game-7 (flat blue blobs), the A-01 water (the ring and pines mirrored, lamp glints).
- Proof: `look.mjs` `water.flat8` 83 to 94% to under 50%; `water.tones` at least the base 8 to 11, all inside the water ramp (`colors` at most 48); `shimmer.e2e` 5/5 (a rigid pan: the reflection keys to world texels); `places.e2e` Silverrun foam.
- Cost: +0.5 to 1.0 ms on Low (water is 6 to 7% of the frame on average and 18 to 27% at the river). Pay from change 1.
- Note: pixelcore has no reflection for an oblique top-down camera. The column march is our adaptation.

### 11. The diagonal seam through the pools (GFX-light)
- Method: no pixelcore source fits; this is a defect trace. pixelcore checks.md 11 (one operator, one region at a time) gives the order: lights off and on, then the `normal`, `lit` and `depth` views.
- Where: first suspects in `engine/light/lightpass.js`: the `floorLow` test (`n.y > 0.7` and `wp.y` inside the floor band) can flip along a terrain triangle diagonal where cell corners have different heights; and the terrain vertex normals in `game/content/map/scene.js`.
- Fixes: lead-2. The title view shows it (lighter pixels on a straight lower-left to upper-right line through the pool rings).
- Proof: a new `look.mjs` row to add: the longest straight 45 degree run of changed pixels in the title frame with lights on against lights off (target under 6 px). Also `pools.share34` at the crossing.
- Cost: 0 ms.

### 12. Crown ring and bridge material, mood colors, palette fit (GFX-ground, with G1)
- Method: pixelcore surfaces.md 6 (`courses`: blocks with staggered joints), light.md 16 (shape normals for built forms), light.md 13 (`blockNormal`: each block a little out of plane, so the key steps block by block), checks.md 3 (palette fit: snap the reference to our palette and read mean dE before painting), light.md 4 (mood recipes as operator settings).
- Where: the ring and bridge recipes (G1 data, `game/content/map/scene.js` and the ring model), `game/content/moods.js` and the place ramps in `game/content/map/scene.js` (`TERRAIN`), `qa/hollow-crown/places.e2e.mjs` (fit).
- Fixes: R1-style-4 (the ring as a flat band), R1-style-6 (moods), R2-code-5 (fit under 90% in 7 frames), R2-game-7 (the night bridge as a grey slab).
- Proof: `look.mjs` `mood.green` by day 45.4% toward 62 to 73% (mood-2-day, C-01); `mood.violet` at dusk 15.9% toward 30% or more (R1-style-6 target); `places.e2e` fit at least 90% in the 7 frames.
- Cost: 0 ms.

## 3. Grouping

| Group | Changes, in rank order |
| --- | --- |
| GFX-light | 1 composite cost, 3 lamp-mixed ramps and pool edges, 5 night look, 6 contact occlusion, 7 glow lands, 11 diagonal seam |
| GFX-ground | 2 ground pattern, 9 bank and foam, 10 water reflections, 12 ring, bridge, moods and palette fit |
| GFX-units | 4 own ramp and actor light, 8 outline and speckle |

Order inside a group: the rank. Change 1 first in every case. Change 3 needs change 2 (the pool edges follow the new ground pattern units). Change 5 and change 3 share the palette budget.

## 4. Where no pixelcore source fits

- Change 1, composite folding: pixelcore has no deferred composite. Source: R1-perf-2.
- Change 8, unit outlines: pixelcore bans outlines on world art; LOCKED requires them. Source: ARCHITECTURE 4.5 and LOCKED "Outlines".
- Change 10, reflection for an oblique orthographic camera: pixelcore mirrors across a screen row or column on a side view. The height-matched column march is our own.
- Change 11, the diagonal seam: a defect, not a technique.
- Hero heights: no change in this list. The `hero` frames measure 19 to 24 px at p90 and max, inside LOCKED 20 to 24. G2a owns screen heights.
- pixelcore GI (radiance cascades) and frozen shafts: not taken. GI costs about 28 ms a frame on a software rasteriser at its `low` tier (light.md 9), and LOCKED bans haze.
- pixelfx: its strips are G6's area (effects), not the world light. Not used here.

## 5. Grader limits

- The pool ray count of shades includes the ground grain under the pool, so on grass a ray can show 5 or 6 shades with 3 light rings. After change 2 the grain is calmer and the number reads closer to the ring count.
- `units` rows depend on what stands in view; the `hero` spot keeps 8 to 12 unit objects in frame. Heights are box heights by object id byte and include weapons.
- Rows that changes 6, 7, 9 and 11 name as "a new row to add" are not in `look.mjs` yet. Each package adds its row before its change.
- SwiftShader only. No real GPU, no phone. The quality is Low by default (the perf and ground gates use Low); `--quality high` repeats the run.
