## Context

Hairline is a hard sci-fi pixel metroidvania in WebGL2, no libraries, no build step. Read `games/hairline/docs/BRIEF.md` (authoritative), then `AUDIT.md` (2026-12-03; it overrides older docs), `BIBLE.md`, `SCALE.md`, `DEADCELLS.md`, `ART_DIRECTION.md`. Research is in `games/hairline/research/`. Most web pages could not be opened in full (the network proxy blocked many hosts), so sources below were seen as search results or read from code. Each entry says so.

The game changes dimension as you shrink: side (tier A), top down (tier B), 3D (tier C). One core, three view modules.

The setting is a failure analysis lab (audit A1). The die is a packaged sample that was opened and delayered. That is why bond wires, a strip of scribe lane and open space share one place. The art direction is the user's locked fal references in `games/hairline/refs/locked/`. The user's input preferences are in `BIBLE.md` section 17: keyboard, pad and touch share the same actions.

State on 2026-12-03: the engine modules and tools are built and tested in software WebGL. The page is a tech demo. No slice content exists. See `tasks.md`.

## Goals / Non-Goals

Goals:
- One renderer, one lighting system, one palette quantizer, shared by three views.
- 60 fps on a mid laptop, with a quality ladder.
- Hero readable at small size and distinct from every enemy by silhouette. The hero follows `refs/locked/hero_sheet.jpg`: 20 px wide in tiers A and B, 24 px in tier C (audit A2, A3).
- Every mechanic mapped to a real physical fact with a number.

Non-Goals:
- Biomes B4 to B7, tier D, the EUV source boss (stubs only).
- Bitmap sprite sheets for characters.
- Any external library.

## Decisions

Each rendering technique names its source. "Adapted" means we changed it. "None fit" is stated where true.

### D1. Low-res target with integer nearest upscale
- Render to 480x270, upscale by an integer factor with nearest filtering.
- Source: MDN "Crisp pixel art look"; Bevy `pixel_grid_snap` example; webglfundamentals pixelize Q&A (all in `research/webgl-pixel-rendering.md` section 1 to 2). Adapted: camera snaps to the pixel grid and the sub-pixel offset is carried into the final blit.
- Alternative: Texel Splatting (arXiv 2603.14587) for 3D. Not chosen yet. Read the paper before the 3D camera work (task 2.6).

### D2. Shapes as signed distance fields in the fragment shader, instanced
- Parts (capsules, rounded boxes, rings) drawn as instanced quads with SDF shaders.
- Source: Inigo Quilez, "2D distance functions" (iquilezles.org/articles/distfunctions2d); MDN `vertexAttribDivisor` and WebGL best practices.

### D3. G-buffer with MRT: palette row, normal and height, emissive, depth
- Source: MDN `drawBuffers`; Dead Cells: Vasseur, "Using a 3D pipeline for 2D animation in Dead Cells" (Game Developer, 2018) and 80.lv Motion Twin interview: normal map beside each colour, lit by dynamic lights, backgrounds redrawn as normal maps.
- Adapted: Dead Cells bakes normals from 3D renders. Hairline writes them from the shape depth, live. Background normals come from bevels of a distance field. Source for pixel normal methods: "Analysis and Compilation of Normal Map Generation Techniques for Pixel Art", arXiv 2212.09692; Game Developer "The Siege and the Sandfox" (hand-drawn normal maps).

### D4. Palette by ramp LUT plus ordered dither
- The G-buffer stores a palette row. The light level indexes a ramp LUT. A Bayer 4x4 pattern in low-res pixel coordinates dithers between steps. A final quantize guards stray colours.
- Source: Bart Wronski, "Dithering part three" (bartwronski.com); Lucas Pope on Return of the Obra Dinn (PlayStation Blog 2019-10-17; Alan Zucconi "Shader Showcase Saturday #11"). Adapted: for the 3D view the dither coordinates are world-space or a sphere map, as Pope did, so the pattern holds still when the camera turns. No canonical talk exists for ramp-LUT pixel lighting (stated in research); this is a common practice.
- Band rule (audit A4): the ramp steps are flat. The Bayer threshold is applied only when the light level is within a narrow band of a step boundary, about a quarter of a step wide. No surface is a full-area checker. Source: none fit for the band width. The idea is how pixel artists dither by hand: a short dithered edge between two flat colours, as the locked references show. The first build dithered across the whole step, which gave a 50% checker on whole surfaces (audit L2).

### D5. Outline from depth and normal jumps (4 neighbours)
- Big depth jump gives the outline colour. Big normal jump with no depth jump gives a 1 px highlight.
- Source: David Holland, "3D pixel art rendering" (davidholland.netlify.app, reproducing t3ssel8r); The Codec, "PixelArt" blog; ProPixelizer docs. For flat parts, an SDF inner outline (-1 < d <= 0) is used (Quilez).

### D6. Deferred lights with SDF soft shadows, SDF AO
- One full-screen pass loops over up to 8 shadowed lights and 8 more unshadowed lights. Shadows by marching a distance field (16 to 24 steps). AO from 4 to 6 SDF taps.
- Source: Inigo Quilez, "Soft shadows in raymarched SDFs" (iquilezles.org/articles/rmshadows); Ryan Kaplan, "Distance fields" (rykap.com/2020/09/23/distance-fields); RTSDF, arXiv 2210.04449. Room SDF built on the CPU by an exact distance transform; dynamic occluders by jump flooding: Rong and Tan, "Jump Flooding in GPU", ACM I3D 2006.
- Built state: the room SDF is the CPU exact distance transform (source: Felzenszwalb and Huttenlocher, "Distance Transforms of Sampled Functions", 2012, two passes of a 1D lower envelope of parabolas; named in `light/edt.js`). Jump flooding for dynamic occluders is not built. The occluder map is rebuilt on the CPU and uploaded each frame (audit E5: upload only on change).
- Alternatives named and not chosen: 1D polar shadow maps (Game Developer "Fast 2D shadows in Unity using 1D shadow mapping"; mattdesl "2D Pixel Perfect Shadows"). Radiance cascades (Sannikov; arXiv 2505.02041, 2408.14425) are the Ultra tier option, after the base ships.

### D7. Top down shadows and height lights
- Lamp at height Lz about 24 px. Tall objects cast shadows by similar triangles. Floor features get a 1 tap drop shadow from the height map.
- Source: none fit. This is our derivation (research/topdown-view.md section 6). Visibility polygon (Amit Patel, Red Blob Games "2D Visibility") is the optional fog-of-war tool.

- Round 4 (built): the plan view and the solid view use a key light. It is a screen space march over the height channel of the G-buffer, cut to ramp colours (2 colours darker, 1 at the tip), with a hard edge. Source: Natalya Tatarchuk, "Practical parallax occlusion mapping with approximate soft shadows", SIGGRAPH 2006 course (height field shadows), with the soft part removed. The whole-pixel step and the tip are ours. The point lamp of the first two lines is no longer used in the plan room.

