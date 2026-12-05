Trued up in the audit of 2026-12-03 (`games/hairline/docs/AUDIT.md`, finding D4). A box is ticked only when the code exists and a test in `qa/hairline/` covers it. The test is named after the task. All browser checks ran in software WebGL (SwiftShader) only. Nothing here is verified on a real GPU, a phone, or with sound.

## 1. Docs and references
- [x] 1.1 Write `docs/BIBLE.md`, `SCALE.md`, `DEADCELLS.md`, `ART_DIRECTION.md`
- [x] 1.2 Write this OpenSpec change (proposal, design, specs, tasks)
- [x] 1.3 Generate and lock references: side anchor, top-down layout and mood, 3D transistor, hero sheet, 4 enemies, boss (10 fal images, `refs/locked/LOCKED.md`)
- [ ] 1.4 Lock a prop sheet and a top-down hero view (none exists)
- [ ] 1.5 Animation clip reference videos (none exists; Higgsfield has no credits; clip timing comes from `docs/RIG.md`)
- [x] 1.6 Verify [U] numbers in `SCALE.md`, audit pass: FOUP, scribe lane width, JESD78 levels, C4 bump (by search summaries; see `SCALE.md` section 7)
- [ ] 1.7 Verify the [U] numbers still open: tin plasma eV, cell track count, HfO2 and spacer thickness, upper-metal thickness, saw kerf, motor size
- [x] 1.8 Audit docs truth-up: FA lab premise (A1), hero size and design (A2, A3), dither rule (A4), licenses L9 to L11, LOCKED.md, this file

## 2. Engine: rendering
- [x] 2.1 Low-res 480x270 target, integer upscale, resize (`render/target.js`; `render.test`, `render.e2e`)
- [x] 2.2 Shared G-buffer (albedo and palette row, normal and height, emissive, depth) (`render.e2e`)
- [x] 2.3 Instanced shape batch and SDF shape shaders (`render.test`, `render.e2e`)
- [x] 2.4 Outline pass from depth, 4 neighbours (`render.e2e`)
- [x] 2.5 Palette quantize and stable Bayer dither, world-space in 3D (`render.e2e`, `views.e2e`)
- [x] 2.6 Integer upscale with sub-pixel camera carry (`render.test`)
- [x] 2.7 View modules `side`, `plan`, `solid` with the shared interface (`views.test`, `views.e2e`)
- [x] 2.8 Transition: dither dissolve plus exposure flash, 30 ticks (`views.e2e`). This is not the shrink transition. See 10.4
- [x] 2.9 Shader warm-up and `?test` stepped mode (`render.test`, `views.e2e`)
- [x] 2.10 Renderer rebuilds after a lost WebGL context (`render.e2e`, `views.e2e`)

## 3. Engine: lighting
- [x] 3.1 Deferred light pass (8 shadowed, 16 total) (`light.e2e`)
- [x] 3.2 Room SDF (CPU exact EDT) and soft shadows by SDF march (`light.edt.test`, `light.e2e`)
- [ ] 3.3 SDF ambient occlusion. Built (`light/shaders.js`), but no test checks its output; only the tap counts are tested
- [x] 3.4 Emissive and dual-filter bloom in low-res space (`light.e2e`)
- [x] 3.5 Palette-aware grade LUT (`light.math.test`, `light.e2e`)
- [x] 3.6 Plan view height lights and longer shadows for tall blocks (`light.e2e`)
- [x] 3.7 3D: one shadow map (`light.e2e`). Contact shadow is built, not tested. Baked AO is not built
- [x] 3.8 Quality ladder Low, Medium, High and auto-drop in the light module (`light.math.test`, `light.e2e`). The game feeds it the wrong number. See 10.1

## 4. Engine: physics
- [x] 4.1 Fixed 60 Hz step with interpolation and input buffer (`core.test`)
- [x] 4.2 Integer-pixel AABB collision with remainder, 45 degree slopes, one-way platforms (`phys.test`)
- [x] 4.3 Side controller (coyote, buffer, variable jump, air hop, slip-roll, cling) (`phys.test`)
- [x] 4.4 Top down controller (8-way, circle versus tile, slip-roll) (`phys.test`)
- [x] 4.5 3D controller (box sweeps at 1/120 s, surface pull) (`phys.test`)
- [x] 4.6 Particle pool, Verlet chains (`phys.test`)

