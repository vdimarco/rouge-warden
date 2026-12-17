# R1 CR-style report

Critic: CR-style (strict). Date: 2026-12-06. Round R1 (first game build round: G1, G2a, G2b, G2c, G5, G6 and GI on top of the R0 engine).
Checked against `refs/locked/`, `refs/LOCKED.md` ("Style rules", "How to check a frame"), ARCHITECTURE 4.5 and the critic metrics of G1, G2a, G2b, G2c, G5, G6 and GI in BUILD_PLAN. I edited no game, engine or test file.

## How it was measured

- Site on 127.0.0.1:8765 (already up). Headless Chromium, SwiftShader (`--use-angle=swiftshader --enable-unsafe-swiftshader --ignore-gpu-blocklist`), 1280 x 720, DPR 1, `?test&seed=1`.
- Check scenes on the real map (`game/view/map-scenes.js`): `match-lane-dusk` (A-01 framing), `match-clash-night` (B-05), `match-day` (C-01), plus `match-lane-dusk` with `setMood('dawn')` and `setMood('night')`. Each at High and at Low: all debug flags on, HUD off, `step(45)`, screenshot, `readLowRes()` (429 x 242), `readPass('normal')` (object id in alpha), `readPass('edges')`, `lights()`, and at High re-renders with lights off and palette off.
- A live bot match at High (`__hc.start({side:'emberhold', hero:'brannoc', bot:true, seed:1})`), shots with the HUD at 1:30 (day), 4:00 (night), 8:00 (night, in the Emberhold base) and 12:00 (day, base). The title at High.
- Builder captures I measured and looked at, not re-rendered: G1 `log/shots/g1/` (13 places and 4 moods), G2a, G2b and G2c `log/shots/g2*/` with their `metrics.json` (written by `compare.mjs` through the model e2e tests), G6 `log/shots/g6/` (8 strips), G5 `log/shots/g5/` (HUD at three layouts, title).
- Scripts: `log/critic/shots/R1/scripts/cap.cjs` (captures), `an.py` (frame metrics), `an2.py` (unit fill against ground), `places.py` (place metrics and sheets), `places.json`. Raw low-res dumps were kept out of the repo (each is 4 to 8 MB). The `raw/`, `m_*.txt`, `match-0*.png` and `viewer-*.png` files in the same folder belong to another critic, not to this report.
- Shots (`log/critic/shots/R1/`): `<scene>-<quality>-1280x720.png`, `live-*.png`, `title-high-1280x720.png`, side-by-sides `cmp-places-1..6.jpg` (ours left, locked right), `cmp-g2a-heroes.jpg`, `cmp-g2b-units.jpg`, `cmp-g2c-structures.jpg`, `cmp-g6-strips-a/b.jpg`, and 8x crops `crop-units-*.png`. No file is over 1.5 MB.

I looked with the Read tool at A-01, B-05, C-01, `ui-fx/title.webp`, all 9 scene and live shots, the title, the 6 place sheets (17 pairs), the three model sheets, both FX sheets, the HUD at 1280 x 720 and 390 x 844, and both unit crops.

Reference numbers used below (locked images reduced to 427 x 240): mean OKLab L, share of green pixels (a < -0.02), warm (a and b > 0.015), violet (a > 0.02, b < -0.02):
A-01 0.311 / 7.9% / 3.7% / 7.1%; B-05 0.348 / 15.4 / 13.8 / 5.3; C-01 0.649 / 73.0 / 7.1 / 0.0; mood-1-dawn 0.423 / 14.6 / 12.3 / 10.3; mood-2-day 0.437 / 62.4 / 3.0 / 1.1; mood-3-dusk 0.297 / 0.3 / 16.6 / 53.8; mood-4-night 0.183 / 2.5 / 1.7 / 0.7.

## Scores: "same world as A-01" (pass bar 7 per scene)

