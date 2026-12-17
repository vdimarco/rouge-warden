# Hollow Crown engine API (short form)

The contract is `games/hollow-crown/design/ARCHITECTURE.md`. This file lists what the built code exports, module by module, with the main calls and the extras each package added. `qa/hollow-crown/boot.e2e.mjs` checks it: every `Exports:` line must name exactly the exports of its file, and the `__hc keys:` line must name exactly the keys of `window.__hc`.

Imports are relative (`../engine/core/index.js`). Pure modules (core, mesh, anim CPU parts, nav, level, sim, ai) run in node.

## engine/core/index.js

Exports: `CONFIG`, `QUALITY`, `pickQuality`, `createAutoQuality`, `createLoop`, `createRng`, `prdChance`, `hashSeed`, `v2`, `v3`, `q4`, `m4`, `sinT`, `cosT`, `atan2T`, `clamp`, `lerp`, `smoothstep`, `angleDiff`, `wrapAngle`, `quantize`, `PI`, `TAU`, `createEvents`, `createPool`, `growTyped`, `hex`, `toOklab`, `oklabDist`, `mix`, `createLog`

- `createLoop({ hz, step(tick), render(alpha, frameDt), now, raf, maxSteps })` -> `{ start, stop, stepN(n), setSpeed(k), pause(on), tick, alpha, running, frame, paused, speed, dt }`. Fixed 30 Hz step, frame dt clamped to 0.25 s, at most 4 steps a frame.
- `createRng(seed).stream(name)` -> `{ next, float, int, range, pick, chance, state, restore }`. Streams `sim`, `ai`, `fx` are independent.
- `m4` also has `fromRT`, `mulPoint`, `perspective`; `v3.transformQuat`.
- `pickQuality(gl, caps, { user })`: user > SwiftShader `low` > phone `medium` > `high`.
- `createLog(tag)` -> `{ debug, info, warn, error, history() }`; `createLog.history()` is the shared ring.

## engine/gl/index.js

Exports: `createGL`, `logCaps`, `LIMIT_RULES`, `program`, `vbo`, `ibo`, `dynamicBuffer`, `vao`, `tex2D`, `tex3D`, `depthTex`, `dataTexture`, `FORMATS`, `target`, `ubo`, `std140`, `createGpuTimer`, `drawFullscreen`, `FULLSCREEN_VS`, `track`, `generation`

- `createGL(canvas, { attrs, onLost, onRestored })` -> `{ gl, caps, ext, resize(cssW, cssH, dpr), destroyAll }`. `caps` holds every `MAX_*`, `renderer`, `vendor`, `version`, `precision`, `extensions` and `has`. DPR is capped at 3 (`MAX_DPR` in `render/size.js`; was 2 before graphics round 2).
- `program(gl, vs, fs, { defines, name })` -> `{ prog, u, block(name, binding) }`. Errors quote the source line.
- `target(gl, { w, h, color: [formats], depth })` -> `{ fb, color, depth, bind, clear, invalidateDepth, resize }`.
- `track(gl, kind, obj)` registers GPU objects; `generation(gl)` changes after a context restore.

## engine/render/index.js

Exports: `lowResSize`, `createPixelCamera`, `createDrawList`, `writeInstance`, `INSTANCE_FLOATS`, `FLAG_UNIT`, `FLAG_NO_OUTLINE`, `TERRAIN_ID`, `uploadMesh`, `freeMesh`, `packVertices`, `VERTEX_BYTES`, `createParticles`, `PARTICLE_FLOATS`, `buildPaletteLUT`, `lookupPalette`, `nearestPalette`, `buildPaletteAtlas`, `DEFAULT_PALETTE`, `BONES_PER_ROW`, `GRASS_FLOATS`, `packDecals`, `buildWorldUI`, `FONT3X5`, `LETTERS3X5`, `lastLabels`, `lastNumbers`, `FRAME_LAYOUT`, `FRAME_BINDING`, `createRenderer`, `FLAG_ALLY`, `FLAG_ENEMY`, `FLAG_SELF`, `FLAG_HERO`, `FLAG_SCALED`, `TEAM_RIM`, `HIDDEN_LINE`, `charScaleAt`.

