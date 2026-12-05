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
  views/                 integrator: side.js, plan.js, solid.js, transitions, game.js (shell), actors.js (enemy and boss drawing)
  content/               integrator: rigs, rooms, enemies, codex data, boss
  game/                  combat builder: hero fight state, hit boxes, enemies, Latch-up, run state, bot (round 5)
  ui/                    UI builder: HUD, menus, codex, touch, gamepad, save v2 (round 5)
  audio/                 audio builder: engine, effects, music, events (round 5)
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
| A0 albedo | R = palette ROW (0..127), G = ramp step base (0..255), B = material id, A = coverage (255 drawn) | Colour is NOT stored. A row indexes the palette LUT (128 rows by 8 steps). |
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
  palette,         // palette ROW index (0..127) or hex string (renderer resolves to the nearest row; throws in test mode if not in palette)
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
- **Palette rows.** A row is one 8-step ramp. `palette` (row number or hex) and `ramp` (3 to 6 hex, or a name) resolve to a row. A ramp of n colours is resampled to 8 steps by picking, never by blending. Row 0 is a flat row of the darkest palette colour. At most 128 rows (64 before round 5). The renderer registers these names per palette: `shell visor antenna` (shared) and `bg warm cool metal` (every palette), plus `copper cyan steel teal` (B1), `slate gold violet` (B2), `fin mint` (B3), `hub`. `renderer.ramps` has `registerRamp(name, hex[])`, `rowFor(hex[])`, `rampNames()`. A hex with no ramp makes a flat row. In `test:true` a hex outside the palette throws. Otherwise it snaps to the nearest palette colour.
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
2. **A0 ramp step.** Base step is `G >> 5` (0..7). Write `step * 32` or `step * 36`; both read the same. Row is `R` (0..127).
3. **A1 normal.** `RG` is the normal xy in world axes (y down in side and plan). `A` >= 64 means z is positive, else negative. In `solid`, `RG` is the WORLD normal x and y (y up), and z is rebuilt with the sign in `A`. Height `B` is px * 4.
4. **Ramps.** The light module owns the ramp texture (8 steps by 128 rows). The renderer calls `lighting.setPalette(idOrHexArray, rampRows, grade?)` or `lighting.setRamps(rows)`. A row is 1 to 8 hex colours, dark to light. A short row is stretched by nearest pick, so no new colour appears. The renderer does not need its own ramp texture for the light pass.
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

Files: `rig.js` (loadRig), `checks.js` (RIG.md section 7), `fk.js` (bones, FK, two-bone IK apply, limits), `ik.js` (twoBone, fabrik), `clips.js` (compile, sample, events), `animator.js`, `shapes.js` (parts to ShapeRecord, lights, solid), `secondary.js` (spring, Verlet), `fx.js` (hit stop, trauma, squash, whip), `raster.js` (CPU raster for tests), `data/` (14 rigs and their clips; 8 until round 6). `index.js` also exports `loadBuiltinRig(id)`, `loadAllRigs()`, `getRigData(id)`, `RIG_IDS`, `HERO_RIGS`, `ENEMY_RIGS`, `BOSS_RIGS`.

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
5. `window.__hl` exists only under `?test`. `?view` and `?scale` and keys 1, 2, 3 are test only. Extra hooks: `goto(view, roomId, spawn)`, `grant(ability, on)`, `setProgress(progress)` (round 12: the quests, relics, items and XP of `game/quests.js`), `resetSave()`, `pixels(x, y, w, h)`, `perf`. `state()` adds `mode` (`play` or `descent`), `descent`, `port`, `message`, `paused`, `save`, `tender` (the hero is at the Tender), `talk` (`{ i, n, line }` or null) and, in a turn room (round 13, `content/turn.js`), `turn` (`{ angle, depth, count }`, else null). `step(n, { turn: true })` presses TURN. Round 14 (`content/lens.js`): in the plan room in full play, `lens` (`{ own, held, pic, frame: { x, y }, contact, wires }`, else null), and `touch.turnLabel` (`TURN` or `LENS`). The same TURN press keeps or lays a view there. `port.state` is `dark` when a port with `power` has none. Plan view: `view.setWires(shapes)` draws the wiring (`wireShapes`), and `lensShapes` draws the frame. Round 15 (`content/scale.js`): in the solid room in full play, `core` (`{ awake, dark, held, fit, near, angle, block: { x, y, s[, depth] } or null }` in px of the floor plane, else null); `touch.turnLabel` is `LIFT` or `DROP` there. The same TURN press lifts or lets go of the core. Events: `core:lift`, `core:drop` (`fit`), `core:fit`. Round 15 c: `core` adds `room`, `kind` (`stack` or `gate`), `solved`, `gate` (open, in the gate deck) and `hatch` (the deck of the hatch at the hero, else null); `goto('solid', roomId, spawn)` takes a deck id (`demo_solid`, `solid_gate`); port P2 has `room: 'solid_gate'`. Solid view: `view.setRoom(id)` and `view.roomId()` switch the deck, `view.setGate(open)` sinks the gate. `content/scale.js` exports `footprintClear(x, y, s, blocked)`: true when a block of side s at (x, y) touches no wall. `tileBlocked(tiles, w, h, size)` gives a blocked(x, y) with a `rect(x0, y0, x1, y1)` that footprintClear uses for one lookup per square. `descent/world.js` exports `setSolidLook({ room, awake, gate })`: the descent draws that deck (the stack only on a deck with one, lit only when awake; the fence and the gate on the Gate Deck). `view.setAsleep(on)` gives the stack its dark look (rebuilds the static art once), `view.asleep()`, and `view.cubeShapes`, `view.socketShapes` and `view.sightShapes` draw the core, the socket and the lines of sight.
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


## Round 5: plan view (lit floor, long shadows, tiled frame, quiet traces, hero weight)

Owner: plan view. Files: `views/plan.js`, `anim/tq.js`, `anim/data/rig_hero_top.js`, `content/rigs/hero_top.json`. Tests: `qa/hairline/plan.test.mjs` (node), `plan.e2e.mjs` (browser), the plan blocks of `views.test.mjs` and `views.e2e.mjs`. Where this section and "Round 4: plan view" disagree, this section wins. No call changed its shape. Pictures: `games/hairline/refs/round5/plan_*.png`.

**How the floor is lit.**
1. Every light step on the floor is a flat shape with its own ramp. There is no point light on the floor and no dither, so every edge is hard. The room still has no room SDF and no lamp in `PLAN_ROOM.lights`.
2. Three floor tones (`PLAN_LOOK.floorOut`, `floorMid`, `floorCen`, each drawn at ramp entry 3): `#2b2536` along the frame, `#433c50` in the mid zone, `#4a555c` in the centre. The zones are octagons, `PLAN_ZONES = { mid: [38, 38, 442, 234, 48], cen: [86, 68, 394, 204, 40] }` as `[x0, y0, x1, y1, chamfer]` in px. `planZone(x, y)` returns 0, 1 or 2 for a px (pure).
3. A key shadow is `#2b2536` in all three zones (the ramp entry under each tone). The dark zone along the frame is that colour already, so a shadow that crosses it does not go to black.
4. Lamp light: each of the 8 wall lamps has a teal wedge on the floor in front of it (`#1a4350`, 24 px long, 18 to 30 px wide) and a core next to the lamp (`#1f5a66`, 10 px). Ramp `PLAN_LOOK.wedge`. They have the `noshadow` mask, so they stay lit inside the wall shadow. `view.lamps()` returns the 8 lamps as `{ x, y, fx, fy, nx, ny, rot }`: the lamp, the point of the floor edge in front of it, and the unit vector into the room.
5. The warm pool under the hero: two discs on the floor, `PLAN_POOL = { outer: 80, inner: 40 }` px across (radius 40 and 20), ids `poolOut` (`#6e5f52`) and `poolIn` (`#a2501f`), at z -57 and -56 (over the floor tones, under the wedges, the seams and the traces). They are two records that the view moves each frame (no new object). In a key shadow they fall to `#433c50` and `#6b3216`.
6. Source: hand-placed light shapes with hard edges, as top-down pixel games paint them. No talk or paper fit flat stepped light on a floor. The colours are the nearest B1 has: there is no warm tone between `#6e5f52` and `#c9b79a`, so the inner pool step is the mid copper.

**Key light (`PLAN_KEY`).**
7. `{ dir: 0.75 * PI, length: 1.8, maxLength: 40, steps: 1, tip: 0, bias: 1, color: '#ffd08a', intensity: 0.75 }`. A 24 px wall top throws 28 px to the left and 28 px down (14 samples at a 2 px stride on High): 24 px of floor past the ledge. Measured under the top wall in SwiftShader: 24 px of floor on High, 23 on Medium (3 px stride), 21 on Low (4 px stride). One direction, one ramp colour darker, no tip.
8. `intensity` 0.75 with `length` 1.8 gives a flat surface the same light as round 4 (0.5 with 0.6), so the ambient is unchanged (`[0.56, 0.54, 0.6]`).
9. The hero's caster (`frame.occluders[0]`) is a 14 x 6 slab, height 13: the shadow is swept 14 px each way, about 28 x 20 px, the size of the body. Ports (ring 6 px, posts 10 px) and the cache (14 px) cast through their own `height` and need no change.
10. Still true: the hero's own pixels have the `noshadow` mask, so a wall shadow does not darken the hero.

**Frame.**
11. The body is `#6b3216` (one ramp step darker and redder than round 4). On it lie raised tiles: face `#a2501f`, a 1 px `#d9772c` edge on the top and right (toward the key light), a 1 px `#3a1d10` edge on the bottom and left. 16 tiles of 25 x 16 px on the top and on the bottom wall, 8 of 16 x 26 px on each side wall, one of 20 x 20 px with a bolt head in each corner, one turned 45 degrees on each chamfer. Some are recessed panels (dark face, lit lower rim). The bays and the block are a tile with a recessed plate and four rivets (the two bottom bays had no plate in round 4).
12. The critic asked for a light top-left edge. The key light comes from the upper right, so the light edges are top and right, and the shadows agree with them.
13. The inner ledge: 4 px along every edge of the frame that faces the floor and along the chamfers, `height` 12, `#6b3216`. The frame top shades it on the top and right walls (it shows `#3a1d10`). On the bottom and left walls it is lit and has a `#d9772c` riser line where it meets the frame top.
14. The lamps moved 6 px: top and bottom lamps are at x 91.5 and 388.5 (the middle of a tile), 17 x 4 px in a 23 x 10 housing.

**Floor detail.**
15. Traces: 2 px capsules in `#6b3216` (`LOOK.copperLo` entry 5), 4 x 4 px pads in `#a2501f` with a 1 px glint, and a 1 x 8 px `#d9772c` glint on every third straight run of 16 px or more (8 of 34 runs).
16. Plate seams are one line, one tone darker than the floor they cross, and stop in the dark zone. 40 dust specks of 1 px (32 one tone lighter than the floor, 8 teal) from a fixed list: the sim rng is not used.
17. `LOOK.floor` in `content/rooms.js` is no longer used by the plan view. It is left in place for other readers.

**Hero (`hero_top`).**
18. Legs are cream (`T_M`) on a 3 x 1 px brown sole (`soleL`, `soleR`). Each arm has a 2 px cuff band (`cuffL`, `cuffR`, `#6e5f52`), a cream hand with a 1 px gap between the gripper fingers (`gripL`, `gripR`) and, where the arm lies on the torso, a 1 px dark gap beside it (`gapL`, `gapR`).
19. The tip is amber-white (`['ANT', 'ANT_C', 'ANT_C', 'ANT_C']`) with `emissive.k` 0.7 (it was 0.4). Toward the camera (facings 1 to 3 with `by > 0`, in practice facing 2) the bend is a 4 x 4 px pipe mouth with the tip in its middle.
20. Part z values changed (feet 0 to 7, torso 20, arms 30 to 37, head 50 to 57, antenna 60, tip 61; the near arm is +10, the far arm -20, the near foot +4). The largest z a pose can reach is 63 (it was 41). Part ids added: `soleL soleR gapL gapR cuffL cuffR gripL gripR`.

**Not done.**
21. The amber halo ring round the tip does not show in the plan view: the hero's shapes have the `noglow` mask and the pool under the tip is as bright as the ring. The outline is still `#1a1220`, and the shell shadow tone is still `#6e5f52` (the shared palette has no warmer dark). No rim light on the hero.
22. Shadow edges move in 2 px steps on High (the march has 16 samples for 40 px). A 1 px stride needs 28 samples in `light/`.
23. The pool is drawn in the room's light only: the descent and the shell do not know it.

## Round 5: side view (depth layers, wall ramp, orbs and motes, stage, under-deck, hero)

Owner: side view (`views/side.js`, `anim/data/rig_hero_side.js`, `qa/hairline/side.test.mjs`, `qa/hairline/side.e2e.mjs`). No source was adapted beyond the round 4 notes; the layout follows `games/hairline/refs/locked/anchor.jpg` and `hero_sheet.jpg`.

New exports of `views/side.js` (all plain data, read by the tests):

- `WALL = ['#08121a','#0c1c26','#12303a','#1a4350']`: the back wall's four flat steps. Base is `WALL[1]`; a rounded box round the lamp column is `WALL[2]`; the glow dome under the lamp is `WALL[3]` (the dim beam step); the ceiling band, corners and skirting are `WALL[0]`. Traces and panel seams are 1 px lines in `WALL[0]`; seams start at x 128 every 128 px.
- `FAR = { shade, body, lit, band, spill }`: the far layer (parallax 0.45), steel `#2a3238` on shade `#2b2536`, about 70 % toward the wall. `MID`: the mid layer's ramp (parallax 0.7), dark copper. B1 has no tan, so the far layer is steel rather than a tinted copper.
- `UNDER = { void, dark, lit }` and `SLAB = 18`: the deck is drawn once from the merged deck rects as an 18 px slab; below it are flat brackets, pipes, drops and valve rings over the void.
- `ORBS`: 14 entries `[x, y, d]`, d 6 to 14 px, in clusters on the deck. Each is a rim `#0b5a73`, a body `#1596b8` and an emissive core `#bff8ff` (z -24 to -22). They do not move.
- `MOTES = { every: 3, life: [3, 6.5], warm: 420 }`: one mote every 3 ticks from `ctx.core.rng`, three sizes, 10 % amber near the beam. `setup` runs 420 warm-up ticks with a local generator so the first frame holds 40 or more; the sim's rng is not used for the warm-up.
- (Round 5; changed in round 6, see "Round 6: side view".) `HERO_WARM = { LINE: '#3a1d10', BROWN: '#6b3216' }` and `heroRamps(rig)`: a Map from part id to the warm ramp the side view draws that part with. The rig keeps shared colours (`#1a1220` line, `#6e5f52` brown) so it works in every biome; the side view swaps them in B1.
- `OUTLINE`, `LAMP`, `FAR_COLUMNS` are unchanged.

Behaviour:

- The stage has a pedestal, a drum with a shade band and three warm spill bands under the top, a 10 px rim, and four concentric top-face polygons (inner disc brightest).
- `lampWindow` pillars get a copper spill step and a `#0b5a73` ring round each lamp.
- While the hero stands inside the cone light, two 1 px warm rim records (top and lamp side of the head) are added; they are reused objects.
- `frame.ambient` is `[0.27, 0.27, 0.31]` (was `[0.2, 0.22, 0.26]`).
- Cost at the spawn frame: 8 draw calls, 860 shapes (limit 900).

