# Hairline: WebGL2 pixel rendering research

Scope: how to draw a pixel-art game in WebGL2 where nothing is a fixed sprite.
Date: 2026-12-03. Written for the engine in `public/hairline/engine/`.

## How to read the evidence marks

- **[searched]** I found this with WebSearch in this session. The URL is listed.
- **[memory]** I know this from training. I could not re-open the page. Treat as "check before you cite in the codex".
- **[unverified]** I could not confirm it. Do not put it in the codex as fact.

Many search results were secondary write-ups. I say so where it matters.
The web fetch tool was not used. Exact numbers from slides were not re-read.

## 1. Low-resolution framebuffer and integer upscaling

Plan: render the whole world into a small RGBA8 texture (for example 480x270), then draw that texture to the canvas with NEAREST filtering.

Facts:
- The simplest WebGL way is a framebuffer with a low-res texture, then draw it full screen with NEAREST. [searched] webglfundamentals QnA "how to get pixelize effect in webgl": https://webglfundamentals.org/webgl/lessons/webgl-qna-how-to-get-pixelize-effect-in-webgl-.html (the webgl2fundamentals mirror also exists).
- Bevy's `pixel_grid_snap` example does the same: low-res target, then integer camera scaling. [searched] https://bevyengine.org/examples/2d-rendering/pixel-grid-snap
- MDN's "Crisp pixel art look" covers `image-rendering: pixelated` for the CSS route. [searched] https://developer.mozilla.org/en-US/docs/Games/Techniques/Crisp_pixel_art_look
- MDN WebGL best practices also says: if performance is bad, render to a low-res context and upscale. [searched] https://developer.mozilla.org/en-US/docs/Web/API/WebGL_API/WebGL_best_practices

Choosing the scale:
- Internal size 480x270 is 16:9. 480x270 x 4 = 1920x1080 exactly. [arithmetic]
- Pick `scale = max(1, floor(min(cw / 480, ch / 270)))`. Center the image. Fill the borders with a dark color or a blurred, tinted copy.
- Where the window is not a multiple, there are two choices. (a) Letterbox at the integer scale. (b) Keep integer scale for the picture and widen the internal width a little (for example 480 to 560) so the world fills the window. Option (b) shows more world on wide screens. Gameplay must then not depend on width. Decide in `DECISIONS.md`.
- Use `devicePixelRatio`. Set `canvas.width = cssWidth * dpr`. Compute the scale in device pixels. On a 390 css px wide phone at dpr 3, the device width is 1170. 1170 / 480 = 2.4, so scale 2. [arithmetic]

Sketch, upscale pass (fragment):

```glsl
#version 300 es
precision highp float;
uniform sampler2D uScene;   // 480x270, NEAREST, CLAMP
uniform vec2 uSrcSize;      // 480, 270
uniform vec2 uSubPx;        // camera remainder in source pixels, 0..1
uniform float uScale;       // integer
in vec2 vUv; out vec4 o;
void main(){
  // uv in source pixels, shifted by the sub-pixel remainder
  vec2 p = vUv * uSrcSize + uSubPx;
  o = texelFetch(uScene, ivec2(floor(p)), 0);   // exact, no filter
}
```

Use `texelFetch` so the filter state cannot blur it. Set NEAREST anyway.

## 2. Pixel-perfect camera and sub-pixel handling

Problem: if the camera moves by fractions of a low-res pixel, shapes shimmer and swim.

Rule set (all from the sources listed, combined by me):
1. Keep the camera position as a float in world units for game logic and smoothing.
2. For drawing, snap the camera to an integer low-res pixel: `camPx = floor(cam)`.
3. Snap each moving object's draw position to an integer low-res pixel too. Otherwise a body moves in 1-pixel steps while the camera moves in 1-pixel steps at different times, and the picture shimmers. A forum thread says the same: snap camera and sprites to one grid. [searched] https://forum.kirupa.com/t/how-do-you-keep-pixel-art-sprites-crisp-while-the-camera-pans-smoothly/680486 (forum, low authority).
4. Smooth camera feel at high refresh: render the low-res target one pixel larger on each axis (481x271), and in the upscale pass offset by the remainder `fract(cam)`. This gives smooth scrolling of the whole picture while the pixels inside stay a crisp grid. This is a widely used trick. [memory] I cannot name one primary source. Call it "common practice" in docs.
5. Hairline rule for procedural parts: limbs, tails and cloth are verlet points. Their physics positions stay float. Their SDF centers are rounded to pixel centers at draw time. Shape edges come from SDF at pixel centers, so they stay hard.
6. Rotation of a part: a rotated SDF is still evaluated at pixel centers. No resampling blur. This is the main win of SDF drawing over rotated sprites.

Sketch, camera:

```js
const camF = {x, y};               // float, game logic
const camI = {x: Math.floor(camF.x), y: Math.floor(camF.y)};
const sub  = {x: camF.x - camI.x, y: camF.y - camI.y};   // 0..1 for the blit offset
```

