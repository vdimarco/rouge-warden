# R0b CR-style report

Critic: CR-style (strict). Date: 2026-12-06. Round R0b (engine testbeds after fix round R0a, packages E1 to E9 and EI).
Checked against `refs/locked/`, `refs/LOCKED.md` ("Style rules" and "How to check a frame"), ARCHITECTURE 4.5 and the critic metrics of E2, E3, E4, E9 and EI in BUILD_PLAN. I edited no game, engine or test file.

## How it was measured

- Site on 127.0.0.1:8765 (already up). Headless Chromium with SwiftShader (`--use-angle=swiftshader --enable-unsafe-swiftshader --ignore-gpu-blocklist`), 1280 x 720, DPR 1, `?test`.
- Each scene: `__hc.scene(name)`, `setQuality('high')`, `setMood` for dusk and night, `step(45)`. Then the screenshot, `readLowRes()` (429 x 242), `readPass` of albedo, normal (material byte, id), edges, lit, glow, and re-renders with one debug flag off (glow, lights, palette, outlines, shadows) for difference masks. Lamp centers come from `__hc.project` on the lamp positions of `scenes.js`.
- Scenes: `lane-dusk` (A-01 framing), `dusk` (lane-dusk with `setMood('dusk')`, the same picture), `night` (lane-dusk with `setMood('night')`), `day`, `clash-night` (B-05 framing). Title: `__hc.title()`.
- Model proofs: `node games/hollow-crown/tools/model/compare.mjs proof --out log/critic/shots/R0b/proof` (exit 0).
- Shimmer: `node qa/hollow-crown/shimmer.e2e.mjs`, plus my own 12-step pan on `lane-dusk` (0.037 by -0.021 tiles a step, time held).
- Scripts and raw output: `log/critic/shots/R0b/scripts/` (`cap.mjs`, `cap2.mjs`, `an.py` to `an6.py`, `sh.py`), results in `log/critic/shots/R0b/an.out`, `an2.out`, `an4.out`. The R0a scripts were reused, so numbers compare with R0a.
- Shots in `log/critic/shots/R0b/`: `<scene>-high-1280x720.png`, `<scene>-lowres-x3.png`, side-by-sides `cmp-*.jpg` (ours left, locked reference right), crops `crop-*.png`, proofs in `proof/`.

I looked at every compared image with the Read tool: the five scene shots, the title, A-01, B-05, C-01, `mood-3-dusk` (in its side-by-side), `mood-4-night`, `ui-fx/title.webp`, three proof sheets, and the ring, unit and shimmer crops.

## Scores: "same world as A-01" (pass bar 7)

| Scene | Reference | Score | R0a | Main reasons |
| --- | --- | --- | --- | --- |
| lane-dusk | A-01-battlefield | 4 | 3 | Better: the lane is a dark road with lamps on its edges, the ground grid is gone, the Watch light sits in the lantern room. Still wrong: the frame is green (54% green pixels, A-01 8%), pines are outlines with no fill, the Crown ring does not read, lamp pools are lime target rings with no amber, a white foam line wraps the bridge and ring, the banks are a regular sawtooth. |
| dusk | mood-3-dusk | 3 | 3 | mood-3-dusk is warm violet and orange (17% warm pixels); ours is green (2% warm). |
| night | mood-4-night | 3 | 3 | Hardly darker than dusk (mean L 0.316 against 0.343; the references drop from 0.296 to 0.182). Lime pools stay bright. The Watch goes dark as it should. |
| day | C-01-battlefield, mood-2-day | 4 | 2 | Better: lamps are off, pines show, hard cool tree shadows. Still wrong: white foam outline round bridge and ring, a large lime disc under the crystal, lamp heads still glow, the lane is a dark violet strip (C-01 is cream paving). |
| clash-night | B-05-creep-clash | 3 | 3 | No amber meets teal on the stone (0.7% amber and 0.1% teal pool pixels), trees and bushes are empty outlines, units barely separate from the paving, the paving is a grey checkerboard. |
| title | ui-fx/title.webp | 4 | 3 | Panel fill now matches. Still four separate bars with alternating borders, no single menu panel with a cursor, letters with an ink outline only, no sigil. |

No scene reaches 7. The largest single cause is finding 1 (light color is lost in the palette pick), then findings 2 to 4.

## Metric summary (ARCHITECTURE 4.5 and LOCKED)

