# Hollow Crown: architecture

Role: lead engineer and planner. Date: 2026-12-06.
Inputs: `research/rendering.md`, `research/engine.md`, `research/gameplay.md`, `design/BIBLE.md`, `design/anim/`, `refs/LOCKED.md` and the locked images.

This file is the contract for every builder. It names each file, who owns it (see `BUILD_PLAN.md`), and its public API. If you need a change to an API you do not own, write it in your report and in `log/HISTORY.md`. Do not edit another package's files.

Order of authority: BIBLE (what the game is) > LOCKED.md (how it looks) > this file (how it is built) > research (background).

---

## 0. Ground rules

- WebGL2 only. Plain ES modules. No libraries, no build step, no external assets, no fetched fonts. Everything the player sees is drawn by the engine from code and JSON.
- Static files under `public/hollow-crown/`. Imports are **relative** (`../engine/core/index.js`), so the same files run at `/hollow-crown/` (site server) and under the dev server in section 9.
- Pure code runs in node with no DOM: `engine/core`, `engine/sim`, `engine/nav`, `engine/ai`, `engine/anim` (CPU parts), `engine/mesh`, `engine/level`, `game/content`, `game/rules`, `game/bots`. Node tests import them directly.
- Sim never reads render, audio, input or DOM. Render reads sim state and never writes it. Visual-only randomness uses the `fx` RNG stream.
- No allocation in the sim tick after warm-up. Typed arrays and pools.
- Each folder has an `index.js` that re-exports its public API with the names below. A module imports only from `core/` and the `index.js` of the folders it needs. No import cycles.
- Comments short and plain. No dead code. Every module that can run in node has a test in `qa/hollow-crown/`.
- Repo rules apply: touch targets at least 44 px on the shorter side; the page goes silent when hidden (`qa/arcade/quiet.mjs` entry); no file over 1.5 MB.

### 0.1 World units and axes

- 1 **tile** = 1 world unit = about 1 m. Map 128 x 128 tiles (BIBLE 8.1).
- World axes: **+X east, +Y up, +Z south**. BIBLE map coordinate (x, y) is world (X = x, Z = y). Map north is screen up.
- Models face **+Z** at yaw 0 (toward the camera), +Y up, +X is the model's own left (matches `design/anim/*` conventions). World yaw rotates about +Y.
- Sim positions are 2D `(x, z)` in tiles; height `y` comes from the terrain (`heightAt`) plus flight curves.
- Time: sim ticks at **30 Hz** (`DT = 1/30`). Durations in the sim are integer ticks: `ticks = ceil(seconds * 30)`.

### 0.2 Display scale

The camera shows one tile of ground as **14 low-res pixels** wide at default zoom (LOCKED.md). A vertical metre then covers `14 * cos(50 deg) = 9.0` pixels. To hit the locked screen sizes, each kind has a **display height** in tiles, separate from its sim radius:

| Kind | Screen height (low-res px) | Display height (tiles) |
| --- | --- | --- |
| Hero | 20 to 24 | 2.4 (scale = 2.4 / `proportions.height`) |
| Creep (melee, ranged) | 12 to 15 | 1.5 |
| Siege creep, camp monster | 18 to 26 | 2.3 |
| Lamp post | about a creep | 1.5 |
| Watch / Keep | 55 to 70 | 7.0 / 7.6 |
| Crownstone | about 90 | 10 |
| Cindermaw | about 60 long | 4.3 tiles long |

`game/content/scale.js` holds this table. The model viewer and the style critic check it.

---

## 1. Folder layout

```
public/hollow-crown/
  index.html                 page shell: canvas, no-JS note, loads game/main.js        (integrator)
  engine/
    API.md                   short copy of the APIs in this file, kept current         (integrator)
    core/                    loop, rng, math, events, pool, config, quality, log       (E1)
    gl/                      WebGL2 context, shaders, buffers, textures, targets       (E1)
    render/                  frame graph, camera, G-buffer, water, foliage, particles,
                             decals, composite, palette, upscale, world UI, debug      (E2)
    light/                   moods, ramps, shadow map, tiled point lights, light pass,
                             fog-of-war textures, cloud shadows                        (E3)
    mesh/                    procedural model builder, recipes, terrain mesh           (E4)
    anim/                    pose-table loader, rig, animator, IK, springs, ragdoll    (E5)
    nav/                     nav grid, clearance, A*, smoothing, flow fields           (E6)
    level/                   level JSON parse, RLE, validate, instantiate              (E6)
    sim/                     entity store, hash, movement, orders, stats, status,
                             abilities, projectiles, combat, vision                    (E7)
    ai/                      utility scoring, behavior trees, influence map            (E7)
    audio/                   context, buses, synth bake, music sequencer, ambience     (E8)
    input/                   raw input, action map, picking, touch, gamepad            (E9)
    ui/                      pixel fonts, immediate-mode widgets, layout, icon atlas   (E9)
    debug/                   perf HUD, pass toggles, overlays, limits log              (integrator)
  game/
    main.js                  boot, screen state machine, frame loop wiring             (integrator)
    test.js                  ?test hooks, window.__hc                                  (integrator)
    view/                    sim -> render bridge, game camera, selection, ranges      (integrator)
    content/                 data: heroes, abilities, items, units, structures, places,
                             scale, palettes, map, model recipes                       (G1, G2x, G3)
    rules/                   match rules: waves, towers, camps, boss, economy, win     (G3)
    bots/                    hero bots, lane plan, team coordinator, shop              (G4)
    ui/                      HUD, minimap, shop, scoreboard, banners, screens, touch   (G5)
    fx/                      ability and hit effects, deaths, weather, ambient life    (G6)
    audio/                   sound patches, songs, ambience beds, event map            (G7)
  tools/                     in-browser tools (model viewer, anim viewer, map view)    (E4, E5, G1)
games/hollow-crown/tools/    node tools: dev server, compare, palette, map build       (E4, G1)
qa/hollow-crown/             tests: *.test.mjs (node), *.e2e.mjs (Playwright)          (each package)
```

---

## 2. Engine modules and public APIs

Signatures are JS. `->` is the return value. `ctx` in the sim is the object from `createSimContext`.

### 2.1 `engine/core/` (E1)

| File | API |
| --- | --- |
| `config.js` | `CONFIG = { hz:30, dt:1/30, maxSteps:4, maxEntities:2048, map:{w:128,h:128}, navCell:0.5, hashCell:4, pxPerTile:14, pitchDeg:50, zoomPxPerTile:[18,14,11], lowResTarget:240, lowResRange:[200,270], maxLights:256, lightsPerTile:32, tilePx:16, maxParticles:4096, maxBones:4096 }` |
| `quality.js` | `QUALITY = { high, medium, low }` presets: `{ shadowSize, maxLights, grass, glow, water:'full'|'flat', clouds, poseHz }`; `pickQuality(gl, caps, opts) -> name`; `createAutoQuality({ dropBelowFps:40, seconds:4 }) -> { sample(frameMs), level, onChange(fn) }` |
| `loop.js` | `createLoop({ hz, step(tick), render(alpha, frameDt), now, raf, maxSteps }) -> { start(), stop(), stepN(n), setSpeed(k), pause(on), tick, alpha, running }`. Fixed step with accumulator; frame dt clamped to 0.25 s; at most 4 steps per frame. |
| `rng.js` | `createRng(seed) -> { stream(name) -> { next(), float(), int(a,b), range(a,b), pick(arr), chance(p), state(), restore(s) } }` (sfc32 seeded by splitmix32); `prdChance(p, misses)`; `hashSeed(str)` |
| `math.js` | `v2`, `v3`, `q4`, `m4` helpers on `Float32Array` (create, set, add, sub, scale, dot, cross, normalize, lerp, mul, invert, ortho, lookAt, fromEuler, slerp); `sinT, cosT, atan2T` (4096-entry tables, deterministic); `clamp, lerp, smoothstep, angleDiff, wrapAngle, quantize(v, steps)` |
| `events.js` | `createEvents() -> { emit(type, data), on(type, fn) -> off, flush(), clear() }`. Queue flushed once per tick. |
| `pool.js` | `createPool(n, make) -> { get(), release(o), live }`, `growTyped(arr, n)` |
| `color.js` | `hex(str) -> [r,g,b] 0..1`, `toOklab(rgb)`, `oklabDist(a,b)`, `mix(a,b,t)` |
| `log.js` | `createLog(tag)` with levels; `history()` for the debug overlay |
| `index.js` | re-exports all of the above |

