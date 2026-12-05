# Fast 2D lighting and shadows for Hairline (WebGL2, about 480x270)

Status: partial. Web search worked. Page fetches were not tried; all facts come from search-result excerpts and my own arithmetic. Anything not seen in an excerpt is marked "unverified". Costs in ms are my estimates for an integrated GPU. They are NOT measured. The perf HUD must replace them with real numbers.

## Sources
- S1: Rong and Tan, "Jump Flooding in GPU with Applications to Voronoi Diagram and Distance Transform", ACM I3D 2006. https://www.comp.nus.edu.sg/~tants/jfa.html (PDF: https://www.comp.nus.edu.sg/~tants/jfa/i3d06.pdf)
- S2: Rong and Tan, "Utilizing Jump Flooding in Image-Based Soft Shadows". https://www.comp.nus.edu.sg/~tants/softShadow/p173-rong.pdf
- S3: Rong and Tan, "Variants of Jump Flooding Algorithm". https://www.comp.nus.edu.sg/~tants/jfa/JFA-Variants.pdf
- S4: Sannikov, Radiance Cascades (2023). The original write-up was only seen as a link cited by blogs. Unverified first-hand. Used in Path of Exile 2 for screen-space illumination (via the arXiv summary below).
- S5: Freeman, Sannikov, Margel, "Holographic Radiance Cascades for 2D Global Illumination", arXiv 2505.02041 (May 2025). https://arxiv.org/abs/2505.02041
- S6: Osborne, Sannikov, "Radiance Cascades: A Novel High-Resolution Formal Solution for Multidimensional Non-LTE Radiative Transfer", arXiv 2408.14425 (2024). https://arxiv.org/abs/2408.14425 (the "bilinear fix" is from here)
- S7: Chalmers master's thesis on 2D screen-space Radiance Cascades. https://odr.chalmers.se/bitstreams/256da4eb-990c-4e51-aae1-c7878609e314/download
- S8: Jason McGhee, interactive Radiance Cascades walkthrough. https://jason.today/rc (seen only through a proxy copy; check the original)
- S9: 80.lv news on Radiance Cascades. https://80.lv/articles/radiance-cascades-new-approach-to-calculating-global-illumination
- S10: Inigo Quilez, "Soft shadows in raymarched SDFs". https://iquilezles.org/articles/rmshadows
- S11: Ryan Kaplan (rykap), "Distance fields" (2D SDF use). https://rykap.com/2020/09/23/distance-fields
- S12: "Fast 2D shadows in Unity using 1D shadow mapping", Game Developer. https://gamedeveloper.com/programming/fast-2d-shadows-in-unity-using-1d-shadow-mapping
- S13: Mattdesl, "2D Pixel Perfect Shadows", LWJGL basics wiki. https://github.com/mattdesl/lwjgl-basics/wiki/2D-Pixel-Perfect-Shadows
- S14: Marius Bjorge (ARM), "Bandwidth-Efficient Rendering", SIGGRAPH 2015 (dual filter blur). https://community.arm.com:443/cfs-file/__key/communityserver-blogs-components-weblogfiles/00-00-00-20-66/siggraph2015_2D00_mmg_2D00_marius_2D00_slides.pdf
- S15: ARM blog, "Post-processing effects on mobile: optimization and alternatives". https://developer.arm.com/community/arm-community-blogs/b/mobile-graphics-and-gaming-blog/posts/post-processing-effects-on-mobile-optimization-and-alternatives
- S16: Masaki Kawase, GDC 2003 (origin of the Kawase blur; named in S14 coverage; talk not read).
- S17: Dead Cells sources already in `research/deadcells-look.md` (Vasseur, Game Developer 2018; 80.lv interview). Backgrounds are pixel art redrawn as normal maps and lit by a dynamic light system.
- S18: Hand-drawn normal maps for 2D, Game Developer, "The Siege and the Sandfox". https://gamedeveloper.com/art/adding-depth-to-2d-with-hand-drawn-normal-maps-in-i-the-siege-and-the-sandfox-i-
- S19: "Analysis and Compilation of Normal Map Generation Techniques for Pixel Art", arXiv 2212.09692. https://arxiv.org/abs/2212.09692
- S20: RTSDF, "Generating Signed Distance Fields in Real Time for Soft Shadow Rendering", arXiv 2210.04449. https://arxiv.org/abs/2210.04449

