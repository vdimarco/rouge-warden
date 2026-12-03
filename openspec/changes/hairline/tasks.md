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
- [ ] 5.4 Hero clips in three views; 4 enemies; boss. Rigs and clips exist for all eight and pass `anim.test`, but the hero rig is the void stand-in design. See 10.7
- [x] 5.5 Hit stop, shake, squash and stretch (`anim.test`, `phys.test`)

## 6. Tools
- [x] 6.1 Asset viewer (`tools.e2e`)
- [x] 6.2 Reference compare (side by side, overlay, diff, IoU) (`tools.mask.test`, `tools.e2e`)
- [x] 6.3 Clip viewer with onion skin and loop check (`tools.clips.test`, `tools.e2e`)
- [x] 6.4 Room editor and schema validator (`hairline.room/1`) (`tools.room.test`, `tools.e2e`)
- [x] 6.5 Level validator (fixed point reachability, softlock check) (`tools.level.test`)
- [ ] 6.6 Perf HUD. The module is built and tested in node (`tools.bot.test`). It is not wired into the game
- [ ] 6.7 Bot player. The policy and runner are built and tested (`tools.bot.test`). There is no slice for it to play

## 7. Content (nothing built; the page is a tech demo with three demo rooms)
- [ ] 7.1 Hub: Scribe Lane strip at the die edge
- [ ] 7.2 B1 rooms (10), B2 rooms (10), B3 rooms (6 plus arena)
- [ ] 7.3 4 enemies, 1 boss (Latch-up), 4 weapons, 7 items
- [ ] 7.4 Shrink abilities, print ports
- [ ] 7.5 Codex entries with sources
- [ ] 7.6 Save and run loop
- [ ] 7.7 Combat (attack, parry, damage), HUD, doors
- [ ] 7.8 Touch controls and gamepad
- [ ] 7.9 Sound

## 8. QA
- [x] 8.1 Node tests for the engine: 13 suites, 173 checks (core, render, light, phys, anim, descent, views, tools)
- [x] 8.2 Browser checks per module in `?test` mode, software WebGL: render, light, anim, views, tools, descent
- [ ] 8.3 Layouts at 390, 320 and 1280 wide; screenshots
- [ ] 8.4 Perf test; note the real iGPU run that could not be done here
- [x] 8.5 Critic rounds in `docs/REVIEWS.md` (round 0, round 2 scores, round 3 audit)
- [ ] 8.6 State what could not run: audio, phone, motion sensors (in the final report)

## 9. Integration
- [ ] 9.1 Arcade machine in every view (see `.agents/skills/arcade-machine/SKILL.md`)
- [ ] 9.2 Validate the spec structure; archive the change; review canonical specs

## 10. Audit fixes (`docs/AUDIT.md`, round 3)

Engine bugs:
- [ ] 10.1 E1: feed the quality ladder the work time of a frame, not the frame interval. Test: a 60 Hz loop with 4 ms of work stays on High for 10 s
- [ ] 10.2 E2: install `window.__hl` only under `?test`. Test: it is undefined on the normal page
- [ ] 10.3 E3: pause the sim while the WebGL context is lost; resume in the same state. Test: the tick count does not advance while lost
- [ ] 10.4 E4, A5: use `engine/descent/` as the shrink transition in the game. Hops 20x and 10x from the `SCALE.md` tier table. A lead-in shot of the hair before the first descent
- [ ] 10.5 A6: tier change in normal play only at a print port with the ability owned. Keys 1, 2, 3 work only under `?test`. Test: both cases
- [ ] 10.6 E5: upload the occluder map only when it changes. Test: `occUploads` stays flat on a still frame
- [ ] 10.7 E6: remove per-frame garbage (`rowFor`, static level shapes, regex and spread per part)
- [ ] 10.8 E7: one `createHitStop` and one `createTrauma` (keep `phys/fx.js` or `anim/fx.js`, not both)
- [ ] 10.9 E8: test `__hl.setSeed`, or replace the closure copy

Look (frames next to the locked references):
- [ ] 10.10 L1, A2, A3: rebuild the hero rigs to `hero_sheet.jpg`: 20 x 34 px side, 20 px top down, 24 px 3D; visor panel, bent antenna, two arms, two legs; no pack, no pads. Update the rig checks (`RIG.md` section 7, items 2, 5, 8, 10)
- [ ] 10.11 A2: retune the physics for the new hero: side collider about 14 x 28, jump, run and roll times about 1.4. Record the final numbers in `API.md` and in the `engine-physics` spec
- [ ] 10.12 A2: descent data to the new carrier sizes (2.0 um, 100 nm, 10 nm; hero 20, 20, 24 px) in `descent/scale.js` and `hops.js`, with `descent.test`
- [ ] 10.13 L2, A4: dither only in a narrow band between two ramp steps. Test: a flat lit 16 x 16 area has at most a quarter of its pixels off the main colour
- [ ] 10.14 L3: side view: a bright pool on the stage, depth layers, bevels and rivets, as in `anchor.jpg`
- [ ] 10.15 L4: bloom: the cyan halo stays cyan; lamps on pillars glow
- [ ] 10.16 L5: one outline rule for all level pieces
- [ ] 10.17 L6: plan view: a lit grey-violet floor and a lit hero, as in `topdown.jpg`
- [ ] 10.18 L7: solid view: the hero reads and casts a shadow

Docs and facts:
- [x] 10.19 D2 to D6, P1 to P5: docs truth-up (this change)
- [ ] 10.20 P4: when the codex data is written, `c_transistor_1947` names Corso's 1997 book as the main source
- [ ] 10.21 `STATUS.md` and `AUDIT.md` say 11 locked images. The fal set is 10; the eleventh file is the superseded `F1.jpg`. The lead owns both files
