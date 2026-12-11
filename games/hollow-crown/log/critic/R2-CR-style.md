# R2 CR-style report

Critic: CR-style (strict). Date: 2026-12-11. Round R2 (graphics round). I changed no game, engine or test file.

Build under test: the working tree on 2026-12-11 after the R2 fix entries (GFX-light night lift and shimmer fix, GFX-ground calmer day ground, G5 player mark) and the R2 build entries (GFX-light changes 1, 7, 11; GFX-ground changes 2, 9, 10, 12; GFX-units changes 4 and 8). Other R2 agents can have changed files while I measured. All numbers are from one tree state in one session.

Checked against `refs/locked/style/A-01-battlefield.webp` (anchor), `B-05-creep-clash.webp`, `C-01-battlefield.webp`, the locked moods (`places/mood-1` to `mood-4`), `places/base-kilnreach-night.webp`, `refs/LOCKED.md` ("Style rules", "Avoid"), `log/critic/R1-CR-style.md` and the R2 baseline `log/shots/R2/baseline/`.

## Score: 3 of 10 (R1: 2)

The day frame now reads as a game world: the ground has a pattern, the units stand off the ground, the river has a smooth bank. But no frame reaches the A-01 bar (7). The Crown ring still reads as a flat stone bridge. Dusk and night are almost the same picture. The Emberhold base is one orange field. Lamp pools are separate orange discs. The ground grain reads as vertical streaks.

| Frame | Reference | Score | Main reasons |
| --- | --- | --- | --- |
| Title (High) | A-01, `ui-fx/title.webp` | 3 | UI passes. The world: grey slab ring with pink joint lines, orange disc pools with green rims, flat water with square dark patches. |
| Crossing, dawn | mood-1-dawn | 3 | Dark share 45.3% against 8.8%. Flat water region 9.2% of the frame. |
| Crossing, day | C-01, mood-2-day | 4 | Best frame. Readable pines and units. Vertical grass streaks; flat orange bridge and road slabs. |
| Crossing, dusk | A-01, mood-3-dusk | 3 | Violet 14.7% against 53.8%. Dead 8 x 8 blocks 17.3% against 0.8% (A-01). |
| Crossing, night | mood-4-night | 2 | Same as dusk with less light: L 0.263 against dusk 0.283. Pines are 2 colors. |
| Live fight (8:35, night) | B-05 | 3 | Units read. They stand in a column of orange disc pools with grey rims. Dark plane 78.1% against 38.8%. |
| Crown ring (4 moods) | A-01, LOCKED ring rule | 2 | 5 flat box segments, 45 to 55% of its px in flat 3 x 3 blocks, up to 132 magenta px. |
| Emberhold base (4 moods) | base-kilnreach-night, `emb-heart` | 2 | Ground warm 84 to 93% at every mood. Hearthstone 45.6% of px at L over 0.85 by day. |

## How it was measured

- Site on 127.0.0.1:8765 (already up). Headless Chromium, SwiftShader, 1280 x 720, `?test&seed=3`, bot match (Sela, Emberhold), 900 warm-up ticks, as `qa/hollow-crown/look.mjs`.
- `look.mjs` live: Low fog on (4 moods x 7 spots and the title), High fog on, Low with bars off. Raw JSON: `log/critic/shots/R2/style/look-low-fog.json`, `look-high-fog.json`, `look-low-nobars.json`. Before numbers: `log/shots/R2/baseline/base-low-fog.json` and `base-high-fog.json`. 0 page errors.
- My capture `log/critic/shots/R2/style/scripts/cap.cjs`, Low and High: the A-01 framing (camera 64, 63.2, the ring and the crossing) at dawn, day, dusk and night; the Emberhold and Veilwood Crownstones at the 4 moods; the live fight with the most units of both teams between 4:20 and 8:35 (found at 8:35, 16 units, camera 12, 40.2). It dumps the low-res final, normal (object id in alpha, unit bit) and edges passes. 0 page errors.
- My measures: `scripts/an.py` (colors, OKLab shares, near black, palette fit against A-01 cut to 48 colors, ground anisotropy, per object L, hot px and top colors), `an2.py` (ring and fight units), `an3.py` (grey pool px, pool px in flat 3 x 3 blocks, pine color share). Output: `an-low.json`, `an-high.json`.
- pixelcore `scripts/look.mjs` (checks.md section 2) on the low-res crossing frames with `--ref` A-01, each locked mood, C-01, B-05 (fight) and base-kilnreach-night (base), all cut to 427 x 240. The same rows on the baseline crossing frames for before and after.
- I looked at every shot with the Read tool: the title, the 4 hero frames, the 4 ring frames, the 8 base frames, the fight, and the 4 x and 5 x crops.