### 2.2 `engine/gl/` (E1)

| File | API |
| --- | --- |
| `context.js` | `createGL(canvas, { onLost, onRestored }) -> { gl, caps, ext, resize(cssW, cssH, dpr), destroyAll() }`. `caps` lists every `MAX_*` value, precision formats and extensions (`EXT_disjoint_timer_query_webgl2`, `EXT_color_buffer_float`, `OES_texture_float_linear`). Handles `webglcontextlost` and `restored` by calling `onRestored` so owners rebuild from source data. |
| `shader.js` | `program(gl, vs, fs, { defines, name }) -> { prog, u: {name: location}, block(name, binding) }`. Prepends `#version 300 es` and precision; compile errors print the source line. Programs cached by source hash. |
| `buffer.js` | `vbo(gl, data, usage)`, `ibo(gl, data)`, `dynamicBuffer(gl, bytes) -> { write(typed, offset), buf }`, `vao(gl, layout) -> { bind(), id }` where `layout = [{ buf, loc, size, type, norm, stride, offset, divisor, int }]` |
| `texture.js` | `tex2D(gl, { w, h, format, data, filter:'nearest'|'linear', wrap }) -> { tex, w, h, upload(data, x, y, w, h) }`; `tex3D`, `depthTex(gl, w, h, bits, compare)`, `dataTexture(gl, w, h, 'rgba32f'|'rgba8'|'r16ui')` |
| `target.js` | `target(gl, { w, h, color:[formats], depth }) -> { fb, color:[tex], depth, bind(), clear(), invalidateDepth(), resize(w,h) }` |
| `ubo.js` | `ubo(gl, layoutStd140) -> { set(name, value), upload(), bind(point) }`. One per-frame block `Frame` (camera, sun, time, mood). |
| `timer.js` | `createGpuTimer(gl, ext) -> { begin(pass), end(pass), results() -> { pass: ms } }` (no-op without the extension) |
| `fullscreen.js` | `drawFullscreen(gl)`: one big triangle, no buffers |
| `index.js` | re-exports |

### 2.3 `engine/render/` (E2)

The renderer owns the frame graph. Lighting is called through `engine/light` (E3) at fixed points.

```js
createRenderer(canvas, { quality, pixelSize:'small'|'medium'|'large', test }) -> Renderer
Renderer {
  gl, caps, size: { css:[w,h], device:[w,h], low:[w,h], scale },   // low = low-res target with 1-texel margin
  setPalette(paletteSet),            // from game/content/palettes.js, see 3.8
  setMood(moodState),                // from light.moods.sample(t)
  beginFrame(camera, alpha, time),   // camera from createPixelCamera
  submit(drawList),                  // world draws for this frame, see below
  addLights(lightList),              // point lights, see light API
  drawEffects(fxList),               // particles, decals, telegraphs, world UI
  drawUI(uiBatch),                   // from engine/ui
  endFrame() -> stats,               // { cpuMs, gpuMs:{pass:ms}, draws, tris, lights }
  readLowRes() -> Uint8Array,        // test only: final low-res RGBA before upscale
  readPass(name) -> Uint8Array,      // test only: 'albedo'|'normal'|'id'|'depth'|'lit'|'glow'
  setDebug({ palette, outlines, glow, shadows, lights, fog, pass }),
  resize(), destroy()
}
```

| File | Responsibility and API |
| --- | --- |
| `index.js` | `createRenderer` (above). Builds the frame graph from the files below. |
| `size.js` | `lowResSize(deviceW, deviceH, opts) -> { low:[w,h], scale }`: integer scale `S = round(shortSide / 240)`, clamped so the short side of the low-res image is 200 to 270 and its area is at most 160k pixels; `pixelSize` shifts the target to 300 / 240 / 180. Never fractional. |
| `camera.js` | `createPixelCamera({ pitchDeg:50, pxPerTile }) -> { setTarget(x, z), setZoom(i), update(lowW, lowH) -> { view, proj, viewProj, snapped:[x,z], frac:[fx,fy], texelWorld, rect }, screenToWorld(px, py, heightAt), worldToScreen(x, y, z) }`. Snaps the camera to whole texels in camera space, keeps the remainder for the upscale shift (rendering.md 2.2). Zoom steps change `pxPerTile` only (18 / 14 / 11). |
| `gbuffer.js` | MRT pass: RT0 RGBA8 albedo + emissive, RT1 RGBA8 oct normal (RG) + material (B) + object id (A), depth24 texture. `drawGBuffer(drawList)` front-to-back by chunk. |
| `draw.js` | Draw list format and batching. `createDrawList() -> { mesh(meshId, xform, opts), instanced(meshId, instanceData, count), skinned(meshId, boneRow, xform, opts), terrain(chunkId), grass(chunkId), clear() }`. `opts = { id, tint, team, flash, outline:'unit'|'world', alphaCut }`. |
| `meshes.js` | GPU mesh store: `uploadMesh(gl, meshData) -> meshId`, `freeMesh(id)`. Vertex format 24 bytes: position f32x3, normal snorm8x4, color unorm8x4, attr u8x4 (material, bone0, bone1, weight1). |
| `bones.js` | Bone texture RGBA32F, 3 texels per bone (4x3 matrix). `writeBones(row, matrices)`; `boneRow()` allocates a row per skinned instance per frame. |
| `foliage.js` | Instanced grass blades and cards per terrain chunk; normals from the terrain; wind sway quantized to whole texels at the tips; trample texture from unit positions. |
| `water.js` | Water pass after the light pass: depth bands, 1 to 2 px foam line, stepped glints, whole-texel refraction offset (rendering.md 2.11). |
| `particles.js` | CPU particle store (typed arrays, 4096 max), pixel-sized quads snapped to the texel grid, two blend modes (cutout, additive). `createParticles() -> { emit(spec, n, at, dir), update(dt), upload(gl) }`. Emitter specs are data (see 4.6). |
| `decals.js` | Ground decals in the low-res buffer: range rings (dotted 1 px), telegraphs (stepped filled circles, cones, lines), scorch marks, selection feet ring. Projected on terrain height. |
| `worldui.js` | Health bars, mana strips, level numbers, damage numbers in the 3x5 font, drawn at low res so they share the pixel grid. |
| `glow.js` | Emissive glow: downsample to half and quarter low res, dual-Kawase, nearest upsample, quantized to 2 to 3 steps, at most a 2 px halo (LOCKED.md "Glow"). |
| `composite.js` | Outer outline (near side only, depth + normal + id), inner crease lines (normal change above 40 deg), convex rim highlight in the dominant light color, unit outline flag, glow add, world-anchored 4x4 Bayer dither, palette LUT lookup. |
| `palette.js` | Builds LUT atlases: for each place palette, a 32x32x32 nearest-color table in OKLab, packed into a 2D atlas (one 256x128 tile per place, up to 16 places). A place-id texture (128 x 128 R8 over the map) picks the LUT per pixel; borders are dithered. `buildPaletteAtlas(gl, places) -> { tex, count(place), colors(place) }`. |
| `upscale.js` | Nearest upscale to the canvas with the camera's sub-texel shift (`frac * S` device pixels), margin cropped. |
| `shaders/*.glsl.js` | Shader sources as exported template strings, one file per pass. |
| `index.js` | re-exports |

### 2.4 `engine/light/` (E3)

```js
createLighting(gl, renderer, { quality }) -> Lighting
Lighting {
  moods,                                // see moods.js
  setSun({ dir, color, intensity, sky, ground, shadowTint, haze }),
  setLights(list),                      // [{ x,y,z, color:[r,g,b], intensity, radius, steps:3|4, flicker, pulse, castsPool:true }]
  shadowPass(drawList, camera),         // fills the shadow map; called by render before the G-buffer
  lightPass(gbuffer, camera, fog),      // full-screen on the low-res target; writes lit RGBA8 + glow seed
  setFog(fogTextures),                  // from fog.js
  stats() -> { lights, maxPerTile, shadowMs, lightMs }
}
```

