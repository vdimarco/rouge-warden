# Rendering research: real-time 3D drawn as pixel art in raw WebGL2

Author: researcher (rendering), 2026-12-06.
Scope: how Hollow Crown draws lit 3D scenes as crisp pixel art in the browser, with no libraries.
Target look (stand-in for the missing user references): low-res lit 3D, crisp pixel clusters, 1px outlines, toon bands, rim light on convex edges, soft colored light pools, no blur.

Note on sources: the network in this session blocked several write-ups (David Holland's article, Otavio Peixoto's page). Their content below comes from search excerpts and from general knowledge of the technique. t3ssel8r has no written breakdown; his method is known from his YouTube videos and from community recreations. Treat details marked "(inferred)" as our reading, to confirm in the engine.

---

## 1. Sources and what we take from each

### 1.1 t3ssel8r (YouTube devlogs, Unity, 2020 onward; video "3D Pixel Art Rendering")
What it does:
- Renders the 3D scene with an orthographic camera into a small render target, then upscales with nearest filtering.
- Snaps the camera to the texel grid so static geometry never shimmers, then shifts the final upscaled image by the leftover sub-texel offset so the camera still scrolls smoothly.
- Post-process outlines from depth and normals. Dark outer lines at silhouettes. Light "edge highlights" only on convex creases (the Godot recreation by David Holland notes they are pixel-perfect and appear only on convex edges).
- Toon lighting with few bands, colored light, cloud shadows.
- Grass as many small blades or billboards that take the ground normal, so a field lights as one surface and reads as pixel texture, not noise.
- Stepped, banded water foam and shoreline.
What we adapt: all of the above. This is our main style target. We copy no assets, only the technique.

### 1.2 Dead Cells 3D-to-pixel pipeline (Thomas Vasseur, "Art Design Deep Dive: Using a 3D pipeline for 2D animation in Dead Cells", Gamasutra / Game Developer, 2018)
What it does: characters are modeled and animated in 3D (3DS Max, FBX), then rendered offline frame by frame at very low resolution with no anti-aliasing, plus a normal map for in-game lighting. An in-house tool does the conversion. Benefit: one artist can make many smooth animations that still read as pixel art.
What we adapt: the principle "author in 3D, read as pixels". We do it live every frame instead of offline, so characters get real lights and shadows. Two lessons we keep: (a) no anti-aliasing anywhere in the low-res pass; (b) animation can be posed at a stepped rate (keyframes held) to look hand-made. We add an optional "pose step" of 12 or 15 poses per second per character.

### 1.3 A Short Hike (Adam Robinson-Yu, 2019, Unity)
What it does: full 3D with a moving and turning camera, rendered at low resolution and upscaled with hard pixels; the player can pick the pixel size. It accepts some edge shimmer in exchange for free camera motion.
What we adapt: proof that a low-res 3D render stays readable in an action game, and a user setting for pixel scale. We do NOT copy its free camera: a lane-battle camera has fixed pitch and yaw, which lets us remove shimmer fully.

### 1.4 Otavio Peixoto, "3D Pixel Art" (portfolio write-up and source)
What it does: states the core rule: the camera may only move in whole low-res pixel steps. Smoothness comes back by rendering to a quad and offsetting by the sub-pixel difference.
What we adapt: exactly this snap-and-compensate scheme (section 2.2).

### 1.5 Elliot Bentine, "Pixelizing 3D objects" (Medium) and the ProPixelizer Unity asset
What it does: per-object pixelization, outlines driven by object ID, palette mapping via color LUT.
What we adapt: object ID in the G-buffer so outlines separate units from the ground and from each other; palette via a 3D LUT.

### 1.6 Godot 3D pixel art shaders (GitHub / godotshaders.com)
- leopeltola, "3D Pixel art outline & highlight shader" plus demo repo `Godot-3d-pixelart-demo` (Godot 4): depth outline plus normal-based convex highlight as a post pass. Users report mess when the camera moves without snapping. Confirms snapping is not optional.
- jocamar, `Godot-Post-Process-Outlines`: depth and color outlines as post process.
- LanzaSchneider, `godot-3d_pixel_perfect_outline` (MIT): 1px outlines.
- devpoodle, `godot-3d-pixel-art` (MIT): full post chain example.
What we adapt: the outline kernel shape (4 neighbors, compare depth and normal, decide per pixel whether it is the near side), and the convexity test.

