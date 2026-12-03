# Hairline: global status

Read `docs/BRIEF.md` first. Update this file at the end of every round and after every compaction.

## Round
Round 3 (2026-12-03): AUDIT and fix. Read `docs/AUDIT.md` right after `docs/BRIEF.md`. It lists the findings and the lead's decisions (FA lab premise, hero 20 px wide, dither rule, descent wiring).
The fix workflow ran: docs truth-up, render and light fixes, hero rebuild, physics retune, game shell and descent wiring, look pass, integration. Still to run in round 3: the critic.

## Phases
- [x] Phase 1: research. Eight notes in `research/`. Some facts rest on search snippets and are tagged.
- [x] Phase 2: bible and locked references. 10 fal images locked in `refs/locked/` (anchor, topdown, topdown_mood, transistor3d, hero_sheet, 4 enemies, boss). `F1.jpg` is superseded. No animation clip videos exist (Higgsfield has no credits); clip timing comes from `docs/RIG.md`.
- [~] Phase 3: engine and tools. Built and tested: core, render, light, phys, anim, descent, views, tools. 13 node suites pass (215 checks). 7 browser scripts pass in SwiftShader (render 24, light 44, anim 10, views 19, descent.game 10, tools 6, descent 5 frames). AUDIT E1 to E8 are fixed.
- [ ] Phase 4: vertical slice content. Nothing built. The page is a tech demo: three demo rooms, two print ports, two pattern caches, the descent between tiers, a save.
- [~] Phase 5: review loops. One critic round ran (style 5.5, perf 6, spec 5.5). Round 3 look pass, self-scored: side 6.5, plan 6.5, solid 6. No critic has scored round 3 yet.
- [ ] Phase 6: arcade machine in all views, OpenSpec archive, PR screenshots.

## Audit findings, checked by the integrator (code, tests, fresh screenshots in `refs/round3/`)
| Id | Status | Evidence |
|---|---|---|
| E1 ladder input | fixed | `core/loop.js` `frameEnd(workMs, frameDt)`; `core.test` (three cases). A live 30 s run in SwiftShader at about 11 frames a second kept 9 draw calls a frame (Low is 7). |
| E2 `__hl` | fixed | `views.e2e`: no `__hl` on the normal page. Keys 1, 2, 3 do nothing there. |
| E3 context loss | fixed | `views.e2e`, `descent.game.e2e`: no tick while lost, same state after the restore. |
| E4 descent in the game | fixed, one part open | Ports, gate, descent through the renderer, save: `descent.game.e2e`. The A5 lead-in shot of the hair is not built. |
| E5 occluder upload | fixed | `light.e2e` (`occUploads`). |
| E6 per-frame garbage | fixed | Ramp cache, static level art built once, `anim/shapes.js` rewritten. No allocation was measured on a real GPU. |
| E7 two hit stops | fixed | `phys/fx.js` passes on `anim/fx.js`; `phys.test`. |
| E8 `setSeed` | fixed | `rng.reseed`; `views.e2e` compares state, stream and frame hash with a fresh boot. |
| L1 hero | fixed, small gaps | 20 x 34 side, 20 top, 24 3D, in the game and in the descent. The top rig reads weakly from above. Hands and antenna are thinner than the sheet. |
| L2 dither | fixed in side and solid, partly in plan | Checker patches of 480: side 1, plan 44, solid 10 (`render.e2e`). |
| L3 side depth | partly | Layers, bevels, rivets, lit lip are in. No elliptical lit stage top. Far pillars are navy, not fogged copper. No cast shadows in this view. |
| L4 bloom | fixed | Halos stay cyan and scale per lamp (`light.e2e`). |
| L5 outlines | partly | One renderer rule. Some view pieces still have no outline mask. |
| L6 plan | partly | Floor and hero are lit. The floor is slate, not grey-violet. The frame is too orange. Shadow blobs have ragged edges. |
| L7 solid | fixed, small gaps | The hero reads and has a shadow. The slab is cold grey and the stack plates are square. |

## Open issues
1. A5: no lead-in shot of the hair before the first descent.
2. Abilities come from two demo "pattern caches" (`views/common.js` `CACHES`). The design says elites give them. The lead has not confirmed the caches.
3. Plan view: 44 checker patches, ragged shadow blobs, the hero reads weakly from above.
4. Side view: no cast shadows (the room SDF is off there), no lit stage top.
5. Descent: the hero rig changes under the exposure flash (side to top, top to 3D). The ruler label "1 um" sits under the ladder marker at one point.
6. Enemy and boss rigs: `latchup` and `via_void` differ from their sheets. `seu_strike` colour is an open palette question.
7. On a window with fewer than 480 x 270 device pixels the scale is not a whole number (390 or 320 CSS px at dpr 1).
8. `docs/AUDIT.md` section 1 still says 11 locked images. The set is 10.
9. The `openspec` CLI is not installed, so `openspec validate` has not run.

## Not verified
A real GPU, a phone, frame time on an iGPU, sound (none exists), touch (none exists), gamepad, motion sensors. All browser checks ran in SwiftShader.

## Next actions
1. Round 3 critic: score `refs/round3/` against the locked references. The lead confirms or removes the pattern caches.
2. Look, second pass: plan view (floor colour, shadows, top rig), side view (stage top, far pillars), solid view (warm gloss, rounded plates).
3. A5 lead-in shot in `descent/` (start wider than 100 nm per px so the whole hair shows).
4. Phase 4: rooms, doors, 4 enemies, boss, combat, HUD, codex, touch controls, sound.
5. Phase 6: arcade machine, layout checks at 390, 320 and 1280.

## Log
- Setup: folders, brief, video frames and transcript copied into `games/hairline/refs/video/`.
- Round 1: research, bible, rig spec, review fixes, F1 stand-in mockups. Recorder closed the round.
- Round 2: fal references locked. Engine workflow built core, render, light, phys, anim, tools, views. Descent zoom built and shown to the user.
- Round 3: lead audit (`docs/AUDIT.md`). Old workflow stopped at its review stage.
- Round 3: fix workflow done (docs, render and light, hero, phys, shell and descent, look). Integrator fixed the descent hero, carrier sizes and the font, checked E1 to E8 and L1 to L7, saved `refs/round3/`.