| Metric | Pass | lane-dusk | night | day | clash-night | Verdict (R0a) |
| --- | --- | --- | --- | --- | --- | --- |
| Scene colors, low-res frame | at most 48 | 37 | 37 | 38 | 33 | pass (43 to 46) |
| Colors, full screenshot with UI | at most 48 | 37 | 37 | 38 | 35 (title 36) | pass (was 47 to 50) |
| No blur: palette pixels | 100% | 100% | 100% | 100% | 100% | pass |
| No blur: uniform 3 x 3 device blocks | 100% | 100% | 100% | 100% | 100% | pass |
| Unit border pixels flagged as outline | 100% | 100% (250) | 100% | 100% | 100% (1030) | pass |
| Unit outline darker than the inside pixel and not lighter than ground (4.5) | 100% | 89.5% | 80.5% | 100% | 73.5% | fail (11) |
| World outline colors | ink only | 100% `#0b0e24` to `#151c33` | same | same | same | pass |
| Rim on terrain | 0 | 0 | 0 | 0 | 0 | pass (was 684 to 699) |
| Light pool rings, 3 or 4 shades a ray | all rays | 34 of 68 (50%) | 36 of 69 (52%) | lamps off | not measured | fail (7) (33%, 42%) |
| Pool pixels in the light's own ramp | (LOCKED: faction light color) | amber 0.7% | amber 0.6% | teal 1.0% | amber 0.7%, teal 0.1% | fail (1) |
| Bands on one lit material (not metal) | 3 | bridge 6, ring 7, Watch 4 | 5, 5, 3 | 4, 7, 6 | bridge 6 | fail (8) |
| Glow halo width | at most 2 px | max 2 | 2 (2 px at 6 to 7) | max 2 | max 2 | pass |
| Grey halo pixels | none | 0.3% | 0.0% | 0.5% | | pass (was 22 to 30%) |
| Water: depth bands at 2% or more, foam line | 3 and a foam line | 2 bands; foam 80 px | 1 band (97%); foam 0 px | 3 bands; foam 79 px | | fail (6) |
| Shimmer, static pixels after the texel shift | 0 | 50 to 67 px per vertical step | | | | fail (12) (202 to 261) |
| Unit speckle (isolated interior pixels) | under 3% (R0a fix test) | 3.4% | 7.2% | 8.3% | 8.0% | minor fail (13) (17.6 to 31.4%) |
| Hue-shifted cast shadows | toward the mood's shadow tint | | 74.5% of shadow pixels, median hue shift 1.2 deg | 95.8%, 20.3 deg | | pass by day, weak at night |
| Screen height | creeps 12 to 15, heroes 20 to 24, Watch 55 to 70 | creeps 14 to 15 | | | creeps 11 to 18; 5 largest 20, 25, 25, 26, 31 | minor (16) |

## Findings

Severity: blocker (stops a pass of the bar), major (a metric fails), minor (small or partial).

### 1. Light loses its color in the palette pick; amber and teal pools are green and grey (E2, with E3; blocker)
- Measurement: pixels changed by point lights (lights on against lights off, ground and paving, no outline): lane-dusk 28,254 px, of which 0.7% are on the amber ramp (`#ffb347 #ffd27a #fff1c9 #e8a15a #c8703f #9c4a2f #5a2e22`); top pool colors `#2d5837 #352f41 #406d48 #48464c #4f8a48 #5d605c #86b641`. Night 0.6% amber. clash-night 15,468 px: 0.7% amber, 0.1% teal (`#5ff2e0 #3d818c #5fa8c0 ...`), top colors all grey (`#352f41 #48464c #5d605c #241c34`). Day: the teal crystal light (`#5ff2e0`) turns grass lime and yellow (`#86b641` x1082, `#9cca43` x717, `#d4e17d`); teal is 1.0% of pool pixels. The violet ring pool is 0.0% violet at dusk and night.
- Cause: the R0a fix for R0a finding 1 locks each pixel to its material ramp, so a light can only move lightness along the grass or stone ramp. That fixed the plaid, but it removed the LOCKED faction rule ("amber pools meet teal pools and both colors mix on the stone") and "lit bands shift warm".
- Fix: let the pick choose between the material ramp and the dominant light's ramp: the composite gets the strongest light's color per pixel (or per light tile), and where the light term is over about 40% of the lit value it picks from a lit ramp tinted toward that light (amber on stone: `#48464c` to `#9c4a2f` to `#e8a15a`; teal on stone: `#352f41` to `#3d818c` to `#5ff2e0`; violet: `#3c2a5a` to `#6a4a9a`). Keep the ramp lock for unlit and ambient pixels, so the plaid does not come back. Add to `render.e2e.mjs`: on lane-dusk at least 30% of lamp-pool pixels are amber-ramp colors; on clash-night at least 20% of pool pixels on the Veilwood half are teal-ramp colors; ground hue jumps stay under 4%.

