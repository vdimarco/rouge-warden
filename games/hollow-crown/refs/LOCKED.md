# Locked style

Role: art director and critic. Date: 2026-12-06.
These references stand in for the user's missing concept video and `PIXELGAME.jpg`. Builders match them. Critics score against them. A new reference is made with nano-banana/edit using a locked file as an input image.

## Decision

**Winner: direction A (warm dusk fantasy), merged with two parts from B and one from C.**

- **A is the master look**: camera, pixel size, outline weight, ground and stone materials, warm amber lamps against cool teal-blue shadow. `A-01-battlefield` is the style anchor for all later work.
- **From B, the light pools**: at unit scale, each faction carries its own colored light. Amber pools on the Emberhold side meet teal pools on the Veilwood side, and both colors mix on the stone where they overlap (`B-05-creep-clash`). B also gives the Crown ring its faint inner glow and violet crack light.
- **From C, the Day mood only**: C's palette is the bright midday of the same world: saturated grass, warm cream stone, hard dark sun shadows, and units that read clearly in the lane (`C-01-battlefield`). C's smooth, vector-like rendering is not locked. Day uses A's pixel treatment with C's colors and shadows.

## Scores (1 to 10)

| Metric | A warm dusk | B moonlit | C storybook |
| --- | --- | --- | --- |
| Pixel-art fidelity (crisp clusters, no blur) | 8 | 7 (glow halos, white sticker outlines in 04) | 6 (smooth and vector-like in 02 and 05) |
| Readability of units and lanes | 7 (lane is dark, but lamps frame it) | 6 (everything navy, lane has low contrast) | 9 |
| Lighting richness | 8 | 9 | 5 (flat sun, few pools) |
| Real-time reproducibility (low-res 3D, toon, outlines) | 9 | 7 (needs bloom, mist and halo passes) | 8 |
| Consistency across the set | 7 (crown icons, floating dioramas in 04 and 06) | 8 | 6 (03 is a different world, 06 is a diorama) |
| Fit to the bible | 8 | 7 (night only; bible has a day cycle and a warm tone) | 7 |
| Originality | 7 (stamped crown icons) | 8 | 7 (generic fantasy RTS look) |
| **Total / 70** | **54** | **52** | **48** |

## Locked files (`refs/locked/style/`)

| File | From | What it locks |
| --- | --- | --- |
| `A-01-battlefield.webp` | concept A 01 | **Anchor.** Camera, pixel size, outlines, materials, the dusk-to-night palette, lamp pools on the lane, the brick lighthouse Watch and the tree Watch with its teal pod. |
| `lock-A01-lane-units.webp` | nano-banana/edit of A 01 (raw `refs/_raw/lock/lockA01b-0.png`) | Unit scale on the lane (creep squad against lamp posts and the tower), small dark contact shadows under units, a faint violet pool under the Crown ring. The ring stays hollow. |
| `B-05-creep-clash.webp` | concept B 05 | Faction light pools at unit scale: amber meets teal on stone, projectile light, creep silhouettes. |
| `C-01-battlefield.webp` | concept C 01 | Day mood: colors, hard sun shadows, lane readability. Use for colors and shadows only, not for rendering style. |

Rejected merge attempts (raw only, not kept): `lockA01-0/1` (the ring became a filled soft disk of bloom), `lockA01b-1` (a flat pasted violet ellipse).

Not locked but good inputs for later edits (fix the noted errors first): `A/02-base` (Kilnreach), `B/02-base` (Mossvault), `B/03-jungle-camp` (Cairnback), `B/04-hero-lineup` (best hero designs; remove the white sticker outlines), `B/06-boss-lair` (Cindermaw, correct ring shard).

## Style rules

### Camera
- Orthographic. Pitch **50 degrees** down from horizontal. Fixed yaw **0** (camera looks north). The middle lane runs from bottom-left (Emberhold) to top-right (Veilwood), as in the anchor.
- The camera never rotates in play. Position snaps to whole low-res pixels, with a sub-pixel shift for smooth panning (research/rendering.md).
- Default view about 30 tiles wide. Cinematic orbit only on title and victory screens.

