# Hairline: Dead Cells targets (look and feel)

Merged from `research/deadcells-look.md` (look) and `research/deadcells-gameplay.md` (feel), with `research/physics-animation.md` for controller numbers. Conflicts are resolved here.

Tags: **[V]** seen in a search result or code (source named). **[U]** unverified (memory or community lore). **[H]** Hairline's own value, tuned by play. Hairline never claims a [H] value is a Dead Cells fact.
Frames at 60 Hz. 1 px = 1 render pixel at 480x270. Tile 16 px (side), 8 px (top down).

Audit note (2026-12-03, `AUDIT.md` A2): the hero is now 20 px wide and about 34 px tall in the side view (collider about 14 x 28), 20 px wide top down and 24 px wide in 3D. The Hairline values in this file were set for the old 12 x 24 px hero (hitbox 12 x 18, run 135 px/s, held jump 48 px, top-down run 90 px/s, hit radius 4 px). Audit A2 scales jump, run and roll by about 1.4 (34 / 24 = 1.42), so the feel per body height stays: run about 190 px/s, held jump about 67 px. Frame counts (coyote, buffer, roll length, i-frames, attack frames) do not change. The physics retune sets the final numbers and writes them in `public/hairline/engine/API.md`. Until this file is re-tabled from those numbers, read each px value below as the old value.

## 1. Sources

- Thomas Vasseur, "Art Design Deep Dive: Using a 3D pipeline for 2D animation in Dead Cells", Game Developer, 2018.
- "Interview With the Developers of Dead Cells", 80.lv.
- "Art Design Deep Dive: Giving back colors to cryptic worlds in Dead Cells", Game Developer.
- Sebastien Benard, "Building the level design of a procedurally generated metroidvania: a hybrid approach", Game Developer 2017 (mirror deepnight.net).
- Designing the 50 weapons, Game Developer. Fan wikis (deadcells.wiki.gg, fandom) via snippets only. Guides: GamesRadar, TheGamer, PlayStation Blog.
- Celeste source, `Source/Player/Player.cs`, github.com/NoelFB/Celeste [V, read].
- Gap: page fetches to gamedeveloper.com and the wikis were blocked. All Dead Cells numbers below are from excerpts or [U].

## 2. Look targets

| Target | Dead Cells evidence | Hairline decision |
|---|---|---|
| Characters from 3D, rendered tiny, no smoothing | Modelled and animated in 3ds Max, exported FBX, rendered at very small size by an in-house tool [V]. | Same idea, live. Shape DSL parts are drawn in WebGL2 into the low-res target. No baked sprite sheets (brief rule 4). |
| Normal-mapped, lit | A normal map is exported with each frame. A toon shader gives volume [V]. Backgrounds are hand-painted, then redrawn as normal maps and lit [V]. | The G-buffer holds a normal per pixel, from the shape depth. Backgrounds write bevel normals from a distance field. |
| Coloured light from enemies and scenery | Enemies and environments emit coloured light onto neighbours [V]. | Emissive pixels register lights and feed bloom. |
| Hero height | About 50 px in game [U: two secondary excerpts]. Native resolution [U]. | **24 px** side-view hero at 480x270 [H]. See `ART_DIRECTION.md`. The ratio 270 / 24 = 11 heroes tall on screen. |
| Saturated, never welcoming | Three pillars: saturated palette, Celtic architecture, alchemy [V]. | Pillars: saturated palette, chip architecture, lithography. |
| Palette per biome | Indoor biome complementary, outdoor analogous [V]. Hex values [U]. | One palette per biome of 24 to 26 colours [H]. B1 complementary (copper vs cyan). B2 analogous (blue to violet) with a gold accent. B3 analogous (indigo to mint) with orange accent. |
| Outline | A black outline is visible in screenshots; method [U]. | 1 px selective outline from depth and normal jumps, darkest ramp colour, not pure black. |
| Rim light | Method [U]. | Back-light term pow(1 - N.z, 3) x max(dot(N.xy, L.xy), 0) in the biome accent colour [H]. |
| Bloom and glow | Glow on crits and magic [U: secondary]. | Bloom in low-res space, dual filter, 4 levels. Emissive pixels have a 1 to 2 px hot core. |
| Strong silhouette | Needed to stand out [V]. | Hero = boxes plus antenna. Enemies = circles, spikes, rings, trails. |
| Animation | Keyframes first, in-betweens after the poses read [V]. | Poses first in data. In-betweens by easing. Animate on twos (30 Hz look) in combat [H]. |
| Frame rate of animation | 3D makes 30 fps animation easy [V: Chinese translation]; shipped rate [U]. | Game tick 60 Hz. Clip data at 12 fps keys, sampled per tick [H]. |