- `createRenderer(canvas, { quality, pixelSize, test })` -> renderer with `gl`, `caps`, `size { css, device, low, view, scale }`, `debug`, `quality`, `camera`, `targets`, `palette`.
- Per frame: `beginFrame(pixelCamera, alpha, time)` -> camera info, `submit(drawList)`, `addLights(list)`, `drawEffects({ particles, decals, bars, numbers })`, `drawUI(fn(gl, size) | { draw })`, `endFrame()` -> `{ cpuMs, gpuMs, draws, tris, lights, particles }`.
- Setup: `setLighting(lighting)`, `setFog(fog)`, `setMood(moodState)`, `setPalette({ places, placeMap })`, `setPlaceMap`, `setQuality`, `setPixelSize`, `uploadMesh`, `freeMesh`, `boneRow`, `writeBones`, `setGrass`, `setTrample`, `onRestored(fn)`, `resize`, `destroy`.
- Checks: `readLowRes()`, `readPass(name)` with `albedo`, `normal`, `id`, `material`, `depth`, `lit`, `glow`, `edges`, `water`, `final`; `setDebug({ palette, outlines, glow, shadows, lights, fog, dither, pass, wind, bars, passTimes, viewCull, shadowCache })` (`bars: false` hides world bars and numbers, for frame graders; `passTimes: true` waits for the GPU after each pass and writes the times in `stats.passMs`; `viewCull: false` draws off-screen props too; `shadowCache: false` draws the sun shadow map again each frame); `screenToLow(cssX, cssY)`; `drawDepth(drawList, viewProj)`.
- Hero name labels: `setLabelKeepOut(rects, n, passing)` takes the HUD boxes (css px `{ x, y, w, h }`) the labels keep out of until the next call; `passing[k]` marks a passing box (banner, hint, card) the player's own label does not avoid (worldui.js `setLabelKeepOut` in texels).
- Draw list: `mesh(id, xform, opts)`, `instanced(id, data, count)`, `skinned(id, boneRow, xform, opts)`, `terrain(chunkId)`, `grass(chunkId)`, `water(id, xform, opts)`, `clear()`. `opts = { id, tint, flash, outline: 'unit'|'none', emissive }`.
- Pixel camera: `setTarget(x, z, y)`, `setZoom(i)`, `update(lowW, lowH)` -> `{ view, proj, viewProj, invViewProj, texelView, snapped, texel, frac, texelWorld, rect, view2 }`, `screenToWorld(px, py, heightAt)`, `worldToScreen(x, y, z)`.
- Mesh vertex: 24 bytes; color alpha below 255 is emissive (strength `1 - a / 255`).

## engine/light/index.js

Exports: `createMoods`, `MOOD_TABLE`, `sunDirection`, `buildRamps`, `MATERIALS`, `SHINY`, `RAMP_W`, `RAMP_H`, `createShadow`, `buildTiles`, `createTileBuilder`, `TILE_PX`, `TILE_CAP`, `createLightPass`, `OCT_GLSL`, `BAYER_GLSL`, `flicker`, `pulse`, `lightLevel`, `seedOf`, `createFogTextures`, `createClouds`, `CLOUDS_GLSL`, `CLOUD_DEFAULTS`, `createLighting`, `SHADOW_DITHER_FINE`, `FOG_SEEN`.

- `createLighting(gl, renderer, { quality })` -> `{ moods, setMood(moodState), setSun, setLights, setTime(s), shadowPass(draw, camera, casterKey, dynamic), lightPass, setFog, setQuality, setDebug({ shadows, lights, fog, clouds }), stats(), restore(), destroy(), output }`. Call `restore()` after a context restore. `shadowPass` keeps the last shadow map while `casterKey` (a hash of the static casters) and the light view do not change; `draw(lightViewProj, shadow, part)` gets part 1 (static casters) or 2 (skinned casters) when High keeps the units in a second map.
- `createMoods().sample(cycleSeconds)` -> `{ name, sunDir, keyColor, keyIntensity, sky, ground, shadowTint, haze, weights, isNight, torchesOn, cloudShadow, nightness }`. Cycle 300 s: dawn 0:15, day 1:00, dusk 2:45, night 4:00.
- Lights: `{ x, y, z, color, intensity, radius, steps: 3|4, flicker, pulse, seed }`.
- `createFogTextures(gl, { size, mapW, mapH })` -> `{ update(discs, blockers, dt), textures, mapSize, reset() }`. Discs `{ x, z, r }` in tiles; update at 10 Hz.
- `MATERIALS`: stone 0, brick 1, clay 2, wood 3, cloth 4, moss 5, foliage 6, metal 7, glass 8, crystal 9, water 10, skin 11, fur 12, lava 13, ground 14.

## engine/mesh/index.js