| Scene | Reference | Score | Main reasons |
| --- | --- | --- | --- |
| match-lane-dusk | A-01 | 2 | No road, no lamp posts (1 torch light in frame), no Watch, no pines. The river is a tile staircase with a light outline. The ring is a flat violet arc over a filled violet disc. Units are tan diamonds in a flat orange puddle. |
| match-lane dawn / night | mood-1-dawn / mood-4-night | 2 / 2 | Same layout faults; night pools are discs with a dark hole in the middle (hollow ring look). |
| match-clash-night | B-05 | 2 | No paving. Creeps are blank tan and green blobs, each in a grey annulus pool. The ring arc crosses the clash. Amber meets teal only as flat patches. |
| match-day | C-01, mood-2-day | 2 | Ground is grey-violet blocks (33% green, C-01 73%), the ring pool is a hollow violet target ring, 68 colors. |
| live 1:30 (day) | C-01 | 3 | Readable trees and a pale lane, but the ground is a block checker and the trees are striped domes, not pines. |
| live 4:00 (night) | mood-4-night | 2 | Dark leaf blobs on block ground, one orange disc round the hero. |
| live 8:00 (night, base) | base-kilnreach-night | 2 | 81% of ground warm, 40% of the frame is a flat navy void past a cut cliff. |
| live 12:00 (day, base) | base-kilnreach-night, C-01 | 2 | Base washed out: Crownstone 47% of its pixels near white. |
| title | ui-fx/title.webp | 3 | The menu panel, cursor, letters and sigil now match the reference well (7 on their own), but the world behind is the match-lane-dusk frame (2). |
| G1 places (13) | their locked images | 1 to 3 | See finding 14. |
| G1 moods (4) | mood-1 to mood-4 | 2 each | Same frame as match-lane-dusk. |
| G2 models in the viewer | locked sheets | 5 to 7 | Emberhold structures 7, Barkling, Bellows Ram, Cairnback, Pebbling 7, heroes 5 to 6, Mirefin 4. In the match they lose most of this (finding 8). |
| G6 FX strips (8) | locked strips | 1 to 2 | The effects are buried under the scene and lose their colors (finding 18). |
| G5 HUD | HUD layout only (unlocked) | 6 | One frame style with the title panel, pixel fonts; portraits and some icons are crude (finding 19). |

No scene reaches 7. Against R0b (lane-dusk 4, clash-night 3, day 4) the real map frames are worse than the R0 testbeds. The causes, in order: findings 1, 3, 2, 8 and 5.

## Metric summary (ARCHITECTURE 4.5, LOCKED and GI's style checks)

| Metric | Pass | lane-dusk | dawn | night | day | clash-night | live (1:30 / 4:00 / 8:00 / 12:00) |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Colors, low-res frame (High) | at most 48 | **51** (Low 49) | **53** | 38 | **68** (Low 68) | 45 (Low 40) | **54** / 30 / 33 / **56** |
| Colors, full screenshot | at most 48 | **52** | **54** | 39 | **68** | 46 | **65** / **52** / **51** / **71** (with HUD) |
| No blur: uniform 3 x 3 device blocks, world | 100% | 100% | 100% | 100% | 100% | 100% | 100% (world area) |
| Hero height, low-res px | 20 to 24 | 23, **29** | 23, **29** | 23, **29** | 23, **29** | 19, 21, 22, **29** | **30**, **32** at 1:30 |
| Creep height | 12 to 15 | 15, 15, **16**, **16**; casters 12 | same | same | same | 12 to **17** (8 of 16 over 15); casters **10**, **10**, 12, 13 | |
| Unit border flagged as outline (edges pass) | 100% | 443/443 | 443/443 | 443/443 | 443/443 | 1121/1121 | |
| Unit outline darker than inside and not lighter than ground (4.5) | 100% | **79.2%** | **79.7%** | **77.9%** | **80.4%** | **75.3%** | |
| Pool rays with 3 or 4 shades | median 3 or 4 | median 3, **43%** of 137 rays | median **2**, 40% | median 3, 46% | median **2**, 43% | median **2**, 43% of 300 | |
| Lit ground pixels inside a flat 3 x 3 block | (flat discs are banned) | 48.1% | 49.0% | 47.3% | 45.7% | 43.4% | |
| Mean L / green / warm / violet | near the mood reference | 0.297 / 12.5 / 4.0 / 15.4 | 0.343 / 27.8 / 1.8 / 12.7 | 0.245 / 12.7 / 2.8 / 5.8 | 0.445 / 32.9 / 1.9 / 12.1 | 0.254 / 13.7 / 3.4 / 4.9 | |
| Flat runs: mean run of one color along a row; pixels in runs of 8 or more | A-01 1.74 and 13.3% (48-color quantized) | **7.11, 76.9%** | | | **5.95, 70.7%** | | |
| Torch lights in the A-01 framing | A-01 shows about 22 lamps | **1** | | | | 1 | |