### 1.7 Blender Studio blog, "3D pixel art in Blender"; 80.lv "Tips on convincing animations for 3D pixel art games"; 80.lv interview on Project Shadowglass
What they do: confirm the common recipe (low res, ortho, outlines, toon ramp, limited palette). The animation article stresses held poses and exaggerated silhouettes because detail is lost at low res.
What we adapt: silhouette-first character design; held poses; big readable attack wind-ups.

### 1.8 "Texel Splatting: Perspective-Stable 3D Pixel Art" (arXiv 2603.14587, 2026)
What it does: renders the scene into a cubemap from a fixed probe and splats texels to screen as world quads, so pixel art stays stable even with perspective.
What we adapt: nothing for now. Our ortho fixed camera does not need it. Noted as a fallback if we ever want a tilted perspective camera.

### 1.9 Lucas Pope, Return of the Obra Dinn devlog (TIGSource) on stable dithering
What it does: shows that screen-space dither "swims" when the camera moves, and fixes it by anchoring the dither pattern to the world.
What we adapt: our Bayer dither is indexed by low-res pixel position PLUS the integer camera texel offset, so the pattern sticks to the world when the camera scrolls (section 2.7).

### 1.10 WebGL2 Fundamentals (webgl2fundamentals.org)
What it does: reference for render-to-texture, framebuffers, MRT (`drawBuffers`), instanced drawing (`drawArraysInstanced`, `vertexAttribDivisor`), data textures, uniform buffer objects, 3D textures.
What we adapt: the raw API patterns for every pass below.

### 1.11 LearnOpenGL, "Shadow Mapping" and "CSM" chapters (Joey de Vries)
What it does: depth map from the light, slope-scaled bias, front-face culling against acne, PCF, fitting the ortho light frustum, texel snapping against shadow shimmer.
What we adapt: one ortho shadow map with bias and PCF, plus light-space texel snapping.

### 1.12 Forward+ and clustered shading (Harada et al. "Forward+", Eurographics 2012; Olsson et al. "Clustered Deferred and Forward Shading", HPG 2012)
What it does: split the screen into tiles, list the lights that touch each tile, shade each pixel only with its tile's lights.
What we adapt: a 2D tiled light list built on the CPU (our camera is top-down, so depth slices add little), stored in a data texture.

### 1.13 Marius Bjorge, "Bandwidth-Efficient Rendering" (ARM, SIGGRAPH 2015)
What it does: dual-filter (Kawase) blur for bloom that is cheap on mobile tilers.
What we adapt: a tiny 2-level glow at low res, then quantized to steps.

### 1.14 Cigolle et al., "A Survey of Efficient Representations for Independent Unit Vectors" (JCGT 2014)
What it does: octahedral normal encoding.
What we adapt: store normals in 2 x 8 bits (enough at our resolution) to keep the G-buffer in RGBA8.

---

## 2. Techniques, decided

### 2.1 Low-res target and integer upscale
- Pick an integer pixel scale `S` from the canvas height so the low-res height lands near 240 (range 200 to 270). At 1280x720, `S = 3`, low-res = 427x240 (round up, crop the last column).
- Phones in portrait (390x844 CSS, DPR 3): use CSS pixels times a capped DPR, then the same rule. Never fractional scale.
- Render the scene into the low-res target with no MSAA, no texture filtering on scene textures (NEAREST), no mipmaps on pixel textures.
- Final pass: draw a full-screen triangle to the canvas, sampling the low-res color with NEAREST.
- User setting "pixel size": small / medium / large shifts the target height (300 / 240 / 180).

