# Hairline engine API (the contract)

Every builder follows this file. If you need a change, write it in your report. Do not edit another owner's folder.

Plain ES modules. WebGL2. No libraries. No build step. No external assets. Comments in ASD-STE100 style: short, plain.
Render target: 480x270. One unit = one render pixel. Palettes: `core/config.js` (ids SHARED, HUB, B1, B2, B3).

## 0. Ownership and layout

```
public/hairline/engine/
  API.md                 architect (this file)
  core/                  architect: loop, input, rng, events, config, index   [done]
  render/                renderer builder: GL context, targets, G-buffer, shape batcher, post, blit
  light/                 lighting builder: light pass, shadows, SDF, AO, bloom, quality ladder
  phys/                  physics builder: controllers, tile world, particles, springs/verlet
  anim/                  animation builder: rig loader, pose, IK, chains, clips
  views/                 integrator: side.js, plan.js, solid.js, transitions
  content/               integrator: rigs, rooms, enemies, codex data, boss
games/hairline/tools/    tools builder: asset viewer, compare, clip viewer, room editor, validators, bot
qa/hairline/             each builder: *.test.mjs (node, no libraries), *.e2e.mjs (Playwright)
```

Rules:
- A module imports only from `core/` and from the interface it needs, by path. No cycles. `core/` imports nothing else.
- Each folder has an `index.js` that exports the functions below with these exact names.
- Pure math and data code (phys, anim, light CPU parts, rooms) MUST run in node with no DOM. Only `render/` and `light/` GPU code needs WebGL.
- No hidden globals. Pass `core` (from `createCore`) and the renderer by argument.

## 1. Core (`core/index.js`, done)

```js
createCore({ seed, keymap, loop:{now,raf,caf}, step(dt,tick,core), render(alpha,frameDt,core) })
  -> { config, palettes, paletteFor(id), events, input, rng, loop }
CONFIG: { width:480, height:270, hz:60, dt:1/60, maxCatchUp:5, tile:{side:16,plan:8}, inputBuffer:6,
          maxShadowLights:8, maxLights:16, maxParticles:2048, quality:['low','medium','high'] }
createLoop({step,render,hz,now,raf,caf,maxCatchUp}) -> { tick(ms), stepFixed(n), start(), stop(), running, ticks, alpha }
createInput(keymap?) -> { attach(el), setKey(code,down), setAction(a,down), setPad(fn), poll(),
   down(a), pressed(a), released(a), buffered(a,n=6), consume(a), axis(neg,pos), snapshot() }
   actions: left right up down jump attack roll skill1 skill2 interact pause hud
createRng(seedNumberOrString) -> { seed, next(), float(), range(lo,hi), int(lo,hi), chance(p), pick(a), shuffle(a), fork() }
mulberry32(seed) -> () => float in [0,1). hashSeed(str) -> uint32.
createEvents() -> { on(name,fn)->off, off, once, emit(name,data), clear }
paletteFor(id) -> hex[]  (SHARED first, then the biome). hexToRgb(hex) -> [r,g,b]. isInPalette(id,hex).
```
Order inside one sim step: `input.poll()`, then the view `update(dt)`, then event `tick`. Input is read once per tick.
Events used by all: `tick`, `hit`, `kill`, `room:enter`, `view:change`, `codex:unlock`, `quality`.

## 2. Renderer (`render/index.js`, owner: renderer builder)

```js
createRenderer(canvas, opts) -> Renderer
  opts: { width=480, height=270, test=false, quality:'low'|'medium'|'high', palette:'B1'|'B2'|'B3'|'HUB' }
Renderer {
  gl,                         // WebGL2RenderingContext
  size: {w,h},                // always the native size
  begin(frame),               // frame = { camera:{x,y,zoom,view}, time, dt, palette, ambient:[r,g,b], clear }
  drawShape(batch),           // batch = ShapeRecord[] (below). May be called many times between begin and end.
  setRoomSDF(sdf),            // see section 3
  end(),                      // runs light pass, post, then blit with integer scale and nearest filter
  setPalette(id),             // swaps palette LUT and ramps
  readPixels(x,y,w,h) -> Uint8Array,   // after end(); for tests and compare
  resize(cssW,cssH),          // chooses the largest integer scale, letterbox bars
  stats() -> { drawCalls, shapes, passMs:{gbuffer,light,bloom,post,blit}, quality },
  setQuality(q),
  on(name,fn),                // 'contextlost' and 'contextrestored'. Renderer rebuilds its resources itself.
  dispose()
}
```

### 2.1 G-buffer layout (MRT, all RGBA8, 480x270, NEAREST)

| Target | Channels | Meaning |
|---|---|---|
| A0 albedo | R = palette ROW (0..63), G = ramp step base (0..255), B = material id, A = coverage (255 drawn) | Colour is NOT stored. A row indexes the palette LUT (64 rows by 8 steps). |
| A1 normal+height | RG = normal.xy mapped (n*0.5+0.5)*255, B = height 0..255, A = normal.z sign/flag | z is rebuilt: sqrt(1-x^2-y^2). Height is in px*4 (0..63 px). |
| A2 emissive | RGB = emissive colour from the biome palette, A = glow strength 0..255 | Feeds bloom and adds light to neighbours. |
| depth | DEPTH24 | Written from `z` (side, plan) or real depth (solid). Outline pass reads depth jumps. |

The light pass reads A0..A2 and the light list, picks `ramp[step]` from the lit value, applies Bayer 4x4 dither in low-res pixel coordinates (world-space in solid view), then quantizes to the palette. No blending after quantize.

### 2.2 Shape DSL record

```js
ShapeRecord = {
  type: 'capsule' | 'rbox' | 'ring' | 'circle' | 'poly',
  x, y,            // centre in world px (float; snapped at draw time)
  w, h,            // size in px. capsule: w = length, h = thickness. circle: w = diameter. ring: w = outer diameter, h = thickness.
  r,               // corner radius (rbox). Ignored by others.
  rot,             // radians, about (x,y). Quantized by the renderer. poly ignores rot (pre-rotated points).
  pts,             // poly only: [x0,y0,x1,y1,...] relative to (x,y), at most 8 points
  palette,         // palette ROW index (0..63) or hex string (renderer resolves to the nearest row; throws in test mode if not in palette)
  ramp,            // array of 3..6 palette slots/hexes dark to light, or a ramp id registered by setPalette
  normalMode,      // 'sdf' (pillow bevel, px = bevel) | 'edge' (flat face, 1 to 2 px strip lit top-left) | 'flat'
  bevel,           // px, default 2
  emissive,        // null or { color, k:0..1 }
  z,               // draw order and depth. Larger is nearer. Integer.
  mask,            // 'none' | 'outline' (gets 1 px outline) | 'noshadow' | 'occluder' (also written to the dynamic occluder map)
  flip,            // optional {x:bool,y:bool}
}
```
`drawShape` takes an array so one call can batch hundreds of shapes (instanced quads, SDF in the fragment shader). Shape order inside a batch does not matter: `z` decides.
Hero and enemy bodies come from the rig (section 6). Rooms draw tiles as `rbox` records or a baked tile layer.

## 3. Lighting (`light/index.js`, owner: lighting builder)

Called by the renderer in `end()`. Views fill the list. The format is fixed.

```js
Light = { x, y, z,           // world px. z is height above the floor (plan view, solid) or 0 for side view lamps
          color: '#rrggbb' | [r,g,b], radius, intensity, shadow: boolean,
          kind: 'point' | 'spot' | 'cone', dir?: radians, cone?: radians,   // spot and cone. Cone lights: see "Round 4: render and light"
          flicker?: {amp, hz}, id?: string }
Occluder = { type:'rect'|'circle'|'poly', x, y, w, h, r, pts, height? }   // height used in plan view for shadow length

createLighting(renderer, opts) -> {
  setLights(lights[]),            // at most 16. First 8 with shadow:true cast shadows; the rest are unshadowed. Plus 4 cone lights (round 4).
  setKeyLight(key | null),        // round 4: a directional light with short hard shadows (plan view). Views pass it as frame.key.
  setTone({knee}), setGlow({gain, band, steps, radius, rings}), setDither({band, spread, px}),   // round 3 and 4
  setOccluders(occluders[]),      // dynamic blockers (hero, enemies)
  setRoomSDF(sdf),                // sdf = { w, h, scale, data: Float32Array } distance in px to the nearest solid, per tile cell
  setAmbient(r,g,b, floor=0.12),  // floor of 12 percent of albedo. Never lower.
  setRim({color, strength=0.6}),
  setView('side'|'plan'|'solid'),
  quality: 'low'|'medium'|'high', setQuality(q),
  pass(inputs) -> void             // renderer calls it with the G-buffer textures
}
buildRoomSDF(tiles, w, h, tileSize) -> sdf     // CPU exact distance transform. Pure. Runs in node.
```
Steps: low = 8 shadow steps, no AO. medium = 16 steps, 4 AO taps. high = 24 steps, 6 AO taps, soft penumbra. Auto-drop rule: 30-frame average over 12 ms for 2 s drops one level, emits `quality`.

## 4. Views (`views/`, owner: integrator)

```js
ViewModule = {
  id: 'side' | 'plan' | 'solid',
  init(ctx),            // ctx = { core, renderer, lighting, rigs, save, room }  Called once.
  enter(from, data),    // called on switch. from = previous view id or null
  exit(),
  update(dt),           // one fixed sim step (1/60). No rendering here.
  draw(r, alpha),       // r = renderer. Calls r.begin, r.drawShape, r.end. alpha = interpolation 0..1
  camera: { x, y, zoom, view, shake:{x,y}, target },   // x,y are floats; the renderer snaps to whole px
  world,                // see section 5: tile world + entities for this view
  state() -> plain object (for __hl.state)
}
```
Camera rules: look-ahead, vertical bias, clamp to room, shake in whole px, shake option off. Camera snaps to the pixel grid; the sub-pixel part goes to the blit offset.

## 5. Physics (`phys/index.js`, owner: physics builder)

Fixed 60 Hz. Positions are integer px plus a float remainder. Same input and same seed gives the same result (determinism test).

### 5.1 Room format `hairline.room/1`

```json
{ "schema": "hairline.room/1", "id": "b1_r03", "view": "side|plan|solid", "biome": "B1",
  "size": [30, 17], "tileSize": 16,
  "tiles": ["string of rows, one char per tile"],
  "legend": { ".": "empty", "#": "solid", "=": "oneway", "/": "slope_r", "\\": "slope_l", "^": "hazard", "~": "liquid" },
  "entities": [ { "type": "spawn|enemy|pickup|port|checkpoint|prop", "id": "", "x": 0, "y": 0, "args": {} } ],
  "lights": [ Light ],
  "doors": [ { "id": "d1", "edge": "left|right|top|bottom", "at": 5, "to": "b1_r04:d0", "requires": null } ],
  "variants": [ { "slot": "v1", "options": [ { "tiles_patch": [] } ] } ],
  "graph": { "enter": ["d0"], "exit": ["d1"], "links": [ ["d0","d1","walk"] ] } }
```
`x,y` in entities are tile units. Tile (0,0) is the top-left. World y grows DOWN in the room and in all physics code; rigs (RIG.md) use y up and are flipped at the view edge.
Plan view `size` uses 8 px tiles and has no gravity. Solid view uses `size:[w,h,d]` and a layer list; its format is set by the integrator and must keep `schema`, `id`, `doors`, `graph`.

### 5.2 Functions

```js
parseRoom(json) -> Room        // validates, returns { tiles:Uint8Array, w, h, tileSize, ... }. Throws on error with the door id.
createTileWorld(room) -> { solidAt(tx,ty), tileAt(tx,ty), rectHits(x,y,w,h), sweep(box, dx, dy) -> {x,y,hitX,hitY,ground,slope} }
createSideController(opts) -> Controller
createPlanController(opts) -> Controller
Controller = {
  state: { x, y, vx, vy, facing:1|-1, ground:boolean, coyote, jumpBuf, rolling, rollT, iframes:boolean,
           hopsLeft, squash:{x,y}, dropT, hp },
  step(input, world, dt),         // one tick; input is the core input object
  spawn(x,y),
  events                           // emits 'jump','land','roll','hop','wall'
}
```
Side numbers (from engine-physics spec): run 135 px/s, held jump up to 48 px, cut on release, coyote 6 frames, buffer 6, one air hop, roll 24 frames with i-frames on ticks 3 to 15, hitbox 12x18. Plan: 8 directions at 90 px/s, normalized diagonals, wall slide, roll 48 px in 18 frames, circle r 4.
Also exported: `createParticles(max=2048) -> { emit(opts), step(dt), draw(batchOut) }`, `createSpring({k,zeta})`, `createVerletChain({n,stick,iters,damp,gravity})`, `hitStop`, `trauma` (shake).