Hero side rig (`rig_hero_side.js`, `content/rigs/hero_side.json`): bezel 13x9, visor 11x7 with a 1 px low row and a 7x2 core bar; antenna pipe, arm and a 2x2 amber tip with a plus-shaped halo (the hero's top is 1 px above the bend); cream legs with a 1 px brown sole; sleeve, 2 px brown cuff, hand and gripper notch; a 1 px dark gap between arm and torso; far arm bone at x 5; every part outlined with `LINE`.

Tests: `node qa/hairline/side.test.mjs` (18) and, with the server, `NODE_PATH=qa/browser/node_modules node qa/hairline/side.e2e.mjs` (18; `SHOTS=<dir>` keeps the pictures). Pictures: `games/hairline/refs/round5/side_*.png`.

## Round 5: solid view (three-quarter hero, light deck, stack details, wires, flat pool, backdrop)

Owner: solid view. Files: `views/solid.js`, `anim/rig_hero_3d.js` (new), three ramps in `content/rooms.js` (`LOOK`).
Tests: `qa/hairline/solid.test.mjs` (node), `qa/hairline/solid.e2e.mjs` (browser), and the solid parts of
`views.test.mjs` and `views.e2e.mjs`. Pictures: `games/hairline/refs/round5/solid_*.png`.

Technique sources: the 2:1 dimetric projection and the three-tone box (top lightest, one side lit, one in shade) are
the standard isometric pixel art construction; the hero follows `anim/tq.js` (the plan view's three-quarter figure)
for its parts and tones. No outside shader or library was adapted: every piece is flat `poly`, `rbox` and `circle`
records in ramp steps.

### `anim/rig_hero_3d.js` (new, pure module, no imports)

The solid view's hero is drawn as boxes in the view's projection, not as the flat front figure of round 4.
The rig data `hero_3d` (bones and clips, `anim/data/rig_hero_3d.js`) is unchanged; this module reads its pose.

- `HERO3D_FACINGS = 4`. A facing is the world direction the visor looks: `0` = +x (screen lower right), `1` = +z
  (screen lower left), `2` = -x, `3` = -z. Facings 0 and 1 show the visor, 2 and 3 show the back of the head.
- `HERO3D_SIZE = { w: 24, head: [14, 10, 12], torso: [8, 6, 8], leg: 6, top: 26, antenna: 34 }` (px).
- `hero3dFacing(vx, vz, prev = 0, min = 12) -> 0..3`: the facing for a floor velocity in px/s. Under `min` it keeps
  `prev`; on a diagonal it keeps `prev` if `prev` is one of the two axes (no flicker), else it takes the x axis.
- `readHero3D(pose, out?) -> { sL, sR, liftL, liftR, aL, aR, bob, quarter, crouch, tumble }`: stride, foot lift and
  arm swing in px, read from the animator pose. `quarter` 0 is standing; 1 to 3 are the quarter turns of the roll.
- `HERO3D_COLORS`: the default colours (`line`, `edge`, `top`, `lit`, `shade`, `dark`, `brown`, `bezel`, `visor`,
  `core`, `pipe`, `pipeD`, `tip`, `tipCore`). All in the shared palette or B1.
- `createHero3D(colors?) -> { build, lights, colors }`.
  - `build(pose, origin, { facing, zBase, squash }) -> ShapeRecord[]`: `origin` is the centre of the feet on the
    screen. Every record is a 4-point `poly` at the same `z` (`zBase`), so the order of the list is the draw order
    and the outline (mask `outline`) goes round the silhouette only. Each box part gives up to three records with
    the same `id`: top face, left face, right face, in tones top / lit / shade. Detail patches (visor, bezel, ears,
    highlights) have masks `noglow`, `noshadow` only. The list and all records are reused by the next call.
  - `lights(pose, origin, { facing }) -> [visor, tip]`: two point lights (radius 18 and 12), reused.
  - Part ids: `soleL/R`, `legL/R`, `torsoBase`, `torso`, `slot`, `handL/R`, `cuffL/R`, `foreL/R`, `armL/R`, `head`,
    `headEdge`, `headBase`, `bezel`, `visor`, `visorCore`, `earL/R`, `collar`, `antenna`, `antennaArm`, `tip`; in
    the roll `head` (the box), `ball` (its face patches) and the two hands.
- `hero3dBounds(shapes, origin, out?) -> { x0, y0, x1, y1 }` relative to the origin.
- `polyCentre(xs, ys, n, out) -> out {x, y}`: the centre to give a `poly` record so the renderer draws its points
  where they are. The renderer snaps a shape's centre by the parity of its size (whole px for an even size, half
  px for an odd one), and a poly's size is twice its largest point distance. A poly with a whole-px centre and an
  odd size is drawn half a px off, which leaves holes along an edge two polys share and breaks a 1 px strip into
  dashes. `views/solid.js` uses it for every poly it makes. (A request to the render owner is in the round 5 report.)

### `views/solid.js`

Kept: `solidCamera`, `SOLID_KEY`, `FALL_LIMIT`, `createSolidView`, `view.extras`, the two occluders (stack, hero).
Changed and new:

- The hero is `createHero3D` with `HERO_COLORS = { line: '#3a1d10', brown: '#6b3216', pipeD: '#a2501f' }`. It
  spawns with facing 0 (visor toward the camera), turns with `hero3dFacing` each tick, keeps its facing at rest,
  and `view.reset()` sets facing 0 again. `view.facing()` returns it; `view.state().hero.facing` reports it.
- Hero shadow: record id `heroShadow`, a 26 by 13 diamond (the body is 24 wide) in the deck's shadow step
  `#4a555c` (dark copper on the stack cap), `noshadow`. The hero occluder is a 24 by 12 diamond, height 30.
- Deck: ramp `LOOK.deck`. Top `#c9b79a`, lip `#ffd08a`, sides framed in the deck ramp with navy `LOOK.well` panels.
  B1 has no olive, so the top is the nearest light warm step B1 has; a true olive-gold needs a palette colour.
- `SOLID_POOL = { x, z, r, sides }`: the pool in front of the stack is a drawn disc on the deck (an ellipse 2:1 on
  the screen), ids `stackPool`, ramp `LOOK.deckLit`, one flat step `#ffd08a`. It takes the key shadow, so the
  stack's shadow is cut out of it as one hard shape. The round 4 cone pool light is gone: `frame.lights` holds only
  the hero's two lamps, and no cone light.
- `SOLID_STREAK = { z, skew, bands }`: the glossy streak, two bands (13 and 4 px) of the lighter step across the
  deck, ids `streak`.
- `SOLID_STACK`: the layers bottom-up as `[height, kind, grow]` (sum 78, the collision height). Plates have 3 px
  cut corners, a 1 px highlight under the near top edges and a shaded foot row; the cap has a lighter centre
  patch and 8 rivets. Glass gaps (`glass`, `glassShade`, `glassCore`) are 7, 7 and 9 px with a core line.
  A rivet is a shadow px, a 3 px disc and a light px, at three z values in a row.
- Wires (were channels): per run `wireTint` (a flat cool step `#b6c2c6`, 2 px wider than the tube on each side,
  ramp `LOOK.deckTint`), `wireFoot` (1 px dark row: the tube is raised), `wire` (3 px, emissive) and `wireCore`
  (1 px `#bff8ff`, emissive). Two runs go over the slab edge and down its side: `dropTint`, `drop`, `dropCore`,
  `dropSocket`, `dropNode`.
- `SOLID_BACK = { steps, rings, follow }`: the backdrop is four flat teal steps (`frame.clear` is the first, then
  three ellipses, ids `back0` to `back3`) that follow 15 percent of the camera. The diagonal beams are gone.
- `SOLID_MOTES = 44`: fixed mote records (ids `mote`, 1 to 3 px, emissive) moved each frame with a generator of
  their own (not the sim rng, so they do not change the sim). `view.state().particles` is their count. The view
  no longer makes a particle system.

### `content/rooms.js`: `LOOK`

Added `deck`, `deckLit` and `deckTint` (6 colours each, all B1 or shared). `LOOK.brass` is kept and is no longer
used by the solid view.

## Round 5: descent (room palettes, one outline and cross-print, cuticle hair, copper grains, rig hero, pooled buffers)

Files: `engine/descent/` (`index.js`, `hops.js`, `target.js`, `world.js`, `hero.js`, `hud.js`, `font.js`, `project.js`, `colors.js`). Tests: `qa/hairline/descent.test.mjs` (39), `descent.e2e.mjs`, `descent.game.e2e.mjs`, strips with `descent.strip.mjs` (writes `games/hairline/refs/round5/descent_strip_*.png`).

What changed for callers:

- **Palettes.** Hops 0 (side to plan) and 1 (plan to solid) are drawn in B1 from the first to the last frame, because both target rooms are B1. Only the lattice stub changes to B3. `colors.js` exports `BANNED` (`#6a1a6a #c03ab0 #ff8ae8 #ff8fb0`): no frame of any hop has one of them. `frame.clear` is the clear colour of the world on screen (`#2b2536` in the plan field, the solid backdrop's darkest step in the solid room).
- **`createDescent(cfg)`** returns, next to the round 4 members:
  - `play(t)`: the same frame as `frame(t)`, built into pooled buffers. The frame object, its `shapes` array, `state`, `camera`, `hud` and all records are reused by the next `play` call. Do not keep them. `frame(t)` still returns a fresh snapshot.
  - `poolStats()`: `{ records, shapes }`, the sizes of the pool. They stop growing after one pass over the play.
  - `starts`: the screen place `[x, y]` where the hero stands at the start of each hop. A chained hop starts where the one before ended.
  - `cfg.start: [x, y]` (also `descent.run(..., { start })`): the hero's screen place at the start of the first hop. Default: hop 0 (240, 176), hop 1 (392, 201), hop 2 (102, 253).
- **`descent.run(...).draw()`** uses `play`, so a descent in the game makes no new shape records per frame.
- **`frame.state`** has new fields: `anchor: {x, y}` (the hero's feet on the screen; it moves from the start place to the place the next room puts the hero), `world` (`'package' | 'plan' | 'solid' | 'lattice'`, the world that is drawn full screen), `printQ` (0 to 1, the cross-print over the last `PRINT` of hops 0 and 1).
- **`PRINT`** (`hops.js`, re-exported by `index.js`): `20 / 180`, the share of a hop in which the room's detail is printed behind a cyan line. Before it the room is drawn as outline (walls, frame, ports), after it the full room.
- **`roomAnchors()`** (`target.js`, re-exported): `{ planArrive, planLeave, solidArrive }`, each `[x, y]`, read from `PORTS` and the view cameras. `hops.js` holds the same numbers and a test compares them.
- **End of a hop.** Hop 0 ends on one plan cell that is the plan room at its own place: 5 nm per room px, walls at the room's px, the hero on port P1 at (96, 133). Hop 1 ends on the solid room's picture: slab, stack with its 9 layers, wires, pool and backdrop rings at the room's px, the hero on port P2 at (102, 253). The window is used by all three hops; when it is full the old world is no longer drawn.
- **Hero.** `hero.js`: `HERO_Z = 64`, `heroInto(arena, out, st, zBase)` copies the records of the normal rig (side rig facing 1, plan rig facing 0, solid and lattice from `createHero3D`) and keeps the rig's own z inside the band `zBase .. zBase + HERO_Z`. There is no second hero drawing and no squash outside the swap. `heroShapes(st, zBase)` is the snapshot form.
- **HUD.** `hud.js`: `HUD` (places: title panel at (6, 6) with two lines, ruler one row with its right edge at x 474 and y 6, ladder panel x 424, w 50), `Layout`, `hudLayout(hop, hopIdx, st, opts)` (returns the layout: `shapes`, `boxes`, `ladder`), `motesInto`, `cardInto`, `cardBox`. The sub line and the fact line are no longer drawn. Fixed panels cover at most 10.2 % of the screen. While the tier card is up the ladder has no panel. `font.js`: `textInto(arena, out, str, x, y, color, sc)`.
- **`project.js`.** `Arena` (pooled records) and `Painter` take positional arguments (`box(x0, x1, y0, y1, z0, z1, material, layer, options)`, `quad`, `cap`, `sphere`, `clip`). New box options `yShade`, `xShade`. A box thinner than 0.34 px draws its top face only. The key shadow is cast when the camera pitch gives `cam.sp > 0.49` (pitch 30 degrees counts).
- **`world.js`.** `buildPackage` (hair with rows of cuticle scales: `HAIR.row` 3500 nm, `HAIR.scale` 8000 nm; copper pad with grains of `GRAIN` 1500 nm in three copper steps and dark grain boundaries), `buildCells` (the field of plan rooms), `buildSolid` (`KX`, `KZ`: nm per room px along the deck and in height), `buildLattice`, `windowRect`, `windowBegin`, `windowEnd`, `buildFar`, `nearShapes`. Lit parts lose their glow while the camera goes into them (full under 1.5 screen px per room px, none from 4), so a glow plate does not put a halo on the HUD panels.

Picture values (not in SCALE.md, drawn sizes only): cuticle row 3.5 um and scale length 8 um, copper grain 1.5 um, and the tier C factors `KX = sqrt(2) * s1`, `KZ = s1 / cos 30` nm per room px, which make the last frame of hop 1 the solid room's own dimetric picture. The ruler, the ladder, the counter and `state.nmPerPx` still come from `scale.js` and are unchanged.

Not done: the lattice stub (hop 2's far end) has the round 4 look. Neighbour plan cells are copies of one cell. The HUD's number strings are still built each frame.

## Round 6: descent (look ahead into the lattice, port ring, wire field, rail, no garbage)

Files: `engine/descent/`. Tests: `node qa/hairline/descent.test.mjs` (45), `descent.e2e.mjs`, `descent.game.e2e.mjs`, strips with `node qa/hairline/descent.strip.mjs` (default folder `games/hairline/refs/round6`).

- **Hop 2 is a look ahead.** `HOPS[2]` goes from the solid room (0.4167 nm/px) to `TIERS.D.heroNm / 24` = 0.0667 nm/px, where the 24 px rig is the 1.6 nm carrier to scale: the zoom on the screen is the shrink ratio 6.25. Its palette is B1 at both ends. Its window is the dark seat of port P2 (`hop.seat`, nm). `hop.look` is true.
- `createDescent({ lookAhead, holdMs, backMs })`: when `lookAhead` is true, the route goes down and its last hop has `look`, the play goes down the hop, holds the vista for `holdMs` (default `LOOK_HOLD_MS` 1000) and comes back in `backMs` (default `LOOK_BACK_MS` 1000), eased. The last frame is the first frame of the hop: the room the hero left. The result has `lookAhead`, `holdMs`, `backMs` and `timeOfLook(phase, q)` (`'hold'` or `'back'`, q 0..1, gives t). `timeOf(i, u)` is the way down. `frame.state.look` is 0 down, 1 held, 2 back; `frame.state.hold` is 0..1.
- `descent.run(target, from, to, { lookAhead, holdMs, backMs, panel })`: `lookAhead` defaults to true when `to` is `'lattice'`.
- **The vista** (`world.js` `buildLattice`, `LATTICE = { cell, row, step, terrace, band }` in nm): the Si(100) surface from the lattice constant. Terraces and steps first, dimer rows from 2.5 px a row, dimers from 3 px, atom pairs near the carrier from 4.6 px. While it is held the pairs flip. The numbers are textbook values that were not checked in a source this round: see the note in `world.js` before they go in the codex.
- **Port ring** (hop 1): `boreBegin(P, cam, hop, st, x0, x1)` draws the ring of the plan room's port and sets the clip to the bore; `boreRadius(hop, st)` is its radius in nm; `windowRect` returns `r` for a hop with `bore`. `buildFar(arena, out, kind, cam, st, seed, grow, bore)` cuts the backdrop to the bore. `frame.state.window` has `r`.
- **Hop 0**: the grains are a tiling of hexes in three copper steps with a 1 px dark boundary, teal at the frame edge. The tilt starts at u 0.16. The wire field is the plan frame's darker copper with a lit and a dark 1 px edge. New colour roles: `pool`, `stackGold`.
- **HUD**: `PANEL_TICKS = 40`. The title and ruler panels are drawn on the first and last 40 ticks of a play (`frame.hud.panel`; `cfg.panel` true or false holds it). The rail is 40 px (`HUD.ladder.w`), has no panel, and is drawn at one dim step on every frame. `frame.hud.ruler` keeps its numbers on every frame.
- **Pooling**: `Bag` (the shape list of `play`, keeps its store; `count(list)`), `Painter.boxBegin/boxEnd`, `quadBegin/quadEnd`, `sphBegin/sphEnd` (the caller writes the numbers into `P.D` at the returned place, so no number goes through a call), `hashI` (integer hash 0..16383), `fmtLabel(table, prefix, nm)`, `niceBar(s, min, max, out)`, `splitWeighted(t, weights, out)`. `poolStats()` gives `{ records, boxes, points, strings, painter }`; a second pass over the same ticks adds nothing. A frame of `play` still costs boxed numbers (measured 18 to 60 KB a frame in `descent/`, 24 to 41 KB in the hero rig of `anim/`).

## Round 5: game (gameplay simulation)

Files: `engine/game/` (`index.js`, `hero.js`, `enemies.js`, `boss.js`, `hit.js`, `damage.js`, `arena.js`, `bot.js`). Owner: gameplay builder. Tests: `qa/hairline/game.hero.test.mjs` (36), `game.hit.test.mjs` (10), `game.enemies.test.mjs` (65), `game.boss.test.mjs` (37), `game.run.test.mjs` (32), `game.bot.test.mjs` (30, prints the win rate table).

This is the rules of the fight. It draws nothing and touches no DOM. It runs in node. It uses `phys/` for movement, the hit stop and the trauma, and `core/rng.js` for the seed. Nothing else imports it yet: the integrator wires it to the views.

### Use

```js
import { createGame, inputFromCore } from './game/index.js';
const game = createGame({ seed: 7, view: 'side', enemies: [{ type: 'hot_carrier', x: 300, y: 200 }] });
const keys = {};
// once per 60 Hz tick:
const events = game.step(inputFromCore(input, keys));
for (const e of game.entities) draw(e.kind, e.type, e.pose, e.poseT, e.x, e.y, e.facing, e.tell, e.flash);
camera.x += game.fx.shakeX; camera.y += game.fx.shakeY;
```

`createGame(opts)`:

| Option | Meaning |
|---|---|
| `seed` | Number. The same seed and inputs give the same run. |
| `view` | `'side'` or `'plan'`. Default `'side'`. The solid view uses `'plan'` (the floor plane). |
| `room` | Room JSON of `phys` (`parseRoom`). Default `makeArena(view)`: a closed 480 x 272 room. |
| `world` | A tile world, when the caller already has one. |
| `spawn` | `{x, y}` of the hero. |
| `enemies` | `[{type, x, y}]`. Types: `killer_particle`, `via_void`, `seu_strike`, `hot_carrier`. |
| `boss` | `true`, or `{x, y, taps: [{x,y} x4], switches: [{x,y}]}`. Puts Latch-up in the room. |
| `stats` | `{fabrication, signal, tolerance}`. Each Fabrication point adds 15 percent to the needle. |
| `hp`, `flasks`, `cells`, `slot` | Starting values of the run. |
| `shake` | `false` turns the screen shake off (`fx.shakeX`, `fx.shakeY` stay 0). |
| `events` | A `core/events.js` bus. Each game event is also sent to it as `game:<type>`. |
| `heroParams` | Overrides for the phys controller. |

It returns `{ view, room, world, rng, run, fx, entities, events, hits, input, hero, boss, tick, step, spawnEnemy, damage, hash }`.

- `step(input)` runs one tick and returns `events` (the same array each tick). `input` has one boolean per button of `BUTTONS`: `left right up down jump attack roll parry heal interact`. The game finds the presses itself. `inputFromCore(input, out)` fills such an object from the engine input (`parry` is `skill1`, `heal` is `skill2`).
- `spawnEnemy(type, x, y)` adds an enemy during the run.
- `damage(entity, row, amount?, fromX?, fromY?)` hurts an enemy, the boss or a prop as the hero does. `row` is a `DAMAGE` id. It returns 0 (no hit), 1 (hit) or 2 (kill). The stat bonus is not added. It asks for no hit stop.
- `hash()` is one number for the whole state, for replay tests.
- `fx.hitStop` and `fx.trauma` are the `phys` fx objects. `fx.shakeX`, `fx.shakeY` are the camera offset of this tick in whole px.

### Coordinates

World px, y down, the same as `phys`. Side view: the hero's `x, y` are the feet (`hero.cx, hero.cy` are the body centre). Plan view: the hero's `x, y` are the centre. Every other entity: `x, y` are the centre. In the side view "up" for an enemy is the screen up; in the plan view it is the far wall. The same enemy code runs in both: the side view adds gravity for the hero, the drops and the beads, and turns the boss rings and the sweep into waves that run along the floor.

### Time

One state of N frames ends on its Nth tick. The tick of the button press counts as frame 1. `entity.t` is the ticks done in the state. `entity.stop > 0` means the entity is held by a hit stop: it does not move and `poseT` does not advance.

### Entities

`game.entities` is a list of pooled objects. `entities[0]` is the hero. Do not keep a reference past the entity's death: the object is used again. `id` is new for each spawn.

Fields for the renderer: `id, kind, type, x, y, px, py` (place before this tick) `, vx, vy, facing` (1 or -1) `, r, w, h, hp, hpMax, pose, phase` (hero only) `, poseT` (ticks in the pose) `, state, tell` (0 to 1, the progress of a telegraph or a hold) `, flash` (ticks left of the hit flash) `, stop, size, a, x2, y2`.

| kind | type | poses |
|---|---|---|
| `hero` | `hero` | `idle run jump fall roll attack1 attack2 attack3 attack_up parry block hurt stun flask death` (`HERO_POSES`). `phase` for attacks: `windup active recover`. For the mirror: `active hold recover`. |
| `enemy` | `killer_particle` | `spawn patrol aggro windup attack recover stuck stagger death`. `stuck`: it missed and sits in the wall. |
| `enemy` | `via_void` | `spawn patrol aggro windup attack recover stagger death`. `size` (0.15 to 1) is its growth. In `attack` its pit is open: `ENEMIES.via_void.pitHalf` px to each side. |
| `enemy` | `seu_strike` | `spawn patrol aggro windup attack recover stagger death`. |
| `enemy` | `hot_carrier` | `spawn patrol aggro windup attack recover stagger death`. |
| `boss` | `latchup` | `spawn idle windup attack recover latched stagger death`. `move` is `rings`, `sweep`, `volley` or `latch`. `gain` 0 to 1, `bossPhase` 1 to 3, `cycles`. |
| `projectile` | `bead`, `carrier_shot` | One pose. `reflected` is true after a parry. |
| `zone` | `seu_mark` | The marked place of a strike. `tell` fills, then the strike lands. `r` is the radius. |
| `zone` | `ring` | Plan view. A current ring: centre `x, y`, radius `r`. |
| `zone` | `wave` | Side view. A ring or a sweep as a wave on the floor: box `w, h`. |
| `zone` | `sweep` | Plan view. A beam from `x, y` to `x2, y2`, angle `a`. |
| `zone` | `column` | The latch-up current column. Radius `r` grows while the supply is on. |
| `prop` | `tap` | A well tap. States `open`, `plugged`. `tell` is the hold (0 to 1). |
| `prop` | `switch` | The supply switch. States `off`, `arming`, `live`. |
| `drop` | `scrap`, `cell` | `amount` is its worth. |

### Events

`game.events` holds this tick's events. The records are used again on the next step: copy what you keep. The first `spawn` events are in `game.events` right after `createGame`, until the first step.

A record is `{ type, tick, x, y, id, src, target, amount, kind }`. `id` and `src` are the id and the type of the entity that did it. `target` is the id of the entity it was done to, or 0.

| type | When | amount, kind |
|---|---|---|
| `spawn`, `aggro` | An enemy appears, sees the hero. | |
| `telegraph` | A wind-up starts. | amount: its frames. kind: the move. |
| `attack` | The wind-up ends and the hit is live. | kind: the move. |
| `swing` | The hero's needle goes live. | amount: 1, 2 or 3. |
| `guard` | The mirror comes up. | |
| `hit` | The hero's hit lands. | amount: damage. kind: `immune` when it did nothing. |
| `kill` | An enemy or the boss dies. | |
| `hurt` | The hero is hit. | amount: damage. kind: `blocked` or empty. |
| `parry`, `block`, `dodge`, `reflect` | The mirror or the roll worked. | |
| `hitstop` | A freeze was asked for. | amount: ticks. kind: `tiny light heavy kill`. |
| `shake` | Trauma was added. | amount: trauma. kind. |
| `roll`, `jump`, `land`, `flask` | Hero moves. `flask` is the tick the flask heals. | |
| `stun`, `lodge`, `shake_off` | The hero is stunned; a carrier sits in the hero; the hero rolls it off. | |
| `stick`, `defect` | A killer particle hits a wall; a stuck one becomes a defect. | The integrator changes the tile. |
| `scar` | A hot carrier hits a wall. | The place on the wall. |
| `strike`, `fizzle` | An SEU strike lands; it ends with no strike. | The integrator flips the tile. |
| `pit:open`, `pit:close` | A via void opens or closes its pit. | amount: the width in px. |
| `shot`, `impact` | A projectile, ring or wave starts; a projectile ends. | kind: its type. |
| `drop`, `pickup` | Scrap or a cell falls; the hero takes it. | amount, kind `scrap` or `cell`. |
| `tap` | A well tap is plugged. | amount: the gain after it. |
| `latch` | The boss latches. | |
| `powercycle` | The supply was cycled. | amount: the count. |
| `boss:phase` | A new boss phase. | amount: 2 or 3. |
| `reward` | The boss dropped its reward. | kind: `tunnel`. |
| `hero:death`, `run:end` | | `run:end` kind: `dead` or `won`. amount: cells. |

### Hero (numbers in `HERO`, `damage.js`)

- Needle combo: three hits. Wind-up, active, recover frames: 4/3/8, 4/3/8, 6/4/14. Damage 12, 12, 24. A press in the last 10 frames of a hit (from frame 3) chains to the next. A roll cancels a hit from frame 2 and a jump from frame 4. After the third hit, or when the window passes, the combo starts again.
- Roll: the phys roll. 24 frames, i-frames on frames 3 to 15. It avoids every hit whose `DAMAGE` row has `roll: true`.
- Mirror: the first 12 frames of a press are the parry. A parried hit does no damage and goes back at 70 percent (`reflect`). A projectile flies back. The enemy is staggered. Held longer, the mirror blocks: the hero takes 30 percent. Rows with `parry: false` go through both.
- Hurt: 12 frames with no control, a knock back, then the phys hurt i-frames. Stun (from an SEU strike) is 20 frames. Round 10: the hero's i-frames after a hit are `HERO.hurtIframes` (40).
- Mouse aim (round 10): `game.input.aimX`, `aimY` (room px) and `aimAge` (ticks; the shell sets -1 on a left click). An attack that starts within `HERO.aimTicks` swings toward the point: side left or right, or up when it is more than `HERO.aimUpPx` above the hero's middle; plan toward it. Held keys win. `inputFromCore` counts a button that went down and up between two ticks for that tick. The side swing box reaches `HERO.swingTop` px above the feet. Parry (round 10): `HERO.parryWindow` 16, `parryRecover` 6; `reflectDamage(amount)` is `max(amount, HERO.parryMin) * HERO.reflect`; a parry sets `hero.riposteT` to `HERO.riposteTicks`, and the next attack (`hero.crit`) does `HERO.riposte` times the damage with the heavy row.
- Play feel (round 10): `DROPS[type].heart` is the chance that a killed foe drops a `heart` drop (none while `game.boss` is set). A pickup calls `hero.heal(HERO.heart)` and emits `pickup` with kind `heart`. An untaken heart goes after `HERO.heartLife` ticks. `hero.blinkLeft` counts the hurt i-frames; the side view hides the hero on alternate 4 tick steps while it runs. `views/actors.js` draws a number for each `hit` and `kill` (cream) and `hurt` (red, with a minus) event (`NUM`).
- Round 11: `BUTTONS` has `shoot` (core action `shoot`: KeyX, KeyO, mouse button 1, pad 7; a touch extra). A press sends a `bolt` projectile (team 0, `DAMAGE.hero_shot`) by `HERO.shot` (`cool`, `max`, `speed`, `life`, `r`); `hero.shotCool`, `hero.shotT`, `run.shots`. The side hero moves with `HERO.move` over `SIDE` (`createGame({ heroParams })` still wins). An enemy spawn entry with `simple: true` makes a `STRAY` foe of `killer_particle` or `hot_carrier` (`e.simple`): no wind-up, touch damage `DAMAGE.stray_touch`.
- Round 11 doors: in the side view the shell enters a hatch or a port on `interact` or on `up` pressed with the hero on the floor. A hatch counts as near within `DOOR_REACH` (18) px of its middle.
- Death: at 0 Integrity. The run ends with `dead` and the scrap is lost. The cells stay.
- Flask: 2 per run. 36 frames; the heal of 40 comes on frame 24. A hit before that loses the drink, not the flask.
- Hit stop: `tiny 1, light 3, heavy 6, kill 8` ticks, on the attacker and the victim only. Screen shake: trauma `light 0.3, heavy 0.5, kill 0.8`.

### Hit boxes (`hit.js`)

Shapes: `BOX` (centre, `w, h`), `CIRCLE`, `RING` (radius `r`, thickness), `SEG` (a thick line). `setBox`, `setCircle`, `setRing`, `setSeg` fill a shape; `overlaps(a, b)` tests two. `createHitSystem()` holds the pooled hit boxes of one tick. A hit box has a `serial`: one serial hurts one target one time. Each entity has one hurt box, `entity.hurt`. Helpers on the tile world: `pointSolid`, `lineOfSight`, `floorBelow`, `moveCircle`, `pushOut`.

Poise: a light hit staggers an enemy only outside its wind-up and attack. A heavy hit (the third) and a parry always stagger. The boss and the props never stagger from a hit.

### Enemies (numbers in `ENEMIES`, `enemies.js`)

Each one spawns for 30 ticks (no hurt box), patrols, sees the hero, winds up with a tell, attacks, recovers.

| Enemy | hp | Tell | Attack | How to beat it |
|---|---|---|---|---|
| `killer_particle` | 45 | 24 frames; the line is locked on frame 18 | A straight dash, 250 px/s for 22 ticks. It does not turn. | Step off the line or roll through. Parry it. It sticks in a wall for its recover. Left stuck for 5 s it becomes a defect. |
| `via_void` | 70 | 30 frames | It opens a pit under itself for 3 s and throws 5 beads. It grows over 6 s. | Do not stand in the pit (no roll, no parry). Parry a bead back. |
| `seu_strike` | 60 | 36 frames; a mark on the hero's place | 3 strikes, 10 frames apart, radius 26. A strike stuns for 20 frames. It also hurts enemies (half damage). | Leave the mark or roll. It cannot be parried. Hit it in its long recover (80 frames). |
| `hot_carrier` | 40 | 18 frames; the line is locked on frame 12 | A fast dart, 300 px/s, 2 wall bounces. A hit lodges in the hero: slow for 2.5 s, a roll shakes it off. | Parry or roll the dart. |

### Latch-up (numbers in `BOSS`, `boss.js`)

The real fault: two parasitic transistors (a PNPN thyristor) feed each other. Once the loop gain reaches 1 the structure latches, the current runs away, and only taking the supply off ends it.

- 900 hp. The slabs take half of a hit. In the stagger a hit is whole. While it is latched a hit does nothing.
- `boss.gain` is the loop gain, 0 to 1. Phase 1 (trigger): a slow leak. Phase 2 (regeneration) and phase 3 (runaway): the gain grows faster the higher it is. A ring that hits the hero adds 0.06. A parried ring takes 0.06 off. More gain: the boss attacks sooner and hits up to 50 percent harder.
- Well taps: 4. Stand on one for 120 ticks and the gain falls by 0.25. A hit, or leaving, starts the hold again. A plugged tap opens again at the next power cycle.
- At gain 1: a 40 frame tell, then `latched`. The current column grows (radius 30 to 70). It cannot be rolled or parried. The supply switch is live 30 ticks later.
- Power cycle: hit the live switch, or press `interact` within 24 px. Gain 0, taps open, the boss is staggered for 240 ticks.
- Each phase keeps its last hit points (70 percent, 35 percent, 1 hp) until its power cycle. At that floor the gain runs away fast. So the kill takes three power cycles or more.
- Moves: phase 1 current rings (3 rings; roll through or parry; the round 6 numbers are in "Round 6: game events and HUD"). Phase 2 adds the sweep (no parry) and hot carrier adds (2 at most). Phase 3 adds the volley (parry it back).
- Death: 10 KGD cells, 20 scrap, `run.reward = 'tunnel'`, `run.status = 'won'`.
- Side view: 2 switches on the left and right walls, taps on the floor, rings and sweep as floor waves (jump or roll). Plan view: 1 switch at the far wall, taps in the corners.

### Run state (`game.run`)

`seed, slot, view, tick, status` (`playing`, `dead`, `won`) `, cleared` (no enemy left) `, hp, hpMax, flasks, flasksMax, cells, scrap, scrapLost, kills, killsBy{type}, swings, hitsLanded, damageDealt, damageTaken, parries, blocks, dodges, rolls, stats, weapon, shield, bossPhase, bossCycles, bossGain, reward`. It is plain data: the save and the HUD read it.

### Damage and drop tables (`damage.js`)

`DAMAGE[id]` is `{ amount, stop, shake, knock, stagger, parry, roll }`. `stop` and `shake` are kinds of the fx module. Rows: `hero_light1 12`, `hero_light2 12`, `hero_heavy3 24`, `reflect`, `particle_dash 14`, `carrier_dart 15`, `seu_strike 16`, `void_bead 10`, `void_pit 12`, `boss_ring 8`, `boss_wave 21` (round 6: the ring as a floor wave in the side view), `boss_sweep 14`, `boss_volley 10`, `boss_column 20`. `DROPS[type]` is `{ scrap: [low, high], cell: chance, cells: count }`. `heroDamage(id, stats)` adds the stat bonus.

### Bot (`bot.js`)

`createBot({ skill, seed })` gives `{ act(game) }`, which returns an input for `step`. `skill` 0 to 1 sets the reaction delay (18 to 4 ticks) and the chance to read a tell (50 to 98 percent). From 0.7 it parries. From 0.5 it uses the well taps. It is a test tool: it reads the game state, not the screen.

Win rates, 20 seeds, `node qa/hairline/game.bot.test.mjs`: each enemy as a pack of three, 20/20 at skill 0.25 and at 0.9 in both views (the novice takes about 1.5 to 3 times the damage). Latch-up after the round 6 retune: see "Round 6: game events and HUD".

### Not done

- No picture. The views do not draw these entities yet and no sound is wired.
- The solid view has no own mapping. Use `view: 'plan'` and project the floor plane.
- Tile changes are events only (`strike`, `pit:open`, `pit:close`, `defect`, `scar`). The game does not edit the room.
- No Tj heat, no Charge, no items (ECC, decap) and one weapon only.
- The enemy packs do not tell the two bot skills apart by win rate, only by damage taken.
- A well tap is a weak choice for the player: it only delays the latch, and each phase needs its latch.
- `trauma.add` with a direction and the `trauma.shake` getter of `anim/fx.js` make one small object per call. The game reads `shake` only while the trauma is above 0.

## Round 5: UI and input (`ui/`)

Import from `ui/index.js`. The UI is not wired into `views/game.js` yet. `ui/demo.html` is a working host (`?screen=title|play|pause|codex|controls|settings|death|recap&ui=1|2&touch=auto|on|off&extra=1&test`). Tests: `node qa/hairline/ui.test.mjs` (40) and, with the server, `NODE_PATH=qa/browser/node_modules node qa/hairline/ui.e2e.mjs` (16 checks; `ONLY=screens,hud,game,keys,save,pad,touch`, `SHOTS=<dir>`).

### How it draws

There is no overlay pass. The UI adds `rbox` records to a view's frame: flat ramp `[c, c, c]`, mask `['noglow', 'noshadow']`, height 60, z 1990 to 1999, at whole pixels from the camera's top left. The colours come out exact under coloured lights, with the lighting module and with the built-in pass (checked in the side, plan and solid views). All colours are SHARED palette colours, so they are in every biome palette (`UI_COLORS`). Records are pooled. Text for a screen is built in `open()`; a frame makes no string and no object. The camera zoom must be 1, or the HUD scales with the world.

### Screens (`createUI`)

`createUI({ save, entries = CODEX, showAll = false })` gives:

- `mode` (one of `MODES`: `title, play, pause, codex, controls, settings, death, recap`), `blocking` (the game must not step), `fullscreen` (the UI draws the whole frame), `capturing` (`''`, `'keys'` or `'pad'`: the controls screen waits for the next key or pad button).
- `open(mode, info)`. `info` is `{ run, cause, tier }` for `death` and `recap`. Input is ignored for 2 ticks after `open` (45 on death).
- `step(inp)` once a tick, with `inp = { down: {action: bool}, pressed: {action: bool} }` (`readInput(coreInput, inp)` fills it). Menus use `up, down, left, right`, accept on `jump`, `attack` or `interact`, back on `roll` or `pause`.
- `take()` returns the next command or `null`. Commands are `{ type, id, value }` from a fixed pool of 16: `start`, `resume`, `pause`, `quit`, `restart`, `setting` (`id`, `value`; already stored in `save.data.settings` and written), `bindings` (the bindings changed; rebuild the keymap), `erase` (the save was reset; settings kept).
- `build(out, camX, camY)` pushes the UI's records for a world frame (HUD, pause panel, death band). `draw(renderer, time)` draws a full screen frame itself when `fullscreen`.
- `setHud(state)`, `setScale(1|2)`, `setTouchHint(bool)` (prompts name touch buttons), `setShowAll(bool)`, `unlock(codexId)`, `captureKey(code)`, `capturePad(button)`, `cancelCapture()`, `hud`, `pen`, `entries`.

### HUD

State: `{ hp, hpMax, flasks, flasksMax, cells, scrap, tier, stun, slow, boss: { name, hp, hpMax, pips, gain, latched } | null }` (round 6 added `stun`, `slow`, `gain`, `latched`; see "Round 6: game events and HUD"). `hudStateFrom(run, view, boss, out, bossName = 'LATCH-UP', pips = 3)` fills it from `game.run`. The tier comes from `TIER_OF_VIEW` (`side A, plan B, solid C, lattice D`) and the carrier size from `descent/scale.js` (`TIER_INFO`, `sizeLabel(nm)`). `createHud()` gives `step(state)` (damage trail), `draw(pen, state, sc)`, `reset()`. `hudLayout(sc, state, out)` gives the rectangles for tests.

### Input (`input.js`)

- Bindings data: `{ keys: { action: [code, code] }, pad: { action: [button, button] } }` for `BIND_ACTIONS`. `defaultBindings()`, `cleanBindings(raw)` (repairs any data; `Escape` always pauses), `rebindKey(b, action, slot, code)` and `rebindPad(...)` (a code in use moves from its old action), `keymapOf(b)` for `core/input.js` `createInput`, `keyLabel(code)`, `padLabel(button)`.
- `createGamepad({ getPads, bindings, deadzone = 0.35 })` gives `{ state: { connected, id, actions, ax, ay, last }, poll(), setBindings(b) }`. Standard mapping; the left stick and the d-pad both move.
- `createInputFeed()` gives `apply(input, padActions, touchState)` and `release(input)`. It sets actions on the core input only on a change, so the keyboard, the pad and touch work together. Known gap: letting go on the pad lets go of the same action held on a key.

### Touch (`touch.js`)

`touchLayout(w, h, { extra })` is pure and returns places in CSS px for the `stick` and for `buttons.jump`, `attack`, `roll`, `interact`, `pause` (and `skill1` parry, `skill2` flask with `extra`). Every target is 44 px or more (`MIN_TARGET`). In portrait the controls sit under the picture (checked at 390x844 and 320x568); in landscape at the two sides (844x390, 568x320). `createTouchControls({ root, win, mode: 'auto'|'on'|'off', extra, onChange })` adds `#hl-touch` with `[data-control]` elements and gives `{ state: { left, right, up, down, jump, attack, roll, interact, skill1, skill2, pause, ax, ay }, el, visible, mode, setMode, layout, release, rects, dispose }`. With `auto` it shows only when `isTouchDevice(win)` is true. The stick has 8 directions.

### Save (`save.js`)

`createSave({ storage = localStorage, key = SAVE_KEY, oldKey = OLD_SAVE_KEY })` gives `{ data, status, error, load(), write(), reset(keepSettings) }`. `data` is `{ v: 2, abilities, hops, ports, codex, settings: { shake, quality, hudScale, touch, volume, bindings }, stats }`; `abilities`, `hops` and `ports` have the shape of the `core/save.js` data. `status` is `new`, `loaded`, `migrated` (from `hairline.save.v1`), `recovered` (bad data; a clean save, the bad text is kept in `error`), `newer` (a later version; it is read as far as known and never written over) or `memory` (no storage; the game still runs). `recordRun(save, run, cleared)` adds a run to `stats`.

### Codex (`codex.js`, `codex-data.js`)

`CODEX` has 36 entries with the ids of BIBLE section 18. Each number carries its `SCALE.md` tag and source line. `entryStatus(e)` and `isUnverified(e)`: an entry with a `U` number shows a red UNVERIFIED mark on its page and in the list (`c_plasma` now). `mergeCodex(base, extra)` lets content data replace or add entries by id. `checkCodex(entries)` returns a list of faults (missing tag, missing source, text too long).

### Wiring recipe

Each tick: `pad.poll(); feed.apply(core.input, pad.state.actions, touch.state); core.input.poll(); readInput(core.input, inp); ui.step(inp); for (let c = ui.take(); c; c = ui.take()) handle(c);` and step the game only when `!ui.blocking`. Each frame: `if (ui.fullscreen) ui.draw(renderer, time); else` add `ui.build(shapes, cam.x, cam.y)` after the view's shapes (the `drawExtras` place). On `keydown`: `if (ui.capturing === 'keys') ui.captureKey(e.code)`. On the `bindings` command: make the core input again from `keymapOf(save.data.settings.bindings)` and call `pad.setBindings`.

### Not done

- Not connected to `views/game.js`. Volume is stored but drives no sound.
- No real phone, real gamepad or real GPU run: touches are CDP touch events and the pad is a stand-in object, in SwiftShader.
- Garbage is checked by pool sizes, not by a heap measurement.
- `[B]` numbers are shown as textbook values, not re-checked. BIBLE says an unverified entry stays hidden; here it shows with a mark.

## Round 5: audio (`audio/`)

Owner: audio builder. Files: `audio/` (`index.js`, `engine.js`, `sfx.js`, `events.js`, `voices.js`, `notes.js`, `shrink.js`, `demo.html`). Tests: `qa/hairline/audio.test.mjs` (35, node), `qa/hairline/audio.e2e.mjs` (88 checks, browser). Bench: `/hairline/engine/audio/demo.html`.

All sound is made in the browser with the Web Audio API. There is no sample file and no library. `sfx.js`, `events.js`, `voices.js`, `notes.js` and `shrink.js` are pure and run in node. Only `engine.js` touches an `AudioContext`. Nothing in the game imports `audio/` yet: the integrator wires it (see "Wiring" below).

### Use

```js
import { createAudio } from './audio/index.js';
const audio = createAudio({ strict: test, volume: { master: save.settings.volume / 10 } }).attach(window);
const unbind = audio.bind(core.events, { scale: () => (descentRuns ? frame.hud.nmPerPx : 0) });
audio.listener.on = true;                 // then each tick: audio.listener.x = the world x of the middle of the screen
audio.play('parry');                      // or by hand
```

`createAudio(opts)`: `strict` (an unknown effect or song name throws; else it is silent and counted), `volume: { master, music, sfx }` (0 to 1; defaults 0.8, 0.7, 0.9), `muted`, `seed` (of the random detune; it never touches the game rng). For tests: `AudioContext`, `window`, `document`, `timer: false`.

| Call | Meaning |
|---|---|
| `attach(target = window)` | The first key, tap or click on the target starts the sound. It also listens for the page hiding and showing. Returns the engine. |
| `start()` | The same by hand. Call it inside a user gesture. Returns false with no Web Audio. |
| `play(name, opts?)` | Play an effect of `SFX`. `opts`: `{ gain: 0 to 2, rate: pitch factor, pan: -1 to 1 }`. Returns a copy id above 0, or 0 when nothing sounded (not started, hidden, muted, over a limit). |
| `event(name, record)` | Play what the event table says for a bus event. `bind` calls it. |
| `bind(events, { scale })` | Listen on a `core/events.js` bus for every name of `EVENT_SFX`, and on `tick` for the shrink tone. `scale()` gives the nm per px of the descent picture. Returns the unbind function. |
| `music(id)` | `'package'`, `'die'`, `'transistor'`, `'boss'` or `null`. The old song fades for 0.5 s, then the new one starts. |
| `setBed(viewOrId)` | The bed of a view (`side` package hum, `plan` die floor, `solid` transistor). It plays unless the boss theme is on, and it comes back after it. |
| `setIntensity(1..3)` | The layers of the boss theme: the boss phase. |
| `shrink.start(nmPerPx)`, `shrink.update(nmPerPx)`, `shrink.stop()` | The shrink tone. `shrink.active`, `.ticks`, `.octaves`, `.lastTick`. |
| `set({ master, music, sfx, muted })` | Volumes 0 to 1 and mute. |
| `setHeld(bool)` | Stop all sound (the context is suspended) until it is released. |
| `stopAll()` | Cut every effect voice. |
| `update()` | One pass of the music scheduler. A 25 ms timer calls it; a loop may call it too. |
| `meter('out' | 'pre', out)` | `{ peak, rms, flat }` of the last 2048 samples: the output, or the mix before the limiter. `flat` is the longest run of samples at 0.975 or more. |
| `state()` | Plain data for tests and tools: `context`, `hidden`, `held`, `muted`, `volume`, `song`, `wanted`, `bed`, `intensity`, `step`, `voices`, `live`, `pool`, `counts`, `shrink`. It makes objects: do not call it in the loop. |
| `dispose()` | Take the listeners off and close the context. |

### Engine

- Graph: 12 oscillator voices and 6 noise voices for effects, 6 and 2 for music, 6 sine partials for the shrink tone; then `sfx` and `music` gains, `master`, a compressor, a trim, a soft clip, the `out` gain (mute and fades), the speakers. Two `AnalyserNode` taps: before the limiter and at the output.
- Every node (119) is made once, in the first gesture. A sound only sets `AudioParam` values on a voice that already exists. No node and no object is made per sound, per note or per frame. Both tests count the nodes.
- Start: no `AudioContext` exists before the first gesture. `setBed`, `music`, `set` and the shrink calls before it are remembered.
- Hidden page: on `visibilitychange`, `pagehide` and `freeze` the context is suspended and the scheduler timer stops. A tap, a key or a `resume()` from outside does not wake it. It resumes on show with a 60 ms fade. It works with and without `/arcade/quiet.js`.
- Limiter: a `DynamicsCompressorNode` (threshold -3 dB, ratio 20, hard knee, 3 ms attack). The node adds a fixed make-up gain (Web Audio API, DynamicsCompressorNode processing); `makeupGain()` computes it and the trim takes it out, so play under the threshold passes at unity (measured 0.99 to 1.00). Then a `WaveShaperNode` soft clip: straight to 0.8, a tanh shoulder that ends at 0.98. No output sample can pass 0.98.
- Levels measured in Chromium at the default volumes (peak, 1.0 is full scale): beds 0.26 to 0.36, boss theme 0.59, effects 0.12 to 0.43, a busy boss fight 0.72 with the mix before the limiter at 0.75. Overload (all volumes at 1, big effects at double gain, mix peak 2.7): output peak 0.94, no flat top.

### Effects (`sfx.js`)

An effect is 1 to 4 layers. A layer is an oscillator (sine, triangle, square, sawtooth) or filtered white noise, with a pitch sweep, a filter sweep and an attack, hold and decay.

| Group | Names |
|---|---|
| hero | `step jump land roll swing1 swing2 swing3 flask` |
| combat | `hit kill parry block hurt death zap` |
| world | `pickup pickup_cell ability deny port_charge scale_tick ui_move ui_ok` |
| enemy | `tell_killer_particle tell_via_void tell_seu_strike tell_hot_carrier` |
| boss | `tell_latchup latch powercycle boss_phase` |

- The three swings rise in pitch; the third is longer and has a low body.
- Each tell is as long as the wind-up in `game/enemies.js` (0.4, 0.5, 0.6, 0.3 s). Killer particle: two rising blips and a lock click on frame 18. Via void: a hollow tone that sinks under a rumble. SEU strike: counter clicks that come faster under a thin rising tone. Hot carrier: a short zip up with a crackle.
- Tuned effects (`tuned: true`) use notes of the key, so they agree with the music.

Voice limits (`voices.js`): an effect has `max` live copies (1 to 3). At the limit a `retrig` effect cuts its oldest copy; another one is dropped. An effect starts again only `gap` seconds after its last start (three hits on one tick sound once). With no free voice a layer steals the voice with the lowest priority that ends first, never one with a higher priority than its own. Priorities: 0 step, 1 movement and pickups, 2 swings, hits and tells, 3 parry, hurt, death, port and boss.

### Events (`events.js`)

`EVENT_SFX` maps bus names to effects. The game sends `game:<type>` when `createGame({ events })` gets the core bus.

| Bus event | Sound |
|---|---|
| `step` (the view sends it on a foot plant) | `step` |
| `game:jump`, `game:land`, `game:roll`, `game:flask` | the same name |
| `game:swing` | `swing1`, `swing2`, `swing3` by `amount` |
| `game:hit` | `hit`; `block` when `kind` is `immune` |
| `game:hurt` | `hurt`; `block` when `kind` is `blocked` |
| `game:parry`, `game:block`, `game:kill` | the same name |
| `game:strike`, `game:shot` (carrier shot) | `zap` |
| `game:telegraph` | `tell_<src>` for the four enemies, `tell_latchup` for the boss |
| `game:pickup` | `pickup` (scrap), `pickup_cell` (cell). `game:tap`: `pickup_cell` |
| `game:spawn` with `src: 'latchup'` | the boss theme, intensity 1 |
| `game:boss:phase` | `boss_phase`, intensity = `amount` |
| `game:latch`, `game:powercycle` | the same name |
| `game:reward`, `game:run:end` | back to the bed (`reward` also plays `ability`) |
| `game:hero:death` | `death` |
| `view:change` | the bed of `record.to` |
| `descent:start`, `descent:end` | `port_charge` and the shrink tone on; the tone off |
| `ability`, `port:locked` | `ability`, `deny` |
| `pause` with `reason: 'contextlost'`, `resume` | sound held, sound released. Another pause reason does not stop the sound. |
| `ui:move`, `ui:ok` (the shell sends them) | `ui_move`, `ui_ok` |

`SILENT` lists the game events with no sound of their own, each with a reason. A test fails when a game event type is in neither table.

### Music (`notes.js`)

- Key: D dorian (D E F G A B C), tonic D1 = 36.71 Hz. `n(degree, octave)` gives a frequency. Every pitched note of the four songs and of the tuned effects is in it.
- A song is tracks of step patterns (16 steps a bar). `'.'` is a rest, a number is a scale degree, `X` and `x` are loud and soft hits for noise and the kick. Each track loops over its own length, so the tracks drift against each other and a bed does not repeat soon.
- `package` (72 bpm): a low saw hum on D with the fifth, a slow bell. `die` (96): a clock tick, a pulse bass, a repeating figure. `transistor` (60): a low sine with a slow beat, single glass notes. `boss` (138): kick, saw bass, stabs; layer 2 adds hat and snare, layer 3 a lead and an alarm.
- Scheduler: a 25 ms timer schedules the steps of the next 0.2 s on the context clock (the look-ahead pattern of Chris Wilson, "A Tale of Two Clocks", web.dev). A note is `setTargetAtTime` calls on the gain of the track's voice.

### Shrink zoom (`shrink.js`)

A Shepard tone (R. N. Shepard, 1964, J. Acoust. Soc. Am. 36): six sine partials one octave apart (D1 to D6) under a fixed raised-cosine loudness curve. All glide down together; a partial that leaves at the bottom comes back at the top, where its gain is 0. The glide is tied to the scale: one decade of zoom is 1.5 octaves (`OCT_PER_DECADE`), with 400 nm per px as octave 0. So the tone falls on the way down and rises on the way up. A `scale_tick` sounds when the ladder marker (the length of 100 px) passes a ladder stop of `descent/hud.js` `LADDER`; the notes go down the key: A5, F5, D5, A4, D4. The first descent (400 to 5 nm per px) passes 10 um and 1 um; the next hops pass 100 nm, then 5 nm. The 70 um stop is above the start of the lead-in, so it never ticks.

### Wiring (requests to the integrator)

1. `public/hairline/index.html`: put `<script src="/arcade/quiet.js"></script>` first in `<head>`. `qa/arcade/quiet.mjs` fails its scan as soon as a script of the page imports `audio/`.
2. `views/game.js`: create and attach the engine, `bind` it to `core.events`, pass `events: core.events` to `createGame`, set `audio.listener.x` each tick, send `step` on a foot plant, send `ui:move` and `ui:ok` from the menu, and call `audio.set({ master: settings.volume / 10 })` when the setting changes.
3. `qa/arcade/quiet.mjs`: the page needs an entry in `PAGES` (the audio builder's report has the line).

### Not done

- No person has listened to it. The tests prove level, pitch, timing and silence, not that it sounds good.
- No ducking of the music under a big effect, no reverb, no stereo width for the music.
- No sound yet for `stick`, `defect`, `scar` and `pit:close` (listed in `SILENT`).
- Not tried on a phone, in Safari or in Firefox. `StereoPannerNode` and `cancelAndHoldAtTime` have fallbacks in the code, not tested.

## Round 5: wiring (`views/game.js`, `views/actors.js`)

The page `/hairline/` is the playable slice: title, side room, print port P1, plan room, print port P2, solid room with Latch-up, death band, lot report, save.

### URL

- No query: the whole game. Save key `hairline.save.v2` (`ui/save.js`).
- `?test`: the round 4 page. No enemies, no UI, no sound, the small core save. Every round 4 hook and check works as before.
- `?test&play`: the whole game with `window.__hl` and manual stepping. More: `start=1` (skip the title), `view=side|plan|solid`, `fit=1` (fit the window as the normal page does), `touch=on|off|auto`, `save=1` (use localStorage), `reset`, `seed=`, `quality=`.

### Flow

- One `createGame` (`game/index.js`) per room. `FOES` in `game.js` places the foes. The run state (`game.run`) is carried from room to room. The fight state of the hero (hp, flasks) is copied by `keepRun()`.
- The game owns the hero body. `view.setDriver(ctrl)` (side, plan) and `view.setDriver(ctrl, ox, oz)` (solid) make the view read position, velocity and facing from the phys controller of the game. `setDriver(null)` gives the body back to the view (`?test`).
- The solid room runs the game as a plan room on the deck: `SOLID_PLANE` is `{ ox: 50, oz: 220, w: 100, h: 440, tile: 2 }`. Game x is deck x minus ox, game y is deck z minus oz. The stack tiles are solid.
- Order of one tick: `core.input.poll`, `stepUI` (menus take the input when they are open), `stepGame` (`game.step(readInput(...))`, events to UI and audio), `view.step`, `actors.step`, transitions.
- Events: `gameEvents()` sends each game event to `audio.event`, to the HUD (`ui.toast`, boss bar) and to the save (`unlockCodex`). `death` opens the death band. A press there opens the lot report (`recordRun`). A press on the report starts a new run in the side room.
- Pattern caches are drawn and can be taken only after the room is cleared (`cachesShown()`).
- A room starts with an empty ramp table (`renderer.setPalette(renderer.paletteId)` in `enterView`).

### View additions

- `view.setDriver(ctrl[, ox, oz])`, `view.clip` (clip name override from the fight state; null means the own choice of the view), `view.flash` (side, plan: hero hit flash 0..1), `view.shakeX`, `view.shakeY` (px, added to the camera), `view.roomData()`.
- `plan.js` exports `WALL_H`, `PLAN_TRACES`. `solid.js` exports `SOLID_WIRES`, `SOLID_LEADS`. `descent/target.js` uses them, so the descent target and the room cannot differ.
- `transitions.start(..., { start: [x, y] })` gives the descent the place of the hero. `transitions.nmPerPx()` is the scale of the last drawn descent frame (HUD scale bar).

### Actors (`views/actors.js`)

`createActors() -> { reset(), step(game, dt), build(game, view, out, { ox, oz, tick }), count, animators }`. `build` appends shape records for every foe, shot, hazard, pickup and enemy health bar of the game to `out`. One rig animator per entity id. `clipFor(entity)` and `heroClip(pose)` map fight states to clip names. Flat records (shots, hazard rings, bars) come from a pool. Round 6 changed the boss in the solid room: `bossOnDeck` now draws the `latchup_tq` rig (see "Round 6: enemies and the boss per view").

### Other changes

- `core/input.js`: `input.setKeymap(map)`. It lets every action go, then installs the map. Default keys now have U (skill1, parry) and I (skill2, flask).
- `render/palette.js`: `ROWS` is 128 (was 64). The light module follows (`RAMP_ROWS` in `light/grade.js`). A full room with three enemy types, the HUD and the flat actor colours needs more than 64 rows. The G-buffer stores the row in 8 bits, so no shader changed. `render.test` and `light.math.test` assert the new size.
- `render/index.js`: `renderer.rampCount()`.
- `anim/data/rig_seu_strike.js`, `rig_latchup.js`: a `variants.B1` map, so the rigs use B1 colours in a B1 room. `rig_killer_particle.js`: larger (size 18, 11 spikes, pink underside) to `enemies_sheet.jpg`.
- `index.html` loads `/arcade/quiet.js` first. `qa/arcade/quiet.mjs` has a `hairline` entry in `PAGES`.

### Hooks (`window.__hl`, with `?test`)

Added: `full`, `ui`, `touch`, `pad`, `audio`, `actors`, `store`, `game` (the current game), `bot(n, skill)` (lets `game/bot.js` play n ticks), `hurt(amount)`, `rampRows()`. `state()` adds `ui`, `slot`, `runTicks`, `cleared`, `cachesShown`, `run`, `fighter`, `foes`, `audio`, `touch`. `document.documentElement.dataset.ready` is `'1'` when the page can take input.

### Check

`qa/hairline/play.e2e.mjs` (59 checks; `ONLY=plain,run,touch,audio`, `SHOTS=<dir>`): the plain test page; a scripted run (title, a kill in each view, both descents, damage, death, report, restart, pause); touch layout at 390x844, 320x568 and 844x390 (every control at least 44 px, inside the window, none over another, a touch swings, the stick moves); no AudioContext before a key or tap, sound after it.

### Not done

- (Round 5; done in round 6) Latch-up was not drawn with its rig in the solid room.
- The rig animators allocate per frame (`toShapes` makes new records). The flat actor records are pooled.
- (Round 5; done in round 6) Only `killer_particle` had been redrawn to `enemies_sheet.jpg`.
- One room per view. No doors, no room graph, no elites, no weapons or items beyond the needle and the flask.
- Not run: a real phone, a real GPU, a real pad, listening by a person.

## Round 6: enemies and the boss per view (`anim/data/`, `views/actors.js`)

Each enemy has a rig for every view it is drawn in. The game still knows 4 enemy types and one boss; only the drawing differs.

### Rigs

`VIEW_RIGS` (export of `anim/data/index.js`) maps `type -> { side, plan, solid }` to a rig id. `rigFor(type, view)` (export of `views/actors.js`) reads it and falls back to the type name.

| Type | side | plan | solid | Notes |
|---|---|---|---|---|
| `killer_particle` | `killer_particle` | `killer_particle_top` | `killer_particle_tq` | Ball 13 px, 8 spikes that stand 3 px out (19 px across), outline `#0b0d14`, pink `underGlow` on the lower half. The views differ in where the shine sits. Param `flare`: longer spikes and the `eye`. |
| `via_void` | `via_void` | `via_void_top` | `via_void_tq` | Side: edge-on, the flange 13 px under the origin (the floor). Plan: a round ring with a lit inner wall. Solid: a 2:1 octagon on the deck. Params `grow` (hole size), `open` (hot rim, wind-up), `crack` (rim cracks and two notches). 4 tendrils of 1 px in two bones each (`tl0..3`, `tu0..3`); the `idle_grow` clip sways them. |
| `seu_strike` | `seu_strike_side` | `seu_strike` | `seu_strike_side` | One drawing with a second id: a white ring of 3 px, a white core, 8 rays of 1 px. B1 colours: `#1a1220 #7a52e0 #ff8fb0 #ffffff`. Param `strike`: longer rays and `flashRing`. |
| `hot_carrier` | `hot_carrier` | `hot_carrier` | `hot_carrier` | One rig drawn along +x; actors.js turns it. Round head of 8 px, a straight tail of 3 flat steps (`tail1..3`, to 14, 10 and 6 px behind the centre), an `ember` on the Verlet chain `tailChain`. Param `tailLen` is gone; `flare` shows `flareRing`. |
| `latchup` | `latchup` | `latchup` | `latchup_tq` | `latchup_tq` is new: three-quarter view, about 100 px tall and 70 px wide, 3 legs, 4 layers (`l1..l4`, each a copper drum and a teal flange with rivets, vents and lines), a cap, and the core window. The front rig `latchup` is unchanged. |

`latchup_tq` params: `core` 0.3 to 1 (the size of the core window and the plume), `p2`, `p3` (phase 2 and 3 parts: amber then red lines, more vents, the `seam`), `latch` (white core and plume), `exposed` (green open core), `charge` (white window frame and lines), `gain`. A new param id was needed for the window because `shapes.js` scales a part by any param that is not in its fixed list. Its clips (`LATCHUP_TQ_CLIPS` in `clips_enemies.js`) have the same ids as the front rig's clips, so `clipFor` serves both.

`anim/data/_enemy_common.js` holds the builders the enemy rig files share (`bone part circle oval box ring seg poly oct variant partOf`). A ramp of one slot is written three times, so the renderer draws one flat colour.

The JSON copies in `content/rigs/` are written by `node public/hairline/engine/content/export-rigs.mjs`. Run it after a change to a rig file.

### Actors (`views/actors.js`)

- One animator per entity. When the view changes, the animator is made again for the rig of the new view.
- `HIT_WHITE = 4`, `HIT_RECOIL = 2` (exports). On a hit (`entity.flash` starts at 6) the whole rig is drawn white for 4 ticks, which is 2 frames of 30 fps animation, and stands 2 px away from the hero. For the last 2 ticks it has its colours back and stands 1 px away. This is the same for the 4 enemies and the boss in the 3 views. In the side view the push is along x only.
- A wind-up is white on its first 2 ticks and when `tell >= 0.87`.
- Each tick, actors.js sets rig params from the entity: `crack` on a via void when `hp * 2 <= hpMax`; on `latchup_tq`, `core = 0.3 + 0.7 * gain`, `p2` and `p3` from `bossPhase`.
- `hot_carrier` is turned so its tail is behind its motion on the screen (`px,py` to `x,y`), or behind its locked aim (`tx,ty`) in the wind-up. In the solid view the angle is taken after the 2:1 projection.
- Body shapes have the `noglow` mask, so no halo is drawn over a body.
- `bossOnDeck` (solid view) draws the `latchup_tq` rig with its feet on the deck at the boss position, the vent discs, a filled disc and hoop that grow in the wind-up, and the arcs. An arc is 5 pieces of 2 px in CYAN, each with a core of 1 px in WHITE. Arc count: 0 while open or dying, 4 while latched, otherwise 2 in a wind-up or attack, 1 when `gain > 0.5`, plus 1 in phase 3.

### Check

- `node qa/hairline/enemies.test.mjs`: 16 checks for the rules above (sizes, counts, colours, tail direction, cracks, flash and recoil, wind-ups, the boss size, window, phases and arcs, pooling).
- With the server, `CHROME=<chromium> NODE_PATH=qa/browser/node_modules node qa/hairline/enemies.sheet.mjs` writes `enemies_side.png`, `enemies_plan.png`, `enemies_solid.png` and `boss_rest|windup|phase2|phase3_latched|stagger|hit.png` to `games/hairline/refs/round6/` (`OUT=<dir>` for another folder, `SCALE` default 4).
- `qa/hairline/anim.test.mjs` now expects 14 rigs (it was 8).

### Not done

- In the solid room the room's own stack (`views/solid.js`, `content/rooms.js`) stands behind the boss rig and shows around it. The owner of the solid view should remove or lower it at the boss place.
- The front rig `latchup` (side and plan views) was not redrawn. The boss fight runs in the solid room.
- `seu_strike` and `hot_carrier` use one drawing for all views.
- The rig animators still allocate per frame (`toShapes` in `anim/shapes.js`). The new code in actors.js uses pooled records.
- Compared by eye with `enemies_sheet.jpg` and `boss_latchup.jpg` at 4x in software WebGL. Not run on a real GPU or a phone.

---

## Round 6: game events and HUD (`game/`, `ui/`)

This answers Play 1 to 5 of the round 5 critic review. The game now says where every danger is, and what every hit did. The views draw it. Nothing here draws.

### Attack token (`game.token`, `TOKEN`)

One enemy winds up at a time. `TOKEN = { max: 1, gap: 30, grace: 90 }`.

- No wind-up starts in the first 90 ticks of a room (`grace`).
- An enemy asks with `G.askWindup(e)` and stays in its idle state until it is granted.
- A new wind-up starts 30 ticks or more after the last one started, and 30 ticks or more after the last holder let go (`gap`).
- The enemy that has asked the longest goes first.
- The holder lets go when its state is no longer `windup`. An SEU strike holds the token through its string of strikes.
- The boss asks like the others. Its latch (gain 1) does not ask.
- `createGame({ windups: 2, windupGap: 30, windupGrace: 90 })` changes the numbers. With `windups` above 1 the gap counts from the last start only.
- `game.token` is `{ max, gap, grace, held, holders, lastStart, lastEnd, queueId }` for a debug view.

### Tells (`game.tells`, `tells.js`)

`game.tells` is the list of danger shapes of this tick. Every attack has one. The records are pooled and made again on each `step`: read them, do not keep them. A `telegraph` event has its record in `ev.tell` on the tick it is emitted. A tell is not an event type: `EVENT_TYPES` did not change.

| Field | Meaning |
|---|---|
| `id` | The entity the record belongs to (an enemy, the boss or a zone). |
| `src` | The type of that entity. |
| `owner` | The id of the enemy that attacks. For a zone it is the enemy that made it. |
| `move` | `dash dart pit strike rings sweep volley latch ring wave column`. |
| `shape` | `disc`: `x, y, r`. `ring`: `x, y`, outer `r`, inner `r0`, band width `w`. `line`: `x, y` to `x2, y2`, half width `w`, angle `a`, `turn` +1 or -1 when it will turn. `box`: `x, y` top left, `w, h`. |
| `left` | Ticks until the hit is live. 0 when it is live now. |
| `total`, `age`, `k` | The wind-up length, the ticks since it started, and `age / total`. `age` 0 is the first tick: flash the enemy. |
| `last` | True on the last 4 ticks (`TELL_LAST`) before the hit. Draw the shape white. |
| `live` | True while the shape hurts. |
| `locked` | A line only: the aim no longer follows the hero. |

The records, by `src` and `move`:

| src | move | shape, plan view | shape, side view | Notes |
|---|---|---|---|---|
| `killer_particle` | `dash` | line to the first wall | the same | Follows the hero until `locked`. Half width is the body radius + 1. |
| `hot_carrier` | `dart` | line | the same | As the dash. |
| `seu_mark` | `strike` | disc, r 26 | box, a column down to the mark | `live` on the strike ticks. `owner` is the SEU strike. |
| `via_void` | `pit` | disc, r `pitHalf` | box on the floor | `live` while the pit is open. |
| `latchup` | `rings` | disc, r 30 (`ringDisc`) | box at the boss foot | Between two rings of a string it counts down to the next one. |
| `latchup` | `sweep` | line with `turn` | box | |
| `latchup` | `volley` | line toward the hero | the same | |
| `latchup` | `latch` | disc, r of the column | box, the column | 40 ticks. |
| `ring` | `ring` | ring: `r`, `r0`, `w` on every tick | (the side view has `wave`) | Live. The safe places are inside `r0` and outside `r`. |
| `wave` | `wave` | | box | Live. Jump it or roll it. |
| `sweep` | `sweep` | line, `turn` | | Live. |
| `column` | `column` | disc, r grows | box | Live. No roll, no parry. |

Drawing rule the critic asked for: every tell is a 1 px outline in the biome's danger colour, filled with the same colour as a flat step that grows with `k`, and white while `last` is true. A view needs only `shape` to draw them all.

### Events: new fields

Every event record now has `cx, cy, dx, dy, strength, scrap, cells, tell`. They are 0 (or null) when an event does not use them.

| Event | New data |
|---|---|
| `telegraph` | `tell`: the shape record of this wind-up (valid this tick). `amount` is still the frames, `kind` the move. |
| `hit` | `cx, cy`: the contact point on the enemy's body, on the side the hit came from. `dx, dy`: the unit direction of the hit (from the hero to the enemy). `strength`: `tiny 0.2, light 0.4, heavy 0.7` from the damage row (`STRENGTH`), 0 for `immune`. |
| `kill` | The same `cx, cy, dx, dy`, `strength` 1, and `scrap`, `cells`: what it drops. The `drop` events of the same tick carry the pieces. |
| `hurt` | `target`: the id of the attacker (0 for none). `cx, cy`: the contact point on the hero. `dx, dy`: the direction of the hit. `strength`: 1 for the hit that kills, 0.2 when blocked, else by the row. |
| `stun` | `amount`: the stun ticks. |
| `lodge` | `amount`: the slow ticks. |

An enemy also keeps its last hit: `e.hitX, e.hitY` (the contact point) and `e.hitT` (the tick). The hero has the same three fields.

### Hero states

`game.hero` and `game.run` both have these counts, in ticks, 0 when the state is off: `hurtLeft` (no control after a hit), `stunLeft`, `slowLeft` (a carrier is lodged in the hero), `invuln` (i-frames after a hit). The HUD reads the run.

### Latch-up retune

| Number | Round 5 | Round 6 |
|---|---|---|
| `ringTell` | 24 | 30 |
| `rings` in a string | 3 | 3 |
| `ringGap` | | 60 ticks between two rings |
| `ringSpeed` | | 150 px/s |
| `ringThick` | | 4 px band |
| `ringDisc` | | 30: the ring starts as a full disc of this radius, so standing in the boss is not safe |
| `DAMAGE.boss_ring` | 10 | 8 |
| `DAMAGE.boss_wave` | (used `boss_ring`) | 21, the ring as a floor wave in the side view |

The sweep picks its angle and turn at the start of the wind-up, so the tell shows the true line. A boss move is live on the tick of its `attack` event (it was one tick later).

### Bot and win rates

The bot now sees a ring 70 px ahead, rolls through the band on a chord, waits for the next ring of a string, and keeps off the boss centre. It jumps the floor wave from skill 0.5. It uses the well taps only from 0.7.

`node qa/hairline/game.bot.test.mjs`, 40 seeds, Latch-up, runs that end in a win:

| Room | skill 0.25 | skill 0.5 | skill 0.9 |
|---|---|---|---|
| The shipped solid room (`FOES.solid`, a plan game) | 1/40 | 18/40 (45 percent) | 39/40 |
| Plan arena | 1/40 | 25/40 (63 percent) | 40/40 |
| Side arena | 0/40 | 23/40 (58 percent) | 40/40 |

The test fails when the moderate bot (0.5) wins less than 40 or more than 70 percent, when the order novice, moderate, expert breaks, or when the expert wins less than 90 percent. A run that does not end in 300 s counts as a loss.

### HUD (`ui/hud.js`)

State: `{ hp, hpMax, flasks, flasksMax, cells, scrap, tier, stun, slow, boss: null | { name, hp, hpMax, pips, gain, latched } }`. `hudStateFrom(run, view, boss)` fills `stun` and `slow` from `run.stunLeft` and `run.slowLeft`, and `gain` and `latched` from the boss entity (`boss.gain`, `boss.state === 'latched'`). A boss with no `gain` gets -1 and no meter. `views/game.js` already passes the boss entity, so it needs no change for this.

- **Gain meter.** A 5 px track on the lower edge of the boss bar, 3 px fill. Amber below `GAIN_HOT` (0.8), red from there, with a mark at 0.8. The name row shows the boss name on the left and `GAIN 62%` on the right. Latched: the meter is full and blinks red and cream every 8 ticks, the name is red and the figure reads `LATCHED`.
- **Stun and slow.** Two 9 px icons right of the Integrity box (`hudLayout().status`): an amber bolt for stun and a cyan hourglass for slow. The bottom row of each is a bar of the time left.
- **Damage flash.** A drop of `state.hp` between two `hud.step` calls starts it: the four screen edges are red for `FLASH` (10) ticks, 2 px thick and then 1 px for the last `FLASH_THIN` (4) ticks. `hud.flash` is the ticks left. `hud.reset()` (a new run) does not flash. Scale 2 doubles the thickness.
- **Banner.** `hud.banner(text, color, short, ticks = 150)` or `ui.banner(...)` shows one line in the HUD row, between the status icons and the cells (`hudLayout().banner`). It opens as a flat bar for 6 ticks. `short` is used when `text` does not fit (scale 2). A new banner replaces the old one. `ui.unlock(id)` raises `CODEX: NEW ENTRY` (short `NEW CODEX`) when the entry is new.
- **Layout.** From the bottom: 2 px free for the flash, the gain meter, the boss bar, the name row. The HUD still keeps to the top 30 px and the bottom 24 px (times the scale). `hudLayout` has the new boxes `status`, `banner` and `gain`.
- The demo page takes `&gain=0.9 &latched=1 &stun=40 &slow=90 &banner=1`.
- Pictures: `games/hairline/refs/round6/hud_gain_mid.png`, `hud_gain_hot_flash.png`, `hud_latched.png`, `hud_scale2.png`, `hud_plain.png`.

### Requests to the wiring and views owner

- Draw `game.tells` in the side, plan and solid views with one routine (outline, flat fill that grows with `k`, white on `last`). The Latch-up ring is `shape: 'ring'` with `r`, `r0` and `w` on every tick.
- Use `hit` and `kill` for feedback: a white flash and a 2 px recoil along `dx, dy`, a spark at `cx, cy` sized by `strength`, and `scrap` chips on a kill.
- Use `hurt` (`cx, cy, dx, dy`) for the hero's knock direction and spark. The HUD flash comes by itself.
- Remove `sayAt('CODEX: NEW ENTRY', ...)` in `views/game.js`: `ui.unlock` now shows the banner in the HUD row. `TUNNEL PATTERN LOADED` can use `ui.banner(text, '#7bff9a', 'PATTERN')`.
- The solid room takes the default token (one wind-up). Pass `windups: 2` only if a later room has six or more enemies.

### Check

- `node qa/hairline/game.tells.test.mjs`: 33 tests (token, tells, event data, hero states, pooling).
- `node qa/hairline/game.bot.test.mjs`: 37 tests, with the moderate-bot rule above.
- `node qa/hairline/game.boss.test.mjs`: three old assertions now state the new rule (the ring tell is `BOSS.ringTell`, 30; the side wave does `DAMAGE.boss_wave`, two places).
- `node qa/hairline/ui.test.mjs`: 47 tests. One old assertion changed: "no shape at the bottom with no boss" now first checks that the damage flash is on the bottom edge, waits `FLASH` ticks, and then asserts it.

### Not done

- No view draws the tells or uses the new hit data yet. Until the wiring is done the ring is still invisible in play.
- The novice bot (0.25) wins 0 to 1 of 40 against Latch-up. A first-time player will lose the boss several times.
- A boss fight takes the moderate bot about 85 s of game time. Two of its 40 runs in the shipped room did not end in 300 s.
- The gain meter was checked on the demo page in software WebGL at scale 1 and 2, not in a real fight on a phone.
- There is no setting to turn the damage flash off.
- The banner shows one line at a time. Two unlocks on one tick show one banner.


## Round 6: solid view (`views/solid.js`, `anim/rig_hero_3d.js`, `content/rooms.js` LOOK)

Fixes for the round 5 critic's SOLID 1 to 5 and HERO 2 to 5 in this view. Earlier sections describe round 5; where they differ, this section holds.

### Hero (`anim/rig_hero_3d.js`)

- `HERO3D_SIZE = { w: 24, head: [14, 10, 10], torso: [10, 6, 10], leg: 8, top: 28, antenna: 36, tall: 37, body: 15 }`. The figure is 28 px to the top of the head and 37 px with the antenna (round 5: 26 and 34). The head box is 14 wide, 10 deep and 10 tall, which is 16 px on the screen at its corners and 22 px down its middle column (top face plus front face).
- `readHero3D(pose)` also returns `phase` (-0.5 to 0.5 inside a quarter of the roll) and `lean` (-2 to 2 px: forward in an attack, back when hurt or dying, 1 in the walk).
- `HERO3D_COLORS` has `flash: '#ffffff'` and `off: '#6e5f52'`.
- `build(pose, origin, opts)` and `lights(pose, origin, opts)` take `opts = { facing, zBase, squash, flash, stun, time }`. `flash: true` draws every face white with no emissive. `stun: true` darkens the visor on alternate 8-tick spans of `time` and adds two `stunMark` records (2 x 2 amber) that circle over the head.
- Part ids added: `sole`, `legL`, `legR`, `legGap`, `torsoBase`, `port`, `portLip`, `rivet` (4, on the back), `ventL`, `ventR`, `collar`, `pipe`, `antennaArm`, `tip`, `stunMark`. The antenna is drawn in screen px: a 4 x 2 collar, a 2 px pipe, an elbow, and a 2 x 2 amber emissive `tip` that leans to the facing side. It shows in all four facings.
- Roll: the box is 12 x 14 x 12. The marks on each side slide by `round(phase * 12)` px with the turn, the box rises up to 2 px on its edges, and the visor shows once a turn in every facing.
- All records are pooled. `build` allocates nothing after the first call.

### Room (`views/solid.js`)

- `SOLID_SIDE = { lip: 2, face: 16, foot: 2, seam: 60 }`: the slab side is a 2 px light lip, a 16 px navy face (`LOOK.slabSide`; 1 px shade row, 14 px, 1 px lit row), and a 2 px foot rail. Seams (`sideSeam`, `sideSeamLit`) every 60 px and one `sideRivet` per panel, two on the end face.
- `SOLID_POOL = { x: 0, z: -8, r: 36, sides: 28 }` (round 5: r 50). The pool no longer reaches the deck edges.
- `SOLID_STREAK = { z: 138, skew: -300, bands: [[0, 40], [15, 10]] }`: one streak. `bands[0]` is the band (id `streak`, `#ffd08a`), `bands[1]` its core (id `streakCore`, `#f2e6d0`, ramp `LOOK.deckGloss`). Round 5 had two separate bands.
- `SOLID_BACK = { steps, bands: [84, 164, 232], dither: 2, rings, follow: 0.15 }`: the backdrop is a vertical ramp of the four steps as level bands; `bands` are the first screen rows of steps 1 to 3. Each edge has a 4 px tall checker of 2 px cells (id `backDither`), fixed to the screen in x. `rings` is kept for the descent: three very wide ellipses whose top rows are the band rows. `steps` is unchanged.
- Stack looks: the cap and the two plates use `LOOK.stackGold` (top `#ffb23d`, rim and patch `#ffd36b`, lit face `#f2a24a`, shade face `#d9772c`); the block under the teal sheet stays `LOOK.copper`. The teal sheet uses `LOOK.tealSheet` (6 px of `#2b7b86`) with an emissive `tealCore` line.
- `wireTint` is `#bff8ff` (`LOOK.deckTint`), 2 px each side of the tube.
- `SOLID_WIRES`, `SOLID_LEADS = [14, 74]` and `SOLID_PADS = [-82, -54]` changed: the contact pads (`padWindow`) are on the +x face of the stack, and the near wire ends in a `wireSocket`.
- `SOLID_BOSS_ROOM = { x0: -34, x1: 34, z0: -38, z1: 6 }`: deck in front of the stack with no wire, pad or socket, for the boss rig. `solid.test.mjs` asserts it stays free.
- `view.flash` and `view.stun` (booleans, false after `setDriver`) are passed to the hero as `opts.flash` and `opts.stun`. `views/game.js` does not set `view.stun` yet.
- Frame cost: about 1226 shape records (round 5: 497), mostly the 726 dither cells; CPU median 0.8 ms per draw against 0.7 ms under SwiftShader.

### LOOK ramps (`content/rooms.js`)

`deckTint` (now cyan), and new `deckGloss`, `slabSide`, `stackGold`, `tealSheet`. All hexes are in B1 or the shared palette. B1 has no blue navy, so the slab side is the grey-violets `#2b2536` and `#433c50`.

### Check

- `node qa/hairline/solid.test.mjs` (17 tests). Changed round 5 assertions: backdrop rings became level bands with dither cells; the side wells became the navy face, lip, seams and rivets; the pool is smaller and inside the deck; two streak bands became one band with a core; cap tones moved to gold; the wire tint is `#bff8ff`; four drops instead of two.
- With the server: `NODE_PATH=qa/browser/node_modules node qa/hairline/solid.e2e.mjs` (10 checks; `SHOTS=<dir>` keeps the pictures). Pictures: `games/hairline/refs/round6/solid_*.png`.

### Not done

- The small grey box in the lower left corner in play is Latch-up's supply switch (`FOES.solid.boss.switches` in `views/game.js`), drawn as flat upright boxes by `prop()` in `views/actors.js`. It is a gameplay prop outside this module and is still there.
- The needle arc is drawn by `views/actors.js`; the hero only leans into the attack.
- The descent draws `SOLID_BACK.rings`, so its far layer has the bands without the dither.
- Checked under SwiftShader only, not on a real GPU.

## Round 6: plan view (calm floor, painted shadows, wedges, pool, frame, hero)

Files: `views/plan.js`, `anim/tq.js`, `anim/data/rig_hero_top.js`, `content/rigs/hero_top.json`, `core/config.js` (B1 only). Tests: `qa/hairline/plan.test.mjs`, `plan.e2e.mjs`, the plan blocks of `views.test.mjs` and `views.e2e.mjs`. Pictures: `games/hairline/refs/round6/plan_*.png`. Where this section differs from "Round 5: plan view", this section is the rule.

Palette
- B1 has 28 colours (was 26). New: `#524a60` (the lit floor step) and `#62504f` (the warm floor step under the hero). `core.test.mjs` asserts 28 for B1 and 24 to 26 for the other biomes.

Floor and light (`PLAN_LOOK`, `PLAN_ZONES`, `planZone`)
- Two floor tones: the base floor `#433c50` and one lit zone `#524a60`. `PLAN_ZONES.mid` is the floor inside the frame and `PLAN_ZONES.cen` is the lit zone: an octagon `[x0, y0, x1, y1, chamfer]` whose 45 degree edges are drawn as 1 px steps. `planZone(x, y)` returns 0 off the floor, 1 on the base floor, 2 in the lit zone.
- `PLAN_LOOK` ramps: `floor`, `floorLit`, `shade` (the painted shadow, `#2b2536`), `pool` (`#62504f`), `wedge` and `glow` (`#2b7b86`), `traceShade`. `floorOut`, `floorMid` and `floorCen` are kept with their round 5 values only because the descent module reads them. Do not use them in new code.
- There is no dither on the floor. The only dither in the view is the last row of each lamp wedge.

Shadows (`PLAN_KEY`, `PLAN_SHADOW`, `planShadows`, `view.shadows()`, `view.inShadow(x, y)`)
- Wall, bay and block shadows are painted records, not marched. `planShadows(room)` returns one polygon per caster (the frame as one 8 point polygon, each bay and block as a hexagon), each thrown `PLAN_SHADOW` = 24 px left and 24 px down. They share one flat colour and one z (-56), so shadows that touch are one shape. Their slanted edges move 1 px per row.
- All wall records carry the `noshadow` mask, so the key light does not draw a second shadow from them.
- `PLAN_KEY.maxLength` is 16 (was 30). The marched key shadow is now only for the hero and enemies; its stride is 1 px on High and Medium and 2 px on Low.
- `view.shadows()` returns the polygons. `view.inShadow(x, y)` is true for a floor point in a painted shadow. Neither allocates.

Lamp wedges (`PLAN_LAMPS`, `PLAN_WEDGE`, `view.lamps()`)
- 8 lamps: 4 on the top and bottom walls, 4 on the chamfers. Each throws a wedge on the floor, 18 px wide at the wall and 26 px at the far end, 16 px long (`PLAN_WEDGE = { near: 9, far: 13, len: 16 }`), in one flat teal `#2b7b86`. The 16th row is a 1 px checker. Wedges are drawn after the shadows (z -52), so a wedge in a wall shadow keeps its colour.
- No lamp is under the HUD panel (taken as 146 by 26 px at the top left). The top-left chamfer lamp moved 5 px down-left along its chamfer and the first top-wall lamp is at x 186.

Hero pool and visor light (`PLAN_POOL`, `PLAN_GLOW`)
- One disc of radius 30 px under the hero in `#62504f`, hard edge, record id `pool`, z -55. The hero's key shadow falls on it in `#2b2536`.
- `PLAN_GLOW[facing8]` is `{ x, y, pts }`: a 2 px teal bar on the floor ahead of the hero for each of the 8 facings (8 by 2 px on the axes, a 1 px stair on the diagonals). Record id `visorGlow`, z -50, `noshadow`.
- Both records are made once and moved each frame.

Frame (`PLAN_TILES`)
- `PLAN_TILES` is the list `[x0, y0, w, h, kind]`. Along the top and bottom walls the tiles come in groups of 25, 52 and 25 px (pitch 108), along the sides 26, 54 and 26 px (pitch 112): every third tile is a wide one. The ledge on the top and right walls is in shade (`#3a1d10`), on the bottom and left walls lit (`#6b3216` with a light riser line).

Hero rig (`anim/tq.js`, `rig_hero_top`)
- The outline is the palette slot `LINE`: `#3a1d10` in B1 (rig `variants.B1`), `#6e5f52` otherwise. Outlined parts carry `outline: 'LINE'`. The bezel, the slots and the arm gap stay `#1a1220`.
- `TQ_LEG = { w: 3, h: 4, side: 2 }`: legs are 3 px wide and 4 px tall on a full-width sole. In the side facings the leading leg is offset 2 px.
- The two `VISOR` rows that show the back (turn 3, the diagonals away from the camera: facings 5 and 7; turn 4, the back: facing 6) were redrawn: a 2 px cyan sliver in a bezel at the edge, the ear slot and one vent on turn 3; two tall vents and a 4 by 2 px port on turn 4. The 8 facings are 8 different pictures (`plan.e2e.mjs` checks this).
- A 1 by 6 px `rim` part (z 58) lights the head edge on the key side when the bezel does not reach that edge.

Not done
- The corner blocks of the frame were not enlarged.
- The rim light is on the key-light side. It does not follow the nearest lamp.
- On Low quality the hero's marched shadow has 2 px steps.
- The descent module (`descent/target.js`, `descent/colors.js`) still holds its own copy of the round 5 lamps, tiles and floor tones, so the last frame of a descent into the plan room does not match the room exactly.
- The attack arc and the hurt and stun poses of the top-down hero were not changed.

## Round 6: side view (`views/side.js`, `anim/data/rig_hero_side.js`, the `demo_side` room)

Fixes for the round 5 critic: side items 1 to 5 and hero items 2, 4 and 5. The picture is checked by `qa/hairline/side.test.mjs` (22) and `qa/hairline/side.e2e.mjs` (21). Pictures: `games/hairline/refs/round6/side_*.png`.

### Hero outline

- The rig's `LINE` slot is `#6e5f52`, a colour of the shared set, so the rig draws the same in every biome palette. The rig has no `variants`. The descent draws this rig as it is.
- `HERO_LINE = '#6e5f52'` (export). `HERO_WARM = { BROWN: '#6b3216' }`: the side view swaps only the brown trim. `heroRamps(rig)` now holds only the parts whose ramp has the brown slot (11 parts; it was every outlined part).
- The bezel, the slots and the gripper notch stay `#1a1220`. A detail with no outline keeps `#1a1220` as its first ramp step.
- `content/rigs/hero_side.json` is written again from the rig (only this file).

### Fields the shell sets on the view

| Field | Type | Meaning |
| --- | --- | --- |
| `view.clip` | string | As before. `'attack1'`, `'attack2'`, `'attack3'` also start the arc. `'stun'` is the same as `view.stun > 0`. |
| `view.flash` | boolean | As before, the shell may blink it. The view starts ONE hit on the first tick it is true after 3 ticks or more of false: the whole rig is `#ffffff` for `HURT.white` (2) ticks, then the body leans back for `HURT.ticks` (12) ticks. Later blinks of the flag in the same hit draw nothing. |
| `view.hitDir` | -1, 0, 1 | New. The way the hit pushes the hero (the sign of the knock-back speed). 0: away from the facing. Read when a hit starts. |
| `view.stun` | number | New. Over 0 while the hero is stunned (ticks left, or any positive number). |

`setDriver` and `setup` reset all four. `state().hero` has three more fields: `stunned` (boolean), `hurt` (ticks of lean left), `white` (boolean).

### Swing, hurt and stun

- `SWING[clip] = { on, frames, hold, r, a0, a1, lean, w }` for `attack1`, `attack2`, `attack3`. The arc shows for `frames` (3) clip frames from clip frame `on` (the clip's `hit_on`), two ticks each at 30 fps. The tip moves on a circle of `r` px round the shoulder (`SHOULDER`, from the feet) from angle `a0` to `a1` (degrees, 0 is forward, negative is up). Each frame adds one piece; a piece is a `poly` of 6 points. `w` is the width of a piece at an age of 0, 1 and 2 frames. Colours by age: `SWING_COLORS = ['#e8ffff', '#5ff3ff', '#3fe0ff']` (shared colours). The needle is the last `NEEDLE_LEN` (14) px of the line from the near hand to the tip, and stays `hold` frames after the arc.
- `attack3` is the large hit: `r` 29 (21), sweep 195 degrees (150), widths 6, 4, 2 (4, 3, 2), lean 3 (2).
- Lean: the view moves the hero's records in three rigid blocks. The head block moves `lean` px, the torso and the arms `trunc(lean / 2)`, the legs stay. The clips are not changed (the 3D rig shares them).
- `HURT = { white: 2, ticks: 12, lean: 4 }`. The knock-back lean is `ceil(lean * left / ticks)` px toward `hitDir`. No rim and no arc is drawn over a white frame.
- `STUN = { period: 16, on: 4, drop: 2, marks: 2, radius: 9, y: 39 }`. While stunned the clip is `idle`, the head block hangs `drop` px and sways 1 px, the visor is `#1a1220` with a `#6e5f52` bar and no glow, and it is lit for the last `on` ticks of every `period`. The hero's visor light is left out of the frame's lights while the visor is dark. Two plus marks (`#ffb23d` arms, `#fff3c8` centre) circle `y` px over the feet. Record ids: `stunMark0h`, `stunMark0v`, `stunMark0c`, `stunMark1h`, ...
- The arc, the needle, the marks, the rim and the plus parts of motes are records made once and reused.

### Room

- `BAND = { x, w: 120, core: 60, y0, y1, dither: 2 }`: one vertical band of light on the back wall under the lamp. A row of the wall has three flat steps: `WALL[1]` wall, `WALL[2]` band, `WALL[3]` core. The ceiling band and the skirting are `WALL[0]`. The radial glow of round 5 is gone. At each of the four step edges the two columns outside the edge are a checker (372 `poly` records with `dither: true`). No other dither.
- The lamp (`rooms.js`, `demo_side`): `fall: 1, edge: 200`, pool radius 64, depth 6. One cone with three flat steps along its length: `#2b7b86` under the lamp, `#1f5a66`, then `#1a4350`, which ends on the stage. The renderer can draw one pixel of the next step at each side edge.
- `STAGE = { x, y, w: 192, face: 14, lip: 3, rings, side, bands, deck }`: a round drum. The top is a flat ellipse 14 px high made of `rings`: `rim` `#d9772c`, `grooveA` `#a2501f`, `mid` `#f2a24a`, `grooveB` `#a2501f`, `inner` `#ffd08a`. Each is a `poly` of 8 points with a ramp of one colour, so no lamp draws circles on it. The side is `bands` (half width, colour) from `#f2a24a` on the axis to `#6b3216` at the ends, with a bottom edge 4 px lower in the middle, a `#3a1d10` underside, six panels (`#0c1c26`) that get narrower toward the ends, and two rows of rivets. Stage records carry `stage: <name>` (`rim`, `mid`, `inner`, `grooveA`, `grooveB`, `lip`, `band`, `under`, `panel`, `rivet`, `bolt`, `shade`). `ovalAt(hw, hh, dx)` and `ovalPts(hw, hh)` give the ellipse.
- `ORBS` is 14 entries `[x, y, d, tone]`, 10 to 16 px, in piles: four on each side of the stage, three at each tower. `ORB_TONES[tone] = { rim, body, glint }`. An orb is a rim disc, a body disc 4 px smaller and 1 px up and left, and a 2 x 1 glint. Records carry `orb: <index>`.
- `MOTES = { every, life, warm, k: 0.35 }`. A mote is a point, or a plus 3 or 5 px across with 1 px arms and a lighter centre, on whole pixels. `k` is under the halo threshold, so no mote has a ring. The extra records of a plus carry `plus: 'v'` or `plus: 'c'`.
- `TOWER = { base: 4 }`, `DECK_BASE = 5`, `PLATFORM_LIP = 6`: the towers are one ramp step darker than the deck.
- Cost: about 1,330 shapes a frame (860 in round 5), 8 draw calls. The added shapes are in the cached static batches.

### Requests to the wiring owner (`views/game.js`, `views/actors.js`)

1. In `stepGame`, set `v.stun = h.stunLeft` and `v.hitDir = Math.sign(h.hitX)` on the side view each tick. Until then the stun pose and the direction of the knock-back do not show in play (the knock-back falls back to away from the facing).
2. In `heroFx`, do not draw the level needle bar in the side view: the view draws the needle and the arc. Keep the bar of an attack aimed up (`h.aimUp`): the view has no upward arc yet. `h.hitX` is the direction from the attacker to the hero, which is the push direction `view.hitDir` wants.

### Not done

- The outline `#6e5f52` is also the grey of the shell's thin bands, so those bands join the line.
- The dim step of the cone is the colour of the band's core: inside the core the cone has no edge in its last third.
- An attack aimed up has no arc of its own in the view (the arc is always the forward sweep).
- Not checked on a real GPU or a phone.

## Round 6: render, light, shape pools, phys (`render/`, `light/`, `anim/shapes.js`, `anim/tq.js`, `anim/animator.js`, `anim/pool.js`, `phys/plan.js`)

Every call of round 5 still works. A caller that changes nothing gets the same picture, with two changes: polys sit on the pixels their points say (below), and a key shadow longer than 16 px has finer edges.

### Mask flags: `receive` and `glowover`

`MASK_BITS = { none: 0, outline: 1, noshadow: 2, occluder: 4, noglow: 8, receive: 16, glowover: 32 }` (`render/shapes.js`, also exported by `render/index.js`).

- `receive`: use it with `noshadow`. The shape still casts no key shadow, and it is darkened where a key shadow falls on it. `noshadow` alone is as before: the shape casts nothing and is never darkened. The shadow test starts at the shape's own `height`, so give the hero a `height` under the casters that should shade it (a hero of height 6 is shaded by a 24 px block and not by a 4 px kerb).
- `glowover`: put it on the lamp shape (the emissive one). Its halo is then drawn on `noglow` shapes too, at full strength on any surface. A lamp without it stays hidden on `noglow` shapes, as before. The lamp may be `noglow` itself: `mask: ['noglow', 'glowover']`.
- Example, the hero's antenna tip over a `noglow` hero: `{ type: 'circle', ..., emissive: { color: '#ffb23d', k: 0.9 }, mask: ['outline', 'noglow', 'glowover'] }`.
- The mask is 6 bits in G-buffer attachment 1 alpha (bit 7 is still the sign of normal z). In the packed instance the two new bits are flag bits 13 and 14; bits 0 to 12 did not move.

### Key light: 1 px samples

- `QUALITY.low.keySteps = 24`, `medium = 32`, `high = 40` (were 8, 12, 16). A sample is 1 px along the longer axis of the direction. On High a `maxLength` up to 40 has 1 px edges. On Medium up to 32 and on Low up to 24. Past that the stride grows to the next whole pixel (Low at 40 px: 2 px), as before.
- The shader skips open floor: it reads the largest caster height near a point from the halo field (reach 7 px on High and Medium, 3 px on Low), one read for the samples on both sides of that point, and walks single pixels only near a caster. The result is the same as the plain walk. `keyShadowLevelFast(heightAt, maxAt, x, y, h, geom, reach = 7, run = 4, stats)` in `lightmath.js` is the same code on the CPU; `keyShadowLevel` is the plain walk. The tests hold the two equal.
- `keyGeom(key, maxSamples = 40, out)` also fills `out.step` (px per sample). `lighting.stats()` has `keySteps` (samples of this frame) and `keyStride`.
- Cost: no new draw call. Open floor costs 3 reads for 40 px on High (round 5: 16 reads for 16 samples) and 7 reads on Low at 40 px (round 5: 8). The light pass alone, plan mock, median ms in SwiftShader, round 5 then round 6: High 16 px 48 and 42, High 40 px 45 and 43, Low 16 px 32 and 29, Low 24 px 30 and 30, Low 40 px 32 and 33 (the last pair is inside the run-to-run spread of 2 ms).
- Views can now raise `maxLength` to 40 without the 3 px stair of round 5.

### Light tint

`tint` on a point light or a cone light, 0 to 1, default 1. `1` is the light's colour. `0` is a white light of the same brightness (luma weights 0.299, 0.587, 0.114). Between the two the colour moves in a straight line. A lower tint keeps the hue of the surface under a strong coloured light, so a floor ramp stays its own colour.

- Point light: `{ x, y, z, color, radius, intensity, tint: 0.3 }`.
- Cone light: `tint` changes the light on lit faces and the pool. The beam colours do not change.
- `tintColor(col, tint, k, out, offset)` in `lightmath.js` does it. No shader cost.

### Halo field (inside the module)

- The field is RGBA8: R is the strength, G and B are the share of red and green in the lamp colour (G holds 7 bits; its low bit is the lamp's `glowover` flag), A is the largest caster height near the pixel (for the key march).
- The hue is now held in 7 and 8 bits. In the side demo room 41 pixels of one cyan ring moved to the next step against round 5. No other halo pixel changed.
- The module keeps the seed target and binds it as `uSeed` (unit 10) in the light pass. There are three halo targets (two before). Draw calls are the same: 5 on High and Medium, 4 on Low.

### Polys: snap and size

- A poly's centre snaps to the nearest half pixel. Before, it snapped by the parity of the poly's size, so two polys of different size on the same centre could sit half a pixel apart and leave a hole or a doubled row. A poly whose centre is a whole pixel and whose points are whole numbers now covers the pixels the points say: `{ type: 'poly', x: 100, y: 50, pts: [0, 0, 3, 0, 3, 2, 0, 2] }` covers x 100 to 102, y 50 to 51.
- `polyCentre` in `anim/rig_hero_3d.js` (the round 5 fix in the solid view) still works and is no longer needed.
- A pixel centre that lies exactly on an edge is outside the poly. Two polys that share such an edge leave that pixel open. Overlap them by a pixel, or keep points on whole pixels (a pixel centre is at a half).
- The packed `w` and `h` of a poly are the box of its points about the centre: `w = 2 * max|x|`, `h = 2 * max|y|` (before: a square of twice the largest point distance). A poly has no `rot`.
- Changed pictures against round 5 (round 5 views): side demo 331 pixels (290 on the slopes of triangles, 41 on one halo ring), solid demo 239 pixels (thin poly lines are 1 px where the old snap made them 2 px). The plan demo is the same frame.

### Shapes are drawn in tight boxes

The vertex shader makes each quad as large as the shape, turned with it (before: a square of the longest side). The pixel shader works out the surface normal only near the edge, where it is used. 400 random boxes, capsules, circles and rings at zoom 1 and 2 give the same frames as round 5 with both light passes. This is where most of the saved frame time comes from.

### Occluders: only changes are sent

- `lighting.setOccluders(list)` stores the list. At the pass the module compares each occluder with the last frame (`occluderDiff(list, w, h, origin, state, box)`), draws the changed box again on the CPU (`rasterizeOccluders(list, w, h, origin, out, clip)`) and sends that box with `texSubImage2D`. A rect is compared by the pixels it covers, so a move under a pixel sends nothing.
- The first frame sends the whole map (480 x 270 x 2 bytes). After that a hero step in the plan mock sends its own box, under 320 bytes.
- `lighting.occStats()` gives `{ uploads, bytes }` (one object, reused). `lighting.stats()` has `occUploads` and `occBytes`.
- A camera move still changes every occluder (the map is in screen pixels).

### Pooled shape lists

- `animator.toShapes(pose, origin, opts, out)` and `animator.toLights(pose, origin, opts, out)`: with an array `out`, the call clears it, fills it and returns it. The records come from a pool on that array (`out.pool`, not enumerable) and are used again by the next call with the same array. After the pool has grown to the largest list, a call makes no garbage. Without `out` the calls are as before and return new records.
- `buildShapes(rig, pose, origin, opts, out)`, `buildLights(rig, pose, origin, opts, out)`, and for the three-quarter rigs `buildTQ(P, rig, pose, origin, opts, out)` and `lightsTQ(P, rig, pose, origin, opts, out)` take the same last argument. `poolOf(out)` (`anim/shapes.js`, `anim/pool.js`) returns the pool.
- Rules: use the records before the next call with the same array. Use one array per actor and per list. A field you add to a pooled record (such as `height`) is cleared by the next call. A pooled record has every field, so a field the old record left out is `undefined`.
- Use: `this.shapes = this.shapes || []; anim.toShapes(pose, origin, opts, this.shapes); renderer.drawShape(this.shapes);`

### `resolveCircle(world, x, y, r, out)`

With an object `out`, the call fills `out.x`, `out.y`, `out.nx`, `out.ny` and returns `out`. Without it the call returns a new object, as before. The plan controller uses its own scratch object.

### Perf numbers and the HUD

- `renderer.stats()` adds `buildMs` (CPU time from `mark()`, or from `begin()`, to the start of `end()`), `rampRows` (rows of the ramp table in use) and `rampMax` (128).
- `renderer.mark()`: call it at the start of the frame's own work, before the view builds its lists. `buildMs` then holds that work too.
- `renderer.perf(out = {})` fills and returns `out`: `drawCalls, passes, shapes, buildMs, buildPeakMs, cpuMs, endMs, rampRows, rampMax, quality, scale, occUploads, occBytes`. `buildPeakMs` is the largest `buildMs` of the last 120 frames. It makes no garbage with a kept `out`.
- HUD: a renderer made with `test: true` on a URL with `hud` (for example `/hairline/?test&hud&view=plan`) has `renderer.hud` and shows a text box in the top right corner: draw calls, CPU build ms, CPU frame ms, ramp rows used, shapes, occluder uploads. `createRenderer(canvas, { test: true, hud: true })` forces it, `hud: false` forbids it. Otherwise `renderer.hud` is `null`. `hud.toggle(on)`, `hud.lines()`, `hud.dispose()`. The box is a DOM element in two colours of the biome palette. It is not in `readPixels`, `frameHash` or a canvas screenshot. `createPerfHud(renderer, opts)` and `perfLines(perf, out)` are in `render/perfhud.js`.

### Frame cost in SwiftShader

Median ms for one `__hl.frame()` with its read-back, 3x scale, 3 rounds of 16 frames, this machine (software WebGL, no GPU). Read them as a ratio, not as device numbers.

| view, quality | round 5 | round 6 |
|---|---|---|
| side, high | 136 | 55 |
| side, medium | 132 | 58 |
| side, low | 132 | 52 |
| plan, high | 87 | 55 |
| plan, medium | 88 | 55 |
| plan, low | 79 | 52 |
| solid, high | 218 | 106 |
| solid, medium | 218 | 106 |
| solid, low | 209 | 107 |

Both columns use the round 5 views; the round 6 column has only the files of this section changed. With `&play` (the whole game): side high 145 and 56, plan high 117 and 57, solid high 250 and 145 (second round 107), side low 131 and 55, plan low 93 and 56, solid low 228 and 116.

Draw calls are 8 on High and Medium and 7 on Low, as in round 5.

### Requests to other owners

1. Views: give the hero `mask: [..., 'noshadow', 'receive']` where it should darken in a key shadow, and `glowover` on the antenna tip lamp.
2. Views: pass kept arrays to `toShapes` and `toLights`, call `renderer.mark()` at the start of `onRender`, and raise the key `maxLength` where a longer shadow is wanted.
3. Rooms: `tint` on the pool lights that wash the floor ramp.
4. Shell: `__hl.perf = () => renderer.perf()`.

### Check

- `node qa/hairline/light.math.test.mjs`, `render.test.mjs`, `phys.test.mjs`, `anim.pool.test.mjs` (new).
- With the server: `light.e2e.mjs` (sections 18 to 22) and `render.e2e.mjs` (poly snap, tight quads, perf, pooled lists).
- Two old assertions changed. `render.test.mjs`: the poly size is the box of the points (was twice the largest distance). `render.e2e.mjs`: `endMs >= 0` (was `> 0`; `end()` can take less than one step of the page clock, which failed one run in three).

### Not done

- No view uses `receive`, `glowover`, `tint`, the pooled lists or `mark()` yet: those files have other owners.
- `phys/solid.js` and `phys/side.js` still return new objects from some sweeps.
- The solid view has no key march (it uses the shadow map), so items (a) and (b) apply to side and plan.
- Not measured on a real GPU or a phone.

---

## Round 6: wiring (`views/actors.js`, `views/game.js`, `qa/hairline/play.e2e.mjs`)

The views now draw what `engine/game` says. One routine serves the side, plan and solid rooms.

### Tells (`actors.build` draws `game.tells`)

- `DANGER` (export of `views/actors.js`) is the danger colour, `#ff4d4d`.
- Wind-up: a 1 px outline of the full shape in `DANGER`, and a flat fill of the same colour that grows with `k` (a disc grows from its centre, a line runs out from the attacker, a box fills from its lower edge). On the last `TELL_LAST` (4) ticks the outline is white and 2 px.
- Live: the fill is full and a white or gold core line blinks every 2 ticks.
- `ring` (the Latch-up current ring): a band of 3 px in `DANGER` with a 1 px white core line, on a 5 px dark band (`#0b0d14`), so it has a dark edge on both sides. In the solid room the band is straight pieces along the 2:1 ellipse, left out where the circle is off the deck.
- The Latch-up `rings` wind-up is the `disc` tell at the vent: a filled red disc that grows. `bossOnDeck` no longer draws its own disc.
- A zone's own drawing (`zone()`) is now only what is not the danger shape: the violet edge of an SEU mark and the shaft of the column in the solid room.
- The tells are on the floor (`floorZ`), under everything that stands. In the side room they are behind the hero and in front of the room.
- `actors.tellBoxes`: the tells of the last build, `{ key: 'src:move', src, move, shape, live, last, x, y, w, h }` in draw px. The list and its records are pooled. `__hl.tells()` gives copies in frame px (test pages with `&play`).

### Sparks and chips

- `SPARK = { frames: 6, ticks: 2, base: 10, span: 4, chips: 4, chipsMax: 12, chipLife: 26, max: 96 }` (export).
- `actors.step(game, dt, view)` reads `game.events` of the tick. `hit` with strength above 0, `kill`, `hurt` and `parry` each start a spark at `cx, cy`. Its size is `base + span * strength` px (10 to 14). It lasts 6 frames of 2 ticks: a block, a star of 3 px rays, a star of 1 px rays with a white core, then four tips that fly out. The first three frames stand on a dark shape 1 px larger. The long ray lies along `dx, dy`.
- Colours: a hit on a foe is white-cyan (`#bff8ff`), a kill is gold, a blow on the hero is `DANGER`, a block or a parry is cyan, an `immune` hit is a small steel spark.
- A `kill` throws `chips + scrap` chips (12 at most) along the blow, in two colours of the dead type. In the side room they fall; in the plan and solid rooms they hop once and stop.
- A spark of full size (a kill, a parry, a killing blow) adds one point light for 8 ticks with `tint: 0.35`, so the floor under it keeps its own colour. `actors.build(game, view, out, { ox, oz, tick, lights })` takes the frame's light list.
- `actors.sparks` is the count of live sparks and chips; `actors.fx` is the pooled list.
- The sound of a hit is on the same tick: the game sends `game:hit`, `game:kill` and `game:hurt` on the core bus inside `game.step`, and `actors.step` runs right after it. `play.e2e` checks both.

### Other changes in `views/actors.js`

- A flyer is drawn in front of the hero in every view: side z 180 (as before), plan z 150 (the hero is at 100), solid 48 more than its depth (12 px).
- The rig lists are pooled: `animator.toShapes(pose, origin, opts, slot.shapes)`. A caller that keeps a record over the next build must copy it.
- The supply switch in the solid room is a pedestal in the room's 2:1 projection (gold top, copper and dark side faces, a lamp on the top). It was two upright grey boxes.
- `heroFx` no longer draws the level needle bar in the side room: `views/side.js` draws the needle and the arc. The bar is kept for an attack aimed up.
- The old 1 px dash line of a wind-up is gone; the tell shows the line.

### `views/game.js`

- Each tick: side `view.stun = hero.stunLeft`, `view.hitDir = sign(hero.hitX)`; solid `view.stun = hero.stunLeft > 0`.
- The codex banner comes from `ui.unlock` only. The reward line is `ui.banner('TUNNEL PATTERN LOADED', '#7bff9a', 'PATTERN')`. `sayAt` is gone.
- `renderer.mark()` is called at the start of each render, so `buildMs` counts the views' list building.
- Hooks: `__hl.perf()` (`renderer.perf`), `__hl.tells()`, and `__hl.bot(n, skill)` keeps one bot while the room and the skill are the same, so a test can step it one tick at a time.
- `views/side.js` and `views/plan.js` use pooled hero lists (`toShapes` and `toLights` with a kept array). The side hero's antenna tip has the masks `noglow` and `glowover`.

### Check

`play.e2e.mjs` has two new parts (`ONLY=tells,boss`):

- `tells`: a bot (skill 0.5) plays the side and the plan room one tick at a time, then the hero stands still in a new room. For each tell kind the page draws a frame when the wind-up is half done and when the shape is first live, and counts `DANGER` or white pixels in the tell's box (12 or more). A kind that went live must have had a wind-up tell first. A hit must have a spark and a changed sound count on its own tick. A kill must throw 4 chips or more.
- `boss`: a bot at skill 0.9 beats Latch-up in the solid room (`BOSS_SEED`, default 3), with the same tell checks for `latchup:rings`, `ring:ring`, `latchup:latch`, `column:column` and the sweep. Then the lot report opens and the save counts a cleared run.

Old assertions changed to the new rule:

- `audio.test.mjs`: hop 2 ends at 0.0667 nm/px, so the ladder marker does not pass the 5 nm stop (`[]`); down to 0.05 nm/px it does (`[4]`).
- `views.test.mjs` solid block: the pool is 96 to 110 px wide; the slab uses `LOOK.deck`, `LOOK.slabSide` or `LOOK.deckGloss`; the wire tint is `#bff8ff`; the mask set has `receive` and `glowover`.
- `views.e2e.mjs`: the copper set has the gold tones `#ffb23d` and `#ffd36b`.
- `enemies.test.mjs` and `side.test.mjs`: a record list that is kept over a later draw is copied (the records are pooled now). No assertion changed.

### Not done

- `receive` is not used. In the plan room the wall shadows are painted polygons, not key shadows, so the flag would only darken the hero in the shadow of its own feet. In the side room the hero has no `noshadow` mask. The hero does not darken in a painted shadow.
- `tint` is used only on the spark light. The room lights are as they were, because the view tests assert the lit colours.
- The room's stack still stands behind the Latch-up rig in the solid room. The solid tests assert the stack, and the game uses it as a wall.
- The look ahead into the lattice has no trigger in the game.
- The volley tell is a line under 24 px when the hero stands on the boss. It is then hidden by the two bodies.

## Round 7: the earned shrink (AUDIT A8)

- `content`: `ROOMS.side_a`, `ROOMS.side_b` and `SIDE_AREA` (`['side_a', 'side_b', 'demo_side']`, walking order). A side room has a `name`.
- `views/side.js`: `view.setRoom(id)` builds that side room and puts the hero at its spawn; `view.roomId()`. The stage drum, the lamp and the lit wall band are built only in a room with a cone light.
- `views/common.js`: `DOORS[roomId]` (hatches `{ id, x, y, to, dir }`; the same id in two rooms is one link), `KEYS[roomId]` (`{ ability, port, name }`), `doorShapes(door, tick, out, lights)`, `lookDownShapes(view, port, tick, out)` (records carry `lookDown: 1`), `LOOK_DOWN`. `CACHES` is empty.
- `game`: `spawnEnemy(type, x, y, { guardian: { key, name, adds } })`. `GUARDIAN = { hp: 8, shed: 0.5, n: 2, spread: 40 }`. `game.guardian` is the living guardian or null. Events: `guardian:shed` (kind = the adds type) and `key` (x, y on the floor; kind = the key id). Events of a blow given with `game.damage` outside a step stay in `game.events` until the next step.
- Shell (`views/game.js`): `FOES` is keyed by side room id, and by `plan` and `solid`. A new run (`startRun`) clears the abilities and starts in `SIDE_AREA[0]`. `__hl.goto(view, roomId, spawn)` takes a side room id (default `demo_side`). `state()` adds `room`, `door` (`{ id, to }` when the hero stands at a hatch), `key` (`{ x, y, ability, taken }`) and `guardian` (`{ hp, hpMax, type }`).
- `views/side.js` (round 8): `SETS[roomId]` is the set of a side room: `centre` (`stage`, `chuck` or `prober`: the lit piece under the lamp), `traces`, `columns`, `ducts`, `pipes`, `joints`, `clamps`, `valves`, `tanks`, `orbs`, `plates` and `extra` (`cassette`). `demo_side` holds the anchor numbers (`FAR_COLUMNS`, `ORBS`). Every side room has a cone light at x 320 (`content/rooms.js` `centreLamp`). `WALL`, `BAND` and `FAR` changed in round 8 (teal wall glow, copper far columns). Round 9: `PANEL` (32) is the wall panel size; the light is in whole panels and `BAND.dither` is 0. Wall records carry `panel` (the step), `run`, `seam` ('h' or 'v') or `edge`; level seams carry `seam: 1`. Round 10: the side rooms have solid rows 0 and 1 (a ceiling). The ground under the deck and the ceiling are tile masses whose records carry `tiles` ('ground' or 'ceiling'). `PLATE` (12) is the platform thickness. `buildUnder` is gone.
- Check: `node qa/hairline/area.test.mjs`; `play.e2e` part `run`.

## Round 16: menus by mouse, the lens hints, the goal marker

- `ui/pointer.js`: `framePoint(canvas, clientX, clientY)` gives frame pixels through the letterbox (`fitScale`), or null when the canvas has no size; `framePointIn(box, cw, ch, clientX, clientY)` does the same from a box. `attachMenuPointer(...)` sends mouse moves, presses and the wheel to `ui.pointer` while `ui.blocking`, and stops those presses before `core/input.js` sees them. The aim point of a click in play uses `framePoint` too.
- `ui/screens.js`: `ui.pointer(type, x, y, button)` (`'move'`, `'down'`, `'wheel'`), `ui.clickable(x, y)` and `ui.hits()` (the row boxes of the last draw, in UI px).
- `ui/input.js`: `bindLabel(bindings, action, device, touchWord)` is the label of the key bound now for `device` (`'keys'`, `'pad'` or `'touch'`). Text with a `{KEY}` token is filled in by `withKey` (from `ui/index.js`).
- `game/quests.js` `RELICS[id]`: `use` (the action), `touch` (the touch button word), `view` (where the card shows) and `codex` (the entry it opens). `game/goal.js` `pickGoal(state)` returns the current goal (its kind, name and spot) or null; `markerLift` and `markerPlace` place the arrow over it or at the screen edge.
- Events: `lens:reset` (the wiring put back; sound `port_charge`).
- `__hl.state()` adds `input`, `card`, `lines`, `goal` and `xray`; `__hl.setInput(device)` sets the input used last, for the checks.
- Check: `ui.mouse.test`, `game.lens.test`, `game.goal.test`; `ui.e2e` part mouse, `play.e2e` parts mouse and lens, `see.e2e`.

