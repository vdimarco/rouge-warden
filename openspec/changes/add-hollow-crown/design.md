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