## 6. Rigs and animation (`anim/index.js`, owner: animation builder)

Rig JSON is `hairline.rig/1` exactly as in `games/hairline/docs/RIG.md` section 3 (bones, parts, chains, boxes, clips). Axes: side y up, top +x forward, 3d y up. Draw order: `z`.

```js
loadRig(json) -> Rig              // runs the section 7 checks of RIG.md 1 to 7 and 9; throws with the check number
Rig = { id, view, bones, parts, clips:Map, params, hurtBoxes(pose), hitBoxes(pose) }
createAnimator(rig, opts) -> {
  play(clipId, {speed=1, blend=0.1, restart=false}),   // blend time in seconds
  setParam(id, v), setFacing(f),                        // f: 1 or -1 (side) or 0..7 (top facings)
  update(dt),                                           // advances clocks, chains, springs. Fires events.
  pose() -> Pose,                                       // Pose = { bones: {id:{x,y,rot}}, params:{} } world space, floats
  poseAt(clipId, t) -> Pose,                            // pure; t in seconds; used by tools and tests
  ik: { foot(boneId, targetX, targetY) },               // two-bone IK
  toShapes(pose, origin:{x,y}, opts) -> ShapeRecord[],  // parts in z order, flipped, ready for drawShape
  on('event', fn)                                       // clip events: { clip, f, e }  e.g. 'hit_open','hit_close','step_l'
}
```
Event frames are clip frames at the clip `fps` (RIG.md section 2). Actions run at 30 fps (1 frame = 2 ticks).
Pure math must run in node.

## 7. Test mode (`?test`)

When the URL has `?test`, the game does not use `requestAnimationFrame` for the sim. It exposes:
```js
window.__hl = {
  ready: Promise<void>,             // resolves when the first room is loaded
  step(n=1, inputs?),               // n fixed sim steps. inputs = { left:true, jump:true, ... } held for the whole call. No render.
  frame(),                          // render one frame at alpha 0, return { w:480, h:270, hash:uint32, stats }
  pixels(x,y,w,h) -> Uint8Array,    // read RGBA from the last frame
  state(),                          // plain JSON: { view, room, tick, hero:{x,y,vx,vy,hp,ground,rolling}, camera, lights:n, particles:n, entities:[...], seed }
  goto(view, roomId, spawn?),       // jump to a room
  setSeed(n), setQuality(q), setPalette(id),
  core, renderer                    // for tools
}
```
Same seed and same input script gives the same `state()` and the same frame `hash`. Playwright runs Chromium with `--disable-gpu` or SwiftShader (about 1 fps), so scripts use `step` and `frame`, never wall time.

## 8. Tools (`games/hairline/tools/`, owner: tools builder)

```
games/hairline/tools/
  viewer/index.html, viewer.js       asset viewer: loads a rig, shows side/top/3d, movable light
  compare/compare.mjs + compare.html side by side, overlay 50 percent, diff, prints silhouette IoU
  clips/clips.html, clip-check.mjs   play, step, onion skin, curves, loop error (RIG.md check 7)
  rooms/editor.html, validate-room.mjs   paint, place, validate hairline.room/1 (names the door id)
  level/validate-level.mjs           reachability fixed point, orphan rooms, softlock, golden seed
  hud/perf-hud.js                    frame time, per-pass ms, draw calls, lights, particles (key: hud)
  bot/bot.mjs                        rule bot, 20 seeds report
  mockups.mjs                        (exists) palette-checked F1 stand-ins
qa/hairline/
  core.test.mjs                      (done)
  <area>.test.mjs, <area>.e2e.mjs    each builder adds its own
```
Node tests: `node qa/hairline/<name>.test.mjs`. Browser: `NODE_PATH=qa/browser/node_modules node qa/hairline/<name>.e2e.mjs`, server `python3 -m http.server 8765 --directory public`, URL `http://127.0.0.1:8765/hairline/?test`.

## 9. Hard rules (from ART_DIRECTION.md)

Nearest filter only. No MSAA. Integer scale. No bitmap sprite sheets for characters. No blend after quantize. Colours only from the biome palette plus SHARED. Ambient never below 12 percent. Shake in whole px and can be off. One render pixel is one render pixel in all views.

## Decisions by render

Files: `render/index.js` (createRenderer), `target.js`, `palette.js`, `shapes.js`, `shaders.js`, `selftest.html`. Tests: `qa/hairline/render.test.mjs` (node), `render.e2e.mjs` (Playwright, Chrome with SwiftShader).

- **Ready.** `renderer.ready` is a Promise. It resolves after the shaders compile and one warm-up frame ran. `renderer.warmUp()` can be called again. Await `ready` before the first `?test` frame.
- **Lights and ambient in `begin`.** `frame.lights` (Light[]), `frame.occluders` and `frame.ambient` are read by `begin(frame)`. The renderer passes them to the light pass. The renderer has no `setLights`. A lighting module is set with `createRenderer(canvas,{lighting})` or `renderer.setLighting(l)`. The renderer calls `l.setView(view)` and `l.pass(inputs)`. `inputs = { renderer, gl, width, height, a0, a1, a2, depth, target (FBO), targetTexture, camera:{x,y,zoom}, lights, occluders, ambient, view, time, quality, roomSDF }`. The pass MUST write light into `target`: RGB = light colour / 2 (RGBA8, so the range is 0 to 2), A = 1, and 0 where A0 coverage is 0. The renderer then does outline, ramp step, dither and palette snap. With no lighting module, a built-in pass is used: ambient (floor 12 percent), up to 16 point lights with N.L and a squared falloff, no shadows, a rim for outlined shapes, and a cheap emissive glow from A2.
- **Light height.** Lights with `z` 0 or missing use height 18 px in the built-in pass. Pixel height comes from A1.B (px * 4).
- **Palette rows.** A row is one 8-step ramp. `palette` (row number or hex) and `ramp` (3 to 6 hex, or a name) resolve to a row. A ramp of n colours is resampled to 8 steps by picking, never by blending. Row 0 is a flat row of the darkest palette colour. At most 64 rows. The renderer registers these names per palette: `shell visor antenna` (shared) and `bg warm cool metal` (every palette), plus `copper cyan steel teal` (B1), `slate gold violet` (B2), `fin mint` (B3), `hub`. `renderer.ramps` has `registerRamp(name, hex[])`, `rowFor(hex[])`, `rampNames()`. A hex with no ramp makes a flat row. In `test:true` a hex outside the palette throws. Otherwise it snaps to the nearest palette colour.
- **First ramp colour is the outline colour.** The outline pixel takes `ramp[0]` of the nearer shape. The hero ramp starts with `#1a1220`.
- **Light to step.** `idx = clamp(floor((lum + (step-128)/255) * 7 + bayer))`. `step` is a new optional ShapeRecord field (0..255, default 128): a brightness bias. Coloured light tints the ramp colour and the result is snapped to the nearest palette colour (so only palette colours appear). White light picks the exact ramp colour.
- **Extra optional ShapeRecord fields.** `height` (px, plan and solid shading), `material` (0..255, goes to A0.B), `step` (above). `mask` may be an array, e.g. `['outline','occluder']`. Flags are stored in A1.A: bit 0 outline, bit 1 noshadow, bit 2 occluder. A lighting module reads them there.
- **Outline.** A pixel gets the outline colour when a 4-neighbour has the outline flag and is at least 1 z unit nearer. It is drawn on the farther pixel, so it grows outside the silhouette. Equal z gives no line. A convex normal jump at equal depth lifts the light by 0.25 on the lit side (1 px highlight).
- **Depth.** Window depth = 0.5 - z/4096 (z clamped to +-2000). Larger z is nearer. Same z: the later shape wins.
- **Pixel rules.** Centres snap to the pixel grid by size parity (odd size on a pixel centre, even on a corner). Rotation snaps to 15 degrees. Rotation is clockwise on screen (y down). Normals use y down. `camera.zoom` is rounded to a whole number and scales all shapes about the screen centre.
- **Dither.** Bayer 4x4 in low-res pixel coordinates. Screen space for `side` and `plan`. In `solid` the world pixel (pixel + floor(camera)) is used, so the pattern sticks to the world.
- **Camera carry.** The camera is split into a whole part (draw) and a fraction. The fraction shifts the blit by `round(frac*scale)` device px (nearest, the edge texel repeats). It is off when `test:true` or `subpixelCarry:false`, and when zoom is not 1. With it off, the picture moves in whole low-res px only.
- **Sizes.** `resize(cssW, cssH, dpr?)` sets the canvas backing size and picks the largest whole scale (never below 1). Bars use `#0b0d14`. A window narrower than 480 css px (a phone in portrait) crops at 1x. The integrator should lay the canvas out for that case. In test mode with no `resize`, the canvas is 480x270 and the scale is 1.
- **Reading pixels.** `readPixels(x,y,w,h)` reads the last finished low-res frame (before the blit and bars), origin top-left, rows top-down, RGBA. `frameHash()` is FNV-1a of that frame. `__hl.frame()` should use it.
- **Transition.** `renderer.transition.capture()` copies the last frame. `.set({t, zoomSnap, zoomLive, flash, flashColor})` turns the pass on: `t` 0 shows the snapshot, 1 the live frame, between them a Bayer dissolve. Zoom values are whole numbers about the centre (nearest). `flash` 0..1 mixes toward `flashColor` and snaps to the palette. `.clear()` turns it off. The view change (swap of views, the card, the carrier print scene) is the integrator's job.
- **Bloom.** There is no separate bloom pass in render. A glow from emissive neighbours is in the built-in light pass. The lighting builder owns real bloom. `stats().passMs.bloom` is 0 until then. Pass times are CPU submit times, not GPU times.
- **Context loss.** On `webglcontextlost` the renderer sets `lost=true`, ignores `begin/drawShape/end`, and emits `contextlost`. On restore it rebuilds all GL objects from its JS state, warms up, clears `lost`, emits `contextrestored`. The lighting module must rebuild its own GL objects on `contextrestored`.
- **Selftest.** `selftest.html?test&palette=B1|B2|B3|HUB&fit&quality=low|medium|high&view=side|plan|solid`. Without `?test` it animates. `window.__selftest = { renderer, draw(t, cam), ready }`.

## Decisions by light

Owner: lighting builder. Code in `light/`. Tests: `qa/hairline/light.edt.test.mjs`, `light.math.test.mjs` (node), `light.e2e.mjs` (browser). Self-test page: `light/selftest.html`.

Where API.md was open, these rules hold. The renderer builder MUST follow them.

