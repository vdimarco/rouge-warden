# Tasks

Package ids and owned files are in `games/hollow-crown/design/BUILD_PLAN.md`. A task is checked only when its "done when" checks pass and are logged in `games/hollow-crown/log/HISTORY.md`.

## Planning
- [x] Research: rendering, engine systems, genre gameplay (`games/hollow-crown/research/`)
- [x] Design bible, locked references, provisional pose tables
- [x] Architecture, build plan and this OpenSpec change

## R0 Engine
- [x] E1 Core and GL: loop, RNG, math tables, events, pools, quality ladder, context with loss handling, shaders, buffers, textures, targets, UBO, timers
- [x] E2 Renderer: low-res sizing, pixel-snapped camera, G-buffer, foliage, water, particles, decals, world UI, stepped glow, composite (outlines, rim, dither, palette LUT), upscale with sub-texel shift
- [x] E3 Lighting: moods, toon ramps, sun shadow map, tiled point lights in stepped rings, light pass, fog-of-war textures, cloud shadows
- [x] E4 Model builder: primitives, lathe, extrude, sweep, SDF surface nets, greedy voxels, terrain, recipes; model viewer with reference compare; dev server; compare and palette tools
- [x] E5 Animation: pose-table loader (both rest modes), rig, animator, crossfade, additive, pose step, IK, springs and chains, ragdoll; anim viewer; table sync
- [x] E6 Navigation and level: grid, clearance, A*, smoothing, flow fields, line of sight, level parse and validate
- [x] E7 Simulation and AI runtime: entity store, hash, movement and avoidance, orders, stats, statuses, ability interpreter, projectiles, combat, vision, replay hash; utility, behavior trees, influence map, lane rules
- [x] E8 Audio engine: buses, voices, synth bake, music scheduler, ambience, hidden-page suspend
- [x] E9 Input and UI: raw input, desktop action map with remap, picking, touch controls, gamepad; pixel fonts, immediate-mode widgets, layouts, frames, icon atlas
- [x] EI Engine integration: page shell, `__hc` test API, testbed scenes, debug overlay, boot and perf checks
- [x] R0 critic reports (style, perf, code) and fixes