Exports: `box`, `roundBox`, `cylinder`, `cone`, `sphere`, `capsule`, `torus`, `wedge`, `plane`, `merge`, `transform`, `mirror`, `flatNormals`, `smoothNormals`, `paint`, `setColor`, `setMaterial`, `setBone`, `jitter`, `decimate`, `bounds`, `clone`, `compact`, `weld`, `createBuilder`, `makeMesh`, `toRGBA`, `hash3`, `lathe`, `extrude`, `sweep`, `triangulate`, `inset`, `sdf`, `compileSdf`, `sdfBounds`, `meshSdf`, `createVoxels`, `greedyMesh`, `createNoise`, `buildTerrain`, `heightAt`, `normalAt`, `buildRecipe`, `validateRecipe`, `rigJoints`, `OPS`, `TRI_BUDGET`

- Mesh = `{ positions, normals, colors (RGBA bytes), attrs (material, bone0, bone1, weight1), indices }`. Primitives are centred on the origin.
- `buildRecipe(recipe, { seed, lod })` -> `{ mesh, parts, sockets, lights, bounds, displayHeight }`; `validateRecipe(recipe)` -> errors.
- The model viewer (`tools/model.html`) has `window.__model` for its checks.

## engine/anim/index.js

Exports: `loadPoseTables`, `mergeTables`, `EASE`, `ROOT_FIELDS`, `createRig`, `standInLayout`, `quatTo34`, `mul34`, `sampleClip`, `createSample`, `clipTime`, `ease`, `anglesToQuats`, `rootQuat`, `createAnimator`, `autoLegs`, `footStudy`, `twoBone`, `twoBoneQ`, `lookAt`, `fabrik`, `turnJoint`, `turnQ`, `MISS`, `TURN`, `spring`, `createFootPlanter`, `createChain`, `createRagdoll`, `toWorld`, `toModel`, `footSlide`, `strideClips`, `displayScaleFor`, `clipSkate`

- `loadPoseTables(json)` handles both rest modes (`sheet`, `bind`). `createRig(unitDef, sockets)`; `createAnimator(rig, clips, { poseHz })` -> `{ play(name, { fade, speed, loop, warpEventTo }), layer, setGroundSpeed, update(dt, world), events(), pose, current, time }`.
- `twoBoneQ` and `turnQ` are `twoBone` and `turnJoint` with no return value: the miss distance goes to `MISS[0]`, the angle turned to `TURN[0]` (no boxed numbers). `clipSkate(def, clipName, opts)` -> `{ skatePx, foot, at }`, the worst planted-foot skate of a clip.
- The animator has a per-leg gait (`gait`) and a per-clip rate cap (`rateCapFor`); the foot planter has a driven mode. The anim viewer (`tools/anim.html`) has `window.__anim`.

## engine/nav/index.js

Exports: `createNavGrid`, `nearestCell`, `needCells`, `CLEAR_CAP`, `DX`, `DY`, `createPathfinder`, `findPath`, `STEP_BUDGET`, `lineOfSight`, `losXZ`, `pull`, `skipAhead`, `buildLaneField`, `sample`, `refresh`, `refreshAll`, `REFRESH_BUDGET`, `polylineDistance`, `laneDistanceField`, `NONE`, `TILE`, `visibleCells`, `losQ`, `standSpot`, `structureBodies`, `routeAround`.

- `createPathfinder(grid)` -> `{ request(from, to, radius), step(budget), result(h), release(h) }`; after `grid.block`, pass each rect of `grid.takeDirty()` to `refresh(field, rect, budget)`. `refreshAll(fields, rect, budget)` repairs several fields; `STEP_BUDGET` (A* expansions a step) and `REFRESH_BUDGET` (flow cells a call) are the defaults.

## engine/level/index.js

Exports: `parseLevel`, `validate`, `instantiate`, `FORMAT`, `VERSION`, `LAYERS`, `rle`, `unrle`, `encodeLevel`, `makeSampleLevel`

- `makeSampleLevel()` gives a small valid level for testbeds.

## engine/sim/index.js