1. **Row order.** In every target (A0, A1, A2, depth, light output, occluder map), texel row `y` is world `y` (y down, image order). The final blit flips once. `readPixels` then returns rows top first.
2. **A0 ramp step.** Base step is `G >> 5` (0..7). Write `step * 32` or `step * 36`; both read the same. Row is `R` (0..63).
3. **A1 normal.** `RG` is the normal xy in world axes (y down in side and plan). `A` >= 64 means z is positive, else negative. In `solid`, `RG` is the WORLD normal x and y (y up), and z is rebuilt with the sign in `A`. Height `B` is px * 4.
4. **Ramps.** The light module owns the ramp texture (8 steps by 64 rows). The renderer calls `lighting.setPalette(idOrHexArray, rampRows, grade?)` or `lighting.setRamps(rows)`. A row is 1 to 8 hex colours, dark to light. A short row is stretched by nearest pick, so no new colour appears. The renderer does not need its own ramp texture for the light pass.
5. **Pass inputs.** `pass({ a0, a1, a2, depth?, target?, width?, height?, origin:{x,y}, time, bg, solid? })`. `a0..a2` are WebGLTextures. `target` is an FBO of 480x270 RGBA8 (null means the canvas). `origin` is the world position of the top-left render pixel, already snapped. `bg` is the clear colour for pixels with coverage 0. The output holds palette colours only. Blit it with nearest.
6. **Quantize order.** The pass does: ramp pick by lit value with Bayer 4x4 dither (screen pixels; world pixels in solid), colour tint from the lights, 12 percent albedo floor, rim, emissive, then bloom added, then ONE dithered palette LUT lookup. Nothing blends after the lookup.
7. **Bloom.** (Replaced in round 4 by the halo field. See "Round 4: render and light".) Emissive (`A2.rgb * A2.a`) was extracted at 240x135, then a dual filter (Bjorge, ARM, SIGGRAPH 2015) goes down 2 or 3 levels (Low 2, Medium and High 3) and back up. The halo is added before quantize, so it is chunky and in palette. The output size stays 480x270. `lighting.setBloom(k)` scales it (0 turns it off).
8. **Side lamps.** A side view lamp has `z = 0`. The shader lifts it by `0.3 * radius` so flat faces (normal z) are lit. Plan and solid use `z` as given.
9. **Room SDF.** `buildRoomSDF(tiles, w, h, tileSize, {scale=2, wallHeight})` returns `{ w, h, scale, data, wallHeight }`. `w` and `h` are CELLS (the cell is `scale` px; 480x272 px gives 240x136 cells). Signed: positive in air, negative in solid. Room origin is world (0,0). `tiles` is an array of strings (`#` is solid) or a `Uint8Array` (truthy is solid). `wallHeight` (px) is used in plan view only: a wall blocks a ray only if it is taller than the ray at that point. Side view walls are always tall. The data is uploaded as R16F with bilinear filter.
10. **Start inside a wall.** A pixel inside a wall tile sees through its own wall. Rays start 3 px out along the normal.
11. **Dynamic occluders.** `setOccluders(list)` draws the list into an internal 480x270 map (R = covered, G = height * 4). The renderer does not need to write an occluder map. Rect `x,y` is the CENTRE (same as ShapeRecord). A pixel on an occluder is not shadowed by occluders (no self shadow). Hits are hard edged. Plan view: an occluder shadows a pixel only if its `height` is above the ray height there (default 63.75, tall).
12. **Shadow steps.** SDF march: Low 8, Medium 16, High 24 steps. Soft penumbra on High only (min of k*d/t, Quilez). The step is the SDF distance but never less than what reaches the light in the steps left.
13. **AO.** Low none, Medium 4 taps, High 6 taps, from the room SDF. It scales ambient fully and direct light by 35 percent. It sees walls only, not dynamic occluders.
14. **Solid view.** `pass({ solid: { invViewProj, viewProj, lightViewProj, shadowMap, shadowBias, shadowSize } })`, matrices column major (Float32Array 16). `depth` is the scene depth buffer as a texture the shader can read with `texelFetch` (any single channel format, value in 0..1). `shadowMap` holds depth in 0..1 from the first shadowed light (the one in slot 0). Every shadowed light also gets a 6 step screen space contact shadow. Lights in solid use world coords with y up. Spot lights use `dir` as an angle in the x-z plane.
15. **Light order.** `setLights` keeps at most 16. Shadowed lights go to the first slots (at most 8). The rest are unshadowed. Order inside each group is kept.
16. **Quality.** `lighting.setQuality(q)` is the player choice and pins the level (no auto drop). `lighting.setAuto(true)` lets the ladder drop again. The default is auto on. The renderer calls `lighting.frame(frameMs, dtSec)` once per frame. A drop emits `quality` on `opts.events` with `{ level, from, reason:'auto'|'user' }`. The ladder only drops (never rises by itself). Settings: `QUALITY` in `light/quality.js`.
17. **Context loss.** After `contextrestored` the renderer calls `lighting.rebuild()`; CPU state (lights, SDF, ramps, palette) is kept.
18. **Ambient.** `setAmbient(r,g,b,floor)` clamps `floor` to 0.12 or more. The floor guard is per channel: output >= 12 percent of the base albedo colour.
19. **Perf figures.** `lighting.stats()` gives `{ passMs:{light}, quality, lights, shadowLights }`. `passMs` is CPU time of the call, not GPU time. GPU timing (EXT_disjoint_timer_query_webgl2) is left to the renderer, which owns the HUD.

## Decisions by phys

Files: `phys/world.js` (parseRoom, tile world), `side.js`, `plan.js`, `solid.js`, `particles.js`, `fx.js` (spring, Verlet, hit stop, trauma), `util.js`, `index.js`. Test: `qa/hairline/phys.test.mjs` (node, 29 tests).

