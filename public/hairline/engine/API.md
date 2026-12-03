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
          kind: 'point' | 'spot', dir?: radians, cone?: radians,   // spot only
          flicker?: {amp, hz}, id?: string }
Occluder = { type:'rect'|'circle'|'poly', x, y, w, h, r, pts, height? }   // height used in plan view for shadow length

createLighting(renderer, opts) -> {
  setLights(lights[]),            // at most 16. First 8 with shadow:true cast shadows; the rest are unshadowed.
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