### Pixel size
- Low-res buffer about 427 x 240 at 1280 x 720 (integer scale 3). One tile (1 m) is about **14 low-res pixels** wide on the ground.
- **Hero: 20 to 24 low-res pixels tall and 12 to 14 wide**, about 1.3 times true scale, for readability. A hero is about 1/10 of the screen height.
- Creeps: 12 to 15 pixels tall. Siege creeps and camp monsters: 18 to 26. Watches (towers): 55 to 70. Crownstone building: about 90. Cindermaw: about 60 long.
- A lamp post is about as tall as a creep (see `lock-A01-lane-units`).
- No sub-pixel detail. A face is 2 to 4 pixels. Identify a unit by silhouette, its one signature color and its own light, not by small details.

### Outlines
- **Outer outline: 1 low-res pixel**, on the near side of a silhouette only (depth, normal and object-id edges).
- Color: the material's darkest ramp color, multiplied toward ink `#0b0e24`. Never pure black. Never white or a light color (B's white sticker outline is banned).
- Units (heroes, creeps, monsters) get a full dark outline on every edge, so they read against any ground. Terrain gets outlines only at height steps and object edges. Grass and ground texture get none.
- Inner lines: 1 pixel, only at creases with a normal change above about 40 degrees.
- **Rim light**: a 1-pixel light edge on convex top and side edges facing the key light or a nearby point light, in that light's color. Never a fresnel glow.

### Shading
- **3 bands** for the key light (shadow, mid, lit), plus a **4th highlight band** only on metal, glass, crystal and water.
- Shadow bands shift cool (toward `#34406e` by day, `#0b0e24` at night). Lit bands shift warm. Hue moves between bands; it is never just darker or lighter.
- Cast shadows land on a band edge, hard, with at most a 1-pixel dither. Units get a small dark oval contact shadow under the feet.
- Ambient: sky above, ground bounce below, also banded.

### Light
- Point lights fall off in **3 to 4 stepped rings** of pixels (the pools in `A-01` and `B-05`). No smooth gradient, no bloom haze.
- Glow: an emissive pixel may add at most a 1 to 2 pixel stepped halo in its own color. Hard-edged steps, never a blur.
- Every glowing thing casts a pool on the ground: lamps, braziers, crystals, fungus, Crownstones, the Crown ring, lava, spells and projectiles.
- Faction rule: the Emberhold is amber light (`#ffb347`, `#ffd27a`), the Veilwood is teal and violet light (`#5ff2e0`, `#b07aff`). Where they meet, the pools overlap and mix.
- The Crown ring stays hollow. Its glow is thin cracks (cream `#fff0c0` core, violet `#b07aff` edge) and a faint violet pool beneath. It is never a filled disk of light.
- Night carries most of the mood: low moon (`#9fb8ff`, 0.35), and point lights do the work. Day: warm sun, hard dark sun shadows, C's colors. Dawn and dusk follow BIBLE section 9.
- Water: banded depth colors, a 1 to 2 pixel foam line at the shore, specular glints that move in steps.