### D8. 3D tier: instanced low-poly boxes, one shadow map, contact shadows
- A transistor is mostly boxes and prisms. One instanced mesh draws it. One 512x512 depth map for one light. Screen-space contact shadows of 12 to 16 steps. Baked AO.
- Source: research/view3d-and-transitions.md section 1. Shadow map: Lance Williams, "Casting Curved Shadows on Curved Surfaces", SIGGRAPH 1978 (the standard method; named from memory). Contact shadows: none fit; a short screen-space depth march toward the light, as commonly done. Orthographic 2:1 dimetric (26.565 degrees), as pixel art 2:1 lines give clean stairs (computed). No external source for the exact angle choice.
- Built state: the shadow map is tested. The contact shadow is built and not tested. Baked AO is not built.

### D9. Bloom in low-res space
- Dual filter blur, 4 levels, at 480x270 so the glow stays chunky.
- Source: Marius Bjorge, "Bandwidth-Efficient Rendering", SIGGRAPH 2015 (ARM); ARM blog on post-processing; Kawase (GDC 2003, not read).

### D10. Fixed step, integer-pixel collision with remainders
- 60 Hz step, interpolated render, per-tick input buffer. Positions are integers; sub-pixel remainder carried.
- Source: Glenn Fiedler, "Fix Your Timestep!" (gafferongames.com); Maddy Thorson, "Celeste and TowerFall Physics" (search snippet only); Celeste source `Player.cs` (read): gravity 900, max run 90, jump grace 0.1 s, half gravity at apex, corner correction 4 px. Swept AABB: Christer Ericson, "Real-Time Collision Detection" (memory).

### D11. Top down collision: circle versus tile
- Per-axis move, closest-point push out, 2 substeps for fast rolls, corner slip.
- Source: Jonathan Whiting, "2D Tilemap Collision"; Phaser Ninja `Circle.js` (both in research/topdown-view.md).

### D12. Procedural rigs: FK, two-bone IK, FABRIK, Verlet, springs
- Source: Aristidou and Lasenby, "FABRIK", Graphical Models 73(5), 2011; Thomas Jakobsen, "Advanced Character Physics", GDC 2001. Law of cosines for two-bone IK (standard). Springs: semi-implicit Euler (standard).
- Low Reynolds feel: Purcell, "Life at low Reynolds number", Am. J. Phys. 45(1), 1977: small tiers use damping ratio 1.0 or more.

### D13. Clips from reference video
- Extract frames with ffmpeg, mark joints, compute angles, compare by silhouette IoU.
- Source: Richard Williams, "The Animator's Survival Kit" (four walk poses, memory). The pipeline is ours.

- Round 4 (built, replaces the dual filter for halos): a halo is 2 flat rings. A seed pass and three spread passes (strides 4, 2, 1) carry a falling value from each lamp pixel. Source: Rong and Tan, "Jump flooding in GPU with applications to Voronoi diagram and distance transform", I3D 2006, in a max-plus form. The ring rule is ours.
- Round 4: light above 1 goes through a soft shoulder and the lit colour stops at the top ramp step. Source: Reinhard et al., "Photographic tone reproduction for digital images", SIGGRAPH 2002, used only above 1.
- Round 4: the dither band is at most 2 px wide (screen space derivative of the light value). Source: the common `fwidth` step edge; no single source was adapted.

### D14. Hit stop and shake
- Light 3, heavy 6, kill 8 frames. Trauma-squared shake in whole pixels.
- Source: Celeste `Freeze(0.05)` and `Freeze(0.1)` (read); Jonasson and Purho "Juice it or lose it" (2012); Nijman "The Art of Screenshake" (2013); Eiserloh "Juicing Your Cameras With Math", GDC 2016 (memory).

### D15. View transitions: the descent
- The shrink is one continuous log-scale zoom (the descent, `engine/descent/`), not a cut and not a plain dissolve. Each hop dives into one feature on screen (bond pad, then gate). The hero keeps its size on screen and the world grows around it. A ruler shows the real scale and counts down. The camera pitch turns during the zoom: side to plan (0 to 90 degrees), then plan to the dimetric 3D view. An exposure flash hides the palette and view swap. About 3 seconds, skippable after the first time.
- Hops (audit A5): the `SCALE.md` tier table. Carrier size 20x (2.0 um to 100 nm), then 10x (100 nm to 10 nm). Pixel scale 100 to 5 to 0.4167 nm per px. The user has not chosen a 1000x-per-step option. The first descent of a save starts with a lead-in shot of the hair.
- Gate (audit A6): a tier change in normal play happens only at a print port with the ability owned. Keys 1, 2, 3 are test mode only.
- Source: Charles and Ray Eames, "Powers of Ten" (1977): one continuous zoom with the scale shown at each power of ten. The infinite zoom in the user's video. Super Mario Odyssey 8-bit pipe (MarioWiki, GamesBeat) and Fez (Wikipedia, Game Developer "The dimensions of Fez") for a dimension change as a story beat. The log-scale timing, the ruler and the pitch turn are ours (`docs/DECISIONS.md`, "Descent"). The exposure flash as a swap cover: none fit; it is a common cut technique.
- Round 4 (built): the exposure flash is gone. The next tier shows before the swap in a window on the surface under the hero, and the hero is printed again part by part from the feet up. The first descent out of tier A opens with the lead-in shot of the hair (400 to 100 nm per px, 84 ticks before the 180 tick hop). Structures grow in by their size on the screen. Sources: "Powers of Ten" for the lead-in and the nested window; level of detail by projected size is the usual mipmap or impostor rule; for the stepped re-print with no alpha, none fit (ours).
- Built state: the descent module has tests (`descent.test`, `descent.e2e`, `descent.strip`) and the game uses it at a print port (`descent.game.e2e`). The 30 tick dither dissolve in `views/transitions.js` stays as a tool for test-mode view switches. Its mask is the Bayer pattern of D4.

### D16. Level assembly: hand-made rooms, concept graph, solvability by construction
- Source: Sebastien Benard, "Building the level design of a procedurally generated metroidvania: a hybrid approach" (Game Developer 2017, summary only); Spelunky solution path (Darius Kazemi, tinysubversions.com); Joris Dormans, "Adventures in Level Design" (PCG Workshop 2010). Validator (fixed-point reachability) is ours.
- Seed: mulberry32 (bryc PRNG notes). Test vector for seed 1: 0.6270739406, 0.0027357212, 0.5274470400.

### D17. Yield as room integrity
- P(clean) = exp(-A x D0). Source: Poisson yield model (textbook, `SCALE.md` section 5).

### D18. Testing in software WebGL
- A `?test` mode steps game time with a fixed dt, then reads pixels. Run Chromium with SwiftShader (`--use-angle=swiftshader --enable-unsafe-swiftshader --ignore-gpu-blocklist`). `window.__hl` exists only under `?test` (audit E2).
- Source: the repo's own QA (Gloam Downs `?test`, First Breath `--disable-gpu`), Chromium SwiftShader docs.

### D19. Rim light
- A 1 px band on the edge that faces the back light: pow(1 - N.z, 3) x max(dot(N.xy, L.xy), 0) x the biome accent.
- Source: none fit as a paper. It is the Fresnel-style rim term common in toon shading, adapted to the 2D normal buffer (`research/lighting-shadows.md`).

### D20. Quality ladder
- Three levels change shadow steps, AO taps, soft shadows and bloom levels. The pixel grid never changes. The ladder drops one level when the 30-frame average of the frame work time stays above 12 ms for 2 seconds.
- Input (audit E1): the work time of a frame (update plus draw, measured on the CPU side, or a GPU timer query where the browser has `EXT_disjoint_timer_query_webgl2`). Not the interval between frames. The first build fed the interval, which is 16.7 ms on a 60 Hz display, so every machine fell to Low.
- Source: none fit. Dynamic quality by frame time is common practice; the thresholds are ours.