| File | Responsibility and API |
| --- | --- |
| `moods.js` | The BIBLE 9.1 table. `createMoods(table) -> { sample(cycleSeconds) -> moodState }` blends the four moods over 20 s at each boundary; `moodState = { sunDir, keyColor, keyIntensity, sky, ground, shadowTint, haze, isNight, torchesOn, cloudShadow }`. Pure, runs in node. |
| `ramps.js` | Toon ramp texture: 256 x 32 RGBA8, one row per material (stone, brick, clay, wood, cloth, moss, foliage, metal, glass, crystal, water, skin, fur, lava, ground). 3 bands; 4th highlight band only on metal, glass, crystal, water. Shadow bands shift to the mood's shadow tint, lit bands warm (LOCKED.md "Shading"). `buildRamps(materials) -> Uint8Array`; `MATERIALS` ids. |
| `shadow.js` | One ortho sun shadow map fitted to the camera footprint plus a margin for tall casters, snapped to its own texel grid; 2048 high, 1024 medium, 512 low. Depth only, front-face culling, slope bias, `sampler2DShadow` 4-tap PCF. Result lands on a band edge. |
| `tiles.js` | CPU tiled light list: projects each light's radius rectangle to 16 x 16 low-res tiles, max 32 per tile, sorted by intensity. Uploads light data (RGBA32F, 2 texels per light) and tile lists (R16UI). Pure CPU part runs in node. `buildTiles(lights, camera, lowW, lowH) -> { lightData, tileData, maxPerTile }`. |
| `lightpass.js` | Light shader: sun `n.l` times shadow times cloud shadow through the ramp row; hemisphere ambient banded; point lights with attenuation quantized to `steps` rings (3 to 4) and banded `n.l`; hard 1-step specular on metal and water; distance haze; fog-of-war darkening (3 levels, 1 to 2 px dithered edge). Writes lit color and glow seed. |
| `flicker.js` | Deterministic flicker and pulse curves from `fx` time (6 to 10% flicker for fire, 4 s pulse for fungus). Pure. |
| `fog.js` | Fog-of-war GPU textures: 256 x 256 RG8 (visible now, explored), instanced vision discs at 10 Hz plus a 0.2 s ease pass. `createFogTextures(gl) -> { update(visionDiscs, blockers), textures }`. The sim's vision (2.9) decides who is seen; this only draws it. |
| `clouds.js` | Scrolling banded cloud-shadow mask in world space (Day and Dawn). |
| `index.js` | re-exports |

Pass budgets are in section 5.

### 2.5 `engine/mesh/` (E4): procedural model builder

All models are built in code at load from **recipes** (section 4). Output is the 24-byte vertex format of `render/meshes.js`.

| File | API |
| --- | --- |
| `build.js` | Primitives: `box(w,h,d)`, `roundBox(w,h,d,r,seg)`, `cylinder(r,h,seg)`, `cone(r,h,seg)`, `sphere(r,level)`, `capsule(r,h,seg)`, `torus(R,r,seg,seg2)`, `wedge`, `plane(w,d,div)`. Ops: `merge(...meshes)`, `transform(mesh, m4)`, `mirror(mesh, axis)`, `flatNormals(mesh)`, `smoothNormals(mesh, angleDeg)`, `paint(mesh, fn(p,n)->rgba)`, `setMaterial(mesh, id)`, `setBone(mesh, bone)`, `jitter(mesh, seed, amount)`, `decimate(mesh, angleDeg)`, `bounds(mesh)`. Mesh = `{ positions:Float32Array, normals, colors:Uint8Array, attrs:Uint8Array, indices:Uint16Array|Uint32Array }`. |
| `lathe.js` | `lathe(profile [[r,y],...], seg, { cap, twist })` for towers, pots, kilns, lanterns, Crownstone cages. |
| `extrude.js` | `extrude(shape2d, depth, { bevel, steps })`, `sweep(shape2d, path3d, { scale(t), twist(t) })` for walls, blades, roofs, wings, banners, roads, roots. |
| `sdf.js` | SDF graph: `sphere, box, roundBox, capsule, cone, torus, ellipsoid` with `union, subtract, intersect, smoothUnion(k)`, `twist, bend, mirror, translate, rotate, scale, displace(noise)`; `meshSdf(node, bounds, voxel) -> mesh` by naive surface nets, then `decimate`. For creatures, rocks, roots, cliffs, tree canopies. |
| `voxel.js` | `createVoxels(w,h,d)`, `set(x,y,z,color,material)`, `greedyMesh(vox) -> mesh`. For ruins, crates, brick trims. |
| `noise.js` | Seeded value and simplex noise 2D/3D, fbm. Pure. |
| `terrain.js` | `buildTerrain(level, chunkSize=32) -> [{ chunkId, mesh, bounds }]`, `heightAt(level, x, z)`, `normalAt`. Heightmap with full-level cliff steps as vertical faces, so cliffs read as clean ledges; ground material per cell from the level. |
| `recipe.js` | `buildRecipe(recipe, { seed, lod }) -> { mesh, parts, sockets, lights, bounds, displayHeight }`; `validateRecipe(recipe) -> errors[]`; recipes cached by a hash of their JSON. |
| `index.js` | re-exports |

### 2.6 `engine/anim/` (E5)

Loads `design/anim/*.json` (copied at build time, see 4.4) and plays them on rigid-part rigs.

```js
loadPoseTables(json) -> { units: { id: { rig, clips, proportions, poseHz, moveSpeed, restPose:'sheet'|'bind' } } }
createRig(unitDef, recipeSockets) -> Rig { joints, rest, pose, solve(rootMatrix) -> Float32Array(bones*12) }
createAnimator(rig, clips, { poseHz }) -> Animator {
  play(name, { fade:0.12, speed:1, loop, warpEventTo }),   // warpEventTo: { event:'hit', at:seconds } fits the clip to the sim's attack point
  layer(name, weight),                  // additive clips (hurt)
  setGroundSpeed(tilesPerSecond),       // stride matching, capped playback rate (heroes-1 note)
  update(dt, world),                    // world = { heightAt, facing, lookAt }
  events() -> [{ name, data, t }],      // consumed by fx and audio
  pose, current, time
}
```

| File | Responsibility |
| --- | --- |
| `tables.js` | Parse and validate the three files. Angle rule `q = Ry(sy*yaw) * Rx(sp*pitch) * Rz(sr*roll)` with each joint's `signs`. Supports both rest modes: `sheet` (rest = sheet pose, all zeros; `units.json`, `heroes-2.json`) and `bind` (`heroes-1.json`: every key lists every joint). Supports `base`, `baseRoot`, `ease` (`linear, in, out, inOut, step`, `easePow`), `weaponPos`/`baseWeaponPos`, `ik`, `attach`, `hits`, `next`, `holdLast`, `rootMotion`, `additive`, `stride`, `airborne`, `dash`. |
| `rig.js` | Joint hierarchy from `rig.joints` (`offset`, `tip` when present, else from the recipe sockets), world matrices, bone rows. |
| `sample.js` | Sample a clip at t: interpolate angle numbers (not wrapped), then build quaternions; root offsets as a fraction of rest height. |
| `animator.js` | Clip state, crossfade by slerp per bone, additive layers, `next` chaining, event emission (each event once per pass), time warp to sim events, **pose step** (sample at `poseHz`, hold; keys whose `ref` says impact may break the hold). |
| `ik.js` | Analytic two-bone IK (law of cosines) with pole hint; `lookAt(bone, target, limitDeg)`; `fabrik(points, lengths, target, iters)`. Hands to weapon grips (`rig.grips`), feet to ground, Gorrum's knuckles to ground. |
| `procedural.js` | `spring(k, d)`, `createFootPlanter(rig, legs)`, `createChain(n, len)` (verlet for wings, antennae, coats, robe, moss, tails, banners), lean into turns, hit recoil, ragdoll of 6 verlet points for the last fall of a death. Render time only. |
| `index.js` | re-exports |

### 2.7 `engine/nav/` and `engine/level/` (E6)

Nav cell 0.5 tile: grid 256 x 256 (65,536 cells).