## Numbers that matter
- 480 x 270 = 129,600 pixels. That is 1/16 of 1080p (2,073,600). One full-screen pass is cheap. Passes are limited by driver and bandwidth overhead more than by shader math.
- 60 fps = 16.67 ms per frame. Target for the whole frame on an integrated GPU: 8 ms of GPU work, which leaves 2x headroom. (My rule, not a source.)
- Light count per frame is the main cost multiplier. A pixel loop of N lights times S march steps is 129,600 x N x S texture reads. At N=8, S=24 that is about 24.9 million reads. That is small. (Arithmetic.)

## The techniques compared

Cost class is for 480x270 on an integrated GPU. "Mobile risk" is about phones and WebGL2 limits.

### 1. Normal-mapped point and spot lights in a deferred pass
- What: draw the scene to a G-buffer (albedo, normal, emissive/material). One full-screen pass loops over lights and computes N.L, falloff, spot cone, rim.
- Cost: low. About 0.3 to 1 ms for 8 to 16 lights at this size (estimate).
- Quality: this is the Dead Cells shading model: art plus normal maps lit by dynamic lights (S17, S18). No shadows by itself.
- Memory: G-buffer at 480x270. RGBA8 x 3 = 1.5 MB. Negligible.
- Mobile risk: low. Needs MRT (WebGL2 has it, min 4 draw buffers guaranteed by spec; verify with `gl.MAX_DRAW_BUFFERS`).
- Link: S17, S18, S19.
- Hairline note: no sprite normal maps exist. Normals come from the procedural body builder (shape DSL gives depth per pixel). That fits the brief.

### 2. 1D polar shadow maps
- What: per light, render occluders, then reduce to a 1D texture (angle to nearest-hit distance). Sample it when lighting. (S12, S13)
- Cost: per light, one pass over a small occluder image plus one pass of N columns. Scales linearly with light count. With 8 shadow-casting lights about 8 extra passes (estimate: 0.5 to 2 ms).
- Quality: hard shadows by default. Soft needs blur or multiple taps. Wrap at 0/360 degrees is a known trap (S12).
- Memory: one small texture per light (for example 360 to 1024 x 1). Cheap.
- Mobile risk: medium. Many draw calls and per-light render target switches cost on tiled GPUs.
- Link: S12, S13.

### 3. SDF ray-marched soft shadows
- What: store a distance field of occluders. For each pixel and light, march from the pixel to the light. Penumbra factor is the minimum of k * d / t over the steps (S10). Soft shadows come almost free from the SDF (S10).
- Cost: N lights x S steps per pixel. With S = 16 to 32 it is a few reads per light per pixel. Estimate 1 to 3 ms for 8 lights (arithmetic above plus guess).
- Quality: good soft shadows with variable penumbra. Known artefacts: banding and stepping skips (S10). Light inside a solid tile needs care.
- Memory: one R16F or RG16F texture at 480x270 (or half). Under 1 MB.
- Mobile risk: low to medium. Loops with dynamic bounds can be slow on older mobile GPUs (unverified). Use constant bounds.
- Link: S10, S11, S20.

### 4. Jump flood SDF generation
- What: JFA builds a Voronoi diagram or distance transform in about log2(max(w,h)) passes, with run time independent of the number of seeds (S1). It is approximate (S3 gives variants that cut errors). S2 uses it for image-based soft shadows.
- Cost: for 480x270, ceil(log2(480)) = 9 passes of a 5-read shader (arithmetic). About 0.2 to 0.5 ms (estimate). Run only when the occluder set changes, not each frame.
- Quality: errors are small and sit near Voronoi borders (S1, S3). Fine for soft shadows.
- Memory: two ping-pong RG16F or RG32F targets (for example RG16F, 480x270, 0.5 MB each).
- Mobile risk: low to medium. Needs float or half-float render targets: `EXT_color_buffer_float` in WebGL2. This is widely available but not guaranteed; unverified for every phone. Fallback: RGBA8 with packed 8.8 coordinates (480 fits in 9 bits, so pack into two 16-bit values over RGBA8).
- Link: S1, S2, S3.
- Option for the tilemap: the room is a grid. Distance to the nearest solid tile can be computed exactly on the CPU once per room (a two-pass chamfer or exact EDT) and uploaded. Then JFA is only needed for dynamic occluders (doors, bosses). This is my design idea, not a source.