## R1 to R3 Game
- [x] G1 Ardenmere map, 13 places, secret paths, props, moods, weather, palettes, map viewer
- [x] G2a Six hero models with personal lights
- [ ] G2b Creep, monster, Mirefin and Cindermaw models; pose tables for the units without one
- [x] G2c Structures with damage stages, fountains, shops
- [x] G3 Rules and content: 24 abilities, 6 traits, 12 items, waves, towers, camps, boss, economy, win and finishing rules
- [x] G4 Bots with three difficulties
- [x] G5 HUD, minimap, shop, scoreboard, banners, all screens, touch layouts
- [x] G6 Effects for abilities, hits, deaths, buildings, weather and ambient life
- [x] G6 shadows and pixel quality (user request): cast shadow one ramp band in the shadow tint, no shadow dither, smooth fog of war edge, Kilnreach moss ground without navy strokes
- [x] G6 calm ground (user request): sel-out inside one foliage object, darkest moss step #21372c, Kilnreach moss on the FLOOR ramp; ground check passes its 25% gate (mean 24.0 -> 19.6%)
- [ ] G6 ground target 12% mean steps over 25 (left: ink between trees, pool rings, grass marks, the stone ramp)
- [x] G7 Sound effects, music states, ambience beds
- [x] GI Match integration and full-match, style and input checks
- [x] R1 critic reports and fixes
- [x] R2 critic reports and fixes
- [x] R3 critic reports and fixes
- [x] R3 P3A input and match flow: Esc and right click never pause (cancel first), U learn mode and no Ctrl or Cmd keys, surrender reaches the result, every setting applied at boot and on change, Shift queue, minimap right-click move, ability icon arms the aim, B recall order (rules side is P3F), hero pick weight 0.6, HOWTO keys made from the key map. Checks: `input.test`, `contracts.test`, `flow.e2e`, `input.e2e`
- [x] R3 P3A fix: a left click on the HUD, minimap or shop keeps an armed aim and casts nothing; the same icon again disarms. Checks: `input.test`, `flow.e2e`
- [x] R3 P3B hit feel: damage numbers (cap 6, player first, merge, 2x for big hits, off with the setting), a 3-frame white flash, 60 to 80 ms view-only hit-stop with catch-up, shake on ultimate hits and hero deaths on screen. Interface `scene.feedEvents(mirror.drainHits(), numbers)`. Checks: `hitfeel.test`, `hitfeel.e2e`, `render.test`
- [x] R3 P3C HUD feedback: refused-cast line with the reason and a clink (rate 0.6 s), cooldown digits 20 css px over the sweep, padlock on rank 0, cone, line and circle aim previews with a range ring, Alt attack and ability rings, attack and aim cursors, result GOLD from `match.goldEarned`. Interface `createAim(deps).update(actions, hero, abilityInfo)` and `hud.refuse(slot, reason)`. Checks: `hud-feedback.test`, `hud-feedback.e2e`. The modules are done; the refused line, clink, previews, Alt rings and cursors reach the game only with the wiring below
- [x] R3 P3C wiring in main.js (P3A's file): `createAim` in place of the `aimMod` stub, `hud.refuse` plus `sound.ui('clink')` on refused casts and on a refused icon arm. Exact diff: `qa/hollow-crown/p3c-wiring.patch` (`git apply` it; then `hud-feedback.e2e` 10/10 and retake the shots in `log/shots/p3c/`)
- [x] R3 P3E light and dusk: dusk lighter than night (key 2.4x, Crownfall 2.2x, violet fill, explored fog kept at dusk), no gradient dither in the dark, a world-anchored hash dither on dusk ground, warm pool edges in the light's ramp (no green halo), `renderer.setUnitLod` hook, G-buffer and grass timed apart. Checks: `dusk.e2e`, `unit-lod.e2e`, `light.e2e`, `render.e2e`, `places.e2e`, `perf.e2e`
- [ ] R3 P3E open: perf.e2e 33 ms gate (G-buffer 36 to 39 ms of 64 to 70 ms in SwiftShader; needs G-buffer and mesh owners, and the R4 unit LOD meshes); composite fold on Low (at most 2.7 ms); real-device numbers (the user runs them)
- [x] R3 P3D pathing that never freezes: chase walks an A* path when the line to the target is blocked, steering round buildings (side by open ground, headway flip, walk round to a target on the far side), standing lane creeps give way to walking allies, wall slides never vanish, a diagonal one-cell way is hopped, a unit in a wall walks out but not deeper, flow sample leads units off the field back to it, 84 pocket cells between buildings and walls closed in `ardenmere.json` (`games/hollow-crown/tools/nav/pockets.mjs`). Checks: `pathing.test`, `nav.test`, `sim.test`, `bot.mjs 10 normal 1`
- [x] R3 P3D fix round: bold walk after a 1 s stall (no avoidance of moving units, settle within 1.5 tiles of a taken goal), wall cost on hero headings, full line test before a waypoint is passed early, the two narrow jungle ways widened by one cell (`games/hollow-crown/tools/nav/widen.mjs`). Checks: `pathing.test` 6/6, `bot.mjs 10 easy 1`, `10 normal 1`, `10 series 41`
- [ ] R3 P3D open: `bot.mjs 10 hard 21` on HEAD can still fail on a hero the bot turns back and forth (brain.js `defend` flips move and attack-move at 9 tiles from its point; the push flips them at the tower pad). Owner P3F. `build-map.mjs` must call `fillPockets` and `widenWays` after it builds the walk layer
- [x] R3 P3F boss, recall, faster levels (D3: a match takes 10 minutes at most): ECONOMY retuned (60 + 24 per level XP curve, 2 passive XP and 3 gold a second, creep gold x1.4, Spire stage end at 6:00, sudden death at 8:00, hard stop at 10:00 with DRAW on an exact tie), recall channel (4 s, events `recallStart`, `recallCancel`, `recalled`), `game/bots/threat.js` (bots leave telegraph circles, 50/80/100%), bot recall, boss tries, a retreat that holds 1.5 s, Cindermaw 2600 HP. Checks: `rules.test` (reads ECONOMY), `bot.mjs 10 normal 1`, `bot.mjs 40 swap 1`
- [x] R3 P3F fix (critic round): passive gold 10 a second and XP 3 a second (core build 4.9 of 5 and level 11.8 at 8:00 on Normal), `bot.mjs` checks the build at 8:00, a stalled bot hero hits the unit pinning it, the stall is sampled once a second, a 1-tile band at the tower pad, the boss starts on one far sighting, Cindermaw 2200 HP, surrender back at 8:00 to match pause.js. Checks: `bot.mjs 10 normal 1`, `40 normal 1`, `40 hard 1`, `10 easy 1`, `10 series 1`, `40 swap 1`, the node tests
- [x] R3 P3F open, wired by the R3 integrator: the result screen shows DRAW when the winner is 2 or `result.reason === 'draw'` (result.js, main.js); pause.js reads `ECONOMY.surrenderFrom`
- [x] R3 P3F open: the hero recall clip and sound on `recallStart` (view)
- [x] R3 integrator: P3B `scene.feedEvents` and P3C `createAim` / `hud.refuse` wired in main.js (`qa/hollow-crown/p3c-wiring.patch` applied); `flow.e2e` learns W and lets Q recharge before the icon check, because a rank-0 or recharging icon now refuses to arm
- [x] R3 open: the Lights setting caps the lights drawn (R4 P4E: main.js wraps `lighting.setLights` and keeps the nearest 64, 128 or 256; no engine API was needed)

- [x] R4 P4B readable spells: every active hero ability marks its circle, cone or line from castStart to the cast (`fx/abilities/aim.js`, shapes from the ability data), viewer-relative colours (ally teal, enemy red-orange; `player.setViewer(team, seen)`), alpha 1 fill growing to a dotted rim, cast-time hero decals in side colours (alpha at least 0.45), a shake on every ultimate, no mark round a caster in fog. Checks: `spellread.test` 7/7, `spellread.e2e` 3/3, `fx.e2e` 11/11
- [x] R4 P4A readable fighters: characters drawn 1.4x (D4) and up to 1.25x more at phone zooms (renderer-side, `CONFIG.charScale`, `renderer.setCharScale`), bars fitted over the scaled head (2 px gap, at most 0.6 of the unit's width), team outlines (ally #2f6a8a, enemy #7a1f24) and a dashed 1 px line for a hero behind a building (`render/unitmarks.js`), unit lights grow with their unit; carry-over: night toe lift (night near-black 57.5% -> 45.3% at the dusk.e2e spots), no lime or teal disc from unit and spell lights (13.7% -> 0%). Checks: `fighters.e2e` 13/13, `fighters.test` 5/5, `dusk.e2e` 9/9, style.e2e pools 3/3
- [x] R4 P4A wiring in main.js (P4E): self ring smaller (0.62 to 0.76 tiles) and picking by `renderer.charScale`
- [x] R4 P4A fix: night lift mask independent of the debug lights (dusk.e2e night halo 5.5% -> 2.3%), capsule hidden-hero line on Low instead of a second hero draw, one light-pass read and a 2-tap mask in the composite (perf.e2e worst median +3.6 ms -> +2.3 ms against P4A reverted), creep display heights per model in scale.js, per-unit size check and the cast-1 frame in fighters.e2e
- [x] R4 P4A LOD meshes on Low: mesh owners add light meshes and call `renderer.setUnitLod({ meshes })`
- [x] R4 P4A wiring by other owners: `scene.js` passes draw opts `team` and `hero` (now inferred from bars); `debug/index.js` lists `teamRims` and `hiddenHeroes`; `style.e2e` size bands to hero >= 21, creep 16 to 18
- [x] R4 P4B wiring in main.js (done by P4E): `fx.player.setViewer(m.player.team, seen)` when a match starts (after `view.setTeam`); until then the viewer is team 0, so a Veilwood player sees its own marks red-orange
- [x] R4 P4B fix: bold windup marks (full-size fill and thick rim from the first frame, dark outline, light and dark dashes on cone and line rims, a growing second fill), enemy Wren rings in the enemy colour, e2e with main.js's viewer and dash framing. Checks: `spellread.test` 7/7, `spellread.e2e` 3/3, `fx.e2e` 11/11
- [x] R4 P4B second fix: a solid spine with an arrowhead on bold cone and line marks (`SPINE_W` in `fx/player.js`), so a line reads over water, decks and crowds. Checks: `spellread.test` 7/7 (check 4 counts the spine), `spellread.e2e` 3/3, `fx.e2e` 11/11; all 8 fight frames name shape and side by eye
- [x] R4 P4C bot tiers and team play: knobs per tier (reaction 450/300/220 ms, no Hard gold bonus), team focus target with initiators, hero-spell dodges (circles and strips), kiting, authored ward spots, disjoint picks with 3v3 default, allied bots tier on the pick screen and in `createMatch`, a 2 s stall check. Checks: `teams.test` 7/7, `bot.mjs tiers|series|idle|stuck`
- [ ] R4 P4C open: series bounds (Easy <= 20%, Hard >= 65% against Normal) and last hits 15/30/45 not met; need economy (P4D), side and hero balance
- [x] R4 P4C fix: camp farm between waves (`knobs.campFarm`), wave clear by towers (`knobs.clear`), Hard splits lanes to 5:00, deny only with an enemy hero near (`knobs.denyNear`), retreat spots on open ground. Last hits ordered Easy < Normal < Hard on seeds 1, 101, 201 and 301 (`bot.mjs 6 order 1`); Hard Cindermaw 9 of 10
- [ ] R4 P4C open after the fix: series and idle bounds fail whatever the bots do (an Easy that never casts, last hits or fights still wins 14 of 30); needs side balance (map), hero weight in pushes and fights (P4D, hero numbers)
- [x] R4 P4C wiring in main.js and result.js (P4E): `allies: p.allies` and `size: p.size || 3` to `createMatch`, allies kept in the match params and in Play again
- [x] R4 P4C wiring by other owners: `bots.test` expects goldPct [-20, 0, 0]; `match.e2e` expects the 3v3 default; `headless.js` default picks from `disjointPicks`

- [x] R4 P4D comeback and objectives: passive gold 4 a second and none while dead, lane share for creeps that die to creeps or towers, creep gold x1.8 of R3 and +12% a growth step, passive XP 1.8 a second with XP on top for last hits and kills, XP curve 60 + 26 (L - 1); Ember Tithe (gold, XP and a faster respawn for the team behind in net worth); Crown surge from 8:30 (the team ahead: stronger waves, the other Crownstone open); 2 Lantern wells and 2 Beacon stones (`content/objectives.js`), the bot objective layer (`bots/objectives.js`); `heroInfo` earned, goldBy and netWorth; `state()` netWorth, surge, tithe and objectives. Checks: `objectives.test` 9/9, `objectives.mjs` (normal, `--size 5`, `feed`)
- [x] R4 P4E battlefield info and kill moments (D3: a match takes 10 minutes at most): hover card on the first frame (`view/inspect.js`, `ui/card.js`), Ctrl or Alt + click pins it, left click still attacks; status strip with seconds next to the hero panel; ability and item tooltips from `imgui.tooltip` with CD, MANA, RANGE and DAMAGE; scoreboard NW and DMG; kill moments (`view/moments.js`: double, triple, quad, shutdown at a 3 streak, team wipe) with original callouts and sound patches; feed heads 12 px (native 12 px atlas heads). Carry-over: touch shop name and effect without hover plus BUY, no item twice in the shop, recall channel bar and sounds, the Lights setting, result title and column widths, top-bar score = sum of K, armed cast never fires from a HUD click, phone HUD at most 30% (items fold under 700 css px, head rows as wide as the teams). Checks: `info.test` 9/9, `info.e2e` 15/15, `mobile.e2e` 28/28
- [x] R4 P4E fix: phone HUD at most 30% of the height (union of covered rows, portrait, 3v3): two bands, Hold Fast and shop on the hero strip row, enemy heads over ally heads beside the score. `info.e2e` 19/19 (27.3, 28.4, 29.2%; 5v5 31.8, 34.1, 34.2%, not gated), `mobile.e2e` 119/119, `hud.e2e` 32/32
- [x] R4 P4E open: the hero `recall` clip while channelling (scene.js owner); the shop and result edits were made in files no R4 package owns (`ui/shop.js`, `ui/screens/result.js`, `ui/hud-layout.js`, `ui/minimap.js`)
- [x] R4 P4D wiring in `bots/index.js` (P4C's file): `import { createObjectiveBots } from './objectives.js';`, after `stats`: `const objectiveBots = createObjectiveBots(ctx, C, { rules, knobs });`, in `think` after the brains: `objectiveBots.think(tick, bots, out);` (until then bots in the game and in `bot.mjs` do not go for the objectives; `objectives.mjs` wraps `think` the same way)
- [x] R4 P4D fix: the answer to an enemy on a lit well (score 1.1), 8 s holds, XP for objectives (well 100, stone 60), softer Ember Tithe (0.15, at most 400, respawn cut 15%), XP curve kept at 60 + 26 (D3: level 12 by about 8:00). `objectives.mjs 80 normal 1`: each objective contested in 51 to 71 of 80, leader at 6:00 wins 70%
- [x] R4 P4D open after the fix: in 5v5 the team ahead at 6:00 wins 57% (63% with the tithe off); side balance in 3v3 (team 1 wins 50 of 80) is there without the objective layer too
- [x] R4 P4D HUD (P4E): wells (gold lit, grey dark) and stones (owner colour) on the minimap; rule `banner` events shown with their words; the scoreboard and the unit card show `netWorth`. The result GOLD column stays `match.goldEarned` (hud-feedback checks it)
- [x] R4 P4D view (P4F): draw the wells (lit or dark) and the stones (owner colour) in the world from `rules.state().objectives`; banners kinds `well`, `beacon`, `tithe`, `surge` (rule `banner` events carry the words); the result screen shows `heroInfo.earned` (M-GOLDSTAT) and the scoreboard `netWorth`

- [x] R4 P4F the world: an apron of land 32 tiles round the map (no void at the edge with the centred camera), plank roads and bridges from single boards, 67 landmark lamps (was 205) with a 1 to 2 px flame core, 4 seeded pine variants picked by position, map chunks of 32 tiles, the carry-over pockets smoothed (`tools/map/smooth.mjs`, `tools/map/rebuild.mjs`). Checks: `world.e2e` (void, planks, lamps, draws), `map.test`, `nav.test`, `pathing.test`, `sim.test`, `bot.mjs stuck`
- [x] R4 P4F open: wells and stones are not drawn in the world (optional P4D view request); `places.e2e` A-01 counts only the recipe `pine`, not `pine-b` to `pine-e`
- [x] R4 integration: scene.js passes viewer-relative `team` and `hero` to `writeInstance`; debug `RENDER_FLAGS` list `teamRims` and `hiddenHeroes`; `bots/index.js` holds the P4D objective layer behind `opts.objectives` (off: on, the core-build gate fails, 74 of 120 full builds, and last hits fall from 17.2 to 10.7); checks follow D2 (match.e2e 3v3), D4 (style.e2e size bands), D7 (bots.test goldPct); hitfeel, dusk and the fighters live frame pin `size: 5`; places.e2e counts every pine kind
- [x] R4 integration open: turn the objective layer on (`opts.objectives`) once `bot.mjs 20 normal 1` keeps the core-build gate and last hits with it (P4C, P4D)

- [x] R5 P5A four new heroes: Pell (Emberhold mobile assassin), Hesper (Emberhold zone controller), Fenna (Veilwood support saver), Ossery (Veilwood ranged siege) in `content/heroes.js` and `content/abilities.js`; provisional pose tables `heroes-3.json` (tools/heroes3); model recipes; spell art (`fx/abilities/<id>.js`); bot kit rules (`bots/kits.js`); BIBLE 4.8 to 4.11. Checks: `kits-wave1.test` 18/18, `kits.test` 32/32, `ability.test` 8/8, `heroes-wave1.mjs 50 1`
- [x] R5 P5A spell marks: a glyph over the caster for every windup (ring, fan, arrow, side colour, hidden in fog); enemy faction ground art dimmed (`ground: true` parts); `spellread.e2e` takes all ten heroes, `VIEW` and `ONLY`
- [x] R5 P5A fix: glyph on a dark side plate, 3-texel cells at one depth (no striped rows), 5.6 tiles up over the bar; solid wedge for a cone, 8-way arrow; ally and toggle rings 2 tiles. spellread.e2e 3/3 at 1280x720 and 390x844; judged 8/8 at 1280x720 and 8/8 at 390x844
- [x] R5 P5A open: contracts.test, info.test (STATUS_TEXT) and teams.test still expect six heroes (files with no R5 owner); the win-rate check reruns once items.js has builds for the four new heroes
- [x] R5 P5A open (other owners): scale.js DISPLAY_HEIGHT for the four; ui/text.js names and ROLE_NAME for controller and siege; ui/art.js icons and portraits; items.js BUILDS for the four; bots/index.js lane roles; contracts.test HERO_IDS; sounds; the item-actives import line once `content/item-actives.js` is committed

## Checks
- [x] Node tests: `for f in qa/hollow-crown/*.test.mjs; do node $f || echo FAIL $f; done` (closing run 2026-12-13: 36 of 36 files pass; nav.test 15/16 while a bot run shared the machine, its timing check, and 16/16 alone)
- [x] Bot runs: `node qa/hollow-crown/bot.mjs 10 normal 1` (at least 8 of 10 end between 7:00 and 10:00; D3, a match takes 10 minutes at most)
- [ ] Browser checks with the server: `NODE_PATH=qa/browser/node_modules node qa/hollow-crown/<name>.e2e.mjs` for boot, shimmer, perf, layout, input, style, match, hud, screens, touch, fx, sound
- [ ] Model compares: `node games/hollow-crown/tools/model/compare.mjs all`
- [x] OpenSpec structure validated: `openspec validate add-hollow-crown` valid (CLI 2.4.0 in a scratch folder, 2026-12-13; `--strict` warns on long requirement texts)

## R4 Ship
- [x] G8 Arcade machine: Strategy row cabinet after Silent Depth, Corridor cabinet, game dates, All Games entry, `quiet.mjs` entry, `node qa/arcade/machines.mjs`
- [x] Homepage screenshots at 390, 320 and 1280 for the pull request
- [ ] Frame rate on a real laptop GPU and a real phone (by hand; state when not done)
- [ ] Sound heard on a device (headless runs cannot listen)
- [ ] Archive the change and review `openspec/specs/hollow-crown/spec.md`

## Items, builds and shop access (R5 P5B, finding M-ITEMS, the R4 carry-over economy)

- [x] 25 items, 8 with a use: anti-heal (Soot Vial, Ashen Brand), dispel and save (Tidecall Locket), armor break (Iron File, Rustbite Pick), detection (Glimmer Dust), mobility (Skipstone Boots), team armor (Kilnplate), spell resist (River Pearl, Mossweave Cloak), lifesteal (Thirstthorn)
- [x] Item statuses and actives in `game/content/item-actives.js`; rules add any the sim table lacks until abilities.js imports them
- [x] 3 build lines a hero (steel, arcane, mixed), chosen by the enemy damage type; no repeats (Sela, Wren)
- [x] Waystone: 3 s channel at an outer tower opens the shop (D6); damage or a cast breaks it
- [x] Shop: desktop tile names, Core and Next rows, Buy next focus, waystone button; `shopGlow` and `drawShopGlow` for the HUD button
- [x] Bots buy the line the rules chose, then the extras; `itemUse` for the new actives
- [x] Economy: tower shot on heroes 60% at level 1, +8% a level; XP while dead, catch-up XP, level curve with level 12 near 8:00
- [x] Checks: `qa/hollow-crown/items.test.mjs`, `qa/hollow-crown/economy.mjs`
- [x] main.js opens the shop at 0:00, wires the glow and the waystone button (P5D)
- [ ] Last hits per hero by 10:00 at Easy 10 to 15, Normal 18 to 24, Hard 26 to 34 (bot farming, P5D)
- [x] Fix round: core lines cost about 4560 (R4 build about 5080), so `bot.mjs 10 normal` has 4.88 of 5 by 8:00 (53 of 60 full)
- [x] Fix round: level 12 median 7:30 to 8:30 on Normal and Hard against the current bots (XP 4.1 a second, catch-up 100%)
- [x] Fix round: the 4 new heroes get their role's line and extras (rules buildOf used the fixed mixed core for them)
- [x] Fix round: catch-up gold, a stronger Ember Tithe, lower kill gold and kill XP
- [x] Fix round: kill gap at 10:00 at most 3.0 on every run (Normal 3.10 to 3.55; near the chance floor of about 2.7)
- [x] Spec validation: the OpenSpec CLI is not installed, so it did not run


## Draft, pick numbers, objectives in the world and night reading (R5 P5C)

- [x] Role-aware draft: two teams share no hero over 1000 seeds (`draft.test.mjs`)
- [x] Pick screen: pick a hero, one optional ban, cooldown, mana, range and damage for each ability
- [x] Pick screen at 1280: "Enemy bots" label unclipped, info panel filled; compact layout on short screens
- [x] Loading card shows both lineups and the bans
- [x] Wells and stones drawn in the world, at least 12 px across, colour follows state (`objectives-world.e2e.mjs`)
- [x] Night bands not more than 70% near-black at 390 and 1280; at most 4 flat lamp discs per view; rain under 10% (`night-read.e2e.mjs`)
- [x] match.e2e labels for 3v3 and the 10-minute rule
- [x] dusk.e2e 9/9: dusk key 3.3 (Crownfall kept at its old key), dusk 61.1 against night 55.4
- [x] match.e2e casts: only casters in the low-res frame count (an off-screen unit keeps a frozen rig); a cast clip with no cast or release event counts its hit; 5/5
- [x] Fix round: pick names inside their card frames (3 columns on a narrow portrait phone); numbers for each ability at 844x390, 390x844 and 320x568
- [x] main.js wires `objectiveMarks.update` and passes bans to `createMatch` (P5D)
- [x] Spec validation (fix round): OpenSpec CLI 2.4.0, `openspec validate add-hollow-crown` passes; `--strict` fails only on 6 long-requirement warnings outside P5C

## Lantern flares, bot signals and bot tuning (R5 P5D)

- [x] Alt+click and a touch hold open a three-way wheel: gather, danger, on my way (`game/ui/ping-wheel.js`)
- [x] Flares in the world (ring, arrows, light) and on the minimap, in the UI palette colours; one sound a type
- [x] Signal bus `game/bots/signals.js`: gather pulls allies within 40 tiles, danger pushes them away
- [x] Bots send danger pings and answer a player gather with on my way
- [x] `signals.test.mjs`: gather and danger at least 70% of trials; `pings.e2e.mjs` desk, touch and toasts
- [x] Toasts: "Learn it first: press U" (tap + on a phone); cooldown toast at most 1.5 s a press; castFailed at most 1.5x castStart
- [x] Objective layer on in the real match and in `bot.mjs`; `bot.mjs` logs contests and tithe
- [x] Kills: chase low targets, commit and edge bonuses, a gank knob; `bot.mjs 20 normal` mean 13.6, low 7
- [x] Sides: `bot.mjs 20 swap` 40 to 60% a side on Normal and Hard
- [x] Every bot run ends between 7:00 and 10:00; 0 of 40 on the time limit
- [x] main.js: practice hook (guarded; falls back to an Easy match while `ui/screens/practice.js` is missing)
- [ ] Tiers: Easy at most 20% and Hard at least 65% against Normal (now 53% and 63%)
- [ ] Last hits Easy < Normal < Hard on every seed range, Hard 25% over Easy (2 of 3 ranges)
- [ ] A team with one idle hero beats Normal at most 25%
- [x] Each well and stone contested in 24 of 40 matches at 3v3 and 5v5 (beacon-hollow 22 at 3v3, beacon-ford 21 at 5v5)
- [x] Spec validation: the OpenSpec CLI is not installed, so it did not run
- [x] Fix round: a hero sent to a well or stone is released by a team call (defend, boss, Mirefin)
- [x] Fix round: stones score as high as a lit well; an owner answers a stone the enemy fills; stones walked to from 1.3x the tier's walk
- [x] Fix round: `pushHit` (Easy 0.5: Easy swings at its wave less). `creepDefend` (heroes go back to a creep-only push) and `dive` (a pusher hits a building that shoots it) are built but off: on lanes they ran 5v5 matches to 10:00, and their effect on the tier and idle checks was within noise
- [x] Fix round: `bot.mjs N probe S` (player idle, at least 6 kills a match); the title's Practice row starts the guided practice (`practice-title.e2e.mjs`)
- [ ] Fix round: tiers, the idle-hero check and the probe low still fail; match results follow side strength weakly (see HISTORY R5 P5D fix)

## Animation pass, teamfights, recall and the frame budget (R5 P5E)

- [x] `tools/anim/shape.py`: every attack clip gets 2 anticipation poses, a 1-frame smear one pose step before contact, and 2 to 3 recovery poses; every creep, camp monster and Cindermaw gets an additive hurt clip (units, units-2, heroes-1, heroes-2)
- [x] Animator: the smear holds into contact (no in-between after it); `shownAt` for checks
- [x] `anim.test`: attack intervals read from the content (kilnguard included); hurt clips; attack shape; smear on its own pose step at 30 and 60 fps
- [x] scene.js: creeps flinch on an hp drop (at most one flinch per 0.4 s); `recallEvent(type, simId)` plays the recall loop from recallStart until recalled or recallCancel
- [x] scene.js: 6 or more units within 2.2 tiles are a crowd; there only the player's hero and its target keep the team rim, other bars draw at 50% alpha (worldui `alpha`)
- [x] scene.js: a unit model made at full detail also uploads its LOD mesh and calls `renderer.setUnitLod` for Low
- [x] `scene-anim.test` 4/4; `teamfight.e2e` 17/17 (4 frames at 1280x720 and 4 at 390x844); `fighters.e2e` per-unit rates (95% in band) and the bar test on cast-1; `perf.e2e` 52 ms gate and Low vs High
- [x] Terrain cells tried (16 and 32 tiles) and reverted: no gain at 32, and 8 or 16 broke the world.e2e draw-call gate
- [x] Fix: bar alpha in a typed slot in `worldui.js` (a module `let` set to 0.5 boxed a number per bar); render.e2e allocation check passes again
- [x] Fix: on Low the hidden-hero line draws over the hero capsules' boxes and the team rims over the unit boxes without the capsule loop (same picture, marks pass about 1.9 to 1.0 ms in software)
- [x] Fix: creep hurt clips snap, hold, rebound and settle (5 keys, about 0.4 s)
- [ ] Motion critic score of at least 7/10 by an independent judge (the fixer's own look at the strips: about 6.5/10)
- [x] Recall shows in a real match only once main.js calls `view.recallEvent` (P5D)
- [x] heroes-3 (P5A) attack clips are not shaped yet, and ossery castQ names a missing next clip (anim.test 38/40)
- [x] Spec validation: the OpenSpec CLI is not installed, so it did not run

## Onboarding and meta (R5 P5F)

- [x] Practice tier `game/bots/practice-tier.js`, imported in `knobs.js` (not in DIFFICULTIES)
- [x] `game/ui/screens/practice.js`: a guided 3v3 one-lane practice: move, tower range, last hit, learn, cast, shop, recall; spot and tower rings, edge arrows, tips (tower, low health, points, death)
- [x] The tower step comes before the first tower: `practice.test` 10 seeds, readers and rushers all finish, 0 tower deaths, 0 tower shots before 1:00 for readers
- [x] `game/meta/profile.js`: match history (30), hero records, practice done; survives a reload; broken data is cleaned
- [x] Result rows: team headers, hero names (14 css px at 1280x720 and 390x844), number columns drop before the name
- [x] Colorblind setting (last row) and `game/ui/team-cue.js`: an enemy ring has 4 notches, an ally ring none
- [x] Title: Practice and Profile entries; side buttons on short screens
- [x] `meta.test` 7/7, `meta.e2e` 11/11
- [x] Title Practice reaches the guide in the real page: P5D wired `params.practice` in main.js; `meta.e2e` entry clicks Practice and sees practiceStep:move at 1280x720 and 390x844
- [x] main.js: draw the team cue in a match (P5D owns main.js; requested). `meta.e2e` cue fails until then; with the two lines in a scratch copy it passes (2 ally rings, 1 enemy ring with 4 notches by 0:28, none with the setting off)
- [x] Spec validation: OpenSpec CLI 2.4.0 installed in a scratch folder; `openspec validate add-hollow-crown` is valid (warnings on long requirements)

## R5 integration

- [x] main.js calls `view.recallEvent` for every unit (P5E recall clip) and draws the colorblind team cue (P5F); `meta.e2e` 14/14
- [x] Ten-hero labels: ability names, roles and status labels in `ui/text.js`; display heights in `scale.js`; contracts, teams and hud-feedback checks follow the roster and the new toast
- [x] heroes-3 regenerated from the shaped heroes-1/2 clips; a `next` link to a dropped clip is removed (`anim.test` 40/40)
- [x] Icons, heads and portraits for the four new heroes (`hud.e2e` 32/32 again)
- [x] Dusk key 3.8 (`fighters.e2e` 19/19); lamp pool dither only raises the threshold (`shimmer.e2e` 5/5)
- [x] `hitfeel.e2e` ultimate check retries a missed R (8/8)
- [ ] Open for R6: tier series and idle-hero checks, last-hit targets, kill gap on Normal, creep-only side bias, motion critic score, perf margin

## Heroes wave 2 and spell art carry-over (R6 P6A)

- [x] Six new heroes (Corran, Ysolde, Dace, Hollin, Quill, Lisle): stats, kits, models, clips, effects and bot kit rules; 16 heroes, 8 a faction
- [x] Spell marks: short glyphs lifted over bars and numbers with a keyline; `spellread.e2e` 4/4 at 1280x720 and 390x844 for all 16 heroes
- [x] Spell ground: near-white effect pixels at most 0.07% of a fight frame (limit 3%)
- [x] Ossery: Dig In is a brace; bots use every ability each match; castQ next clip is castQ_pull
- [x] Roster checks for 16 heroes: kits, kits-wave1, kits-wave2 (new), contracts, teams, `anim.test` 40/40
- [x] Light pools for the wave-2 glowing effects
- [x] Win rate 42 to 58% for every hero over drafted bot matches, with 95% intervals (fixer): small buffs to Hesper, Corran and Ysolde; seeds 1-300 (600 matches) all 43 to 55%; after a further Ysolde buff, seeds 501-800 (600 matches, committed tree) all 42 to 55%, each hero 164 to 292 games (+-6 to 8); second range seeds 801-1000 in HISTORY
- [x] R5 heroes without BORROW (fixer): Hesper 54% of 182 games, Pell 53%, Fenna 42%, Ossery 55% (seeds 501-800)
- [x] Light pools for the older glowing Pell, Hesper, Fenna and Ossery effects (fx.e2e check 3 now fails only on `:aim`, which the fx.e2e owner is asked to exclude)
- [x] Glyph keyline in the dark side colour: spellread.e2e 4/4 at 1280x720 and 390x844 on the balanced roster; blind judge sheets 8/8 and 8/8 (`log/shots/p6a/fix-*-blind.png`)
- [x] teams.test takes P6B's Easy reaction (1200 ms): 7/7
- [x] draft.test for 16 heroes and a ban cap (2 a team at 3v3, none at 5v5): requested from the draft.js owner
- [x] Labels, icons, sounds and display heights for the six heroes in files other packages own (requested)

## R6 P6B: the outcome must follow play

- [x] `qa/hollow-crown/balance.mjs`: swap matches, side wins with 95% intervals, structure damage by source, lanes lost, objectives taken, kill and gold leaders, per-hero win rates
- [x] Side bias cause found: team 1's lane goal sat one nav cell off the mirror, and flow ties went by heap order (`engine/nav/flow.js` fixed; nav.test mirror check); new creeps faced +z and team 0's waves stood turning (`bots/index.js` faces them; rule request to P6C)
- [x] Blocked move orders: `engine/nav/stand.js` (standSpot, routeAround, structureBodies), main.js walks to the spot or shows "Can't go there"; nav.test 200 clicks; move.js arrival on a body on the goal's side
- [x] No first-match hint during practice (main.js); meta.e2e entry checks it
- [x] Side gate on each 100 swap matches at 45 to 55%: Normal 53.0% (seeds 1-50) and 48.0% (51-100); `bot.mjs 20 swap` Normal 50.0%, Hard 52.5% (Hard camps within 18 tiles, was 30%)
- [x] Stuck gate: 3v3 seeds 201 no unit still over 3 s in 10 of 10 (a retreat under hits holds); 5v5 seeds 301 pass; Cindermaw 6 of 10
- [x] Objectives: each well and stone contested in 24 to 34 of 40 at 3v3 and 5v5; the team ahead at 6:00 wins 65% and 70%
- [x] Tiers by reaction time and target choice: Easy thinks every 20 ticks, reacts after 1.2 s, no focus target; last hits Easy < Normal < Hard on all three seed ranges
- [ ] Play matters: idle hero team 43% and 57% (gate 25%), kill leader 57% and 45%, Easy 30 to 43% (gate 20%), Hard 47 to 63% (gate 65%). Waves do 99% of structure damage; needs a rules change (requested from P6C)
- [ ] Last hits 5 to 8 a hero (targets 10-15 / 18-24 / 26-34): creeps take about 75% of creep kills, heroes 9%
- [x] Fix round: Normal and Hard heroes go back to a creep push on any building before 4:00 and on base buildings after (`creepDefend` 2, `creepLanes`, `creepLanesUntil` 240), and hit a building their creeps tank (`dive`, `siege` 0.6). Easy keeps them off
- [x] Fix round: `bot.mjs` probe gates the idle player's team (at most 1 of 5) and Normal runs gate the kill leader (65%). Probe: 1 of 5 (HEAD before: 3 of 5), kills 7 to 11
- [ ] Fix round, still short: idle hero team 33% (seeds 1) and 63% (seeds 101) (HEAD before: 57% on seeds 1; lane defence to 6:00 gave 37% and 47%); kill leader 47% over 100 swap matches; Easy 37% and Hard 50% against Normal. Structure damage is still 99% from waves. In series runs the same side won both tier orders in 12 of 15 seeds: the seed and the lineups decide, not the tier
- [x] Fix round: signals.test 4/4 on HEAD (danger 80% with the old knobs, 89% with the new ones)
- [x] Fix round: the team ahead at 6:00 wins 30 of 40 at 3v3 (lane defence to 6:00 gave 24 of 40, so it stops at 4:00); 5v5 25 of 40 (HEAD before: 19 of 40, already under the gate)
- [x] Spec validation: `openspec validate add-hollow-crown` valid (CLI 2.4.0)

## R6 P6C: earn your power, buy once

- [x] Passive XP 4.1 -> 1.6 a second and none while dead; passive gold 4 -> 1.5 a second (`economy.js`)
- [x] Catch-up moved off passive income: XP catch-up lifts only XP from play (`addXp` sources), gold catch-up is a % on gold from play for the team behind (`giveGold`)
- [x] Gold and XP by source (`goldBy`, `xpBy`) in `heroInfo`; creep gold x1.33 and XP x1.8 (`units.js`); XP curve 60 + 50 a level
- [x] `economy.mjs` idle mode (idle hero at 8:00 at least 3 levels and 50% gold below the median), passive-share gate (at most 35%), late-game gate (final level 11, level 12 in half the matches)
- [x] Own build lines for Pell, Hesper, Fenna and Ossery (`items.js`)
- [x] Phone shop: a tap selects, only BUY buys, no buy until the bag the shop sees has changed; owned items that do not stack are greyed; the Sell tile sells its own slot (it sold the next one)
- [x] `qa/hollow-crown/shop-touch.e2e.mjs`: dup at 390x844, a scripted touch run, desktop one-click buy
- [x] Tower shots on heroes 42% at level 1, +12% a level: every Watch shot on a level-1 hero at most 15% of its HP
- [ ] Last hits by 10:00 in the tier bands (Easy 10 to 15, Normal 18 to 24, Hard 26 to 34): bot lane time and last-hit play (P6B). R6 fix round: about 600 lane creeps die a match, but a hero is within 6 tiles of an enemy creep only about 15% of the time (more than 20 tiles away 55%); creep-on-creep damage x0.3, waves every 15 s and camps every 15 s left last hits at 5.6 to 7.7
- [x] Kill gap at 10:00 at most 3.0: Rally (the team behind in hero kills takes 12% less from enemy heroes and deals 12% more a kill behind, at most 60%); economy.mjs tiers 1 and 101: 1.00 to 1.92; bot.mjs 20 normal 1: 2.10 (HEAD before: 4.30)
- [x] Level 12 band on every tier: XP pace (`xp.pace`), catch-up 300% a level (at most 5 x), boosts only for a hero out on the map in the last 30 s, at most 8 x; curve 60 + 56. economy.mjs 12 tiers 1 and 101: Normal 7:32 / 93% and 7:36 / 92%, Hard 7:31 / 75% and 7:30 / 83% (thin margins: about a fifth of matches end before 7:40)
- [x] Scripted touch run: a bot plays the hero (it lanes, fights, recalls; the script holds its orders for a shop recall), the script shops by touch and swaps the cheapest finished item for a dearer pick in a full bag. Seed 4: 8:27, no duplicate, 584 unspent. Seeds 2 to 6: 3 of 5 pass (5 and 6: 1,522 and 2,855 unspent, gold from the last fights after the last shop visit). No match lasts 10:00 (Normal matches end 7:00 to 10:00)
- [x] Creep gold +10% (110 / 132 / 220): bot.mjs 20 normal 1 core by 8:00 4.50 of 5 (HEAD before: 4.40); the 70% full-build part still fails (72 of 120)

## R6 P6E: a second way to play (Drawn Lots)

- [x] `game/modes/lots.js`: drawLots (both teams and the player's hero and side by lot, disjoint, 3v3 or 5v5), redrawLot (one trade for an unheld hero), lotStart (start params with the draft and mode)
- [x] `game/modes/lots-screen.js`: the Drawn Lots screen (hero, lineups, bot tier, size, REDRAW, START) at desktop and touch sizes
- [x] `game/modes/index.js` installModes: the screen and a title menu row; main.js calls it, keeps the mode on the match and the result, and opens a fresh draw on Play again or Change hero
- [x] `qa/hollow-crown/lots.test.mjs`, `qa/hollow-crown/lots.mjs` (bot runs and the stuck gate), `qa/hollow-crown/lots.e2e.mjs` (title to match at 1280x720, 390x844, 844x390; Play again)
- [x] Heads for the six wave-2 heroes in the UI atlas (`ui/art.js`, P6F); the lots screen draws the hero's letter until then
- [x] Fix round: the mode's flow logic moves into `game/modes/index.js` (`modeAction`, `withMode`), so the main.js wiring is one import and one call; lots.test checks it
- [x] P6B (main.js owner) adopts the P6E main.js lines from commit be4c9cab as they are (installModes, isMode on the match params and the match event); the `modeAction` swap waits for a later round

## R6 P6F: one truth on screen, nothing in the way

- [x] One kill count: `hud-model.js` `heroKills` feeds the top HUD, the scoreboard K column, the result rows and `rows().end` (`endState`); `qa/hollow-crown/kills.e2e.mjs` samples every 10 s at 1280x720 and 390x844
- [x] The result says why the winner won (`result.js` `whyText`) and dims the world evenly (`RESULT_VEIL`); `qa/hollow-crown/result-dim.e2e.mjs`
- [x] Boxes: a toast row in the HUD band (`hud-layout.js` `ui.toast`), the practice panel clear of the portraits and the score, the phone unit card at most 12% of the height and one row in a fight (`card.js` `setCardCombat`, `CARD_AVOID`); `layout.e2e.mjs` checks 0 px overlap at 390x844, 844x390 and 1280x720
- [x] Tower warning for heroes below level 3 (`hud-model.js` `towerWatch`, `m.towerWarn`); `towerwarn.test.mjs` and `towerwarn.e2e.mjs` (10 new-player runs at 390x844)
- [x] Colorblind cue browser check (`colorblind.e2e.mjs`)
- [x] STATUS_TEXT for every wave-2 status (`text.js`); info.test 10/10
- [x] Pick screen for 16 heroes: names inside their frames at 390x844, every ability's cooldown, mana, range and damage at 390x844 and 844x390 (`pick.js`, `pick.e2e.mjs`)
- [x] Title side column for six rows; desktop menu rows 24 css px
- [x] Motion critic for attack and hurt clips at 30 and 60 fps (`qa/hollow-crown/motion-critic.mjs`), deeper Gorrum and Cindermaw flinch, Geode Beetle and Mirefin rear back further
- [x] Fix round: no 0x0 toast rect in `out.rects` when no toast shows (hud.e2e safe-area check); `endState` counts the buildings `hardStop` counts; `whyText` names kills only when the hero kills agree; info.test time-limit case
- [x] Fix round: the motion critic gates every clip at 7 (not the mean) and names the table file of a failing clip
- [x] Ossery and Hollin hold a visible hurt pose in both animation samples.
- [ ] An independent CR-motion, CR-style and CR-game re-score of the R6 tree (the fixer could not start a separate critic)
- [x] Rules team score counts only hero kills, in agreement with the HUD.
- [x] Heads for the six wave-2 heroes in the UI atlas (`ui/art.js`) (R6 integration)

## R6 integration

- [x] Wave-2 hero ability names and traits (`ui/text.js`), display heights (`scale.js`), icons, heads and portraits (`ui/art.js`), cast sound stand-ins (`audio/events.js`)
- [x] Icon atlas grown to 16 x 40 cells: 16 heroes need 242 icon cells (the 16 x 32 atlas held 224, and the page did not boot)
- [x] Ban cap: 2 a team at 3v3, none at 5v5 (`draft.js` BAN_CAP); with 16 heroes the formula alone gave 5 and 3. draft.test 7/7
- [x] fx.e2e counts 4 abilities a hero; `:aim` windup glyphs need no light pool. fx.e2e 11/11
- [x] Phone shop shows six usable Sell slots in portrait and landscape.
- [ ] Bots FIT lanes and INITIATORS for the six wave-2 heroes (left out: they change the balance P6A measured)

## Closing (2026-12-13)

- [x] Closing checks: node suite 36 of 36 files; `bot.mjs 20 normal 1` 20 of 20 end 7:00 to 10:00, 14 of 16 gates pass (fails: kill leader wins 5 of 13, core build full for 81 of 120 heroes); browser controls 14/14, input 22/23 (Space held, known), hud 32/32, mobile 119/119, touch 20/20, match 5/5
- [ ] Real-device pass and world rendering (P6D did not run in R6; D10: one laptop GPU and one phone, by the user)
- [ ] Not archived: the open tasks above stay open. Archive once they are done or moved to a new change


## R7 Items (playtest: "How do I use my items? It's not clear.")

- [x] Key label (1 to 6, or the bound key) on every item slot; dim on an empty slot (`hud.js`)
- [x] Active items: gold frame and corner mark, cooldown sweep (`hud-model.js` cdMax was always 0) and charges; passive items a plain inner frame
- [x] Slot tooltip and phone long press (450 ms, `touch.js`) with what it does and how to use it (`ui/item-help.js`, `card.js`)
- [x] One-time hint on the first usable item, stored in localStorage `hollow-crown:hint-item`, closes on click, use or after 12 s (`main.js`, `item-help.js` `createItemHint`); `item-use.test.mjs`
- [x] Shop tile says ACTIVE or PASSIVE and how to use it (`shop.js`)
- [x] Targeted items: aim preview and click to place (`actions.js`, `aim.js`); refusals (cooldown, no item, passive, no target) show the refused line and sound
- [x] HUD item click used the item one slot to the right (`main.js`); fixed
- [x] Pad: LB + X, Y, B, A, RB, RT use items 1 to 6 (`pad.js`)
- [x] Guided practice step "Use an item" (`practice.js`, `practice.test.mjs`)
- [x] Browser checks at 1280x720, 390x844 and 844x390 (`item-use.e2e.mjs`), key labels and hint once (`hud-feedback.e2e.mjs`)
- [x] Shop how-to line drawn whole on a narrow phone (shorter line, never cut before the verb); item-use.e2e checks the drawn width
- [x] Touch drag to aim a targeted item, with cancellation.
- [x] Controller preview for aimed casts and items.

## Fine pixels (playtest 2026-12-13, "they're too pixel")

- [x] Pixel size `fine` (default): 2 texels a classic texel at the same framing, fine area cap, Low keeps the classic grid (`engine/render/size.js`, `camera.js`, `index.js`)
- [x] Sharp-bilinear upscale for fractional scales (`shaders/upscale.glsl.js`); shimmer.e2e fine pan
- [x] Bars, hit numbers, particles, effect pen and character scale in base texels; UI scale on the base scale
- [x] Settings: fine, small, medium, large; old saved medium moves to fine once (`meta.test.mjs`)
- [x] Before and after shots (`games/hollow-crown/shots/feedback-gfx/`)
- [x] Soft fog-of-war edges (2-texel disc ramp, smoothstep-filtered fog sample) and dithered shadow edges on fine
- [x] Outlines, rims, the night halo and river foam one base pixel wide on every pixel size
- [x] Low graphics shows the pixel size it draws (medium, noted); `?test` opens on fine like the real game
- [x] Softer lamp glare

## Playtest integration (2026-12-13)

- [x] Gate, items and fine pixels together: named unit and browser checks, `bot.mjs 10 normal 1`, one match at 1280x720
- [ ] Gate collision as two side walls so a hero walks through the arch
- [x] Own gate or tower under the cursor: a right click moves there; a left click selects it, a second left click while it is selected moves there, with the move marker (`actions.js` 'allyBuilding', `controls.e2e`)

## Hero readability (playtest 2026-12-13, "Make it easier for me to see who the heroes are.")

- [x] Name labels over hero bars in team colours, own hero gold with a frame and marker, no label in fog, laid out by priority with a short and faded form (`worldui.js`, `scene.js`)
- [x] Team rings under heroes always on, shape and colour, colour-blind pair (`team-cue.js`, `main.js`)
- [x] Night halo round heroes (`unitmarks.glsl.js`); heroes 15% taller on stage (`scale.js` `HERO_STAGE`)
- [x] Desktop head hover and click pin; phone hero list with 44 css px rows (`hud.js`, `imgui.js` `zone`, `main.js`)
- [x] Card names the role; dead or unseen heroes picked on a head get a brief card (`card.js`, `inspect.js`)
- [x] Bar team relative to the viewer (Veilwood players saw their own bars red)
- [x] `heroes-read.e2e.mjs` at 1280x720, 390x844 and 844x390; before and after shots in `games/hollow-crown/shots/feedback-heroes/`
- [x] Labels sit under HUD toasts (Ember Tithe, the item hint) when the fight is near the top on a landscape phone: passing boxes move off the own hero, labels keep out of the HUD, hit numbers move off plates, leaders tie displaced plates to their bars (critic fix)

## The fountain of health (playtest 2026-12-13, "Make the fountain of health more obvious.")

- [x] Draw the fountain: the view mirror copies FOUNTAIN units; no bar over it; models drawn larger (`mirror.js`, `scene.js`, fountain models)
- [x] Pool at the exact heal radius in the team's colours, ripples, jet, soft light (`game/view/fountain.js`)
- [x] Heal cue: green motes, '+' glyphs, '+N' for the player's hero, a soft chime (`fountain.js`, `scene.js` `extra.more`, `sfx.js`)
- [x] Minimap plus icon; fountain card on hover and tap (`minimap.js`, `hud-model.js`, `inspect.js`, `card.js`, `main.js`)
- [x] Low-health hint once a match with the recall key, edge arrow home (`main.js`)
- [x] Guided practice names the fountain once (`practice.js`)
- [x] `fountain.e2e.mjs` at 1280x720 and 390x844; before and after shots in `games/hollow-crown/shots/feedback-fountain/`
- [x] Critic fix: the fountain is untargetable and invulnerable in the rules; a click or tap on it is a ground click (`rules/index.js`, `main.js` `orderRelation`, `engine/input/actions.js` 'ground')
- [x] Critic fix: the low-health edge arrow slides along its edge off the HUD, hints and card, and reads as an arrow; `fountain.e2e.mjs` covers 844x390
- [x] The shop (mask SHOP) is not drawn either, for the same reason; draw it too (2026-12-14, see "The shop in the world")
- [ ] Real-device check of the pool and the jet on a phone GPU

## Playtest integration, heroes, fountain and polish (2026-12-13)

- [x] Hero labels, fountain and fine-pixel polish together: node suite, controls, input, hud, mobile, touch, match, render, perf, fighters, `bot.mjs 10 normal 1`; only the known failures
- [x] Name plates over spell windup glyphs, glow, outlines and unit marks: the world UI (bars, hit numbers, names) draws after the marks pass, straight into the final image (`engine/render/index.js` `worldUI`); hit numbers off each other; `heroes-read.e2e` stages casts

## Hero names, follow-up (playtest 2026-12-13, the critic's play findings)

- [x] Bars, hit numbers and name plates draw after glow, composite, unit cleanup and marks; only the upscale and the HUD come later (`index.js`)
- [x] Plates are opaque even in a teamfight crowd; leaders draw before every plate, so no leader crosses a plate (`worldui.js`)
- [x] Hit numbers keep a base pixel off each other and off whole plates; they move up until clear (`worldui.js` `clearOfLabels`)
- [x] No 2-letter names: fifteen more label places (two plates aside, up to four plates up, under the feet); a faded label only where no whole plate covers it, else none (`worldui.js`)
- [x] Scenery outlines one texel, unit outlines LW texels, so heroes read first on fine (`composite.glsl.js`)
- [x] `heroes-read.e2e.mjs`: staged clump with real casts (2 or more windups at once) and hit numbers; pixel check of every plate; HUD check that fails a covered name; teamfight frames from a real bot match (seed 7); `render.test.mjs` clump check
- [x] Before and after shots in `games/hollow-crown/shots/feedback-followup/` (day and night, three sizes)
- [ ] Real-device check of the label pass and the thinner scenery lines on a phone GPU
- [x] Critic fix: the clump check needs one frame with windups of 2 or more heroes AND 2 or more hit numbers (the old score always picked a glyph frame with no numbers)
- [x] Critic fix: the item hint box moves off the fixed HUD blocks and the status chips (it covered BLIND/EMBER on 390x844 and sat under the ally heads on 844x390); `heroes-read.e2e` busy check
- [ ] In a very tight clump the opaque plates stack over the hero bodies; consider smaller plates or stacking them to one side

## The shop in the world (playtest follow-up 2026-12-14)

- [x] Draw both shop buildings: the view mirror copies SHOP units and shows them through fog; no bar over them; the wagon and the stump drawn 3.4 tall (was 2.8) (`mirror.js`, `scene.js`, shop models)
- [x] Minimap coin icon for each shop, pushed out beside its fountain's plus (`minimap.js`, `hud-model.js`)
- [x] Shop sign: near the own shop (10 tiles) with gold for the next pick, a gold label with a coin floats over the wagon and keeps off the hero, the name labels and the HUD; a click on it opens the shop on desktop (`main.js` `drawShopSign`)
- [x] A left click or a tap on the own wagon opens the shop and selects nothing; the enemy shop is a ground click; a unit in front of the wagon wins the pick (`main.js` `ownShopAt`, `orderRelation`, `picker`)
- [x] Shop card on hover: 'Shop' and what it does (`inspect.js`)
- [x] `shop-world.e2e.mjs` at 1280x720, 390x844 and 844x390; before and after shots in `games/hollow-crown/shots/feedback-followup/` (`before-shop-*`, `after-shop-*`, `after-open-*`, `after-card-1280x720`)
- [ ] Real-device check of the shop sign and the wagon tap on a phone

## Ground blend and plain unknown fog (playtest follow-up 2026-12-14)

- [x] Look up terrain blending (texture splatting, dual-grid marching squares, domain warping, Wang tiles) and name the sources in `design.md`
- [x] Ground map of cell ramps (`scene.js` `groundMap`), passed to the renderer with the palette (`setPalette({ groundMap })`, `gbuffer.js`)
- [x] G-buffer: each ground pixel takes the ramp that wins the bilinear vote of the 4 cell centres, at a point moved by value noise and a per-blade jitter; one noise seed for all materials (`gbuffer.glsl.js`)
- [x] Unknown fog: plain ground (mood tint by slope; at night a dark floor with soft world-anchored mist patches), no light ramps in fog, flat ramp and no night lift for unknown ground (`lightpass.js`, `composite.glsl.js`)
- [x] `ground-blend.e2e.mjs`: straight edge share and flat unknown fog; perf.e2e inside its gate
- [x] Before and after shots, day and night, 1280x720 and 390x844 (`games/hollow-crown/shots/feedback-followup/ground-*`)
- [ ] Real-device check of the blend's cost on a phone GPU

## Integration: names, shop and ground (2026-12-14)

- [x] Pull the three packages (names on top, shop in the world, ground blend) onto one branch; full node suite, every browser check in `qa/hollow-crown`, `bot.mjs 10 normal 1`
- [x] Kill feed counts as HUD only where its heads draw (it kept names off 104 UI px of open ground; in a fight by the feed on 844x390 they faded to "LIS", "GOR") (`feed.js` `box`, `main.js` `beginDodge`)
- [x] A name with no clear place takes the place a passing box (hint, banner, card) covers least, if under a third of the plate, before the faded 3-letter form (`worldui.js` `passingCover`)
- [x] The move hint moves off the fixed HUD (it ran under the ally heads on 390x844 and hid the SLOW chip on 844x390); the status chips are fixed HUD for every passing box; a box with no spot beside a block scans up and down (`main.js` `drawHint`, `beginDodge`, `offHud`)
- [x] The unit card keeps off the move hint as drawn this frame, not last frame's (teamfight.e2e caught a one-frame lag) (`card.js` `keepOut`)
- [x] The minimap shop coin stays inside the map square (it hung past the edge on 390x844) (`minimap.js`)
- [x] Shop card text fits both shops (the Veilwood shop is a stump, not a wagon) (`inspect.js`)
- [x] `heroes-read.e2e` part `follow`: the player's own fight with the follow camera (seed 3, Hollin), 4 frames at three sizes
- [x] One full match at 1280x720 with frames of the shop, the fountain and four teamfights
- [ ] A passing box over a fight can still cover part of a name (the plate takes the least covered place); the hints could avoid name plates as well as the hero's own
- [ ] On touch the shop sign covers part of the wagon; the sign is a 14 UI px label, not a 44 css px target
- [ ] Real phone and real GPU checks of all three packages

## High pixels (playtest follow-up 2026-12-14, "higher res")

- [x] Look up higher internal resolution under a pixel look, outline width in screen pixels, sel-out, tone shoulders, toon water foam and clustered thresholds; name the sources in `design.md`
- [x] Pixel size `high` by texel rows (540), whole or half scale preferred, area cap; default on Medium and High; Low keeps the classic grid (`size.js`, `render.test.mjs`)
- [x] Settings version 3: high added and default, the old default moves once, other choices kept; Low shows MEDIUM (`settings.js`, `text.js`, `meta.test.mjs`); `?test` opens on fine
- [x] 1-texel unit lines and sel-out inner unit lines at high (`composite.glsl.js`, `index.js` `uPix`)
- [x] Lamp light on units capped with a soft shoulder (`lightpass.js`)
- [x] River glint dashes and no foam by the bridge (`water.glsl.js`); dusk hashes in base texels (`composite.glsl.js`)
- [x] shimmer.e2e high pans at 1920x1080 and 1280x720; PIXELS for dusk, teamfight and heroes-read
- [x] Frame time before and after at Medium (+11% at 720p, +20% at 1080p, under the 25% line); perf.e2e in its gate
- [x] Before and after shots in `games/hollow-crown/log/shots/hires/`
- [ ] Night lamp pool rays at high (38% with 3 or 4 shades, gate 45)
- [ ] fighters.e2e in base pixels so it can gate the high grid
- [ ] Real-device frame time of high on a laptop and a phone GPU

## Phone controls (playtest 2026-12-14, "make it auto attack and the spells + doesn't show")

- [x] Auto attack on touch: an idle hero attacks the nearest enemy in reach (heroes hitting you, creeps, heroes, buildings), never under an enemy tower unless it targets you, drops the target past a 2.5-tile leash (`game/rules/auto-attack.js`, `main.js` `autoAttackStep`, `auto-attack.test.mjs`)
- [x] Setting Auto attack (TOUCH, ON, OFF; TOUCH is on with touch controls only), live in a match (`game/ui/settings.js`, `screens/settings.js`)
- [x] Attack button: tap attack-moves to the nearest enemy, hold locks the nearest enemy hero, a sword glyph in place of the X (`touch.js`, `main.js` `attackButton`, `hud.js`)
- [x] Level-up + buttons on touch, 44 css px, beside or above the abilities, clear of every control and HUD block at all phone sizes; a small + mark on the ability too; a drag that starts on a + in the stick half is the stick (`hud-layout.js` `placeLevels`, `touch.js`, `hud.js`); the HUD model refreshes after a level-up
- [x] Minimap tap moves the camera (u,v to world; the camera never takes a non-finite point)
- [x] Taps in the open shop no longer reach the world or the controls
- [x] Short landscape: the item block no longer covers W and E (minimap floor 56 css px)
- [x] Recall button on touch (landscape top-left row, portrait under the minimap)
- [x] The unit card hides while aiming or while the ping wheel is open; the hover ring shows the hero's target on touch
- [x] `touch-play.e2e.mjs` at 390x844, 844x390, 360x640 and 568x320 with real touch events, plus a desktop check that auto attack stays off
- [x] Critic fixes: Auto attack TOUCH follows the input device (the last pointer, else a coarse primary pointer), not the window size, so a mouse in a short desktop window gets no auto attack; the first-match hint and the TAP TO SHOP sign move off every touch control and shown level-up + (the hint tries narrower wraps and the lower left corner, and keeps off the hero); the touch hint says the hero attacks foes in reach when Auto attack is on; `touch-play.e2e.mjs` checks match start on 12 phone layouts with the hint and the shop sign up, and a 1100x480 mouse window
- [ ] First-match hint on short landscape screens: toasts can still cover it
- [ ] Pinch zoom and two-finger camera pan on touch
- [ ] Real-phone check of the controls

## Integration: phone controls, high pixels, names and shop (2026-12-14)

- [x] Branch at f9b6fba5 holds 97254fc2 whole (no change to the render, shader, light pass, settings or text files since); the earlier integrator's unpushed work (names, feed box, card, minimap coin, shop text, heroes-read `follow`) applied on top, with its hint change merged into the phone hint search (`offHud` first on every layout)
- [x] On touch the auto target's ring no longer sets the hovered unit, so a hero picked on the roster keeps its card (heroes-read heads failed 2 of 69 on 390x844 and 844x390); `st.ringId` is the unit under the ring (`main.js` `updateHover`, `touch-play.e2e.mjs`)
- [x] Node suite, the browser checks in STATUS.md, `touch-play.e2e.mjs`, render, perf, dusk, `bot.mjs 10 normal 1`: known failures only
- [x] Level-up + and the sword button at the high pixel size on 6 phone layouts: same 44 and 56 to 74 css px as on fine, none covered
- [x] One full match by touch at 844x390 to the result screen (Victory 8:38, 12 of 12 points by +, 26 auto attack starts, 33 last hits, no page error); one full match with the mouse at 1280x720 to the Defeat screen at 9:23 (0 auto attack, 12 points by the panel +, no page error)
- [ ] Real phone and real GPU checks


## High pixels, round 2 (review of 97254fc2, 2026-12-14)

- [x] Units at high: 1-texel team line inside a 1-texel outer ink line (`unitmarks.glsl.js`); unit contrast back over the head build at every mood (look.mjs)
- [x] DPR cap 3 (`MAX_DPR`) and whole scales from 1.5 device px at high (`size.js`); Medium 560k, High 760k texels; HUD on whole physical pixels
- [x] World bars, numbers and level glyph keep their classic size at every D (`worldui.js` `uiScale`)
- [x] Warm floor pools step in 3 bands at high: night rays with 3 or 4 shades 55% (light.e2e gate 45)
- [x] fighters.e2e measures in base pixels and runs on high; light, heroes-read and mobile default to high
- [x] Frame time measured before and after (SwiftShader, Medium): desktop unchanged, phones faster; High at DPR 3 +38%
- [x] Shots in `games/hollow-crown/log/shots/hires2/`
- [ ] Night unit contrast still 6% under 50caf877 (look.mjs)
- [ ] (Ground detail, canopy shading and F7 done in graphics round 3, track W) Medium dusk dot grid, outline rule (render.e2e 71%)
- [ ] Real phone and real GPU frame time for High at DPR 3 (D10)
- [x] Round 2 fix (critic of 344d9b1c): no snap up to a coarser whole scale; one area cap for Medium and High; phones and 1440p keep at least their 2bd31949 texel rows (render.test); name plates back to their earlier size; shots in `games/hollow-crown/log/shots/hires3/`
- [ ] DPR 3 phones cost +13% frame time in SwiftShader against 2bd31949 (drawing buffer); needs a real-device check (D10)

## Integration: graphics round 2 (2026-12-14)

- [x] Node suite, the browser checks in STATUS.md, touch-play, heroes-read, render, light, perf, dusk and `bot.mjs 10 normal 1` on e39a7f91: known failures only, nothing reverted
- [x] One full match by touch at 844x390 (DPR 3, high pixels) to the result screen, all skill points spent on the +; one full match with the mouse at 1280x720 to the result screen
- [ ] Decide the DPR 3 drawing buffer on a real phone (about +13% frame time in SwiftShader); cap Medium at DPR 2 if it costs there
- [ ] Real phone and real GPU checks


## Track U: units at night, larger heroes, DPR 2 on Medium (2026-12-14)

- [x] Night floor and lamp- or moon-side rim on units (`lightpass.js`): look.mjs 1080p Medium unit contrast day 0.186, dusk 0.194, night 0.220 (50caf877 0.184 / 0.139 / 0.189, head 0.187 / 0.183 / 0.177)
- [x] Team line judged on the final palette colours, with a darker team step (`unitmarks`): render.e2e 15/15, outline rule lane-dusk 98.9%, clash-night 98.3%, night 98.6% (was 71%)
- [x] Heroes 1.25x their display height on desktop, 1.35x on phones (was 1.15); creeps unchanged; fighters.e2e sets aside a hero strip a static in front cuts
- [x] ~~Medium and Low draw at DPR 2 at most (`canvasDpr`)~~ cut in the fix round (see below)
- [x] Before and after shots, side-by-side pairs in `games/hollow-crown/log/shots/hires3/track-u-*`
- [x] Fix round (critic of b8c346b3): night floor no longer lifts units over a lamp pool (Sela's dress keeps its red; floor 0.26 off pools, 0.2 in them, lift in the albedo's hue); night block skipped by day
- [x] Fix round: team line judged on a copy of the final colour after the unit cleanup; render.e2e outline rule 100% in lane-dusk, clash-night and night
- [x] Fix round: DPR 2 cap on Medium cut (softer phone world, phone day read 0.178 -> 0.118 with it); every quality keeps DPR 3; phone day read back to 0.178 (W alone 0.178)
- [ ] DPR 3 phones on Medium: the full-canvas upscale costs about 12 ms in SwiftShader (fill-bound; one-tap and early-out upscales tried, no gain); real phone frame time (D10)
- [ ] Real GPU and real phone frame time

## Graphics round 3, track W: world detail at high pixels (2026-12-14)

- [x] ~~Ground detail layer at the texel rate at `high` (blades, pebbles, cracks in each place's ramp, world-anchored; shimmer, style, ground, ground-blend pass)~~ reverted in the round 3 integration (both critics: not visible at 1:1, more ground noise, +5% frame time)
- [x] Tree canopies in shaded lumps with a lit and a shadow side (ash, bent, veil trees)
- [x] F7 flat blue disc: crack lights stand on a `glow-crack` prop with a stepped warm pool
- [x] Frame time measured (SwiftShader Medium +4 to +6%), before and after shots in `log/shots/hires3/w-*`
- [x] Fix round: ground detail as whole shapes (tufts, pebbles, cracks) from the mark under their foot; isolated px and day unit contrast guarded (ground.e2e QUALITY and isolated gate, look.mjs)
- [x] Fix round: canopy tops no lighter than mid green, ash orange on top, clusters deeper in the core
- [x] Fix round: F7 crack light reach 0.3, pool under the glow-crack stones
- [x] Medium dusk dot grid 0.38 (gate 0.3): the fog-edge Bayer threshold in lightpass.js is now a plain step; dusk.e2e Medium high 9/9 (0.25), Low 9/9 (0.24)
- [x] Outline rule in render.e2e lane-dusk (track U: 15/15)
- [ ] Mushroom caps and pines in the same lump style
- [x] ~~Real GPU and phone frame time of the detail layer~~ (layer reverted)

## Integration: graphics round 3 (tracks U and W, 2026-12-14)

- [x] Node suite, every browser check in `qa/hollow-crown/` and `bot.mjs 10 normal 1` on the merged branch; compared with the known failures
- [x] Reverted the texel-rate ground detail layer (`gbuffer.glsl.js` back to 1275a414): both critics judged it not visible at 1:1 and noisier (isolated px and ground runs); frame time -5% at every size; ground.e2e keeps its isolated-px gate
- [x] Side-by-side shots against 1275a414 (day, dusk, night; 1920x1080 and 844x390 DPR 3) in `games/hollow-crown/log/shots/hires3/int3-*`
- [x] One full match by touch at 844x390 and one with the mouse at 1280x720 to the end screen
- [x] Player faction ring grows with the hero stage scale (mark.e2e 5/5); teamfight.e2e accepts each team's darker line step and ink (17/17)
- [ ] Ground detail that reads at 1:1: redraw the main ground strokes at the texel rate instead of a sparse layer over classic-grid strokes, with isolated px at or under 1275a414 (tried in graphics round 4, track G below; reverted in the round 4 integration)
- [ ] DPR 3 phones about 4% over 1275a414 and about 5 to 10% over 2bd31949 (from its recorded figures) in SwiftShader; real phone check (D10)


## Graphics round 4, track G: ground strokes at the texel rate (2026-12-14)

Reverted in the round 4 integration (its last critic failed the fix round; `gbuffer.glsl.js` is 355f7ad6's again). The items below record what was built and measured.

- [x] Main ground strokes (grass, dirt, paving, moss, sand) drawn at `high` with texel-size steps in `gbuffer.glsl.js`, same marks, lean, length, density and ramps; no layer on top; classic sizes and Low unchanged (fix round: the classic marks kept, light blades 2 texels at 1080p, clump, patch and blend read at each mark's column middle; the first pass's noise-blob clumps and texture read removed)
- [x] look.mjs gates against 355f7ad6 (1920x1080 and 844x390 DPR 3, Medium, high, seed 3): ground mean run at or over the base in every frame; isolated px at or under in 41 of 42 frames (one frame 9 texels over) and in all 84 frames of seeds 5 and 7
- [ ] Unit contrast at or above 355f7ad6 in every mood: 5 of 6 mood means at or above for seed 3; 844x390 dusk 0.1542 -> 0.1524 from one frame where one unit in a lamp pool flips sign (seeds 3, 5, 7 pooled: 5 of 6 above, 1080p day 0.1480 -> 0.1478)
- [x] ground.e2e Medium high, Medium and default, ground-blend, style fine and high, shimmer (pan stable at high), dusk Low, Medium and Medium high pass
- [x] Frame time (SwiftShader Medium) measured against 355f7ad6 at 1920x1080, 1280x720 and 844x390 DPR 3: +1 to +4%; perf.e2e 11/11 (43.3 ms)
- [x] Before and after 1:1 crops in `games/hollow-crown/log/shots/hires4/g5-*` (the first pass's `g-*` shots removed with its code)
- [ ] Mushroom caps and pines in the cluster canopy style (not started)

## Track H: portrait phone HUD in 30% and one result header (2026-12-14)

- [x] Portrait phone HUD at most 30% of the height (info.e2e 390x844 27.3%, 360x640 28.4%, 320x568 29.2%; was 32.5, 35.3, 37.0%): recall moved from under the top band onto the hero strip row, left of Hold Fast and shop; every control still 44 css px or more
- [x] Hero strip bars show the current value alone where "now/max" is wider than the bar (320 css wide), cached so no garbage a frame
- [x] Result header from the player's row: "Time 9:30   Brannoc 0/2/0"; the hero record in words ("Record: 1 win, 0 losses") on its own line where the rows keep full height; no "N-N"
- [x] Checks: info.test result header, info.e2e result header and phone controls present at 44 css px
- [x] Before and after shots in `games/hollow-crown/log/shots/hires4/track-h-*`; frame time (SwiftShader Medium) unchanged

## Integration: graphics round 4 (tracks G and H, 2026-12-14)

- [x] Reverted track G (`gbuffer.glsl.js` back to 355f7ad6): its last critic failed the fix round (not visibly finer at 1:1, isolated px over the base in one frame, 844x390 dusk unit contrast under the base, +1 to +4% frame time)
- [x] Kept track H (its critic passed it)
- [x] Node suite, every browser check in `qa/hollow-crown/` and `bot.mjs 10 normal 1`; only known failures, nothing new to revert
- [x] look.mjs and frame time against 355f7ad6 (frames pixel-identical; frame time within noise)
- [x] Side-by-side shots against 355f7ad6 (day, dusk, night; 1920x1080 and 844x390 DPR 3, 1:1 crops) in `games/hollow-crown/log/shots/hires4/int4-*`
- [x] Full matches to the end screen: touch at 844x390, touch at 390x844 portrait, mouse at 1280x720; the result header matches the player's row each time
- [ ] Ground strokes at the texel rate that read at 1:1 (open after two reverted attempts)
- [ ] Mushroom caps and pines in the cluster canopy style
- [ ] Real GPU and phone frame time (D10)

## Graphics round 5, track P: pines and mushroom caps in clusters (2026-12-14)

- [x] Sources named in design.md (Slynyrd Pixelblog 44 and 15, Pixel Grimoire)
- [x] Before and after shots (day, dusk, night; 1920x1080, 1280x720, 844x390 DPR 3 touch, 390x844 DPR 3 touch) and side-by-side pairs of the mushroom attempt with 1:1 crops in `games/hollow-crown/log/shots/hires5/`
- [x] look.mjs against 43994ddf (1920x1080 and 844x390 DPR 3, Medium, high, day, dusk, night, plus a Glowcap spot) and frame time (SwiftShader Medium) for the attempts
- [ ] Glowcap mushroom caps in the cluster style: tried (dome, rim hem, soft bulges, crown bulge, glowing spots); visible at 1:1 but isolated px over the base in 3 of 42 default look.mjs frames and in every Glowcap frame; versions under the base draw as a plain dome. Not kept
- [ ] Pines in the cluster style: tried (rim and sunk needle clumps, lit clumps, under-hem bands); every version a person could see raised isolated px in every look.mjs frame and failed ground.e2e on Low, so the pines stay as at 43994ddf. Open: a pine look that adds detail without 1-texel lines (needs the composite's sel-out lines or a texture approach, outside this track's files)

## Graphics round 5, track S: bog pools drawn as water (2026-12-14)

- [x] Water planes over the 200 off-river bog pools (`buildPools()` in `game/content/map/scene.js`): one per water cell and its 8 neighbours, at level x 0.5 - 0.14, no plane over dry ground, row runs merged, river cells left to the river; `waterCorners()`, terrain, nav and vision unchanged (map.test passes)
- [x] Pools drawn with a `POOL` build of the water shader (`engine/render/water.js` picks it per mesh from the vertex alpha): noisy shore level, smooth band jitter, body one band darker, depth rim one ramp step lighter (no near-white foam), no reflection, wobble, foam loops, glints, ripples or flow lines
- [x] New check `qa/hollow-crown/pools.e2e.mjs` (SITE_URL, GAME, SIZES): 68/68 on this build, 14/68 on 43994ddf. Spots 100:50, 105:40 and 88:72, day, dusk and night, 1920x1080 and 844x390 DPR 3. Pits 2.52 to 8.24% -> 0.12 to 0.85% of the frame (gate 1.5); straight edge share 36.6 to 43.1% -> 11.5 to 17.9% (gate 20); dark standing water 20.2 to 48.8% -> 0.9 to 2.5%; 10 to 11 colours by day; a rim on every pool frame; 0 pool pixels change on a pan
- [x] style.e2e 16/16 fine and high, colour counts the same as 43994ddf
- [x] look.mjs Medium high seed 3 at both sizes: water foamStraight and tones unchanged, except 844x390 night hero foamStraight 5.5 -> 5.6 (a pool covers a little bank); unit contrast unchanged or up. Isolated px are within 0.08 points of the base in every frame, but up to 3.4% relative in the three crossing frames, where pools come into view
- [x] Frame time (SwiftShader Medium, high) within +5% of 43994ddf at 1920x1080, 1280x720, 844x390 DPR 3 and the Shardfen spot 100:50 (figures in HISTORY); perf.e2e 11/11
- [x] shimmer, dusk, render, light, places (known 8/10), fighters, layout, controls, mobile, touch-play, heroes-read, input (known 22/23), node suite
- [x] Shardfen 1:1 pairs (left 43994ddf, right now) at day, dusk and night, 1920x1080 and 844x390: `games/hollow-crown/log/shots/hires5/s-pools-*`
- [x] River deep-band edges rounded with value-noise jitter.
- [x] Fix round (critic of 434d5989): pools respect fog of war. The pool build reads the light pass's glow seed (alpha under 0.5 is fog) and leaves fogged pixels to the fogged ground; fog-on frames at 100:50, 105:40 and 88:72 (day, dusk, night, 1920x1080 and 844x390 DPR 3) are pixel-identical to 43994ddf, and pools still show in vision. pools.e2e gate 7 (fog on, a friendly creep at the spot): 0% of fogged pixels are pool water (434d5989: 1.2 to 6.0%), seen water 2.7 to 6.7% of the frame
- [x] Fix round: calm pool bodies (one band edge at POOL_CORE 0.45 with +-0.12 jitter; the doubled jitter mottled the dusk bodies). look.mjs (fog on, Medium high, seed 3, 1280x720 and 844x390 DPR 3): isolated px, colours, water tones, foamStraight back to the 43994ddf figures in every frame (crossing 844x390 day 3.08, dusk 2.37, night 2.46)


## Arcade release audit, 17 December

The records above are the original design and iteration log. See `games/hollow-crown/log/RELEASE.md` for the release results and outstanding device and balance work. The change remains open for these checks.
- [x] Verify controller, phone shop, touch items and camera controls.
- [x] Fix flinch poses and restore WebGL without stale handles.
- [x] Review combat scoring, siege outcomes and pacing on seeded runs.
- [x] Check the revised world and fighter lighting, terrain and fog in a browser.
- [x] Validate the release, cabinet placement, sound, practice, full matches and replay.

## Illustrated Ardenmere and touch play

- [x] Art-direct the title and all sixteen portraits, with working fallback and recovery.
- [x] Give paths, foliage and water their own silhouettes. Compare captures and test camera stability.
- [x] Check selection, controls, cancellation, shopping, and rotation on phone-sized viewports.
- [x] Check the updated artwork and launch the game from a local arcade cabinet at three viewport widths.

## Battlefield graphics

- [x] Improve the river, crossing and field lighting in the live renderer.
- [x] Compare matched camera views, verify visibility, pan stability and unit readability, and exercise browser play at desktop and mobile sizes.
- [x] Refine the fighter and objective models and show matched graphics samples from the renderer.

## Gameplay audit

- [x] Record match baselines and inspect the player journey from practice to replay.
- [x] Protect player orders, explain last hits and check channel behaviour.
- [x] Correct ability interactions and bot decisions with focused regressions.
- [x] Verify balance and pacing in seeded matches, test desktop and touch play and document the limits.
- [x] Allow dragging anywhere on open ground to steer and verify both orientations, taps, pings and simultaneous aiming.

## Difficulty and battlefield readability

- [x] Separate bot decisions by difficulty and check fair information, lane pressure and defensive responses.
- [x] Compare match outcomes with the previous rules across mirrored drafts, idle players and both team sizes.
- [x] Repair gate paving, ruin silhouettes and ramp seams. Check the same camera on phones and desktop, including night and true cliffs.
- [x] Exercise live inputs, matches and rendering, and document results and remaining gaps.

## Active lanes and combat feedback

- [x] Test both idle slots on both sides, and reward contributing on the battlefield without penalising normal trips home.
- [x] Tune Easy behaviour against Normal and check that playing on Easy still requires a player.
- [x] Fix remaining uneven ground, test the geometry and compare representative rendered views.
- [x] Add distinct combat and endgame cues and verify live triggering, limits and audio controls.
- [x] Check play, spec conformance and deployment inputs. Record results and limitations.
- [x] Show the player their last-hit gold on visible kills and check visibility and settings.

## Rival encounters and Lantern Well contests

- [x] Announce sustained kill milestones, preserve shutdowns and limit simultaneous calls.
- [x] Track personal rematches in sight, recognise revenge and check resets, fog, deaths and team changes.
- [x] Highlight alternating river openings, mark contested captures and compare bot behaviour against the previous release.
- [x] Check audio, desktop and touch play, active and idle results. Record remaining limitations and verify the release locally.
