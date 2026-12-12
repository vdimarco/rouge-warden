# R0a CR-style report

Critic: CR-style (strict). Date: 2026-12-06. Round R0a (engine testbeds, packages E1 to E9 and EI).
Checked against `refs/locked/` and `refs/LOCKED.md` ("How to check a frame"), ARCHITECTURE 3.3 and 4.5, and the critic metrics in BUILD_PLAN for E2, E3, E4, E9 and EI.

## How it was measured

- Site on 127.0.0.1:8765 (already up). Headless Chromium with SwiftShader (`--use-angle=swiftshader --enable-unsafe-swiftshader --ignore-gpu-blocklist`), 1280 x 720, DPR 1, `?test`.
- Each scene: `__hc.scene(name)`, `setQuality('high')` (SwiftShader defaults to Low, which has glow off), `setMood` for dusk and night, `step(45)`. Then the screenshot, `readLowRes()` (429 x 242 final), `readPass` of albedo, normal (material byte and id), edges, lit, glow, and four re-renders with one debug flag off (glow, lights, palette, outlines) for difference masks.
- Scenes: `lane-dusk` (A-01 framing, mood dusk), `dusk` (the same scene with `setMood('dusk')`; it gives the same picture, because lane-dusk already is dusk), `night` (lane-dusk with `setMood('night')`), `day` (the built `day` scene), `clash-night` (B-05 framing). Title screen: `__hc.title()`.
- Model proofs: `node games/hollow-crown/tools/model/compare.mjs proof --out log/critic/shots/R0a/proof`.
- Shimmer: `node qa/hollow-crown/shimmer.e2e.mjs` (its own testbed), plus my own 12-step camera pan on `lane-dusk` (0.037 by -0.021 tiles a step, time held).
- Analysis scripts and raw numbers: `log/critic/shots/R0a/cr-style-scripts/` (`cap.mjs`, `an.py`, `an2.py`, `an3.py`, `sh.py`, `metrics.json`, `metrics2.json`).
- Shots: `log/critic/shots/R0a/<scene>-high-1280x720.png`, `<scene>-lowres-x3.png` (raw low-res at 3x, nearest), side-by-sides `cmp-*.jpg` (ours left, locked reference right), proofs in `proof/`.

I looked at every compared image with the Read tool: the five scene shots, the title, A-01, B-05, C-01, `mood-4-night`, `title.webp`, three proof sheets and the crops named below.

## Scores: "same world as A-01" (pass bar 7)

| Scene | Reference | Score | Main reasons |
| --- | --- | --- | --- |
| lane-dusk | A-01-battlefield | 3 | Framing, camera, amber against navy are right. Ground is a patchwork of tile blocks in clashing hues; no readable road; river is one flat color; the Crown ring is a smooth amber torus, not broken stone; few trees. |
| dusk | mood-3-dusk | 3 | Same frame as lane-dusk. |
| night | mood-4-night | 3 | Lamp pools carry the mood as they should, but the Watch glows like a lantern (mean L 0.60 against ground 0.26), pools cover 40% of the frame, ring has no violet crack light. |
| day | C-01-battlefield (colors), mood-2-day | 2 | Lamps still lit by day; near-white rim lines around ring, bridge and banks read as light sticker outlines; checker ground; one-color river. |
| clash-night | B-05-creep-clash | 3 | Amber and teal pools meet on the paving (good idea, right place). Units are speckled by dither, a third of them barely separate from the ground, the bolt cores turn lime, the stream is a flat band. |
| title | ui-fx/title.webp | 3 | Pixel text is crisp, but panel fill, border, title letter outline and weight differ, and the ring sigil is missing. |

No scene reaches 7. Most of the gap is three engine faults (findings 1, 3, 7) and the stand-in content (findings 2, 11, 12).

## Metric summary (ARCHITECTURE 4.5)