- **Positions.** Side controller: `state.x,y` are whole px, the feet (centre x, bottom y). The hitbox is x-6..x+6, y-18..y. The float remainder is kept inside `ctrl.box` (`remX,remY`). `state.px,py` are the last tick, for draw: `renderPos(px,py,x,y,alpha)` rounds to whole px. Plan and solid controllers use float positions (`x,y` and `x,y,z`), centre of the circle or box.
- **Input.** Controllers keep their own 6 frame jump buffer (`state.jumpBuf`, from `input.pressed('jump')`) and call `input.consume` when a press is used. Roll uses `input.buffered('roll')`. Jump height is set by `input.down('jump')`.
- **Jump numbers.** Jump speed is 185 px/s (not 180) and the air hop 148 px/s (80 percent). With integer px and apex hang, 180 gave 47 px. 185 gives a held rise of 49 px, so a 48 px ledge is reached. A tap gives 14 px. A 64 px ledge needs the hop.
- **Coyote.** 6 airborne ticks after the tick that left the ground. A press on tick 7 fails.
- **Buffer and hop.** A press in the air makes the air hop at once, unless the floor is within `min(24, vy*0.1+7)` px below while falling. Then it is held in the buffer for the landing (a press 5 frames before landing jumps on landing). The landing jump fires on the same tick as the landing.
- **Roll (side).** 24 ticks. `rollT` runs 1..24, counted after the step. `iframes` is true for `rollT` 3..15 (13 ticks). Speed 200 px/s for ticks 1..16, then falls to 60. Cooldown 9. A roll needs the ground. `ctrl.hurt(n)` returns false during i-frames; after a hit it gives 30 frames of i-frames. The hit logic is the integrator's; call `hurt`.
- **Slopes.** 45 degree tiles `/` (slope_r, rises to the right) and `\`. A box rests on its HIGHEST foot column, so it never sinks into the solid tiles under a slope. The hero does not hover visibly by more than 6 px on a slope: the art can offset by the slope. No gravity slide on slopes. Step-down stick is 2 px per pixel moved.
- **One way.** Blocks only a downward move whose new feet row is the top row of a one way tile. `down` plus `jump` on a platform that is the only support sets `dropT` 12 ticks. No up-assist at platform edges (not needed so far).
- **Corner help.** 6 px sideways around a ceiling corner while rising. 4 px up over a floor lip while rising.
- **Cling.** `ctrl.abilities.cling` is false by default; the integrator sets it when the ability is found. Slide cap 30 px/s. Jump while clinging is a wall kick: `vx` 150 away from the wall, horizontal control locked 8 ticks, event `wall`. `state.cling` is -1, 0, 1.
- **Outside the room.** The tile world treats left and right as solid, top and bottom as empty. Change with `createTileWorld(room, {outside:{left:'empty',...}})` for door edges.
- **Hazard.** `state.hazard` is true when the box touches a `^` tile. Damage is the integrator's.
- **Plan.** Circle radius 4 (API) not the wall radius 5 of DEADCELLS: a radius 5 circle cannot pass a 1 tile (8 px) corridor. Level rule: corridors are 2 tiles or wider. `facing8` is 0..7 clockwise on screen from +x (y down). Roll: 18 ticks, shape (1-t^2), scaled to exactly 48 px (so peak is 240 px/s, not 190). i-frames `rollT` 3..14. Faces that touch another solid tile are skipped, so the circle does not catch on seams.
- **Solid.** World y grows down, so up is -y. `createSolidWorld(room)` takes `room.boxes = [{x,y,z,w,h,d,walk}]` (min corner and size, px). `ctrl.setYaw(rad)` sets the camera yaw; `step(input,world,dt)` runs two sub steps of 1/120 s. Collision is an exact axis sweep, so no speed tunnels. Normal `state.n` is one of the six axes. A wall you push into turns `n` only if its box has `walk:true`; the floor always does. Forward input maps to world up on a wall that faces the camera. Without ground for 12 sub steps the pull goes back to the floor. Events: `jump`, `land`, `roll`, `surface`. The solid room JSON format beyond `schema,id,doors,graph,boxes` is still the integrator's.
- **Particles.** `createParticles(max=2048, seed)`: `emit({n,x,y,vx,vy,angle,arc,speed,life,size,color,gravity,drag,shrink,collide,z,emissive})`, `step(dt, world?)`, `draw(out)` fills `out` with reused ShapeRecords (do not keep them across frames). The ring reuses the oldest emitted slot when full. 2048 live: about 0.07 ms for step plus draw in node.
- **Verlet.** `createVerletChain({n,stick,iters,damp,gravity,pinEnd})`. Defaults: 10 points, stick 3, 6 iterations, damp 0.985, gravity 540 (0.4 of body gravity). Call `setRoot` each tick, then `step(dt, world?, wind?)`. `setEnd(x,y)` pins the far end (a rope). Fixed `dt` only. Points leave a solid tile by the free side nearest their last safe position.
- **Hit stop and shake.** `createHitStop()`: `trigger('light'|'heavy'|'kill'|n)` (3, 6, 8 frames), `tick()` returns true while frozen. `createTrauma({enabled})`: `add('light'|'heavy'|'kill'|n)` (0.3, 0.5, 0.8), `offset()` gives whole px, max 4, `{0,0}` when `enabled` is false. Seeded, so replays match.

## Decisions by tools

Owner: tools builder. Code in `games/hairline/tools/`. Tests: `qa/hairline/tools.{mask,room,level,clips,bot}.test.mjs` (node), `tools.e2e.mjs` (Playwright). Use notes: `games/hairline/tools/README.md`.

- **Tool server.** The pages are outside `public/`. `node games/hairline/tools/serve.mjs [port]` (default 8766) maps `/engine/` and `/public/hairline/engine/` to the engine, `/tools/` to the tools, `/refs/` to `games/hairline/refs/`. Shared files in `tools/lib/` import the engine by relative path (`../../../../public/hairline/engine/...`), which works in node and in the browser.
- **Rig list.** The viewer reads `/engine/content/rigs/index.json` (a JSON array of rig ids) if it exists, and loads `/engine/content/rigs/<id>.json`. The content owner should add that file. Without it the viewer takes `?rig=URL` or a file picker.
- **Bad loops in tools.** The engine `loadRig` throws on the first bad loop (check 7). The viewer and the clip tool load a rig with `loop:false` on every clip (`lib/clipcheck.js loadLenient`) and then report each loop themselves. All other rig checks still stop the load.
- **Compare.** `compare.mjs` scores two silhouettes by IoU. The mask of a reference is "not the background" (the background is the most common border colour). The mask of a render with `--palette` is "a palette colour that is not the background". By default both masks are cropped to their bounding box and scaled to 128x128 (`--align bbox`), so scale and place do not count. `--align none` compares the pictures as they are. A scene picture is cut with `--crop-ref x,y,w,h`. The output is `side.png`, `overlay.png`, `diff.png`, `render.png`, `score.json`, and the last stdout line `IOU <n>`. `--rig` draws the rig bare (no backdrop) in `viewer/index.html?test&bare`. The 0.8 target of RIG.md check 8 is not applied by the tool; pass `--min 0.8` to make it a gate.
- **Level format `hairline.level/1`.** `{ schema, id, lot?, slot?, start:"room:door", goal:"roomId", abilities?:[ids held at the start], secrets?:[roomIds], rooms:[hairline.room/1] }`. The builder (content) should output this. Base abilities are `walk jump hop roll`. A graph link `[a, b, kind, opts?]` goes both ways. A kind that is not `walk jump hop roll drop fall door` names an ability (`cling`). `drop` and `fall` are one way. `opts` is `{requires, oneway}`. `a+b` joins kinds. A door `to` is `"room:door"`; `to:null` is a sealed or stub door. A door's `requires` (and the far door's) must be held to pass. A door with `oneway:true` cannot be used back.
- **Pickups.** A pickup entity gives abilities in `args.grants` (id or list). It sits at `args.at` (a door or entity id) if given, else at its own id if a link names it, else it is reachable from anywhere in its room.
- **Level checks and codes.** `orphan_room` (nothing leads to it even with every door open; secrets are exempt), `key_behind_lock` (names the room that holds the ability and the door that needs it), `ability_no_source`, `goal_unreachable`, `softlock` (a node from which the player cannot get back to the start or on to the goal, with the abilities held when it was first reached), `door_dangling`, `door_not_reciprocal`, `start_missing`, `goal_missing`. Warning `ability_few_gates` when an ability opens fewer than two gates (gates spec).
- **Golden seed.** The level builder module exports `build(lot, slot) -> level`. `validate-level.mjs --build mod.mjs --lot X --slot N` builds twice (the hashes must match) and checks that slot N+1 differs. `levelHash` is FNV-1a of the key-sorted JSON.
- **Room validator.** Collects all issues, severity `error` or `warn`, with the door or entity id and tile `x,y` for marks. A door may carry `x,y` tile coordinates; if it does, they must lie on its edge (`door_off_edge`). The editor writes `x,y` only when a door is placed away from the edge. Plan view warns on a 1 tile corridor (`plan_corridor`, phys decision). Entities of type spawn, enemy, pickup, port and checkpoint must not stand in a solid tile.
- **Perf HUD.** `createPerfHud({ renderer, core, getCounts })` returns `{ frame(ms), draw(), toggle(), lines(), stats() }`. Call `frame` once per rendered frame and `draw` after `renderer.end()`. It draws on its own 2D canvas over the page and never touches the G-buffer. It reads `renderer.stats()` (`passMs`, `drawCalls`, `shapes`, `quality`) and `getCounts()` (`lights`, `particles`). It toggles on the `hud` input action. The integrator wires it.
- **Bot and `__hl.state()`.** The bot reads `state().hero {x,y,vx,vy,hp,ground,rolling}`, `entities[{type,x,y,hp?,hostile?}]`, `room`, `view`, `tick`. It uses these optional fields when present: `doors[{id,x,y,locked}]`, `goal{x,y}`, `boss` (bool), `biome`. Coordinates are in px. Boss reached = `state.boss` or a room id with `boss` or `arena`. Biome = `state.biome`, else the room id prefix (`b1_`). Dead = `hero.hp <= 0`. The bot uses `setSeed`, `step(n, inputs)`, `state()`, and `goto` when `--start view:room` is given. It holds one input set for 6 ticks.

## Decisions by anim

Owner: animation builder. Code in `anim/`. Tests: `qa/hairline/anim.test.mjs` (node, 36 checks), `anim.e2e.mjs` (browser, draws all rigs through the renderer in strict palette mode). Self-test page: `anim/selftest.html?test&rig=hero_side&clip=run&t=0.5&zoom=4&palette=B1`.

Files: `rig.js` (loadRig), `checks.js` (RIG.md section 7), `fk.js` (bones, FK, two-bone IK apply, limits), `ik.js` (twoBone, fabrik), `clips.js` (compile, sample, events), `animator.js`, `shapes.js` (parts to ShapeRecord, lights, solid), `secondary.js` (spring, Verlet), `fx.js` (hit stop, trauma, squash, whip), `raster.js` (CPU raster for tests), `data/` (8 rigs and their clips). `index.js` also exports `loadBuiltinRig(id)`, `loadAllRigs()`, `getRigData(id)`, `RIG_IDS`, `HERO_RIGS`, `ENEMY_RIGS`, `BOSS_RIGS`.

**Rig data and clips**
1. Rig JSON is `hairline.rig/1` from RIG.md with extra optional fields: `role` (`hero|enemy|boss`), `biomes` (palettes the colours must belong to), `variants` (`{B1:{slot:hex}}`, slot colour swaps per biome; the hot carrier uses it), `outlinePrepend` (hero: the outline colour `OUT` is put first in every ramp, so the renderer draws it as the outline), chain fields `stiff`, `zeta`, `inertia`, `restDir`, `ch`, `drive:'accel'`, `gain`, `range`, and pad `lim` in top view means slide in px.
2. Clips carry keys. Format: `{id, frames, fps, loop, state?, events:[{f,e}], keys:[{f, e?, b?, p?, ik?}]}`. `e` is the ease INTO that key. `b` is `{bone: number | [x,y,z] | {r,rx,ry,rz,x,y,z}}`; a number is a rotation (side/top `rz`, 3d `ry`). Tracks are sparse and hold. A looping clip has a last key at `f = frames` that equals the first (check 7; angles compare modulo 360 so a full spin loops). `state` is the box state tag (default the clip id), for `hurtBoxes`.
3. Light attack follows the spec, not RIG.md: `attack1` and `attack2` are 15 frames at 30 fps, `hit_on` 4, `hit_off` 7, `cancel_window` 9. `attack3` stays 14 frames, 5 and 9. All attack events reach `on('event')` on the tick after the frame time passes (frame 4 = tick 8).
4. Data changes from RIG.md (all checked): hero_side `pack` x -5 to -4 (silhouette was 13 wide, now 12); hero_top part `z` made unique (check 9); killer_particle `glintB` z 4; hero_side part `z` doubled and `foreFar`/`foreNear` forearm parts added (arms are drawn in two pieces); hero_3d forearm parts added; hot_carrier palette is B3 with a B1 variant (its old colours were not all in one biome palette); hero_top param `shadowScale` (roll shrinks it to 0.85 at mid roll; the lighting owner reads it from `pose.params`).
5. Bend sign: `bend: 1` means the shin turns clockwise (rot at or below 0, foot trails behind the knee). IK tries the other elbow side when the first breaks a limit. A target past the joint limits is reached as far as the limits allow (check `animator.warnings` is 0 for clip data, IK is clamped quietly).

**Animator**
6. `Pose = { view, bones:{id:{x,y,z,rot,m}}, params, chains:{chainId:[{x,y}]}, state, facing, iframes }`. Positions are in the rig frame (side: y up, x forward, feet at 0; mirrored by facing at draw time). `m` is the 3x3 world matrix (3d only). `rot` is the world angle (degrees).
7. Extra methods: `setOrigin(x,y)` and `setVelocity(vx,vy)` (world units, y UP, so a y-down caller flips y), `ik.plant(thighId, wx, wy)` (foot fixed in the world; the foot stays while the origin moves), `ik.foot(id, x, y[, z])` (rig frame), `ik.release(id)`, `ik.chain(chainId, x, y)` (FABRIK pulls a Verlet chain tip toward a point), `ik.reach(id)`, `hit(ticks=2)` (white flash), `setQuality('low')` (antenna becomes a spring that leans), `setState(tag)`, `hurtBoxes(pose?)`, `hitBoxes(pose?)`, `toLights`, `toSolid`. A foot bone or a shin id also works for `ik.*`; it resolves to the thigh.
8. Synthetic event `@end` (`{clip, f: frames}`) fires when a non-looping clip finishes. Events `iframes_on` and `iframes_off` set `animator.flags.iframes`; `hurtBoxes` returns nothing while it is set. The physics controller stays the authority for i-frames. Use the flag only for drawing.
9. Blend: the outgoing pose is frozen at the switch (sampled pose before springs and IK), then cross-faded with an ease in/out over `blend` seconds. A cut is `blend: 0`. Params are clamped to their `min..max` in `pose()`.
10. Secondary motion is stepped inside the animator at 120 Hz. Springs follow the keyed angle (lag and overshoot by `zeta`) and can add an acceleration push (`drive:'accel'`). Verlet chains hold only part of the body motion (`inertia`) because a 1 px stick cannot follow 2 px a frame; they have a rest spring (`stiff`) with its own damping (`zeta`). anim has its own `createSpring` and `createChain` (same idea as the phys exports; no import between the two folders).

**Drawing**
11. `toShapes(pose, origin, opts)`: `origin` is the feet centre (side) or footprint centre (top) in screen px, y down. `opts`: `facing` (side 1 or -1, top 0..7), `squash:{x,y}` (about the origin), `flash`, `zBase` (default 100), `biome`, `states`, `occluder`. Part `z` is added to `zBase`. In 3d views the z comes from depth. The output uses only `capsule rbox ring circle poly`. Capsule `w` includes the caps. Ellipses are circles or rounded boxes; `sdfunion` items are drawn one by one; spikes are triangles.
12. `ShapeRecord` extras: `id` (part id), `step` (ramp bias), `normalMode`, `bevel`, `emissive:{color,k}`, `mask:'outline'` (or `['outline','occluder']`). Ramps with 1 colour become `palette: hex`. Two colours are doubled to four. More than 6 are cut to 6.
13. 3d rigs: `toShapes` gives a flat projection (x right, y up, depth z; boxes use their bounding box). `toSolid` gives real primitives for the solid view: `{kind:'box3|cyl|sphere|capsule3|torus', id, center:[x,y,z], m:[9], size|r|h|R|a|b, ramp, emissive, mask, bevel}` in world units, y up, z toward the viewer. The integrator decides how to draw them.
14. `toLights` makes `Light[]` from parts with an emissive `light` block (visor, antenna tip, boss core scaled by `latch`).

**Feel (`fx.js`)**
15. `createHitStop()`: `trigger('light'|'heavy'|'kill'|n)` = 3 / 6 / 8 ticks, `step()` once per tick returns true while frozen, `jitter()` gives a 1 px offset. `createTrauma({decay:1.5,max:4})`: `add('light'|'heavy'|'kill'|amount, dir?)` = 0.3 / 0.5 / 0.8, `shake` is whole px, `setEnabled(false)` turns it off. `createSquash()`: `land()` (1.25, 0.75), `jump()` (0.75, 1.25), back to 1 in 0.25 s. `createWhip({n,stick})`: a Verlet wire; `snap()` makes it straight.

**Not done here**
16. RIG.md checks 5 (hero reads at 6x6) and 8 (compare IoU) are image tests for the tools builder. Check 6 is done (no antenna parts, fill at or below 85 percent on a CPU raster).

## Decisions by integrator

Owner: integrator. Code in `views/` (side, plan, solid, transitions, game, common), `content/` (rooms, rig JSON), `public/hairline/index.html`. Tests: `qa/hairline/views.test.mjs` (node), `views.e2e.mjs` (Playwright).

**Run.** Serve `public/`, open `/hairline/`. Keys 1, 2, 3 switch views with a dither dissolve (30 ticks, a short exposure flash). `?test&scale=3&view=side|plan|solid&seed=N&quality=low|medium|high` gives `window.__hl` (section 7). `goto(view)` rebuilds that view (hero, particles, animator) and resets the tick. `switchView(id)` does the same as the keys.

**Edits made to other owners' files (the minimum to join the pieces).**
1. `render/shaders.js`, row order. The render G-buffer had row 0 at the bottom (GL order). The light module needs image order (row y = world y, decision 1 of light). The shape vertex shader, shape fragment `P`, built-in light `P`, the resolve dither and highlight offsets, the transition dither and the blit now use image order. The blit flips once.
2. `render/index.js` `readPixels`: no flip any more (the texture is already top-down).
3. `render/shaders.js` shape fragment: A1.A is now `mask | 128`. Bit 7 is the "normal z is positive" flag that the light module reads (light decision 3). The renderer flags (bit 0 outline, bit 1 noshadow, bit 2 occluder) are unchanged.
4. `render/shaders.js` resolve: new uniform `uLit`. When 1 the light texture already holds final palette colours (the lighting module output). The resolve then only adds the 1 px outline over it. With the built-in light pass `uLit` is 0 and nothing changes.
5. `render/index.js` `syncLighting`: before `lighting.pass` the renderer passes the frame's lights, occluders, ambient, rim colour and the ramp rows (`ramps.rowsHex()`, new in `render/palette.js`) to the lighting module, and gives `pass` the `origin` (snapped camera) and `bg` (clear colour). The light module owns its own light list, so views still only write `frame.lights`.
6. `render/index.js`: `view: 'solid'` without `frame.solid` matrices is lit as `plan` (screen position plus a height). See the solid view below. `setLighting` re-sends the palette and the room SDF. `contextrestored` calls `lighting.rebuild()`.

**Views.**
- Side: `phys` side controller on the 40x17 room, `hero_side` rig, parallax pillars and traces, copper floor and dais, one way plates with a cyan strip, room SDF shadows, particles for sparks and dust. Hero fill light follows the hero.
- Plan: 60x34 tiles of 8 px, `hero_top` rig with 8 facings, walls are `height` 24 rbox shapes, the SDF has `wallHeight` 24, a key light at the upper right gives shadows to the lower left. Copper traces are capsules on the floor.
- Solid: no mesh pass yet. Boxes are projected on the CPU (orthographic 2:1 dimetric, `sx = x - z`, `sy = (x + z)/2 + y`, world y down) into three polygons each. A face gets a ramp step bias (top 200, left 120, right 66), so it reads as 3D. The sort key is `4*(x+z) - 2*y` of the box centre, the slab is pushed to the back. The `hero_3d` rig is drawn flat (`toShapes`), not with `toSolid`. The stack, glow layers and signal wires follow `transistor3d.jpg`. Shadows come from two screen space occluder rectangles (stack, hero). This is a stand-in for D8 (instanced meshes, one shadow map, contact shadows); real depth, matrices and `lighting.pass({solid})` are still open.
- Transition: `renderer.transition.capture()`, swap the view, then `set({t, flash})` each sim tick (so `?test` is exact).

**Limits.** The tool HUD (`games/hairline/tools/hud`) is outside `public/`, so it is not wired in. The hero in the plan view is 8 px wide as in the rig data (the reference shows a bigger hero); the rig owner can scale it. Auto quality is off in `?test`.

## Round 3: render and light (AUDIT L2, L4, L5, E5, E6, decision A4)

Owner: renderer and lighting. Files: `render/`, `light/`. Tests: `qa/hairline/render.test.mjs`, `render.e2e.mjs`, `light.math.test.mjs`, `light.e2e.mjs`. Where this section and "Decisions by render" or "Decisions by light" disagree, this section wins. No existing call changed its shape. All new fields and functions are optional.

**Dither (A4).**
1. Why whole surfaces were a checker. Cause one: the ramp step was `floor(s + bayer)`, so any light value between two steps was dithered over the whole surface. Cause two: after the light tint, the colour was dithered again by 9 percent before the palette lookup. The dark palette colours sit 2 to 4 percent apart, so this second dither mixed two or three palette colours over whole walls.
2. The rule now. The step is `floor(s + 0.5 + (bayer - 0.5) * band)`. `band` is the width of the dithered zone at a step boundary, in steps. The default is 0.25. Inside a step the colour is flat. The colour dither before the palette lookup is off (0).
3. Controls. `renderer.setDither({ band })` sets both light paths and returns `{ band }`. `lighting.setDither({ band, spread })` sets the module alone. `band` 0 gives hard steps. `band` 1 gives the old full-area dither. `spread` is the old colour dither (default 0; keep it 0). `renderer.stats().dither` and `lighting.state().dither` show the values.
4. Palette snap (the second cause, continued). A warm light on a cool dark surface could snap to a darker colour of another family (a dark disc under an amber lamp). Three fixes. The grade LUT cells are now spaced by the square root of the value, so dark colours get small cells (`lutIndex`, `lutLookup` in `light/grade.js`). The nearest colour search has a brightness term. After the tint the shader puts the brightness of the picked ramp step back.
5. Source. The rule is the common pixel art rule (dither only where two shades meet) applied to an ordered Bayer threshold (Bayer 1973). No single talk or paper was adapted for the band.

**Halo (L4).**
6. Why the halo was grey. The bloom colour was added to the surface colour and the sum was snapped to the palette. Cyan added to copper is grey.
7. The rule now (round 4 changed the count: 2 flat rings by default, no dither). The bloom value picks a band from 0 to 3. A band is the palette colour nearest to `hue * 0.45`, `hue * 0.72` or `hue * 1.0`, where `hue` is the lamp colour at full brightness. The band colour replaces the pixel only when it is brighter than the pixel. On a surface that is already as bright as the band, the next band up is tried once. So the final image is palette only and a cyan lamp has a cyan halo on any wall.
8. Size and strength per lamp. The halo comes from each emissive shape: its `emissive.k` and its size. Strength is `pow(k, 0.7)` and does not depend on how dark the emissive colour is. The extract keeps the strongest of four pixels, so a 1 px or 2 px lamp still glows. The up filter weights are fine 1, middle 1/2, coarse 1/4, so the halo is tight (about 2 px for a mote, 3 to 4 px for a 6 x 14 lamp, 6 to 8 px for a 10 x 34 lamp at `k` 0.9).
9. Controls. `lighting.setGlow({ gain, band })`: `gain` (default 2.2) scales every halo, `band` (default 0.35) is the dither width at a halo band boundary. `lighting.setBloom(k)` still scales the bloom value (0 turns it off). A lamp pixel (`emissive.k` 0.25 or more) is never covered by a halo.
10. New mask `noglow` (bit 3 of the flags in A1.A). A halo is never drawn over a shape with this mask. Use it for the hero or an enemy that must stay readable next to a lamp. Example: `mask: ['outline', 'noglow']`.
11. Source. The blur was the dual filter of Bjorge (ARM, SIGGRAPH 2015) until round 4, which replaced it. The banded, hue keeping composite is our own rule. No source fit.

**Outline (L5).**
12. The rule. A pixel becomes outline when one of its 4 neighbours has the `outline` mask and (a) that neighbour is nearer by a z step of 0.25 or more, or (b) it is at the same z and its `material` id is higher than this pixel's. The line is 1 px wide. It is drawn on the farther (or lower id) pixel, so it lies just outside the silhouette. Its colour is `ramp[0]` of the outlined shape.
13. What this gives. An outlined shape has a closed ring on the empty background, on a plain shape behind it, and on another outlined shape behind it. Two outlined shapes at the same z and the same `material` merge into one silhouette (floor tiles should do this). To split two pieces that share a z, give one a higher `material` (0 to 255, a ShapeRecord field that was unused until now).
14. What was fixed. A z step under 1 (for example 4.5 against 5) gave no line. The renderer cannot see which shapes a view left without the mask. If level pieces look uneven, check that every piece has `mask: 'outline'` and that pieces that must be split differ in z or `material`.
15. A line can be hard to see when `ramp[0]` is close to the colour behind it (a dark copper line on a dark wall). Start the ramp with a darker colour to fix that.

**Per-frame work (E5, E6).**
16. Occluder map. `lighting.setOccluders(list)` may be called every frame. The map is drawn and sent only when the numbers in the list or the origin change. One CPU buffer is reused. Only the box that changed is sent, with `texSubImage2D`. `lighting.stats().occUploads` counts the uploads.
17. Ramp rows. `ramps.resolve(rec)` has a cache for a ramp name, a ramp array (walked by its colours, so a new array with the same colours is a hit) and a flat colour. A hit builds no array and no string. `ramps.cacheStats()` gives `{ hits, misses }`. A palette switch clears the cache.
18. Also removed per frame: the light list copy, the packed light arrays (`packLights(..., out)` reuses them), closures for each uniform, colour parsing for the clear colour, rim and emissive colours, the clear value arrays, the pass input object, the mask array per shape. The grade LUT is built again only when the palette or the grade changes (before, every new ramp row built it again).

**Timing and stats.**
19. `lighting.frame(ms, dtSec)` is unchanged. `ms` is the CPU WORK time of the frame in ms (update plus draw). It is not the time between two frames. With vsync that interval is 16.7 ms on every machine, which is over the 12 ms limit, so the ladder would fall to Low everywhere (AUDIT E1). `dtSec` is the real time since the last frame. It only counts how long the work stayed slow.
20. `renderer.stats()` has new fields: `cpuMs` (CPU time from `begin()` to the end of `end()`, so it holds the view's shape building and all GL calls), `endMs` (the part inside `end()`), `passes`, `dither`. `renderer.cpuMs` is the same number with no object built. The game shell should call `lighting.frame(simMs + renderer.cpuMs, frameDt)`.
21. (Round 4: now 8 on High and Medium, 7 on Low. See "Round 4: render and light".) `drawCalls` and `passes` now count the lighting module too. With the module on High: 9 draw calls and 9 passes (1 shape batch, bloom extract, 2 down, 2 up, light, resolve, blit). Medium is the same. Low is 7. With a transition, 1 more. With the built-in light pass: 4.
22. `passMs.bloom` is now filled from the module. All pass times are CPU submit times, not GPU times.

**Self-test pages.** `render/selftest.html?test&lit` uses the lighting module in place of the built-in pass and gives `__selftest.lighting`. The mock G-buffer of `light/selftest.html` writes 128 in A1.A (bit 7 only), as the renderer does.

## Round 3 phys (AUDIT A2, E7, E8)

This section overrides the older phys numbers in section 5.2 and in "Decisions by phys". Test: `qa/hairline/phys.test.mjs` (node, 36 tests).

Rule for the retune: every length and speed is the round 2 value times 1.4. Side gravity is times 1.4 too, so every time is the same (apex at tick 21, a full jump is 42 ticks in the air). Frame counts did not change: coyote 6, buffer 6, variable jump 12, roll 24 with i-frames on ticks 3 to 15, roll cooldown 9, hurt 30. Tiles stay 16 px (side) and 8 px (plan). The hero art grew by more than 1.4 (18 to 28 px tall), so the jump is 2.5 body heights, down from 2.7. This follows A2.

### Side controller (`SIDE`)

| Item | Round 2 | Round 3 |
|---|---|---|
| Collider `w` x `h` | 12 x 18 | 14 x 28. Hitbox is x-7..x+7, y-28..y |
| Run | 135 px/s | 189 px/s (9.5 hero widths of 20 px per second) |
| Accel / stop | 1500 / 1800 px/s^2 | 2100 / 2520 px/s^2 |
| Gravity up | 1350 px/s^2 | 1890 px/s^2 (down is times 1.15, as before) |
| Max fall / fast fall | 240 / 330 px/s | 336 / 462 px/s |
| Apex hang below | 60 px/s | 84 px/s |
| Jump speed | 185 px/s | 259 px/s |
| Held jump rise (measured) | 49 px | 69 px. Clears 4 tiles (64 px), not 5 |
| Tap jump rise (measured) | 14 px | 20 px |
| Air hop speed | 148 px/s | 207 px/s (80 percent of the jump) |
| Jump plus hop (measured) | 64 px ledge | 80 px ledge with slack, 96 px with the hop near the apex. Best case 120 px |
| Roll speed, then tail | 200 to 60 px/s | 280 to 84 px/s |
| Roll distance (measured) | 70 px | 98 px (3.5 body heights) |
| Cling slide cap | 30 px/s | 42 px/s |
| Wall kick `vx` | 150 px/s | 210 px/s (lock 8 ticks, as before) |
| Corner help, sideways / up | 6 / 4 px | 8 / 6 px |
| Drop through start speed | 60 px/s | 84 px/s (`dropSpeed`, new name) |
| Hop waits for landing within | min(24, vy x 0.1 + 7) px | min(34, vy x 0.1 + 10) px (`hopNearMax`, `hopNearBase`, new names) |

Level rules that follow:
- A gap 1 tile high (16 px) blocks the hero. A gap 2 tiles high (32 px) lets it pass. Doors and tunnels are 2 tiles high or more.
- The roll keeps the full collider. It does not pass a 1 tile gap.
- The collider is 14 px wide, so it fits a shaft 1 tile wide.
- A one way platform 4 tiles above the floor is reached with one held jump. In round 2 that needed the hop. 5 and 6 tiles need the hop.

### Plan controller (`PLAN`)

| Item | Round 2 | Round 3 |
|---|---|---|
| Circle radius | 4 px | 8 px. The 20 px art overhangs the circle by 2 px a side |
| Run | 90 px/s | 126 px/s |
| Accel / stop | 1080 / 1350 px/s^2 | 1512 / 1890 px/s^2 (5 frames to full speed, 4 to stop) |
| Roll | 48 px in 18 ticks | 67 px in 18 ticks, same (1 - t^2) shape, peak 335 px/s. i-frames 3 to 14 |

Level rules: a corridor 1 tile wide (8 px) blocks the hero. A corridor 2 tiles wide (16 px) is an exact fit and passes. Use 3 tiles (24 px) or more for normal paths. SCALE.md asks for 48 px channels. `planRollTable(frames, dist)` defaults follow `PLAN`. The controller builds its table from its own params.

### Solid controller (`SOLID`)

| Item | Round 2 | Round 3 |
|---|---|---|
| Box half size | [4, 4, 4] | [12, 12, 12]. 24 px is 10 nm at 0.4167 nm per px |
| Run | 90 px/s | 126 px/s |
| Accel / stop | 1080 / 1350 | 1512 / 1890 px/s^2 |
| Pull / max fall | 1350 / 240 | 1890 / 336 |
| Jump speed | 180 px/s | 252 px/s |
| Roll | 48 px in 18 ticks | 67 px in 18 ticks |

- The box is a cube, so it is the same size on the floor and on a fin wall.
- Fin gap check (SCALE.md: gap 82 px, fin 19 px wide, 101 px tall): the 24 px hero walks through with 58 px to spare. A 20 px gap stops it. Both are tested.
- `ctrl.half` is the half size. `state.x,y,z` is the box centre. The feet are at `y + ctrl.half[1]` on the floor. Do not use the number 4.
- A spawn point on the floor is `y = -12`. A room that still spawns at `y = -4` works: on the first tick after `spawn` the box is lifted out of any box it overlaps, straight up. `world.liftOut(p, half, axis, sign)` is the helper.

### Hit stop and shake (E7)

`phys/fx.js` no longer has its own copy. It passes on `createHitStop` and `createTrauma` from `anim/fx.js`. The frame counts and trauma values were the same in both. The API is the anim one, so two names changed for phys callers:

| Old phys name | Now |
|---|---|
| `hitStop.tick()` | `hitStop.step()`. True while frozen. Also `frozen`, `remaining`, `scale`, `jitter()`, `clear()` |
| `hitStop.left` | `hitStop.remaining` |
| `trauma.offset()` | `trauma.shake` (a getter, read it once per tick) |
| `trauma.value` | `trauma.trauma` |
| `trauma.step()` with no argument | `trauma.step(dt)`. `dt` is required |
| an unknown kind did nothing | an unknown kind throws |

`HITSTOP` from phys is the anim table: tiny 1, light 3, heavy 6, kill 8. `shake` draws from its random stream when shake is off too, so turning shake off does not change a replay.

### Seeds (E8, phys side)

`createParticles(max, seed)` has `reseed(seed?)`. It empties the pool and restarts the stream. With no argument it uses the first seed. The owner of `setSeed` must call it on every particle pool, or particles differ after a new seed. Controllers, the tile world, springs and chains use no random numbers.

## Round 3: shell and integration

This section adds to sections 1 and 7. Where it differs from older text, it wins.

1. `createCore({ frameEnd })`: `frameEnd(workMs, frameDtSec)` is called once per displayed frame. `workMs` is the CPU time of the steps plus the draw. Feed it to `lighting.frame(workMs, frameDt)`. `core.loop.workMs` holds the last value.
2. `rng.reseed(seed)` restarts the stream in place and returns the rng. `__hl.setSeed(n)` reseeds, rebuilds the three views and sets tick 0. The save is kept.
3. `input.setEnabled(false)` lets go of every action and ignores presses. `input.enabled` reads it. `input.anyPressed()` is true when any action went down this tick.
4. `createSave({ storage })` (`core/save.js`): `store.data = { v, abilities: { shrink_1, shrink_2 }, hops, ports }`, `store.write()`, `store.reset()`. Key `hairline.save.v1`. Under `?test` the save is memory only unless `?save=1`. `?reset` empties it.
5. `window.__hl` exists only under `?test`. `?view` and `?scale` and keys 1, 2, 3 are test only. Extra hooks: `goto(view, roomId, spawn)`, `grant(ability, on)`, `resetSave()`, `pixels(x, y, w, h)`, `perf`. `state()` adds `mode` (`play` or `descent`), `descent`, `port`, `message`, `paused`, `save`.
6. Normal play never reads pixels back. `renderer.frameHash()` is for tests.
7. Print ports and pattern caches are data in `views/common.js` (`PORTS`, `CACHES`). A view calls `view.extras(out, lights)` before `renderer.begin`, and may have `view.spawnAt(x, y, z)`.
8. Descent lengths (`views/transitions.js` `DESCENT_TICKS`): first time 180 ticks (264 for the first side to plan descent: 84 ticks of hair lead-in, then the 180 tick hop; round 4), a seen hop 48, going up 36. Any key skips from tick 30. The room does not step during a descent.
9. Descent hero (`descent/hero.js`): the real rigs. `hopState(hop, u).heroView` is the view whose rig is drawn; it changes at `hop.swap` (round 4, was `hop.flash`; see "Round 4: descent"). Carrier sizes in `descent/scale.js` `TIERS`: 2000, 100, 10, 1.6 nm.
10. `descent/font.js`: glyphs are 5 px tall and 3, 4 or 5 px wide. Use `textWidth(str, scale)`; do not assume 4 px per character.

## Round 4: render and light (flat glow, no clipping, key light, cone light)

Owner: renderer and lighting. Files: `render/`, `light/`. Tests: `qa/hairline/light.math.test.mjs`, `light.e2e.mjs`, `render.e2e.mjs`. Where this section and an older one disagree, this section wins. No existing call changed its shape. All new fields are optional. Everything here is in the lighting module (`light/`). The built-in light pass of `render/` (used only when no lighting module is given) has none of it.

**Dither band in pixels (decision A4).**
1. What was wrong. The band was 0.25 of a step wide. Where the light fell off slowly, 0.25 of a step was 10 or more pixels, so a lamp pool was a wide spray of checker pixels.
2. The rule now. The band is also at most `px` pixels wide (default 2). The shader measures how fast the light value changes on screen (`fwidth`) and shrinks the band to fit. A slow falloff gives flat steps with a thin dithered line where two steps meet.
3. Control. `lighting.setDither({ band, spread, px })`. `band` 0 gives hard steps. `band` 1 turns the pixel limit off (the round 2 look). `lighting.state().dither` shows `{ band, spread, px }`. `renderer.setDither({ band })` is unchanged and still returns `{ band }`.
4. Source. The screen space derivative is the usual way to keep a step edge a fixed number of pixels wide (anti-aliased `step` with `fwidth`). Here it limits a Bayer band, not a blend. No single source was adapted.

**No clipping (lit colour stops at the top ramp step).**
5. What was wrong. A strong lamp pushed every pixel of a bright shape to the top step, and the tint and rim could go past it to white. The hero lost all shading.
6. The rule now. Two parts. Light above 1 goes through a soft shoulder: `e = f - 1; if (e > 0) e = e / (1 + knee * e)`, with `knee` 0.8. So twice the light is no longer twice the steps, and a shape under a lamp keeps its mid steps. Then the final colour is cut, per channel, at the top ramp step of the material (after tint and rim). A lamp pixel may show its own emissive colour and no more.
7. Control. `lighting.setTone({ knee })`. `knee` 0 is the old straight line. The cap at the top step is always on. `lighting.state().tone` shows it. `shoulder(f, knee)` in `light/lightmath.js` is the same function for tests.
8. Source. The shoulder is the Reinhard curve (Reinhard et al., "Photographic tone reproduction", SIGGRAPH 2002) used only on the part above 1.

**Halo: flat rings (replaces the blur bloom).**
9. What was wrong. The halo value came from a blur and each ring boundary was dithered 0.35 of a ring wide. Round a small lamp that is the whole halo, so the glow was a dither spray. A thin lamp (a strip, a 1 px mote) almost vanished in the blur.
10. The rule now. A halo is 2 flat colours: a bright inner ring and a dim outer ring. There is no dither (`band` 0). The ring colours are still the palette colours nearest to `hue * 0.45`, `hue * 0.72` and `hue * 1.0` (round 3, item 7), and a ring still shows only where it is brighter than the pixel under it. On a bright wall the dim ring does not show.
11. How the halo value is made. Pass 1 (seed, 480x270): each lamp pixel writes `hue * pow(k, 0.7) * size`, where `size` is 0.6 for a lone pixel and 1.0 inside a lamp 3 px or more wide. Passes 2 to 4 (spread): each pixel takes the best of itself and 8 neighbours at 4, then 2, then 1 px, and a value loses `distance / radius` on the way. The result is `max over lamp pixels of (s - distance / radius)`. So the rings follow the outline of the lamp at a fixed width. Low runs strides 2 and 1.
12. Reach. A halo can reach 7 px from the lamp along an axis on High and Medium, and 3 px on Low (the sum of the strides). With the defaults the outer ring ends about 5 px from a big lamp and the inner ring about 3 px. A lamp with `emissive.k` under about 0.45 has no ring at the default gain.
13. Controls. `lighting.setGlow({ gain, band, steps, radius, rings })`. `gain` (default 2.2) scales the value, so a larger gain makes every halo wider. `radius` (default 10) is the px a value of 1 can travel. `steps` is the number of rings, 1 to 3 (default 2). `rings` (default `[0.4, 0.6, 0.8]`) are the values where ring 1, 2 and 3 start. `band` is the dither width at a ring edge in rings (default 0). `lighting.setBloom(0)` still turns halos off. `glowLevel(x, steps, bayer, band, rings)` in `lightmath.js` is the ring rule for tests.
14. Source. The spread passes are the jump flooding passes of Rong and Tan ("Jump flooding in GPU with applications to Voronoi diagram and distance transform", I3D 2006), in a max-plus form that carries a falling value in place of a seed position. This replaces the dual filter of Bjorge. The ring rule is our own.

**Key light: short hard shadows in the plan view.**
15. The API for views. Put a `key` object in the frame: `renderer.begin({ camera, lights, occluders, ambient, key })`. The renderer passes it on every frame (`lighting.setKeyLight(frame.key || null)`), so a frame with no `key` has no key light. Without the renderer, call `lighting.setKeyLight(key)`. It works in the `plan` and `side` views. The `solid` view ignores it (it has its own shadow map).
16. The fields.
```js
key = { dir,                 // radians on screen, y down. The way the light TRAVELS. Shadows fall that way. 0.75 * PI = to the lower left.
        length: 0.4,         // shadow px for each px of height. A 24 px wall throws about 9 px.
        maxLength: 12,       // longest shadow in px
        steps: 2,            // 1 or 2: how many ramp colours darker the shadow is
        tip: 2,              // with steps 2: the last 2 px of a shadow are only 1 colour darker
        bias: 1,             // a caster must be this many px higher than the receiver
        color: '#ffffff', intensity: 0 }   // intensity above 0 also lights surfaces that face the light. 0 = shadows only.