| File | API |
| --- | --- |
| `nav/grid.js` | `createNavGrid(level) -> { w, h, walkable(cx,cy,r), cost(cx,cy), block(rect), unblock(rect), version, toCell(x,z), toWorld(cx,cy), clearance, region, heightLevel }`. Clearance by two-pass chamfer transform. |
| `nav/astar.js` | `createPathfinder(grid) -> { request(from, to, radius) -> handle, step(budget=6000), result(handle) }`; `findPath(grid, from, to, radius)` sync for tests. Octile heuristic, binary heap on `Int32Array`, search stamps, nearest walkable goal. |
| `nav/smooth.js` | `lineOfSight(grid, a, b, radius)`, `pull(grid, cells, radius) -> points` (string pulling), skip-ahead. |
| `nav/flow.js` | `buildLaneField(grid, lanePoints, team) -> field` (Dijkstra from the enemy end plus cost for leaving the lane), `sample(field, x, z) -> [dx, dz]`, `refresh(field, rect, budget)`. 6 fields at load. |
| `nav/los.js` | Vision blockers: `visibleCells(grid, x, z, r, heightLevel, out)` ray test against trees, ruins, cliffs; high ground rule (units below cannot see up). |
| `level/load.js` | `parseLevel(json) -> level`, `validate(level) -> errors[]` (lanes connect both bases; all walkable cells reachable from both bases; no prefab on a blocked cell; per-tile light count under the cap), `instantiate(level, hooks)`. |
| `level/rle.js` | `rle(Uint8Array) -> str`, `unrle(str, n) -> Uint8Array` |
| `level/encode.js` | `encodeLevel(level) -> json` |

Level JSON (`format: 'hollow-crown-map', version: 1`) as in `research/engine.md` 15, with BIBLE sizes: `size: [128, 128]`, `navCell: 0.5`, layers `height` (levels of 0.5 tile), `material`, `walk`, `region` (place id, 13 places + secret paths), `brush`; `lanes`, `entities` (prefab, team, at, yaw), `lights`, `props` (recipe, at, yaw, scale, seed), `zones` (water, brush, lair, ford, fountain, shop radius).

### 2.8 `engine/sim/` and `engine/ai/` (E7)

Generic battle-sim framework. Genre rules (waves, towers, boss) are in `game/rules` (G3).

| File | API |
| --- | --- |
| `sim/context.js` | `createSimContext({ level, content, seed }) -> ctx = { world, hash, nav, path, flow, rng, events, tick, teams, abilities, statuses, hooks }` |
| `sim/world.js` | SoA entity store, `MAX_E = 2048`, generational ids `index | gen << 12`. `createWorld(cap) -> { spawn(kind, props) -> id, despawn(id), alive(id), idx(id), has(id, MASK), each(MASK, fn), f: { x, z, y, px, pz, yaw, pyaw, vx, vz, radius, team, kind, hp, hpMax, mana, manaMax, level, flags, order, target, ... }, side: Map }`. Masks: `MOVER, UNIT, HERO, CREEP, NEUTRAL, STRUCTURE, PROJECTILE, ZONE, VISION, NAV, ANIM, LIGHT, SHOP, FOUNTAIN`. Spawn and despawn queued to tick end. |
| `sim/hash.js` | `createHash(w, h, cell=4) -> { rebuild(world), queryCircle(x,z,r,mask,out), queryRay(x0,z0,x1,z1,width,mask,out), nearest(x,z,r,pred) }`; static grid for trees and buildings. |
| `sim/move.js` | `stepMovement(ctx)`: desired velocity from path, flow field or chase; predictive avoidance (6 neighbors, 1 s horizon); sampled headings for heroes; turn rate; 2-pass overlap resolve by inverse mass; wall slide on clearance; stuck check. Knockback, dash, pull, leap as scripted motions over N ticks with wall stop. |
| `sim/orders.js` | `issue(ctx, id, order, queue)`, `stepOrders(ctx)`. Orders: `move, attackMove, attack, cast, hold, stop, follow, pickUp, buy, recall`. Cast point and backswing; moving in backswing cancels it. |
| `sim/stats.js` | Stat stages `(base + flat) * (1 + sum pct) * product mult`, dirty recompute. Armor per BIBLE: `damage * 15 / (15 + armor)`; magic resist 15% base. |
| `sim/status.js` | `applyStatus(ctx, target, def, source, opts)`, `dispel`, `stepStatuses`, `hasFlag(ctx, id, FLAG)`. Flags `STUN, ROOT, SILENCE, DISARM, HIDDEN, INVULN, UNTARGETABLE, SLOW_IMMUNE, KNOCK_IMMUNE, CHANNELING`. Stack rules `refresh, add, independent, strongest`. |
| `sim/ability.js` | `loadAbilities(defs) -> table` (validates, errors name the id and path), `canCast`, `cast`, `runEffects(ctx, effects, scope)`, `registerHook(name, fn)`. Ops: `damage, heal, status, dispel, projectile, area, line, cone, dash, blink, knock, pull, leap, summon, spawnZone, shield, mana, setCooldown, chain, delay, repeat, if, light, reveal`. Passives are statuses with triggers `onAttack, onAttacked, onCast, onKill, onDamaged, everyTick`. |
| `sim/projectile.js` | `spawnProjectile(ctx, spec)`, `stepProjectiles(ctx)`: tracking and free (swept capsule), arcs, pierce, per-projectile hit set, blocked-by-zone test (Prism Dome). 18 tiles/s default. |
| `sim/combat.js` | `queueDamage(ctx, ev)`, `resolveDamage(ctx)`, `stepAttacks(ctx)`: windup 35% of interval, damage types `steel, arcane, true`, shields, lifesteal, reflect, deaths, last hit and deny, bounty and shared XP via hooks from `game/rules`. |
| `sim/vision.js` | `stepVision(ctx)` at 10 Hz: per-team visible cells, brush, high ground, reveals; `canSee(team, id)`; exports vision discs for `light/fog.js`. |
| `sim/hash32.js` | `stateHash(ctx) -> uint32` for replay checks every 300 ticks. |
| `sim/replay.js` | Command log `[tick, player, order]`; `record`, `play`. |
| `ai/utility.js` | `curve(type, params)`, `createBrain(profile)`, `scoreOptions(brain, ctx, self) -> best` (product of considerations, +15% hysteresis). |
| `ai/bt.js` | `seq, sel, cond, act, timer, invert`; `tick(tree, bb) -> 'run'|'ok'|'fail'`. |
| `ai/influence.js` | `createInfluence(32, 32) -> { update(ctx), threat(x,z,team), safest(near, r, team) }` at 2 Hz. |
| `ai/lane.js` | Lane unit and tower targeting rules (research/engine.md 11.1). |

### 2.9 `engine/audio/` (E8)

| File | API |
| --- | --- |
| `engine.js` | `createAudio() -> { unlock(), play(id, { x, z, gain, pitch }), loop(id, opts) -> handle, setBus(name, gain), setListener(x, z, viewRect), suspend(), resume(), voices }`. Buses `sfx, ui, music, ambience -> master -> compressor`. 32 voices, per-sound caps and a 40 ms repeat guard; pan from screen x, gain and low-pass from distance. Starts on the first gesture; suspends on `visibilitychange`. |
| `synth.js` | sfxr-style patches (`{ wave, env, slide, vibrato, lp, hp, crush, layers }`) baked with `OfflineAudioContext`: `bake(patch) -> Promise<AudioBuffer>`, `bakeAll(patches)`. |
| `music.js` | Step sequencer with 100 ms lookahead on a 25 ms timer: `createMusic(audio, songs) -> { setState(name, fade), setLayer(name, on), sting(name), stop() }`. Instruments are synth voices. |
| `ambience.js` | Filtered noise beds and grain loops; `createAmbience(audio, beds) -> { setMix({ bedId: gain }) }`. |
| `index.js` | re-exports |

### 2.10 `engine/input/` and `engine/ui/` (E9)