| Metric | Pass | lane-dusk | night | day | clash-night | Verdict |
| --- | --- | --- | --- | --- | --- | --- |
| Scene colors (final low-res) | at most 48 | 43 | 46 | 43 | 44 | pass (see 19: with UI the night screen has 50) |
| No blur: share of palette pixels | 100% | 100% | 100% | 100% | 100% | pass |
| No blur at upscale: uniform 3x3 device blocks (below the UI bar) | 100% | 100% | 100% | 100% | 100% | pass |
| Unit outline: border pixels outlined | 100% | 100% (276) | 100% | 100% | 100% (882) | pass |
| Unit outline not lighter than ground | 100% | 100% | 100% | 100% | 98.8% (11 of 882 lighter) | minor |
| World outline color | ink, never light | 100% in `#0b0e24` to `#192737` | same | same | same | pass |
| Light rim / light lines | key-lit rim only, never a light outline | 2137 rim px, 684 on terrain | 2308 | 2422, near-white | 3769 | fail (5) |
| Pool rings along a ray | 3 or 4 | 33% of 69 rays | 42% of 69 | 50% of 72 | not measured | fail (3) |
| Bands on one lit material | 3 (4 metal/glass/crystal/water) | Watch 6, ring 10, bridge 8 | 6, 9, 5 | 6, 7, 6 | bridge 6 | fail (8) |
| Glow halo width | at most 2 px | max 2 | 2 of G-buffer emitters (45 px at 3 to 7, see 9) | same (32 px) | max 3 (2 px) | pass at High; glow is off at Low |
| Water depth bands and foam | at least 3 and a foam line | 2 colors at 2% or more, one is 92%; foam 6 px | 2; 94%; 6 px | 2; 76%; 88 px | flat band (visual) | fail (6) |
| Shimmer | 0 changed static px | 0.23 to 0.30% per vertical texel step | | | | fail on the real scene (10); pass on E2's testbed |
| Screen height | creeps 12 to 15, heroes 20 to 24, Watch 55 to 70 | creeps 16 to 17, Watch 68 | | | creeps 15 to 17, hero stand-ins 23 to 24 | minor (15) |

## Findings

Severity: blocker (stops a pass of the bar), major (a metric fails), minor (small or partial).

### 1. Palette LUT jumps hue between neighboring shades (E2, blocker)
- Measurement: on ground pixels (id 1), 11.1% (lane-dusk), 10.7% (night), 15.4% (day) of all color steps between horizontal neighbors jump more than 90 degrees in OKLab hue (both colors with chroma over 0.03); 5.2%, 7.6% and 10.1% of steps do so at nearly the same lightness (dL under 0.05). Ground alone uses 36 to 38 colors. Pool pixels on one lamp in lane-dusk mix `#6a4a30` (brown), `#406d48` (green), `#48464c` (grey) and `#241c34` (violet). The pine proof shows brown stripes in green foliage (signature distance 0.180). Seen as the brown, green and grey plaid in `lane-dusk-lowres-x3.png`.
- Cause: the composite picks the OKLab-nearest of all 46 `DEFAULT_PALETTE` colors for every pixel; no place palette is set and nothing keeps a pixel on its own material ramp, so a dark green and a dark brown of the same lightness are interchangeable.
- Fix: keep the pick on the source ramp: look up the material's ramp (from the material byte or albedo hue) and quantize lightness within it, or restrict the candidate set to colors within about 40 degrees of the source hue (fall back to the nearest if none). Add a test: a lit green plane under an amber light gives only green-ramp and amber-ramp colors. G1 then supplies per-place palettes through `setPalette`.

### 2. Testbed ground is a checkerboard of tile-sized color blocks (EI, major)
- Measurement: the ground of lane-dusk and day is made of flat 1-tile squares (14 low-res px) with different colors; ground colors at 3% share or more: 10 (lane-dusk), 7 (night), 10 (day). A-01's grass has small irregular clusters and no tile grid.
- Fix: in `standins.js ground()`, drop the per-tile random shade or keep it to two neighboring ramp shades in irregular blobs of 2 to 5 px; terrain color comes from light, not from the tile grid.

### 3. Light pools do not step in 3 or 4 rings (E3, major)
- Measurement: 12 rays per lamp from the projected ground point of every lamp in view, ground pixels only, outline pixels skipped, colors counted in runs of 2 px or more until the frame matches the lights-off frame. Rays with 3 or 4 distinct shades: 23 of 69 (33%) at dusk, 29 of 69 (42%) at night, 36 of 72 (50%) at day. At dusk 31 of 69 rays show 5 to 10 shades. Pools change 42,164 of 103,818 low-res pixels (41% of the frame) at dusk.
- Fix: quantize the pool term to its `steps` count in light space before the composite and keep each ring on the ground ramp (needs 1); check the ring count on the real lane-dusk scene in `light.e2e.mjs`, not only on a flat plane. EI: lamp `radius` 3.6 tiles makes pools that touch each other; A-01 lamp pools stay about one lamp-spacing apart, so try 2.4 tiles.

