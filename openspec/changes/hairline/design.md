## Context

Hairline is a hard sci-fi pixel metroidvania in WebGL2, no libraries, no build step. Read `games/hairline/docs/BRIEF.md` (authoritative), `BIBLE.md`, `SCALE.md`, `DEADCELLS.md`, `ART_DIRECTION.md`. Research is in `games/hairline/research/`. Most web pages could not be opened in full (the network proxy blocked many hosts), so sources below were seen as search results or read from code. Each entry says so.

The game changes dimension as you shrink: side (tier A), top down (tier B), 3D (tier C). One core, three view modules.

## Goals / Non-Goals

Goals:
- One renderer, one lighting system, one palette quantizer, shared by three views.
- 60 fps on a mid laptop, with a quality ladder.
- Hero readable at small size and distinct from every enemy by silhouette.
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

### D5. Outline from depth and normal jumps (4 neighbours)
- Big depth jump gives the outline colour. Big normal jump with no depth jump gives a 1 px highlight.
- Source: David Holland, "3D pixel art rendering" (davidholland.netlify.app, reproducing t3ssel8r); The Codec, "PixelArt" blog; ProPixelizer docs. For flat parts, an SDF inner outline (-1 < d <= 0) is used (Quilez).

### D6. Deferred lights with SDF soft shadows, SDF AO
- One full-screen pass loops over up to 8 shadowed lights and 8 more unshadowed lights. Shadows by marching a distance field (16 to 24 steps). AO from 4 to 6 SDF taps.
- Source: Inigo Quilez, "Soft shadows in raymarched SDFs" (iquilezles.org/articles/rmshadows); Ryan Kaplan, "Distance fields" (rykap.com/2020/09/23/distance-fields); RTSDF, arXiv 2210.04449. Room SDF built on the CPU by an exact distance transform; dynamic occluders by jump flooding: Rong and Tan, "Jump Flooding in GPU", ACM I3D 2006.
- Alternatives named and not chosen: 1D polar shadow maps (Game Developer "Fast 2D shadows in Unity using 1D shadow mapping"; mattdesl "2D Pixel Perfect Shadows"). Radiance cascades (Sannikov; arXiv 2505.02041, 2408.14425) are the Ultra tier option, after the base ships.

### D7. Top down shadows and height lights
- Lamp at height Lz about 24 px. Tall objects cast shadows by similar triangles. Floor features get a 1 tap drop shadow from the height map.
- Source: none fit. This is our derivation (research/topdown-view.md section 6). Visibility polygon (Amit Patel, Red Blob Games "2D Visibility") is the optional fog-of-war tool.

### D8. 3D tier: instanced low-poly boxes, one shadow map, contact shadows
- A transistor is mostly boxes and prisms. One instanced mesh draws it. One 512x512 depth map for one light. Screen-space contact shadows of 12 to 16 steps. Baked AO.
- Source: research/view3d-and-transitions.md section 1. Orthographic 2:1 dimetric (26.565 degrees), as pixel art 2:1 lines give clean stairs (computed). No external source for the exact angle choice.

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

### D14. Hit stop and shake
- Light 3, heavy 6, kill 8 frames. Trauma-squared shake in whole pixels.
- Source: Celeste `Freeze(0.05)` and `Freeze(0.1)` (read); Jonasson and Purho "Juice it or lose it" (2012); Nijman "The Art of Screenshake" (2013); Eiserloh "Juicing Your Cameras With Math", GDC 2016 (memory).

### D15. View transitions
- Dither dissolve plus integer zoom plus an exposure flash that hides the swap.
- Source: Super Mario Odyssey 8-bit pipe (MarioWiki, GamesBeat); Fez (Wikipedia, Game Developer "The dimensions of Fez"); the infinite zoom in the user's video. Adapted: the carrier print is the cutscene.

### D16. Level assembly: hand-made rooms, concept graph, solvability by construction
- Source: Sebastien Benard, "Building the level design of a procedurally generated metroidvania: a hybrid approach" (Game Developer 2017, summary only); Spelunky solution path (Darius Kazemi, tinysubversions.com); Joris Dormans, "Adventures in Level Design" (PCG Workshop 2010). Validator (fixed-point reachability) is ours.
- Seed: mulberry32 (bryc PRNG notes). Test vector for seed 1: 0.6270739406, 0.0027357212, 0.5274470400.

### D17. Yield as room integrity
- P(clean) = exp(-A x D0). Source: Poisson yield model (textbook, `SCALE.md` section 5).

### D18. Testing in software WebGL
- A `?test` mode steps game time with a fixed dt, then reads pixels. Run Chromium with `--disable-gpu`.
- Source: the repo's own QA (Gloam Downs `?test`, First Breath `--disable-gpu`), Chromium SwiftShader docs.

## Engine layering

```
core/    loop, input, state, scale, rng, audio, events
render/  target, gbuffer, lights, post, transition
views/   side, plan, solid   (enter, update, draw, exit)
```
Views only fill the G-buffer and the light list. Lights and post are shared. If the 3D view needs a change in `lights.js`, the light data format was wrong.

## Risks / Trade-offs

- Three views triple the content cost. Mitigation: one AI brain with three bodies; the 3D tier stays small.
- Software WebGL runs about 1 fps. Mitigation: `?test` stepping; the real iGPU timing is not measured here.
- Many numbers are [U]. Mitigation: tags, and the codex hides [U] facts.
- Radiance cascades and Texel Splatting are not chosen yet. Revisit after the base ships.
- Latch-up in FinFET nodes is [U] in detail; the mechanism is from bulk CMOS.

## Open Questions

- Real fin and sheet spacing, HfO2 and spacer thickness (read Natarajan IEDM 2014, Loubet VLSI 2017).
- Scribe lane width (find a source).
- Which pixel normal method gives the best bevels for top down.
- Touch aim for top down (twin stick or auto aim).