### D21. Techniques with no source yet
- Palette fog for depth layers (far layers step toward the darkest biome colour): none fit; ours, after the F3 decision to replace blur.
- Bevels and rivets on metal from SDF edge normals: Quilez distance functions (D2) for the shapes; the bevel strip is ours.
- Halo colour in bloom (audit L4): the halo must keep the emitter's hue after palette quantize. None fit; solved in rounds 3 and 4 by picking the ring colours from the palette by hue (see D9).
- Cone light (round 4, side view lamp): a flat 2D cone in 2 or 3 steps with a pool ellipse at its end. The aim was a stepped stand-in for marched volumetric light (Wronski, "Volumetric fog", SIGGRAPH 2014). No source fit a stepped pixel beam; the falloff and the steps are ours.
- Plan hero as one drawing per facing (round 4): the 8 way character sheets of top-down pixel games. No single sheet was adapted.
- Solid hero limb shift (round 4): the depth term of the 2:1 dimetric projection, applied to limb records only. Ours.
- Solid view room (rounds 4 and 5): standard 2:1 isometric box construction with three tones per box (top, left, right). No outside source beyond that construction was adapted.
- Enemies in the views (round 5): rig animators per entity with flat pooled records for shots, rings and bars. Latch-up in the solid room is the stack of the room with emissive effects, because the boss rig is a flat front view. None fit; ours.
- Touch layout (round 5): a stick on the left and a button diamond on the right, each control at least 44 px (the usual phone target size, WCAG 2.5.5 and the platform guides). The portrait layout keeps the controls under the picture.