```
17. What casts. Any pixel with a height: a shape with `height` (G-buffer A1.B, 0 to 63 px), and a dynamic occluder with `height` in `setOccluders`. A shape with the `noshadow` mask does not cast. A shape with no `height` casts nothing, so the hero needs a `height` on its shapes or an occluder with a `height`. A pixel takes the higher of its own height and the occluder over it, so a caster does not shade its own top.
18. What a shadow looks like. A hard edge with no dither. The core is 2 ramp colours darker than the lit surface and the last `tip` px are 1 colour darker. "A colour darker" walks down the ramp until the colour changes, so a short ramp still drops a whole colour. At the bottom of a ramp it stays there. The edge is hard because the march moves one whole pixel on the longer axis for each sample.
19. Cost. Up to 16 height samples per pixel on High, 12 on Medium, 8 on Low (`QUALITY[level].keySteps`). When `maxLength` is longer than the samples, the samples are 2 or more px apart and a caster thinner than that can be missed. No extra draw call. `lighting.stats().key` is true when it is on.
20. For tests: `keyGeom(key, maxSamples)` and `keyShadowLevel(heightAt, x, y, h, geom)` in `lightmath.js` do the same march on the CPU.
21. Source. This is a screen space march over a height map, as in relief or height field shadows (Tatarchuk, "Practical parallax occlusion mapping with approximate soft shadows", SIGGRAPH 2006 course), with the soft part removed and the result cut to ramp colours. The whole-pixel step and the tip are our own rule.

**Cone light: a beam in flat steps with a pool (side view).**
22. The record. A light with `kind: 'cone'` in the frame's `lights`. Up to 4. They do not use the 16 point light slots.
```js
{ kind: 'cone', x, y,        // the lamp, world px
  dir: PI / 2,               // radians, y down. Default: straight down.
  cone: PI / 6,              // full angle of the beam
  length,                    // px from the lamp to the end of the beam
  near: 0,                   // half width of the beam at the lamp, px (the lamp mouth)
  z: 2000,                   // the beam plane. Shapes with a lower z are behind the beam and are tinted by it. Shapes with a higher z are in front.
  color, intensity: 1,
  steps: 3,                  // 1 to 3 flat steps
  fall: 0.6,                 // how much the beam fades along its length, 0 to 1
  edge: 2,                   // larger = a wider bright core. 1 = the fade runs from the axis to the edge.
  ramp: ['#dim', '#mid', '#bright'],   // optional: the beam colours, palette hexes, dim to bright. Without it: tones of `color`.
  beam: 1, light: 0.6,       // beam = brightness of the tones. light = how much the cone lights surfaces in front of the plane.
  pool: { color, radius, depth, intensity: 1 },   // optional: an ellipse of light at the end of the beam, on surfaces in front of the plane
  flicker? }
