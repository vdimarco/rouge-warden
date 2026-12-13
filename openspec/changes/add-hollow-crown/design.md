# Design

The full contract is `games/hollow-crown/design/ARCHITECTURE.md`. The work split is `games/hollow-crown/design/BUILD_PLAN.md`. This file records the decisions and the sources behind them.

## An original game in a known genre

The request named an existing game series. That series' names, heroes, items, map and art cannot ship. Hollow Crown uses only the genre structure. The base building is a Crownstone, the boss is Cindermaw, the team fortify is Hold Fast, damage types are steel, arcane and true, and statuses are called marks in data. The bible (`design/BIBLE.md`) is the source of every name and number.

## Simulation apart from rendering

The match runs in a fixed 30 Hz simulation over a struct-of-arrays entity store with no DOM, so node tests and bots can play whole matches. The renderer draws interpolated state at the display rate. Visual-only randomness uses its own RNG stream, so a change to an effect never changes a match. Sim trig uses lookup tables, so replays match across browsers.

Sources adapted:
- Glenn Fiedler, "Fix Your Timestep!" (fixed step with an accumulator and render interpolation).
- Mark Terrano and Paul Bettner, "1500 Archers on a 28.8" (command logs for replays and bot tests).
- Robert Nystrom, "Game Programming Patterns" (Type Object, Command, pools, event queue) and Richard Fabian, "Data-Oriented Design" (struct of arrays).
- Christer Ericson, "Real-Time Collision Detection", ch. 7 (uniform-grid spatial hash).

## Rendering: 3D drawn as pixel art

The scene is 3D, rendered at about 427 x 240 and scaled up by a whole number with nearest filtering. Nothing is a hand-drawn sprite sheet.

| Technique | Source adapted |
| --- | --- |
| Low-res ortho render, texel-snapped camera with the sub-texel remainder applied in the upscale | t3ssel8r's "3D Pixel Art Rendering" devlogs (YouTube); Otavio Peixoto, "3D Pixel Art" write-up |
| Outlines from depth, normal and object id on the near side only; convex-edge rim highlight | leopeltola, "3D Pixel art outline & highlight shader" and `Godot-3d-pixelart-demo`; David Holland's Godot recreation of t3ssel8r's look; LanzaSchneider `godot-3d_pixel_perfect_outline` (MIT) |
| Object id in the G-buffer, palette through a color LUT | Elliot Bentine, "Pixelizing 3D objects" (ProPixelizer) |
| Toon ramp with hue-shifted bands; held poses for a hand-made feel | Thomas Vasseur, "Art Design Deep Dive: Using a 3D pipeline for 2D animation in Dead Cells" (Game Developer, 2018); 80.lv, "Tips on convincing animations for 3D pixel art games" |
| One ortho sun shadow map, slope bias, hardware PCF, shadow texel snapping | Joey de Vries, LearnOpenGL "Shadow Mapping" and "Cascaded Shadow Mapping" |
| Tiled point light lists in data textures | Harada et al., "Forward+" (Eurographics 2012); Olsson et al., "Clustered Deferred and Forward Shading" (HPG 2012) |
| World-anchored ordered dither | Lucas Pope, "Return of the Obra Dinn" devlog (TIGSource), stable dithering |
| Octahedral normals in two bytes | Cigolle et al., "A Survey of Efficient Representations for Independent Unit Vectors" (JCGT 2014) |
| Stepped glow from a dual-Kawase blur | Marius Bjorge, "Bandwidth-Efficient Rendering" (ARM, SIGGRAPH 2015) |
| Grass lit with the ground normal; stepped water foam | t3ssel8r devlogs |
| WebGL2 patterns (MRT, instancing, data textures, UBO) | webgl2fundamentals.org |
| Cast shadow as one flat ramp step in a cool tint, not near-black; no dither on shadow edges (G6) | t3ssel8r's "3D Pixel Art Rendering" devlogs (cast shadow quantized into the toon ramp); pixelcore skill `references/light.md` sections 4, 10 and 11 (umbra floor .2 to .45 of the key, lit : shadow 1.7 to 2 : 1, shadows are flat levels, never dithered) |
| Shadow edge: PCF at texel scale, then one threshold (Medium, Low); stable texel snap | Reeves, Salesin and Cook, "Rendering Antialiased Shadows with Depth Maps" (SIGGRAPH 1987); Michal Valient, "Stable Rendering of Cascaded Shadow Maps" (ShaderX6) |
| Fog of war edge as a one-texel distance ramp, bilinear sample, one threshold (G6) | Chris Green (Valve), "Improved Alpha-Tested Magnification for Vector Textures and Special Effects" (SIGGRAPH 2007) |
| Sel-out: ink lines inside one foliage object go to a darker step of its own colour; lines between objects and against the ground stay ink (G6 ground) | Pedro Medeiros (Saint11) pixel art tutorials on outlines and "selout"; Raymond Schlitter (Slynyrd) Pixelblog on trees and foliage (clustered leaf masses, few ramp steps); pixelcore skill `references/style.md` ("Outlines are selective") |
| Ground ramp steps kept under the ground check's 25-luma step; terrain texture in few, low-contrast steps (G6 ground) | pixelcore skill `references/surfaces.md` ("Far surfaces go calm by themselves"; `rampContrast`: fewer steps, no new colour) |

Light pools are real point lights with attenuation quantized to 3 or 4 rings, not painted discs. Glow adds at most a 2-pixel stepped halo; there is no bloom haze. These follow the locked style rules, which banned the soft halos the image models kept drawing.

The camera never rotates in play (pitch 50 degrees, yaw 0), so one shadow map and no perspective-stable splatting are needed. "Texel Splatting" (arXiv 2603.14587) was read and not adopted.

## Models from recipes

Every model is a recipe of parts (box, cylinder, lathe, extrude, sweep, SDF meshed by surface nets, voxels with greedy meshing) attached rigidly to bones. A recipe names the locked reference it recreates, with crops per view. The model viewer renders it with the game's own passes beside the reference and measures silhouette overlap, palette fit, screen height, outline coverage and band count.

Sources adapted: Inigo Quilez, "distance functions" and "smooth minimum" (SDF shapes); Mikola Lysenko, 0fps.net "Meshing in a Minecraft Game" (greedy meshing) and "Smooth Voxel Terrain part 2" (surface nets).

## Animation from pose tables

Characters play keyframe pose tables (`design/anim/*.json`). They were planned to be measured on generated motion clips; the image service ran out of balance, so the tables are provisional, authored on the locked pose sheets with BIBLE timing. The engine adds crossfades, additive hurt layers, stride matching, two-bone IK for feet, hands and knuckles, springs and verlet chains for wings, coats and antennae, and a small ragdoll for the end of a death. Poses step at 10 to 12 per second for the pixel look, while positions move every frame.

Sources adapted: David Rosen, "An Indie Approach to Procedural Animation" (GDC 2014); Rune Skovbo Johansen, "Automated Semi-Procedural Animation for Character Locomotion" (2009); Aristidou and Lasenby, "FABRIK" (2011).

## Movement, pathing and bots

Grid navigation at half-tile cells with a clearance map; A* with a node budget per tick and string pulling for heroes; lane flow fields for creeps; predictive avoidance and an overlap fix. Bots score options with utility curves and run small behavior trees, reading an influence map.

Sources adapted: Amit Patel, Red Blob Games (A*, flow fields); Elijah Emerson, "Crowd Pathfinding and Steering Using Flow Field Tiles" (Game AI Pro); Craig Reynolds, "Steering Behaviors"; Karamouzas et al., predictive avoidance (2009); Dave Mark and Kevin Dill, utility theory (GDC 2010); Dave Mark, "Modular Tactical Influence Maps" (Game AI Pro 2); Damian Isla, "Handling Complexity in the Halo 2 AI" (GDC 2005).

## Sound

All sound is synthesized with WebAudio: effect patches baked with `OfflineAudioContext`, a step sequencer scheduled ahead on the audio clock, filtered noise beds. Sources: Tomas Pettersson, sfxr; Chris Wilson, "A Tale of Two Clocks". The page suspends audio when hidden.

## Controls and layouts

Desktop uses the genre's mouse and keyboard map. Touch uses a move stick and drag-to-aim ability buttons; gamepad mirrors touch. The bible marked touch and gamepad for later; the repository requires the portrait and landscape phone layouts, so they are in this change after desktop works. Layouts: 1280 x 720, 390 x 844 portrait, 844 x 390 landscape. Every touch control is at least 44 px on its shorter side.

## How visual and performance requirements are checked

- Style: `qa/hollow-crown/style.e2e.mjs` loads check scenes (`?test&scene=lane-dusk`, `clash-night`, `day`, `hero-<id>`) and measures hero and creep pixel heights, outline coverage, band counts, light pool rings and scene color counts against `refs/LOCKED.md`. The model tool `games/hollow-crown/tools/model/compare.mjs` scores each recipe against its locked reference. A critic agent also compares screenshots side by side with the locked images.
- Pixel stability: `shimmer.e2e.mjs` pans slowly for 10 s; after undoing the integer texel shift, static pixels match exactly between frames.
- Performance: `perf.e2e.mjs` records frame times in the `fight` scene. The SwiftShader target (30 fps at 640 x 360, Low) is checked in CI. The 60 fps laptop target and the phone target need a real GPU and are recorded by hand; when they cannot run, the report says so.

## Arcade machine

The cabinet goes at the end of the Strategy row, after Silent Depth, with entries in the Corridor, game dates and All Games, per `AGENTS.md` and `.agents/skills/arcade-machine/SKILL.md`.

## Shadows and fog edges (G6, user: "shadows look bad")

A sunlit face in a cast shadow keeps 35% of the key (`CAST_KEEP` in `engine/light/lightpass.js`), so it drops one ramp band (lit to mid), not to the form-shadow band, and it takes the mood's `shadowTint` as a hue at its own lightness (`CAST_HUE` 0.3). The palette pick stays in the material's ramp, so grass shade is a darker green, not ink. The moon casts the same one-band step. Shadow edges have no Bayer dither: High reads one nearest tap of a map finer than the low-res pixel; Medium and Low threshold four linear compare taps. The light direction is the mood table's sun, unchanged. Vision discs in the fog of war write a one-texel edge ramp with MAX blending, so the 0.5 contour is a smooth curve, not half-tile stairs. Check: `light.e2e` shadow plane lit #70bb57 against shadow #496e5f (was #283b3b), edges hard (0 px High, 1 px Medium and Low), fog edge at most 2 px; `shimmer.e2e` 0 renderer-only changes in a pan.

## Calm ground (G6 ground pass)

The ground check measures the share of neighbouring low-res pixels whose luma step is over 25. Two fixes lower it without removing a light ring or a height line. First, sel-out in `composite.glsl.js`: when every outline hit of a foliage pixel lies on the same object (same id, foliage material, not a unit), the ink line becomes the pixel's own colour times `SEL_OUT` 0.62 and gets no rim and no dither. Pines and bushes keep their tier shapes, and lines between two trees and against the ground stay ink. Second, the darkest moss and pine step moves from `#20342a` to `#21372c`, so its step to `#2d5837` is 24.2 luma, not 26.5. Kilnreach moss uses the FLOOR ramp (`#21372c`, `#2d5837`, `#4f8a48`), which snaps fewer lit cells to lime in Day and keeps blade marks at night. Check: `ground.e2e` mean steps over 25 at 5 day lane frames (gate 25% a frame, target 12%), plus before and after shots in `log/shots/g6/ground-*`.