### D22. Round 6: tells, hit feedback, the attack token, the arcade machine
- **One tell language.** Every attack has a danger shape record (`game.tells`: disc, ring, line or box). The views draw it the same way in the side, plan and solid rooms: a 1 px outline in the danger colour `#ff4d4d`, a flat fill of that colour that grows with the wind-up, a white 2 px outline on the last 4 ticks, a blinking core line while it hurts. No dither and no alpha ramp: the fill is one flat step. Source: none adapted. The rule comes from the round 5 critic review (Play 1 and 4) and from the Dead Cells notes in `docs/DEADCELLS.md` (a player reads one threat at a time; wind-ups are long and loud). No talk, paper or open shader was used for the drawing.
- **Hit feedback.** A spark of 6 frames (2 ticks each, 10 to 14 px by hit strength) at the contact point, turned along the blow, on a dark backing for its first three frames; a white flash and a recoil on the enemy; 4 to 12 scrap chips and a short point light on a kill. Source: none adapted; the sizes are the critic's (Play 2). The light uses `tint: 0.35` so the floor keeps its hue.
- **Attack token.** One enemy is in wind-up at a time, a new wind-up starts 30 ticks or more after the last, and none starts in the first 90 ticks of a room (`TOKEN` in `engine/game`). The boss asks like the others; its latch does not ask. Source: the attack-token pattern is common in action games; no single source was adapted, and the numbers are the critic's (Play 3).
- **Latch-up in the solid room** is drawn with its own three-quarter rig (`latchup_tq`). The room's stack stays as scenery and as a wall. Whether it stays behind the boss is open (the lead decides).
- **Boss win check.** The win through the page is checked with the engine's bot at skill 0.9 on one seed, started in the solid room. It proves the path (tells drawn, three power cycles, the lot report, the save), not the balance.
- **Arcade machine.** Hairline is the last cabinet of the Action group in all four places of AGENTS.md "New games". The page gets the arcade's game list through a GAMES button (`data-switch`) on the top edge of the window, 64 x 44 px, hidden under `?test`. It does not pause a run: the page exposes no game state in normal play.
- How each is checked: `game.tells.test` (token and records), `play.e2e` parts `tells` and `boss` (danger pixels in each tell's box before the hit is live, a spark and a sound on the tick of a hit, chips on a kill, the win), `views.e2e` (the GAMES button at five layouts), `node qa/arcade/machines.mjs` (the machine in every view).

### D23. Round 7: the earned shrink (AUDIT A8)
- **The side area is three rooms in a line**: `side_a` (SCRIBE LINE, 4 foes), `side_b` (TEST KEYS, 5 foes), then `demo_side` (BOND PAD, the lamp and the stage) with the guardian and port P1. The side view builds any side room (`view.setRoom`); the stage drum, the lamp and the lit wall band belong to the room with the cone light only. The plain test page still shows `demo_side`, so the view tests and pictures do not change.
- **Back-wall hatches, not wall openings.** A hatch is a spot like a port: stand at it and press E. The rooms keep full pillars at both ends, so `demo_side` keeps the look of the anchor. Source: the back-door hatch of side-view action games (Castlevania-style doors); no single source was adapted.
- **The guardian is one of the four enemies with 8 times the health** and a second phase: at half health it sheds two foes (the particle cluster sheds killer particles; the upset cluster in the plan room sheds hot carriers). It has a named HUD bar. The scope stays at four enemy types and one boss. Source: the elite or mini-boss pattern of Dead Cells (`docs/DEADCELLS.md`: elites carry the rewards); none adapted in detail.
- **The key drops where the guardian falls**, on the floor. Taking it gives the ability, raises the banner (PRINT KEY P1 or P2), and after 50 ticks the descent of that port starts from where the hero stands. The first descent plays right after the pick-up, as A8 asks.
- **A new run owns no key.** `startRun` clears the abilities in the save. The hops seen stay, so a repeat descent is the 3 s cut.
- **The look down.** A locked port draws a small window into the next scale: over the side port a porthole of the plan scale (a cell-row edge, three copper traces with pads, one carrier running along a trace); in the plan port the pad itself is the window, with the fins of the solid scale and a carrier on a gate line. B1 colours only. Source: the "show the reward behind the locked door" rule of metroidvania level design (for example the Boss Keys videos on Metroid and Castlevania by Mark Brown); the drawing itself is ours, flat shapes with no outside source.
- **Length.** The engine's bot clears the side area in 33 to 37 s at skill 0.9 and 38 to 45 s at skill 0.5 (three seeds, fight time only). A player walks, looks and fights slower than the bot; the 2 to 3 minute target is an estimate from that and has not been timed with a person.
- **Each side room has its own set** (`SETS` in `views/side.js`); see D24 for the look.
- How each is checked: `qa/hairline/area.test.mjs` (rooms, hatch links, foes on free tiles, guardian health, one shed at half, the key on the floor, keys open gated ports, look-down colours) and `play.e2e` part `run` (two hatches with the run carried, the locked port and its message, the shed, the key, the descent to the plan room, a new run with no key).

### D24. Round 8: the side rooms against the anchor
The user said the first per-room art was bad, and chose to redo all three side rooms. Compared with `refs/locked/anchor.jpg`, the side view had a navy wall, grey flat far machines, no lit centre piece in two rooms, and thin pieces that read as noise.
- **The wall is a teal glow.** `WALL` is one step lighter (`#12303a` wall, `#1a4350` band, `#1f5a66` core) and the band under the lamp is 220 px wide with a 100 px core. The lamp cone is one step brighter (`#1f5a66`, `#2b7b86`, `#1596b8`) so it still shows over the core.
- **The far columns are round copper in shade**: a violet-dark body with a copper lit stripe, a 1 px highlight, a wide shaded side, three collars with a lit edge and bolts, and a dim teal window. They are about the value of the wall and warmer, so they read as dark shapes against the glow, as in the anchor. Mid stays brighter, then the level.
- **Every room has a lamp over a centre piece at x 320.** BOND PAD keeps the stage drum. SCRIBE LINE has a wafer chuck (pedestal, copper platter, a grey-white wafer with cyan scribe lines) under a scribe head on a gantry beam. TEST KEYS has a probe station (a block with a gold test pad and pilot lights, a probe card ring on two rods, and steel needles that meet on the pad). The platforms of side_a and side_b moved so no platform crosses the beam.
- **Room pieces**: wafer cassettes in SCRIBE LINE, copper tanks in TEST KEYS, thicker mid pipes in both, and fewer wall traces. The thin gantry, rail, racks, probe arms and pad grid of the first try are gone.
- Source: `refs/locked/anchor.jpg` for the composition (a lit centre shaft, dark copper columns on a teal glow, orbs by the centre); the machines are from fab equipment (a dicing or scribe saw chuck, a wafer prober with a probe card). The method is the flat-colour layers of rounds 5 and 6; no outside rendering technique fit better.
- How it is checked: `area.test` (each room has its own far layer, a lamp at x 320, its centre piece drawn, no platform in the beam, B1 and shared colours), `side.test` and `side.e2e` (the wall steps, the band, the value order far, wall, mid, level), and the pictures in `refs/round8/`.

### D25. Round 9: the tile look (user: "make it more inspired by cavestort")
The user asked for the side view to take more from Cave Story. We take its general traits and none of its art, names or levels: rooms that read as hand-built 16 px tiles, each block shaded by hand with a light top and left edge and a dark bottom and right edge, flat backgrounds of repeating dark panels, hard edges, no soft gradient.
- **The back wall is a grid of 32 px panels** (`PANEL`). Each has a light top and left edge and a dark seam at the bottom and right, in the wall steps. Some carry two bolts or a vent, picked by a fixed hash. The light under the lamp is in whole panels: two steps lighter near the lamp, one step in the band. The 2 px dither edge of rounds 6 to 8 is gone. To stay in the shape budget, a run of same-step columns is one fill, and the seams are long lines.
- **The level is tiled**: the deck face has a seam every 16 px (a dark line and a light line), the pillars have seams across them between the collars, and the platforms have a joint every 16 px.
- Kept: the B1 palette, the teal wall, the copper far columns, the lamp over each centre piece, the orbs and the motes.
- Source: the look of Cave Story (Pixel, 2004), studied as a game we know; a web search found no written breakdown of its tiles (community tile sheets and the cavestory.org resource reference are the nearest). The method is ours: flat shapes on the side view's layers.
- How it is checked: `side.test` (runs of panels in three steps, a dark seam on the right of every panel and under every row, a light edge on panels under step 3, no dither, no round corner), `side.e2e` (the steps by pixel, the hard edge at x 223 to 224, the shape budget of 1400), and the pictures in `refs/round9/`.

### D26. Round 10: closed rooms of tiles (user: "cave story")
After round 9 the user said "cave story" again: the rooms did not yet read as Cave Story. Its rooms are boxes of solid 16 px terrain: a ceiling and a floor of tiles frame the play space, and the platforms are chunky blocks. We take those traits and none of its art.
- **A ceiling of tiles.** Rows 0 and 1 of the three side rooms are solid between the pillars (`content/rooms.js`), so the hero can bump the ceiling. `views/side.js` draws it with `mass`: one dark fill, a lit line on top of each row, a dark seam and a lit edge every 16 px, and a dark pit in some tiles by a fixed hash. A 2 px shade line is under it. The collars of the pillars are in front of it. The slack cables of the near layer are gone.
- **Solid ground.** Under the deck slab is the same tile mass (it was a void with pipes and brackets, `buildUnder`, now removed). The colours stay `UNDER` (dark, lit, void).
- **Chunky platforms.** A platform is 12 px thick (`PLATE`, it was 7) with a dark seam and a lit edge every 16 px, so it reads as a row of blocks. The cyan strip under it stays, so it still reads as a platform the hero can jump up through.
- Source: the look of Cave Story (Pixel, 2004), as for D25. The method is ours.
- How it is checked: `side.test` (the ground and the ceiling: one outlined fill pillar to pillar, a seam every 16 px, lit lines, pits; rows 0 and 1 solid in each side room), `side.e2e` (the ground colours and seams by pixel, the ceiling at the top, the shape budget: 1397 of 1400), and the pictures in `refs/round10/`.

### D27. Round 10: easier fights and mouse aim (user: "its too hard, combat is weird")
The bot clears every side room, but the damage it takes adds up over the run: a novice bot took about 180 Integrity over the three side rooms, more than the hero's 100 and two 40 point flasks. A person plays worse than the bot. One cause of "weird" was found in the code: a left click swung the way the hero faced, not toward the cursor.
- **Mouse aim.** A left click on the picture is a point in the room (`views/game.js` sets `game.input.aimX`, `aimY` and `aimAge`). An attack that starts within `HERO.aimTicks` (8) of the click swings toward it: left or right of the hero in the side view, up when the cursor is more than `HERO.aimUpPx` (24) above the hero's middle and more above than beside it. In the plan view the swing goes at the cursor. Held direction keys win over the cursor. The solid room keeps the keys (its floor is turned).
- **A quick click counts.** `inputFromCore` counts a button that went down and up between two ticks for that one tick. Before, a click shorter than a frame did nothing.
- **Enemy damage is about 30 percent lower** (`DAMAGE`): particle dash 9, carrier dart 10, SEU strike 11, void bead 7, void pit 8. The boss rows stay: the boss is the skill check (`game.bot.test`: the novice wins under half, the moderate bot 40 to 70 percent in the shipped room).
- **Longer safety after a hit**: `HERO.hurtIframes` 40 (it was 30), so one burst cannot hit twice.
- **Shorter lodge**: a lodged particle slows the hero to 0.7 for 90 ticks (it was 0.6 for 150).
- **A taller side swing**: the box reaches `HERO.swingTop` (50) px above the feet (it was 40), so a low flier is hit.
- **The guardian** has `GUARDIAN.hp` 5 times the health of its type (it was 8). TEST KEYS has four foes (one SEU strike less).
- Kept: two flasks of 40. A third flask made the boss too easy for the novice and moderate bots.
- Source: none fit; the numbers come from the bot runs. A person still has to time the side area (STATUS open item).
- How it is checked: `game.hero.test` (the cursor turns the swing, up above the hero, keys win, a stale click is ignored, plan aim, the quick click), `game.bot.test` (all 37 checks), `play.e2e` (a real page click left of the hero turns the swing left), and a run of the three side rooms with the bot: a novice bot now takes about 80 Integrity over all three.

### D28. Round 10: the parry (user: "parry feels off")
A bot test of the parry (press it k ticks before a dash lands) showed a 12 tick window. A press 13 to 20 ticks early, which is when a person reacts to the tell, missed, and the hero stood locked for 10 more ticks and was hit. A good parry gave little: 70 percent of a hit that round 10 made smaller (about 6).
- The window is `HERO.parryWindow` 16 ticks (about 0.27 s). A missed parry recovers in `parryRecover` 6 ticks (it was 10).
- A parry hurts the foe for at least `parryMin` (20) times `reflect` (0.7), so 14, and staggers it as before.
- The hero turns to face the blow, so the mirror shows on the side it came from.
- A riposte: the first swing within `riposteTicks` (45) of a parry does `riposte` (2) times the damage with the heavy hit stop. A cyan glint blinks at the needle hand while it is open (`views/actors.js`).
- Source: the deflect-then-punish loop of action games such as Sekiro and Dead Cells, as a general pattern; the numbers come from the timing test.
- How it is checked: `game.hero.test` (a press 0 to 15 ticks before the blow parries, 18 ticks early misses, the turn, the minimum damage, the riposte damage and that it is used up), `game.enemies.test` (reflect amounts through `reflectDamage`), `game.bot.test`.

### D29. Round 10: the play feel of a first cave (user: "no i meant feeling wise the way it plays")
The user asked for the feel of Cave Story's first level, not its look. We took general traits of that kind of opening area, not its art, names or levels: you see each hit as a number, small foes give back health, and a hit pushes you only a little.
- **Damage numbers.** A hit or kill on a foe shows the damage in cream over it. A hit on the hero shows a red minus number. Each number rises 12 px, holds, then blinks out (`NUM`, `views/actors.js`). At most 24 show at once.
- **Repair hearts.** A killed foe may drop a heart (`DROPS[type].heart`: 0.5 or 0.6). The hero picks it up like scrap and heals `HERO.heart` (10). An untaken heart goes after `HERO.heartLife` (480) ticks, and blinks before it goes. A boss fight drops no hearts, so the boss stays the skill check.
- **The hero blinks** while hurt i-frames run (side view), so you see when you are safe.
- **A small knockback.** A hit is a short hop back: `knockX` 110 and `knockY` -110 px/s (they were 160 and -140), and control returns after `hurtStun` 8 ticks (it was 12).
- Source: the general traits of early action-platformer levels (Cave Story's first cave as the user's reference); none of its art or content is used.
- Not done yet, for the user to choose: a ranged shot, momentum movement, simpler foes in the first room.
- How it is checked: `game.hearts.test` (drop rate, heal, expiry, none in a boss fight), `game.bot.test` (all checks, with hearts), `game.tells.test` and `game.run.test` (a heart is neither scrap nor a cell), the browser suites.

### D30. Round 11: a bolt, momentum and simple first foes (user: "do all")
The user asked for all three steps offered after D29. Again we took only general traits of a first cave in an action platformer; no art, names or levels.
- **The bolt.** The `shoot` action (X or O, the middle mouse button, pad RT, a SHOOT touch button in the extra row) sends a bolt from the needle (`HERO.shot`: speed 330 px/s, 30 ticks of life, so about 165 px; one every 10 ticks, at most 3 in the air). It does `DAMAGE.hero_shot` 5 with no stagger, so the needle stays the strong close blow. The hero keeps moving and jumping while it shoots. Side view: the facing, or up with up held, or down with down held in the air. Plan: the held keys, or the facing. The bolt is cyan, as the visor; foes' shots stay warm.
- **Momentum.** The side hero passes `HERO.move` to its controller: acceleration 1200 (it was 2100), stop 1300 (2520), so a run slides about 14 px to a halt. The jump keeps its height (within 6 px) with less gravity (1400, it was 1890) and a lower speed (243, it was 259): it is up for 0.37 s (0.34 s), and it falls no faster than 300 px/s (336). The phys defaults (`SIDE`) stay, so the level tests keep their numbers.
- **Simple first foes.** `side_a` has five simple foes (`STRAY`): three stray particles that bob in a loop and drift at the hero, and two cold carriers that sit on the floor and hop at the hero. They never wind up and never take the attack token; they hurt by touch (`DAMAGE.stray_touch` 5, a fresh blow every 40 ticks) and have 20 or 24 Integrity. A stray particle does not lodge.
- **A fix found by the bot.** A foe killed earlier in a tick's hit list could still hurt the hero in the same tick, and its `onHitHero` set it back to life with 0 Integrity. `hitHero` now skips a foe in the death state.
- Source: general traits of early action-platformer levels; none of their content is used.
- How it is checked: `game.feel.test` (the button, one bolt per press, cooldown and cap, the damage, up and down, the momentum, the jump height and air time, the first room's foes, touch, the hop, the dead foe), `game.bot.test`, `ui.test` (the touch layout with seven buttons), `play.e2e` (five foes in the first room; the side tells are now watched in side_b and demo_side, as the first room has no wind-ups), `ui.e2e` (the SHOOT touch button), and a bot run of `side_a`: every skill wins 12 of 12 in about 5 s and takes about 9 Integrity.

### D31. Round 11: enter a door with up (user: "I should be able to press up or e to enter a door")
- In the side view, up (an arrow or W) enters a hatch or a print port, as E does. It counts only with the hero on the floor, so a jump with up held does not take the hero through. The plan and solid rooms keep E: up moves the hero there.
- The hero is at a hatch anywhere in its 32 px frame (`DOOR_REACH` 18 px from its middle; it was 14). Before, a hero at the edge of the frame saw no prompt and E did nothing.
- The prompt reads `E/UP` in the side view.
- Source: the common convention of side-view action games (up at a door enters it); no content of any game is used.
- How it is checked: `play.e2e` (doors): real key presses of Up, W and E at the middle and the edges of the hatch go through; up in the air and up away from the hatch do not.

### D32. Round 12: quests, relics and levels in level 1 (user: "add more story line so that in level 1 I can gains some abilities and items and get more powerful by completing some quests like a metrovania", "or catelvania")
- The side area (Scribe Line, Test Keys, the guardian room) is level 1. The Tender, an old repair drone, stands near the start of the Scribe Line. E or up on the floor talks to it. A panel at the foot of the screen shows its lines one at a time; E or up goes on; walking away closes it. An amber mark over its head means it has something new to say.
- Three quests, given in order (`game/quests.js` QUESTS):
  1. Clear the strays of the Scribe Line. The Tender gives the Gecko Pads: the wall cling and the wall kick that `phys/side.js` already had, now turned on (`abilities.cling`).
  2. Find the spare capacitor. It lies on a ledge at the top of a shaft in the Test Keys: a wall hangs from row 3 to row 9 beside the right pillar, 32 px from it. A jump and a hop reach 126 px and the ledge is 160 px over the deck, so only the cling climbs it. The Tender turns the capacitor into the Arc Lens: the bolt does twice the damage.
  3. Break the cluster (the guardian of the side area). Its death gives Core Plating: +25 Integrity. The print key and the descent are as before.
- Levels: each kill gives XP (a simple stray 4, a foe 8, a guardian 30). Level 2 starts at 20 XP (the five strays of the first room), then 50, 100, 170, 260. Each level above 1 gives +10 Integrity and +1 bolt damage, and fills the health.
- The progress (quests, relics, items, XP) lives in the save (`progress`) and stays through a death, as a metroidvania keeps what was found. A new run still resets the rooms, the print keys and the carried health.
- The HUD has a box right of the flasks row, inside the top band: the level, a 1 px XP bar, and a short line for the current quest ("CLEAR STRAYS: 3 LEFT", "RETURN TO THE TENDER" and so on). At HUD scale 2 the line is 1 px text. Relics and level-ups show in the banner.
- The default `createGame` is unchanged (no cling, the base bolt, 100 Integrity), so the bot tests and their balance are the same. The shell passes `hp`, `shotDef` and `abilities` from `heroStats`.
- Source: the general traits of the genre only, which no one owns: a quest giver, a place that a movement relic opens (metroidvania), and levels from kills that raise the stats (the later Castlevania games). No name, line, art, room or number of any game is used. The Tender, the relics and every line are our own, in the fab story of Hairline.
- How it is checked: `game.quests.test` (the quest order, the stats of each level and relic, XP on a kill, the save, a wall-to-wall climb that reaches the ledge, 1500 random tries without the cling that do not); `play.e2e` (quests): real E and up presses at the Tender, the bot clears the room to level 2, the pads, the shaft with and without the pads, the Arc Lens.
- Round 13 changes: the capacitor now gives the Parallax Prism (D33). The Arc Lens lies on the gallery of the Parallax Hall.

### D33. Round 13: a new way of seeing at each scale (user: "in each zone you can shift different views, different angles. Kind of like in Fez ... You start with just one angle, then you unlock a second ... then you zoom down, and you can do another and another"; "take inspiration from Fez", "viewfinder", "superliminal")
- The plan for the three zones. Each zone is one scale, and each gets its own way of seeing. A zone's last puzzle opens the way to the guardian and the zoom down (the descent of D15).
  1. Side zone (level 1, built in round 13): turn the view. A room is a block of voxels seen from one of four sides, and each view is flat. Platforms at different depths that line up on the screen are one floor. The hero starts with the front view. Relics add the other views.
  2. Plan zone (next): keep a view. The hero takes a picture of a part of the room with a lens, and lays it down in another place, where it becomes floor and wall. From the general trait of photo-placement puzzles (Viewfinder).
  3. Solid zone (after): size by distance. A held part keeps the size it shows on the screen, so it grows when it is let go far away and shrinks when it is let go near. From the general trait of forced-perspective puzzles (Superliminal).
- Round 13 builds the side zone (`content/turn.js`, the Parallax Hall `side_t`):
  - A turn room has a volume (`makeVolume`: boxes of '#' and '=' in a block of N x N tiles and its rows). `collapse(vol, angle)` makes the flat tiles of a view: a solid voxel anywhere on the line of sight makes the tile solid, else a one-way voxel makes it one-way. The room's `tiles` is a getter for its current angle, so `parseRoom`, the tile world and the side drawing need no change.
  - The angles turn the camera a quarter to the right each time (0 front, 1 right, 2 back, 3 left). `toView` and `toWorld` map a voxel to a screen column and a depth and back.
  - The hero's depth: a hero that stands is put on the nearest voxel under its feet, so the floor it stands on stays under it after a turn. In the air, the last depth is kept. A turn that would put the hero inside a solid tile does not happen ("NO ROOM TO TURN").
  - TURN is a new action: Q or R, the left trigger, and a TURN touch button next to pause. Each press turns to the next view the hero has, and round again. With one view the hero sees "THE VIEW WILL NOT TURN YET". A turn keeps the run.
  - The turn is a rotation (round 13 b, user: "make the turn actually rotate like fez"). For 30 ticks (half a second, eased in and out) the camera swings a quarter round the room's vertical axis, the short way. The camera is level and orthographic, so each box shows as its two near sides, each a flat rectangle on the screen (`spinFaces`), drawn far ones first in place of the level layer (`view.setSpin`). A side's light step follows how square it is to the camera, and its tile seams close up as it turns away. The deck is the same in every view, so it holds still. The hero turns with the room at its point in the block (`spinX`). The game and the hatches wait until the turn ends; then the room is built again for the new view. At a view's angle the near sides are the flat view's platforms, so the start and the end of a turn match the flat views.
  - The Parallax Hall lies between the Test Keys and the Bond Pad (`SIDE_AREA`), so the guardian and the zoom down come after its puzzle. It is 30 x 30 tiles: one screen wide in every view. It has a floor, the step (S), the shelf (A) and the gallery (G). In the front view the step is the highest floor in reach. In the right view the step lies under the shelf, so the hero climbs to it. Back in the front view the shelf is 4 tiles from the gallery, where the Arc Lens and the high hatch to the Bond Pad are. Hatches and items of a turn room have an `angle` and show in that view only.
  - The quests: the capacitor now gives the Parallax Prism (the second view; `heroStats(p).angles`). The Arc Lens is an item on the gallery. The cluster and Core Plating are as before. The Tender's lines tell the player to press Q or R and where the hall is.
- Source: the general rule of perspective-turning platformers (a 3D level shown as flat views from four sides, with collision taken from the flat picture), as in Fez (Polytron, 2012). No name, art, character, room or puzzle of that game is used. The hall, the prism, the lines and the art are our own. The plan and solid zone ideas take only the general traits of Viewfinder (Sad Owl Studios, 2023) and Superliminal (Pillow Castle, 2019).
- Not done yet: a depth cue for platforms at the back, a back wall that turns with the view, and the third and fourth views.
- How it is checked: `game.quests.test`: the collapse and the view maps (each of the 16 voxels of a 4 x 4 block maps back), four turns that bring the hero back to the same place, 800 random tries in the front view that never reach the gallery, 200 in the right view that never pass the shelf, and a scripted climb with a turn that does. `play.e2e` (turn): real Q and R presses, the refusal with one view, the climb, the Arc Lens, the high hatch, and a hatch that shows in the front view only. `area.test`: the hall's place in the walk and its hatches.

### D34. Round 14: the plan zone keeps a view (user: "build the viewfinder plan zone next")
- The plan zone's way of seeing (D33, item 2). The hero finds the Keep Lens on the floor of the plan room. A frame of 4 x 4 cells (32 px) lies on the floor 36 px ahead of the hero, in its facing. TURN (Q, R, the left trigger, the touch button, which reads LENS in the plan room) keeps the signal wiring under the frame. A second press lays the kept view under the frame, where it takes the place of the wiring there, empty cells too. The view keeps its turn: a piece that runs east and then south runs east and then south where it is laid.
- `content/lens.js` is pure: `makeWires(rows, sealed)`, `frameAt`, `keepView`, `layView`, `powerOf`. The wiring is its own grid of 8 px cells over the room's tiles: `-` (east and west), `|` (north and south), `+` (all four), `S` a source and `P` a port contact. A cell is live when a chain of joined cells runs to a source; two cells join when each has a side that faces the other. The walls never change, so the controller, the foes and the light need nothing new.
- Rules that keep the puzzle honest:
  - The lens does not see a source or a contact: they are kept as empty cells, and a lay never covers them. So a picture carries wire only.
  - A lay does not change a wall cell, and does not change a sealed bay.
  - The frame lies past the hero, so it can keep wiring behind a wall.
- The plan room (`demo_plan`): a source on the left wall feeds a bus along row 21. The bus stops four cells short of the turn down to the contact under port P2. The only wire that turns lies in a sealed bay (a ring of wall near the top, `PLAN_LENS.bay`): the hero cannot walk in, but can keep its view from below. Every open wire runs east and west, and the source and the contact are on different rows, so no picture of the open floor can join them. The bay is sealed, so a lay in the wrong place never loses its piece. A plain run by the bottom wall is spare wire, to mend the bus.
- Port P2 has `power: true`. In full play it reads NO POWER until the wire reaches its contact; E there and the guardian's key both stop with a message. When the wire reaches it, "P2 HAS POWER" shows, the port opens, and `progress.items.wired_p2` keeps the solved room through a death and a return.
- The art: dead wire is a 2 px line of light steel on the floor, live wire is cyan with a glow, and the source is a steel block with a cyan core. The frame is four cyan corner brackets that blink slowly; a kept view shows faint cyan inside the frame where it would go. A shutter fill lasts two ticks. Two floor traces were moved off the bay and the bus.
- Source: the general rule of photo-placement puzzle games (a kept picture of a place becomes the world where it is put down), as in Viewfinder (Sad Owl Studios, 2023). No name, art, room or puzzle of that game is used. The wiring grid, the lens, the room and the art are our own. For the frame and the floor wiring, no talk or shader fit; they reuse this view's flat shapes.
- Not done yet: a second lens room with more than one piece to place, laying floor and wall (not only wire), and a person to play it through.
- How it is checked: `game.lens.test` (the rules; the frame in 8 facings; the bay piece on the gap gives power and one cell off does not; every open wire runs east and west; the bay is shut to a flood fill from the spawn; spots that frame the bay and the gap; the Keep Lens and the saved mark). `play.e2e` (lens): NO POWER at P2, no keep without the lens, the relic and the LENS button, a keep from below the bay with Q and R, a wrong lay one cell off, a second keep and the right lay, the descent through P2, and the power kept on a return. The run block solves the puzzle before P2.

### D35. Round 15: the solid zone sizes by distance (user: "build the superliminal solid zone next")
- The solid zone's way of seeing (D33, item 3). The stack of the solid room sleeps: its core is gone. A small loose core (an 8 px cube) lies on the deck near the arrival pad. TURN (Q, R, the left trigger, the touch button, which reads LIFT and then DROP in the solid room) lifts it when the hero's feet are within 14 px of its near side. A second press lets it go.
- While it is held, the core keeps the angle it fills in the hero's sight: its side over the distance from the eye to its middle, taken at the lift. It lies on the hero's line of sight (the facing), with its far side against the first thing in the way: the stack or the edge of the deck. So its side is `s = angle * c` with its middle at `c = depth / (1 + angle / 2)`. Far away, it grows. Near, it shrinks. Let go, it keeps the size it has there. The size runs from 4 to 96 px (the deck is 100 px wide).
- `content/scale.js` is pure: `dirOf`, `sightDepth`, `canGrab`, `angleOf`, `heldBlock`, `fitOf`. All lengths are px of the solid room's floor plane (`SOLID_PLANE`), so the line of sight uses the same tiles as the hero's walls (the stack, the deck edges). The core has no body: the hero, the foes and the light do not collide with it.
- The room (`SOLID_CORE` in `content/rooms.js`): the core lies at (34, 396), near the pad P2. The socket lies at (50, 196), at the foot of the stack's near face (y 182), and takes a core of 24 to 32 px whose middle is within 6 px of its own. A core held against the face sits on the socket when the hero stands south of it on x 50. From any lift spot, a band of 12 to 22 px of that walk fits. Let go where it was lifted, it keeps its 8 px and does not fit.
- The fit wakes the stack: the core goes in, the socket lights cyan, THE STACK WAKES shows, and the room's game starts again with Latch-up (`makeGame` after `keepRun`, so the run is carried). `progress.items.sized_core` keeps the woken stack through a death and a return. Until then the room's foes are kept under their own key (`solid_sleep`), so a cleared room before the fit does not clear the boss.
- Feedback: over the socket a tag reads TOO SMALL, FITS, TOO BIG or LINE IT UP. A drop that does not fit says why. The resting core pulses so the eye finds it. Two dashed cyan lines run from the eye to the corners that make the core's edges on the screen. Sounds: `core:lift` (pickup), `core:drop` (parry), `core:fit` (ability).
- Source: the general forced-perspective rule of size-by-distance puzzle games (an object keeps its size on the screen as it moves away from the eye), as in Superliminal (Pillow Castle, 2019). That game is first person; here the rule runs on the floor plane of a dimetric view, along the hero's facing. No name, art, room or puzzle of that game is used. The core, the socket, the room and the art are our own. For the cube and the sight lines, no talk or shader fit; they reuse this view's flat face shapes.
- The sleeping stack has its own look (user: "give the sleeping stack a dark look"): its glass is the dark teal of the sheet with a dim core line and no glow, the teal sheet's core line and the two pad windows are dark, the gold and copper plates use their ramps two steps darker, and the pool of light at its foot is gone. `view.setAsleep(on)` on the solid view rebuilds the static art once; the shell sets it when the hero enters the room and clears it when the core fits, so the stack lights up as Latch-up comes out. Source: none fit; this is a darker set of the view's own ramps.
- The Gate Deck (round 15 c, user: "build a second size room where the core must shrink"): port P2 now lands on a second deck (`solid_gate` in `content/rooms.js`, P2 has `room: 'solid_gate'` in `views/common.js`). A fence of two low walls and a shut gate runs across it. The core here lies big (40 px), and the slot at the foot of the gate takes 7 to 14 px. The hero lifts it from beside it, where it fills a wide angle, faces the gate and walks in: the core shrinks as it nears the eye and fits only within about 9 px of a close spot. The fit sinks the gate (`progress.items.gate_core`; `view.setGate(open)` draws a dark slot with cyan edges in place of the dim gate and its red lamp). Past the gate a hatch (E) goes down to the Stack Deck, which has its own hatch back up (`SOLID_HATCHES`). So the zone teaches both ways of the rule in turn: shrink first, then grow.
- One room per deck: `view.setRoom(id)` on the solid view parses the deck's boxes and rebuilds the static art; the stack's wires, pads and pool are drawn only on a deck with a stack. `SOLID_CORES[room]` holds the core, the socket, the kind (`stack` or `gate`) and the save mark. The walls of the floor plane (`solidPlaneRoom`) are every box but the slab, and the gate until it sinks, so the line of sight and the walk both stop at the fence.
- `fitOf` counts a core as on a socket when the two footprints touch (the socket's is a square of side max), so a big core held against the gate reads TOO BIG and a drop there says so.
- The cooldown after an arrival (20 ticks) holds back E only. The puzzle key (turn, lens, lift) works at once, so a lift pressed just after a hatch is not lost.
- Source for the Gate Deck: the same forced-perspective rule; none of a game's rooms fit. The fence, the gate and the hatches are our own.
- Review fixes (round 15 c):
  - The gate opens in the same game. `openGate` writes the open plane into `game.room.tiles` in place, and the tile world reads that array live. A foe that died stays dead, and the other foes keep their health.
  - The held core never cuts into a wall. `heldBlock` tests the whole footprint (`footprintClear`, the same 1 px touch rule as `fitOf`). It brings the core closer first, then shrinks it.
  - A hero that dies, or a run that ends, cannot lift or drop the core or take a hatch. A print key taken just before the death stays owned, but its descent does not start (a second review found this path; `play.e2e` keydeath).
  - The fence and the shut gate are cut into slices 8 px wide (`stripPlate`), and each slice gets its own depth key, so the hero sorts in front of or behind each part. The outline now draws a thin seam at each slice edge. The seams read as fence panels. No source fit this sort problem; the slicing is our own.
  - The descent into or out of the solid zone draws the same deck as the room (`setSolidLook`): the stack, its glow and pool only on a deck with a stack and lit only when awake, and on the Gate Deck the fence, and the gate shut or open.
  - Speed: a held block tests its footprint against a summed-area table of the floor tiles (`tileBlocked` in `content/scale.js`), one lookup per square in place of up to a few thousand samples, and the held block is kept while the hero, the facing and the angle stay the same. `game.scale.test` (grid) places 242,064 held blocks on the real tiles of both decks the same way as the samples, about 13 times faster. Source: Crow, "Summed-area tables for texture mapping" (SIGGRAPH 1984).
  - The user kept the thin seams that the slices draw along the fence and the shut gate ("keep the seams").
- Not done yet: a person to play it through.
- How it is checked: `game.scale.test` (the angle holds, the far side touches, growth with distance, the floor and top of the size, the five fit states, the core lies near P2 and is too small, every lift spot has a band that fits, a drop at the lift spot does not fit, the saved mark). `play.e2e` (core): the sleeping stack with no Latch-up, the LIFT button, no lift from far, a lift, small, fits and big against the stack, the kept angle, a drop too big, a second lift with a new angle, the fit that wakes the stack and saves the mark, and the stack awake on a return. The dark look: `state.core.dark` is true while asleep, and the frame with the stack awake has at least 1.3 times the bright cyan pixels of the frame with it asleep (the hero at the same place). The run block fits the core before the fight; the boss block starts with the mark. Gate Deck: `game.scale.test` (P2 lands there, the core is far too big, every lift spot has a band of 7 to 9 px close to the gate, a flood fill from P2 reaches the hatch only with the gate open, the hatches pair up); `play.e2e` (gate): the shut gate and no Latch-up, P2 on the deck, the lift, shrinking as the hero walks in with a fit only close, a drop too far back reads TOO BIG, a second lift that fits, the gate sinks and the mark is saved, the hatch down and back with the gate still open. The run block opens the gate, takes the hatch, then wakes the stack.

## Engine layering

```
core/     config, loop, input, rng, events
render/   target, G-buffer, shape batch, palette, resolve, blit
light/    deferred lights, EDT room SDF, bloom, grade LUT, quality ladder
phys/     tile world, side, plan and solid controllers, particles, springs
anim/     rigs, clips, IK, secondary motion, feel
descent/  the shrink zoom
views/    side, plan, solid, transitions, game   (enter, update, draw, exit)
content/  rooms, exported rig JSON
```
This is the layout as built (`public/hairline/engine/`). Audio and save do not exist yet.
Views only fill the G-buffer and the light list. Lights and post are shared. If the 3D view needs a change in `lights.js`, the light data format was wrong.

## Risks / Trade-offs

- Three views triple the content cost. Mitigation: one AI brain with three bodies; the 3D tier stays small.
- Software WebGL runs about 1 fps. Mitigation: `?test` stepping; the real iGPU timing is not measured here.
- Some numbers are [U]. Mitigation: tags, the list in `SCALE.md` section 7, and the codex hides [U] facts.
- The premise needs three licenses (L9 open space, L10 powered carrier, L11 fluid film). Mitigation: the codex says so.
- Nothing is verified on a real GPU, a phone, or with sound.
- Radiance cascades and Texel Splatting are not chosen yet. Revisit after the base ships.
- Latch-up in FinFET nodes is [U] in detail; the mechanism is from bulk CMOS.

## Open Questions

- HfO2 and spacer thickness (read Natarajan IEDM 2014, Loubet VLSI 2017).
- Scribe lane width: closed. 60 to 80 um from patent text (`SCALE.md`). Saw kerf width is still open.
- Tin plasma temperature: the cited arXiv paper could not be opened.
- E3 colour: magenta in the locked sheet, violet in the B2 palette (`RIG.md` section 8).
- Which pixel normal method gives the best bevels for top down.
- Touch aim for top down (twin stick or auto aim).

### D36. Round 16: menus by mouse, a lens that teaches itself, things you can find (user: "I don't see the machine", "How do I lay wire? It's not clear", "I should also be able to use the mouse on the esc menu")

- The player could not find the things they must use ("all" of them, when asked which), could not tell how to lay wire, and could not use the mouse on the Esc menu. The relic's own instruction ("Q OR R KEEPS THE VIEW ...") was in `RELICS[id].line` but nothing showed it.
- Menus by mouse: `ui/screens.js` records each row's box while it draws and answers `ui.pointer(type, x, y, button)`. `ui/pointer.js` maps a page point to frame pixels through the real letterbox (`framePoint`, with `fitScale` from `render/target.js`) and, while a menu is open, takes mouse presses on the window before `core/input.js` can turn them into an attack. Before this, a click on CODEX resumed the game: the left click was `attack`, and `attack` confirmed the highlighted row. The same mapping fixes the aim point, which ignored the letterbox.
- Key names: `bindLabel(bindings, action, device, touchWord)` in `ui/input.js` gives the key bound now for the input used last (keys, pad or touch), so no text names a fixed key. Text carries a `{KEY}` token.
- The lens: a relic card shows the relic's line until its first use. By the frame, `<KEY> KEEP` or `<KEY> LAY`; the brackets are larger and drawn over the hero. The HUD shows a held view. The P2 contact is drawn as a socket and each open end of the live wiring has a cap and an arrow into the gap. P2 tells the player what to do (find the lens, or keep a turn and lay it in the gap) and says NO POWER while it is also locked. A lay names its result: still no power, the bus cut, or power. Holding the key for one second puts the room's wiring back as it was on entry. `c_keep_lens` is a play guide in the codex (tag L, no numbers, listed in BIBLE section 18).
- Finding things: `game/goal.js` `pickGoal` picks the current goal from the quest state and the room (the Tender, a stray, the capacitor, a key, the Keep Lens, the bay or the gap, the core or the socket, the next hatch or port). A yellow arrow bobs over it, or sits at the screen edge pointing to it when it is off screen. It hides in menus, talks, turns, the death frames and the descent, and does not bob with reduced motion. The Tender has an amber rim, a colour the far machines do not use, and a TENDER tag while talking to it is the goal. Items glint and show their names near the hero. A waiting socket has amber corner lamps; CORE and SOCKET tags show near them; a hero behind the core is drawn through it as an outline.
- Sources: none fit the mouse mapping beyond the engine's own letterbox; the goal arrow follows the common off-screen objective indicator of action games, drawn in the game's own pixel style.
- How it is checked: `ui.mouse.test` (letterbox mapping at 16:9, 1280x800, 390x844 at ratio 2 and a shrunk canvas; every menu by mouse; no attack from a menu click), `ui.e2e` part mouse, `play.e2e` parts mouse and lens, `game.lens.test`, `game.goal.test`, `see.e2e`.
- Not done yet: E/UP TALK, E PRINT and Q/R LIFT still name fixed keys; menu rows are not tappable on a touch screen (touch keeps its buttons); a person has not played the plan zone with the new hints.