```
23. What it looks like. Behind the plane the beam replaces the pixel with one of its flat colours, only where that is brighter than the pixel. The level is brightest at the lamp and on the axis, and falls in whole steps along the length and toward the edges. No dither (it uses the glow `band`, default 0). In front of the plane, surfaces inside the cone get normal light from it (ramp steps, capped as above). The pool is an ellipse `radius` wide and `depth` high centred on the end of the beam. It lights only surfaces in front of the plane, so put the end of the beam on the floor line.
24. Rules it keeps. A beam is not drawn over a shape with the `noglow` mask or over a lamp pixel. The pass needs the depth texture for the plane test (the renderer gives it). Cone lights work in `side` and `plan`. `lighting.stats().cones` counts them. No extra draw call.
25. For tests: `coneGeom(light)`, `beamLevel(light, x, y, bayer, band)` and `packCones(lights, time, out)` in `lightmath.js`.
26. Source. A flat 2D cone in place of marched volumetric light (for example Wronski, "Volumetric fog", SIGGRAPH 2014) was the aim. No talk or paper fit a stepped pixel art beam. The falloff and the steps are our own rule.

**Draw calls and frame cost.**
27. Draw calls with the module: 8 on High and Medium (shape batch, halo seed, 3 spread, light, resolve, blit), 7 on Low. Round 3 was 9 and 7. The built-in pass is 4, as before. The key light, cone lights and the cap add no draw call.
28. The halo passes now run at 480x270 (the blur ran at 240x135 and below). Measured in SwiftShader (software WebGL) on High, one frame with a 1 px readback, round 3 against round 4: side 78 ms to 82 ms, plan 89 ms to 109 ms, solid 224 ms to 238 ms. CPU time per frame is unchanged (0.3 to 0.5 ms). These are software numbers. No GPU was measured.

**Self-test.** `light/selftest.html`: `__lt.render(cfg)` takes `key`, `tone`, `glow`, `dither` and cone lights in `lights`, and starts from the defaults on each call. The mock side scene now has a depth target (back wall z 0, tiles z 10, lamp z 5, ball and hero z 20).

## Round 4: plan view (standing hero, key light, flat floor)

Owner: plan view. Files: `views/plan.js`, `anim/tq.js`, `anim/data/rig_hero_top.js`, the `topClips` part of `anim/data/clips_hero.js`, `PLAN_ROOM` and `LOOK.floor` in `content/rooms.js`. Tests: `qa/hairline/anim.test.mjs` (two `hero top` tests), `views.test.mjs` (plan part of the shadow block), `views.e2e.mjs` (the plan block). Where this section and an older one disagree about the plan view or `hero_top`, this section wins.

**The hero (`hero_top`).**
1. It is a three-quarter figure that stands on the floor, as in `topdown.jpg`: head top and one face, visor, antenna, torso, two arms, two legs. 20 px wide, 29 px tall (31 seen from the back). The round 3 top-down blob is gone.
2. The origin is at the feet. `view.hero()` x, y, the hurt circle (r 7) and the collider are at the feet. The figure rises about 29 px above that point and may overlap a wall that is above it on the screen.
3. A rig asks for this draw with `draw: 'tq'` in its JSON. `buildShapes` and `buildLights` (and so `animator.toShapes` and `toLights`) then call `buildTQ` and `lightsTQ` in `anim/tq.js`. No call changed its shape. `opts.facing` is 0 to 7 (0 = east, 2 = south, toward the camera; the same as `facing8` of the plan controller).
4. No record is turned. Every record is an `rbox` with no `rot`, on whole pixels. Each facing is its own pose: the visor slides to the side and narrows (16 px bezel toward the camera, 10 px from the side, a 1 px strip on the back diagonals, none from the back, where two vent slots show), an ear slot shows from the side, the near arm is drawn over the torso and the far arm under it, the feet stand where the hips are, and the antenna bends toward the facing.
5. How the pose is read (the bones did not change): `footL.x` and `footR.x` are the stride; `upperArmL` and `upperArmR` are the swing of a hanging arm, or the yaw of a raised arm when `armed` is 1; the torso twist shifts the head 1 px per 18 degrees; the `hip` angle is the tumble of the roll, one pose per quarter turn (stand, back, top, face up); the new param `bob` lifts the body by whole px. `leanPx` is not used by this draw.
6. Clips changed: `walk` is 6 frames at 18 fps (it was 24) with arm swing 30 degrees and `bob`; `idle` is 12 frames at 8 fps with `bob`. The other plan clips are as before.
7. Part ids: `footL footR torso slot armL foreL handL armR foreR handR head headTop bezel visor visorCore ear ventL ventR collar antenna antennaArm tip`. A part that a pose does not show is not in the list. The tip glow is 0.4 so the light pass draws no halo ring on it.
8. Source: the 8 way character sheets of top-down pixel games (one drawing per facing). No single sheet was adapted. The design is `hero_sheet.jpg`.

**Light of the plan view.**
9. `views/plan.js` exports `PLAN_KEY` and puts it in the frame as `frame.key`: `{ dir: 0.75 * PI, length: 0.6, maxLength: 16, steps: 2, tip: 2, bias: 1, color: '#ffd08a', intensity: 0.5 }`. The frame top and the blocks are 24 px high, so they throw about 10 px to the left and 10 px down.
10. The hero casts from one occluder at its feet (`frame.occluders[0]`: a 12 x 4 slab, height 14). Its own shapes have the `noshadow` mask and a `height` of 16: a pixel of a standing figure is not over the floor it would shade. So the hero is not darkened by a wall shadow.
11. The plan room has no point light, no fill lamp and no room SDF (the SDF fed the ambient occlusion, which drew ragged dark patches along the walls). The floor is one flat colour with hard shadows. The only point lights are the two small hero lamps (radius 16 and 10), plus what the shell adds for a port or a cache.
12. `LOOK.floor` is `['#1a1220', '#2b2536', '#433c50', '#6e5f52']` (set by the integrator; the two grey-violets were added to B1, see "Round 4: integration"). Before that it was `['#1a1220', '#2a3238', '#4a555c', '#7d8a90']`. The frame top is the mid copper `#a2501f` with a 3 px lip: bright on edges that face the key light, dark on the others.
13. Done by the integrator: B1 has two grey-violets and the floor uses them.