### Palette
Use BIBLE section 10, including the shared ramps added there from the locked images. The core hex list:
- Ink and night ground: `#0b0e24` `#0d182c` `#111930` `#192737` `#232e43` `#284157`
- Stone and ruins: `#352f41` `#48464c` `#5d605c` `#979779` `#bdb6a8`
- Lane paving at night: `#151c33` `#241c34` `#352f41`
- Moss and pine: `#21372c` `#2d5837` `#406d48` `#4f8a48` (G6: was `#20342a`, lifted 2 luma so the step to `#2d5837` stays under 25)
- Day grass (from C): `#2d5837` `#406d48` `#86b641` `#9cca43` `#d4e17d`
- River: `#1f3a5a` `#2f6a8a` `#3d818c` `#5fa8c0` `#a8e0e8` foam `#e8fbff`
- Emberhold: brick `#5a2e22` `#9c4a2f` `#c8703f`, terracotta `#e8a15a`, banner red `#7a1f24`, light `#ffb347` `#ffd27a` `#fff1c9`
- Veilwood: bark `#3a2a20` `#6a4a30`, violet `#3c2a5a` `#6a4a9a` `#b07aff`, teal `#5ff2e0` `#c8fff4`
- Lava: `#a8301a` `#ff6a1f` `#ffb02e` `#fff1c9`
- Crown ring light: `#fff0c0` `#b07aff`, moon `#9fb8ff`

### Avoid
- Blur, bloom haze, depth of field, soft painterly brush strokes, smooth gradients on surfaces.
- White or light sticker outlines around units (B-04).
- Smooth vector-like shading with no visible pixel clusters (C-02, C-05).
- Floating island dioramas with cut edges. The world is continuous terrain. A cut edge is allowed only at the map border, hidden under fog.
- Stamped crown icons on banners, tiles and shields. Use the brass ring sigil (a broken circle) instead.
- An intact royal crown anywhere. The Crown is a broken glass-and-stone ring, and Cindermaw carries a curved shard of it.
- Flat painted color puddles on the ground pretending to be light. Light pools must follow the light's falloff steps and the ground's shading.
- Any name, symbol, building or hero shape from an existing game.
- More than 48 colors in one scene's palette (BIBLE section 10).

## How to check a frame against this file
1. Take a screenshot of the game at 1280 x 720, default zoom, and look at it next to `A-01-battlefield` at the same size.
2. Check that the hero is 20 to 24 low-res pixels tall (screen height divided by 3).
3. Check that every unit has a dark 1-pixel outline and no light halo.
4. Count the shading bands on a lit rock or wall: 3 (4 on metal, glass, crystal and water).
5. Check that every light makes a stepped pool of at least 3 rings on the ground.
6. With the palette debug view on, check that the color count is 48 or fewer.

## heroes-1