Exports: `createSimContext`, `stepSim`, `spawnUnit`, `addKind`, `queueCommand`, `createWorld`, `MASK`, `FLAG`, `DMG`, `kindOk`, `createHash`, `stepMovement`, `MOVE`, `issue`, `stepOrders`, `command`, `ORDER`, `orderName`, `targetable`, `acquireNearest`, `STATS`, `STAT`, `armorMult`, `setBase`, `getBase`, `recompute`, `stepStats`, `applyStatus`, `dispel`, `stepStatuses`, `hasFlag`, `statusCount`, `statusInfo`, `loadAbilities`, `canCast`, `cast`, `runEffects`, `registerHook`, `scopeFor`, `SLOT_COUNT`, `setAbility`, `setRank`, `cooldownLeft`, `abilityAt`, `rankAt`, `OPS`, `spawnProjectile`, `stepProjectiles`, `PKIND`, `REL`, `queueDamage`, `resolveDamage`, `stepAttacks`, `revive`, `kill`, `DTYPE`, `stepVision`, `canSee`, `visionDiscs`, `seenCell`, `stateHash`, `createReplay`, `playReplay`

- `createSimContext({ level, content, seed, nav, path, flow })`; call `stepSim(ctx)` at 30 Hz. `visionDiscs` feeds `createFogTextures().update`.

## engine/ai/index.js

Exports: `curve`, `createBrain`, `scoreOptions`, `seq`, `sel`, `cond`, `act`, `timer`, `invert`, `tick`, `createInfluence`, `laneAcquire`, `towerAcquire`, `useLaneRules`

## engine/audio/index.js

Exports: `createAudio`, `createVoices`, `spatial`, `MAX_VOICES`, `REPEAT_GUARD`, `bake`, `bakeAll`, `validatePatch`, `patchLength`, `schedulePatch`, `WAVES`, `BUSES`, `SAMPLE_RATE`, `createMusic`, `createSequencer`, `LOOKAHEAD`, `TIMER_MS`, `createAmbience`, `validateBed`

- `createAudio({ seed })` -> `{ unlock, add, load, play(id, { x, z, gain, pitch }), loop, setBus, setListener(x, z, { w, h }), suspend, resume, info(), voices, state, unlocked }`. It unlocks on the first gesture and suspends when the page is hidden.

## engine/input/index.js

Exports: `createInput`, `createActions`, `DEFAULT_KEYMAP`, `KEYS_STORAGE`, `SLOTS`, `CAST_MODES`, `PAN_SPEED`, `EDGE_PX`, `createPicker`, `createTouchControls`, `touchLayout`, `screenDirToWorld`, `createPadControls`, `PAD`, `PAD_DEAD`, `deadzone`

- Per frame: `input.poll()`, then `actions.update({ tick, dt })` (or touch or pad `update`) -> command objects, then `input.consume()`. Commands: `move`, `attack`, `attackMove`, `follow`, `stop`, `hold`, `holdFast`, `cast`, `levelUp`, `item`, and client commands `pan`, `zoom`, `center`, `cameraLock`, `ranges`, `scoreboard`, `shop`, `cancel`, `pause`, `select`, and `tap { x, y }` from touch (a short touch on the world). Controls package (2026-12-11): a left click on the ground moves, on an enemy attacks, on an own or allied unit selects; edge pan zone 24 css px (`EDGE_PX`), 32 tiles a second (`PAN_SPEED`), and it goes on from the last spot when the cursor leaves past the edge; `opts.noEdge(x, y)` turns it off over HUD blocks. Touch `opts.blocked(x, y)` marks HUD blocks (no tap there).
- `createPicker(pixelCamera, heightAt, units, { cssPerLow })` -> `{ ground(px, py), unit(px, py) }`.
- `createActions(input, { pick, relation(id), selected(), ... })`: `relation` answers 'enemy', 'ally', 'allyHero', 'self', 'ground' (the fountain) or 'allyBuilding' (an own gate or tower). On 'allyBuilding' a right click moves there; a left click selects it, and a left click on the building already `selected()` moves there.

## engine/ui/index.js

Exports: `createFont`, `fontWords`, `fontNumbers`, `fontTitle`, `titleGlyph`, `GLYPHS_5X7`, `GLYPHS_3X5`, `GLYPHS_7X11`, `createBatch`, `createMaskAtlas`, `rgba`, `SWEEP_STEPS`, `QUAD_BYTES`, `createUI`, `computeLayout`, `readSafeArea`, `LAYOUTS`, `MIN_TOUCH_CSS`, `MIN_TEXT_CSS`, `MAX_DPR`, `drawFrame`, `UI_COLORS`, `createIconAtlas`, `ICON_SIZE`

- `createUI(gl)` -> `{ begin({ layout, input, nav }), panel, label, button, bar, icon, cooldown, tooltip, list, grid, slider, toggle, keyHint, end(), widgets, focus, setFocus, back }`.
- `computeLayout({ w, h, dpr, safe, scale })` -> `{ name, k, uiW, uiH, safe, anchor(where, w, h, opts), uiLen(css), toUi, toCss, cssRect, inside }`.