## Metric summary (Low, fog on, bars on, mean of 7 spots; dawn / day / dusk / night)

| Metric | Target | Baseline | Now |
| --- | --- | --- | --- |
| Colors in the low-res frame | at most 48 | 36.0 / 36.6 / 34.1 / 31.9 | 36.4 / 37.1 / 34.9 / 32.3 (pass) |
| Ground mean run | at most 3 px | 3.58 / 3.12 / 4.13 / 4.18 | 3.62 / 3.09 / 4.05 / 3.93 (fail) |
| Ground px in runs of 8 or more | at most 30% | 38.1 / 29.6 / 47.3 / 47.2 | 39.6 / 30.1 / 46.4 / 43.9 (fail) |
| Steps over 25 | day 12% | 12.5 / 20.1 / 8.5 / 7.5 | 12.3 / 19.8 / 8.4 / 7.8 |
| Isolated px | 2.5% (pixelcore lone-px 1%) | 4.17 / 4.80 / 3.16 / 2.58 | 4.04 / 4.83 / 3.10 / 2.54 (fail) |
| Near black, luma under 40 | night 55% | 52.3 / 28.3 / 71.7 / 71.7 | 52.8 / 28.4 / 71.4 / 71.7 |
| Mean OKLab L | night/dusk at most 0.75 | 0.331 / 0.434 / 0.289 / 0.278 | 0.331 / 0.431 / 0.289 / 0.279 (ratio 0.97) |
| Violet share | dusk near 53.8% (mood-3-dusk) | dusk 15.9 | dusk 15.9 |
| Green share | day near 62 to 73% | day 45.4 | day 45.8 |
| Pool rays with 3 or 4 shades | 80% | 30.4 / 43.8 / 45.5 / 43.8 | 32.3 / 33.6 / 46.2 / 41.1 (day worse) |
| Unit px sharing a ground color | under 20% | 10.3 / 9.7 / 20.4 / 27.4 | 6.6 / 8.4 / 10.1 / 12.8 (pass) |
| Unit lone px | under 3% | 3.8 / 7.7 / 2.6 / 2.1 | 2.4 / 6.0 / 1.6 / 2.6 (day fail) |
| Unit to ground contrast L | higher | 0.119 / 0.068 / 0.099 / 0.093 | 0.122 / 0.074 / 0.162 / 0.182 |
| Outline rule (bars on) / inside (bars off) | 100% | 78.6 / 63.9 / 79.6 / 62.8 | 78.8 / 64.1 / 79.6 / 62.8; inside 99.75 / 99.92 / 99.8 / 99.87 |
| Water px in flat runs of 8 or more | under 50% | 88.3 / 85.5 / 93.7 / 83.4 | 79.6 / 74.5 / 91.8 / 73.1 (fail) |
| Foam in straight runs | under 10% | 4.8 / 4.0 / 4.5 / 4.5 | 2.1 / 2.4 / 2.0 / 1.9 (pass) |
| Title colors, isolated, near black | | 40, 2.93%, 60.3% | 36, 2.83%, 59.6% |
| Title seam, longest straight shadow line | under 6 px | 30 px (GFX-light before) | 23 px Low and High (GFX-light reported 17) |