## 3. Instanced batching

Goal: draw thousands of shapes (body parts, tiles, particles, light cones) with few draw calls.

WebGL2 facts:
- Instancing is core in WebGL2: `drawArraysInstanced`, `drawElementsInstanced`, `vertexAttribDivisor`. The `ANGLE_instanced_arrays` extension is only for WebGL1. [searched] https://developer.mozilla.org/en-US/docs/Web/API/WebGL2RenderingContext/vertexAttribDivisor and https://developer.mozilla.org/en-US/docs/Web/API/ANGLE_instanced_arrays
- Keep a unit quad (4 vertices, triangle strip) in one buffer. Keep per-instance data in a second buffer with divisor 1.
- Upload per frame with one `bufferSubData` from a reused `Float32Array`. Avoid creating arrays per frame. Avoid getters such as `getUniformLocation` in the loop; cache them. [searched] MDN best practices (URL above).
- Use a Vertex Array Object (core in WebGL2) so one `bindVertexArray` sets all attributes.

Instance layout (suggested, 16 floats = 64 bytes, aligned):

| attr | type | meaning |
|---|---|---|
| iPosSize | vec4 | x, y, half-width, half-height (low-res pixels) |
| iRot | vec2 | cos, sin |
| iShape | vec4 | shape id, param a, param b, param c (radius, thickness, seed) |
| iMat | vec4 | palette index, material id, emissive, layer/depth |

Draw order: sort by layer. Alpha blend is not needed for the G-buffer (we write opaque pixels with `discard` outside the SDF). Use depth or an explicit layer value.

Sketch, vertex:

```glsl
#version 300 es
layout(location=0) in vec2 aQuad;     // -1..1
layout(location=1) in vec4 iPosSize;
layout(location=2) in vec2 iRot;
layout(location=3) in vec4 iShape;
layout(location=4) in vec4 iMat;
uniform vec2 uCam;                    // integer pixels
uniform vec2 uView;                   // 480, 270
out vec2 vLocal; flat out vec4 vShape; flat out vec4 vMat;
void main(){
  vec2 local = aQuad * (iPosSize.zw + 1.0);        // +1 px margin for edges
  vec2 w = vec2(local.x*iRot.x - local.y*iRot.y,
                local.x*iRot.y + local.y*iRot.x) + iPosSize.xy;
  vec2 ndc = ((w - uCam) / uView) * 2.0 - 1.0;
  gl_Position = vec4(ndc.x, -ndc.y, iMat.w, 1.0);
  vLocal = local; vShape = iShape; vMat = iMat;
}
```

Cost note: bounding quads overdraw. At 480x270 (129,600 px) this is cheap. [arithmetic]

## 4. Shapes as SDFs in the fragment shader

Source: Inigo Quilez, "2D distance functions", with exact circle, segment, rounded box, uneven capsule, and more. [searched] https://iquilezles.org/articles/distfunctions2d . Smooth union: https://iquilezles.org/articles/smin [searched, listed in results].

Method for pixel look:
- Evaluate the SDF at the pixel center. Do not anti-alias. `if (d > 0.0) discard;` gives a hard, aliased, pixel-art edge. This is the correct look for pixel art.
- Use `d` for shading too: `-d` is depth from the edge. Rim light = `smoothstep(0, 2, -d)` inverted. Fake height `h = sqrt(max(0, r*r - dist*dist))` gives a normal for rounded bodies.
- Combine with `smin` for blobby organic parts (cells, droplets, tin droplets).