## 5. Engine: animation
- [x] 5.1 Shape data to lit pixel bodies (`anim.test`, `anim.e2e`)
- [x] 5.2 Rig: FK, two-bone IK, FABRIK, springs (`anim.test`)
- [x] 5.3 Clip data, blending, events (`anim.test`)
- [x] 5.4 Hero clips in three views; 4 enemies; boss. Rigs and clips exist for all eight and pass `anim.test` (41) and `anim.e2e` (10). The hero rigs were rebuilt to `hero_sheet.jpg` in round 3 (10.10). Open: `latchup` and `via_void` differ from their sheets
- [x] 5.5 Hit stop, shake, squash and stretch (`anim.test`, `phys.test`)

## 6. Tools
- [x] 6.1 Asset viewer (`tools.e2e`)
- [x] 6.2 Reference compare (side by side, overlay, diff, IoU) (`tools.mask.test`, `tools.e2e`)
- [x] 6.3 Clip viewer with onion skin and loop check (`tools.clips.test`, `tools.e2e`)
- [x] 6.4 Room editor and schema validator (`hairline.room/1`) (`tools.room.test`, `tools.e2e`)
- [x] 6.5 Level validator (fixed point reachability, softlock check) (`tools.level.test`)
- [ ] 6.6 Perf HUD. The module is built and tested in node (`tools.bot.test`). It is not wired into the game
- [ ] 6.7 Bot player. The policy and runner are built and tested (`tools.bot.test`). Round 5: `game/bot.js` plays the slice rooms (`game.bot.test`, `__hl.bot` in `play.e2e`); the tools bot is still not wired to the page

## 7. Content (round 5: a playable slice of three rooms; see section 12)
- [ ] 7.1 Hub: Scribe Lane strip at the die edge
- [ ] 7.2 B1 rooms (10), B2 rooms (10), B3 rooms (6 plus arena)
- [ ] 7.3 4 enemies, 1 boss (Latch-up), 4 weapons, 7 items. Round 5: the 4 enemies and Latch-up are in the slice (`game.enemies.test`, `game.boss.test`, `play.e2e`). One weapon (the needle) and the flask only
- [ ] 7.4 Shrink abilities, print ports (demo only: two print ports and two pattern caches in the demo rooms, `descent.game.e2e`; the real source of an ability is an elite, and none exists)
- [ ] 7.5 Codex entries with sources. Round 5: `ui/codex-data.js` and the codex screen are built and unlock on kills and rooms; `c_plasma` stays hidden (unverified); the full entry list is not written
- [x] 7.6 Save and run loop Done for the slice: `ui/save.js` (key `hairline.save.v2`), title, run, death, lot report, new run (`ui.test`, `play.e2e`)
- [ ] 7.7 Combat (attack, parry, damage), HUD, doors. Round 5: combat and HUD are built and wired (`game.*.test`, `ui.test`, `play.e2e`). No doors: the rooms are joined by the print ports only
- [x] 7.8 Touch controls and gamepad Done: `ui/touch.js`, `ui/input.js`; layouts at 390x844, 320x568 and 844x390 in `play.e2e` and `ui.e2e`. Not run on a real phone or a real pad
- [x] 7.9 Sound Done: `audio/` wired to the game events, starts on the first key or tap (`audio.test`, `audio.e2e`, `play.e2e`, `qa/arcade/quiet.mjs --only=hairline`). No person listened to it

## 8. QA
- [x] 8.1 Node tests for the engine: 14 suites, 250 checks in round 4 (core, render, light, phys, anim, descent, views, side, tools)
- [x] 8.2 Browser checks per module in `?test` mode, software WebGL: render, light, anim, views, side, tools, descent, descent.game, descent.strip
- [ ] 8.3 Layouts at 390, 320 and 1280 wide; screenshots
- [ ] 8.4 Perf test; note the real iGPU run that could not be done here
- [x] 8.5 Critic rounds in `docs/REVIEWS.md` (round 0, round 2 scores, round 3 audit)
- [ ] 8.6 State what could not run: audio, phone, motion sensors (in the final report)