## Findings

Severity: blocker (stops the 7 bar), major (a metric fails), minor (small or partial). Owner packages: G1, G2a, G2b, G2c, G3, G4, G5, G6, G7, GI (engine findings go to GI).

### 1. The ground is flat color blocks with no texture (G1, with GI; blocker)
- Measurement: along each low-res row, the mean run of one color is 7.11 px in match-lane-dusk and 5.95 px in match-day. 76.9% and 70.7% of pixels lie in runs of 8 px or more. A-01 and C-01, cut to 427 x 240 and 48 colors, give 1.74 and 1.85 px, and 13.3% and 13.8%. On ground pixels only (id 1) the mean run is 7.8 to 9.7 px and 81 to 85% of ground lies in runs of 8 or more, in every scene and every live shot. The same blocks show in all 17 G1 shots (`cmp-places-*.jpg`): rectangles of moss, mud and stone about half a tile wide, which read as the "checker patch" the lead flagged in R0, now over the whole map.
- Fix: G1 paints the ground per vertex or per texel with a world-anchored noise between 2 or 3 ramp steps of the place's ground material (grass tufts, pebbles, cracks) at a 1 to 3 px scale, and blends material borders over 2 to 3 px of dither instead of cell squares. Add small ground props (tufts, stones, ferns) at a density near A-01. GI adds the check to `style.e2e.mjs`: mean ground run at most 3 px, at most 30% of ground pixels in runs of 8 or more.

### 2. The river is a tile staircase with a light outline (G1, with GI; blocker)
- Measurement: the foam color `#e8fbff` in match-day has 86 horizontal and 87 vertical straight runs of 5 px or more (median 7 and 6 px), and 42% of its 1,503 pixels sit in such runs; dusk `#b8c8d8` 31% of 644 px; clash-night `#3d818c` 56% of 1,472 px. A diagonal river drawn by map cells: in every frame the bank is a regular step pattern of half a tile. The near-white step line reads as a sticker outline round the water (LOCKED "Outlines": never a light outline). The water body is one or two flat colors with sparse white dots, not depth bands (A-01: dark centre, teal shallows, foam line). Same in silverrun, wellstone, cinder hollow and the four moods.
- Fix: G1 builds the water mask from the river spline, not from cells: a smooth bank with 1 to 2 px of jitter, rocks on the bank. GI (engine water pass): foam only along the bank, 1 to 2 px, in a mood color (dusk `#5fa8c0`, night `#3d818c`), and at least 3 depth bands by distance from the bank. Check: under 10% of foam pixels in straight runs of 5 px or more.