### 4. Lamps burn in daylight (EI with E3, major)
- Measurement: in `day`, turning point lights off changes 40,614 low-res pixels (39%); lamp pools are plainly visible in `day-high-1280x720.png`. `moods.js:76` computes `torchesOn`, but no file reads it (`grep torchesOn` finds only moods.js). BIBLE 9.1: "Torches and braziers switch on at dusk with a small flare."
- Fix: EI marks lamp, brazier and Watch lights `torch: true`; E3 applies `torchesOn` (with the dusk flare) to tagged lights in `evalLights`.

### 5. Rim light draws light lines on terrain and sticker-like edges by day (E2, major)
- Measurement: rim pixels (edges pass, green channel) per frame: 2137 (dusk), 2308 (night), 2422 (day); 684 to 699 of them on the ground (id 1), along the stair-stepped river banks. Rim colors by day: `#bdb6a8` x720, `#fff1c9` x584, `#e8fbff` x339, `#fff0c0` x319: a near-white line around the ring and bridge, which reads as the banned light outline (LOCKED "Outlines"). At dusk the banks carry orange zigzags (`#9c4a2f`, `#c8703f`, `#e8a15a`).
- Fix: no rim on terrain (material or id flag); rim only where the neighbor is a different id or sky (silhouette top), not on every inner facet crease; cap rim lightness at one ramp step above the lit band of the material. EI: smooth or bevel the bank steps of the stand-in river.

### 6. River has one color and no foam line (EI and E2, major)
- Measurement: river area (world distance under 1.9 tiles from the river line, 14,862 px): colors at 2% share or more: 2 in every mood; one color covers 92% (`#232e43`, dusk), 94% (`#192737`, night), 76% (`#3d818c`, day). Foam pixels (`#e8fbff`, `#a8e0e8`) in a 0.7 tile shore band: 6 (dusk), 6 (night), 88 (day). Pass is at least 3 depth bands and a 1 to 2 px foam line. E2's own testbed passes, so the scene breaks it.
- Fix: EI gives the stand-in river a sloped bed (depth from 0 at the bank to about 1 tile), so depth bands exist; E2 checks that bands and foam come out on `lane-dusk` (`readPass('water')`) and adds that scene to `render.e2e.mjs`.

### 7. Dither speckles units (E2, major)
- Measurement: share of unit interior pixels (not outline) that differ from all four neighbors: 23.2% (lane-dusk), 17.6% (clash-night), 31.4% (day), 20.0% (night). Ground: 1.2% to 7.3%. Seen as salt and pepper on the creeps in `shots/R0a/crop-c2-clash-night.png`. LOCKED: "No sub-pixel detail", identify a unit by silhouette and one color.
- Fix: no Bayer dither on unit-flag pixels and on surfaces under about 8 px across; take the nearest ramp color instead. Test: a unit stand-in has under 3% isolated pixels.

### 8. Too many shades on one material; the Watch reads as a lantern (E3, major; EI for the light placement)
- Measurement: distinct colors with 3% share or more on non-edge pixels: Watch 6 (dusk, night, day), Crown ring 10 / 9 / 7, bridge paving 8 / 5 / 6 (pass 3, or 4 on metal, glass, crystal, water). The Watch's most common color is `#ff6a1f` (lava ramp) at dusk and day. Watch mean OKLab L 0.636 against ground 0.292 at dusk, 0.596 against 0.261 at night; in `mood-4-night` the Watch is dark brick with lit windows.
- Fix: E3 keeps point light inside the material's ramp (light picks a band, not a new hue), so a lit wall shows at most 3 bands; EI moves the Watch light into the lantern room (emissive windows and a light above the roof line), not at 4.5 tiles beside the wall where it floods the body. Depends on 1 for the lava-ramp snap.