| File | API |
| --- | --- |
| `input/raw.js` | `createInput(canvas) -> { pointers, keys (by code), wheel, pads, poll(), consume(), focused }` from Pointer Events, keyboard `code`, wheel and the Gamepad API. |
| `input/actions.js` | `createActions(input, keymap, { camera, pick }) -> { update(frame) -> commands[], mode, remap(action, code), save(), load() }`. Desktop: right click move or attack (unit under cursor), A + left click attack-move, S stop, H hold, Q W E R abilities, Ctrl + key level up, 1 to 6 items, B shop, Tab scoreboard (hold), Space center (hold follows), Y lock, G Hold Fast, Alt ranges, Esc cancel then pause, edge pan, middle drag pan, arrows pan, wheel zoom. Cast modes: quick cast (default), click to confirm, quick cast on release. |
| `input/pick.js` | `createPicker(camera, heightAt, units) -> { ground(px,py) -> [x,z], unit(px,py) -> id }`: forgiving screen-space radius per unit, id buffer as exact fallback. |
| `input/touch.js` | `createTouchControls(layout) -> { update(input) -> commands[], draw(ui), hit(px,py) }`: left move stick, right attack button and Q W E R buttons with drag to aim (line, cone, circle preview), cancel zone, tap for auto-target, minimap drag to look, shop and menu buttons. Every control at least 44 css px on its shorter side. |
| `input/pad.js` | Gamepad mapping: left stick move, right stick aim the held ability, A attack nearest, X Y B and RB abilities, LB item wheel, Start pause, Back scoreboard, D-pad shop and menus. |
| `ui/font.js` | Bitmap fonts defined in code: 5x7 words, 3x5 numbers (tabular), 7x11 titles, 1 px outline pass. `createFont(glyphs) -> { measure(text), draw(batch, text, x, y, color, opts) }` |
| `ui/batch.js` | One dynamic quad buffer, atlas + flat color, 1 to 2 draw calls. |
| `ui/imgui.js` | `createUI(renderer, fonts) -> { begin(frame), panel, label, button, bar, icon, cooldown (16 steps, clockwise), tooltip, list, grid, slider, toggle, keyHint, end() }`. Hot and active ids; keyboard focus and arrow navigation for menus. |
| `ui/layout.js` | Anchors, safe-area insets, integer UI scale `k` (UI pixel = k device px; same S as the world, 2 on small phones if text is small). Three layouts: `desktop` (landscape, 1280x720 reference), `landscape-phone` (844x390), `portrait-phone` (390x844). |
| `ui/frames.js` | 9-slice frames drawn from code: Emberhold brass rivets + crimson strip, Veilwood bark grain + teal strip; 1 px dark outline, 1 px light top edge. |
| `ui/icons.js` | Icon atlas: renders small recipes (ability and item icons, 24 x 24) with the full pixel renderer once at load. |

---

## 3. Render pipeline

### 3.1 Targets at 1280 x 720 (scale 3)

Low-res `L` = 429 x 242 (427 x 240 plus a 1-texel margin). G-buffer: two RGBA8 + depth24 (about 1.2 MB). Lit RGBA8, glow half and quarter, final RGBA8. Shadow map 2048 (high). Fog RG8 256 x 256. Bone texture RGBA32F. Light data RGBA32F, tile lists R16UI. Palette atlas RGBA8 1024 x 512. Place-id R8 128 x 128.

Portrait 390 x 844 at DPR 2 (780 x 1688 device): S = 3, L = 262 x 565. Landscape phone 844 x 390 at DPR 2: L = 565 x 262. Device pixel ratio capped at 2. Pixels per tile stays 14, so the pixel look is the same; a portrait screen shows about 19 tiles across and more depth.

### 3.2 Passes, order and budget

Budgets: GPU ms on a mid laptop iGPU (Intel Iris Xe class) at 1280 x 720, and on a mid phone (Adreno 6xx / Apple A13 class) at 844 x 390 DPR 2. CPU budget is per frame on the main thread.

| # | Pass | Owner | What it does | Laptop GPU | Phone GPU | CPU |
| --- | --- | --- | --- | --- | --- | --- |
| 0 | Frame prep | E2, E3, E5 | camera snap and remainder, chunk culling (2D rect), instance buffers, bone texture upload, tiled light lists, particle upload (under 300 KB/frame) | - | - | 2.0 ms |
| 1 | Fog of war (10 Hz) | E3 | vision discs into RG8 256x256, ease pass | 0.05 | 0.1 | 0.1 |
| 2 | Sun shadow map | E3 | depth only, front-face cull, texel-snapped ortho fit | 0.6 | 1.2 | 0.2 |
| 3 | G-buffer | E2 | terrain chunks, props (instanced), grass (cutout), structures, units (instanced rigid parts), heroes | 0.8 | 1.5 | 0.4 |
| 4 | Light pass | E3 | sun ramp x shadow x cloud, hemisphere, tiled point lights in stepped rings, specular step, haze, fog levels; lit + glow seed | 0.5 | 1.0 | - |
| 5 | Water | E2 | depth bands, foam line, stepped glints, refraction offset | 0.2 | 0.4 | - |
| 6 | Effects | E2 | decals and telegraphs, particles (cutout then additive), world UI bars and numbers | 0.3 | 0.5 | 0.4 |
| 7 | Glow | E2 | two-level dual-Kawase at half and quarter L, quantized | 0.15 | 0.3 | - |
| 8 | Composite | E2 | outlines, crease lines, rim, glow add, world-anchored Bayer dither, palette LUT | 0.25 | 0.5 | - |
| 9 | Upscale | E2 | nearest with sub-texel shift, crop margin | 0.2 | 0.4 | - |
| 10 | UI | E9 | HUD and menus in one or two draws at integer scale | 0.2 | 0.4 | 0.6 |
| | **Total** | | | **3.3 ms** | **6.3 ms** | **3.7 ms** |

Sim: under 3 ms per tick at peak (120 lane units, 10 heroes, 200 projectiles); bots under 1 ms per tick on average (5 Hz think, staggered). Draw calls under 150 per frame. Triangles under 400k per frame.

### 3.3 Draw rules

- Lane units and props of one recipe share one mesh: one instanced draw per recipe per team.
- Characters are **rigid parts**: each vertex carries one bone (soft strips: two bones and a weight). Bone matrices come from the bone texture; heroes are instance count 1.
- Units are not snapped; they move in sub-texel steps and their edges pop by one texel. Particles snap to the texel grid. Poses step at `poseHz` (10 to 12).
- Object id (8 bits, wraps) differs between neighbors so outlines separate units from ground and from each other. Units carry the `unit` outline flag (full dark outline on every edge, LOCKED.md).
- Outline color: the material's darkest ramp color pushed toward ink `#0b0e24`. Never black, never light.
- Light pools: every glowing thing adds a point light with `castsPool`; falloff in 3 to 4 stepped rings. Flat painted discs are banned.
- Crown ring: hollow; its light is thin crack emissive (`#fff0c0` core, `#b07aff` edge) plus one faint violet point light below.

### 3.4 Palette

`game/content/palettes.js` lists, per place, the colors allowed: shared ramps (BIBLE 10.1) + the place palette + the owning faction key + UI colors, trimmed to at most 48 by merging the closest OKLab pairs (the tool reports what it merged). The renderer picks the LUT per pixel from the place-id texture. Debug toggle "palette off" shows the raw banded render.

### 3.5 Quality ladder

| Setting | High | Medium | Low |
| --- | --- | --- | --- |
| Shadow map | 2048 | 1024 | 512 |
| Max lights | 256 | 128 | 64 |
| Grass | full | half | off (ground texture only) |
| Glow | 2 levels | 1 level | off (emissive only) |
| Water | full | full | flat bands, no refraction |
| Clouds | on | on | off |

Default: High on desktop, Medium on phones, Low under SwiftShader (`caps.renderer` contains "SwiftShader"). Auto quality drops one level when fps stays under 40 for 4 s and says so in a banner; the user setting wins.

---

## 4. Asset tooling

### 4.1 Model recipe format

One recipe per model in `game/content/models/<group>/<id>.js`, exported as a plain object (functions allowed only in `paint` and `sdf` nodes). It recreates one locked reference.