## Round 4: side view (hero details, cone lamp, stage top face, back layers, outlines)

Owner: side view. Files: `views/side.js`, `anim/data/rig_hero_side.js`, `SIDE_ROOM` in `content/rooms.js`, `content/rigs/hero_side.json`. Tests: `qa/hairline/side.test.mjs` (node, 10 checks) and `qa/hairline/side.e2e.mjs` (browser, 12 checks; `SHOTS=<dir>` keeps the pictures). No call changed its shape.

**Hero rig (`hero_side`).**
1. Visor: bezel 10 x 8, cyan panel 8 x 4, core 4 x 2, all on whole pixels. The bezel shows 1 px in front of and behind the panel and 2 px over and under it.
2. Antenna: collar 4 x 1, copper pipe 2 px thick that rises 4 px, a bend 4 px to the front, amber tip 2 x 2.
3. Arm: a dark cuff band 2 px high with a light line over it, and a light hand with a dark notch 2 px deep (two fingers). Both arms.
4. Legs: 5 px wide, 3 px apart (thigh bones at x -4.5 and 3.5). With a 1 px outline on each leg, 1 px of floor shows.
5. Three tones: head = light top 3 rows, mid face, dark bottom 2 rows. Torso = mid side face, light front face 5 px wide, dark base 2 rows.
6. Rule for rig authors: a band that reaches the edge of the silhouette must be a `piece` with the z and the `join` tag of its parent, listed after the parent. A `detail` there makes a hole in the outline, because the outline pass draws a line only next to a pixel with the outline mask. At equal z the later record wins (depth test LEQUAL).
7. The rig has its own glow numbers: visor `k` 0.3, tip `k` 0.5. The lights of the visor and the tip are unchanged.

**The view.**
8. `views/side.js` exports `OUTLINE` (`#1a1220`), `LAMP` (`{ x, y, beamZ }`) and `FAR_COLUMNS`.
9. Hero masks: every hero record gets `noglow`, details too. The visor core is drawn with `emissive.k` 0.3 in this view (one shared object), so it throws no halo. The rig data keeps `k` 1.5.
10. The stage lamp is one cone light in `SIDE_ROOM.lights` (id `lamp`): `z: -90`, `steps: 3`, `ramp` of three B1 teals, `length` so the beam ends on the stage walk line (y 208), and a warm `pool` (`radius` 80, `depth` 7). The drawn light shaft polys are gone. A point light `stage` (radius 190, intensity 0.9) is the spill on the drum and the deck. The hero fill lamp has radius 34 (it was 64 and drew a disc on the floor).
11. Depth plan (z): back wall -95 to -94, beam plane -90, wall traces -86, far layer -72 to -66, mid layer -53 to -46, lamp fixture -40, level 0 to 7, hero 100, near silhouettes 300. Only the back wall is behind the beam plane.
12. Stage: drum (z 2), plate rim (z 4), then the top face: a flat octagon 10 px high round the walk line, a groove and a gold inner disc at z 4.05, 4.1 and 4.15. A z step under 0.25 gives no outline between them.
13. Back layers. Far (parallax 0.45): four machine columns, two ducts with a hanging cabinet. Flat palette colours `#1a1220`, `#3a1d10`, `#6b3216`, no light, no outline. Mid (0.7): pipes, flanges, a valve wheel and two tanks in the lit ramp `MID` (`#04080c` to `#d9772c`), no outline. Far columns stay out of world x 285 to 355 at every camera place, so none hides the beam.
14. Outlines: every level record with the `outline` mask has a ramp that starts with `OUTLINE`. A local `GOLD` ramp replaces `LOOK.gold` on outlined pieces (its first colour was a brown).
15. Cost: about 660 shapes in a frame (544 before), 8 draw calls on High, as before. The static lists are still built once per room.
16. Sources. The stepped beam and pool are the cone light of "Round 4: render and light". Parallax layers with palette fog are the usual 2D layer method (Dead Cells notes in `docs/DEADCELLS.md`); no single source was adapted for the layer art.

## Round 4: solid view (warm slab, framing, limbs, flat light)

Owner: solid view. Files: `views/solid.js`, `anim/data/rig_hero_3d.js` (and `content/rigs/hero_3d.json`, written by `content/export-rigs.mjs`), `SOLID_ROOM`, `LOOK.brass` and `LOOK.well` in `content/rooms.js`. Tests: `qa/hairline/views.test.mjs` (the two solid blocks), `views.e2e.mjs` (the solid block), `anim.test.mjs` (`hero 3d`). Where this section and an older one disagree about the solid view or `hero_3d`, this section wins. No call changed its shape.

**Materials.**
1. The slab is brass: `LOOK.brass = ['#1a1220', '#2a3238', '#4a555c', '#6e5f52', '#c9b79a', '#ffd08a']`. As 8 steps: 0 outline, 1 and 2 `#2a3238`, 3 `#4a555c`, 4 `#6e5f52` (the top), 5 and 6 `#c9b79a` (rims, the lit pool), 7 `#ffd08a`. Shade goes to the cool greys. B1 has no brass colour, so the warm tones are the two shell greys of the shared set.
2. The side of the slab has dark teal wells (`LOOK.well`) in a brass frame, with a lit lower lip. The far end plate is one step down (`#4a555c`). The base plate of the stack is brass. The contact pads are dark steel.
3. The hero stays the lightest warm shape: its head and torso are `#f2e6d0`, and no pool light follows it (a pool is `#c9b79a`, the tone of its limbs).