### 2.2 Pixel-snapped orthographic camera with sub-texel compensation
- The camera is orthographic, fixed yaw, pitch about 50 to 55 degrees down (MOBA view). Fixed rotation is the key reason this works.
- Each frame: take the wanted camera position, move it into camera space (right, up axes). One low-res texel covers `texelWorld = orthoHeight / lowResHeight` world units on screen. Round the camera-space x and y to whole texels. Rebuild the view matrix from the snapped position.
- Keep the remainder `frac = (wanted - snapped) / texelWorld`, in texels, range -0.5..0.5.
- Render 1 extra texel on each side (target is (W+2)x(H+2)).
- In the upscale pass, shift the sample UV by `frac` texels, i.e. the screen moves by `frac * S` real pixels. The world stays locked to the texel grid, but the view scrolls smoothly at full display precision.
- Moving objects (units) are NOT snapped; they move in sub-texel steps and their edges pop by one texel at a time, which is the correct pixel-art look. Optional: snap unit root positions to the texel grid on the ground plane for extra calm.
- Zoom: only allow zoom levels where `texelWorld` changes in discrete steps (e.g. 3 to 4 preset heights). Smooth zoom would rescale pixels.

### 2.3 Thin G-buffer (one MRT pass)
Opaque geometry writes, in one pass with `drawBuffers`:
- RT0 RGBA8: albedo RGB (already in palette space), A = emissive strength (0..1).
- RT1 RGBA8: octahedral normal (RG), material id (B: selects toon ramp row and flags), object id (A: 8 bits, wraps; only needs to differ between neighbors).
- Depth: DEPTH_COMPONENT24 texture (readable in later passes).
At 429x242 this is about 1 MB total. MRT with 2 color targets is safe on every WebGL2 device (spec minimum is 4).

Why a light pass instead of pure forward: at ~104k pixels, a full-screen lighting pass is very cheap, and it lets the outline, fog and palette passes read normals and ids for free. Overdraw is paid only on the cheap G-buffer write.

### 2.4 Toon lighting with a ramp
- Sun: `n·l` goes through a 1D ramp row (a 256x32 RGBA8 ramp texture, one row per material). 3 to 4 bands. The ramp row also tints shadows toward cool blue and lights toward warm, so color shifts across bands like hand-painted pixel art.
- Shadow term (2.5) multiplies `n·l` before the ramp, so cast shadows land on a band, not a gradient.
- Ambient: hemisphere (sky color above, ground bounce below), then banded.
- Specular: one hard step (`spec > t` gives a highlight pixel) for metal and water only.
- Point lights (2.6): each adds `color * atten * band(n·l)`, where `atten` is quantized to 3 to 4 steps. Stepped falloff gives the "soft colored light pool" in rings of pixels.
- Rim light: done in the outline pass as a convex-edge highlight, not as a fresnel term (fresnel smears at low res).

### 2.5 Shadows: one ortho map, pixel-stable
- Fixed camera means the view footprint on the ground is a known trapezoid. One orthographic sun shadow map that covers it (plus a margin for tall casters) is enough. No cascades.
- Size: 2048x2048 desktop, 1024x1024 phone. Depth only (DEPTH_COMPONENT16 or 24), front-face culling for casters, slope-scaled bias.
- Snap the light frustum to its own texel grid (LearnOpenGL CSM method) so shadow edges do not crawl when the camera scrolls.
- Choose the shadow texel size so one shadow texel is about half a screen texel. Shadows then land crisp at screen resolution.
- Filtering: hardware compare (`TEXTURE_COMPARE_MODE` + `sampler2DShadow`) with 4 taps. The PCF result goes into the toon ramp, so it becomes a hard band edge, optionally with a 1-pixel dithered transition.
- Static/dynamic split (stretch goal): terrain and buildings rarely change, but because the map follows the camera they still need a redraw each frame. Budget is fine; split only if profiling says so.
- Point lights cast no shadow maps. Units get a small soft blob "contact shadow" under the feet from the sun shadow already; torches rely on banded falloff only.
- Cloud shadows: a scrolling noise texture multiplied into the sun term, quantized (cheap mood).