```js
export default {
  id: 'brannoc',
  ref: { file: 'heroes-1/brannoc-sheet.webp',        // under refs/locked/
         views: { front: [x,y,w,h], threeQuarter: [...], side: [...], back: [...] },  // crops in ref pixels
         bg: '#6f7a86' },                              // sheet background for the viewer
  kind: 'hero', displayHeight: 2.4,                   // tiles (section 0.2)
  rig: 'heroes-1#brannoc',                            // pose table unit; joints named there
  materials: { clay: 'clay', iron: 'metal', cloth: 'cloth', skin: 'skin', beard: 'fur', glow: 'lava' },
  palette: ['#2b1d1a', '#5a2e22', '#9c4a2f', '#c8703f', '#b8862f', '#4a4f57', '#ff8a2a', ...],
  parts: [
    { name: 'kiln', bone: 'chest', op: 'lathe', profile: [[0,0],[0.34,0.05],[0.38,0.3],[0.3,0.55],[0,0.6]], seg: 10,
      at: [0, 0.15, -0.28], rot: [0, 0, 0], material: 'clay', color: '#9c4a2f',
      bands: [{ y: [0.18, 0.22], color: '#b8862f', material: 'iron' }] },
    { name: 'kilnMouth', bone: 'chest', op: 'box', size: [0.12, 0.1, 0.02], at: [0, 0.3, -0.62], emissive: 1, color: '#ff8a2a' },
    { name: 'shovel', bone: 'weapon', op: 'extrude', shape: [[...]], depth: 0.03, material: 'iron', color: '#4a4f57' },
    { name: 'legL', bone: 'thighL', op: 'capsule', r: 0.11, h: 0.3, mirror: 'legR:thighR', color: '#4a3a30' },
    { name: 'beard', bone: 'head', op: 'sdf', node: { smoothUnion: [...] }, voxel: 0.03, color: '#3a2a20', material: 'beard' }
  ],
  sockets: { kilnMouth: { bone: 'chest', at: [0, 0.3, -0.64] }, chimneyTop: { bone: 'chest', at: [0, 0.78, -0.3] } },
  lights: [ { socket: 'kilnMouth', color: '#ff8a2a', radius: 3.5, intensity: 1, steps: 4, flicker: 0.08 } ],
  emitters: [ { socket: 'chimneyTop', fx: 'smokeSquare', rate: 2 } ],
  stages: null,                                       // structures: { 66: [...partOverrides], 33: [...], 0: [...] }
  variants: { empowered: [...partOverrides], team: { veilwood: { ringColor: '#5ff2e0' } } }
};
```

Rules:
- Each part is one op (`box roundBox cylinder cone sphere capsule torus wedge lathe extrude sweep sdf voxels ref`) with `at`, `rot` (degrees), `scale`, `bone`, `material`, `color` (a palette hex), optional `emissive`, `paint` (pattern: `bands`, `bricks`, `planks`, `noise`, `stripes`), `mirror` (creates the L/R twin), `seed`.
- Parts are rigid on their bone. Soft strips (`coat`, `robe`, `wing`) use `op: 'sweep'` with `bones: [a, b]` and a weight ramp.
- Sizes are in model units where the rest height is `proportions.height` from the pose table; `displayHeight` scales the whole model.
- `validateRecipe` fails on an unknown op, a bone missing from the rig, a color outside `palette`, or more than 6k triangles for a hero (2k creep, 12k structure).

### 4.2 Model viewer and editor (`public/hollow-crown/tools/`)

- `tools/index.html`: links to each tool.
- `tools/model.html` + `model.js` (E4): pick a recipe; render it with the full pixel renderer (same passes, same palette) on a flat background that matches the reference sheet; four camera presets (front, three-quarter, side, back at the sheet angle) and the game camera (50 deg ortho, game zoom). Left: our render. Right: the reference crop for the same view. Below: a difference view and the metrics of 4.5. Live edit: a JSON panel for the recipe that rebuilds on change; part list with show, hide and highlight; bone axes; light toggle; mood picker (dawn, day, dusk, night); "export" writes the edited recipe text to the clipboard.
- `tools/anim.html` + `anim.js` (E5): pick a unit and clip; play, step by pose step, scrub; side and front stick view and the built model; event marks on a timeline; foot slide meter; compare with the motion contact sheet when `refs/motion/<group>/<unit>/<clip>` exists.
- `tools/map.html` + `map.js` (G1): top-down map view of the level layers (height, walk, region, brush, lanes, entities, lights) with the game camera preview at a clicked point and a per-place mood preview.
- The reference images are not copied into `public/`. The tools load them from `/_refs/` served by the dev server (section 9). Under the plain site server the right panel says "reference not served".

### 4.3 Node tools (`games/hollow-crown/tools/`)

| Tool | Owner | Use |
| --- | --- | --- |
| `serve.mjs` | E4 | `node games/hollow-crown/tools/serve.mjs [port=8770]`: serves `public/` at `/` and `games/hollow-crown/refs/` at `/_refs/`. |
| `model/compare.mjs` | E4 | `node ... compare.mjs <recipeId|all> [--out dir]`: opens the model viewer in Playwright, renders each view, writes side-by-side PNGs and a JSON of the 4.5 metrics; exit 1 under the thresholds. |
| `palette/build.mjs` | E4 | Builds `game/content/palettes.js` sets from BIBLE 10 and reports the color count per place and merges. |
| `anim/sync.mjs` | E5 | Copies `design/anim/*.json` to `public/hollow-crown/game/content/anim/` (the browser cannot read `design/`), and runs `check_anim.py`. |
| `map/build-map.mjs` | G1 | Builds `game/content/map/ardenmere.json` from the BIBLE positions and a place layout script; validates it. |
| `shots.mjs` | integrator | Playwright screenshots at 1280x720, 390x844, 844x390 for a list of named scenes (`?test&scene=`), plus the A-01 compare shot. |

### 4.4 Animation player

`anim/sync.mjs` copies the pose tables into the game. `sync.mjs` copies every `design/anim/*.json` and writes `game/content/anim/index.json` with the list; the game loads each listed table through `loadPoseTables`. Units without a table yet (Kilnguard, Sporecaster, Geode Beetle, Lampmoth, Cairnback, Pebbling, Mirefin) get `design/anim/units-2.json` from `games/hollow-crown/tools/anim/units2_poses.py` in game round 1 (package G2b), same format. When motion clips exist, animators re-key the tables; the engine needs no change.

### 4.5 Critic metrics (measured by tools)

| Metric | How | Pass |
| --- | --- | --- |
| Silhouette IoU | model view vs reference crop, both thresholded against their flat background, scaled to the same bounding-box height | at least 0.80 (heroes, creeps, monsters), 0.85 (structures) |
| Palette fit | share of model pixels within OKLab distance 0.06 of a color in the recipe palette | at least 90% |
| Signature color | the largest non-outline color cluster of the model vs the reference | OKLab distance under 0.08 |
| Screen height | low-res pixel height at default zoom in the game camera | inside the 0.2 table |
| Outline | share of silhouette border pixels that are darker than the inside neighbor and not lighter than the ground | 100% for units, at least 95% for structures |
| Bands | distinct shades on one lit flat material area (excluding outline and rim) | 3 (4 on metal, glass, crystal, water) |
| Light pool rings | distinct ground shades along a ray out from a pool's center before the ambient level | 3 or 4 |
| Scene colors | distinct colors in a final low-res frame of one place | at most 48 |
| No blur | share of final low-res pixels whose color equals a palette color | 100% with palette on |

### 4.6 Effects and particle data

Effects are data in `game/fx/` (G6): `{ id, phases: [{ t, emit: [{ spec, n, at:'socket|target|ground', dir }], decal, light: { color, radius, steps, life }, shake, flash }] }`. Particle specs: `{ size:[px,px], life, speed, gravity, drag, colors:[hex over life], blend:'cut'|'add', shape:'square'|'line'|'shard'|'ring', light: false }`. They follow the locked FX strips in `refs/locked/ui-fx/`.

---

## 5. Performance targets

| Target | Condition | Check |
| --- | --- | --- |
| 60 fps | 1280 x 720, High, mid laptop iGPU, 5v5 team fight at night with 128 lights | p95 frame time at most 16.7 ms over 20 s (`qa/hollow-crown/perf.e2e.mjs` on a real GPU; recorded by hand when CI has none) |
| 30 fps or more | SwiftShader (headless Chromium), 640 x 360 canvas, Low, same fight scene | median frame time at most 33 ms over 10 s |
| 30 fps or more | mid phone, 844 x 390 DPR 2, Medium | by hand on a device; not checkable in CI |
| Sim | node bot match, 5v5 to 20:00 | mean tick under 3 ms, max under 8 ms; heap growth under 1 MB after warm-up |
| Load | cold start to title on desktop | under 3 s (all models and sounds built from code) |
| Draws | any scene | under 150 draw calls, under 400k triangles |
| Pixel stability | 10 s slow pan | after undoing the integer texel shift, static pixels of consecutive low-res frames match exactly (`shimmer.e2e.mjs`) |

---

## 6. Test hooks