Role: consistency critic (heroes-1). Date: 2026-12-06. Checked against `refs/locked/style/`, the rules above and BIBLE 4.1 to 4.3. Only Brannoc passed. Regenerated with nano-banana/edit (locked style images plus the group's best image as inputs), 3 tries per failing image. Raw files and the script are in `refs/_raw/heroes-1-critic/` (ignored).

| File (`refs/locked/heroes-1/`) | Raw | What it locks |
| --- | --- | --- |
| `brannoc-sheet.webp` | `brannoc-sheet-c2-0` | Brannoc turnaround (front, three-quarter, side, back): dark navy 1-pixel outline, iron coal shovel in every view, banded terracotta kiln with a glowing mouth on the back, a glow dot on the chimney and square pixel smoke. Crisp clusters, 3 bands. |
| `brannoc-ingame.webp` | `brannoc-ingame-c3-1` | Brannoc at game scale on the locked lane (about 1/10 of frame height), dark outline, no selection ring. The kiln pool is lit paving, not a ring. Caveat: the pool is too saturated, has no visible steps and hides the violet Crown-ring pool. Builders follow the light rules above for the pool, not this image. |

Not locked (failed after 3 tries; builders use BIBLE 4.2 and 4.3 and the notes in `refs/heroes-1/NOTES.md`):
- `sela-sheet`: the weapon still reads as a bow (or a rifle in some views), and the candle and lantern keep soft glow halos.
- `oriel-sheet`: goggles stay on the eyes in full turnarounds. `oriel-sheet-c3-1` (raw) has the right goggles, stoop and hard-pixel bead, but shows one pose four times, with no back view. Use it as a design note only.
- `sela-ingame`: she always holds two lanterns. `sela-ingame-c2-0` (raw) has the best light pool of the set (lit stones, ragged edge); use it as a pool example only.
- `oriel-ingame`: the pool came back as a selection ring, a target of rings or a flat cream disc.

## heroes-2

Critic: strict consistency critic for heroes-2, 2026-12-06. Checked against `refs/locked/style/` and BIBLE 4.4 to 4.6. Files in `refs/locked/heroes-2/`.

| File | What it locks | Note |
| --- | --- | --- |
| `mirrow-turnaround.webp` | Mirrow design: hood, folded moth-wing cloak, eye-spots, sickle claws | Antennae to 3 to 4 px in game. |
| `mirrow-poses.webp` | Mirrow key poses, open wings with both eye-spots, dust ring | |
| `mirrow-ingame.webp` | Mirrow at lane scale | |
| `mirrow-closeup.webp` | Mirrow at the B-05 zoom, teal against amber pools | |
| `gorrum-turnaround.webp` | Gorrum knuckle-walk: front, three-quarter, side. One head, one moss cap that runs down the back as one mantle, bare bark shoulders | Regenerated (3 tries). No back view; take back detail from the upright sheet. |
| `gorrum-turnaround-upright.webp` | Gorrum back view and the Elder Rising stance | Its shoulder moss clumps are not part of the design: use the moss of `gorrum-turnaround`. |
| `gorrum-ingame.webp` | Gorrum at lane scale, side view on all fours, stepped teal pool | Regenerated (try 1). |
| `gorrum-closeup.webp` | Gorrum at the B-05 zoom | |
| `wren-ingame.webp` | Wren at lane scale (about 1.7 creeps tall) | Regenerated (try 1); the old one was about 3 creeps tall. |
| `wren-closeup.webp` | Wren at the B-05 zoom, robe, staff, three shards | Best Wren reference. |

Not locked (failed after 3 tries): `heroes-2/gorrum-poses.webp` (three moss bushes read as three heads, boxes in the background), `heroes-2/wren-turnaround.webp` (feet show, five shard dots, straight robe instead of a bell), `heroes-2/wren-poses.webp` (feet show). Builders may use them for motion and timing only. For Wren's look follow BIBLE 4.6 and `wren-closeup`: bell robe to the floor, no feet, three shards, two-prong staff with an empty gap.
Rule kept for all in-game views: the light pool must be a filled stepped pool; the engine draws it, not the ring outlines in these pictures.

## units

Role: consistency critic (units). Date: 2026-12-06. Checked all 17 images in `refs/units/` against `refs/locked/style/`, the rules above and BIBLE 5 and 6. 8 passed as made. 9 failed; each was regenerated with nano-banana/edit (the failing image, locked style images and the group's best passing image as inputs), up to 3 tries. 5 of those then passed. Raw files and scripts (`gen.py`, `r2.py`, `r3.py`, `r3b.py`) are in `refs/_raw/units-critic/` (ignored).

| File (`refs/locked/units/`) | Source | What it locks |
| --- | --- | --- |
| `sparkslinger-sheet.webp` | `refs/units/` | Emberhold ranged creep: scarf, cord sling, ember pouch, small hard ember. |
| `bellows-ram-sheet.webp` | `refs/units/` | Emberhold siege: round clay kiln on four legs, fire mouth, square pixel smoke, hooded stoker behind. View 2 shows the coal shot. |
| `barkling-sheet.webp` | `refs/units/` | Veilwood melee: mossy stump, bark shield, teal sap cracks. Best sheet for crispness and outline. |
| `geode-beetle-sheet.webp` | `refs/units/` | Veilwood siege: dark beetle with a teal crystal geode, 4 bands on the crystal. |
| `thornback-sheet.webp` | `refs/units/` | Small camp: spiny boar, amber quill tips. |
| `cairnback-sheet.webp` | `refs/units/` | Large camp: mossy stone troll with a stacked cairn, two Pebblings with teal eyes. |
| `lampmoth-sheet.webp` | raw `lampmoth-sheet-c2-1` | Medium camp: fuzzy grey moth, cream wing spots, banded amber belly, dark outline, no glow haze. |
| `mirefin-sheet.webp` | raw `mirefin-sheet-c1-0` | River guardian: true front, three-quarter, side and back views; silver eel, hard lantern with a stepped halo. The lantern hangs from the mouth; the BIBLE lure from the head is also fine. |
| `emberhold-wave-ingame.webp` | `refs/units/` | Emberhold wave at game scale on the locked lane. |
| `veilwood-wave-ingame.webp` | raw `veilwood-wave-ingame-c1-0` | Veilwood wave at game scale by the Crown ring, with the soft teal haze removed; only a small pool under the beetle. |
| `thornback-ingame.webp` | `refs/units/` | Thornback pack at game scale (the campfire is optional decor). |
| `lampmoth-ingame.webp` | raw `lampmoth-ingame-c2-1` | Lampmoth pair at game scale with small dim pools, no painted discs. |
| `cairnback-ingame.webp` | raw `cairnback-ingame-c3-1` | Cairnback camp at the right scale (about 2 creeps tall). Caveat: the troll is lit too pale for night; the engine lights it with the scene lights. |

Not locked (failed after 3 tries; builders use BIBLE 5 and 6.2 and these notes):
- `kilnguard-sheet`: the shield emblem keeps reading as a face (two dots over a ring). Body, lantern helmet and fists are right. Draw the emblem as a plain broken ring.
- `sporecaster-sheet`: the original uses neon magenta spots and soft glowing orbs. Retries fixed the colour (muted lilac, `c2-0`/`c3-0` raw) but added yellow bracket halos around the spore and a cute cream face. Use lilac `#c8b0ff` spots, `#b07aff` spores, a shadowed face.
- `cindermaw-sheet`: the shard stays in two pieces (or becomes a full loop) in the side views. The single crescent shard in `refs/units/cindermaw-ingame.webp` is the right design.
- `cindermaw-ingame`: the boss is about 4 hero-heights long, larger than the BIBLE (about 60 px long against a 22 px hero). Retries would not shrink it; enlarged heroes came out with light outlines or duplicated. Use it for the boss design and lair mood only, not scale.

## structures

Role: strict consistency critic (structures). Date: 2026-12-06. Checked all 17 images in `refs/structures/` against `refs/locked/style/`, the rules above and BIBLE 3 and 7. 9 passed as made. 8 failed; each was regenerated with nano-banana/edit (A-01, the group's best image `emb-heart` for its stepped pool, a crisp crystal sheet and the failing image as inputs), up to 3 tries. 3 then passed. Raw files and the script (`gen.py`) are in `refs/_raw/structures-critic/` (ignored).

| File (`refs/locked/structures/`) | Source | What it locks |
| --- | --- | --- |
| `emb-towers.webp` | `refs/structures/` | Emberhold Watch (slate cone roof, as A-01), Keep (two brass bands, brass dome), Spire (pale brick, brass dome, window strips). Banner arm with the broken-ring sigil. |
| `emb-gate.webp` | `refs/structures/` | Kiln-house Gate: brick arch with kiln glow, round chimney, square smoke, bellows wheel. The props to its left are spare base props. Caveat: it faces the camera; build the arch through the building along the lane (BIBLE 7.1). |
| `emb-heart.webp` | `refs/structures/` | Hearthstone: amber shard in an open brass cage on a brick plinth, three fire bowls, 4-step filled amber pool. **Best pool in the set.** |
| `emb-heart-stages.webp` | `refs/structures/` | Hearthstone at 100%, 66%, 33%, dead. The engine dims the pool per stage. |
| `emb-fountain.webp` | `refs/structures/` | Hearth Pool: round basin, teal water, four brass fire bowls, square steam. Caveat: small in frame and the bowls cast no pools; the engine adds them. |
| `emb-shop.webp` | raw `emb-shop-t1-0` | Tinker's Wagon with the goggled tinker and counter; the dashed target rings are gone, filled stepped lantern pools. |
| `vei-shop.webp` | `refs/structures/` | Seedtrader's Stump with jar shelves and teal fungus, beetle shopkeeper in a violet scarf. |
| `vei-fountain.webp` | raw `vei-fountain-t1-0` | Dew Basin: leaf-shaped pool with a stone vein line, three dark roots, teal lilies, filled stepped teal pool. Caveats: the drips are drawn as dashed lines (engine: square drops); the pool has more than 4 steps (engine: 3 to 4). |
| `props-trees.webp` | `refs/structures/` | Pine, wind-bent tree, grey ash with orange ferns, dead tree, violet mushroom tree, twisted Veilwood tree with a teal pod. |
| `props-rocks.webp` | raw `props-rocks-t1-0` | Boulder, mossy cluster, black glass rock, teal, violet and sky-glass crystals with small filled pools; no stray ring marks. |
| `props-ruins.webp` | `refs/structures/` | Broken arch, ivy wall, milestone, ruined kiln, collapsed stone bridge, plank bridge. |
| `props-bridges.webp` | `refs/structures/` | Old Causeway, Reedmarch plank road, Mossvault living root bridge. |

Not locked (failed after 3 tries; builders use BIBLE 7.1 and these notes):
- `vei-towers`: the original has soft halos round the pods and dark ring pools. Retries made the pods crisp but the pool always came back as a bright ring round a stone plinth, not a filled pool; one retry gave the Watch two pods. Use raw `vei-towers-t3-0` for the design only (Watch one pod, Keep two pods with teal veins, Spire a root-wrapped crystal obelisk).
- `vei-gate`: design is right (root arch, paved road through it, three violet seed pods, violet banner with a teal crescent), but the violet pool is a smooth gradient in every try. Use the original for the design; the engine draws a stepped pool.
- `vei-heart`: a soft teal haze round the crystal in every try, and the roots never lift it clear of the ground. Use the original for the shard, roots and mushrooms; raise the shard about one tile and draw only hard stepped halos.
- `vei-heart-stages`: haze in every try; retries also lost the stage order or the dead root cradle. Use the original for the order of damage (cracks, fallen piece, torn root cradle only).
- `props-lights`: every try draws the pools as hollow rings. Use the original for the six prop designs only (stone lamp post, tripod brazier, two banners, violet pod lantern on a root post, torch). The banners cast no light.
Rule for all structures: the model cannot draw a hard-edged filled pool or a halo-free crystal on a dark Veilwood scene. The engine's light rules above win over every picture here.

## places

Role: strict consistency critic (places). Date: 2026-12-06. Checked all 21 files in `refs/places/` against `refs/locked/style/`, the rules above and BIBLE 7 to 9. 11 passed as made. 10 failed. Each failing image got one nano-banana/edit round (inputs: A-01, the failing image, the group's best image `river-bridge-causeway`, plus C-01 for day or B-05 for night). Then the fal account ran out of balance ("Exhausted balance"), so tries 2 and 3 were not possible. For three images the fault was a colour or light-step fault, so I fixed it in PIL instead (hue shift or flat 4-step posterize inside the light area only). Raw files and scripts (`run.mjs`, `pil.py`, `pil2.py`) are in `refs/_raw/places-critic/` (ignored).

| File (`refs/locked/places/`) | Source | What it locks |
| --- | --- | --- |
| `lane-crownscar-dusk.webp` | `refs/places/` | Middle lane at dusk: cracked black glass road, violet cracks, shards, river crossing. Caveat: shard glows have small soft halos; the engine draws 1 to 2 px stepped halos. |
| `lane-reedmarch-night.webp` | `refs/places/` | Plank road on posts over bog, reeds, flat banded mist, fireflies, lanterns. |
| `river-bridge-causeway.webp` | `refs/places/` | Best place image (closest to A-01): bridge with collapsed span, stepping-stone ford, lamp posts. |
| `jungle-kilnmoor-day.webp` | `refs/places/` | Ivy brick bottle kilns, broken walls, dry well, day light. Caveat: paths too tight (engine uses 3 to 5 tiles). |
| `base-mossvault-night.webp` | `refs/places/` | Veilwood base: trunk ring, sunken moss floor, violet lantern pods, teal fungus, Bloomstone in roots. |
| `secret-hollow-stair.webp` | `refs/places/` | Hidden path to a cut stair into the lava crater. Camera a bit closer than A-01. |
| `mood-1-dawn.webp` `mood-2-day.webp` `mood-3-dusk.webp` `mood-4-night.webp` `mood-sheet.webp` | `refs/places/` | The A-01 shot in four moods, same layout for pixel-to-pixel checks. Caveat for night: the ring's inner face stays bright; in the engine it is dark with thin cracks. |
| `lane-causeway-day.webp` | raw `c1/lane-causeway-day-0` | Old Causeway by day: paved road on a cliff step, wind-bent trees, banner poles, hard sun shadows, no sun-shaft haze. Caveat: trees about 1.3 times A-01 size. |
| `jungle-ashfern-day.webp` | raw `c1/jungle-ashfern-day-0` | Ashfern Wood: grey ash trees, orange ferns, charcoal pit, burner's hut, dirt paths (no paved road). Caveat: trees too evenly spaced and a bit large. |
| `jungle-shardfen-night.webp` | raw `c1/jungle-shardfen-night-0` | Shardfen: irregular bog pools, moss islands, teal crystal clusters in the water with small stepped pools. Caveat: crystal light is weaker than BIBLE asks. |
| `base-kilnreach-night.webp` | raw `c1/base-kilnreach-night-0` | Kilnreach plaza with the Hearthstone as a raw amber shard in an open brass cage on a clay plinth (the old image showed a lantern dome). Caveat: smoke puffs are light grey; engine draws them as square banded pixels. |
| `jungle-glowcap-night.webp` | `refs/places/` + PIL hue shift | Glowcap Hollow with its ground pools turned violet and pink. Caveat: caps are still near neon; use `#6a4a9a` to `#b07aff`. |
| `river-silverrun-moonlit.webp` | `refs/places/` + PIL 4-step posterize | Silverrun: banded depth, foam line, moon glints as dashes, and the lantern pool now in flat hard steps. |
| `lair-cinder-hollow.webp` | `refs/places/` + PIL recolour | Cinder Hollow: black glass plates, lava rivulets, stairs, river at both ends; steam recoloured to muted banded grey. Caveat: steam puffs are still large and round. |

Not locked (failed; no fal balance for tries 2 and 3; builders use BIBLE 7 to 9 and these notes):
- `river-wellstone-ford-dawn`: bloom haze over the whole frame and light shore rims. The layout (round stone well-house in the ford, lantern post) is right; use it for layout only. Retry was refused by fal (no balance).
- `secret-moth-run`: lava drawn as a round cauldron or pit, neon or striped mushrooms, soft pools, no clear vine tunnel (original and both c1 candidates). Use BIBLE 8.5.
- `secret-reed-tunnel`: the lantern pool is a big flat orange disc (original and both c1 candidates) and the well-house is a small wishing well. Follow `river-wellstone-ford-dawn` for the well-house shape.

## ui-fx

Role: strict consistency critic (ui-fx). Date: 2026-12-06. Checked all 14 images in `refs/ui-fx/` against `refs/locked/style/`, the rules above and BIBLE 4 and 13. 8 passed as made. 6 failed. The fal account ran out of balance on the first regeneration call (403 "Exhausted balance"), so no image could be regenerated. One failure (`fx-mirrow-lampsnuffer`) was fixed by hand with PIL; the other 5 stay unlocked. Script and job file: `refs/_raw/ui-fx-critic/` (ignored).

| File (`refs/locked/ui-fx/`) | Source | What it locks |
| --- | --- | --- |
| `title.webp` | `refs/ui-fx/` | Title screen: the A-01 world untouched, "HOLLOW CROWN" in blocky cream pixel letters with a dark outline, broken brass ring sigil between the words, small riveted menu panel (PLAY, HOW TO PLAY, SETTINGS), "PRESS ANY KEY". Best image of the group. |
| `fx-brannoc-furnace-drop.webp` | `refs/ui-fx/` | Falling ember, hit spark, ring of burning ground, square smoke puffs. Engine adds a 1-frame ring flash. |
| `fx-sela-wickstorm.webp` | `refs/ui-fx/` | Bolts fan out into a 60 degree cone, short flame trails, hit spark. Engine shifts the bolts to candle gold `#ffd36b`. |
| `fx-oriel-prism-dome.webp` | `refs/ui-fx/` | Bead, ring, glass panes rise, faceted amber dome with dark leading, dome breaks into shards. Engine draws the panes see-through. |
| `fx-mirrow-lampsnuffer.webp` | `refs/ui-fx/fx-mirrow-lampsnuffer-v2.webp` (critic PIL fix) | Violet dive streak with a teal trail (replaces a drawn arrow sign), moth wings with teal eye spots, violet ring closing on the target's own pale teal light (was orange), violet and teal motes at the end (was grey smoke; motes taken from raw `a/fx-mirrow-r-1`). The moth frames repeat; the engine opens the wings over frames 2 to 4. |
| `fx-gorrum-elder-rising.webp` | `refs/ui-fx/` | Root ring round an empty centre, teal cracks, rising leaf column, motes. Engine grows the roots from frame 1. |
| `fx-wren-grand-chord.webp` | `refs/ui-fx/` | Flat ground ring in 50 degree perspective, orbiting cyan shards, violet band, shards fly out. Caveat: it shows one pulse. The engine plays it three times, 0.66 s apart, and adds a hard cream flash ring on the third (stun) pulse (BIBLE 4.6). |
| `fx-ember-bolt.webp` | `refs/ui-fx/` | Emberhold basic projectile: spark, coal with 3 stepped bands, ember trail, impact ring, smoke. |
| `fx-veil-bolt.webp` | `refs/ui-fx/` | Veilwood basic projectile: teal orb with stepped core and dark rim, mote trail, teal and violet impact ring, motes. |
| `fx-all.webp` | `refs/ui-fx/fx-all-v2.webp` | Contact sheet of the 8 FX strips above, rebuilt with the fixed Mirrow strip. |

Not locked (failed; no regeneration possible because the fal balance is exhausted):
- `hud`: layout is right (BIBLE 13), but the hero's light is a huge round orange gradient that spills over the river, the enemy pools are bright teal ring outlines, the numbers use a smooth font, and the ally and enemy portrait rows and rank pips are missing (raw `a/hud-0` has the portrait rows but a smooth disc pool). Use for layout only.
- `hero-select`: light sticker outlines on the kiln hero and Wren, pools drawn as bright ring outlines, Wren's staff is a trident. Use for screen layout only; heroes follow `refs/locked/heroes-1` and `heroes-2`.
- `victory-dusk`: right pixel treatment and layout, but the light column ends in a soft bloom blob (banned haze), and the stats text is garbled. A PIL posterize of the column turned the nearby stones orange and was dropped. Use for layout; the engine draws a stepped column.
- `victory-day`: C's smooth vector rendering (not locked) and flame banners. Use for the day colors only. Next try: edit `refs/places/mood-2-day.webp` (A-01 in day, pixel style kept) with `victory-dusk` for the overlay; the job is in `refs/_raw/ui-fx-critic/r1.json`.
- Unlocked `fx-mirrow-lampsnuffer.webp` and `fx-all.webp` (originals) are replaced by their v2 files above.