pixelcore `look.mjs`, crossing frame against A-01 (before -> after): flat share dawn 16.8 -> 8.5, day 9.8 -> 6.7, dusk 23.7 -> 24.4, night 5.6 -> 3.4% (band 5.3). Largest one-color region dawn 6.87 -> 9.18, day 4.14 -> 5.37, dusk 6.91 -> 10.60, night 1.50 -> 0.83% (band 2.5). Dead 8 x 8 blocks 8.2 -> 8.7, 4.3 -> 4.3, 17.4 -> 17.3, 14.6 -> 13.3% (A-01 0.8). Hue entropy dusk 2.71 and night 2.44 bits (band 2.9 to 4.15). True black 0.00% in every frame (A-01 0.92%).

## Findings

Severity: blocker (stops the 7 bar), major (a metric fails or a LOCKED rule is broken), minor. Owners: GFX-light, GFX-ground, GFX-units, GFX-perf, G2a, G2b, G2c, G5, G6, GI.

### 1. The Crown ring reads as a flat stone bridge (GFX-ground with G1 data and GFX-light; blocker)
- Measurement (ring object id 11, A-01 framing, High): 5,051 px, box 170 x 144 low-res px, fill 20.6% of the box. 45 to 55% of ring px are inside a flat 3 x 3 block of one color (dawn 47.1, day 44.9, dusk 46.4, night 54.6). 18 to 29 colors. Cream px 42 (night) to 157 (dawn). Magenta px (OKLab a over 0.06, b under 0) on the ring: 14 to 97 at dawn, day and dusk, 132 at night (Low and High). Ring L minus ground L: day 0.144, dusk 0.141, night 0.087 (R1 target 0.1 or more at dusk: pass; night fails).
- Look (`crop-ring-dusk-high-x4.png`, `cmp-A01-vs-ring-dusk.png`): 5 long box segments with one top tone and one side tone each, laid across the river like a bridge. A 1 px pink line at each joint. No stone blocks, no crack strips. A-01: an upright ring of many small lit stone blocks, a bright inner face and dark outer face, about 60 blocks visible.
- Under the ring: a filled green disc with a grey rim on the bank. In the water: a long dark straight band (the ring's shadow) and two square dark patches with straight edges.
- R1 finding 4 is only partly fixed (cream cracks and L pass; the shape does not).
- Fix: model the ring as many small blocks (about 2 x 3 low-res px each) on a torus, with per-block value steps from the stone ramp (pixelcore surfaces.md material marks), cream crack strips 2 px wide with a violet edge. Remove the magenta joint px: the joint must be the stone ink, not the emissive edge. Check: ring px in flat 3 x 3 blocks under 15%, magenta px 0 at every mood, at least 40 distinct block faces.

### 2. Dusk and night are one look, and neither matches its mood (GFX-light, lead decision; blocker)
- Measurement: night/dusk mean L 0.279/0.289 = 0.97 (look.mjs mean, R1 0.82, target at most 0.75). A-01 framing: 0.263/0.283 = 0.93. Near black dusk 71.4% and night 71.7%. Dusk violet 15.9% against mood-3-dusk 53.8%; warm 16.3% against 16.6%. pixelcore against mood-4-night: "OFF (washed)", dark share 19.2% against 77.2%, mid plane 19.5% against 9.5%, saturation p50 0.588 against 0.808. Against mood-3-dusk: dead 8 x 8 blocks 17.3% against 1.4%, hue entropy 2.71 against 3.64 bits.
- The night lift (GFX-light fix) moved night toward dusk. Dusk was not changed, and the dusk violet was reverted (GFX-ground build, grain rule). So the day cycle has 3 looks, not 4.
- Fix: the lead decision on the night look that GFX-light asked for. Then make dusk violet (sky and shadow tint toward `#3c2a5a`, amber rims) and keep night at most 0.75 of dusk L. Check `look.mjs`: dusk violet 30% or more, night/dusk L at most 0.75.

### 3. Lamp pools are separate filled discs with a green rim (GFX-light with G1 lamp spacing; major)
- Measurement: pool rays with 3 or 4 shades 32.3 / 33.6 / 46.2 / 41.1% (target 80); rays with 5 or more shades 56.9 / 43.4 / 43.7 / 45.0%. Day got worse (43.8 -> 33.6%) after the GFX-ground pattern. Lamps in the A-01 framing: 12 to 22 (R1 target 12: pass).
- Better than R1: warm lit ground px in flat 3 x 3 blocks 43 to 49% (R1) -> 5.1% (day), 9.3% (dusk), 14.3% (night) at the crossing, 16.3% in the fight.
- Look (title, `crop-ring-dusk-high-x4.png`, `crop-fight-live-high-x5.png`): each lamp is an orange disc of about 20 low-res px with a dithered edge and a green or grey ring round it. The discs do not merge, so the lane reads as a row of coins, not a lit road. LOCKED "Avoid": flat painted puddles; rejected refs: "a target of rings".
- Grey rims: 680 px of `#5d605c` (no hue) on the ground in the fight frame (1.3% of ground), the grey outer step round unit lights. R1 finding 5 asked to drop the grey step.
- Fix: the light lifts the ground's own ramp 1 to 2 steps; no green or grey outer step; overlapping lamps along the road merge into one lit band. Check: pool rays 3 or 4 shades 80%, grey lit ground px 0.

### 4. The Emberhold base is one orange field at every mood (G1 base lights, G2c Hearthstone, GFX-light; major)
- Measurement (camera on the Crownstone at 14, 114, High): ground warm 86.1 / 92.5 / 80.8 / 87.5% (dawn / day / dusk / night; R1 night 81%, target under 40% at night). Ground L day 0.575, night 0.420: night is 0.73 of day, but dusk/night L 0.430/0.420. Hearthstone (id 140) px at L over 0.85: day 45.6% (R1 46.7%, target under 15%), night 12.6%. Spires 34.4% and 27.9% by day (R1 34.7% and 35.6%). Pool px in flat 3 x 3 blocks at night 41.0%. pixelcore against base-kilnreach-night: "OFF (washed)", dark plane 20.8% against 54.8%, largest one-color region 14.35% (band 2.5), hue entropy 2.13 against 3.74 bits. Palette fit to A-01: 23.9% (day) to 59.5% (night).
- Look (`cap/base-ember-day-high-1280x720.png`, `crop-base-ember-day-high-x5.png`): a cream cone in a cage on a flat cream disc. Spires are cream pillars. The whole plaza is orange with vertical brown streaks.
- Not changed since R1 finding 12. Fix as R1: at most the Hearthstone pool and one pool per fire bowl, radius at most 3 tiles; a light lifts at most 2 steps; the shard on the amber ramp with cream only in a 1 to 2 px core.

### 5. Ground grain reads as vertical streaks (GFX-ground; major)
- Measurement: on terrain px, the share of horizontal neighbour pairs with a color change against vertical pairs. A-01 (427 x 240): 0.594 / 0.605 = 0.98 (no direction). Ours: crossing 1.27 (dawn) to 1.73 (day), Emberhold base 1.36 to 1.63, fight 1.85 to 1.90, fogged Veilwood base 3.2. Ground mean run 3.09 to 4.05 px (limit 3) and 30.1 to 46.4% of ground px in runs of 8 or more (limit 30).
- Look (day crossing, both bases, the title): the 8-texel blades of the new ground pattern (GFX-ground change 2) stack into vertical stripes. By day they read as rain or scratches on the grass; on the base paving they read as wood planks.
- Fix: blades shorter than 4 texels with a random tilt, or a clumped tuft mark (pixelcore surfaces.md 6 `patternOf` with a cell of 2 to 3 px). Check: ground anisotropy 0.85 to 1.15, ground mean run at most 3 px at every mood.

### 6. Pines are flat at dusk and night (GFX-ground with GFX-light; major)
- Measurement (pine object id 27, A-01 framing): the top color holds 32.1% (dawn), 30.7% (day), 70.6% (dusk) and 83.1% (night) of pine px; night pines have 2 colors, dusk 6. In the fight frame 79.7%; at the base 80.8% with 3 colors.
- The canopy noise was removed (GFX-ground fix). At dim light the tier bands fall to one navy (`#151c33`). The forest is then a flat navy mass, a large share of the 17.3% (dusk) and 13.3% (night) dead 8 x 8 blocks. A-01 dusk pines keep 3 to 4 teal-green tones and a lit rim.
- Fix: at dusk and night the tier bands map to 3 steps of a navy-green ramp, with a rim step on the moon side (pixelcore light.md actor light, used on props). Check: pine top color under 50% at every mood, at least 3 colors.

### 7. Flat water and square deep patches (GFX-ground; major)
- Measurement: water px in flat runs of 8 or more 79.6 / 74.5 / 91.8 / 73.1% (Low), 77.8 / 71.4 / 89.2 / 70.9% (High). Largest one-color region in the crossing frame grew: dawn 6.87 -> 9.18%, day 4.14 -> 5.37%, dusk 6.91 -> 10.60% (band 2.5); it is water (`#1f3a5a` 218 x 141 px box at dusk, `#2f6a8a` at dawn). Water tones dusk crossing 7, night 5.
- Look: square dark patches with straight edges in the pool near the ring (open in GFX-ground), and the long straight dark band of the ring shadow. Better than R1: foam in straight runs 1.9 to 2.4% (R1 31 to 56%), smooth bank.
- Fix: depth bands by distance to the bank (3 bands), ripple marks on Low too (the cost is in the dashes, not the reflection march), a shadow that follows the ring blocks. Check: water flat8 under 50%, largest one-color region under 2.5%.

### 8. Units are small and some creeps lose their model in the fight (G2b, GFX-units; major)
- Measurement (live fight, High): 17 unit objects. Heroes 21 and 22 px (LOCKED 20 to 24: pass). Creeps and monsters 10 to 19 px; 5 of 15 under 12 px (10, 11, 11, 11, 11). Colors per unit: 6 of 17 have 5 or fewer (3, 5, 5, 5, 6 at Low; one Kilnguard-sized unit has 3). R1 target: every creep at least 6 colors. `look.mjs` unit box median 11.7 to 14 px.
- Unit lone px by day 5.98% with bars, 3.45% with bars off (limit 3).
- Better: unit px sharing ground colors 6.6 to 12.8% (R1 34 to 64%), contrast L 0.162 and 0.182 at dusk and night.
- Fix: G2b signature clusters of at least 4 px at game scale and the 12 px floor for casters; GFX-units extends the ground color swap to the full-frame box (dense fights get none now). Check: every creep 6 colors or more and 12 px or more in the fight frame.

### 9. The player mark is a selection ring (G5, lead decision; minor)
- Measurement: G5 `mark.e2e` gives the faction ring 75 px (day) and 68 px (night) plus an ink ring. In the dawn and dusk hero frames it reads as a black ellipse round the hero.
- LOCKED `brannoc-ingame`: "no selection ring"; `oriel-ingame` was rejected as "a selection ring". The mark fixes a CR-game finding but breaks this style rule.
- Fix (proposal): a stepped pool of the faction light under the player's hero (LOCKED "each faction carries its own colored light") and the self-color bar, with no ink ring. Lead decision.

### 10. Dark fog of war and bars in the fog (GI; minor)
- Measurement: pixelcore value structure at the crossing puts 33 to 38% dark px in the middle-right region against 0 to 3% in A-01, C-01 and the moods; that region is fog of war. The fogged Veilwood base frame is 99.6% near black with 8 to 13 colors, and 4 enemy health bars float over it (`cap/base-veil-day-high-1280x720.png`).
- Fix: GI keeps world bars of units and structures that are not seen out of the fog; fog of war keeps 2 to 3 value steps of the ground (pixelcore "far band keeps its darks").

### 11. Shadow seam on the title (GFX-light; minor)
- Measurement: `look.mjs` title seam, longest straight 1 px shadow line 23 px at Low and High, thin px 0.71% (Low) and 0.84% (High). GFX-light reported 17 px after its build; target under 6 px.
- Fix: find the 23 px line (probably a later GFX-ground or GFX-units change moved a pine or prop); the pine shadow edge needs a 2 px step or a jitter.

## What passed or got better
- Colors 32 to 37 a frame at every mood and quality (at most 48). R1 had 49 to 68.
- Units against ground: shared ground colors 6.6 to 12.8% (R1 34 to 64%); outline rule inside the unit 99.75 to 99.92% with bars off.
- River: foam in straight runs 1.9 to 2.4% (R1 31 to 56%); the bank is smooth, not a stair.
- Lamp pools are less flat: 5 to 17% of lit lane px in flat 3 x 3 blocks (R1 43 to 49%).
- Day frame: the scene reads (pines, bridge, units, lamps). Lamps in the A-01 framing 12 to 22 (R1: 1).
- Ring: L over ground by 0.14 at day and dusk; 101 to 157 cream px (R1: 0 at dusk).
- Title UI (panel, letters, cursor, sigil) as in R1.

## Owners and severity
| # | Finding | Owner | Severity |
| --- | --- | --- | --- |
| 1 | Crown ring is a flat bridge, magenta joints | GFX-ground (G1 data, GFX-light) | blocker |
| 2 | Dusk and night one look, dusk not violet | GFX-light (lead decision) | blocker |
| 3 | Disc pools with green and grey rims | GFX-light (G1 lamp spacing) | major |
| 4 | Emberhold base one orange field | G1, G2c, GFX-light | major |
| 5 | Vertical ground streaks | GFX-ground | major |
| 6 | Flat pines at dusk and night | GFX-ground, GFX-light | major |
| 7 | Flat water, square deep patches | GFX-ground | major |
| 8 | Small creeps, few colors in the fight | G2b, GFX-units | major |
| 9 | Player mark is a selection ring | G5 (lead decision) | minor |
| 10 | Dark fog, bars in fog | GI | minor |
| 11 | 23 px shadow seam on the title | GFX-light | minor |

GFX-perf, G2a, G2c (models in the viewer), G6 and GI: no new style finding beyond the rows above. G6 effects in the live fight show as cyan and white sparks; I did not measure them against the FX strips this round.

## Not checked, and why
- Real GPU and phones: all frames are SwiftShader at 1280 x 720. No 390 x 844 match frame.
- Motion, boil and shimmer: not run (GFX-light `shimmer.e2e` covers it).
- FX strips, hero and unit models in the viewer, HUD at other layouts: not re-measured; see R1.
- The Veilwood base by eye: it is under fog of war in this match, so only the fog was judged.
- Other R2 agents can have changed the tree while I measured. The baseline is `log/shots/R2/baseline/`.

## Files
- Report: `games/hollow-crown/log/critic/R2-CR-style.md`.
- Shots and data: `games/hollow-crown/log/critic/shots/R2/style/` (`cap/` 26 screenshots, `low/` and `high/` look.mjs frames, `cmp-A01-vs-ring-dusk.png`, `cmp-A01-vs-ring-night.png`, 5 crops, JSON). No file is over 1.5 MB. Raw pass dumps were kept out of the repo.
- Scripts: `scripts/cap.cjs`, `scripts/an.py`, `scripts/an2.py`, `scripts/an3.py`.