## 9. Integration
- [x] 9.1 Arcade machine in every view (see `.agents/skills/arcade-machine/SKILL.md`) Done: Corridor cabinet 22 of 50 with its screen art and dates, `game-dates.json`, the `GAMES` entry, the Action cabinet, the alley list (`lab/riftwalk/hall.js`), and a GAMES button on the page (`data-switch`). `node qa/arcade/machines.mjs`: every Hairline check passes; the dates are from a shallow clone and move with the next commit to `public/hairline/`
- [ ] 9.2 Validate the spec structure; archive the change; review canonical specs

## 10. Audit fixes (`docs/AUDIT.md`, round 3)

Engine bugs:
- [x] 10.1 E1: feed the quality ladder the work time of a frame, not the frame interval. Test: a 60 Hz loop with 4 ms of work stays on High for 10 s Done: `core/loop.js` `frameEnd(workMs, frameDt)`, `core.test` (three ladder cases).
- [x] 10.2 E2: install `window.__hl` only under `?test`. Test: it is undefined on the normal page Done: `views.e2e` (no `__hl` on the normal page at five layouts).
- [x] 10.3 E3: pause the sim while the WebGL context is lost; resume in the same state. Test: the tick count does not advance while lost Done: `views.e2e` and `descent.game.e2e` (no tick while lost, same state after the restore).
- [x] 10.4 E4, A5: use `engine/descent/` as the shrink transition in the game. Hops 20x and 10x from the `SCALE.md` tier table. A lead-in shot of the hair before the first descent Partly: the game plays the descent through the renderer at a print port (`descent.game.e2e`). Round 4: the lead-in shot is built and plays for 84 ticks before the first side to plan hop (`descent.test`, `descent.game.e2e`).
- [x] 10.5 A6: tier change in normal play only at a print port with the ability owned. Keys 1, 2, 3 work only under `?test`. Test: both cases Done: `descent.game.e2e` (locked port, cache, open port) and `views.e2e` (keys 1, 2, 3 do nothing on the normal page).
- [x] 10.6 E5: upload the occluder map only when it changes. Test: `occUploads` stays flat on a still frame Done: `light.e2e` (`occUploads`).
- [x] 10.7 E6: remove per-frame garbage (`rowFor`, static level shapes, regex and spread per part) Done: `render.test` (ramp cache), `views.test` (static art built once), `anim/shapes.js` rewritten.
- [x] 10.8 E7: one `createHitStop` and one `createTrauma` (keep `phys/fx.js` or `anim/fx.js`, not both) Done: `phys/fx.js` passes on `anim/fx.js`; `phys.test` checks they are the same functions.
- [x] 10.9 E8: test `__hl.setSeed`, or replace the closure copy Done: `rng.reseed`, `core.test`, `views.e2e` (state, stream and frame hash equal a fresh boot).