## engine/debug/index.js

Exports: `createFrameStats`, `limitsOf`, `limitLines`, `overlayDecals`, `drawPerfHud`, `DEBUG_KEYS`, `createDebug`

- `createDebug({ renderer, lighting })` -> `{ frames, flags, set(flags), toggleKey(code), hud(ui, layout, stats), decals(src), limits(), limitLines() }`.
- Flags: the renderer's (`palette`, `outlines`, `glow`, `shadows`, `lights`, `fog`, `dither`, `pass`, `wind`, `bars`, `passTimes`, `viewCull`, `shadowCache`), lighting's (`clouds`, and `stressLights: n`, n extra test lights over the view, counted in `stats().lights`), overlays (`lightRadii`, `units`, `hash`), draw groups for checks (`drawUnits`, `drawTerrain`, `drawProps`, default true; the scene view skips a group set false, `view.setDraw`), `hud`, and `nav`, `flow`, `ai` for later packages.
- Keys with `?debug` or `?test`: F1 HUD, F2 palette, F3 outlines, F4 glow, F5 next pass view, F6 shadows, F7 fog, F8 light radii, F9 unit rings.
- `createFrameStats(n)` -> `{ add(ms), median, p95, mean, fps, count, reset }`.

## game/main.js

Exports: `MOOD_TIMES`, `TITLE_VIEW`, `loadAnimTables`, `createEventLog`, `parseOptions`, `boot`, `settingHandlers`.

- `boot(canvas, opts)` -> app. URL: `?test`, `?scene=<name>`, `?seed=<n>`, `?quality=high|medium|low`, `?debug`. `opts.animTables` skips the fetch of the pose tables.
- Screens (G5 `createFlow`): `title`, `side`, `pick`, `loading`, `match`, `pause`, `settings`, `howto`, `result`; plus `scene` for the check scenes. The menus float over Ardenmere at the Crownfall at dusk (`TITLE_VIEW`, the A-01 spot). `app.screen` is the current one.
- The match (GI R1): `app.startMatch({ side, hero, difficulty, size, seed, bot, lock })` builds `game/view/match.js` (sim, G3 rules, G4 bots), draws it through `view/mirror.js` with the G2 models, the G5 HUD (`view/hud-model.js`), G6 effects (`createFx`, clip events through `view.onAnimEvent`) and G7 sound (`createGameAudio`, buses from the settings). Fog of war comes from `visionDiscs` of the player's team; the mood from the rules' clock and `placeMood` of the place under the camera; weather per cycle from `pickWeather`. The match ends on `rules.winner()` and opens `result` with `{ won, side, hero, difficulty, size, time, mvp, rows }`.
- `app.command(c)` turns an input command into a sim order for the player's hero (`move`, `attackMove`, `attack`, `follow`, `stop`, `hold`, `cast`), a rules call (`levelUp` -> `learn`, `item` -> `itemCommand`, `holdFast`, `buy`, `sell`, `autoLevel`) or a client change (`pan`, `zoom`, `center`, `cameraLock`, `ranges`, `scoreboard`, `shop`, `cancel`, `pause`, `look`, `select`). The logged command carries `did`: the order queued, the rules' answer or the change made.
- Cast commands are checked with the sim's `canCast` first: a refused cast logs `did: { ok: false, reason }` (`dead`, `none`, `rank`, `passive`, `disabled`, `cooldown`, `mana`) and an app event `castFailed`. Banners from rules events: `night` (nightFall), `dawn` (dayBreak), `first-blood` (first heroKilled), `tower` (a watch, keep, spire or tower falls). The crownstone falling starts the ending: 75 ticks, the first 30 at quarter speed, the camera moves to the stone, the winners play their victory pose, then `result` opens with `mvpId`.
- A map that does not load sets `st.mapError`, logs `mapError`, blocks `loading` and calls `opts.onFail(message)`; `index.html` shows it with Try again and Back to the arcade links.
- `app.ready` resolves once the pose tables, the map (built from `content/map/ardenmere.json`, about 0.2 s) and the sound bake are in.
- On Low, units use their recipes' `lod: 1` meshes, and animated units and the map terrain cast no sun shadow (GI R1 perf).
- `loadAnimTables(fetchFn)` -> the merged pose tables (`{ units }`).
- `createEventLog(cap)` -> a ring of at most `cap` records: `{ push(e), since(tick), length }`. The app keeps 4096 events, and 4096 commands under `?test` (1 otherwise).
- After a lost WebGL context comes back, the app rebuilds the UI batch (`ui.batch.rebuild()`) before the next frame and replays the fog history (160 discs an update).