### 2.6 Many point lights: tiled light list in a data texture
- Up to 256 dynamic lights (spells, torches, crystals, projectiles).
- CPU each frame: project each light's sphere to low-res screen rect; tiles are 16x16 low-res pixels (27x15 tiles at 427x240). Build per-tile index lists, max 32 lights per tile.
- Upload: light data into an RGBA32F texture (2 texels per light: position+radius, color+intensity); tile lists into an R8UI or R16UI texture (one row per tile, or a flat offset+count scheme). Data textures avoid uniform limits on phones (section 3).
- The light pass reads only its tile's lights. CPU cost for 256 lights is under 0.3 ms.
- Fallback for devices without float textures: RGBA8 packed light data with positions relative to the camera, 16-bit split across two bytes.

### 2.7 Outlines: outer and inner, from depth, normal and id
Run on the low-res buffers in the composite pass, 4-neighbor kernel:
- Outer outline: for neighbor with depth notably larger (farther) than this pixel, or a different object id with a depth step, this pixel is the near side and gets darkened (multiply by the material's outline color, or a fixed darken). Drawing only on the near side keeps lines 1 pixel and on the object.
- Inner crease highlight: where the normal differs a lot from a neighbor, AND the depth says the edge is convex (neighbor surface bends away from the camera), brighten this pixel toward the light color. Concave creases get nothing or a faint darken. Bias the highlight toward the sun direction so it reads as rim light.
- Thresholds scale with depth (ortho depth is linear, so a fixed threshold mostly works).
- Units get a stronger outline (object id flag) for readability in crowds. Team color can tint the outline of allied/enemy units.

### 2.8 Palette quantization and ordered dither
- Each biome has a palette of 32 to 48 colors (from locked references, chosen by the art lead).
- Precompute a 32x32x32 RGBA8 3D texture LUT: for every RGB cell, the nearest palette color in OKLab. Sampled with NEAREST. One fetch per pixel.
- Before the lookup, add a small 4x4 Bayer offset (amplitude about half a palette step) only where the pixel's color is between palette entries (gradients: fog, light falloff, sky). Hard-banded areas stay flat because they already sit on a palette color.
- Dither index = (lowResPixel + cameraTexelOffset) mod 4, so dither sticks to the world (Obra Dinn lesson).
- A "palette off" debug toggle shows the raw banded render for tuning.

### 2.9 Emissive glow in pixel style
- Emissive from RT0.A, plus bright light-pass results above a threshold, written into a half-res-of-low-res buffer (214x120).
- Two-level dual-Kawase blur (214x120 then 107x60), then upsample with NEAREST and quantize the glow to 2 to 3 steps.
- Added before palette quantization, so glow halos become stepped rings of palette colors, not smooth blur. Glow never blurs the base image itself.

### 2.10 Fog of war as a texture
- Map grid: 256x256 R8 texture over the whole map (about 0.5 world unit per cell, tune to map size).
- Vision update at 10 Hz: on the GPU, clear to 0 and draw each friendly vision source as an instanced disc (with height-blocking for cliffs done via a precomputed visibility mask per high-ground area, kept simple). Write "visible now" into one channel; max-blend "explored" into a second texture (RG8).
- Temporal ease: lerp toward the new value over about 0.2 s so edges do not pop, done in a tiny ping-pong pass.
- The light pass samples fog with world XZ (bilinear on the small fog texture is allowed), then quantizes to 3 levels (visible / explored / unknown) with a 1 to 2 pixel dithered edge. Explored = darker and desaturated through a ramp; unknown = near-black with palette tint.
- Units in fog are hidden on the CPU (gameplay), not by the shader.

### 2.11 Water in pixel style
- Flat plane, own pass after opaque, reading the scene depth.
- Depth difference (water surface vs terrain below) drives color bands (shallow, mid, deep) and a 1 to 2 pixel foam line at the shore.
- Surface normal from two scrolling noise textures, quantized; gives stepped sparkle pixels via the hard specular step.
- Refraction: sample the low-res scene color with a small offset (whole texels) from the noise. Reflection: sky/ambient color plus sun sparkle, no planar reflection pass.
- Foam and ripples around moving units: a small "ripple" texture splatted from unit positions (optional).

### 2.12 Foliage in pixel style
- Grass: instanced small cards or blade triangles, a few thousand visible, drawn into the G-buffer with alpha cutout (no blending). Each instance uses the terrain normal, not its own, so the field shades as one surface (t3ssel8r method). Wind: vertex sway from a scrolling noise in world space, quantized to whole-texel offsets near the tips to avoid sub-pixel shimmer (inferred).
- Bend near units: units write their positions into a small "trample" texture; grass reads it.
- Trees: trunk mesh plus canopy made from clustered blobs (low-poly spheres or cards) whose normals point away from the canopy center. That gives the clean round light/dark split of pixel-art trees. Leaf color steps come from the toon ramp.
- Culling: by ground chunk against the camera rect (ortho makes this a 2D rect test).

### 2.13 Particles in the low-res buffer
- Instanced quads, pixel-sized (size in whole texels), drawn after the light pass into the low-res color buffer, depth-tested against scene depth.
- Two blend modes only: opaque cutout (debris, sparks, dust) and additive (magic, fire), additive also written into the glow buffer.
- Simulation on the CPU in a typed array (up to ~4000 particles), uploaded per frame with `bufferSubData`. GPU transform feedback is a later option.
- Particles are snapped to the texel grid in the vertex shader (position rounded in camera space) so they never blur across 2 pixels. Colors come from the palette.

### 2.14 Instanced crowds and skinning
- Lane units (minions) of one kind share one mesh: one `drawElementsInstanced` per kind per team.
- Per-instance attributes: position (vec3), yaw (float), scale, team tint, animation clip + time. Up to 16 vertex attribs total, so keep the per-instance layout at 3 to 4 vec4.
- Skinning: bone matrices for all instances go into an RGBA32F texture (3 texels per bone, 4x3 matrix). Shader fetches with `texelFetch(boneTex, ivec2(boneIndex*3+k, instanceRow))`. This sidesteps the uniform limit (a 30-bone rig would need 90 vec4 per character).
- Procedural animation (from the animation research) produces bone transforms on the CPU; pose step (1.2) holds poses.
- Heroes use the same path with instance count 1.

---

## 3. WebGL2 limits to respect on phones

Spec minimums for WebGL2 (ES 3.0), which we design to; real phones are at or above these:
| Limit | Minimum | Our rule |
| --- | --- | --- |
| MAX_VERTEX_UNIFORM_VECTORS | 256 | Keep under 128. No bone or light arrays in plain uniforms. |
| MAX_FRAGMENT_UNIFORM_VECTORS | 224 | Keep under 64 per shader. Lights go in data textures. |
| MAX_UNIFORM_BLOCK_SIZE | 16384 bytes | One per-frame UBO (camera, sun, time) well under 4 KB. |
| MAX_TEXTURE_IMAGE_UNITS (fragment) | 16 | The light pass uses at most 10. |
| MAX_VERTEX_TEXTURE_IMAGE_UNITS | 16 | Bone texture, trample, wind noise. |
| MAX_VERTEX_ATTRIBS | 16 | Mesh 4 + instance 4 = 8. |
| MAX_DRAW_BUFFERS / COLOR_ATTACHMENTS | 4 | We use 2. |
| MAX_TEXTURE_SIZE | 2048 | Shadow map 2048 max, 1024 on phones. |
| MAX_3D_TEXTURE_SIZE | 256 | Palette LUT is 32^3. |
| MAX_VARYING_VECTORS | 15 | Keep under 8. |
| MAX_SAMPLES | 4 | We use no MSAA. |

Feature traps:
- Float render targets need `EXT_color_buffer_float` (half float RGBA16F is also behind it, or `EXT_color_buffer_half_float`). Do NOT depend on them: all our render targets are RGBA8, depth, or R8/RG8. Light data is a float texture that we only sample, which core WebGL2 allows; but linear filtering of float textures needs `OES_texture_float_linear`, which many iPhones lack, so data textures use `texelFetch` only.
- Highp in fragment shaders is required by WebGL2, but some mobile GPUs are slow in highp; use `mediump` for color math, `highp` for depth and world position.
- Depth textures: DEPTH_COMPONENT24 + UNSIGNED_INT, NEAREST filter, are core. For the shadow map use COMPARE mode with LINEAR filter for 2x2 hardware PCF.
- Integer textures (R16UI) need `usampler2D` and `texelFetch`; no filtering.
- Context loss: handle `webglcontextlost` / `restored` and rebuild all GPU objects from source data.
- Tilers (Mali, Adreno, Apple): every framebuffer switch costs a resolve. Keep passes few, clear every target at the start of its pass, use `invalidateFramebuffer` on depth after the last read.
- Some Mali/Adreno parts reject shaders with large uniform arrays even under the stated limit (the repo already hit this with 256-vector phones in another game). Another reason to keep arrays in textures.
- Check `getShaderPrecisionFormat` and `MAX_*` at startup; log them in a debug overlay.

---

## 4. Our pipeline

Ordered passes. Low-res target L = 429x242 (427x240 plus a 1-texel margin) at 1280x720 output (S = 3). Costs are GPU time targets on a mid-range phone (e.g. Adreno 6xx / Apple A13 class); desktop should be 3 to 5 times faster. Frame budget 16.6 ms; GPU target 8 ms total, CPU render work under 3 ms.

1. **CPU frame prep** (CPU 1.5 ms): camera snap and sub-texel remainder; frustum rect culling per chunk; build instance buffers (units, grass, trees, particles); tiled light lists; bone texture upload. No GPU cost; uploads under 300 KB per frame.
2. **Fog-of-war update** (GPU 0.1 ms, at 10 Hz): instanced vision discs into 256x256 RG8, then ease pass.
3. **Sun shadow map** (GPU 1.2 ms): depth only, 1024 to 2048 square, terrain chunks, buildings, trees, units (instanced, skinned). Front-face culled, snapped to its texel grid.
4. **G-buffer pass** (GPU 1.5 ms): opaque terrain, buildings, props, trees, grass (cutout), units, heroes. MRT: albedo+emissive, normal+material+id, depth. Front to back by chunk for early-z.
5. **Light pass** (GPU 1.0 ms, full-screen on L): sun via toon ramp with shadow PCF and cloud shadow, hemisphere ambient, tiled point lights with stepped falloff, fog of war, distance tint. Writes lit color (RGBA8) and glow seed.
6. **Water pass** (GPU 0.4 ms): water planes depth-tested, read scene depth and lit color; depth bands, foam, quantized sparkle, offset refraction.
7. **Particles and effects** (GPU 0.5 ms): instanced pixel quads, cutout then additive; additive also feeds glow seed. Ground decals (spell circles, range rings) also here.
8. **Glow** (GPU 0.3 ms): downsample to 214x120 and 107x60 with dual-Kawase, upsample, quantize to steps.
9. **Composite on L** (GPU 0.5 ms): outer outlines and convex-edge highlights from depth/normal/id, add stepped glow, world-anchored Bayer dither, palette 3D LUT. Output RGBA8 L.
10. **Upscale to canvas** (GPU 0.4 ms at 1280x720): nearest sample with sub-texel shift (`frac * S` pixels), crop the margin.
11. **UI** (GPU 0.4 ms): HUD drawn by the engine at native resolution in pixel fonts and 9-slices, or at an integer multiple of L for a matching pixel grid. Health bars over units drawn in pass 7 at L resolution so they are true pixels.

Total GPU target: about 6.3 ms mid phone at 1280x720, leaving headroom. Draw call target: under 150 per frame (instancing keeps crowds at 1 call per unit kind).

Checks to build with the engine:
- Shimmer test: scroll the camera at slow constant speed for 10 s; diff consecutive low-res frames after undoing the integer texel shift. Static pixels must match exactly.
- Timing: `EXT_disjoint_timer_query_webgl2` per pass where available; else CPU frame time with a 200-unit, 128-light stress scene.
- Limits log: print the `MAX_*` values and extension list at startup in debug mode.
- Visual: screenshot grid of each pass toggle (palette off, outlines off, glow off) to compare against the locked references.