**Camera.**
4. `solidCamera(heroScreenX, heroScreenY, out?) -> { x, y }` (exported, pure). The stack is fixed in the frame with its top 20 px under the top edge. The camera follows 45 percent of the hero's x move. It moves further only to keep the hero's feet inside a box (48 to 432 px across, 76 to 256 px down).
5. Result: the hero is always whole in the frame. The whole stack is in the frame for every hero place up to the port (z 150). At the last 40 px of the near end of the slab the camera goes down and cuts up to 10 px of the cap.

**Light.**
6. `SOLID_ROOM.lights` is empty. A point light draws a round pool, which is wrong on a slab seen at an angle.
7. `SOLID_KEY` (exported) is the frame's `key`: `{ dir: atan2(1, -2), length: 0.5, maxLength: 32, steps: 2, tip: 3, color: '#ffd08a', intensity: 0.65 }`. The solid view is lit in plan mode, so the key light of "Round 4: render and light" works here. Its direction is the screen line of world +z, so a shadow falls along the slab toward the camera. Ambient (0.5) plus the key on a level face (0.5) is level 1, at which a face shows exactly its authored ramp step. Keep that sum when you change either.
8. Casters are `frame.occluders`: `[0]` the footprint of the stack (a diamond, height 63) and `[1]` the hero's feet (a small diamond, height 30, less in a jump, 0 on the stack). Every raised shape of the stack and every hero shape has the `noshadow` mask: in this projection a tall pixel is drawn above its foot, so its own height would shade the faces under it.
9. One pool light in front of the stack: a cone light with `length: 1`, `z: -2000`, `light: 0`, `beam: 0` and `pool: { radius: 78, depth: 39 }`. A pool twice as wide as it is high is a circle on the slab. It is one flat step (`#6e5f52` to `#c9b79a`).
10. The contact shadow of round 3 is kept: a flat hexagon under the feet (`#2a3238`, `noshadow`). The key light adds the long shadow.
11. Draw calls are unchanged (8 on High, 7 on Low).

**Channels.**
12. A signal channel is a dark groove 5 px wide with a lamp strip 3 px wide (`emissive.k` 0.9). The strip was 2 px, which the halo seed counts as thin (0.6), so its rings were weak. At 3 px it gets the full two flat rings of the light pass. One lead runs to the edge and down the side of the slab.

**Hero (`hero_3d`).**
13. Head and torso use the light tone (`T_L`). The torso is 14 px wide (it was 17). An arm is 3 px wide at x 9.5, so it stands 1 px clear of the torso and the outline pass draws a line round it. Arm and leg are the mid tone with a dark cuff, a dark hand (`SHELL_D`) and a dark foot (`OUT`). A leg is 5 px wide with a 3 px gap to the other. The size is still 24 x 41.
14. The view turns the rig by 20 degrees toward a sideways move (it was 40, which hid the far arm and leg behind the torso).
15. The view moves each limb record down the screen by half a px for each px it swings toward the camera, at most 3 px (`LIMB_DEPTH`, `LIMB_MAX` in `views/solid.js`). The rig is drawn as a flat elevation, so without this a step toward the camera did not show. Body parts are not moved.
16. Source: the front and back walk frames of top-down pixel games (feet take turns, 1 to 3 px). No single sheet was adapted. The limb shift is the depth term of the 2:1 dimetric projection (`y = (x + z) / 2`).

**Open.** The solid view still has no mesh pass and no real depth (see "Decisions by integrator"). The hero has no top face on its head. The port light of `views/common.js` is a pool ellipse now (integration pass).

## Round 4: descent (lead-in shot, labels, hero re-print, zoom field)

Owner: descent builder. Files: `descent/`. Tests: `qa/hairline/descent.test.mjs` (32), `descent.e2e.mjs`, `descent.game.e2e.mjs`, `descent.strip.mjs`. This section replaces item 9 of "Round 3: shell and integration" where the two differ (`hop.flash` is gone).

1. **Lead-in shot (decision A5).** `createDescent({ leadIn: true, leadMs = 1400 })` puts the segment `LEAD` (`hops.js`, id `lead-in`) before the first hop. It runs from 400 nm/px to 100 nm/px in the side view, palette B1. At 400 nm/px the 70 um hair cut face is 175 px across (`LEAD_IN` in `scale.js`). The hair lies on the bond pad next to a 45 um ball bond with a 25 um wire. The carrier is drawn to scale: 2.0 um is 5 px at the start and 20 px at the end, where the lead-in state equals `hopState(HOPS[0], 0)` exactly. The lead-in plays only on the way down from the side view. `descent.leadIn`, `.leadShare`, `.segments`, `.timeOf(segment, u)`, `.locate(t)` describe the timeline. With a fixed `duration` the lead-in takes `leadMs / (leadMs + hop time)` of it.
2. **`descent.run(target, from, to, opts)`**: new `opts.leadIn` (`true`, `false`, or `'auto'`, the default) and `opts.leadMs`. `'auto'` (`wantsLeadIn`) plays the lead-in when the route goes down from `'side'` and each hop has 2 s or more. The game does not use `'auto'`: `views/transitions.js` passes `leadIn: true` and 264 ticks for the first side to plan descent (the lead-in in ticks 0 to 84, the hop in 84 to 264) and `leadIn: false` for every other play. A caller that wants the old 3 s hop passes `leadIn: false`.
3. **No flash.** `hop.flash` is now `hop.swap` (0.56, 0.66, 0.78) and `flashShapes` is removed. The palette changes at `hop.swap` and nothing covers the screen. For a hop with `window: true` (side to plan, solid to lattice) the next tier is drawn before the swap inside a window on the surface under the hero (`world.js` `windowRect`, `buildWindow`). Closed, the window is the next tier's screen (480 x 270 px at `hop.s1`), so it grows with the zoom from the first frame. From `swap - WINDOW_OPEN` (0.17) it opens faster, and it covers the screen `WINDOW_FULL` (0.015) before the swap. `frame.state.window` is `{ open, x0, x1, y0, y1 }` in nm round the hero, or null.
4. **Hero re-print.** `hopState().swapQ` runs 0 to 1 over `swap ± SWAP_HALF` (0.07). `hero.js` draws both rigs on one anchor, pressed to one height, and replaces part groups from the feet up: legs 0.1, torso 0.3, arms 0.5, head 0.7, antenna 0.9 (`SWAP_GROUPS`, `groupOf`, `groupsDone`). A cyan line marks the height reached. `frame.state.swap` is `{ q, done, from, to }` while it runs. There is no blend, because a ShapeRecord has no alpha.
5. **HUD layout.** `hud.js` `hudLayout()` returns `{ shapes, boxes, ladder }`. Every text, panel, bar and mark has a box (`frame.hud.boxes`: `{ id, kind, x, y, w, h, text?, on? }`), and a free label takes the first place that touches nothing. The ladder labels stand left of the axis and the marker right of it, so the "1 um" label has no neighbour. The marker is at `ladderY(nmPerPx)`: the place of what 100 px are (`frame.hud.ladder = { y, nm, px: 100 }`), also printed under the ladder. The tier card moved under the hero (`CARD_Y = 186`); above the hero there is no free place in tier C. The lead-in has dimension lines: `HAIR 70 um` (the diameter, shown while both ends are on the screen), `WIRE 25 um`, and a `YOU` pointer while the carrier is under 12 px.
6. **Zoom field.** Flat tones only. A painter record has an exact colour: its ramp is `[c, c, c]` with `step: 255`, or `[two darker steps, c]` for a face that takes the key shadow. Structures grow in by size: hair cuticle rings, cortex cells, pigment grains; pad grains; the die window; cell rows as bands, then standard-cell blocks (from 4 px a cell), then gates (from 3 px a pitch), fins, M1; in the stub, a grid every 4 cells, a dot for each cell, then atoms. A far layer moves at 0.45 of the zoom in the side view and near dust at 1.6 (`FAR_RATE`, `NEAR_RATE`). `frame.state.layers` counts the records of each layer.
7. **Light.** `frame.key` is the round 4 key light (`dir` 0.75 pi, `length` 0.5, `maxLength` 10, `steps` 2) once the camera looks down by more than 30 degrees, else null. The painter sets `height` on boxes above the floor. `frame.camera.view` is `'solid'` for the lattice stub, because the renderer and the lighting module know three views. `frame.ambient` is 0.8, 0.82, 0.9. The cone light is not used: the lead-in is lit flat.
8. **Ramp table.** A run calls `setPalette` on its first frame and when it ends, also when the palette is the same. A room and a descent together need more than the table's 64 rows. The renderer hands the rows to the lighting module again after every `setPalette` (`render/index.js` `lgStale`; `render.e2e` checks it), so no frame shows rows of an earlier table. The 1 px off-screen record that forced a new row count is gone.
9. **Sources.** The lead-in follows the "Powers of Ten" rule (Eames, 1977): one centre, one log rate, a counter of the size on the screen. The window is the nested-frame idea of the same film, drawn as a hole in the surface. Level of detail by projected size (bands, then blocks, then parts) is the usual mipmap or impostor rule. For the stepped re-print of the hero I found no source that fits a renderer with no alpha; it is my own.
10. **Drawn values that SCALE.md does not hold** (picture only, not sourced): hair cuticle 3 um thick in 0.5 um layers, cortex cells 4 um, ball bond 45 um wide and 30 um high, pad grains about 1.5 um. The 70 um hair, 25 um wire, 10 mm die and the 143 hairs across a die are from SCALE.md.

Requests to other scopes: both were done in the integration pass (see "Round 4: integration").

## Round 4: integration

Owner: integrator. This section wins where it and an older one disagree.

1. **Ramp rows after `setPalette`.** `renderer.setPalette(id)` empties the ramp table. The renderer now gives the rows to the lighting module on the next frame, also when the new table has as many rows as the old one. Test: `render.e2e` (a full-screen flat shape before and after `setPalette`). The descent no longer adds a pad record.
2. **Descent lengths.** `DESCENT_TICKS = { full: 180, lead: 84, short: 48, up: 36, skipAfter: 30 }`. `descentPlan(from, to, seen)` returns `{ hop, reverse, kind, leadIn, ticks, skipAfter }`. `leadIn` is true only for the first full side to plan descent, and then `ticks` is 264. The player passes `leadIn` and `leadMs` to `descent.run`. Tests: `descent.test`, `descent.game.e2e`.
3. **Descent hero.** The plan rig is drawn with facing 2 (toward the camera) in the descent.
4. **B1 has 26 colours.** `#2b2536` and `#433c50` (grey-violet) were added for the plan floor. 26 is the limit of `ART_DIRECTION.md`. The brass that the solid view asked for did not fit. `#8e8466` was tried as the slab top: it is brighter than the dim halo ring of a channel, so the ring did not show on the slab.
5. **Side room.** The top platform moved from tiles 17 to 22 to tiles 10 to 15 (row 7), and the side pattern cache from x 320 to x 208. Nothing crosses the beam of the stage lamp.
6. **Shell art (`views/common.js`).** The cache plate uses an outlined ramp that starts with `#1a1220`. In the solid view the port light is a cone light with no beam and a pool twice as wide as it is high (radius 44 open, 30 locked), and the port arrow has the depth key of its pad (`4 * (x + z) + 2`), so a hero in front of the port covers it.
7. **Solid view fall.** `views/solid.js` exports `FALL_LIMIT` (240). A hero that falls that far below the slab top is put back at the spawn point. Before this it fell for ever. Test: `views.test`.
8. **QA scripts.** The default picture folder of `views.e2e`, `descent.e2e` and `descent.game.e2e` is `os.tmpdir()/hairline-shots` (it was a path of one work session). `descent.strip` prints the tick of the game's play (264 with the lead-in, 180 without).
9. **Draw calls (SwiftShader, High, 30 s of play in each view, 300 frames each):** 8 in every frame in the side, plan and solid views. Low is 7.
10. **Not done, open for the owners.** Light: a `noshadow` shape cannot receive the key shadow; the key march is 16 samples; a cone beam replaces darker pixels behind its plane; `setView` has no `'lattice'`. Anim: `CORE_GLOW` k 1.5 with the 0.3 override in `views/side.js`; outline holes in `hero_top` and `hero_3d` were not checked; no projection option in `toShapes`. Render: the ramp table has 64 rows and the three views use 47. Shell: port and cache shapes are built as new records each frame.