### 5. Radiance cascades (Alexander Sannikov)
- What: a probe grid in several cascades. Low cascades have many spatial probes with few angles and short ray intervals. High cascades have few probes with many angles and long intervals. Merge from the top cascade down. Gives diffuse global illumination and soft shadows with no noise, with cost nearly independent of light count and scene complexity (S6, S8). Used in Path of Exile 2 for screen-space illumination (S5).
- Cost: S5 gives about 4(N+3+2^-N) ray calculations per output value, and about 52 per base probe on 1024x1024, for its variant. Treat that as an order of magnitude only. For 480x270 with a 4-ray base (S6: base 4 angular samples, next 8 with twice the spacing) and 5 to 6 cascades, my estimate is 1 to 3 ms. Unmeasured.
- Quality: best of the list for emissive pixels lighting the scene and for bounce light. Weakness: small penumbras have errors (S5). Default form shows ring artefacts around lights. The bilinear fix removes them (S5, S6).
- Memory: cascade textures hold the same number of texels each (a known property of the method, per S8; I did not verify the exact count). About 4 to 8 MB at 480x270 for RGBA16F. Estimate.
- Mobile risk: medium to high. Many dependent texture reads, float targets and a fixed 6 to 8 pass chain. Use as a high-tier option only.
- Link: S4 to S9.

### 6. Screen-space shadows
- What: march in screen space against a depth or height value. For 2D with fake height, march the height buffer toward the light.
- Cost: like SDF march, but needs a height buffer and many steps for a long reach.
- Quality: only sees what is on screen. Pops at screen edges and gives thin-feature artefacts. For a side-view 2D game with no real depth it has little meaning. Skip. The unit "contact shadow" idea can be a cheap extra on characters (unverified usefulness).
- Memory: one height channel in the G-buffer. Free.
- Mobile risk: low.
- Link: none found for 2D specifically. Unverified.

### 7. Light occluders from a tilemap
- What: the tilemap is the occluder. Build a one-channel "solid" mask at 480x270 by drawing tiles (one instanced draw) into an R8 texture. Feed it to JFA (4) or to a polar map (2).
- Cost: one instanced draw. Under 0.1 ms. Rebuilt only on room change or when a destructible changes.
- Quality: exact at pixel scale. Thin pixel walls cast pixel-exact shadows. Alternative: merge tiles into polygon edges on the CPU. Only needed for 1D polar maps.
- Memory: R8 480x270, 0.13 MB.
- Mobile risk: low.
- Link: S13 (occluder FBO step).
- Rule for Hairline: some solids must NOT occlude (glass, thin carbon wires, a grating). Use a second channel for "transmits light" so the mask can be semi-transparent. Light through a transparent gate is physically fine.

### 8. Emissive pixels that light the scene
- What: the emissive channel of the G-buffer is a light source. Three ways: (a) bloom only (cheap, no real lighting); (b) blur the emissive layer and add it as ambient colour (cheap fake); (c) a real source in radiance cascades (S5, S6).
- Cost: (a) and (b) are one downsample chain, 0.2 to 0.5 ms. (c) is part of the cascade pass.
- Quality: (b) gives glow on nearby walls but no shadows. (c) gives correct light, correct shadows.
- Memory: the emissive buffer. RGB8 is enough for scene glow; HDR needs RGBA16F.
- Mobile risk: (a) and (b) low. (c) see item 5.
- Link: S5, S14.

### 9. Volumetric light shafts
- What: radial blur from the light position, or a march through the SDF accumulating light where the ray is not occluded. For 2D, sample the shadow result along the ray toward the light and sum with a density term.
- Cost: 16 to 32 samples per pixel per shaft light. Use it for 1 to 2 hero lights only, at half resolution. About 0.3 to 0.8 ms (estimate).
- Quality: looks right for dust in a lit chamber. In a chip the physical basis is thin: there is no air. Use for EUV plasma glow, vapor and sealed-gas scenes only. Mark "game license" in the codex for any shaft in a vacuum tier. (EUV tools run in vacuum, since 13.5 nm light is absorbed by gas; this is general knowledge, source to be added by the facts agent.)
- Memory: one half-res RGBA8 target. 0.2 MB.
- Mobile risk: medium (sample count).
- Link: S10 for the march idea. No 2D shaft source found. Unverified.

### 10. Ambient occlusion in 2D
- What: from the SDF, AO at a pixel is the sum over a few taps of (step distance minus sampled distance). Or from the solid mask, a blur of occupancy. No extra pass if the SDF exists.
- Cost: 4 to 6 reads per pixel in the lighting pass. Under 0.3 ms.
- Quality: grounds tiles and props. Darkens corners and crevices. This also helps dark rooms stay readable by giving form in the ambient term.
- Memory: none beyond the SDF.
- Mobile risk: low.
- Link: the same SDF as S10 and S11. The AO form is from general SDF practice (Quilez, iquilezles.org; page for AO not fetched, so unverified).

