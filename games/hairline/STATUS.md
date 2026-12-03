# Hairline: global status

Read `docs/BRIEF.md` first. Update this file at the end of every round and after every compaction.

## Round
Round 5 (2026-12-03): the playable slice. Seven agents built the look passes, combat, UI and audio. The wiring agent joined them on the page. The integrator ran every test, played each view for 30 s, compared each view with `refs/round4/` and the locked references, and saved the final pictures in `refs/round5/`. No view is worse than round 4, so nothing was reverted. Still to run: the critic for round 5.
Read `docs/AUDIT.md` right after `docs/BRIEF.md`. The API notes are in `public/hairline/engine/API.md`; of the "Round 5: ..." sections the last one, "Round 5: wiring", wins. The check of this round is in `docs/REVIEWS.md` "Round 5, integration check".

## Phases
- [x] Phase 1: research. Eight notes in `research/`. Some facts rest on search snippets and are tagged.
- [x] Phase 2: bible and locked references. 10 fal images locked in `refs/locked/` (anchor, topdown, topdown_mood, transistor3d, hero_sheet, 4 enemies, boss). `F1.jpg` is superseded. No animation clip videos exist (Higgsfield has no credits); clip timing comes from `docs/RIG.md`.
- [~] Phase 3: engine and tools. Built and tested: core, render, light, phys, anim, descent, views, tools. AUDIT E1 to E8 are fixed. Round 4 added the key light, the cone light, flat halos, the lead-in shot and the hero re-print.
- [~] Phase 4: vertical slice content. Round 5: `/hairline/` plays one run through three rooms (side, plan, solid) with 4 enemy types, Latch-up, the needle, the flask, HUD, menus, codex, touch, gamepad code, sound and save v2. Missing: the hub, more rooms, doors, elites, 3 weapons, 7 items, a boss rig in the room.
- [~] Phase 5: review loops. One critic round ran (style 5.5, perf 6, spec 5.5). Round 3 look pass, self-scored: side 6.5, plan 6.5, solid 6. The critic scored round 4: side 7.0, plan 6.0, solid 6.5, hero 6.5, descent 5.5. No critic has scored round 5.
- [ ] Phase 6: arcade machine in all views, OpenSpec archive, PR screenshots.

## Tests (round 4, after integration, all pass; the round 5 numbers are in the round 5 section below)
- Node, 14 suites, 250 checks: anim 42, core 21, descent 32, light.edt 7, light.math 24, phys 36, render 12, side 10, tools.bot 9, tools.clips 7, tools.level 12, tools.mask 8, tools.room 9, views 21. Run: `for f in qa/hairline/*.test.mjs; do node $f || echo FAIL $f; done`.
- Browser in SwiftShader: `render.e2e` 26, `light.e2e` 96, `views.e2e` 21, `side.e2e` 12, `anim.e2e` 10, `tools.e2e` 6, `descent.game.e2e` 10, `descent.e2e` 5 frames, `descent.strip` 6 strips.
- Play check under `?test`: 1800 ticks (30 s) with keys in each view, a frame every 6 ticks. No console error and no page error. 8 draw calls in every one of the 300 frames of each view (Low is 7). The normal page ran 18 s with keys: no error, no `__hl`.
- One frame in SwiftShader on High, with the test readback: side about 97 ms, plan about 67 ms, solid about 258 ms. These are software numbers from one run. No GPU was measured.