### 9. Glow halos snap to grey (E2, minor)
- Measurement: halo width is fine: at dusk every glow-changed pixel is at most 2 px from a G-buffer emitter (279 / 312 / 442 px at 0 / 1 / 2). But 21.9% (dusk), 24.1% (night) and 29.5% (day) of halo pixels are grey (chroma under 0.03): `#979779`, `#5d605c`, `#bdb6a8`. Around lamp heads this draws a grey square frame, not an amber step (`shots/R0a/crop-c1-lane-dusk-units.png`). In day and night 32 to 45 glow-changed pixels lie 3 to 7 px from G-buffer emitters; they are probably particle glow (particles are not in the albedo emissive mask); not verified.
- Note: at Low quality (the SwiftShader default) glow is off, so the default testbed shots have no halos at all.
- Fix: pick the halo pixel's palette color from the emitter's own ramp (same rule as 1).

### 10. Screen-anchored seam shimmers on the real scene (E2, with E3 to check the light tile grid; major)
- Measurement: `shimmer.e2e.mjs` passes (0 of 14,014,815 pixel pairs changed, 4/4). On `lane-dusk`, after undoing the whole-texel shift: horizontal steps change 0 to 7 px; each vertical texel step changes 202 to 261 px (0.23 to 0.30% of the compared area), almost all on low-res buffer row 43 across the full width (`shots/R0a/crop-shim2c-seam.png`, changed pixels in magenta). A screen-anchored term moves against the world on vertical pans.
- Fix: find the screen-space term (candidates: light tile rows in E3, the `anchored()` y in the composite dither, the half and quarter glow `fdiv` rows, fog texture rows); add the real `lane-dusk` scene to `shimmer.e2e.mjs`.

### 11. Crown ring stand-in breaks the ring rule (EI, major)
- Measurement: ring (id 3) 2925 px: 0 violet pixels (`#b07aff`, `#6a4a9a`, `#3c2a5a`); cream core `#fff0c0` 78 / 26 / 107 px; mean L 0.509 against ground 0.292 at dusk. Violet pixels within 4 tiles of the ring center (ring excluded): 92 of 5710 (1.6%) at dusk, 76 at night. Visually: a smooth, filled, tilted amber torus. LOCKED: hollow broken glass-and-stone ring, thin cracks with cream core and violet edge, faint violet pool.
- Fix: stand-in ring as an upright broken arch of dark stone blocks (`#352f41` / `#48464c` / `#5d605c` ramp) with gaps, crack strips emissive cream with 1 px violet edges; raise the violet pool to a visible 3-step pool (intensity 0.55 gives under 2% violet pixels now).

### 12. The lane is not readable (EI, major)
- Measurement: lane band (1.6 tiles from the lane line, away from the river) mean L 0.292 against 0.332 beside it at dusk (lane darker by 0.04), 0.266 against 0.303 at night, 0.393 against 0.525 by day. A-01 road samples: L 0.22 to 0.25, color about `#1f1733`, with lit stone edges and lamp pools on the road. In our shots the lane is not visible as a road.
- Fix: lane fill on the night paving ramp (`#151c33`, `#241c34`) with a 1 px `#48464c` edge stone line; lamps on the road edges so pools fall on the road.

### 13. Units vanish against the ground at night (EI with E3, minor)
- Measurement: clash-night, unit interior mean L minus the ground around it (4 px box): 8 of 23 units under 0.07, lowest 0.041 (Veilwood rear row); the best units reach 0.30. B-05 Veilwood units are lit by their own teal light.
- Fix: every lane unit carries its faction light (LOCKED "Light"), or a minimum moon rim on units; check that each unit's dL is at least 0.08.

### 14. Bolt cores turn lime (EI, minor)
- Measurement: clash-night halo colors include `#d4e17d` x41 (Day grass ramp) at the bolt cores. The `SPARKS` spec in `scenes.js` uses `#ffffff`, `#ffe066`, `#ff8a2a`, none of them palette colors; `#ffe066` snaps to `#d4e17d`.
- Fix: particle specs use palette colors (`#fff1c9`, `#ffd27a`, `#ffb347`); E2 may warn when a spec color is over 0.05 OKLab from the palette.