### 3. The A-01 layout is missing in the A-01 framing (G1, with GI; blocker)
- Measurement: match-lane-dusk has 16 lights in frame, of which 1 is a torch (A-01 shows about 22 lamp posts lining the road). No pixel run reads as a dark road across the frame: the lane is the same block ground as the rest. No Watch and no pines in frame (A-01 has a brick Watch on the left bank and pines everywhere). Trees on the map are round canopies: Veilwood trees are striped domes with vertical bands, Emberhold trees leaf blobs (visible in every shot). LOCKED "props-trees" locks a pine, a wind-bent tree, ash, dead tree, mushroom tree and the Veilwood twisted tree; the A-01 dusk lane is pine forest.
- Fix: G1 places the BIBLE lane as a paved road 3 to 4 tiles wide (lane paving at night `#151c33 #241c34 #352f41`), with lamp posts every 3 to 4 tiles on both edges as in A-01; the A-01 framing must include the first Watch and the bridge; the dominant forest prop at Crownfall and Old Causeway is the tiered pine. GI moves the `match-lane-dusk` camera so the Watch, the road, the ring and the bridge are in frame as in A-01. Check: at least 12 torch lights and at least 30 pine instances in the A-01 framing.

### 4. The Crown ring is a flat violet arc with a filled or hollow violet disc (G1, with GI; blocker)
- Measurement: ring (id 11) in match-lane-dusk: 3,776 px (3.6% of the frame), a 153 x 135 box filled 18%, mean L 0.364 against ground 0.298. Its colors: `#3c2a5a` 37%, ink `#0b0e24` 18%, `#241c34` 15%, teal `#3d818c` and `#5fa8c0` 16%, `#b07aff` 5%. 0 cream crack pixels (`#fff0c0`) at dusk and at night, 21 by day. It reads as a violet band lying on the ground, not upright lit stone blocks (A-01: the brightest form in the frame, grey stone `#5d605c` to `#979779`, about half the frame height). Its pool: at dusk a filled violet disc of about 25 px radius with a dithered centre; by day a hollow violet target ring (`match-day`); at night a violet disc with a dark centre (`match-lane-night`). LOCKED: "a faint violet pool beneath, never a filled disk of light" and no ring pools.
- Fix: G1's ring recipe: upright stone blocks on the stone ramp, both legs on the banks, at least 6 crack strips of 2 px or more with a cream core and violet edge. GI (engine lights): the ring light is a faint violet point light under the ring, radius at most 2 tiles, 3 steps that only lift the ground ramp. Check: ring mean L at least ground + 0.1 at dusk, at least 30 cream pixels at dusk, violet pool pixels at most 400.