## Round 4 findings, checked by the integrator (pictures in `refs/round4/`)
| Area | Status | Evidence and gaps |
|---|---|---|
| Light: halo | fixed | Two flat rings, no dither (`light.e2e`). A halo reaches 7 px at most. A dim ring does not show on a surface brighter than it. |
| Light: clipping | fixed | Soft shoulder above 1 and a cap at the top ramp step (`light.e2e`, `side.e2e`: the hero keeps three tones under the lamp). |
| Light: key shadows | fixed, limits | `frame.key` in the plan and solid views. Shadows are about 10 px; `topdown.jpg` has 20 to 30 px. The march has 16 samples. A `noshadow` shape (the hero) is not darkened by a wall shadow. |
| Light: beam | fixed | One cone light in the side room: three flat teal steps and a warm pool on the stage. The top platform and the cache moved left, so nothing crosses the beam. |
| Plan: hero | fixed | A standing figure, 20 x 29 px, one pose per facing (`anim.test`, `views.e2e`, `hero_6x.png`). Attack, parry, hurt and die poses were not looked at closely. |
| Plan: floor and frame | fixed | Grey-violet floor `#433c50` with violet shadows (two colours added to B1, now 26). Mid copper frame with a lit lip. No light blobs. The frame top is one flat level; the reference has a stepped ledge. |
| Side: hero, stage, layers, outlines | fixed, small gaps | Visor in a bezel, bent antenna, cuffs, split legs, stage top face, two copper back layers, one outline colour. The drum front shows stepped circles from the `stage` point light. The glow clusters at the deck line and the pipes under the deck of `anchor.jpg` are not built. |
| Solid: slab, framing, limbs, channels | fixed, gaps | Taupe brass slab, fixed stack, limbs clear of the torso, lamp strips with flat rings. The slab is not the gold of `transistor3d.jpg`: B1 has no free colour for a brass. Plates have square corners. No mesh pass. |
| Descent: lead-in (A5) | fixed | The hair at 400 nm per px, 84 ticks before the 180 tick hop in the game (`descent.game.e2e`). |
| Descent: labels | fixed | No text touches another in 2,527 frames (`descent.test`). |
| Descent: rig swap | fixed | No flash. The hero is printed again from the feet up. |
| Descent: zoom field | fixed, gaps | Flat tones, a window to the next tier, detail by size. Hop 2 (solid to lattice) is a stub. The descent still builds new arrays and records each frame. |

## Round 5 (2026-12-03): playable slice
Seven agents built the look passes, `engine/game` (combat, 4 enemies, Latch-up, run, bot), `engine/ui` (HUD, menus, codex, touch, gamepad, save v2) and `engine/audio`. The wiring agent joined them in `views/game.js` and `views/actors.js`. `/hairline/` plays: title, side room, P1, plan room, P2, solid room with Latch-up, death, lot report, new run. `?test` alone is the round 4 page; `?test&play` is the whole game with hooks.

### Tests (round 5, run by the integrator after the wiring, all pass)
- Node, 24 suites, 571 checks: anim 42, audio 35, core 21, descent 39, game.boss 37, game.bot 30, game.enemies 65, game.hero 36, game.hit 10, game.run 32, light.edt 7, light.math 24, phys 36, plan 9, render 12, side 18, solid 12, tools.bot 9, tools.clips 7, tools.level 12, tools.mask 8, tools.room 9, ui 40, views 21.
- Browser in SwiftShader: play 59, audio 88, light 96, render 26, views 21, side 18, ui 16, anim 10, solid 10, descent.game 10, plan 9, tools 6, descent 5 frames, descent.strip 6 strips.
- `QUIET_URL=http://localhost:8765 node qa/arcade/quiet.mjs --only=hairline`: 35 of 35. Without `QUIET_URL` the script looks for port 8912.
- `node qa/arcade/machines.mjs` was not run: Hairline has no arcade machine yet.
- Two older tests were edited by the wiring agent for the 128 row ramp table (`render.test`, `light.math.test`). The limit is still tested. The integrator changed no test.

### Play check (integrator)
- 1800 ticks (30 s) in each view, twice: plain `?test` with keys, and `?test&play` with the bot. A frame every 6 ticks. No console error, no page error. 8 draw calls in every one of the 300 frames of all six runs.
- CPU time to build a frame (`renderer.stats().cpuMs`), median / p95 / max in ms: side 0.5 / 1.1 / 5.4 (play 0.6 / 1.0 / 2.8), plan 0.5 / 0.9 / 3.3 (play 0.5 / 1.1 / 9.9), solid 0.7 / 1.3 / 4.8 (play 0.8 / 1.5 / 6.7). The sim is about 0.05 ms a tick.
- One whole frame in SwiftShader on High at 3x with the test readback, median: side 116 ms, plan 90 ms, solid 322 ms. Software numbers.
- The bot after 30 s: side 3 kills, plan 3 kills, solid 1 kill and Latch-up at 324 of 900. The ramp table used 71, 55 and 58 of 128 rows.
- The normal page, 1280 x 720, 30 s with real keys (Enter, arrows, J, K, U, Space): no error, no `__hl`. About 9 frames a second in SwiftShader (117 ms a frame).