Sketch, shapes (forms from iq's article; I wrote the code from memory, so check against the page [memory]):

```glsl
float sdCircle(vec2 p, float r){ return length(p) - r; }
float sdSegment(vec2 p, vec2 a, vec2 b){
  vec2 pa = p-a, ba = b-a;
  float h = clamp(dot(pa,ba)/dot(ba,ba), 0.0, 1.0);
  return length(pa - ba*h);
}
float sdRoundBox(vec2 p, vec2 b, float r){
  vec2 q = abs(p) - b + r;
  return length(max(q,0.0)) + min(max(q.x,q.y),0.0) - r;
}
float smin(float a, float b, float k){            // polynomial smooth min
  float h = max(k - abs(a-b), 0.0)/k;
  return min(a,b) - h*h*k*0.25;
}
```

Capsule limb: `sdSegment(p,a,b) - radius`. Two verlet points and a radius draw a lit limb. This is how a rig becomes pixels with no sprite.

## 5. Procedural pixel elements

Needs:
- Noise that is stable per pixel: a hash on integer pixel coordinates plus a seed. Use an integer hash such as PCG (Jarzynski and Olano, "Hash Functions for GPU Rendering", JCGT 2020) [memory], or the sine-free hash (Dave Hoskins, Shadertoy "Hash without Sine") [memory]. WebGL2 has integer ops, so PCG is exact and portable.
- Value or simplex noise for rock, tissue, silicon grain. Sample noise in world pixel coordinates (camera snapped), so textures do not swim.
- Animated pixels: add `floor(time * 8.0)` to the seed. The texture then "boils" at 8 fps, in step with the pixel look.
- Small data textures (palette, noise, normal LUT) are allowed by the brief.

Sketch:

```glsl
uint pcg(uint v){ uint s = v*747796405u + 2891336653u;
  uint w = ((s >> ((s >> 28u) + 4u)) ^ s) * 277803737u; return (w >> 22u) ^ w; }
float hash2(ivec2 p, uint seed){ return float(pcg(uint(p.x) ^ pcg(uint(p.y) + seed))) / 4294967295.0; }
```

PCG constants are from the JCGT paper. [memory] Verify before shipping. Determinism matters for runs and the bot, so use the same hash on the CPU for the logic side if needed.

## 6. Palette quantization and ordered dithering

Design for Hairline: do not quantize at the end. Store a **palette index** in the G-buffer, and light it through a **ramp LUT**.
- G-buffer albedo channel R = palette row (0..255), G = shade bias.
- A 2D texture `uRamp` (width = light steps, say 8; height = palette rows). Lit color = `texelFetch(uRamp, ivec2(step, row))`.
- `step = floor(light * 7.999 + dither)`. The dither makes light bands blend with an ordered pattern. This keeps a limited palette per biome by construction, which the brief asks for.
- This "limited ramp + dithered light level" approach is standard in pixel-art lighting. I know no single canonical talk. [memory] Obra Dinn is the best-known real-time dithering example (see below).

Dither sources:
- Obra Dinn: renders 8-bit gray, converts to 1 bit in post, uses an 8x8 Bayer matrix and blue noise. Pope found dithering flickered when the camera moved, so he mapped it to a sphere for stability. This is from secondary write-ups of the TIGSource devlog. [searched] https://www.alanzucconi.com/?p=10365 and https://blog.playstation.com/archive/2019/10/17/lucas-pope-on-return-of-the-obra-dinns-art-style . Primary source: Lucas Pope, TIGSource devlog "Return of the Obra Dinn" [unverified, not opened].
- Bayer matrices and interleaved gradient noise: Bart Wronski, "Dithering part three: real world 2D quantization dithering". Bayer has strong single-frequency bands. IGN is cheap, no memory. [searched] https://bartwronski.com/2016/10/30/dithering-part-three-real-world-2d-quantization-dithering/
- Interleaved gradient noise: Jorge Jimenez, "Next Generation Post Processing in Call of Duty: Advanced Warfare", SIGGRAPH 2014. [searched, via Wronski/Demofox] The formula: `fract(52.9829189 * fract(dot(pixel, vec2(0.06711056, 0.00583715))))`. [memory]

Rule for a pixel game: use **Bayer 4x4 or 8x8**, in **low-res pixel coordinates**, **not** in screen coordinates and **not** animated. Fixed to the grid, it is stable while the camera snaps. With camera scrolling, the pattern is fixed to screen pixels, not world. This looks like a screen-door and is accepted in the Obra Dinn style. If it crawls against the world, anchor the pattern to world pixels: use `(pixel + camI)`. Test both. Mark as a design choice for the critic.

Sketch:

```glsl
const float BAYER4[16] = float[16]( 0.,8.,2.,10., 12.,4.,14.,6., 3.,11.,1.,9., 15.,7.,13.,5.);
float bayer4(ivec2 p){ return (BAYER4[(p.y&3)*4 + (p.x&3)] + 0.5) / 16.0; }
// lit step:
float t = light * 7.0;                       // 8 steps
int   s = int(floor(t + bayer4(px) - 0.5));  // ordered dither between steps
s = clamp(s, 0, 7);
vec3 col = texelFetch(uRamp, ivec2(s, int(row)), 0).rgb;
```

## 7. Outline passes

Two ways:
1. **Shape-based**: in the SDF shader, draw the outline where `-1 < d <= 0` (inner outline) using a dark palette row. Free, exact, per part. Good for limbs and props.
2. **Screen-space**: after the G-buffer, compare each pixel with its 4 neighbors. Draw an outline pixel where an id or a depth layer differs. Use a **material/part id** channel in the G-buffer. Normal discontinuity (Roberts cross or Sobel on the normal buffer) gives inner edges. This is the standard G-buffer edge detect. [memory] I have no single primary source; the Obra Dinn and many 3D toon-outline write-ups use it.
3. Dead Cells reads as a strong silhouette with a dark outline plus rim light. See `research/deadcells-look.md` for the look. The Dead Cells pipeline: characters are made as 3D models, animated, and rendered to low-res frames; backgrounds are pixel art with hand-made normal maps used by a dynamic lighting system. [searched] Thomas Vasseur, "Art Design Deep Dive: Using a 3D pipeline for 2D animation in Dead Cells", Game Developer, 2018 (mirror: https://www.jikguard.com/news/art-design-deep-dive-using-a-3d-pipeline-for-2d-animation-in-dead-cells ) and the 80.lv interview with Motion Twin (https://80.lv/articles/interview-with-the-developers-of-dead-cells ). Hairline differs: it never bakes frames. It draws live.

Sketch, screen-space edge from an id channel:

```glsl
uint idAt(ivec2 p){ return uint(texelFetch(uGB2, clamp(p, ivec2(0), uSize-1), 0).b * 255.0); }
bool edge(ivec2 p){
  uint c = idAt(p);
  return idAt(p+ivec2(1,0))!=c || idAt(p-ivec2(1,0))!=c ||
         idAt(p+ivec2(0,1))!=c || idAt(p-ivec2(0,1))!=c;
}
```

Outside outline (drawn on the empty side) needs an id of 0 for background. Choose: outline lives on the body's edge pixel (keeps the silhouette size). State the rule in `DECISIONS.md`.

## 8. G-buffer with albedo, normal and emissive (MRT)

WebGL2 facts:
- Multiple render targets are core in WebGL2: `gl.drawBuffers([...])`, with `layout(location=n) out` in GLSL ES 3.00. `WEBGL_draw_buffers` is the WebGL1 extension. [searched] https://developer.mozilla.org/en-US/docs/Web/API/WebGL2RenderingContext/drawBuffers
- The spec minimum for `MAX_DRAW_BUFFERS` in ES 3.0 is 4. [memory] Query it. Plan for 3 attachments, to stay under 4.
- RGBA8 attachments are always renderable. Float and half-float color attachments need `EXT_color_buffer_float` (or `EXT_color_buffer_half_float`). Check with `getExtension`. [memory]
- Every MRT attachment must have the same size. All attachments are written by one pass, and blending is per attachment.

Suggested layout (3 x RGBA8, 12 bytes per pixel; at 480x270 that is 1.56 MB [arithmetic]):

| target | R | G | B | A |
|---|---|---|---|---|
| GB0 albedo | palette row | shade bias | material id | coverage (1 = written) |
| GB1 normal | nx*0.5+0.5 | ny*0.5+0.5 | height (z) | roughness or spec |
| GB2 emissive | emissive intensity | emissive palette row | part id | flags (occluder, wet, glow) |

Normals in 2D: store x and y; z = sqrt(1 - x² - y²). One bit of sign is not needed, because the surface faces the viewer.
Hand-made normal maps for tiles and procedural bodies are both supported: the SDF shader can compute the normal from `d` (gradient via `dFdx/dFdy` of `d`, or the analytic dome).

Sketch, G-buffer write:

```glsl
#version 300 es
precision highp float;
layout(location=0) out vec4 oAlb;
layout(location=1) out vec4 oNrm;
layout(location=2) out vec4 oEmi;
in vec2 vLocal; flat in vec4 vShape; flat in vec4 vMat;
void main(){
  float d = sdRoundBox(vLocal, vec2(vShape.y, vShape.z), vShape.w);
  if (d > 0.0) discard;
  float r  = max(vShape.y, vShape.z);
  vec2  n  = normalize(vLocal) * smoothstep(0.0, 1.0, 1.0 + d/r);   // dome-ish normal
  float h  = sqrt(max(0.0, 1.0 - dot(n,n)));
  oAlb = vec4(vMat.x/255.0, 0.5, vMat.y/255.0, 1.0);
  oNrm = vec4(n*0.5+0.5, h, 0.0);
  oEmi = vec4(vMat.z, vMat.x/255.0, 0.0, 1.0);
}
```

Lighting pass (full-screen, reads the three textures): see section 15 for how it fits.

Normal-mapped 2D lights: mattdesl's LibGDX/lwjgl "shader lesson 6" explains diffuse + normal map + light position in 2D. [searched] https://github.com/mattdesl/lwjgl-basics/wiki/shaderlesson6
Hard shadows from line segments: Slembcke's "Lighting in 2D Games" series (Super Fast Hard Shadows). [searched] https://slembcke.github.io/SuperFastHardShadows
Other shadow choices:
- 1D polar shadow map: Catalin Zima, "Dynamic 2D soft shadows" (XNA tutorial, 2010) [memory, not opened].
- Jump flooding to build a distance field, then sphere-trace per pixel toward each light: Rong and Tan, "Jump Flooding in GPU with Applications to Voronoi Diagram and Distance Transform", I3D 2006 [memory]. Ronja's "2D shadows / jump flood" tutorials also exist [unverified].
- Radiance Cascades (Alexander Sannikov, Path of Exile 2) for 2D global illumination [memory]. Strong, but heavy. Keep as a "high" quality-ladder option only.

Uniform limits: do not send 64 lights as a plain uniform array. The spec minimum for fragment uniform vectors is low (224 in ES 3.0 [memory]), and the repo notes that phone chips with 256 vectors failed to link large uniform arrays (see AGENTS.md, Gloam Downs). Use a **uniform buffer object** (core in WebGL2) or a **data texture** for lights, plus **tiled light lists** if there are many.

## 9. Bloom

Choices:
- **Dual filtering** (Marius Bjørge, ARM, SIGGRAPH 2015, "Bandwidth-Efficient Rendering"): downsample chain with a 5-tap kernel, upsample chain with an 8-tap kernel, constant sampling distance. Fewer samples, lower write bandwidth. The notes describe 4 down and 4 up passes. [searched] slides: https://community.arm.com/cfs-file/__key/communityserver-blogs-components-weblogfiles/00-00-00-20-66/siggraph2015_2D00_mmg_2D00_marius_2D00_slides.pdf and notes (same path, `notes.pdf`). One case study (Nordeus Spellsouls) saw only a small gain over an already-optimized Gaussian. [searched] That is a secondary source.
- Gaussian on a half-res target, separable. Simple, predictable.
- Threshold on the **emissive buffer** (not on luminance), so only things marked as emissive bloom. This fits a pixel game: nothing blooms by accident.

Pixel-art rule: run bloom on the low-res image, then upscale the bloom with **bilinear** into the final pass, while the scene stays NEAREST. Glow stays soft. Pixels stay hard. Bloom at 480x270 down to 240x135, 120x68, 60x34 is very cheap.

Sketch, dual-filter downsample and upsample (kernel shape from the ARM notes; weights from memory [memory], confirm against the slides):

```glsl
// down: center*4 + 4 diagonal half-texel samples, /8
vec4 down(sampler2D t, vec2 uv, vec2 hp){
  vec4 s = texture(t, uv) * 4.0;
  s += texture(t, uv + vec2(-hp.x,-hp.y));  s += texture(t, uv + vec2( hp.x,-hp.y));
  s += texture(t, uv + vec2(-hp.x, hp.y));  s += texture(t, uv + vec2( hp.x, hp.y));
  return s / 8.0;
}
// up: 4 axis samples *1 + 4 diagonal samples *2, /12
vec4 up(sampler2D t, vec2 uv, vec2 hp){
  vec4 s = texture(t, uv + vec2(-2.*hp.x, 0.)) + texture(t, uv + vec2( 2.*hp.x, 0.))
         + texture(t, uv + vec2(0.,-2.*hp.y)) + texture(t, uv + vec2(0., 2.*hp.y));
  s += 2.0*(texture(t, uv + vec2(-hp.x,-hp.y)) + texture(t, uv + vec2( hp.x,-hp.y))
          + texture(t, uv + vec2(-hp.x, hp.y)) + texture(t, uv + vec2( hp.x, hp.y)));
  return s / 12.0;
}
```

Bloom needs LINEAR filtering on the bloom textures. RGBA8 is linear-filterable. Float formats need `OES_texture_float_linear` for 32-bit; half-float is filterable in core. [memory] Use RGBA8 or R11F_G11F_B10F (needs `EXT_color_buffer_float` to render) [memory]. RGBA8 is enough at this size if you keep bloom intensity modest. Banding is hidden by the dither.

## 10. Color grading

- WebGL2 has `TEXTURE_3D`. Use a 32x32x32 RGBA8 LUT in a 3D texture and `texture(uLut, color)` with LINEAR. [memory] No need for the 2D strip trick of WebGL1.
- Order: light and bloom in the lit pass, then grade, then dither to the palette ramp only if the ramp is applied last. Because Hairline lights **through** the ramp (section 6), grading is done by **swapping or tinting the ramp texture** per biome, plus a small LUT on the final image for mood (damage flash, low health, shrink transition).
- Per-biome grade = per-biome ramp set. The brief wants a limited palette per biome, so this is natural.
- Physics note for the codex: below about 380 nm, colors do not exist for human eyes (visible light is about 380 to 750 nm) [memory, standard fact]. Features smaller than the wavelength cannot have a color in the ordinary sense. At the transistor and lattice tiers, the game renders **false color** (as electron microscope images do). Say so as a "game license" entry. EUV at 13.5 nm is invisible; its glow in the game is a convention [unverified for exact tin plasma colors; do not state them].

## 11. Context-loss handling

WebGL facts:
- The browser can lose the GL context at any time (GPU reset, driver crash, tab pressure). Events: `webglcontextlost` and `webglcontextrestored` on the canvas.
- In `webglcontextlost` you **must call `event.preventDefault()`**, or the context is not restored. [memory] from the WebGL spec section "Context lost event". Spec: https://registry.khronos.org/webgl/specs/latest/1.0/#5.15.2 [unverified, not opened]. My search did not return the spec text. Verify.
- After loss, **all** GL objects are invalid: buffers, textures, programs, framebuffers, VAOs. After restore you must rebuild all of them.
- Test with `WEBGL_lose_context`: `ext.loseContext()` then `ext.restoreContext()`. [memory]

Engine design:
- One `GLResources` registry. Every create call goes through it with a **recipe** (a function that rebuilds the object from CPU data).
- Keep CPU copies of anything that cannot be recreated cheaply: palette, ramp, noise, level tilemaps. Render targets are just recreated (empty).
- On lost: stop the loop, set `ctx.isLost = true`, call `preventDefault()`.
- On restored: re-query extensions, rebuild all, rewarm shaders (next section), resume. Do not reset game state. Show a short "re-linking" overlay if rebuild takes more than one frame.
- While lost, any GL call returns null or does nothing, and `gl.isContextLost()` is true. Guard the loop on that.

Sketch:

```js
canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); engine.pause(); });
canvas.addEventListener('webglcontextrestored', () => { engine.rebuildGL(); engine.resume(); });
// test: const x = gl.getExtension('WEBGL_lose_context'); x.loseContext(); setTimeout(() => x.restoreContext(), 200);
```

## 12. Shader warm-up

Problem: the first draw with a new program can stall, because drivers finish compile and link lazily. A stall in a combat frame is a hitch.

Facts:
- Compile and link as early as possible, use as late as possible. [searched] WebGL dev-list thread: https://groups.google.com/g/webgl-dev-list/c/S8-nBx7q-jA
- Calling `getShaderParameter`, `getProgramParameter` or `getProgramInfoLog` right after compile forces a flush and a round trip. MDN: do these after all compiles are issued. [searched] MDN best practices (URL above).
- `KHR_parallel_shader_compile` adds `COMPLETION_STATUS_KHR` (0x91B1): poll without blocking. Spec: https://registry.khronos.org/webgl/extensions/KHR_parallel_shader_compile ; MDN notes it is not available in all browsers. [searched] The spec says you must check completion before other queries on the program. [searched] (Khronos list post 2019)
- Early implementations reported that polling could still block. [searched] Mozilla bug 1536674 (2019, maybe outdated).

Plan:
1. At boot, compile **all** programs (issue `compileShader` and `linkProgram` for every one, no status calls).
2. If `KHR_parallel_shader_compile` exists, poll `COMPLETION_STATUS_KHR` each frame while a loading screen runs. If not, fall back: after issuing all, read status once.
3. Then **warm each program**: bind it and draw one tiny primitive into a 1x1 or the real target with every sampler bound. Some drivers specialize a program on state (blend, formats, attachments) at first draw. So warm with the **same framebuffer layout** the game will use (the MRT G-buffer, the bloom chain, the final blit).
4. Count the warm-up in the loading time. Show it as game flavor (for example "wafer lot loading").
5. Never compile in gameplay. Pre-build variants (quality ladder levels) or compile them in idle frames.

Sketch:

```js
const progs = defs.map(d => compileNoCheck(d));            // no status reads
const ext = gl.getExtension('KHR_parallel_shader_compile');
await new Promise(res => (function poll(){
  const done = !ext || progs.every(p => gl.getProgramParameter(p.prog, ext.COMPLETION_STATUS_KHR));
  done ? res() : requestAnimationFrame(poll);
})());
for (const p of progs) { checkLinkOrThrow(p); warmDraw(p); }
```

## 13. Performance on integrated GPUs

Numbers (arithmetic):
- 480x270 = 129,600 pixels. 1920x1080 = 2,073,600. The ratio is 16. So per-pixel work at low res is one sixteenth of native 1080p.
- 3 MRT RGBA8 = 12 bytes per pixel = 1.56 MB written per frame, plus reads in the lighting pass. This is small.
- Lighting cost is about `pixels x lights x taps`. 129,600 x 32 lights = 4.1 million light evaluations per frame. A shadow trace of 16 steps per light per pixel would be about 66 million steps. That is the real budget risk, so use tiles or cull by light radius.

Tactics:
- Render the low-res world at **fixed size** regardless of window size. Only the final blit scales with the window. Cost is flat.
- Light culling: for each light, draw a **bounding quad** (instanced) with additive blend into a light accumulation target, instead of looping over every light for every pixel. Only pixels inside a light's radius pay. This is the classic 2D deferred light pass. [memory]
- Shadows: share a small distance field (jump flood) at half res; reuse it for all lights.
- Bloom at half and quarter res.
- Avoid `readPixels` in the loop. It is a finish plus round trip. If needed, use a pixel pack buffer and a fence, polled on later frames. [searched] MDN best practices.
- Avoid `getError` in the loop. [searched] MDN mirror.
- Cache uniform locations. Use UBOs for per-frame data. Batch with instancing (section 3).
- Use `highp` only where needed. Some old mobile chips lack highp in fragment shaders. Check `getShaderPrecisionFormat`. [searched] Amazon Vega WebGL best practices page and MDN.
- Do not allocate buffers each frame. Do not resize targets each frame.
- Use `powerPreference: 'high-performance'` in `getContext`. Integrated-only laptops ignore it. [memory]
- Set `antialias: false`, `alpha: false`, `depth: false`, `stencil: false` for the main canvas, since the engine draws to its own targets. [memory] Fewer implicit buffers. `preserveDrawingBuffer: false` unless a test needs it.
- Quality ladder (brief requires one): Low = no bloom, no shadows, 8 lights. Medium = bloom half res, hard shadows, 16 lights. High = soft shadows, full bloom chain, 32 lights. Ultra = radiance cascades GI (optional). Auto-step down on 30 frames over 20 ms.
- Frame timing: measure with `performance.now()` per frame on the CPU. GPU timers: `EXT_disjoint_timer_query_webgl2` exists but availability in Chromium is limited [unverified]. Use it only if present.
- Tile-based mobile GPUs: ARM's bloom talk is about bandwidth on such chips. [searched] Hairline desktop target is a mid laptop, so treat as bonus.

I could not find published benchmarks for WebGL2 on Intel integrated GPUs for this workload. [unverified] Do real measurements on a target laptop when one is available, and say "not measured" otherwise.

## 14. Testing in headless Chromium with software WebGL (SwiftShader)

Facts [searched]:
- Chromium docs "Using Chromium with SwiftShader". The documented WebGL fallback uses `--use-angle=swiftshader-webgl` with `--enable-unsafe-swiftshader`. The `--use-gl=angle --use-angle=swiftshader` pair is the OpenGL ES driver route. https://chromium.googlesource.com/chromium/src/+/da170c2267b2201954efe1c8fa5d2d89ab09f7bf/docs/gpu/swiftshader.md
- Intent to Remove: SwiftShader Fallback. From Chromium 139, falling back to SwiftShader is opt-in, so tests must pass `--enable-unsafe-swiftshader`. https://groups.google.com/a/chromium.org/g/blink-dev/c/yhFguWS_3pM
- The flag lowers security guarantees. Use only on trusted content (our own pages).
- One result showed a Playwright launch with `headless: true` and these args, then `canvas.getContext('webgl2')`. [searched] (low authority page)

Repo practice (from AGENTS.md): other games here use flags per case. First Breath uses `--disable-gpu` and Gloam Downs steps the game with `?test` because software WebGL draws about one frame per second. Hairline should copy the second idea.

Launch sketch (Playwright; module loaded with `NODE_PATH=qa/browser/node_modules`):

```js
const { chromium } = require('playwright');
const browser = await chromium.launch({
  headless: true,
  args: ['--use-angle=swiftshader-webgl', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'],
});
const page = await browser.newPage({ viewport: { width: 960, height: 540 } });
```

`--ignore-gpu-blocklist` [memory]. If the flags change between Chromium versions, run the capability probe below first.

Test plan for the engine:
1. **Capability probe** page: log `WebGL2` present, `MAX_DRAW_BUFFERS`, `MAX_TEXTURE_SIZE`, `MAX_FRAGMENT_UNIFORM_VECTORS`, `MAX_UNIFORM_BLOCK_SIZE`, extension list, and `UNMASKED_RENDERER_WEBGL` via `WEBGL_debug_renderer_info`. Expect "SwiftShader" in the renderer string.
2. **Step mode** (`?test`): the engine exposes `engine.step(n)` with a fixed dt. No `requestAnimationFrame` timing. Software GL then only needs to draw N frames, not 60 per second. Tests wait on game time, not wall time.
3. **Golden images**: render a fixed scene (fixed seed, fixed camera, fixed time). Read pixels with `gl.readPixels` right after the draw in the same task, or `canvas.toDataURL()` in the same task. Compare to a stored PNG with a per-channel tolerance (SwiftShader and real GPUs differ in the last bit). Store goldens made on SwiftShader only, and compare only on SwiftShader.
4. **Layer checks**: expose a debug function to dump each G-buffer target (albedo, normal, emissive, light, bloom). Assert the invariants: normal z >= 0, palette index inside ramp range, emissive 0 where not emissive.
5. **Determinism**: same seed gives same hash of the final low-res image. Dithering and noise must not depend on time unless stepped.
6. **Context loss test**: call `loseContext`, wait for the event, `restoreContext`, step 5 frames, assert the image equals the golden. Assert no GL errors.
7. **Warm-up test**: assert that all programs link, and that the first stepped frame takes no more than N times the median frame (very loose on software GL).
8. **Layout test**: screenshot at 390, 320 and 1280 widths (repo rule). Check that the integer scale and letterbox are right.
9. **Perf test is not meaningful on SwiftShader.** It only checks that nothing is quadratic. Real timing needs real hardware. State that in `REVIEWS.md` ("not tested: real GPU timing").
10. Fail the test on any `console.error`, any `webglcontextlost` not requested, or `gl.getError() != 0` in a debug build (call `getError` only in test mode).

## 15. Recommended pipeline (text diagram)

All sizes are the internal size W x H = 480x270 unless stated. Targets are RGBA8 unless stated.

```
 CPU, per frame (fixed timestep, interpolate for draw)
 ------------------------------------------------------
  game state -> verlet/rig solve -> build instance arrays (Float32Array, reused)
  camera float -> camI (integer) + sub (0..1)

 GPU
 ------------------------------------------------------
  [P0 Warm-up/boot]   compile all, poll COMPLETION_STATUS, warm-draw with real FBO layouts

  [P1 Geometry -> G-buffer]   FBO "gbuf" (W+1 x H+1), MRT x3
        instanced quads: tiles, props, bodies, limbs, particles   (SDF in fragment shader)
          GB0 albedo : palette row | shade | material | coverage
          GB1 normal : nx | ny | height | spec
          GB2 emissive: intensity | emissive row | part id | flags(occluder)
        no blending, discard outside SDF, layer in z

  [P2 Occluder/SDF]  (quality >= Medium)   half-res R8 occluder mask from GB2.flags
        jump-flood passes (about 8 for 256 px) -> distance field
        (or segment shadow geometry per Slembcke for hard shadows)

  [P3 Lights]     FBO "light" (W+1 x H+1), additive blend
        instanced light quads (bounding radius), fragment:
          read GB1 normal -> N.L, falloff, optional shadow trace in the SDF
        + ambient per biome + emissive self-light

  [P4 Lit resolve]   full screen, reads GB0, GB1, GB2, light
        light level -> step index with Bayer dither (pixel grid)
        color = ramp[row][step]  (limited palette per biome)
        + emissive color (full bright)
        + outline pixels (part-id / normal edge)
        -> FBO "lit" (RGBA8)

  [P5 Bloom]  threshold on emissive only -> dual-filter down 4 -> up 4 (bilinear), half res and below
        -> FBO "bloom"

  [P6 Grade + composite]  lit + bloom * k -> 3D LUT grade (per biome / state)
        -> FBO "final" (W+1 x H+1), NEAREST

  [P7 Present]   canvas (device px)
        draw "final" with texelFetch, integer scale, offset by sub-pixel remainder
        letterbox color / tinted border

 Cross-cutting
 ------------------------------------------------------
  Context loss: registry of recipes -> rebuild P0..P7 targets, programs, textures
  Quality ladder: Low (P1,P4,P6,P7) / Med (+P2 hard shadows, half bloom) / High (+soft, full bloom) / Ultra (+cascades)
  Test hooks: step(n), dump(target), seed, ?test, lose/restore
```

## Summary of sources

Searched this session (secondary unless noted):
- webglfundamentals QnA pixelize: https://webglfundamentals.org/webgl/lessons/webgl-qna-how-to-get-pixelize-effect-in-webgl-.html
- Bevy pixel_grid_snap example: https://bevyengine.org/examples/2d-rendering/pixel-grid-snap
- MDN Crisp pixel art look: https://developer.mozilla.org/en-US/docs/Games/Techniques/Crisp_pixel_art_look
- MDN WebGL best practices (primary, vendor doc): https://developer.mozilla.org/en-US/docs/Web/API/WebGL_API/WebGL_best_practices
- MDN vertexAttribDivisor, drawBuffers (primary): see section 3 and 8 URLs
- Inigo Quilez, 2D distance functions (primary): https://iquilezles.org/articles/distfunctions2d
- Bart Wronski, Dithering part three (primary): https://bartwronski.com/2016/10/30/dithering-part-three-real-world-2d-quantization-dithering/
- Obra Dinn dithering (secondary): https://www.alanzucconi.com/?p=10365 , https://blog.playstation.com/archive/2019/10/17/lucas-pope-on-return-of-the-obra-dinns-art-style
- ARM, Bjørge, Bandwidth-Efficient Rendering slides and notes (primary): URLs in section 9
- Vasseur, Dead Cells 3D pipeline (Game Developer; mirror): section 7 URLs
- 80.lv, Motion Twin interview: https://80.lv/articles/interview-with-the-developers-of-dead-cells
- Khronos KHR_parallel_shader_compile (primary): https://registry.khronos.org/webgl/extensions/KHR_parallel_shader_compile
- WebGL dev list, shader compile flow: https://groups.google.com/g/webgl-dev-list/c/S8-nBx7q-jA
- Chromium SwiftShader doc (primary) and Intent to Remove: URLs in section 14
- mattdesl shader lesson 6: https://github.com/mattdesl/lwjgl-basics/wiki/shaderlesson6
- Slembcke Super Fast Hard Shadows: https://slembcke.github.io/SuperFastHardShadows

From memory, not re-opened (verify before citing in the codex): Jimenez IGN formula (SIGGRAPH 2014), PCG hash (Jarzynski and Olano, JCGT 2020), Hoskins "Hash without Sine", Zima 2D soft shadows (2010), Rong and Tan jump flooding (I3D 2006), Sannikov radiance cascades, WebGL spec context-lost rules, ES 3.0 minimums (MAX_DRAW_BUFFERS 4, fragment uniform vectors 224), visible light 380 to 750 nm.

Gaps: no Intel integrated GPU benchmark found. No primary page for the sub-pixel blit offset trick. No confirmation of Playwright arg handling beyond one low-authority page.