## 3. Feel targets: movement (side view, tier A)

Hero hitbox 12 x 18 px. Tile 16 px. Rule: cross the screen width in about 3.5 s (Celeste: 90 px/s on 320 px = 3.6 s). So 135 px/s on 480 px.

| Item | Dead Cells | Hairline value | Basis |
|---|---|---|---|
| Run speed | about 5.5 tiles/s [U] | 135 px/s (8.4 tiles/s of 16 px) | Screen-crossing rule [H]. Conflict with the gameplay file's 88 px/s resolved: 88 px/s would take 5.5 s to cross. |
| Run accel / stop | n/a | 1500 / 1800 px/s^2 | physics-animation proposal [H] |
| Air control | n/a | 65% of ground accel | Celeste AirMult 0.65 [V: code] |
| Gravity | n/a | 1350 px/s^2 up, x1.15 on the way down | 1.5 x Celeste 900 [V/H] |
| Max fall / fast fall | n/a | 240 / 330 px/s | 1.5 x Celeste 160 / 240 [V/H] |
| Jump | 2 jumps [U] | Jump speed 180 px/s. Hold up to 0.2 s with vy fixed. Release cuts at once | Celeste shape [V] |
| Jump apex | n/a | 0.2 s x 180 = 36 px, plus 180^2 / (2 x 1350) = 12 px, total 48 px = 3 tiles | computed [H]. The research file's 54 px was not consistent with its own constants. |
| Apex hang | n/a | Gravity x0.5 while jump held and abs(vy) < 60 px/s | Celeste half-gravity [V] |
| Air hop | double jump [U] | 1 air hop, at 80% of jump speed | [H] |
| Coyote / buffer | exist, length [U] | 6 / 6 frames | Celeste grace 0.1 s [V]; buffer [H] |
| Corner correction | n/a | 6 px up, 4 px sideways | physics proposal [H] |
| One-way assist | n/a | 60 px/s | Celeste -40 x 1.5 [V/H] |
| Slip-roll | invulnerable, long recovery, push through enemies [V] | 24 frames, 200 px/s, i-frames on ticks 3 to 15 (13 frames) | Roll length approx [U]; i-frames "generous" [V]; numbers [H] |
| Roll cooldown | short [V] | 9 frames after end | [H] |
| Roll cancels attack recovery | core feel [U] | From recovery frame 2 | [H] |
| Wall cling (ability) | Spider Rune [V] | Slide 30 px/s, wall kick 8 frames | [H] |
| Ladder or via climb | roughly run speed [U] | 64 px/s up, 96 down | [H] |
| Squash on jump / land | n/a | (0.75, 1.25) / (1.25, 0.75), decay 4 per s | physics proposal [H] |
| Hit stop | present, length [U] | Light 3, heavy 6, kill 8 frames; freeze attacker and target; particles and camera keep running | Celeste 0.05 / 0.1 s [V] |
| Damage i-frames | n/a | 30 frames | [H] |

## 4. Feel targets: combat

| Item | Dead Cells | Hairline value | Basis |
|---|---|---|---|
| Stat colours | red Brutality, purple Tactics, green Survival [V] | Fabrication (copper), Signal (cyan), Tolerance (violet) | [H]. Mapping: Brutality to Fabrication, Tactics to Signal, Survival to Tolerance. |
| Stat bonus | +15% damage per matching point [V: wiki snippet, may be old] | +15% | [V] |
| Light attack | n/a | 4 wind-up, 3 active, 8 recovery | [H] |
| Heavy attack | n/a | 10 / 4 / 16 | [H] |
| Combo window | n/a | 10 frames after active | [H] |
| Weapons | 50, each distinct [V] | 4 in the slice | `BIBLE.md` section 11 |
| Parry | shield, window [U] about 0.2 s | 12 frames. Parry reflects 70% (the real Mo/Si reflectivity) | [U]/[S] |
| Block | n/a | takes 30% | [H] |
| Enemy wind-up | flash and tell [U] | 18 to 36 frames, a flash on the tell. Longer than roll start (3 frames) | [H] |
| Non-parryable move | the Queen has some [V] | Boss: current column | [V]/[H] |
| Skills | cooldowns [U] | 15 to 25 s | [H] |
| Mutations | 12 / 12 / 12 / 17 [V, version dependent] | 3 per class in the slice (9 total) | [H] |
| Combat roots | tower defence and Team Fortress 2 [V] | Readable zones and telegraphs | [V] |