### 5. Light pools are flat stepped discs, not pools that follow the ground (GI, with G1; major)
- Measurement: rays with 3 or 4 shades: 59 of 137 (43%) at dusk, 53 of 132 (40%) at dawn, 72 of 157 (46%) at night, 42 of 97 (43%) by day, 128 of 300 (43%) in clash-night; medians 3, 2, 3, 2, 2 (GI's own `style.e2e.mjs` asks for a median of 3 or 4). 43 to 49% of lit ground pixels sit inside a flat 3 x 3 block of one color. In clash-night each unit has a grey annulus round an olive centre (`crop-units-clash-night-x8.png`), which reads as a selection ring (rejected in LOCKED for Oriel). In the G1 Kilnreach shot the plaza is 7 overlapping concentric orange discs; Reedmarch and Shardfen lamps are discs with a lime or teal rim.
- Fix: GI (E3 in the engine): quantize the summed light once per pixel against the strongest light's steps, let the ground's own ramp and texture show through each step (lift the ground color one or two steps, do not replace it with a pool color), and drop the grey outer step that has no hue. G1: fewer and smaller lights at the base plazas (finding 12). Check: at least 80% of rays with 3 or 4 shades, under 15% of lit ground pixels in flat 3 x 3 blocks.

### 6. Moods do not reach their references (G1 moods, with GI; major)
- Measurement: dusk violet 15.4% and warm 4.0% (mood-3-dusk 53.8% and 16.6%); night/dusk mean L 0.245/0.297 = 0.82 (references 0.183/0.297 = 0.62; R0b target at most 0.75); day green 32.9% and mean L 0.445 (C-01 73.0% and 0.649, mood-2-day 62.4%); dawn warm 1.8% (mood-1-dawn 12.3%). The day ground in match-day is grey and violet blocks; in the live match at 1:30 it is olive and pale yellow.
- Fix: G1 sets `moods.js` sky, ground and shadow tint so dusk pulls the ground toward violet `#3c2a5a` and amber rims, night drops ambient to about 60% of dusk, and day uses C's grass ramp (`#406d48 #86b641 #9cca43`) on grass ground. GI checks the shares in `style.e2e.mjs`: dusk violet at least 30%, night/dusk L at most 0.75, day green at least 50%.

### 7. More than 48 colors in a frame (G1, with GI; major)
- Measurement: low-res frame colors: match-day 68 (High and Low), dawn 53, lane-dusk 51 (Low 49), live 1:30 54, live 12:00 56. G1 shots: mood-day 63, mood-dawn 56, mood-dusk 53, crownfall 52, silverrun 51, cinder hollow 50, old causeway 49. G1's `places.e2e.mjs` passes because it counts with one place palette over the whole frame; the real frame mixes the palettes of the places in view.
- Fix: G1 shares one base ramp set across neighbouring places (Crownfall, river, Old Causeway, jungles at the crossing) so a mixed frame stays in 48; GI counts the real frame (not the one-palette frame) in `style.e2e.mjs` and `places.e2e.mjs`, at every mood.

### 8. Units lose their model in the match: blank diamonds that take the ground's colors (GI, with G2b and G2a; blocker)
- Measurement: unit interior pixels whose color also appears on the ground within 4 px of the unit: 64% in match-lane-dusk (614 of 954), 50% in match-day, 34% in clash-night. A lane-dusk Kilnguard has 4 to 7 colors (one has 4); in the model viewer the same recipe shows a lantern helmet, banded body and shield ring. In `crop-units-lane-dusk-x8.png` the creeps are 1-px ink outlines round a fill equal to the orange pool they stand in; in `crop-units-clash-night-x8.png` the Emberhold creeps are tan blocks with no face, shield or helmet, and the Veilwood melee are green blobs. The R1 Low cut "models build at lod 1" applies at Low, but the High frames show the same.
- Fix: GI: unit pixels take light as a band shift on their own ramp, never the pool's color (the pool must not write into unit pixels); keep the lit band at most one step above the unit's mid band; build lod 0 at High. G2b: give creeps one high-contrast signature cluster each (Kilnguard lantern visor, Sparkslinger scarf, Barkling teal sap, Sporecaster lilac spots) of at least 4 px at game scale. Check: unit interior colors shared with nearby ground under 20%; every creep at least 6 colors.

### 9. Unit outline fails the ARCHITECTURE 4.5 rule (GI; major)
- Measurement: unit border pixels darker than their inside neighbour and not lighter than the ground: 347 of 438 (79.2%) lane-dusk, 352 of 438 (80.4%) day, 341 of 438 (77.9%) night, 831 of 1,103 (75.3%) clash-night. 359 of 438 lane-dusk border pixels have the same color as an inside neighbour. Every border pixel carries the outline flag (443/443, 1121/1121), so the ink color is lost after the flag: thin parts (weapons, legs) are 1 px wide and all-outline, and night unit interiors reach ink. R0b had 100% by day; it is now 80%.
- Fix: GI (composite): clamp unit interior pixels to at least one step above the outline color, and for 1-px parts draw the part's dark ramp step, not ink, so the outline stays the darkest pixel. Pass bar 100% (ARCHITECTURE 4.5).

### 10. Heroes over 24 px in walk and attack (G2a; major)
- Measurement: map scenes: 23 and 29 px (Brannoc walking is 29) in lane-dusk, dawn, night and day; clash-night 19, 21, 22 and 29. Live match at 1:30: the two heroes in the fight are 30 and 32 px tall (ids 168 and 174, boxes 23 x 30 and 24 x 32). LOCKED: 20 to 24. GI reported the same in R1.
- Fix: G2a fits `screenHeight` over the tallest frame of idle, run and both attacks (weapon included), or scales the raised weapon down; `heroes-models.e2e.mjs` measures height in every clip, not only idle.

### 11. Creeps over 15 px and casters under 12 px in the clash (G2b; minor)
- Measurement: clash-night creep heights 12, 13, 14, 14, 14, 14, 15, 15, 16, 16, 16, 16, 16, 17, 17, 17 (8 of 16 over 15); casters 10, 10, 12, 13 (2 under 12). Lane-dusk creeps 15, 15, 16, 16.
- Fix: G2b checks heights in walk and attack (shield up, sling up) as well as idle; Sporecaster cap at least 12 px.

### 12. The Emberhold base is washed out (G1 base lights, with G2c and GI; major)
- Measurement: live 12:00 (day, base): the Hearthstone (id 140) has 46.7% of its 5,391 px at OKLab L over 0.85, the two Spires 34.7% and 35.6%; 74.9% of ground pixels have L over 0.7 and 65% are warm. Live 8:00 (night, base): 81% of ground warm. The amber shard reads as a cream cone (also in the viewer, `cmp-g2c-structures.jpg`), the brass cage as cream lines. LOCKED `emb-heart`: amber shard, one 4-step amber pool on dark paving.
- Fix: G1: at the Kilnreach plaza at most the Hearthstone pool plus one pool per fire bowl, radius at most 3 tiles each; GI: a light lifts at most 2 ramp steps, never to the top step on lit structures; G2c: the shard emissive on the amber ramp (`#e8a15a #ffb347 #ffd27a`), cream `#fff1c9` only in a 1 to 2 px core. Check: Hearthstone pixels at L over 0.85 under 15%, base ground warm under 40% at night.

### 13. A cut cliff into a flat void in play (GI, with G1; major)
- Measurement: live 8:00 in the Emberhold base: object id 0 (nothing drawn) covers 41,459 px, 39.9% of the low-res frame, all `#0b0e24`, past a straight cliff edge (`live-0480s-night-high-1280x720.png`). LOCKED "Avoid": a cut edge only at the map border, hidden under fog.
- Fix: GI clamps the camera so at most about 2 tiles past the map border show, and G1 extends the terrain and forest past the border under fog; the void must never show as a flat fill.

### 14. G1 places do not read as their locked images (G1; blocker)
- Measurement (`places.json`; palette fit = share of our low-res pixels within OKLab 0.06 of the locked image cut to 48 colors; pass 90%):

| Place | Colors | Palette fit | Score | What is missing |
| --- | --- | --- | --- | --- |
| Crownfall dusk (vs mood-3-dusk) | 52 | 58.7% | 2 | road, lamps, Watch, upright ring (findings 1 to 4) |
| Crownscar dusk | 38 | 82.1% | 2 | the cracked black glass road and violet cracks; ground is blocks |
| Old Causeway day | 49 | 61.2% | 2 | the cliff step, paved road (a grey band with green holes), banner poles, pines |
| Reedmarch night | 24 | 97.4% | 2 | the plank road on posts and the bog water; flat green bands |
| Silverrun night | 51 | 95.5% | 3 | depth bands and a smooth bank (finding 2) |
| Wellstone Ford dawn (unlocked, layout) | 40 | 25.3% | 2 | the crossing road and the round well-house |
| Ashfern Wood day | 31 | 66.6% | 3 | grey ash trees (ours green), the charcoal pit and hut |
| Kilnmoor Ruins day | 34 | 76.8% | 3 | the bottle kilns read as small brown cones |
| Glowcap Hollow night | 28 | 92.7% | 2 | the paths and the large caps with their violet pools; green 39.5% against 0.0% |
| Shardfen night | 26 | 96.7% | 2 | the bog pools and moss islands; green 62.6% against 9.5% |
| Cinder Hollow night | 50 | 92.8% | 2 | the crater rim, black glass plates and lava veins; lava is flat orange blocks |
| Kilnreach night | 21 | 98.1% | 1 | the plaza, Hearthstone and stairs; 7 concentric orange discs |
| Mossvault night | 33 | 30.5% | 1 | the trunk ring, sunken moss floor and the Bloomstone; flat green |

  Palette fit fails in 7 of the 12 locked places. Where it passes (dark scenes) it passes because most of both images is near navy.
- Fix: per place, build the signature shape the locked image names in LOCKED "places" first (road, plank road, crater, plaza, trunk ring, bog pools), then findings 1 and 2. `places.e2e.mjs` adds the palette-fit check against each locked image at 90%.

### 15. Hero model compares below the bar (G2a; major)
- Measurement (`log/shots/g2a/metrics.json`): Mirrow IoU three-quarter 0.719 and side 0.683 (pass 0.80); Mirrow signature front 0.199, side 0.143, back 0.117 (pass under 0.08). Gorrum signature 0.178 to 0.180 in all three views and 0.385 in game (key `#798a58` moss green against `#271920` dark bark). Brannoc front signature 0.12 (`#2b1d1a` against `#5a2e22`). Oriel game signature 0.082. Signature shapes in `cmp-g2a-heroes.jpg`: Brannoc's shovel does not show in the three-quarter view; Mirrow's wing eye-spots do not show in the three-quarter view; Gorrum has no teal cracks; Sela's candle hat shows no flame and the lantern crossbow has no lantern. Wren passes (IoU 0.838, signature 0.039; bell robe, two prongs, shards).
- Fix: Mirrow wing rework (folded wing outline, eye-spot discs on the outer wing at least 3 px); Gorrum: darken the bark ramp so the largest cluster is bark, keep moss as the cap only; Brannoc: shovel in every view, front kiln lit band on `#5a2e22`; Sela: lit candle and a hard lantern with a stepped pool.

### 16. Unit model compares below the bar (G2b; major)
- Measurement (`log/shots/g2b/metrics.json`): Mirefin IoU 0.771, 0.661, 0.662, 0.640 and palette fit 0.867 (front); outline (pass 100% for units): Lampmoth 0.778 to 0.813, Thornback 0.889 to 0.933, Geode Beetle 0.948 to 0.996, Kilnguard 0.991 to 0.994. Thornback quill tips are dark brown in the viewer (LOCKED: amber quill tips). Mirefin's body reads as a "6" of flat grey blocks and the lantern has no stepped halo. All other locked sheets pass IoU 0.80.
- Fix: G2b: Mirefin body as a tapering eel S-curve; full dark outlines on the Lampmoth wings and Thornback quills (the quill and wing cards are drawn as unoutlined thin parts); amber `#e8a15a` quill tips.

### 17. Veilwood structures far from their design notes (G2c; minor)
- Measurement (`log/shots/g2c/metrics.json`, unlocked, so not a pass bar): Veilwood Crownstone IoU 0.623, stage 66 0.546, stage 0 0.132; Gate 0.498; Keep 0.543; Watch 0.659. The Emberhold set passes (0.853 to 0.894, heights 56 to 90 px, Hearthstone pool 4 steps). The Veilwood Watch canopy is three dark green balls; LOCKED notes ask for a twisted tree with one teal pod.
- Fix: G2c: Veilwood Watch as the twisted Veilwood tree of `props-trees`, one pod; stage 0 of the Bloomstone keeps the torn root cradle.

### 18. FX strips lose their effects in the capture (G6; blocker for FX style)
- Measurement: share of effect-colored pixels (chroma over 0.06; amber hue 40 to 100 degrees, teal 170 to 240, violet 280 to 330), ours against the locked strip: Ember bolt amber 1.3% against 6.9%; Furnace Drop amber 1.9% against 7.2%; Prism Dome amber 0.8% against 19.3%; Wickstorm amber 0.5% against 6.6%; Grand Chord violet 0.8% against 7.1%; Lampsnuffer violet 2.0% against 5.7%; Veil bolt violet 0.0% against 3.9%. In `cmp-g6-strips-a/b.jpg` every strip of ours is the same grey-blue oval dish with a dark diamond lattice over it; the Furnace Drop has no ring of burning ground, the Elder Rising no roots, the bolts are a white "+" in a dark dot with no coal, trail or impact ring. The `fx.e2e.mjs` checks (pools stepped, no blended pixels) pass but say nothing about the look.
- Fix: G6 records each strip on a plain dark ground patch at the B-05 zoom with no structure behind (the lattice dish is in front of the effect), and draws each effect at the reference's size: the Furnace Drop fire ring at least 8 px tall at its near edge, bolts as a 3-band coal at least 3 x 3 px with a 4 to 6 px trail, the Grand Chord violet band at least 2 px wide. Check: effect-colored share at least half the reference's in every strip.

### 19. HUD portraits and icons are crude and use a coarser pixel (G5; minor)
- Measurement: in `log/shots/g5/hud-1280x720.png` the portrait pixels are 12 device px (runs of 12, 8 and 10 dominate), 4 low-res px per portrait pixel, while the world and the fonts are 3 device px per pixel. 36.7% of one enemy portrait's cells and 26.5% of the R ability icon's cells form a 2-color checker (cells equal to their diagonal and unlike their side neighbours, sampled every 6 px). Brannoc's portrait is a brown square with two dot eyes: no beard, no kiln. The title UI passes visually: one riveted panel, arrow cursor, cream blocky letters with a tan bevel, the broken-ring sigil (finding 3 is about the world behind it).
- Fix: G5 draws portraits at the world pixel size from the hero's palette (beard and kiln for Brannoc, hood and antennae for Mirrow, and so on); ability icons as a single silhouette of 2 or 3 ramp steps, no checker fill.

## What passed
- No blur: 100% uniform 3 x 3 device blocks in the world area of every frame; the HUD is on its own 3 px grid (99.6 to 99.9%).
- Every unit border pixel carries the outline flag (443/443 and 1121/1121).
- Night lane and clash colors are under 48 (38 and 45; Low 40).
- Watches 65 to 66 px, Spires 65 px and the Hearthstone 89 px in the live match (LOCKED 55 to 70 and about 90). Cindermaw 60 px long in the viewer.
- Emberhold structure models pass IoU 0.85 (0.853 to 0.894) with palette fit 0.92 to 1.0; eight locked unit sheets pass IoU 0.80; Wren passes.
- The title menu panel, cursor, letter style and sigil match `title.webp`; HUD frames use the same panel style at all three layouts.
- G1's dark places pass palette fit (Reedmarch 97.4%, Silverrun 95.5%, Glowcap 92.7%, Shardfen 96.7%, Cinder Hollow 92.8%, Kilnreach 98.1%).

## Not checked, and why
- Real GPU and phones: all frames are SwiftShader. The match layouts at 390 x 844 and 844 x 390 were not captured by me (only G5's HUD shots).
- `compare.mjs` was not re-run; model numbers come from the builders' `metrics.json` of this round. Heroes and units were judged in the viewer and in the match, not clip by clip.
- Bands on one lit material (4.5 "Bands"): not measured this round; the ground has no lit flat material large enough apart from the pool discs (finding 5).
- Shimmer on the map: not run.
- FX in a live fight, weather and ambient life: not captured; FX judged from G6's strips only.
- Hero select, loading, result and victory screens: not compared (no locked reference); the result screen was not captured.
- The Moth Run, Reed Tunnel and Hollow Stair secret paths: no G1 shot exists.