Look (frames next to the locked references):
- [x] 10.10 L1, A2, A3: rebuild the hero rigs to `hero_sheet.jpg`: 20 x 34 px side, 20 px top down, 24 px 3D; visor panel, bent antenna, two arms, two legs; no pack, no pads. Update the rig checks (`RIG.md` section 7, items 2, 5, 8, 10) Done: `anim.test` size checks, `anim.e2e`. IoU with the sheet 0.73 (0.84 with holes filled).
- [x] 10.11 A2: retune the physics for the new hero: side collider about 14 x 28, jump, run and roll times about 1.4. Record the final numbers in `API.md` and in the `engine-physics` spec Done: `phys.test` (36). Numbers in `API.md` "Round 3 phys".
- [x] 10.12 A2: descent data to the new carrier sizes (2.0 um, 100 nm, 10 nm; hero 20, 20, 24 px) in `descent/scale.js` and `hops.js`, with `descent.test` Done by the integrator: carriers 2000, 100, 10 nm; the descent draws the real hero rigs (20, 20, 24 px); `descent.test`.
- [x] 10.13 L2, A4: dither only in a narrow band between two ramp steps. Test: a flat lit 16 x 16 area has at most a quarter of its pixels off the main colour Done in the renderer (`render.e2e`: side 1, plan 44, solid 10 checker patches of 480). The plan view still has too many.
- [x] 10.14 L3: side view: a bright pool on the stage, depth layers, bevels and rivets, as in `anchor.jpg` Partly: depth layers, bevels, rivets, lit lip are in. Round 4: the stage has a top face with a stepped warm pool, the lamp throws a beam, and the back layers are copper (`side.test`, `side.e2e`).
- [x] 10.15 L4: bloom: the cyan halo stays cyan; lamps on pillars glow Done: `light.e2e` halo checks (cyan, per-lamp size).
- [ ] 10.16 L5: one outline rule for all level pieces Partly: the renderer rule is one rule now (z step 0.25, material id). Some view pieces still have no outline mask. Round 4: every outlined level shape of the side view and the cache plate use `#1a1220`; the plan and solid views were not audited for pieces with no outline, so this stays open.
- [x] 10.17 L6: plan view: a lit grey-violet floor and a lit hero, as in `topdown.jpg` Partly: the floor and the hero are lit. Round 4: grey-violet floor (`#433c50`, added to B1), mid copper frame, hard key shadows with no dither (`views.e2e`).
- [x] 10.18 L7: solid view: the hero reads and casts a shadow Done: `views.test` (hero shadows), round 3 screenshots.

Docs and facts:
- [x] 10.19 D2 to D6, P1 to P5: docs truth-up (this change)
- [ ] 10.20 P4: when the codex data is written, `c_transistor_1947` names Corso's 1997 book as the main source
- [ ] 10.21 `STATUS.md` and `AUDIT.md` say 11 locked images. The fal set is 10; the eleventh file is the superseded `F1.jpg`. The lead owns both files Done for `STATUS.md` (says 10). `AUDIT.md` is the lead's file and still says 11.

## 11. Round 4: look and descent, second pass

Light:
- [x] 11.1 Halo as two flat rings with no dither; the dither band between two light steps is at most 2 px Done: `light.math.test`, `light.e2e`.
- [x] 11.2 No clipping: soft shoulder above 1, lit colour capped at the top ramp step Done: `light.e2e`, `side.e2e` (three tones on the hero under the lamp).
- [x] 11.3 Key light with hard two-colour shadows (`frame.key`), used by the plan and solid views Done: `light.e2e`, `render.e2e`, `views.e2e`.
- [x] 11.4 Cone light with a stepped beam and a pool, used by the side lamp Done: `light.e2e`, `side.e2e`.
- [ ] 11.5 A shape with `noshadow` can still receive the key shadow (the hero under a wall); shadows of the reference length (20 to 30 px) Round 6, partly: the `receive` mask flag and key shadows with 1 px samples up to 40 px are built and tested (`light.e2e`). No view puts `receive` on the hero.
- [ ] 11.6 Frame cost measured on a real GPU; the round 4 rules in the built-in light pass of `render/`