### 2. The frame is green, and dusk and night do not change the hue (E3 moods, with E2; blocker)
- Measurement: share of low-res pixels with OKLab a under -0.02 (green): lane-dusk 53.6%, night 53.7%, clash-night 64.0%; A-01 7.9%, mood-3-dusk 0.3%, mood-4-night 2.5%, B-05 15.4%. Warm pixels (a and b over 0.015): lane-dusk 1.8%, mood-3-dusk 16.6%, B-05 13.8%. Mean OKLab L: dusk 0.343, night 0.316 (night/dusk 0.92); references 0.296 and 0.182 (0.61). The most common unlit ground color is `#20342a` in dusk, night and clash-night: the darkest moss step is a floor the night cannot go under.
- Fix: E3: carry the mood's `sky`, `ground` and `shadowTint` into the value the pick sees (a tint, not only a scale), so dusk ground moves toward violet and night toward navy. E2: give the moss ramp a cool tail (`#192737`, `#111930`, `#0d182c`) so night grass can reach it. Check: dusk warm share at least 8%, green share under 20%, night/dusk mean L at most 0.75.

### 3. Pines and bushes have no fill at dusk and night (EI, with E2; major)
- Measurement: prop interior pixels (ids 10 to 39, not units, not outline) that equal the most common ground color `#20342a`: 83.7% (lane-dusk), 88.5% (night), 74.3% (clash-night), 9.6% (day). Prop against ground mean L: 0.050, 0.066, 0.038. The pine proof in the model viewer passes (IoU 0.854, signature 0.060), so the loss happens in the scene: the stand-in foliage `#1e3b2e`, `#2a4d38`, `#3b6a47` all snap to `#20342a` under dusk light. Seen as outline-only trees in `lane-dusk-high-1280x720.png` and `clash-night-high-1280x720.png`.
- Note from the code: lamps use `propId(i)` from 0 and pines `propId(id++)` from 10, so lamps and pines share ids 20 to 39; an object-id edge between a lamp and a pine with the same id is not drawn.
- Fix: EI: pines on their own darker teal-pine ramp, not the grass ramp (A-01 pines are dark blue-green against olive ground), with the top tier lit by the key light; unique ids per static. E2: after finding 1, check that a pine at dusk has at least 2 colors that the ground around it does not use. Check: prop interior equal to the ground mode under 20% in every mood.

### 4. The Crown ring does not read (EI; major)
- Measurement: ring (id 3) 1,765 px in an 82 x 72 px box (30% fill), 1.7% of the frame. Mean L 0.343 at dusk against ground 0.340; 0.302 against 0.315 at night (darker than the ground). Cream crack core `#fff0c0` 25 px, violet 35 px; violet in its pool 0.0%. In A-01 the ring fills about half the frame height and is the brightest form. In `crop-ring-lane-dusk.png` the left leg and the top read as a dark lump with a light outline (finding 5); the right half reads only as a dark shape on the bridge.
- Fix: a larger upright ring (radius about 4.5 tiles, legs on both banks, not over the deck), lit stone blocks on the dusk side (`#5d605c`, `#979779`), at least 6 emissive crack strips of 2 px or more, and a violet pool that survives finding 1. Check: ring mean L at least ground + 0.1 at dusk, at least 5% of the frame, at least 30 violet pool pixels in 3 steps.

### 5. Foam draws a white outline round the bridge and the ring (E2 water pass, with EI; major)
- Measurement: foam pixels (`#e8fbff`, `#a8e0e8`) touching the bridge or ring: 187 (dusk), 186 (day); pixels with L over 0.85 touching them: 221 and 216. In `day-high-1280x720.png` this is a continuous near-white line round the deck and the ring, the banned light sticker outline (LOCKED "Outlines"). At night there is no foam at all (1 px).
- Fix: foam only where the water surface meets sloped terrain (id 1) within the depth band, never where it meets another id standing in the water; foam color by mood (night `#5fa8c0` or `#3d818c`), so night keeps a 1 to 2 px line.