Not done, because each would flatten the scene: removing ink between trees, merging pool rings into one band (the light and style checks want 3 rings), and dropping the grass mark ramp.

## Hit feel (R3 P3B, finding M-HITFEEL)

Sources: Masahiro Sakurai, "Hitstop" (Masahiro Sakurai on Creating Games, 2022), for freezing the hitter and the hit unit for a few frames on contact; Jan Willem Nijman, "The art of screenshake" (Vlambeer, 2013), for small, short, rare shakes and a white hit flash; Martin Jonasson and Petri Purho, "Juice it or lose it" (2012), for numbers that pop and go. BIBLE 10 sets the look: numbers in the 3 x 5 font, popping up 6 px, white for physical and violet for magic.

How it is built. The mirror (`game/view/mirror.js`) copies each `damaged` and `killed` event the player's team can see into a fixed ring by value, with the view indices, the damage type, whether the hit came from an ultimate (ability slot R) and whether it is big (at least 18% of the target's max HP; the game has no critical hits, so a big hit stands in for one). `scene.feedEvents(batch, numbers)` takes the ring once a frame (`game/view/hitfeel.js`):
- Flash: the unit's instance `flash` (already in the G-buffer shader, albedo mixed toward white) is 0.85, 0.55, 0.3 for 3 drawn frames; buildings get half. Reduced motion uses 0.5, 0.35, 0.2.
- Numbers: at most 6. The player's own hits and hits on the player's hero come first (hits on the player's hero in #ff6b5a), then hits by or on any hero and big hits, then the rest, but those only while fewer than 2 numbers show and at most one each 0.4 s. A hit from the same source on the same target within 0.3 s adds to the number that is up. Big and ultimate hits draw at 2x. Numbers follow their unit's bar, start 4 px over it, ease up 6 px in 0.2 s and go after 0.8 s (1 s when big). The worldui number record gained `dx`, `dy` and `scale`.
- Hit-stop: big hits stop the hitter's and the hit unit's pose 60 ms; ultimate hits and kills 80 ms. Only the animator waits. The sim runs on, positions keep interpolating, and the clip later runs up to 1.5x until the lost time is paid back, so attack hits stay on the sim's land ticks.
- Shake: `game/fx/index.js` marks a hero's ultimate cast for 3 s; an ability hit from that hero on a unit inside the view rect asks the camera for a 2-texel, 0.2 s shake. A hero death on screen asks for 1 texel, 0.12 s. At most one shake each 0.3 s. The camera's existing rule (at most 2 texels, at most 0.2 s, off with reduced motion) is unchanged.

No allocation per frame: the hit numbers are a fixed array of 6 entries with blanks (an array cleared with `length = 0` got a new backing store each frame), amounts are read from typed arrays inside the functions that use them, and stop times cross calls as whole milliseconds.

Check: `qa/hollow-crown/hitfeel.test.mjs` (rules, cap, merge, pop, 2x glyphs, ultimate shake, no garbage collection in 20000 frames) and `qa/hollow-crown/hitfeel.e2e.mjs` (live bot match at 1280x720: number latency, cap, setting off, flash frames, hit-stop clip time, sim pace, ultimate shake, a saved shot).

## HUD feedback and readability (R3 P3C, findings M-REFUSED, M-AIM, M-GOLDSTAT)

Sources: Celia Hodent, "The Gamer's Brain" (CRC Press, 2017), chapters on feedback and affordances: every input gets a visible answer, and the answer says what to do next ("Learn it first" rather than a beep). The aim preview follows the common RTS and lane-battle pattern of a ground indicator drawn while the key is held or the cast is armed; no shape or art is copied. Pixel cursors use the CSS `cursor: url(...) x y, fallback` rule (MDN, "cursor"). No new rendering technique: the previews reuse the existing decal pass (`engine/render/decals.js`: stepped ring, dithered circle, cone and line with a solid 1-texel edge).

How it is built:
- `game/view/hud-model.js` `refuse(slot, reason)` maps the `canCast` reason to a line, sets `m.refused` and the slot's `flash`, and returns true at most once each 0.6 s of match time. The caller plays `ui-clink` (new patch in `game/audio/sfx.js`, `UI_SOUNDS.refused` in `events.js`) only when it returns true, so sound and line share the limit. The line stays 1.4 s; the flash 0.35 s.
- `game/ui/widgets.js` draws the cooldown seconds itself at `cdScale(cssPerUi)` (3 x 5 digits at scale 2 at 1280 x 720: 20 css px), centred over the 16-step sweep; a 7 x 8 padlock on rank-0 slots; a 2 px red frame on a refused slot.
- `game/view/aim.js` `createAim(deps).update(actions, hero, abilityInfo)` reads the armed aim or a held ability key and gives `selection.setPreview` a reused decal list (range ring plus cone, line or circle), gives `selection.setSelf` the attack and learned ability ranges for Alt, and sets `canvas.dataset.cursor` ("attack" or "aim"); `index.html` maps those to two inline-SVG pixel cursors.
- `hud-model.rows()` reads `match.goldEarned(id)` (it read a field that did not exist, so it fell back to gold in hand); the result marks the MVP by row (`r.mvp`).

Check: `qa/hollow-crown/hud-feedback.test.mjs` (node: texts, rate limit, cooldown text, gold rows on a fake match, digit size at 6 layouts, aim shapes, Alt rings, no new objects per frame) and `qa/hollow-crown/hud-feedback.e2e.mjs` (live match at 1280 x 720 with real keys; needs the main.js wiring).

## Light, dusk and frame budget (R3 P3E, findings M-DUSK, M-PERF, M-LAMPS shader side)

Sources: pixelcore `references/light.md` 4 (mood recipes: dusk is a warm low key over a violet fill, darker than day but lighter than night) and 10 ("dim darks snap to a cool hue", the violet shadow ramp already in the composite); Lucas Pope, Obra Dinn devlog ("dither stuck to the world"), for where world-anchored Bayer dither works and where it reads as a pattern: on large dark flats the cells read as a grid of dots, so the dither stays only in lit gradients; t3ssel8r's pixel-art lighting videos (a light ramp stepped in the light's own colors, no hue jump at the falloff edge) for the pool edge. Unit LOD: the usual distance or quality level of detail swap (Luebke et al., "Level of Detail for 3D Graphics", 2003), here as a hook only.