### 15. Creep stand-ins a little tall (EI, minor)
- Measurement: unit bounding heights: lane-dusk creeps and casters 16 to 17 px, clash-night creeps 15 to 17 px (LOCKED 12 to 15); hero stand-ins 23 to 24 px (pass, 20 to 24); Watch 68 px (pass, 55 to 70).
- Fix: scale creep stand-ins to 14 px.

### 16. Brannoc proof fails scale, silhouette and signature color; faceted shading (E4, major)
- Measurement (`compare.mjs proof`): Brannoc kiln body game height 39 px (target 20 to 24); IoU front 0.748, side 0.765 (pass 0.80); signature distance front 0.414, side 0.279, back 0.281 (pass under 0.08). Pine signature 0.180. Watch passes (IoU 0.873, palette fit 98.5%, signature 0.030, height 66, outline 100%). Visually the Watch and Brannoc proofs show triangle-shaped shade patches on flat walls (diagonal facets across the brick and the kiln), not bands that follow the form.
- Fix: scale the Brannoc proof to the 0.2 display table; smooth normals per lathe ring and per part so the 3 bands follow the curve; check the pine's tier undersides (brown stripes, see 1).

### 17. UI frame differs from the title.webp panel (E9, major)
- Measurement: panel fill ours `#141018` against reference `#182441` (OKLab distance 0.095; ours violet-black, reference navy). Border ours 1 UI px ink then 1 UI px brass `#b8862f`; reference about 2 px tan `#a58575` (distance 0.082) between dark lines, with square rivets in the corners. Ours adds a faction stripe on top of every button (`#ffd27a` over `#7a1f24`, or teal) that the reference does not have. Reference: one panel holding the menu with an arrow cursor; ours: four separate bars.
- Fix: frame style as the reference: navy fill, dark line, 2 px tan-brass border, dark line, 2 x 2 rivets at the corners; faction stripes only as an option for the HUD; a `list` panel with a cursor glyph for menus.

### 18. Title lettering lighter than the reference, wrong outline, no sigil (E9 font; G5 sigil, minor)
- Measurement: our title letters have one ink outline (`#0b0e24`, 6 device px); the reference has dark, tan (`#9f7a60` / `#be977b`) and dark rings around the cream. Stem width over cap height: ours 12 / 53 = 0.23, reference 16 / 55 = 0.29. No broken-ring sigil between the words. Text is crisp (100% uniform 3 x 3 blocks; no smooth text).
- Fix: E9 adds a bevel outline mode to the 7x11 font (ink, tan, ink) and heavier title stems; G5 places the ring sigil when it builds the real title.

### 19. UI colors push the frame over 48 (E9 with E2, minor)
- Measurement: full screenshot colors including UI: lane-dusk 47, clash-night 48, day 47, night 50, title 48. The UI colors `#141018`, `#b8862f`, `#f2ead8`, `#6e6078`, `#4a3e52` are not in `DEFAULT_PALETTE`. The world frame alone (43 to 46) passes only because the LUT holds 46 colors (1124 to 1710 colors with the palette off); the per-place trim to 48 (ARCHITECTURE 3.4) is not exercised.
- Fix: E9 takes UI colors from the palette (or the palette reserves UI slots, as ARCHITECTURE 3.4 says), and the count check runs on the full screen, not on the world buffer.

## What passed
- Outlines: every unit border pixel is outlined in ink (100%, none light in the lane scenes); world outlines are 100% ink-family colors.
- No blur: 100% palette pixels and clean integer upscale.
- Glow halo width at most 2 px from G-buffer emitters at High.
- Watch proof (E4) passes IoU, palette fit, signature and height.
- Faction pool idea in clash-night (amber meets teal on paving) is placed right.

## Not checked, and why
- Hue-shifted shadow bands toward each mood's shadow tint (E3): not measured; I found no clean shadow-only area in the testbeds to sample without the palette faults of 1 mixing in.
- Pool rings in clash-night: not measured (unit lights move and overlap).
- Bands on a lit sphere and a metal sphere: E3's own test covers it; I measured only scene objects.
- Phone layouts (390 x 844, 844 x 390) for style: not captured this round; E9 and EI shots exist in `log/shots/`.
- The `fight` scene: not captured (perf scene, no reference).
- Any real GPU: all frames are SwiftShader. Colors and steps should match on a GPU but were not compared.
- HUD, hero select and victory: no locked references and not built yet.