### 6. River: too few depth bands, and a sawtooth bank (EI and E2; major)
- Measurement: river area (under 1.9 tiles from the river line, 14,996 px): colors at 2% or more: 2 at dusk (`#0d182c` 63%), 1 at night (`#0d182c` 97%), 3 by day. Foam at the shore: 80 px dusk, 0 night, 79 day. The banks are a regular zigzag with a period of half a tile (7 low-res px), the ground mesh grid (`div` 104 over 52 tiles, flat normals). A-01 shores are irregular rock edges with a foam line.
- Fix: EI: jitter the bank vertices or add rock props along it, so the edge is not the grid; E2: at night keep 3 depth bands (the bands map to the moss and river ramps, so they need finding 2's cool tail). Check in `render.e2e.mjs` on lane-dusk at all moods.

### 7. Pool rings still fail on half the rays, and pools cover a quarter of the frame (E3; major)
- Measurement: 12 rays per lamp, ground and paving only, runs of 2 px or more: rays with 3 or 4 shades 34 of 68 (50%) at dusk, 36 of 69 (52%) at night (R0a 33% and 42%); 5 to 9 shades on 18 and 15 rays; 1 or 2 shades on 16 and 18 rays. Pools change 27.2% of the frame at dusk (R0a 41%). On grass the pools are perfect concentric discs that end in lime `#86b641` (target rings; LOCKED rejects target-of-rings pools for Oriel).
- Fix: quantize the summed light once per pixel to the steps of the strongest light (not per light, then summed), so overlaps do not make 5 to 9 steps; let the ground normal and the ramp break the ring edge by one pixel (LOCKED "pools must follow the ground's shading"). Check on lane-dusk: at least 90% of rays with 3 or 4 shades.

### 8. Too many shades on one material (E3; major)
- Measurement: colors at 3% share or more on non-edge pixels: bridge 6 / 5 / 4 (dusk / night / day), ring 7 / 5 / 7, Watch 4 / 3 / 6, clash paving 6. Pass 3 (4 on metal, glass, crystal, water).
- Fix: as R0a 8: a point light picks a band on the ramp, it does not add a hue step; count the bands on the bridge and the ring in `light.e2e.mjs`.

### 9. Lamp heads glow by day (EI; minor)
- Measurement: day prop pixels include `#ffd27a` x93 and `#fff1c9` (lamp heads), while the torch lights are off (day pool rays 14, all from the crystal and ring).
- Fix: scale the lamp head emissive by the same `torch.scale` as the light.

### 10. Lights darken the ground by day (E3, with E2; minor)
- Measurement: 89 pixels in `day` are darker with lights on than off (0 at dusk, 2 at night): grey rings round the units on the lane in `day-high-1280x720.png`.
- Fix: a light never lowers the pick's lightness; clamp the light term and the ramp index to at least the unlit index.

### 11. Unit outlines are not darker than the inside at night (E2, with E3; major)
- Measurement: unit border pixels whose inside neighbor is an interior pixel: darker than that pixel and not lighter than the ground: 89.5% (lane-dusk, 133 px), 80.5% (night), 100% (day), 73.5% (clash-night, 611 px); 149 clash border pixels equal the inside pixel. 294 of 1,290 clash unit interior pixels are ink `#0b0e24`: the night shadow tint is the outline color.
- Fix: clamp unit interior pixels to at least one step above ink (`#111930` or the ramp's darkest non-ink step), so the outline stays the darkest pixel.

### 12. Shimmer on the real scene, smaller but not zero (E3 light tiles, with E2; major)
- Measurement: my pan: horizontal steps change 0 to 1 px; each vertical texel step changes 50 to 67 px (0.06 to 0.08%), on low-res rows 42 to 44 across lamp pools and the lane (`crop-shim6-seam.png`, changed pixels in magenta). R0a: 202 to 261 px. `shimmer.e2e.mjs` now fails its own lane-dusk check: "1 pixels changed with no lit change within 2 texels (rows 65)", 4 passed, 1 failed.
- Fix: the row band sits at the same buffer rows on every vertical step, so a screen-anchored row term remains: check the light tile row origin (E3) and the composite dither anchor (E2) against the snapped camera.

### 13. Unit speckle still over 3% (E2; minor)
- Measurement: unit interior pixels that differ from all four neighbors: 3.4% (lane-dusk), 7.2% (night), 8.3% (day), 8.0% (clash-night); ground 0.3 to 2.2%. Target from the R0a fix: under 3%. R0a: 17.6 to 31.4%.
- Fix: no dither on unit pixels at all; units are 2 to 6 px wide, so a 2 x 2 Bayer step is a speckle.

### 14. Units still do not separate from the paving at night (EI, with E3; minor)
- Measurement: clash-night, unit interior mean L minus ground and paving in a 4 px box: 21 of 24 units under 0.08, median 0.042, lowest 0.010. (My box includes lit paving, so this is not the same number as R0a's 8 of 23 under 0.07.)
- Fix: each lane unit carries its faction light (LOCKED "Light"), which needs finding 1 to show its color; or a moon rim on the unit's top edge. Check dL at least 0.08 for every unit.

### 15. Title is not the locked menu panel (EI, with E9 and G5; major)
- Measurement: the button fill `#192737` is 0.024 OKLab from the reference navy `#182441` (pass). Borders alternate `#c8703f` (0.083 from the reference tan `#a58575`) and `#6a4a30` (0.205). Four separate bars, no single panel and no arrow cursor; the reference holds PLAY, HOW TO PLAY and SETTINGS in one panel with an arrow. Title letters: ink outline only (6 device px), no tan ring; stem 18 px over cap 66 px (0.27; reference 0.29). No broken-ring sigil between the words. `game/main.js` has no `ui.menu` and no `bevel`, as STATUS already says.
- Fix: EI switches the live title to `ui.menu` with the cursor glyph and the `bevel` outline; one border color (tan-brass) for all items; G5 adds the sigil.

### 16. Heroes taller than the scale table (EI; minor)
- Measurement: clash-night unit bounding heights: creeps 11 to 18 px; the five largest units (4 heroes and the siege pot) are 20, 25, 25, 26 and 31 px, so at least 3 of the 4 heroes are over 24 (LOCKED 20 to 24). lane-dusk creeps 14 to 15 (pass; R0a 16 to 17).
- Fix: scale the hero stand-ins by 24 / measured height, weapons included in the box or the table's note.

### 17. Brannoc back signature still over the bar (E4; minor)
- Measurement: `compare.mjs proof`: back signature 0.090 (pass under 0.08); front 0.023, three-quarter 0.008, side 0.014. All IoU pass (0.805 to 0.852), height 22 px. Watch passes (IoU 0.873, palette fit 96.5%, signature 0.030, 66 px), pine passes (IoU 0.854, signature 0.060). Visually the Watch proof's lit side has irregular dark brown patches across the brick, where the reference has brick courses.
- Fix: E4 matches the back kiln color to the sheet's back view (the largest cluster there is the darker banded terracotta); check the Watch brick paint per lathe row.

## What passed
- Colors per frame 33 to 38, and 35 to 37 on the full screen with UI (title 36); 0 colors off the palette.
- No blur: 100% palette pixels and 100% uniform 3 x 3 device blocks.
- Glow halos at most 2 px from emitters (2 particle pixels at 6 to 7 px at dusk and night), and halo pixels are no longer grey (0 to 0.5%).
- No rim on terrain (0 px; R0a 684 to 699).
- Every unit border pixel is flagged as outline; world outlines are ink colors.
- Torches are off by day; the lane is a road with lamps on its edges.
- Day cast shadows shift cool: 95.8% of shadow pixels move toward `#34406e`, median hue shift 20 deg.
- Model proofs: all IoU, palette fit, height and outline checks pass (except finding 17).

## Not checked, and why
- Real GPU: all frames are SwiftShader at High. Low quality (the SwiftShader default, glow off) was not captured this round.
- Pool rings in clash-night: not measured (moving unit lights overlap).
- Dawn mood and `mood-1-dawn`: no dawn testbed was captured.
- Phone layouts (390 x 844, 844 x 390) and the `fight` scene: not captured for style.
- Night shadow hue shift is weak (74.5% of shadow pixels, 1.2 deg) but the night shadow tint is close to ink, so I did not file it apart from finding 11.
- HUD, hero select and victory: no locked references and not built yet.
- The `hero-<id>`, `structures`, `boss` and `ui` test scenes: not built yet (later packages).