How it is built:
- Dusk: the BIBLE sun (azimuth 157.5, elevation 15, key #ff9a5a 0.75) is kept. `game/content/moods.js` ALL.dusk raises the key 2.4x and lifts the violet sky, ground bounce and shadow tint (#9a78d0, #5a3a62, #4a3874). Crownfall keeps a 2.2x key at dusk (keyScale 0.92), so its ground keeps short color runs and the crown ring stays 0.1 lighter than the ground (places.e2e). The light pass keeps the explored fog of war as bright at dusk as at night (`FOG_SEEN_NIGHT` now follows the dusk weight too); at dusk it fell to half and filled the frame with navy.
- Dot grid: the composite's gradient dither is off where the lit value is under luma 0.2 (`DITHER_DARK`: cast shadows, fog of war, night ground) On dusk ground the dither threshold is a world-anchored hash, not the Bayer cell (next to the violet shadow ramp the Bayer cells read as a grid of violet dots; the hash keeps the grain without the grid).
- Pool edge: the outer ring of a warm floor pool (pool map falloff above 0, the light gives at least 10% of the lit value, lit red over blue) is matched in the light's ramp, not the grass ramp, when that ramp has a color within 0.08 luma (`POOL_EDGE_SHARE`, `POOL_EDGE_L`). That outer ring takes the darker of the two nearest light-ramp colors, without dither, so the rays keep 3 shades. The lime ring round each amber pool is gone; cool spell and unit lights keep their old edge (their ramps have no dark step and drew a flat blue disc).
- Unit LOD hook: `renderer.setUnitLod({ meshes, qualities })` maps unit mesh ids to LOD mesh ids for the G-buffer and shadow passes on the listed qualities (default Low). The draw list is not changed: a reused second Map points the LOD ids at the same instance groups. R4 brings the meshes. The G-buffer and grass passes are now timed apart (`passMs.gbuffer`, `passMs.grass`).

Not done: the composite fold on Low (unit cleanup and pool map into the composite). With `passTimes` on the perf scene the passes are G-buffer 36 to 39 ms, composite 9.6 ms, light 7.7 to 9 ms, unit cleanup 2.0 ms, pool map 0.65 ms, grass 0.5 ms, shadow 0.2 to 0.4 ms (shadow cache hits). The fold could save at most 2.7 ms; the 33 ms gate needs the G-buffer cost cut (triangle setup of terrain, props and units), which is `gbuffer.js` and the mesh owners, and the unit LOD meshes of R4.

Check: `qa/hollow-crown/dusk.e2e.mjs` (dusk against night at 5 spots: mean luma, near black, dot grid count, lamp pool rays and the green halo on warm pool edges) and `qa/hollow-crown/unit-lod.e2e.mjs` (the hook on Low, not on High, and back to the same frame when off).

## Pathing that never freezes (R3 P3D, finding M-STUCK)

Sources: Craig Reynolds, "Steering Behaviors For Autonomous Characters" (GDC 1999), obstacle avoidance by turning past the edge of the cone a body fills; Elijah Emerson, "Crowd Pathfinding and Steering Using Flow Field Tiles" (Game AI Pro, 2013), units off the field are sent to the nearest routed cell; the "idle units are pushed by moving allies" rule that RTS games use for crowds in chokepoints (described in Blizzard's StarCraft II GDC 2011 talk on unit movement). No code was copied.

- Buildings (mass 0) are sim bodies, not nav cells. A unit whose step would enter the cone a building fills turns by the cone's half angle to one side. The side follows the wanted direction, but a side a wall closes (probes 1 and 2 tiles along the tangent) gives way to the other. A unit that makes under a quarter of its expected headway in 15 ticks flips its side for 20 ticks.
- A point goal inside a building ends the move when the unit touches it. A chased unit at a building's far side: the chaser walks round the building toward it.
- Chase: every 6 ticks a line test with the unit's radius. Without a clear line the chaser asks A* for a path and walks it; a new path when the target moves 2 tiles from the path end, or when the chaser stalls.
- A waypoint within 0.6 tiles is passed early only when the first half tile toward the next one is open (no corner cuts).
- Wall slide: the longer axis first, then the shorter one at least half a step long (a vanishing slide froze units at corners). When both fail, a step two or three times as long hops a closed corner of a diagonal way one cell wide.
- A unit in a wall walks out, but not to a cell nearer the wall.
- Two lane creeps of a team that overlap, one walking and one standing (not arrived): the walker keeps 20% of the push.
- Flow: a unit aims at the centre of the cell two steps down the field. In a cell with no route it walks to the lowest routed cell within 10 cells.
- Map: rays every 0.5 degrees from each tiered building's edge close the open cells between the edge and a wall within 1.75 tiles, mirrored for both sides (84 cells).

- Fix round: a unit that wants to move but covers under 0.3 tiles in 30 ticks walks bold for 45 ticks: it does not dodge moving units, and the overlap fix sorts out the contact. Orders do not reset this window, so a bot that re-orders every second cannot hide a stall. This is the usual stuck timer of crowd steering, where a blocked agent drops its avoidance term and pushes (Reynolds 1999 again, and the "stuck agents push" rule of the StarCraft II talk above). If the unit is then within 1.5 tiles of a point goal it settles there (the spot is taken).
- Fix round: a hero's 7 sampled headings lose 2 points of score when the step runs into a wall. A waypoint is passed early only when the whole line to the next one is clear for the unit's radius (it was a half-tile test).
- Fix round, map: the diagonal jungle way from the top lane at (44, 12) to (46, 21), and its mirror at (84, 116) to (82, 107), grow by one walk cell on each side (68 cells), except within 0.6 tiles of a prop (`games/hollow-crown/tools/nav/widen.mjs`). Two units can now pass in it. No source fit this map edit.

Check: `qa/hollow-crown/pathing.test.mjs` (6 scenes; the build before P3D fails 3 of the first 5, and the build before the fix round fails the sixth), and `qa/hollow-crown/bot.mjs` standing-still measure.

## Boss, recall and the 10-minute match (R3 P3F, findings M-BOSS, M-RECALL, M-XP, M-SIDE)

Source for the telegraph dodge: the avoidance zones that Dota 2 bot scripts read (Valve Developer Community, "Dota Bot Scripting": `GetAvoidanceZones` and the area warnings a bot steps out of). No code was copied. Our version: the rules' `telegraph` event (centre, radius, seconds, linger) goes into a ring of 32 circles (`game/bots/threat.js`); a bot inside one rolls once per circle against the tier's reaction (50/80/100%) and walks straight out from the centre. A new circle makes every bot think at once, off its 5 to 9 tick schedule. Circles wider than 4 tiles (the Quake round the boss) are not dodged.

- D3 (user): a match takes 10 minutes at most. The XP curve is 60 + 24 (L - 1) with 2 passive XP a second, so level 5 comes at about 2:30 and level 12 at about 8:00. Gold: 600 start, 3 a second, creep gold x1.4. Waves grow every minute. The Spire stage end moves from 13:00 to 6:00, sudden death (+50% damage to buildings) starts at 8:00, and the hard stop is 10:00.
- Boss: measured first with Spit and Quake doing no damage (`bot.mjs --no-telegraph`): 5 kills in 10 matches, mean 61 s from the first hit. With them, 0 kills. Tuned: 2600 HP, Maul every 2.6 s, Spit on 2 heroes every 10 s, looser team start and shorter waits after a failed try.
- Recall: a rules hook on the sim's order hook; the channel is a tick deadline per hero, broken by enemy damage (in the damage rule), a step past 0.3 tiles, a cast or death.
- Draw: `winner()` returns DRAW (2) on an exact tie; the view treats any winner at or above 0 as the end.

Check: `qa/hollow-crown/bot.mjs` (normal, series, swap, `--no-telegraph`), `qa/hollow-crown/rules.test.mjs`.

## Readable fighters (R4 P4A, finding M-SIZE and the R3 playtest carry-over)

Sources: team-coloured unit outlines as in real-time strategy games (StarCraft and Warcraft III draw each side's selection and outline colour; we take only the idea of one hue per side on the outline). The see-through outline of a hero behind a wall is the usual depth-test-greater silhouette (Unity ShaderLab `ZTest Greater` x-ray outlines; Diablo III draws the hero's outline through walls). Bars sit over the head with a fixed pixel gap, as in most top-down team games; sizes and colours are ours. For the light bands: ordered dither of a light's radius in pixel art (Bayer 4 x 4 anchored to the world, as Lucas Pope's Obra Dinn devlog "dither stuck to the world"), and the night toe lift is a plain tone curve toe (a gain on the dark end only, as filmic curves lift shadows), so fog and shadows keep their order.

How it is built:
- Scale: `CONFIG.charScale` 1.4 (D4), with a boost below 11 px per tile, `(11 / ppt)^0.35`, at most 1.25 (phone zooms of 7 to 10 px per tile give 1.45 to 1.64). The renderer scales every unit instance (outline 'unit') about its ground point once per frame (`FLAG_SCALED`), so game data, picking ranges and model display heights stay as they are (`heroes-models.e2e` keeps checking the recipe height at 14 px per tile). `renderer.setCharScale(k)` overrides it; `renderer.charScale` reads the scale in use.
- Bars: each bar and hit number is matched to the unit under it (x, z within 0.6 tiles). The bar's y is the scaled head top plus 2 low-res px (`BAR_GAP`) plus half the unit's depth toward the camera, so it never overlaps the head at the default pitch. Its width is at most 0.6 x the unit's width on screen, at least 6 px. Height stays 2 px.
- Team outline: a unit marks pass after the composite draws over unit boxes only. Unit outline pixels (edge r 0.5) of allied units take #2f6a8a and of enemies #7a1f24 (both in every place palette). Team comes from `draw.js` opts `team` ('ally', 'enemy', 'self') or, until `scene.js` passes it, from the bar matched to the unit. The player's own hero keeps the ink outline (its ring marks it).
- Hidden hero: heroes are drawn again into a small id and depth target. Where a hero's pixel is behind other scene depth (not a unit), the inner edge of its hidden silhouette is a 1 px dashed line: the team colour (self #ffe066, ally #5fd85f, enemy #ff4b4b) on even world-anchored cells, ink on odd ones. A solid yellow line vanished on the keep's lit top; the dash reads on light and dark stone.
- Unit lights: a light at a unit's feet point grows with the unit: height over the ground x k, radius x k^0.4. With the radius unscaled the larger bodies covered the inner rings (style.e2e lane-dusk pools fell to median 2); with the full k the rings got too wide for dusk.e2e's rays.
- Night: the Frame block's `uTime.w` carries the mood's night weight. Before the palette pick the composite raises the dark steps (luma 0.09 to 0.16, the navy ground) by up to 1 + `NIGHT_TOE` (0.8) and lowers the lit steps over 0.3 by up to `NIGHT_SHOULDER` (0.3), so the frame is no longer mostly near-black and the night mean stays under dusk (dusk.e2e: dusk 58.2, night 52.2). Ink and unexplored fog (under 0.07), units, outlines, light-ramp pixels, pixels a point light reaches and pixels within one pool cell of a light keep their values, so pools keep their rings and stay the brightest.
- Light bands (dusk and day): cool lights (lit blue at least red) on terrain follow the light pass share (alpha) instead of the pool map alone: over `LIGHT_EDGE1` (0.4) the light keeps its value (and takes the light's ramp over `LIGHT_FORCE` 0.5), under `LIGHT_EDGE0` (0.1) the ground shows without the light, between a world-anchored hashed dither (a Bayer cell read as a dot grid on dark dusk ground, as P3E found). The flat teal disc (pool map said light, the light pass had not lifted the pixel) and the lime disc (a violet light lifted dark ground up the grass ramp) are gone. Warm lamp rings keep P3E's rings. At night the rule is off: the navy ground has no lime step, and the stepped teal rings are kept (dusk.e2e night pools).

Check: `qa/hollow-crown/fighters.e2e.mjs` (size, bars, rims, hidden, phone, night, band) and `qa/hollow-crown/fighters.test.mjs`. The saved frames go to `games/hollow-crown/log/shots/p4a/`.

R4 P4A fix (after the critic):
- Night halo: the lift's mask (no lift in a pool cell or its 4 neighbours) now reads the pool map whether or not the lights are drawn. With the lights off the whole ground was lifted, lamp edges included, so the "same ground without the light" in dusk.e2e was a lifted green, and the warm ring read as a green halo (night 5.5%). The renderer draws the pool map for the mask alone when the lights are off at night (`uTime.w` + 2). The mask is two bilinear taps of the falloff half a cell to each side, not five fetches.
- Perf on Low: no second hero draw. A hidden hero is a capsule on the low-res grid (feet, height and half width from the unit table, the depth of the body's front); its edge is the dashed line where the scene in front is not a unit. Medium and High keep the hero pass. Source: impostors and proxy shapes for distant or cheap tiers (the bounding-capsule occlusion proxies of the UE4 "capsule shadows" docs, and the billboard impostor idea of Real-Time Rendering, 4th ed., 13.6); here only the outline of a capsule. The composite reads the light pass once per pixel.
- Creep sizes per model: `game/content/scale.js` gives barkling 1.07, sparkslinger 1.3 and sporecaster 1.32 display heights (recipes 0.95, 1.05, 1.08), so each lane creep model lands in 16 to 18 px at the default zoom. fighters.e2e now checks every clear unit (not cut, not touching another unit's pixels, no occluder gap) and the first teamfight cast of a live match (cast-1).

## Readable spells (R4 P4B, finding M-SPELLREAD)

Sources: telegraphs that start before the hit and fill toward their edge, so the edge says where and the fill says when (WildStar's telegraph system, Carbine Studios developer talks, 2013; the filling circles and cones of Guild Wars 2 and Lost Ark boss attacks); colour by side rather than by the caster's art, as team games colour allies and enemies (BIBLE 13: "enemy telegraphs red-orange"). We take the idea only. Shapes, timing and palette are ours. For the dotted rims we reuse the engine's dotted ring decal (circles) and add dashes of thin line decals (cones and lines), because the decal shader dots rings only and is not ours to change this round.

How it is built. `game/fx/abilities/aim.js` reads each active hero ability from `content/abilities.js` with the abilityInfo rule (angle: cone, width: line, radius: circle; a blink or an enemy unit target: a line to the point or unit; an ally unit target: a circle under it; no area: a circle round the caster) and adds `<id>:aim`, played by `<id>:windup` on the sim's `castStart`. The cast stops it (windup effects stop on `cast`), so it lasts exactly the cast point. The mark is a decal with `color: 'side'`, alpha 1, a fill that grows from half size to full over the cast point, and a dotted rim at full size. `game/fx/player.js` resolves `'side'` per viewer: ally teal `#3fe0c8`, enemy red-orange `#ff3d2a`, monsters amber `#ffb02e` (`SIDE`). `player.setViewer(team, seen)` sets the viewer; a side decal anchored on a caster the viewer cannot see is not drawn, so fog does not leak a windup (a decal at a point still shows). Cast-time hero area decals (telegraphs, zones, cones, lines) also use the side colour, alpha at least 0.45, with rims; scorch marks and the Elder's shadow keep their own colour. Wickstorm and Prism Dome gained a shake, so every ultimate shakes.

Why alpha 1: the decal shader fills at 0.45 x alpha on half the pixels (a 4 x 4 Bayer dither). At 0.5 the fill vanished on lit grass in the first live test.

Check: `qa/hollow-crown/spellread.test.mjs` (data-driven shapes for all 22 active abilities, castStart to cast, viewer colours, dotted rims, side colours on cast decals, shakes, fog) and `qa/hollow-crown/spellread.e2e.mjs` (a live bot match at 1280x720: 8 fight frames on castStart ticks; the mark's pixels are the difference between the frame and the same frame with the mark stopped, and must be mostly the expected side colour; then 4 frames as Veilwood). The saved frames go to `games/hollow-crown/log/shots/p4b/` for a judge.

R4 fix (after the critic). On the shared tree (3v3, larger units, the fog viewer from main.js) the half-size first fill hid under crowds, a teal line vanished on teal water, and a far dash aim put the e2e camera off the caster. The marks are now `bold`: the first fill and the rim are at full size from the first frame, and a second stacked fill grows to the rim (the fill still says when). Circle rims are three rings thick with a ring in a dark tone of the side colour outside (`SIDE_DARK`); cone and line rims are wider dashes with the gaps filled in the dark tone, over a dark underlay a little larger than the shape. Source: the outline-for-contrast rule of readable UI over busy scenes (a dark keyline round a bright stroke, as in map labels and subtitle outlines; Edward Tufte, Envisioning Information, "layering and separation"), and hazard striping (alternating light and dark bands read on any ground). Effects now get `inst.ally` and `inst.side`, and an enemy Wren's cyan warning and area rings use the enemy colour. The e2e uses main.js's own `setViewer` call and frames a dash or blink at most 6 tiles along its aim.

R4 second fix. A teal line on a wooden deck over teal water still washed out: the fill is dithered (half the pixels), so it took the colour of the ground under it. Bold cones and lines now get a solid spine: a bright line two texels wide down the middle, a solid dark line on each side, and an arrowhead of two barbs at the far end. Solid pixels keep their colour on any ground. Source: the direction arrow on skill-shot indicators in top-down games (the shaft-and-head arrow of road markings and map routes is the same idea; we draw our own shape from line decals, since the decal shader dithers fills).


## Four new heroes and fights you can read (R5 P5A, finding M-ROSTER roster part, R4 carry-over M-SPELLREAD)

Roster. Two heroes a faction fill the roles the first six left open: Pell Sootstep (Emberhold mobile assassin: dash, blink, leap), Hesper Slagwright (Emberhold zone controller: pools, a delayed root ring, a silencing line), Fenna (Veilwood support saver: heal over time, a root shot, a cocoon that makes an ally untouchable, a channelled damage cut) and Ossery (Veilwood ranged siege: an arcing seed, a burr field, digging in for range, a long-range volley ultimate). Names, looks and kits are our own; the roles are the generic team-game roles the BIBLE already uses. Each kit uses only the existing sim ops (`engine/sim/ability.js`), so no engine change. Clean Sweep keys on any kill because the victim is already dead when `onKill` runs (a test on the target fails), and setCooldown and mana fall back to the holder.

Rigs and clips. `games/hollow-crown/tools/heroes3/make_heroes_3.mjs` builds `heroes-3.json` from the existing rigs and clips (Pell from Brannoc's, Hesper from Oriel's, Fenna from Wren's, Ossery from Gorrum's), with the cast clips reassigned so each castEvent lands on the sim's castPoint (kits.test checks 39 abilities). The tables are marked provisional: new reference videos and keyed clips are a later art pass. Models are new recipes on those rigs (`content/models/heroes/<id>.js`), sized so the game-camera median height is 20 to 24 px (heroes-models.e2e).

Cast glyphs. Source: overhead cast or threat icons in team and action games (an icon or "!" over a unit about to act, as in many action RPGs and in cast bars over enemy casters); we take only the idea of a mark above the crowd. The R4 ground mark hid under a crowd and under the caster's own bright art. Each windup now also draws a glyph 4 tiles above the caster's feet (28 to 36 px, clear of the head and the HP bar): a ring for a circle, a fan for a cone, an arrow along the aim for a line, in the side colour as 3 x 3 glowing blocks (glowing held pixels are not shaded by the scene light, so they keep the side colour; the engine's 1 px outline gives the dark edge, and a dark second pass at the same depth hid the colour). It is part of the `<id>:aim` effect, so the cast stops it and spellread.e2e counts it with the mark; it is hidden while the caster is unseen (`hideUnseen`, the same fog rule as caster decals).

Cast glyphs, R5 fix. A critic found the glyph lost in a crowd: it sat over the head and the HP bar, and its rows were striped. Changes: the glyph is a 7 x 7 grid of 3-texel cells (a ring with a dark hole, a solid wedge, or an arrow in 8 directions), on a plate one cell wide in the dark side colour (SIDE_DARK), so it reads over bright art and over grass. Source for the dark keyline round a bright icon: pixel-art outlines and "selout" (Michal Dvorak, Pixel Logic, 2018) and the plated ping and threat markers of team games; the shapes and colours are ours. The cells step along the camera's up axis in the world (up and away), so all cells have one depth; stepped in plain height each row was nearer the camera than the row below, and the composite drew its outline ink under every row. The plate sits 0.06 tiles further back, so the glyph wins where blocks overlap. The glyph centre is 5.6 tiles up, over the bar and the first row of hit numbers. Small rings round an ally target or a toggle caster grow from 1.5 to 2 tiles. Check: spellread.e2e 3/3 at 1280x720 and 390x844, and a judge looks at the 8 fight frames (shots in `games/hollow-crown/log/shots/p5a-fix/`).

Dimmed enemy ground art. Faction art on the ground (flame rings, slag pools, root rings, sound rings; parts flagged `ground: true`) of an enemy cast is drawn at about 60% brightness, half grey and with no glow (`dimHeld` in `fx/player.js`, on the held pixels the part just wrote), so the side-coloured marks and rims stay the brightest thing in the circle. Source: the "dim the background, keep the signal bright" rule of layered displays (Tufte, Envisioning Information, layering and separation), already the source of the R4 dark keylines.

Checks: `qa/hollow-crown/kits-wave1.test.mjs` (every new ability at ranks 1 to 3, the four traits), `kits.test` (39 abilities with clips), `qa/hollow-crown/heroes-wave1.mjs 50 1` (100 swap-draft 3v3 matches: each new hero wins 40 to 60%, every new ability cast at least once a match on average, every match 7:00 to 10:00), `heroes-models.e2e` (ten recipes, heights), `spellread.e2e` with `VIEW=390x844` and `ONLY=pell,hesper,fenna,ossery`.

## Sixteen heroes, marks over the crowd and quiet spell ground (R6 P6A)

Roster. Three more heroes a faction, so each faction has all eight roles (D1: 16 heroes by R6). Emberhold: Corran Bellhammer (bruiser: a slowing swing, a self shield that rings out when it breaks, a dash with a stun ring, a radius-4 stun), Ysolde Ashreader (mage: a burning skillshot, a delayed silence, a damage mark on one hero, three delayed burns), Dace Kettleback (ranged siege: an arcing shell that knocks out, a steam cloud that makes attacks miss, a steam dash that slows, an 18-tile delayed shell). Veilwood: Hollin Barkward (tank: a root line, an ally shield with armor, a spin, a delayed root ring), Quill Thornshot (carry: a cone of thorns, attack speed, a short vault, a 20-tile stun arrow), Lisle Mistcaller (zone controller: a mist zone with misses, a delayed pull, a cleanse and speed on an ally, a silencing zone). Names, looks and kits are ours; only existing sim ops are used. Ossery's Dig In is now a brace (75% slower, not rooted): bots kept ordering moves while it was rooted, so it stood still 3 to 5 s in 7 of 10 matches (problem 10).

Rigs, clips and models. `make_heroes_3.mjs` maps each wave-2 slot to a base clip of an existing rig (Corran on Brannoc's, Ysolde on Oriel's, Dace and Quill on Sela's, Hollin on Gorrum's, Lisle on Wren's), then `tools/anim/shape.py` and `sync.mjs` run. A dash slot uses the base castQ clip where Sela's own dash clip skated past anim.test's foot rule. Each castPoint is the clip's castEvent time (kits.test: 63 abilities with clips). Models are new recipes on those rigs with their own silhouettes (a bell helm, a pointed hood and tall quill, a boiler with a chimney, a log shell with a hedge, a feather capelet and quiver, a very wide flat hat). Their display height is the recipe's until scale.js has the entries (requested from P6D).

Spell art. The six effect files only use the existing pen shapes (sound rings, slashes, streaks, root rings, wraps, shells, shot orbs, burst rings) in each hero's colours, with every area outlined by a side-coloured ring decal (P4B). No new rendering technique, so no new source. Fills are dark (slate, iron, ink at alpha 0.3 to 0.35) or particles, never a bright disc.

Marks first. In a crowded fight the pen's held-pixel cap (2400 a frame) filled with ground art before the windup glyphs drew, so some glyphs were missing. `fx/player.js` now updates the effects in two passes: the `:aim` windup marks first, then the rest. Source: draw-order priority for gameplay-critical UI over cosmetic effects, as in particle budgets that drop low-priority emitters first (Unreal Engine Niagara "scalability" and significance handling, engine docs); the idea only.

Glyphs clear of bars and numbers, with an outline. A short cast (reach or radius up to 4.5 tiles, so melee and self casts) puts its glyph at 7.4 tiles instead of 5.6, above the HP bar and the three lanes of hit numbers. Every glyph has a 1-cell near-black keyline round the dark side plate, at the plate's depth. Source: the dark keyline round a bright pixel icon ("selout" and 1 px keylines, Michal Dvorak, Pixel Logic, 2018), already the source of the R5 plate. R6 P6A fix: the keyline cell ring is now drawn in the dark side colour. The renderer's composite outline already draws the black edge round any held glyph pixels, so the near-black ring inside it doubled the black and a phone frame's mark fell under half side colour (fenna.q 48.6% at 390x844). Same source; no new technique.

Near-white spell ground (problem 8). spellread.e2e renders the same fight frame again with effects off and counts pixels that are near-white (luma over 230) only with effects on. Gate: at most 3% of the frame. The judge part (each spell area told apart from the ground and from the next spell) is a look at the 4 saved fight frames.

Balance. `qa/hollow-crown/heroes-wave1.mjs 100 1 --draft --heroes all --band 42,58` plays 200 drafted 3v3 matches (each seed twice with sides swapped) and checks every hero. BORROW is off: every hero has a build line (items.js ROLE_LINES). R6 P6A fix: one 200-match run gives each hero 38 to 95 games and a 95% interval of 9 to 16 points, about as wide as the band, so the gate now uses more matches: 300 seeds (600 matches) for tuning and a second run on other seeds (301 to 500, 400 matches) to confirm, each hero's rate reported with its interval.

Light pools. fx.e2e check 3 asks every glowing effect for a stepped light pool. The older Pell, Hesper, Fenna and Ossery effects that glowed without one now bring a short pool (0.15 to 0.5 s; holds such as roots and burr fields flash 0.3 s at the start instead of lighting the ground for the whole hold). The `:aim` windup glyphs get no pool on purpose: they are UI marks drawn unlit in the viewer's side colour, and a light (one colour for both viewers) at head height would wash the caster and its bar. The fx.e2e owner is asked to exclude `:aim` effects from check 3.

## Bot tiers and team play (R4 P4C, findings M-TIERS, M-TEAM, D2, D7)

Sources: the Dota 2 bot scripting API (Valve Developer Community, "Dota Bot Scripting"): avoidance zones and linear projectiles a bot reads to step aside, a team-level "desire" layer over hero-level modes, and per-team lists of ward spots the scripts ship by hand. We take the ideas only; no code, spot or value is copied. Focus fire follows the usual RTS and team-game rule of one shared target scored by effective health and distance (Dave Mark, "Modular Tactical Influence Maps", Game AI Pro 2, for the team scoring idea). Reaction times as a skill knob follow the 200 to 450 ms band used in human reaction studies and fighting-game AI difficulty settings.

How it is built:
- Tiers are data in `game/bots/knobs.js`: reaction 450/300/220 ms (`reactMs`, turned into ticks), think interval, last-hit chance and reach, aim, focus chance, kite and dodge rolls, lane trade, siege, the boss kill-time bar and when the team groups and pushes. Hard has no gold bonus (D7, `goldPct` 0). Easy gets -20%.
- Team focus (`game/bots/index.js` `teamFocus`, every 6 ticks): the visible enemy hero within 11 tiles of our heroes with the lowest effective health plus 25 x distance; stunned or rooted heroes and the player's own target score better; the current focus stays unless a new one is 1.3x better. Brannoc, Gorrum and Mirrow are initiators: the others hold back (fight value x 0.5) until the focus is hit or 1.5 s pass. Each bot rolls its tier's `focus` chance once per focus.
- Spell dodges (`game/bots/threat.js`): enemy hero spells from `castStart` become circles (point spells up to 5.5 tiles) or strips (direction spells with a width, live for windup plus flight). A bot inside one rolls `dodge` once per threat and steps out sideways. Threats skip the caster's own team.
- Kiting (`brain.js` `kite`): a ranged bot steps back 2.2 tiles from a melee hero that targets it while its own attack cools down.
- Wards (`game/bots/wards.js`): six authored spots a team, mirrored across x = z and snapped to open ground. A bot with a Watcher Seed walks up to 16 tiles to a free spot when no enemy hero is seen and plants only within 1.5 tiles of a spot.
- Picks (`game/bots/picks.js`, D2): no hero on both teams; 3v3 is the default until there are 10 heroes. The allies setting on the pick screen goes to `createMatch({ allies })`.
- Stand-still fix: a bot also counts a stall over 2 s, so orders that flip each second (move round a wall, then attack-move straight at a creep) no longer hold it in place; it then walks the path for 2 s.

Fix round (critic R4): farm that grows with the tier, and two bugs.
- Camps between waves (`brain.js` `farm`, `index.js` `nearCamp`): a lane bot with no enemy creep or hero in sight clears a live camp within `knobs.campFarm` tiles (Easy 0, Normal 18, Hard 25), its own side's camps before level 7. It goes back when enemy creeps come within 7 tiles, after 20 s, or when the camp is clear. Camp kills count as last hits. A bot on a group push to another lane does not leave it. This is the lane-and-jungle farm pattern of human MOBA play; no code or value is taken from another game.
- Wave clear (`knobs.clear`, Easy 0, Normal 0.6, Hard 0.9): a pushing bot near an enemy tower hits the weakest enemy creep in reach that stands outside tower fire. Before, it only waited for last hits there.
- Hard splits the lanes until 5:00 (`pushFrom`, `groupFrom` 300; Normal 3:30 and 2:30). Easy's last-hit chance 0.4 -> 0.35.
- Bug: bots denied their own creeps with no enemy hero near, which only thinned their own wave. Three bot heroes against an empty team lost 4 buildings that way (seed 3). Normal and Hard now deny only with an enemy hero within 10 tiles of the creep (`knobs.denyNear`); Easy still denies anywhere.
- Bug: the retreat spot from the influence map can be inside a wall, and the move there stood still (normal 202: Brannoc 6 s at 15.9,32.1). The bot now takes open ground near the spot, or walks home.

Result: last hits a hero by 10:00 (or the end) rank Easy < Normal < Hard on four seed ranges (`bot.mjs 6 tiers` 1, 101, 201, 301): 12.4 / 16.2 / 20.6, 12.9 / 17.1 / 21.7, 11.4 / 18.0 / 21.7, 12.8 / 15.6 / 20.7. Easy sits near its goal of 15; Normal and Hard stay far under 30 and 45.

What did not move: tier skill does not decide who wins. Measured evidence (each seed on both sides):
- An "awful" Easy (no casts, no last hits, one think a second, never starts a fight, never hits a building) still won 14 of 30 against Normal.
- One idle hero: the team with it won 13 to 15 of 30 in every knob set tried.
- With creep damage to buildings cut to 35% (a scratch content override, not committed), the idle team still won 12 of 20 and the awful Easy 9 of 20.
- Heroes kill few heroes (about 3 to 4 kills a 3v3 match), so fight skill (focus, dodges, casts) rarely turns into a lead. With no heroes at all, Veilwood wins every match on creeps alone (6 buildings to 0 by 7:48, seeds 1 to 3).
So the series bounds (Easy at most 20%, Hard at least 65% against Normal), the idle bound and last hits of 30 and 45 need changes outside the bots: side balance (M-SIDE, map), how much a hero adds to a push and how often heroes die (P4D economy and hero numbers), and how many creeps die to creeps.

Check: `qa/hollow-crown/bot.mjs` modes `tiers`, `series`, `idle` and `stuck`, and `qa/hollow-crown/teams.test.mjs`.

## Comeback and objectives (R4 P4D, findings M-COMEBACK, M-OBJECTIVES, the R3 carry-over economy)

Sources: Marc LeBlanc, "Feedback Systems and the Dramatic Structure of Competition" (GDC 1999), and Salen and Zimmerman, "Rules of Play" (2003), chapter 18 on positive and negative feedback loops: a bounty on the leader is a negative loop that keeps a match close without taking the win from the better team; a late tie-breaker (sudden death) is the "end game" lever that stops a decided match from dragging. No rendering technique is built here. No name, number or map spot is taken from another game.

How it is built:
- Economy (`game/content/economy.js`, rules in `game/rules/index.js`): passive gold 10 -> 4 a second and none while dead (`gold.whileDead`); a creep no hero last hits pays its bounty to the enemy heroes within the XP range, split (`gold.laneShare`); start gold 800; creep gold x1.8 of R3 (`units.js`), and creep gold and XP grow 12% a growth step (`waves.bountyPct`). Passive XP 3 -> 1.8 a second; the killer of a creep or camp monster gets its XP again on top of the shared XP (`xp.lastHit`), the killer of a hero the kill XP again (`xp.kill`). XP curve 60 + 26 (L - 1) (2090 to level 12).
- Ember Tithe (`ECONOMY.tithe`): a kill on a hero whose team leads in net worth (gold plus item costs) by more than 200 pays the killer's team (gap - 200) x 0.25 gold, at most 600, shared by the killer and the assists, plus half that in XP. The trailing team also respawns faster: up to 40% shorter at a 3000 gold gap. Event `tithe`, banner from 100 gold.
- Crown surge (`ECONOMY.surge`, sudden death): from 8:30, before each wave, the team ahead (lane buildings standing, then net worth, then kills; `rules.leaderTeam`) sends waves with +50% HP and damage and double damage to buildings; the other Crownstone opens and takes +50% from the team ahead. Event `surge`, banner "Crown surge".
- Lantern wells and Beacon stones (`game/content/objectives.js`, positions as data on the river line x = z, mirrored through the map centre). Wells light at 2:00 and every 2:00 after a take; a team that holds one alone for 5 s takes it: Wellglow (+12% damage, +40% regen, +2 vision, 75 s) on its heroes within 10 tiles and 100 gold to the heroes inside. Beacons open at 1:00; a 6 s hold takes one: a sight unit (`beacon-light`, vision 10) for the team, 100 gold, a 20 s lock. Both teams inside: the count stops; nobody: it drains. Events `objectiveLit` and `objectiveTaken`; `rules.objectiveInfo(k)` and `state().objectives` for the HUD and minimap.
- Bots (`game/bots/objectives.js`): `objectiveGoals` scores each objective for a team; `createObjectiveBots` sends the best free hero (not fighting, not on the boss, a defence or the guardian, health over the tier's bar) within the tier's walk to each goal, Normal and Hard up to 2 at once, 15 to 20 s before a well lights. While its brain fights, the brain's commands stand, so the hero fights for the spot. It runs after the brains on the same command list; the wiring is one line in `bots/index.js` (P4C's file).

Fix round (critic R4): a lit well the enemy is filling scores 1.1, so the team answers it before the other well (the Ford well, far from Cindermaw's lair, was contested in 18 to 26 of 40). Wells and stones take 8 s to hold (5 and 6), so the other team has time to arrive. Each hero inside gets XP when one is taken (well 100, stone 60), so a trip does not cost the levels a lane gives. A second hero sent to an enemy-held well helped the wells but cut the stones below 60% in 3v3, so it was dropped. Ember Tithe is softer: 0.15 a gold of gap, at most 400, respawn cut at most 15%. A control run with the tithe and the respawn cut off gave the 5v5 leader 63%, so the comeback rules do not decide that number. Level target: D3 (set by the user), level 12 by about 8:00 for the median hero. The R3 carry-over's 9:00 left most 3v3 heroes short of level 12 at the end (perLevel 28 and 30 were tried); heroes who do reach it reach it near 7:05 to 7:20 whatever the curve.

Check: `qa/hollow-crown/objectives.test.mjs` (rules and the layer) and `qa/hollow-crown/objectives.mjs` (bot matches: time-limit ends, contests, the leader's win share, the kill gap, levels, gold by source; `feed` mode for a hero that only feeds).

## Battlefield info and kill moments (R4 P4E, findings M-INFO, M-MOMENTS, the R4 carry-over)

Sources: the tooltip and inspect-panel patterns in Jesse Schell, "The Art of Game Design" (2nd ed., lens 'Feedback'), and the Game UI Database (gameuidatabase.com) entries for hover inspect cards in real-time strategy games: information follows the cursor at once, a modifier keeps it, and the numbers sit next to the thing they describe. Kill callouts follow the "moments" idea in Tynan Sylvester, "Designing Games" (2013), chapter 4 on events: a short line and a sound mark a rare swing. No rendering technique is built here; every part is drawn with engine/ui (`imgui.panel`, `bar`, `label`, `tooltip`) in palette colours. No callout words, layout or sound are taken from another game.

How it is built:
- Hover card (`game/view/inspect.js`, `game/ui/card.js`): main.js picks the unit under the mouse at the end of each match frame (not over the HUD, not on touch), so the card is drawn on the next frame. It shows name (relation colour), level, HP bar with numbers, mana, DMG ARM RNG SPD, items at 8 px, net worth and the status strip. Ctrl or Alt + left click emits a `pin` action in `engine/input/actions.js` before the attack branch; a plain left click still attacks. On touch the card shows the player's attack target.
- Status strip: the sim's status slots (16 a unit) read through `ctx.statusDefs`; `STATUS_TEXT` in `ui/text.js` gives each status a short label or hides it (item statuses are hidden). Debuffs first, then by time left; a red frame for a debuff, a green one for a buff, whole seconds in the number font.
- Tooltips: ability and item slots under the pointer call `ui.tooltip` (id `hud:tip`) last, over every panel, kept in the safe area. The text is cached per ability and rank: name, line, CD MANA RANGE, DAMAGE (or HEAL, SHIELD, CHANNEL) from the ability data.
- Moments (`game/view/moments.js`): chains within 10 s by one hero (double, triple, quad), a shutdown on a hero with 3 or more kills since his last death, and a team wipe once until that team respawns (teams of 2 or more). Callouts: "Two lamps out", "Three lamps out", "The lane goes dark", "Flame snuffed", "Hearth gone cold". Moment banners jump the queue and carry the killer's name; each kind has its own patch stack in `game/audio/index.js`, then the music sting.
- Feed heads: native 12 px heads painted into the free atlas band at y 224 (lit) and 240 (dimmed), not scaled 8 px heads.
- Carry-over: the Lights setting keeps the nearest N lights (main.js wraps `lighting.setLights`); the top-bar score is the sum of the K column (team kills by towers and creeps stay in `m.teamKills`); result columns are as wide as their widest value plus 8 px; the phone HUD folds the items under 700 css px of safe height and sizes the head rows to the teams. Fix round: the phone HUD is measured as the union of screen rows that lasting HUD blocks cover (panels and touch controls; not the feed, banner, hint or cancel), over the screen height, in portrait. To fit 30%, portrait has two bands only: the top band holds the minimap (at most a fifth of the width), the score (it drops the next-mood clock under 72 UI px; the dial still shows it), the enemy heads over the ally heads and pause; Hold Fast and shop sit at the right end of the hero strip row; under 600 css px the attack button is as tall as Q W E R. When the score and both head rows do not fit (a 5v5 at 320 px) the heads go in one row under the top band.

Check: `qa/hollow-crown/info.test.mjs` (node) and `qa/hollow-crown/info.e2e.mjs` (browser, 1280x720 and a 390x844 phone); `mobile.e2e` measures the HUD share of the area; `info.e2e` measures the share of the height at 390x844, 360x640 and 320x568.

## The world: void, roads, lamps, trees (R4 P4F, findings M-VOID, M-SURFACES, M-LAMPS, M-TREES)

Sources: Thatcher Ulrich, "Rendering Massive Terrains using Chunked Level of Detail Control" (SIGGRAPH 2002 course notes): the skirt that hangs round a terrain chunk so no gap shows past its edge; here the skirt is a wide apron of land. Kevin Lynch, "The Image of the City" (1960): people find their way by landmarks, nodes and edges, so lamps mark towers, path mouths, bridges and the central avenue instead of lining every road. Paul Brunt, proctree.js: one tree recipe with a seed gives many trees. The pixelcore skill references (scenes.md "createPlanks" and "a lamp body"; surfaces.md "boards"): a deck is many boards with their own shade and small gaps, and a lamp is a small emissive core inside a darker body. Nothing is taken from another game.

How it is built:
- Why the clamp failed: the camera follows the hero (the centred-camera rule, user 2026-12-11). `game/view/camera.js` only clamps a free camera; a followed camera keeps the target on the map, so near the edge half the view was past the map and showed the clear colour #0b0e24. The fix is not a clamp (that would break the centred rule) but land past the edge.
- Apron (`game/content/map/scene.js`, `buildApron`): a 32-tile band round the map, drawn only (the level, nav and walk layers are unchanged). A ring of half-tile cells copies the map's edge heights, so there is no seam, then a 1-tile grid falls off with smoothed edge heights, value-noise hills and the river carried on past the edge. Ground uses the nearest place's wild material (built roads and plazas turn to moss or ground). Props (pines, rocks, reeds) fill it on a jittered 2-tile grid, thinning with distance. Chunks of 64 tiles (`map-apron-*`) are culled like the map's chunks.
- Map terrain chunks grow from 32 to 64 cells (16 to 32 tiles), so the apron and the pine variants do not raise draw calls by more than 10%.
- Plank road and bridge (`props/_planks.js`): one box per board with a hashed shade from 4 wood colours, a small lift, about 15% short boards, gaps of 0.05 and two stringers. A board is one colour per face, so the deck reads as boards at 9 to 14 px a tile.
- Lamps (`tools/map/build-map.mjs`, `lights()`): 205 lane lamps every 4 tiles are replaced by 67 at landmarks: each tower, each jungle path mouth on a lane, the lane exits from the bases, the two corner bridges and the Crownfall avenue. The Crownfall avenue lamps stand 0.4 tiles inside the road edge, so their pools fall on the paving (on the verge the warm light turned the grass green at the pool rim: `dusk.e2e` halo). The lamp head (`lamp-post.js`) is an iron cup, a dim wick and a 0.2-tile flame core under a narrow cap, so the core is open to the 50 degree camera and draws as 1 to 2 px of the brightest warm palette colour.
- Pines (`props/pine.js`, `pineVariant`): 4 seeded variants beside the R3 pine, which keeps about half the trees (3 to 5 tiers, height, spread, droop, sides, needle shade, a slight lean). `pineAt(x, z)` picks one by a hash of the position, so a stand keeps its look from match to match and can be remembered.
- Pockets (carry-over): `tools/map/smooth.mjs` opens wall notches and L stairs within 3 tiles of (83.5,114.5), (44.3,13.5), (25.4,98.5) and (31.1,43.0) and their mirrors, never next to props, buildings, water, the map margin or another region; `tools/map/rebuild.mjs` runs build, smooth, pocket fill and way widening and writes `ardenmere.json`. The prop scatter is the R3 scatter (the holder stream is separate).

Check: `qa/hollow-crown/world.e2e.mjs` (`ONLY=void,planks,lamps,draws`): void share at 8 edge spots at 1280x720 and 844x390, plank colours in the prop's own pixels, lamp count and cores at night, pine variants and draw calls on a 16-tile grid against the measured R3 baseline. `bot.mjs stuck` for the pockets.

## Items, builds and shop access (R5 P5B, finding M-ITEMS)

Sources: the 13 new item icons are 8x8 masks drawn by hand in the palette and doubled with Scale2x (Andrea Mazzoleni's EPX variant), the method art.js already uses. No new rendering technique. Counter roles (anti-heal, dispel, armor break, detection, mobility) are general lane-battle design, with names, numbers and looks of our own; nothing is taken from another game.

How it is built:
- Items (`game/content/items.js`): 25 items. Each finished item costs its parts plus a fee. `BUILD_LINES[hero]` holds 3 lines of 5 core items; `lineFor(enemies)` picks steel, arcane or mixed by the count of enemy attack and spell heroes; `buildFor` adds 2 extras without repeats. A hero without its own lines takes its role's.
- Actives and statuses (`game/content/item-actives.js`): Ashen cuts heals by 40% (rules wrap `onHeal`), Rust takes 4 armor, Tidecall does a strong dispel and a 150 shield, Skipstone blinks 6 tiles, Kilnplate gives allied heroes 6 armor, Glimmer Dust reveals hidden units.
- Waystone (`game/rules/index.js`, `ECONOMY.waystone`): a 3 s channel within 4 tiles of an own outer tower opens buying there; walking more than the range plus 1 away, death or the tower's fall closes it.
- Economy (`game/content/economy.js`): tower shots on heroes are 60% at level 1 and +8% a level; XP flows while dead and 50% faster a level below the top hero; `xpToNext` base 60 and 54 a level.

Check: `node qa/hollow-crown/items.test.mjs`; `node qa/hollow-crown/economy.mjs 12 tiers 1 --objectives`, `economy.mjs 10 player 1`, `economy.mjs tower`.


## Draft, pick numbers, objectives in the world and night reading (R5 P5C)

Sources:
- Draft: the snake pick order (A, B, B, A, A, B ...) used in sports drafts and school-yard picks. Roles fill first, then the best free hero. Names, heroes and rules are our own.
- Wells and stones in the world: our own prop recipes in the existing voxel prop builder. No new rendering technique.
- Night fog floor: a luma floor on unknown fog, lifted toward a cool blue. The palette pick then dithers it with the ordered dither the composite already uses (Bayer 1973).
- Lamp pools: the pool edge is broken with a per-pixel hash threshold (a dithered alpha edge, as in screen-door transparency), so a pool fades over a few pixels instead of a flat disc.
- Rain: measured only. The cap is 140 drops of 3 px.

How it is built:
- `game/content/draft.js`: `draftTeams({ playerHero, playerTeam, size, bans, rng })` gives two teams with no shared hero; `botBans`, `maxBans`, `matchDraft`, `rememberDraft` and `takeDraft` carry the bans from the pick screen through the loading card to `createMatch`; `abilityStats` and `statLine` give cooldown, mana, range and damage.
- Pick screen: one optional ban, an ability panel with the four numbers, and a compact layout below 190 low-res px.
- Loading card: both lineups and the bans line.
- `game/content/map/objective-props.js` and `game/view/objective-marks.js`: wells and stones stand in the scene; their colour follows the objective state.
- `engine/light/lightpass.js`: `FOG_FLOOR_NIGHT = 0.1`, weighted by night. `composite.glsl.js`: night shoulder 0.4, soft pool inner and edge picks.
- Fix round: the night fog floor lifted night by about 4 luma, so dusk fell under night + 5. `game/content/moods.js` raises the dusk key 2.4 to 3.3 for every place; Crownfall's own dusk factor goes 0.92 to 0.669, so its dusk key and the A-01 ring contrast stay as they were. A dusk fog floor was tried first and reverted: it cut the near-black count, and the dot-grid gate (per near-black px) rose over 0.3.
- Fix round, pick screen: a portrait phone takes the most columns (5, 4, 3) whose cards hold the longest name with 4 px of frame each side. A panel too short for two-line rows shows one line of numbers per ability, under the icons when there is room.

Check: `node qa/hollow-crown/draft.test.mjs`; with the server, `objectives-world.e2e.mjs`, `night-read.e2e.mjs`, `dusk.e2e.mjs`, `match.e2e.mjs`.

## Lantern flares and bot signals (R5 P5D, finding M-PINGS, the R4 carry-over bot fights)

Sources:
- The touch flare wheel is a marking menu: hold, then slide toward a choice, and lift (Kurtenbach and Buxton, "The limits of expert performance using hierarchic marking menus", CHI 1993). We use one level with three choices and a dead zone, so a still lift picks the middle one.
- The flare on the ground is drawn with the game's own decal rings, lines and a pooled light (engine decals and `sink.lights`); no outside rendering technique fit better. The shapes (falling ring, three spokes for gather, an X for danger, a chevron for on my way) and the colours are our own.
- Bot answers use the utility brain that is already there (Dave Mark, "Behavioral Mathematics for Game AI", 2009): a live flare adds a fixed score to the objective (gather 0.8) or to danger (0.8).

How it is built:
- `game/bots/signals.js`: the team signal bus on `ctx.signals` (one per match, shared by the player and both bot teams). `ping(team, type, x, z, from)` keeps a flare 6 s, refuses a second one from the same sender within 1 s or a fourth within 6 s, and emits `ping`.
- `engine/input/actions.js`: Alt + left click is gather (danger on an enemy unit), Alt + right click danger, Alt + Shift + left click on my way. Alt is read from the frame's own key events, so a quick Alt tap in one frame still counts.
- `game/ui/ping-wheel.js`: the hold wheel; `filter` removes the wheel's finger from the touch controls.
- `game/main.js`: the `ping` command, the flare draw and light, sounds (`PING_SOUNDS`), the minimap ping, the shop glow, the waystone button, the shop at the start of a match from the screens, and the practice hook for P5F (a guarded dynamic import of `ui/screens/practice.js`).
- `game/bots/index.js` `applySignals`: each bot takes the nearest danger flare within 14 tiles, else the newest gather flare within 40; `botDanger` sends a danger flare once per 12 s per team. `brain.js` walks to a gather flare and steps away from a danger flare until 16 tiles off.
- Fights (R4 carry-over, about 5 kills a Normal match): knobs `commit`, `edge`, `chase`, `homeHp`, `fleeRatio`, `gankHp`, `gankDepth`, `gankReach`, `fightLH` (`bots/knobs.js`). A gather flare turns off `commit` and `edge`, so the team's call comes first.

Check: `node qa/hollow-crown/signals.test.mjs`; with the site served, `ONLY=desk,touch,toast node qa/hollow-crown/pings.e2e.mjs`; `node qa/hollow-crown/bot.mjs 20 normal 1`, `bot.mjs 20 swap 1 [--tier hard]`, `bot.mjs 6 tiers 1`, `bot.mjs 8 order 1`, `bot.mjs 30 series 1`, `bot.mjs 30 idle 1`; `node qa/hollow-crown/objectives.mjs 40 normal 1 --size 3` and `--size 5`.

## Animation pass, teamfights and the frame budget (R5 P5E)

Sources:
- Attack shape: anticipation, a smear frame and follow-through come from Richard Williams, "The Animator's Survival Kit" (2001), and the smear frames of limited animation (John Hubley and Chuck Jones shorts). With no motion source (D5) we cut them from the pose tables: two anticipation keys before contact, one stretched in-between key that the animator holds into contact, and two or three recovery keys.
- Hurt flinch: an additive layer on top of the base clip, as in the additive animation layers of Unreal (Animation Blueprint "Apply Additive") and Unity (additive layers in the Animator). Ours is an upper body recoil in 5 keys: snap, hold, a small rebound past rest, settle (the impact, hold and overshoot of a hit reaction; Williams, "takes" and follow-through).
- Crowd rule: no outside source fit. The rule is our own; it keeps the team-coloured selection outline of strategy games (already cited in `engine/render/unitmarks.js`) for the player's hero and its target only, inside a crowd.
- Marks pass on Low (fix): split into two draws over different boxes, the usual cost cut of drawing a screen pass only over the bounds of what it can touch (light volumes and scissor rects in deferred shading; Hargreaves and Harris, "Deferred Shading", NVIDIA, 2004).
- Terrain cells (tried, reverted): fixed-size terrain blocks culled by their box (de Boer, "Fast Terrain Rendering Using Geometrical MipMapping", 2000).

How it is built:
- `tools/anim/shape.py` `finish(doc)` runs at the end of each pose generator. With P = 1/poseHz and H the hit time: anticipation 1 at H - 2.5P, the coil at H - 1.5P, the smear at H - 0.5P (70% coil to contact, limbs 90%), contact, then recovery. It is idempotent.
- `engine/anim/animator.js`: when an impact lies inside the coming hold, the key before it is shown until the impact, so the smear is the one pose before contact.
- `game/view/scene.js`: `recallEvent`, the flinch on hp drops, `markCrowds()` each frame (off with `setDraw({ crowd: false })` for checks), and the LOD map for `renderer.setUnitLod` (Low).

Check: `node qa/hollow-crown/anim.test.mjs`, `node qa/hollow-crown/scene-anim.test.mjs`; with the site served, `teamfight.e2e.mjs`, `fighters.e2e.mjs`, `perf.e2e.mjs`, `unit-lod.e2e.mjs`, `hitfeel.e2e.mjs`.

## Practice, profile and the colorblind cue (R5 P5F)

Sources:
- Team cue: WCAG 2.2 success criterion 1.4.1 (Use of Color): colour is not the only cue, so enemy rings get notches. The two cue colours are the blue and orange pair of the Okabe-Ito palette (Okabe and Ito, "Color Universal Design", 2008).
- Practice: no single outside source fit. The steps are our own "do one thing, then the next" list with a target ring and off-screen edge arrows. The rings are dashes drawn in UI space from projected world points.
- Profile: plain localStorage JSON with a version and a cleaning pass, as in the MDN Web Storage guide.

How it is built:
- `game/ui/screens/practice.js`: `createPracticeGuide(m)` is pure and runs in node; `startPractice(app, params)` starts the match and returns `{ update, draw, end }` for main.js.
- `game/meta/profile.js`: `profile()` singleton; result.js records a match once.
- `game/ui/team-cue.js`: `createTeamCue().decals(vw, team, self, out)` adds ring decals.

Check: `node qa/hollow-crown/practice.test.mjs 10`, `node qa/hollow-crown/meta.test.mjs`; with the site served, `meta.e2e.mjs`.

## R5 integration

- Lamp pool dither (P5C) kept, but the hash only raises the pool threshold (`POOL_INNER + hp * POOL_SOFT * 0.5`), never lowers it. Below `POOL_INNER` the pool value is not stable under a whole-texel camera shift, and the lowered threshold flipped 680 pixels in `shimmer.e2e`. Source: the same screen-door (hashed alpha) edge P5C names; no new technique.
- Dusk key 3.8 (was 3.3), Crownfall's dusk factor 0.581 (was 0.669), so Crownfall's dusk is unchanged. The live-match night check in `fighters.e2e` measures dusk 5 luma over the lifted night.
- Icons and heads for Pell, Hesper, Fenna and Ossery reuse the existing 8x8 icon shapes and the head shape kit in `ui/art.js`, in each hero's faction colours. No outside source.

## R6 P6B: side balance and blocked orders

- Side bias. Ardenmere is point-symmetric, so every per-team rule must be too. Two things were not: team 1's lane goal (a Crownstone on a whole tile) fell one nav cell off the mirror of team 0's, and equal routes in the flow field went to whichever cell the heap popped first. The goal now takes the cell on the map centre's side of an edge, and ties go to a fixed move order that is turned round for team 1. Source: the flow field tiles of Emerson ("Crowd Pathfinding and Steering Using Flow Field Tiles", Game AI Pro, 2013), already used for the repair; the tie rule is our own. Units also spawn facing +z, so team 0's waves stood turning; the bot layer faces new creeps along their lane field until the rules set the yaw at spawn (requested from P6C).
- Rejected: reading neighbours at their start-of-tick positions in move.js steering, and summing the overlap pushes before applying them. Both make the two teams' crowds more alike, but they broke the 120-unit crowd checks in sim.test.
- Blocked orders: no rendering technique. The "Can't go there" mark is a ground ring decal and a plain panel, as the existing hint and refusal lines.
- Fix round (play must matter): bots stood more than 20 tiles from any enemy creep about 65% of the time, so creep waves met no hero and did 99% of the building damage. Normal and Hard now send heroes back to a creep push on any building before 4:00 (only base buildings after) and hit buildings their creeps tank. This is the usual MOBA rule of thumb that a lane without a hero loses its wave; no outside source fit the knob values, they are measured. A longer lane defence (to 6:00) helped the idle and kill-leader gates but cut the 6:00 leader's wins at 3v3 from 33 to 24 of 40, so it stops at 4:00. The rest needs the rules to weigh heroes in pushes (P6C).

## Earn your power, buy once (R6 P6C)

- Cause of the R5 idle hero at level 12: passive XP of 4.1 a second, also while dead, plus a catch-up of 100% more passive XP a level below the top hero. An idle hero was always the furthest behind, so it got the most. The catch-up now multiplies only XP from play (creeps, camps, kills, Tithe, objectives), and passive XP is 1.6 a second, none while dead. Gold catch-up likewise is a % on gold from play for the team behind (`gold.catchUp`: 15% a 1000 past 200, at most 40%), not passive gold for every hero of that team.
- Creep XP x1.8 and gold x1.33 (`units.js`), last-hit XP share 0.5, curve 60 + 50 a level, so active heroes keep the D3 level-12 time.
- Last hits: about 18 enemy lane creeps a hero die with that hero within 10 tiles in a Normal match, and bots take about a quarter of them. Waves every 20 s, bigger waves, faster camps and halved creep-on-creep damage left last hits at 5.5 to 7 a hero (and the halved damage shortened matches to 7:37). The bands need more lane time and last-hit play from the bots (P6B).
- Phone double buy: the HUD model reads the rules every 6 ticks, so for a moment after a buy the shop saw the old bag and gold, and a second tap (a tap on a selected tile bought) bought again. Now a tap only selects, BUY buys, and the shop offers no buy until the bag or gold it sees has changed (at most 20 draws). The Sell tile returned slot + 1 and main.js passed it to `rules.onSell` as a bag index, so it sold the item to the right; it now returns the index.
- Prior art: none needed; no rendering technique in this package.
- Fix round (R6 critic). Level 12: within a match the levels were close, but between matches the level-12 time ran from 5:33 (a farm-heavy match) to past the end (a slow one), and about a fifth of matches end before 7:40. So a median in the band left a quarter of heroes short. XP from play now follows a pace: the hero's XP is compared with XP_TOTAL[12] x (t / 465 s) ^ 1.7 (level 5 near 2:30), and a hero behind it gets 1 + 5 x the gap share more, from 0.4 to 5 x, from level 5. With the catch-up a level below the top hero, the boost is at most 8 x, and only for a hero that was more than 14 tiles from its fountain in the last 30 s: without that, an idle hero by a sieged fountain reached level 12 at 8:00 on a 25 x boost. The pace is the rubber band of racing games, applied to XP; the curve is our own.
- Kill gap: two even teams with about 13 kills a match differ by about 2.9 by chance, so the gap needed a real pull back. Rally: the team behind in hero kills takes 12% less damage from enemy heroes for each kill behind and deals 12% more, at most 60%. The Tithe pays gold for a kill on the leader; Rally acts in the next fight. Kill gap 1.0 to 1.9 in the tier runs (HEAD before: 3.2 to 4.6).
- Last hits stay open: about 600 lane creeps die a match, but bot heroes stand within 6 tiles of an enemy creep only about 15% of the time; with creep-on-creep damage x0.3, faster waves or faster camps, last hits stayed at 5.6 to 7.7. This needs bot lane time (P6B).

## A second way to play: Drawn Lots (R6 P6E)

- Choice: of the two R6 options (an original 3v3 short map, or an all-random mode), P6E builds the all-random mode. A second map needs its own layout, places, objectives, props, nav patches and bot lanes, and most of those files have other owners this round. Drawn Lots reuses Ardenmere, the draft path into `createMatch` (`picks`) and the loading card, so it is playable with bots now and inside the D3 rule.
- Rule: every hero of both teams is drawn from one shuffled roster (no hero on both sides), and the player's side is drawn too. There is no role balance on purpose: a lot can give a team three supports. The bot runs check that such teams still end matches inside 10:00 and leave no unit stuck. One redraw trades only the player's hero for an unheld hero, so the enemy lineup the player saw stays true. Both teams' bots play at the chosen tier.
- Wiring: the mode files do not edit the screen files of other packages. `installModes` adds the screen to `SCREENS` and a sixth row to the title `MENU` at boot; the title already returns `{ go: <row id> }` for unknown rows. Rows 0 to 2 keep their places for the checks. main.js keeps `mode` on the match and the result params; Play again and Change hero after a lots match open a fresh draw with the same tier and size.
- Prior art: none needed; no rendering or art technique. The screen reuses the existing widgets (panels, heads, buttons). Heads missing from the UI atlas (the six wave-2 heroes) show the hero's first letter.

## One truth on screen, nothing in the way (R6 P6F)

- Kill count: the sim's team score also counts heroes killed by towers and creeps, so the HUD read 15:13 while the K column read 11:11. The HUD, the scoreboard and the result now sum `heroInfo.kills` (`heroKills`). The rules score and its tie-break are P6C's; the request is in the P6F report.
- Result reason: `whyText` reads the end reason, the winner and the end state. Fix round: `endState` counts the same buildings as the rules' time tie-break (`hardStop`: tier above 0, the Crownstone included, the fountain and shop left out) and sums their health share in the same order, so "Time: more buildings kept, a to b" shows the rules' numbers. The last key of the rules is their team score, which also counts heroes killed by towers and creeps; `whyText` names kills only when the hero kills (the K column) put the winner ahead, and says "Time ran out" otherwise, until P6C counts only hero kills. The veil is one flat color over the whole frame, so the world behind is dimmed evenly; the dark bands the critic saw came from the world at night, not from the veil.
- Boxes: one toast row in the HUD band for refusals and the tower warning, and the pinned card moves below any box from last frame's widgets (`CARD_AVOID`). Source: the "safe area and HUD band" layout of mobile game HUDs (Apple Human Interface Guidelines, "Layout" and "Designing for games"); no rendering technique.
- Tower warning: warn when a hero under level 3 is within 4 tiles of a tower's reach and getting closer, the first time always, later only without creep cover and 12 s apart.
- Pick screen: on phones the tier rows lose their label rows (the row name sits left of its buttons, keeping one id per tier button for the checks), a phone on its side lays the cards eight a row across the full width, and a short info panel puts the name and role on one line, so the four number lines fit.
- Motion critic: a script, not a person, so it is independent of the clip author's judgement only in that it reads the animator's shown poses against fixed numbers (the R1 CR-motion pass bar and the P5E done-when). Sources: Williams, "The Animator's Survival Kit" (anticipation, smear and settle), as in P5E's shape.py. Ranged aimed shots (Sela, Dace, Quill) keep a small swing by design and score 8.6.

## Fine pixels (user 2026-12-13: "Make the graphics look better. They're too pixel.")

The low-res target was about 240 rows (1280x720: 427x240 at 3 device px a texel; 1920x1080: 216 rows at 5), so a texel was 3 to 5 screen pixels and the scene read as chunky.

Sources. Sharp-bilinear upscaling: libretro `glsl-shaders` `interpolation/sharp-bilinear` (Themaister), the same idea as t3ssel8r's pixel-art texture filtering and Cole Cecil's "Scaling pixel art without destroying it": inside a texel the colour is flat, and only the device pixel that straddles a texel edge mixes the two texels by area. Higher internal resolution under a pixel look with the camera snapped to texels: Square Enix's HD-2D (Octopath Traveler: pixel-art characters in a higher-resolution lit 3D world), and t3ssel8r's "3D pixel art rendering" (whole-texel camera snap plus a sub-texel shift of the upscaled image), which the camera already followed.

What changed.
- Pixel size `fine` (`engine/render/size.js`), the new default. The classic scale B (whole number, about 240 rows, unchanged) stays the base unit: the UI scale, the zoom steps (`CONFIG.zoomPxPerTile`), the phone camera fit, bars, hit numbers and the effect pen are measured in base texels. Fine draws D = 2 texels for each base texel, so the frame keeps the same framing with 4 times the pixels: 1280x720 draws 854x480 at 1.5 device px a texel, 1920x1080 768x432 at 2.5, 2560x1440 854x480 at 3. D is in quarter steps, at most B, and the fine target is capped at 440,000 texels (a 390x844 phone at DPR 2: D 1.5, 390x844 texels at 2 device px).
- Upscale (`shaders/upscale.glsl.js`): sharp-bilinear with four `texelFetch` taps. A whole-number scale with no sub-texel shift gives exactly the old nearest image. At 1.5 or 2.5 every texel keeps one size on screen (no 1-2-1-2 columns), and the sub-texel camera shift moves texel edges by fractions of a device pixel, so a pan glides.
- The pixel camera multiplies its tile size by D (`renderer.createCamera` passes `detail`), so `pxPerTile` is in texels and the zoom steps stay in base texels. The character scale reads the base tile size. Bars and hit numbers are laid out in base texels and drawn round(D) texels each from their anchor (`worldui.js`), particle sizes are base texels times D (`uPix` in the Frame block), and the effect pen steps in base texels, so heroes, bars, numbers, cast glyphs and sparks keep their size on screen. One-texel lines (unit outlines, rims, foam, ground marks, the glow reach) become half as thick on screen; at 1280x720 an outline is 1.5 device px, at 1920x1080 2.5.
- Low graphics keeps D = 1 (`LOW_DETAIL`): fine on Low cost 72.5 ms a frame in the software perf run against a 52 ms gate (classic 37.5 ms). High at 640x360 went from 60 to 104 ms in SwiftShader (4 times the pixels); real GPUs decide (D10).
- Settings: `pixelSize` options fine, small, medium, large; default fine. A save from before settings version 2 that kept the old default medium moves to fine once; a later choice of medium is kept. `large` keeps the chunky look.
- Checks: under `?test` the game keeps the classic medium grid unless `?pixels=` names one, because most browser checks count low-res pixels tuned on that grid. style, light, ground and mobile ask for `pixels=fine`; style measures unit heights in base px (low-res px over D). shimmer.e2e pans a 1280x720 fine canvas (scale 1.5) and checks that static texels and the interior device pixels of every texel follow the shift exactly.

Not done here: the hard fog-of-war edges (tile-sized stairs where vision blockers cut the discs) and the lamp glare are unchanged; they need their own pass.

## Hero readability (playtest 2026-12-13: "Make it easier for me to see who the heroes are.")

In a fight the heroes were small figures among creeps of the same size, with bars of the same colour. The player could not tell which figure was their own hero, which were allies or enemies, or which hero each one was.

Sources. Nameplates over units and team outlines are common in lane battle games. League of Legends draws a champion's name over its health bar and team-coloured outlines on hover. Dota 2 draws the player's own hero bar in another colour and shows the hero row at the top of the screen. WCAG 1.4.1 (Use of Color) says colour must not be the only cue. So the team ring also differs in shape (the colorblind cue's notches), and the labels have a second colour pair. The label layout (priority, then a few candidate places, then a short form, then fade) is a small greedy label placer, after map label placement (Christensen, Marks and Shieber 1995, "An empirical study of algorithms for point-feature label placement"); none of those sources had code that fit the texel renderer, so the code is new.

What changed.
- Name labels (`engine/render/worldui.js`): every seen hero's bar gets its first name in capitals, in a new 3x5 letter set (M and W 5 px wide, N 4), on an ink plate in the team colour. Own hero gold, allies green, enemies red; with Colorblind on, blue and orange. The player's own label has a gold frame and a small gold marker pointing down. The letters are at least 12 css px tall on every screen (`uiCam.lpx`; 15 css px at 1280x720 and on a DPR 2 phone). Labels are laid out after all bars, by priority (own hero, the attack target, enemies, allies). Each label takes the first free place of: centred, half a plate left, half right, one plate higher. If none is free, it tries the same four places with the 3-letter form. If none of those is free either, it draws the 3-letter form at 40% alpha. Every plate stays inside the view. A hero whose bar is off screen, or who is in fog (not alive in the mirror), gets no label. The layout uses typed arrays and allocates nothing a frame.
- Team ring (`game/ui/team-cue.js`): the team cue now runs in every match, not only with Colorblind on. Each hero other than the player's gets a ring of radius 0.85: green with no notch for allies, red with four notches for enemies (blue and orange with Colorblind on). Creeps get none.
- Night halo (`shaders/unitmarks.glsl.js`): at night (night plus half of dusk at least 0.5), a pixel just outside a hero's silhouette takes the team mark colour, so heroes keep a one-texel rim against dark ground. Creeps get no halo.
- Hero size (`game/content/scale.js` `HERO_STAGE` 1.15): heroes draw 15% taller on stage than their display height. The median drawn height is 1.75 tiles for heroes and 1.10 for creeps (x1.59; before x1.38). Their collision does not change.
- HUD heads (`game/ui/hud.js`): on desktop, hovering an ally or enemy head shows that hero's card. A click pins it, and a second click unpins it. A gold box marks the hovered or pinned head. On touch, a tap on the head rows opens a hero list ('roster'). It has two columns, allies (own hero first) and enemies. Each row shows the head, the name in the team colour, the role, L and the level, YOU, DEAD with seconds, or NOT SEEN. Rows are at least 44 css px tall. A tap on a row shows that hero's card and closes the list. A tap outside closes it. The HUD height does not change: the list is an overlay.
- Card (`game/ui/card.js`, `game/view/inspect.js`): the hero card names the role under the name ('BRUISER, THE ROOTFIST' on desktop, 'GORRUM BRUISER' on a phone). A hero picked on its head keeps a short card while dead or in fog (DEAD 12S, NOT SEEN).
- Fix on the way: scene.js coloured bars by `team === 0`, so a Veilwood player saw their own team's bars as enemies. Bar team is now relative to the viewer.

### Hero readability in a real fight (critic fix, 2026-12-13)

The critic played seed 7 and staged the fight with the HUD's passing boxes up. The labels were there but hard to read. Banners (First Blood, Ember Tithe), the move hint, the item hint and the unit card sat in the middle of the screen, where the follow camera keeps the player's hero. On a landscape phone almost every label was under one of them. Hit numbers drew over the player's own label ('BR568OC'). In a clump, plates stacked up with nothing tying them to their heroes.

Sources. Greedy point-feature label placement with candidate positions and leader lines for displaced labels (Christensen, Marks and Shieber 1995; leaders as in cartographic callouts). The HUD boxes moving off the player's character follows the common "keep the play area clear" rule for transient notices in action games (League of Legends and Dota 2 put notices at the top edge, never on the player's hero). No code fit the texel renderer, so the code is new.

What changed.
- The passing boxes move off the player's hero (`game/main.js` `dodgeSelf`): the own label plate with its marker, down to the hero's feet, from the last frame, is a zone no move hint, item hint, banner or unit card may cover. A box over it, or over another hero's label place, takes the nearest free place: above or below the hero, another label place or a box placed before, at its own x or beside the hero or beside a fixed HUD block. Free means off the hero, the boxes placed before and the fixed HUD (head rows, panels, touch buttons); a place that also keeps off the other heroes' labels wins. A box keeps its last place while that is free, so it does not hop as heroes move. With no free place it stays where the layout put it.
- The labels keep out of the HUD (`worldui.js` `setLabelKeepOut`, `renderer.setLabelKeepOut`): main.js gives the fixed HUD, the kill feed's lines, the tooltip and the passing boxes of each frame (css px), and the next frame's labels do not take a place under them. The player's own label only keeps out of the fixed HUD; the passing boxes move for it, so the two never chase each other.
- More places and leaders: a label tries centred, half a plate left or right (the plate keeps a label pixel over the bar), one plate higher, higher and half left or right, a whole plate to the side, two plates higher, higher and a whole plate to the side, and last under its bar over its own head; then the same with the 3-letter form; then faded. A plate away from its bar gets a leader, a 1 px line in its colour on an ink edge down to the bar. A faded plate never covers the player's own plate (it takes another place, or none). Plates keep a label pixel apart, the own plate's frame and marker included. Labels draw last, lowest priority first, so the own plate is on top.
- Hit numbers move off whole plates: a number that would sit on a plate moves up over it (over the own marker too). The numbers draw before the labels.
- Checks: `heroes-read.e2e.mjs` stages the same fight with the move hint, the item hint, a First Blood banner and the pinned card up and hit numbers flying, and checks at the three sizes that no HUD widget covers the own label, no HUD widget or hit number covers a whole label, every label is over its bar or has a leader (and stays within a few plates of it), and every seen hero on screen has a label. `__hc.numbers()` reads the hit number boxes of the last frame; `__hc.labels()` gives each label's leader and bar anchor.