### 11. Bloom
- What: threshold, downsample chain, upsample chain, add. The dual filter (S14) downsamples and upsamples with different kernels and a constant sampling distance. ARM and Nordeus found similar speed to a downscaled Gaussian and a better look (S15). One 2025 benchmark found mipmap bloom fastest in its test, so results depend on hardware (unverified, from search excerpt only).
- Cost: at 480x270 with 4 levels (240x135, 120x68, 60x34, 30x17) the whole chain is about 0.1 to 0.3 ms (estimate). The pixel count is tiny.
- Quality: soft glow. Do bloom on the low-res target, then upscale. Bloom taken after the upscale to 1080p would cost 16x more and look finer than the pixel grid. Keep it in low-res space so the glow stays chunky.
- Memory: under 0.3 MB for the chain.
- Mobile risk: low.
- Link: S14, S15, S16.

## Comparison table

| Technique | Cost (est.) | Quality | Memory | Mobile risk | Hairline use |
|---|---|---|---|---|---|
| Deferred normal lights | 0.3 to 1 ms | no shadows | 1.5 MB | low | base, always |
| 1D polar shadow map | 0.5 to 2 ms | hard | tiny | medium | skip |
| SDF soft shadows | 1 to 3 ms | soft, variable | under 1 MB | low to medium | core |
| JFA SDF build | 0.2 to 0.5 ms, on change | small errors | 1 MB | low to medium | dynamic occluders |
| Radiance cascades | 1 to 3 ms | best, GI, bounce | 4 to 8 MB | medium to high | high tier |
| Screen-space shadows | varies | edge pops | none | low | skip |
| Tilemap occluders | under 0.1 ms | exact | 0.13 MB | low | input to SDF |
| Emissive lighting (blur) | 0.2 to 0.5 ms | fake, no shadow | small | low | low and mid tier |
| Light shafts | 0.3 to 0.8 ms | good, few lights | 0.2 MB | medium | high tier, hero lights |
| 2D AO | under 0.3 ms | grounds forms | none | low | mid and up |
| Bloom (dual filter) | 0.1 to 0.3 ms | soft glow | 0.3 MB | low | all tiers |

## Recommended design

Name: **SDF-lit deferred 2D**, with radiance cascades as an optional high tier.

### Pipeline per frame (480x270 low-res target)
1. **G-buffer pass.** Draw the world (tiles, props, body parts, particles) into MRT: albedo+alpha, normal (xy) + height + material id, emissive. Instanced and batched. Budget 1.5 ms.
2. **Occluder mask.** Tiles into R8 with a "transmit" channel. Only on room change, or when a dynamic occluder moves (then redraw only the changed rect). Under 0.1 ms most frames.
3. **SDF.** Static room SDF is built once per room (CPU exact EDT, upload, or JFA at load). Dynamic occluders: JFA (9 passes) only when present. Budget 0.3 ms average.
4. **Light pass.** One full-screen shader. Loop over up to 8 lights (uniform array, constant loop bound). Per light: N.L with the normal, falloff, spot cone, SDF soft shadow with 16 to 24 steps, rim term. Add ambient with SDF AO. Add emissive. Budget 2.5 ms.
5. **Bloom.** Dual filter, 4 levels, in low-res space. Budget 0.3 ms.
6. **Grade and upscale.** Palette-aware colour grade (lookup of a small 3D or 2D LUT), integer nearest scale to canvas. Budget 0.3 ms.

Sum: about 5 ms GPU on an integrated GPU (estimate, 30% of the frame). Leaves 11 ms for the browser, the compositor and the CPU. The estimate must be checked on real hardware. If the total goes over 8 ms, drop a tier.

Per-light culling: the CPU picks the 8 lights nearest the camera by influence. A light beyond its radius is skipped. Hard cap 8 shadow-casting lights, 16 non-shadow lights (the second 8 skip the march). The cap is my design choice.

Why this and not the others:
- It reuses one SDF for shadows, AO, glow bleeding and light shafts. One data structure, four effects.
- Tilemap rooms make the SDF nearly free to build.
- Cost does not blow up with pixel count at 480x270.
- Fewer render target switches than 1D polar maps (better on tiled mobile GPUs).
- Radiance cascades give the nicest emissive and bounce light, but cost, memory and mobile risk are higher. Add it only after the base ships and is measured.

### Quality ladder
Names map to the settings menu and to auto-drop when the 60 fps frame time slips.