Views:
- [x] 11.7 Plan hero as a standing figure, 20 x 29 px, one pose per facing Done: `anim.test`, `views.e2e`.
- [x] 11.8 Plan floor grey-violet and flat, no light blobs Done: `views.e2e`; B1 has 26 colours (`core.test`).
- [x] 11.9 Side hero details to `hero_sheet.jpg`, stage top face, two copper back layers, one outline colour Done: `side.test`, `side.e2e`.
- [x] 11.10 The beam of the side lamp is a clear shaft (top platform and cache moved) Done: `side.e2e`, `descent.game.e2e`.
- [x] 11.11 Solid view: warm slab, the stack and the hero in the frame, limbs clear of the torso, lamp strips with flat rings Done: `views.test`, `views.e2e`. The slab is taupe, not gold.
- [x] 11.12 Solid view: a hero that falls off the slab returns to the spawn point Done: `views.test`.
- [ ] 11.13 A brass colour for the solid slab (B1 is full; needs the lead's palette decision, for example B3 for the solid room)
- [ ] 11.14 Stepped ledge on the plan frame; rounded plates and a mesh pass in the solid view; the glow clusters and under-deck pipes of `anchor.jpg`

Descent:
- [x] 11.15 Lead-in shot of the hair with a true scale bar, 84 ticks before the first hop Done: `descent.test`, `descent.game.e2e`.
- [x] 11.16 No HUD label touches another at 480 x 270 Done: `descent.test` (2,527 frames).
- [x] 11.17 Rig swap with no flash: a window to the next tier and a re-print from the feet up Done: `descent.test`, `descent.strip`.
- [x] 11.18 The lighting module gets the new ramp rows after every `setPalette` Done: `render.e2e`.
- [ ] 11.19 No per-frame garbage in the descent (pooled records) Round 6, partly: the descent's records are pooled (`descent.test`: a second pass adds no record). A frame still costs 18 to 60 KB of boxed numbers.
- [ ] 11.20 Hop 2 (solid to lattice) art Round 6, partly: hop 2 is a look ahead into the Si(100) lattice (`descent_strip_4_look_ahead.png`). It has no trigger in the game, and its surface numbers are [U].

Review:
- [ ] 11.21 Critic round for round 4 against the locked references

## 12. Round 5 (playable slice)
- [x] 12.1 Combat core: hero fight state, hit boxes, 4 enemies, Latch-up, run state, bot (`engine/game/`, six `game.*.test` suites)
- [x] 12.2 UI: HUD, title, pause, settings, controls, codex, death band, lot report, touch, gamepad, save v2 (`engine/ui/`, `ui.test`, `ui.e2e`)
- [x] 12.3 Audio: effects, beds, music, boss theme, shrink zoom (`engine/audio/`, `audio.test`, `audio.e2e`)
- [x] 12.4 Wiring: `/hairline/` plays title, side room, P1, plan room, P2, solid room with Latch-up, death, report, restart (`views/game.js`, `views/actors.js`, `play.e2e` 59 checks)
- [x] 12.5 `?test` keeps the round 4 page; `?test&play` runs the whole game with hooks
- [x] 12.6 Ramp table 128 rows (a full room passed 64); `render.test` and `light.math.test` assert the new size
- [x] 12.7 Latch-up drawn with its own rig in the solid room (it is the stack of the room with light effects; `rig_latchup` is a flat front view) Done in round 6: `latchup_tq` in the solid room (`enemies.test`, `play.e2e` part `boss`). The room's stack still stands behind it.
- [ ] 12.8 Enemy rigs checked part by part against `enemies_sheet.jpg` (only `killer_particle` was redrawn)
- [ ] 12.9 No per-frame garbage in the rig animators (`toShapes` makes new records) Round 6, partly: `toShapes` and `toLights` fill kept lists (`anim.pool.test`, 30 checks) and the views use them. The hero rig still costs 24 to 41 KB a frame.
- [ ] 12.10 Runs on a real phone, a real GPU and a real pad; a person listens to the mix
- [x] 12.11 Critic round for round 5 against the locked references Done: `docs/REVIEWS.md` "Round 5, critic review".

## 13. Round 5: integration check
- [x] 13.1 Every node suite and browser check run after the wiring: 24 node suites (571 checks), 13 browser scripts, `descent.strip`, `quiet.mjs --only=hairline` (35, with `QUIET_URL` on port 8765). All pass; no test was changed in this check
- [x] 13.2 30 s of stepped play in each view, plain `?test` and `?test&play` with the bot, and 30 s of the normal page with keys: no console error, no page error, 8 draw calls in every frame
- [x] 13.3 Side, plan, solid and descent compared with `refs/round4/` and the locked references. No view is worse; nothing was reverted
- [x] 13.4 Final pictures in `refs/round5/`: `side_3x`, `plan_3x`, `solid_3x`, `hero_6x`, `enemies_6x`, six `descent_strip_*`, `hud_*`, `touch_*`
- [x] 13.5 Specs for the round 5 gameplay, HUD, touch and sound (`specs/gameplay-core/spec.md`)
- [ ] 13.6 The normal page at 60 fps on a real GPU (in SwiftShader at 1280 x 720 a frame takes about 117 ms)
- [x] 13.7 A scripted run through the page that beats Latch-up (the win path is covered by `game.boss.test` in node only) Done in round 6: `play.e2e` part `boss` (bot at skill 0.9, seed 3, started in the solid room; the lot report opens and the save counts a cleared run). No single run goes through all three rooms and wins.

## 14. User direction of 2026-12-03 (audit A7 to A9)

- [x] 14.1 A9: mouse left click attacks, right click parries (`engine/core/input.js`, `input.mouse.test`, 15 checks). Not yet clicked through in a browser
- [ ] 14.2 A9: mouse buttons on the controls screen and in `API.md`
- [ ] 14.3 A7: first descent starts at the hair and dives without a cut to the 100 nm carrier, about 700 times on screen; the hero is one pixel before the camera follows
- [ ] 14.4 A7: five or more layers of real structure for each hop
- [ ] 14.5 A7: four phases (buildup, held beat, dive, arrival) in 9 to 12 seconds the first time; a 3 second cut after that; skip rules; reduced motion
- [ ] 14.6 A7: sound for the phases (rising tone, silence, rise with speed, one chord)
- [ ] 14.7 A7: a test that measures the on-screen magnification for each hop and the phase lengths
- [x] 14.8 A8: a new run starts without the shrink; ports are locked and show the next scale
- [x] 14.9 A8: more side rooms with doors, 2 to 3 minutes of play, and a guardian that drops print key P1; the first descent plays after the pick-up (the length is estimated from bot time, 33 to 45 s of fighting; not yet timed with a person)
- [x] 14.10 A8: the second key is earned the same way in the plan area
- [x] 14.11 A8: SCRIBE LINE and TEST KEYS have their own background art
- [x] 14.12 Round 8: the three side rooms redone against anchor.jpg: a teal wall glow, round copper far columns, a lamp over a centre piece in each room (stage drum, wafer chuck, probe station) (D24)
- [x] 14.13 Round 9: the tile look, from the traits of Cave Story: a panelled back wall with hand-shaded edges, lit in whole panels, no dither; tile seams on the deck, pillars and platforms (D25)
- [x] 14.14 Round 10: closed rooms of tiles, from the traits of Cave Story: a tile ceiling in rows 0 and 1, solid tile ground under the deck, 12 px platforms of blocks (D26)
- [x] 14.15 Round 10: easier fights and mouse aim: a left click swings toward the cursor, quick clicks count, enemy damage about 30 percent lower, 40 i-frames after a hit, shorter lodge, taller side swing, guardian 5 times health, four foes in TEST KEYS (D27)
- [x] 14.16 Round 10: the parry: 16 tick window, 6 tick recovery, at least 14 damage to the foe, face the blow, a riposte with a glint (D28)
- [x] 14.17 Round 10: the play feel of a first cave: damage numbers, repair hearts, hurt blink, a small knockback (D29)
- [x] 14.18 Round 11: the bolt, momentum and a floatier jump, simple foes in the first room, the dead foe fix (D30)
- [x] 14.19 Round 11: up (on the floor) or E enters a hatch or a port in the side view; the hatch reach covers its frame (D31)
- [x] 14.21 Round 13: the turn view in the side zone: turn rooms (`content/turn.js`), the Parallax Hall, the Parallax Prism, the TURN action on keys, pad and touch, the Arc Lens on the gallery (D33)
- [x] 14.25 Round 13 b: the turn is a rotation of half a second (`spinFaces`, `view.setSpin`), checked at each view angle against the flat views
- [ ] 14.22 Round 13 next: a depth cue, a back wall that turns, the third and fourth views
- [x] 14.23 Round 14: the plan zone keeps a view and lays it down: `content/lens.js`, the Keep Lens, the wiring and the sealed bay of the plan room, port P2 needs power (D34)
- [ ] 14.26 Round 14 next: a second lens room with more pieces, and lays that change floor and wall
- [x] 14.24 Round 15: the solid zone sizes by distance: `content/scale.js`, the loose core and the socket of the solid room, the stack sleeps until the core fits, LIFT and DROP on the TURN control (D35)
- [x] 14.28 Round 15 b: the sleeping stack has a dark look (`view.setAsleep`) and lights up when the core fits (D35)
- [x] 14.27 Round 15 c: the Gate Deck, a second size room where the big core must be made small to sink the gate; hatches link it to the Stack Deck (D35)
- [ ] 14.29 Round 15 next: a person plays the solid zone through
- [x] 14.20 Round 12: level 1 quests from the Tender, the Gecko Pads (wall cling), the shaft and the capacitor, the Arc Lens, Core Plating, XP levels, the HUD tracker, progress in the save (D32)
- [x] 14.30 Round 16: every menu works with the mouse: hover selects, a click chooses, the wheel scrolls, a right click or a click outside the pause panel goes back, and a menu click never swings (`ui/pointer.js`, `ui.mouse.test`, `ui.e2e` and `play.e2e` part mouse) (D36)
- [x] 14.31 Round 16: the Keep Lens teaches itself: the relic card with the bound key, KEEP and LAY by the frame, the kept view on the HUD, the P2 contact and the open bus ends drawn, plain lay results, hold to put the wiring back, the `c_keep_lens` codex guide (`game.lens.test`, `play.e2e` part lens) (D36)
- [x] 14.32 Round 16: the player sees what to find: the goal marker and its edge arrow (`game/goal.js`), the Tender's rim and tag, item glints and tags, the socket lamps, CORE and SOCKET tags, the hero drawn through the core (`game.goal.test`, `see.e2e`) (D36)
- [ ] 14.33 Round 16 next: the fixed key names in E/UP TALK, E PRINT and Q/R LIFT use the bound keys; a person plays the plan zone through with the new hints

## 15. Round 6: the fight reads, the arcade machine, integration check
- [x] 15.1 Attack token: one wind-up at a time, 30 ticks apart, none in the first 90 ticks of a room (`game.tells.test`)
- [x] 15.2 One tell language drawn in the side, plan and solid rooms from `game.tells` (`play.e2e` part `tells`, 108 checks in all)
- [x] 15.3 Hit feedback: spark, enemy flash, chips on a kill, the hit sound on the same tick (`play.e2e`)
- [x] 15.4 HUD: gain meter, stun and slow icons, the codex notice in the HUD row (`ui.test`, `ui.e2e`)
- [x] 15.5 Enemy rigs per view and the Latch-up tower (`enemies.test`)
- [x] 15.6 Look passes of the side, plan and solid rooms and the hero to the round 5 critic's list (`side`, `plan`, `solid`, `views` tests; pictures in `refs/round6/`)
- [x] 15.7 Descent: grains, wire field, port ring zoom, one rail, panels on the first and last 40 ticks (`descent.test` 45)
- [x] 15.8 Engine: `receive`, `glowover`, `tint`, 1 px key samples, pooled lists, `mark()` and `perf()` (`light.e2e` 131, `render.e2e` 30, `anim.pool.test`)
- [x] 15.9 Integration check: 28 node suites (702 checks), 14 browser scripts, `quiet.mjs --only=hairline` 35 of 35; `views.e2e` and `render.e2e` fixed at the cause; 30 s of play per view with 8 draw calls a frame; every part compared with `refs/round5/`, nothing restored; final pictures in `refs/round6/`
- [x] 15.10 `node qa/arcade/machines.mjs`: every Hairline check passes (1379 ok; the 8 failures are `/x/`, three 800x600 marquees of other games and the last tile at 360x740)
- [ ] 15.11 `receive` on the hero in the plan and solid rooms
- [ ] 15.12 A decision on the room's stack behind the Latch-up rig
- [ ] 15.13 A trigger for the look ahead in the game; the descent's room details from the views' own data
- [ ] 15.14 `play.e2e`: the boss volley, the side-view wave and the side-room dash tells; one run through three rooms that wins; more than one seed
- [ ] 15.15 The Hairline `updated` date written again after the final commit; the GAMES button pauses a run
- [ ] 15.16 Critic round for round 6 against the locked references