- `?test` in the URL: no auto-start of music, fixed seed (or `?seed=`), deterministic `fx` stream, loop driven by `__hc.step` instead of `requestAnimationFrame` (software WebGL is slow), no intro flyover.
- `?scene=<name>`: load a named check scene from `game/test.js`: `lane-dusk` (the A-01 framing: Crownscar ring crossing, tower, lamps), `clash-night` (B-05 framing: two waves meet on stone), `day` (C-01 colors), `hero-<id>` (hero on the lane at game scale), `structures`, `fight` (5v5 at night, perf), `boss`, `ui`.
- `window.__hc` (only with `?test`):

```js
__hc = {
  ready: Promise,                         // resolves when the title screen is up
  state() -> { screen, tick, time, mood, cycle, teams, heroes:[{ id, team, x, z, hp, mana, level, gold, items, alive }], structures, score, winner },
  step(ticks = 1),                        // advance the sim (and render once)
  render(),                               // draw one frame now
  setSeed(n), setTime(seconds), setMood(name), setQuality(name), setZoom(i),
  start({ side, hero, difficulty, size: 5 | 3 }),  // skip menus into a match
  scene(name),                            // load a check scene
  command(order),                         // issue a player order, same object as input produces
  spawn(kind, team, x, z), kill(id), give(gold), level(n),
  camera(x, z), cameraInfo() -> { snapped, frac, texelWorld, lowRes:[w,h], scale },
  readLowRes() -> { w, h, data },         // final low-res RGBA
  readPass(name) -> { w, h, data },
  stats() -> { fps, frameMs, cpuMs, gpuMs, simMs, draws, tris, lights, particles },
  debug(flags),                           // { palette, outlines, glow, shadows, fog, nav, flow, ai, hash }
  events(since) -> [...],                 // sim events (kills, structures, boss) for checks
  audio() -> { unlocked, state, playing:[ids] },
  limits() -> caps                        // WebGL MAX_* values and extensions
}
```

- Node tests (no DOM): `qa/hollow-crown/<module>.test.mjs` per package.
- Browser tests (Playwright from `qa/browser/node_modules`, server at port 8765): `boot.e2e.mjs`, `shimmer.e2e.mjs`, `perf.e2e.mjs`, `layout.e2e.mjs`, `input.e2e.mjs`, `style.e2e.mjs`, `match.e2e.mjs`, `sound.e2e.mjs`.
- Bots: `node qa/hollow-crown/bot.mjs <matches> <difficulty> <seed>` runs headless 5v5 matches in node and prints winner, length, kills, structures, mean tick ms, stuck units.

---

## 7. Controls

### 7.1 Mouse and keyboard (desktop, default)
As in `input/actions.js` above (BIBLE 16 and research/gameplay.md 4.14). Edge pan 8 px from the edge at 28 tiles/s, off when the window loses focus. Keys use `code`, so layouts work. Remap screen in Settings, saved in `localStorage` (`hollow-crown:keys`).

### 7.2 Touch (phones, both orientations)
- Left thumb: move stick (appears where the thumb lands in the left half). The sim gets a move order 2 tiles ahead, refreshed each tick.
- Right side: attack button (auto-targets: nearest enemy hero in range, else lowest-health unit), Q W E R buttons in an arc. Tap casts on the auto-target; drag aims (line, cone or circle preview); release casts; drag onto the cancel zone cancels.
- Item buttons in a row above the abilities; Hold Fast, shop and pause buttons at the top edge.
- Minimap top-right on landscape, top-left on portrait; drag on it to look, tap the hero button to recenter.
- Portrait 390 x 844: HUD at the bottom third (stick left, buttons right), hero bars on top of the buttons, minimap small at top-left, score and clock top-centre. Landscape 844 x 390: HUD in the side margins, minimap top-right.

### 7.3 Gamepad
Left stick moves. Right stick aims the held ability. A attacks (auto-target), X, Y, B, RB are Q, W, E, R. LB opens the item wheel. Start pauses. Back holds the scoreboard. D-pad moves menu focus. All menus work with keyboard and gamepad focus.

---

## 8. Game modules (`public/hollow-crown/game/`)

| File or folder | Owner | Responsibility and API |
| --- | --- | --- |
| `main.js` | integrator | `boot(canvas, opts)`: creates renderer, lighting, audio, input, UI; screen state machine `title -> side -> pick -> loading -> match -> result`, plus `pause`, `settings`, `howto`; frame loop; auto quality; visibility pause. |
| `test.js` | integrator | `?test` hooks and `window.__hc` (section 6), check scenes. |
| `view/scene.js` | integrator | Sim to render bridge: per-frame draw list from world state (interpolated with `alpha`), model instances per kind, animators per unit, lights from content and abilities, fog discs, hidden units in fog skipped. |
| `view/camera.js` | integrator | Game camera rules: follow and lock, edge pan, clamp to map, zoom steps, shake (1 to 2 px under 0.2 s, off with reduced motion), title orbit and victory pan (cinematic only). |
| `view/select.js` | integrator | Hover and selection highlight, range rings on Alt, cast previews. |
| `content/index.js` | G3 | Re-exports all content below. |
| `content/scale.js` | G2a | Display heights (section 0.2). |
| `content/heroes.js`, `abilities.js`, `items.js`, `units.js`, `structures.js`, `economy.js` | G3 | BIBLE 4 to 7 and 14 as data for `sim/ability.js` and `game/rules`. |
| `content/places.js`, `moods.js`, `weather.js`, `palettes.js` | G1 | BIBLE 8 to 11: place ids and regions, per-place lights and palettes, mood table, weather table, ambient life spawn rules. |
| `content/map/ardenmere.json` | G1 | The level (generated by `tools/map/build-map.mjs`). |
| `content/models/props/*.js` | G1 | Trees, rocks, ruins, bridges, lamps, brush, reeds, mushrooms, crystals, the Crown ring. |
| `content/models/heroes/*.js` | G2a | Six hero recipes. |
| `content/models/units/*.js` | G2b | Six creeps, three camp monsters, Pebbling, Mirefin, Cindermaw. |
| `content/models/structures/*.js` | G2c | Watches, Keeps, Gates, Spires, Crownstones (with stages), fountains, shops. |
| `content/anim/*.json` | E5 (sync) | Copies of the pose tables and `index.json` (the list). |
| `rules/index.js` | G3 | `createRules(ctx, content) -> { step(), onDeath, onBuy, winner }`: waves (BIBLE 5), towers and backdoor guard, Hold Fast, camps and leash, Mirefin, Cindermaw and rewards, gold and XP, levels and skill points, respawn, shop rules, day-night vision, finishing rule from 13:00, hard stop at 20:00. |
| `rules/hooks.js` | G3 | Ability hooks for the few kits that need code (Banked Heat, Prism Dome wall, Lampsnuffer vision, Overgrowth toggle, Elder Rising growth). |
| `bots/index.js` | G4 | `createBots(ctx, content, difficulty) -> { think(tick) -> commands[] }`: lane plan, team coordinator, hero brains (utility options from research/engine.md 11.2), last hits, combos by `ai.use`, skill shot lead, retreat and heal, item builds (BIBLE 14), difficulty knobs. |
| `ui/hud.js`, `ui/minimap.js`, `ui/shop.js`, `ui/scoreboard.js`, `ui/banners.js`, `ui/feed.js` | G5 | BIBLE 13 HUD on `engine/ui`. |
| `ui/screens/*.js` | G5 | title, side, pick, loading, pause, settings, howto, result. |
| `ui/touch-layout.js` | G5 | The three layouts for `input/touch.js`. |
| `fx/index.js`, `fx/abilities/*.js`, `fx/common.js`, `fx/weather.js`, `fx/life.js`, `fx/deaths.js` | G6 | Effect data and players: ability FX from the locked strips, projectiles, hit sparks, deaths into shards, embers or spores, building collapse, weather, ambient life. |
| `audio/index.js`, `audio/sfx.js`, `audio/songs.js`, `audio/beds.js`, `audio/events.js` | G7 | Patches, songs, beds and the map from sim and anim events to sounds. |

### 8.1 R1 interfaces (GI, 2026-12-06)

The contract between the game packages. GI made every file below as a stub before R1, so imports never fail. Owners replace the stubs and keep the exports. `qa/hollow-crown/contracts.mjs` lists each file's required exports; `node qa/hollow-crown/contracts.test.mjs` (node) and `node qa/hollow-crown/contracts.e2e.mjs` (browser) check them. Owners may add exports.