## 5. Feel targets: top down (tier B) and 3D (tier C)

From `research/topdown-view.md` (Hades, Gungeon, Nuclear Throne values were not found; these are [H]):

| Item | Value |
|---|---|
| Run speed | 90 px/s (7.5 body widths/s) |
| Time to full speed / stop | 5 frames / 4 frames. Normalize diagonals. |
| Slip-roll | 18 frames, 48 px, peak 190 px/s, v = peak x (1 - t^2). i-frames ticks 3 to 14 (12). Cancel into attack from frame 12. |
| Hit radius / wall radius | 4 px / 5 px |
| Melee | 6 / 4 / 10 frames |
| Enemy projectile | 70 to 140 px/s |
| Shake | 2 px, decay 0.15 s |
| Camera toward aim | 6 px (Nuclear Throne, via blog [S]) |

3D (tier C): fixed 2:1 dimetric (26.565 degrees) with 4 snapped yaw views; orthographic; AABB sweep collision at 1/120 s; surface-walking pull (L3). Speeds are the top-down numbers scaled by the tier's px size, so the hero crosses the arena in about 4 s [H].

## 6. Camera targets (all [H]; Dead Cells camera is [U])

| Item | Value |
|---|---|
| Follow lerp | 0.12 per frame x, 0.08 per frame y (spring k = 60, damping 1.0) |
| Look-ahead | 2.5 tiles (40 px) toward facing, eased over 20 frames |
| Vertical bias | hero at 60% of screen height |
| Room-edge clamp | yes |
| Shake light / heavy / boss | 1 / 2 / 4 px, decay 8 / 12 / 20 frames; trauma squared; whole pixels; option to turn off |
| Zoom pulse on heavy kill | 1.03x for 10 frames |
| Top down | 6 px toward aim, 0.12 s smoothing |

## 7. World, structure, difficulty

| Item | Dead Cells | Hairline |
|---|---|---|
| World | Fixed biome graph; hand-built rooms; concept graph per biome (length, specials, labyrinth factor) [V]. Generator "restrained" [V]. | Same. Room schema and graph in `research/worldgen-structure.md`. 8 to 12 rooms per biome. |
| Gates | Runes: vine, teleport, ram, spider [V]. | `cling`, `shrink_1`, `shrink_2`, `tunnel`. See the gate rule: see the gate early, get the key later [V]. |
| Shortcuts | Teleport monoliths, secret rooms [V/U]. | Print ports, via lifts, secret vias. |
| Boss | Fixed arena, 3 to 5 telegraphed moves, one that breaks habit [V]. | Latch-up: 4 moves, 1 non-parryable. |
| Currency | Cells (kept) and gold (lost) [U]. | KGD credits and scrap. |
| Difficulty | Boss stem cells 0 to 5, more reward and risk [V]. | Process level 0 to 5 (defect density D0 grows; reward grows). |
| First session | n/a | 30 to 45 min [H]. |

## 8. What Hairline changes on purpose

1. No baked sprites. Bodies are drawn live.
2. Biome identity from scale and real light sources, not alchemy.
3. Three views, not one.
4. Every number is tagged. A [U] number is never shown to the player as fact.

## 9. Checks (how a critic uses this file)

- Hero silhouette at 6 x 6 px reads as cream square plus amber pixel.
- Roll i-frames: bot dodges a projectile ring of 12 bullets at 100 px/s with a 13-frame window.
- Jump reaches a 48 px ledge; does not reach 64 px.
- Dark rooms keep mean luminance above 8% (lighting research floor).
- Compare frames to `refs/video/` and `refs/generated/probe_copper_wire.jpg` by eye and by the IoU compare tool.