## game/test.js

Exports: `installTestHooks`

__hc keys: `ready`, `state`, `step`, `render`, `setSeed`, `setTime`, `setMood`, `setQuality`, `setZoom`, `start`, `quit`, `flow`, `scene`, `scenes`, `title`, `command`, `commands`, `spawn`, `kill`, `give`, `level`, `camera`, `cameraInfo`, `project`, `readLowRes`, `readPass`, `passes`, `lights`, `stats`, `debug`, `events`, `anim`, `animEvents`, `audio`, `limits`, `ui`, `layout`, `report`, `mark`, `goto`, `toCss`, `heroScreen`, `hudRects`, `pulse`, `hint`, `heroMarks`, `labels`, `numbers`

- `step(n)` advances n ticks and draws one frame. `scene(name)` loads the testbeds `lane-dusk`, `clash-night`, `day`, `fight` or the map scenes `match-lane-dusk`, `match-clash-night`, `match-day`, `match-fight` (await `ready` first).
- `start({ side, hero, difficulty, size, seed, bot, lock })` (async) starts a match without the menus; `bot: true` lets a bot play the player's hero and locks the camera on it. `quit()` goes back to the title. `flow()` -> `{ screen, stack, params }`.
- `state()` in a match: `{ screen, tick, time, cycle, mood, place, player, picks, difficulty, size, heroes: [{ id, hero, team, level, gold, alive, x, z, hp, mana, items, kills, deaths, assists, self }], units (what the player's team sees; id is the sim id), structures, score, winner, result, match: { ticks, thinkMs, simMs } }`. Outside a match it reads the stand-in world as before.
- Mobile and Controls packages (2026-12-11): `mark(on)` turns the player's hero mark on or off. `goto(name, params)` opens a menu screen (pause and result over a match). `toCss(x, z, up)` -> css px of a world point. `heroScreen()` -> `{ feet, head, x, z }` (css px). `hudRects()` -> `{ rects: [{ k, x, y, w, h }] (css px; HUD blocks and touch controls, no feed, banner or hint), touch }`. `pulse()` -> the move marker `{ x, z, t }` or null. `hint()` -> the first-match hint `{ t, moved }` or null. `camera(x, z)` stops the hero follow.
- `give(gold)` adds gold to the player's hero. `level(n)` answers `{ ok: false, reason }`: the rules export no xp hook (G3 request).
- In a match `spawn(kind, team, x, z)` calls the sim's `spawnUnit` and `kill(id)` the sim's `kill`, so the rules, bounties, the mirror and the death clip see them; outside a match they act on the stand-in world. `state().cycle` is the seconds into the day and night cycle (`rules.cycleInfo(t).pos`), `state().cycleInfo` the whole cycle record.
- `lights()` -> the lights of the last frame with their ground pixel (`at`).
- `stats()` -> `{ fps, frameMs, median, p95, cpuMs, rendererCpuMs, animMs, rigs, gpuMs, gpuTotal, simMs, draws, tris, lights, particles, units, quality, low, scale, thinkMs, matchSimMs, match, groups }`. `match` is `match.stats()`; `groups` -> `{ terrain, props, water, units, structures }` each `{ draws, tris }` for the last frame. `cpuMs` is the CPU time of one render call. Under `?test` the frame clock is driven by checks, so `fps`, `frameMs`, `median` and `p95` are `null`; time frames with `performance.now()` around `step` instead. `gpuMs` names: `shadow`, `gbuffer`, `light`, `water`, `effects`, `glow`, `pools`, `composite`, `unitClean`, `upscale`, `ui`, `fog`.
- `project(x, y, z)` -> `[x, y]` pixel of a world point in the low-res buffer (y from the top; `readLowRes` rows are bottom-up).
- `events(since)` merges the app events with the world log (`attack` and `hit`, by tick; in a match the mirror's `attack` log).
- `anim(id)` -> `{ unit, clip, time, rate, mode, scale, springs, chains, events }` for a view unit, or `null` when it has no rig. `animEvents(since)` -> `[{ tick, id, name, clip, t }]` (clip events such as `hit` or `release`).
- `commands()` returns the logged commands (at most 4096), each with `did`.
- `ui()` lists the widgets drawn last frame with css rects; `layout()` gives the UI layout; `report()` sums up the current scene (with `groups`).

## game/view/match.js

Exports: `SIDES`, `createMatch`

- `createMatch({ level, seed, side, hero, difficulty, size, playerBot })` -> `{ ctx, rules, bots, heroes, picks, player, grid, fields, moved, level, seed, size, difficulty, playerBot, thinkMs, simMs, ticks, time(), winner(), queue(order), step(), stats(), goldEarned(id) }`. `stats()` -> `{ ticks, thinkMs, simMs, thinkMax, simMax }` (sums and worst tick); `goldEarned(id)` sums a hero's gold gains. No GL; runs in node. Lane fields and fountain moves follow `game/bots/headless.js`. The player's allies' bots play Normal, the enemy's the chosen difficulty. `step()` returns false once there is a winner.

## game/view/mirror.js

Exports: `CORPSES`, `CORPSE_TICKS`, `createMirror`

- `createMirror(ctx, { team })` -> `{ f, count, cap, tick, team, setTeam, setWinner(team), sync(), idOf(i), indexOf(id), each(fn), log(since), clear() }`: the sim world copied into the view's field names at the same index once a tick. Units the team cannot see are not alive in it. `f.kind` is the view kind (`hero`, `creep`, `monster`, `boss`, `structure`, `summon`), `f.model` the recipe, `f.anim` the pose table, `f.simId` the sim id.
- Casts and deaths (GI R1 fix): `castStart` sets `f.castSeq`, `f.castT`, `f.castPoint` (seconds to the landing tick), `f.castSlot` (0-3, `-1` for items), `f.castAb`; `blink` bumps `f.blinkSeq`; damage to a hero bumps `f.hurtSeq`. `f.stun`, `f.chan`, `f.wind` come from the sim's flags and wind-up. `f.atkPoint` is the time from `attack` to the hit tick (`windTicks - 1`). A seen unit that dies is copied into a corpse slot (`cap` = sim cap + `CORPSES`) with `f.dying = 1`, `f.from` its old index and `f.dieT`; the slot goes after `CORPSE_TICKS`. `setWinner(team)` sets `f.win` on that team's units for the victory pose.

## game/view/hud-model.js

Exports: `createHudModel`, `TOWER_WARN`, `FIGHT_SHOW`, `REFUSE_GAP`, `REFUSE_SHOW`, `FLASH_SHOW`, `refuseText`, `heroKills`.

- `createHudModel(match, mirror)` -> `{ m, update(o), rows(), mvp(winner), mvpId(winner), state }`: the G5 match view model (`game/ui/fake-match.js` shape) from the rules and the sim. Rules read-outs every 6 ticks, bars and cooldowns every call. Rows carry `id`, `gold` (gold earned in the match, from `match.goldEarned`) and `goldHeld`; `mvpId` is the unit id of the MVP.

## game/view/map-scenes.js

Exports: `MAP_SCENES`, `MAP_SCENE_NAMES`

- Check scenes on the real map with the G2 models (A-01, B-05, C-01 framings and the perf fight): `{ map: true, time, camera, scene: { emitters, numbers }, units, explored }`.

## game/view/scene.js

Exports: `createStandinWorld`, `KINDS`, `createSceneView`, `TURN_RATE`, `wrapAngle`, `HERO_H`, `UNIT_ID0`, `CROWD_N`.

- `createSceneView(renderer)` -> `{ load(scene), setWorld(world), setAnimTables(units), setModels(models), setTeam(t), setNightness(v), setGround(fn), onAnimEvent(fn), setExtraStores(list), setMood(mood), draw(alpha, { decals, lights, dt, tick, rect }), updateFx(dt), fogDiscs(), pickList(), animOf(id), animEvents(since), mesh(name, make), clear(), lights, particles, numbers, stats }`. GI R1: `setModels({ recipes, build, displayHeight, lightOf, structureLights, stageFor, lod })` draws units with their G2 recipe (`f.model`), buildings at their damage stage with their lights; `setGround(fn)` stands units on the terrain; `onAnimEvent((i, e, x, z) => ...)` gets each clip event with its data; `rect` culls statics with `bounds`, units and lights to the camera. The world uses sim field names (`f.x`, `f.z`, `f.px`, `f.pz`, `f.yaw`, `f.team`, `f.kind`), so GI can pass the sim world.
- Each unit with a pose table gets its own animator (`engine/anim` `createAnimator`): idle, a move clip with ground speed, and the attack clip timed so its `hit` or `release` event lands on the sim hit (`warpEventTo`). Springs (`spring`) sway wings, ears and packs and kick on hits; tails and scarves follow `createChain`; the head turns to its target with `lookAt`. The rig is skinned with `renderer.boneRow()` and drawn with `drawList.skinned`.
- `TURN_RATE` is 720 deg/s in radians: stand-in units turn their facing and their velocity at this rate, so a turn-around is a short arc. `wrapAngle(a)` wraps to -pi..pi. Units are drawn with yaw interpolated by alpha along the short way.
- The stand-in world: `spawn(kind, team, x, z, { vx, vz, range, home, attack, atkPoint })` (movers face their velocity; `atkPoint` defaults to 0.35 x `attack`), `settle()` (attackers take the nearest enemy as `f.tgt` and face it; `step` runs it once if needed), `step(dt)`, `log(since)`. Attackers face their target while attacking.
- Object ids: units use `UNIT_ID0` (140) and up, wrapping after 116; props use 11 to 139 (`scenes.js`). `HERO_H` is each hero's stand-in height in tiles (about 24 px at zoom 1).
- Springs and chains are a zero-mean layer clamped to 4.5 deg on the keyed pose. Springs, chains and the head look are posed only on pose-step frames (`anim.stepped`) and held in between. Chains start at their hanging rest. The attack clip runs on the drawn time (`atkT - (1 - alpha) * dt`), so its hit draws on the sim hit tick.
- `animOf(id)` -> `{ unit, clip, time, rate, mode, scale, x, z, yaw, target, stepped, springs: [{ joint, angle, v }], chains, events }`.
- Optional world fields the view reads: `f.atkSeq` (count of attacks started), `f.atkT` (seconds since that start), `f.atkPoint` (hit time in seconds), `f.gen` (slot generation). The stand-in world fills them and logs `attack` and `hit` (`world.log(since)`).
- Lights in a scene with `torch: true` burn only when the mood has `torchesOn`. `setMood` passes the mood in. Statics with `torch: n` (lamp heads, the Watch windows) glow with emissive n x the mood's `torch.scale` and are skipped when torches are off.
- `stats` -> `{ units, lights, particles, statics, rigs, animMs }`. `numbers` is the count of damage numbers drawn.

## game/view/camera.js

Exports: `createGameCamera`

- `createGameCamera(pixelCamera, { map, reducedMotion, heightAt })` -> `{ set, pan, zoomBy, setZoom, follow(fn), setLock, toggleLock, setFollowing, setHeight(fn), shake(px, seconds), update(dt, rng), info() }`. The target sits on the ground height (`heightAt`).

## game/view/select.js

Exports: `createSelection`, `PREVIEW`.

## game/view/scenes.js

Exports: `SCENES`, `SCENE_NAMES`, `LATER_SCENES`, `WINDUP`

- `WINDUP` is 0.35: the hit comes 0.35 x the attack interval after the attack start (BIBLE). Testbed units use BIBLE intervals and speeds. Object ids: ground and lane 1, bridge or paving 2, Crown ring 3, Watch 4, bolts 5 to 7, water 8, crystals 9 and 10, every other prop its own id from 11 to 139.

## game/view/standins.js

Exports: `standHash`, `bankJitter`, `segDist`, `alongMat`, `mat`, `ground`, `riverBed`, `laneStrip`, `paving`, `waterPlane`, `pine`, `lampPost`, `lampHead`, `watch`, `watchWindows`, `crownRing`, `ruin`, `rock`, `crystal`, `orb`, `brazier`, `creep`, `caster`, `siege`, `hero`, `bush`, `rigStandin`, `BUILDERS`

- `ground(o)` paints grass (no lane, no tile checks); the river bed comes from `riverBed(d, river, depth, bankJit)`; `bankJitter(x, z)` moves the bank line up to about 0.75 tiles so the shore is not the mesh grid. `watchWindows()` is the Watch's lit windows, drawn as a torch static. `laneStrip(lane, colors, cut)` lays the lane as flat stones with edge stones on both sides. `crownRing()` is a broken stone ring (radius 4.5 tiles, 26 blocks, two gaps) with 8 emissive cracks, set across the river with legs on both banks. `rigStandin(rig, look)` builds one box per bone, skinned to that bone; `alongMat` places a box along a bone.

## game/view/index.js

Exports: `createSceneView`, `createStandinWorld`, `KINDS`, `createGameCamera`, `createSelection`, `SCENES`, `SCENE_NAMES`, `LATER_SCENES`

- The one door into the view for `main.js`, `test.js` and later packages.