### Views against round 4 (pictures in `refs/round5/`)
| View | Verdict | What changed, what is still off |
|---|---|---|
| Side | better, kept | Back layers stand behind the play layer, lit back wall, glow clusters, about 60 motes, pipes under the deck. The stage is still a box, not the round drum of `anchor.jpg`. |
| Plan | better, kept | Lit floor zone, long shadows, lamp wedges, tiled frame, thin traces. The warm pool under the hero is two loud orange discs. |
| Solid | better, kept | Three-quarter hero with a top face, pale gold deck, cut plate corners, rivets, wire cores, teal backdrop. The hero's back is a blank box and its legs are short. |
| Descent | better, kept | Room colours in each tier, cuticle scales on the hair, the zoom ends in the plan room, a two-line panel. Hop 2 is a stub. |
| Enemies | new | Four shapes that read. The killer particle is 12 px wide. The hot carrier is a teardrop, not a comet. |
| Latch-up | new, gap | The stack of the room with a vent glow, rings and arcs. Not the tower of `boss_latchup.jpg`. No rig in the room. |

### Round 5 gaps
1. Latch-up has no rig of its own in the solid room. `rig_latchup` is a flat front view; a three-quarter rig is needed.
2. Only `killer_particle` was redrawn to its locked image. `via_void`, `hot_carrier` and `seu_strike` were compared by eye.
3. The scripted run through the page does not beat Latch-up. The win path is covered in node only (`game.boss.test`).
4. The rig animators (`toShapes`) make new records each frame. Only the flat actor records are pooled.
5. Content: one room per view, no doors, no room graph, no elites, one weapon and the flask, no items, no hub.
6. Phone layout: at 320 CSS px and ratio 2 the picture is 240 px wide (whole scale 1). At 390 CSS px and ratio 2 the canvas is drawn at scale 2 and CSS shrinks it to 390, so the pixels are not all the same size.
7. A small grey box shows in the lower left corner of the solid room in play (`hud_solid_1280.png`). The integrator did not find what draws it.
8. Declined by the wiring agent, open for the lead: a B1 palette swap (B1 stays at 26) and a change of `LOOK.floor`. Open for their owners: poly snap, glow mask, light tint, `keySteps`, a `noshadow` receiver (render, light), pooled `toShapes` (anim).
9. No critic round for round 5. No arcade machine (phase 6).

## Open issues
1. Abilities come from two demo "pattern caches" (`views/common.js` `CACHES`). The design says elites give them. The lead has not confirmed the caches.
2. Per-frame garbage: the descent (about 2.5 ms a frame in node, up to 9,195 shapes) and the port and cache shapes of the shell build new records each frame. The rule "no per-frame garbage" is not met there.
3. Frame cost went up in round 4 (the halo passes run at 480 x 270). In SwiftShader the light agent measured plus 4 ms (side), 20 ms (plan) and 14 ms (solid). No GPU was measured.
4. The plan view uploads the occluder map on each frame in which the hero moves (235 uploads in 300 frames of play), because the hero's feet are a moving caster.
5. Light: the built-in pass of `render/` (used only with no lighting module) has none of the round 4 rules. `setView` has no `'lattice'`.
6. Palette: B1 is full (26). The solid slab and the hero share the shell greys. The plan and solid demo rooms use B1, not B2 and B3.
7. Anim: `CORE_GLOW` k 1.5 in the rig data, with a 0.3 override in `views/side.js`. `hero_top` and `hero_3d` were not checked for outline holes. `print_in` no longer grows the plan figure.
8. Enemy and boss rigs: `latchup` and `via_void` differ from their sheets. `seu_strike` colour is an open palette question.
9. On a window with fewer than 480 x 270 device pixels the scale is not a whole number (390 or 320 CSS px at dpr 1).
10. `docs/AUDIT.md` section 1 still says 11 locked images. The set is 10.
11. The `openspec` CLI is not installed, so `openspec validate` has not run.
12. `refs/round4/` also holds the agents' work pictures (`side_final_*`, `plan_round4_*`, `solid_round4_*`, `*_demo_*`, `*_plain_*`, `selftest_*`, `descent_lead_in_*`, `descent_swap_*`). They were made before the integration pass: the old floor colour, the top platform under the lamp. The integrator's files are `side_3x.png`, `plan_3x.png`, `solid_3x.png`, `hero_6x.png`, `descent_strip_*.png` and `descent_game_k*.png`.