**Ids** (kebab-case, used by every package): heroes `brannoc sela oriel mirrow gorrum wren`; abilities `<hero>.q|w|e|r`, traits `<hero>.trait`, item actives `<item>.use`; units `kilnguard sparkslinger bellows-ram barkling sporecaster geode-beetle thornback lampmoth cairnback pebbling mirefin cindermaw`; structures are the level prefab names `watch keep gate spire crownstone fountain shop`; items `mending-draught watcher-seed copper-knife quilted-vest wick-charm bramble-band roadwalker-boots cinderedge briarcoat moonlit-lens gale-striders heartwood-totem`; places `kilnreach mossvault old-causeway crownscar reedmarch silverrun crownfall ashfern-wood kilnmoor-ruins glowcap-hollow shardfen cinder-hollow wellstone-ford`. Teams: 0 Emberhold (south-west), 1 Veilwood (north-east); level team -1 (neutral) is sim team 2.

**Content (G3, G1, G2a)**, all pure data, node-safe:
- `content/index.js` re-exports every content file and adds `simContent() -> { abilities, statuses, kinds }` for `createSimContext`. `kinds` is built from the `kind` field of `HEROES`, `UNITS` and `STRUCTURES` (the `addKind` def: `{ mask, radius, mass, stats, abilities, projectile, aggro }`).
- `heroes.js`: `HERO_IDS`, `HEROES[id] = { id, name, title, faction, role, kind, slots: { Q, W, E, R }, trait, light: { color, radius, flicker, pulse }, model, rig }`.
- `abilities.js`: `ABILITIES`, `STATUSES` (engine/sim `loadAbilities` defs), `abilityInfo(id) -> { target, shape: 'line'|'cone'|'circle'|null, range, radius, width, angle }` for input, touch aim and cast previews.
- `items.js`: `ITEM_IDS`, `ITEMS[id] = { id, name, kind, cost, from, stats, active, stack }`, `BUILDS[heroId]`, `START_ITEMS`. `units.js`: `UNIT_IDS`, `UNITS[id] = { id, faction, role, kind, empowered, model, rig }`. `structures.js`: `STRUCTURE_IDS`, `STRUCTURES[id] = { id, kind, tier, backdoor, models: { emberhold, veilwood } }`. `economy.js`: `ECONOMY` (gold, bounties, XP table, respawn, wave plan).
- `scale.js` (G2a): `DISPLAY_HEIGHT[recipeId]` in tiles, `displayHeight(id)`.
- `places.js` (G1): `PLACE_IDS`, `PLACES = [{ id, name, region, faction, signatureMood, lights }]`; `moods.js`: `MOODS[placeId][mood]` partial moods over `MOOD_TABLE`; `weather.js`: `WEATHER`, `LIFE`, `pickWeather(cycleIndex, rng)`; `palettes.js`: `PALETTES[placeId] = { colors, merged }`; `map/ardenmere.json`: the level (the stub is the engine sample level with a `stub` field).

**Model recipes (G1, G2a, G2b, G2c).** `content/models/<group>/index.js` for `heroes`, `units`, `structures`, `props` exports `IDS` (ids GI expects) and `RECIPES[id]` (the recipe objects of section 4.1, one file each, imported by the index). GI builds each recipe with `buildRecipe` at load and draws a primitive stand-in for any id not in `RECIPES`. Model id for a unit: `HEROES[id].model`, `UNITS[id].model`, or `STRUCTURES[id].models[faction]`; team colors come from the recipe's `variants.team`.

**Rules (G3).** `rules/index.js`: `createRules(ctx, content, { size, seed }) -> { setup(), spawnHero(heroId, team) -> id, step(), onBuy(id, itemId), onSell(id, slot), holdFast(team) -> { ok, reason }, winner() -> -1|0|1, state() -> { time, cycle, score, gold, boss, banners } }`. GI calls `setup()` after `createSimContext`, `step()` after each `stepSim`. Rules emit match events on `ctx.events`. `rules/hooks.js`: `installHooks(ctx)`, `HOOK_NAMES`.

**Bots (G4).** `bots/index.js`: `DIFFICULTIES`, `createBots(ctx, content, { difficulty, skip }) -> { think(tick) -> commands[] }`. `skip` lists ids the bots leave alone (the player). Commands are the engine/sim command objects; GI queues them with `queueCommand`.

**Match view model (GI).** Each frame GI builds one plain object `m` for the HUD: `{ time, cycle, mood, nextMoodIn, score, player: { id, hero, team, level, xp, xpNext, hp, hpMax, mana, manaMax, gold, alive, respawnIn, abilities: [{ id, key, rank, maxRank, cd, cdMax, mana, ready, canLevel }], items: [{ id, charges, cd, cdMax }], trait }, allies: [...], enemies: [...] (same hero fields plus seen), minimap: { units, structures, pings, boss, explored }, shop: { open, near, items }, scoreboard }`.

**UI (G5).** `ui/index.js` re-exports: `drawHud(ui, layout, m)`, `drawMinimap(ui, rect, m) -> { look: [x, z] } | null`, `drawShop(ui, layout, m) -> { buy } | { sell } | { close } | null`, `drawScoreboard(ui, layout, m)`, `createBanners()` and `createFeed()` (each `{ push, draw(ui, layout, dt) }`), `touchLayoutFor(layout)` (for `createTouchControls`), and `SCREENS[id]` for `title side pick loading pause settings howto result`. A screen is `{ id, draw(ui, layout, s) -> action | null }` with `s = { app, params, t }`. Actions: `{ go, params }`, `{ back: true }`, `{ start: { side, hero, difficulty, size } }`, `{ resume: true }`, `{ quit: true }`, `{ setting: { key, value } }`. GI runs the state machine and does what the action says.

**Effects (G6).** `fx/index.js`: `FX` (all effect data, section 4.6), `createFx({ rng, particles, reducedMotion }) -> { play(id, at) -> handle, onSimEvent(e), onAnimEvent(e), update(dt, sink), weather(id), clear() }`, `createWeather`, `createLife`. `particles` is the view's `createParticles`; `sink = { lights: [], decals: [], shake(px, s) }`, which GI passes to the renderer. Sim events are the `engine/sim/evpool.js` records (`cast`, `castStart`, `projectile`, `projectileHit`, `damaged`, `killed`, `zone`, `light`, ...) plus rule events; anim events are the view's `animEvents` records `{ tick, id, name, clip, t }`. Payloads are valid during the call only.

**Audio (G7).** `audio/index.js`: `PATCHES`, `SONGS` (`{ instruments, songs, stings }` for `createMusic`), `BEDS` (for `createAmbience`), `createGameAudio(audio) -> { load(), onSimEvent(e), onAnimEvent(e), ui(id), setMood(name), setPlace(placeId), setFight(on), setScreen(id), stop() }`. `audio/events.js`: `SIM_SOUNDS`, `ANIM_SOUNDS`, `soundFor(event)`. Sound starts on the first gesture (engine/audio).

---

## 9. Dev server and paths

- Site server (repo standard): `python3 -m http.server 8765 --bind 0.0.0.0 --directory public` gives `/hollow-crown/`.
- Dev server with references: `node games/hollow-crown/tools/serve.mjs` gives `/hollow-crown/` and `/_refs/` (locked and motion references), port 8770. Tools use it.
- Game route `/hollow-crown/`. Tools route `/hollow-crown/tools/`.

---

## 10. Known conflicts, decided here

| Conflict | Decision |
| --- | --- |
| Map 192 (engine research) vs 128 (BIBLE) | 128 x 128 tiles (BIBLE). Nav grid 256 x 256, hash 32 x 32, fog 256 x 256. |
| Armor formula 100/(100+a) (research) vs 15/(15+a) (BIBLE) | BIBLE. |
| Pose tables with two rest modes | The loader supports both (`restPose: 'bind'` in heroes-1). No file conversion. |
| Hero 1.3x "true scale" (LOCKED) vs 20 to 24 px tall | Screen sizes win; display heights in section 0.2. |
| 48 colors per scene vs shared ramps + faction keys + place palette (over 48) | Per-place palettes trimmed to 48 by `palette/build.mjs`; the tool lists merges for the art critic. |
| BIBLE 17: touch and gamepad "later" vs this round's task | Touch and gamepad are in scope (repo layouts 390x844 and 844x390). They come after desktop works. |
| References live outside `public/` | Served by the dev server only; never copied to `public/`. |