| Tier | Shadows | Lights | Steps | AO | Bloom | Extras |
|---|---|---|---|---|---|---|
| Low | hard, 1 shadow light (the player's) | 4 | 12 | off | 2 levels | none. Emissive added as a flat colour. |
| Medium | soft SDF, 4 shadow lights | 8 | 16 | 4 taps | 3 levels | blurred emissive ambient |
| High | soft SDF, 8 shadow lights | 16 | 24 | 6 taps | 4 levels | 1 to 2 hero light shafts at half res, dynamic occluders via JFA |
| Ultra | radiance cascades for GI and emissive bounce (SDF shadows kept for direct lights) | 16 | 32 | from cascades | 4 levels | all of High. Float targets required. |

- Auto-tier: if the 30-frame average GPU time (via `EXT_disjoint_timer_query_webgl2` where present, else frame time) is over 12 ms for 2 seconds, drop one tier. Raise only on user request. (Timer query availability on browsers is unverified; it is often disabled. Fall back to rAF delta.)
- Resolution never changes. The pixel grid is part of the look. If still too slow at Low, lower the light count first.
- Fallback if float targets are missing: use RGBA8 packing for the SDF (distance in a 16-bit pair), and run Low.

### How the Dead Cells look is made
All of this is from S17 and general practice. The numbers are Hairline choices.
1. **Normal-lit pixel bodies.** Dead Cells renders each frame with a normal map from a 3D model (S17). Hairline builds its bodies from the shape DSL and writes a normal and a height value per pixel into the G-buffer. Same result: pixel art with a volume that reacts to light.
2. **Rim light.** In the light pass, add a rim term where the normal faces away from the viewer and toward the light: rim = pow(1 - N.z, 3) x max(dot(N.xy, L.xy), 0) x light colour. A back light (a fixed per-room "key" at the back) gives a thin bright edge on the silhouette. This is the strong silhouette in the brief. It is my formula, not a Dead Cells source.
3. **Glow.** Emissive pixels go into bloom (item 11). Small hot pixels (weapon edges, eyes, plasma) get a 1 to 2 px bright core and a soft halo. Because bloom runs in low-res space, the halo is chunky pixels, not smooth blur.
4. **Dark rooms that stay readable.** Four rules:
   - Never let ambient go to black. A floor of ambient colour per biome (for example 12 to 18% of albedo, a tinted tone). Value is a starting point to tune against the reference frames.
   - Light only the shapes. Albedo and normal give form even in ambient, and SDF AO adds dark in corners, so geometry still reads.
   - Put a faint player light on the hero (radius about 3 to 5 character heights; tune) so the player is always the brightest thing nearby.
   - Colour grade lifts the darks and keeps a limited palette per biome (palette LUT). Dark is a hue, not a grey.
5. **Palette limit per biome.** The grade LUT maps to a small palette (the brief asks for this). The exact Dead Cells palette size is unverified (see `deadcells-look.md`). Hairline picks 24 to 32 colours per biome as a working number.
6. **Hit flashes and screen pops.** Emissive flash on the G-buffer plus a one-frame bloom boost. Cheap, and reads well.

### Hard-sci-fi fit (light in each tier)
- Facts to verify by the facts agent, not taken from sources in this pass: EUV wavelength 13.5 nm (in the brief, from the video); it is absorbed by nearly all materials including air, so EUV tools run in vacuum (general knowledge, source needed).
- At scales smaller than the wavelength of visible light (about 400 to 700 nm), geometric ray lighting is not real physics. Below that, "light" in the game is a game license. Show it as electron-beam or field glow, and say so in the codex. The shadow system stays as a gameplay tool.
- The material colour of a glow can come from real physics: thermal glow follows blackbody colour (red to white with temperature); hot-carrier electroluminescence is dim and near-infrared in silicon (unverified details; needs a source). Use the thermal colour ramp for heat glow.

## Risks and tests
- Float render targets in WebGL2 need `EXT_color_buffer_float`. Check at start and choose the fallback.
- Dynamic loop bounds in GLSL ES 3.00 are allowed but can be slow on some mobile GPUs (unverified). Use constants and unroll tiers with `#define`.
- Perf HUD: per-pass timings with a timer query if present. Log to the status file.
- A visual test: render the same frame at each tier and compare to the reference frames in `refs/video/`. Critics check rim, glow and dark-room readability by eye plus a luminance check (the darkest room must keep mean luminance above a set floor; start at 8% and tune).
- Not tested here: phone GPUs, real integrated-GPU timings, timer queries. All ms figures above are estimates.

## Open items (unverified)
- Sannikov's original 2023 paper text (not read; only cited via S5, S6, S9).
- Exact RC memory use at 480x270.
- Whether Dead Cells uses shadow casting at all. The excerpts only confirm dynamic lighting with normals (S17). Treat Dead Cells shadows as unverified.
- A 2D light-shaft source.
- Real timings on target hardware.