## Not verified
A real GPU, a real phone (touch ran in Chromium's emulation only), frame time on an iGPU, a real gamepad, the sound by ear (levels and clipping were measured only), motion sensors. All browser checks ran in SwiftShader. The phone layouts at 390 x 844, 320 x 568 and 844 x 390 were checked by `play.e2e`, `ui.e2e` and by eye on the pictures; 1280 x 720 by eye on `hud_*_1280.png`. `openspec validate` has not run (no CLI), and the change is not archived.

## Next actions
1. Round 5 critic: score `refs/round5/` against the locked references.
2. Latch-up: a three-quarter rig in the solid room, and a scripted run that beats it.
3. Enemy rigs part by part against their locked images (via void, hot carrier, SEU strike).
4. The lead decides: the B1 swap and `LOOK.floor`, B2 and B3 palettes for the plan and solid rooms, whether the pattern caches stay.
5. Anim owner: pooled records in `toShapes`. Descent owner: pooled buffers, hop 2 art.
6. Content: doors and a room graph, more rooms, elites, weapons, items, the hub.
7. A real GPU and a real phone run. Then phase 6: arcade machine, layout checks at 390, 320 and 1280, OpenSpec archive.

## Log
- Setup: folders, brief, video frames and transcript copied into `games/hairline/refs/video/`.
- Round 1: research, bible, rig spec, review fixes, F1 stand-in mockups. Recorder closed the round.
- Round 2: fal references locked. Engine workflow built core, render, light, phys, anim, tools, views. Descent zoom built and shown to the user.
- Round 3: lead audit (`docs/AUDIT.md`). Old workflow stopped at its review stage.
- Round 3: fix workflow done (docs, render and light, hero, phys, shell and descent, look). Integrator fixed the descent hero, carrier sizes and the font, checked E1 to E8 and L1 to L7, saved `refs/round3/`.
- Round 4: light, plan, side, solid and descent agents done. Integrator: the lighting module gets the new ramp rows after every `setPalette`, the lead-in has its own 84 ticks, B1 has two grey-violets (26), the beam of the side lamp is clear, a fall off the solid slab ends at the spawn point, `refs/round4/` saved. Details in `CHANGELOG.md`.
- Round 5: look passes, combat, UI and audio built by seven agents. Wiring agent: the slice plays end to end, `play.e2e` (59), ramp table 128 rows, `quiet.mjs` entry, `refs/round5/play_*` and `touch_*`. Details in `CHANGELOG.md`.
- Round 5 integrator: all tests run again (571 node checks, 13 browser scripts, quiet 35), 30 s of play per view with 8 draw calls a frame, views compared with round 4 (all better, nothing reverted), final pictures in `refs/round5/`, specs for HUD and sound, `tasks.md` section 13.
- Round 6: seven agents (play feel, enemy rigs, the three looks, descent, engine debt) and the wiring agent. The views draw the tells, sparks and chips; a bot beats Latch-up through the page (`play.e2e`, parts `tells` and `boss`). Descent gaps 1 to 5 of the round 5 critic are addressed. Open decision: the AUDIT A7 and A8 staging against the 40-tick panel rule of the descent. Open: the room's stack behind the boss rig, `receive` on the hero, the look ahead has no trigger, no OpenSpec documents for round 6. Details in `CHANGELOG.md` and in the "Round 6" sections of `engine/API.md`.
