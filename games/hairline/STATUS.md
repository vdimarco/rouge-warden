# Hairline: global status

Read `docs/BRIEF.md` first. Update this file at the end of every round and after every compaction.

## Round
Round 6 (2026-12-03): the fight reads, and the game has its arcade machine. Seven agents worked the round 5 critic's list (play feel, enemy rigs, the three looks, descent, engine debt). The wiring agent joined them on the page and the arcade agent built the machine. The integrator ran every test, played each view for 30 s, compared each view with `refs/round5/` and the locked references, and saved the final pictures in `refs/round6/`. No part is worse than round 5, so nothing was restored from git. Still to run: the critic for round 6.
Read `docs/AUDIT.md` right after `docs/BRIEF.md`. The API notes are in `public/hairline/engine/API.md`; of the "Round 6: ..." sections the last one, "Round 6: wiring", wins. The check of this round is in `docs/REVIEWS.md` "Round 6, integration check". The numbers of the round are in the "Round 6" section below; the round 5 section is kept for comparison.

## Phases
- [x] Phase 1: research. Eight notes in `research/`. Some facts rest on search snippets and are tagged.
- [x] Phase 2: bible and locked references. 10 fal images locked in `refs/locked/` (anchor, topdown, topdown_mood, transistor3d, hero_sheet, 4 enemies, boss). `F1.jpg` is superseded. No animation clip videos exist (Higgsfield has no credits); clip timing comes from `docs/RIG.md`.
- [~] Phase 3: engine and tools. Built and tested: core, render, light, phys, anim, descent, views, tools. AUDIT E1 to E8 are fixed. Round 4 added the key light, the cone light, flat halos, the lead-in shot and the hero re-print.
- [~] Phase 4: vertical slice content. Round 5: `/hairline/` plays one run through three rooms (side, plan, solid) with 4 enemy types, Latch-up, the needle, the flask, HUD, menus, codex, touch, gamepad code, sound and save v2. Missing: the hub, more rooms, doors, elites, 3 weapons, 7 items, a boss rig in the room.
- [~] Phase 5: review loops. One critic round ran (style 5.5, perf 6, spec 5.5). Round 3 look pass, self-scored: side 6.5, plan 6.5, solid 6. The critic scored round 4: side 7.0, plan 6.0, solid 6.5, hero 6.5, descent 5.5. The critic scored round 5: side 7.5, plan 6.5, solid 7.0, hero 7.0, descent 6.5, enemies 5.0, play 4.5. No critic has scored round 6.
- [~] Phase 6: the arcade machine stands in every view (round 6: Corridor cabinet 22 of 50, dates, All Games, the Action row, a GAMES button on the page; pictures `refs/round6/arcade_*.png`). Open: the OpenSpec archive, the last `updated` date after the final commit.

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

## Round 6 (2026-12-03): the fight reads, the arcade machine
Details per agent are in the "Round 6: ..." sections of `engine/API.md` and in `CHANGELOG.md`.

### Tests (round 6, run by the integrator after the wiring and the arcade work, all pass)
- Node, 28 suites, 702 checks: anim 42, anim.pool 30, audio 35, core 21, descent 45, enemies 16, game.boss 37, game.bot 37, game.enemies 65, game.hero 36, game.hit 10, game.run 32, game.tells 33, input.mouse 15, light.edt 7, light.math 28, phys 37, plan 10, render 14, side 22, solid 17, tools.bot 9, tools.clips 7, tools.level 12, tools.mask 8, tools.room 9, ui 47, views 21.
- Browser in SwiftShader: play 108, light 131, audio 88, render 30, views 21, side 21, ui 17, solid 10, plan 10, anim 10, descent.game 10, tools 6, descent 5 frames, descent.strip 7 strips.
- `QUIET_URL=http://localhost:8765 node qa/arcade/quiet.mjs --only=hairline`: 35 of 35.
- `node qa/arcade/machines.mjs`: 1379 ok, 8 failed, exit 1. Every Hairline check passes. The 8 are not from this work: four are `/x/` (a page of another commit with no machine), three are the 800x600 marquees of light-years-home, ahead-of-the-light and frostwing, one is the last All Games tile at 360x740. They were left as they are.
- Two browser checks failed on the first run and were fixed at the cause by the integrator:
  - `views.e2e` (normal page at 390x844@3): the picture measured 960x1506, because the new GAMES button of the arcade machine is on the page above the picture. The test now hides the button for the measurement, as it does the hint, and asserts the button itself: shown, `data-switch`, at least 44 px, inside the window.
  - `render.e2e`: `cpuMs > 0` on one frame failed (the page clock has 0.1 ms steps and the small test frame can fit in one step; the engine agent had met the same with `endMs`). The check now holds on every frame of that block that `cpuMs` is `buildMs + endMs` and never under `endMs`, and that the clock moved over the 9 frames.

### Play check (integrator)
- 1800 ticks (30 s) in each view, twice: plain `?test` with scripted keys, and `?test&play&start=1&seed=3` with the bot at skill 0.9. A frame every 6 ticks. No console error, no page error. 8 draw calls in every one of the 300 frames of all six runs (round 5: 8).
- Median / p95 / max, in ms. `cpuMs` is begin to the end of `end()` as in round 5; `buildMs` (new) also holds the views' list building.

| Run | Draw calls | cpuMs round 5 | cpuMs round 6 | buildMs round 6 | Whole frame in SwiftShader, 3x, High, with the readback: round 5 median | round 6 median / p95 |
|---|---|---|---|---|---|---|
| Side, plain | 8 | 0.5 / 1.1 / 5.4 | 0.6 / 1.3 / 6.5 | 0.5 / 1.3 / 6.4 | 116 | 55 / 74 |
| Side, play | 8 | 0.6 / 1.0 / 2.8 | 0.6 / 1.3 / 8.1 | 0.6 / 1.3 / 8.1 | 116 | 54 / 68 |
| Plan, plain | 8 | 0.5 / 0.9 / 3.3 | 0.4 / 0.8 / 4.6 | 0.3 / 0.6 / 4.5 | 90 | 54 / 66 |
| Plan, play | 8 | 0.5 / 1.1 / 9.9 | 0.5 / 1.0 / 4.2 | 0.4 / 1.0 / 4.1 | 92 | 55 / 68 |
| Solid, plain | 8 | 0.7 / 1.3 / 4.8 | 0.7 / 1.3 / 4.6 | 0.4 / 0.9 / 4.2 | 322 | 103 / 120 |
| Solid, play | 8 | 0.8 / 1.5 / 6.7 | 0.8 / 1.4 / 5.0 | 0.8 / 1.4 / 4.5 | 325 | 105 / 129 |

- The whole-frame numbers are software numbers from one run on a shared machine, and round 5 was measured in another session. Read them as "not slower", not as a measured gain of two to three times. The sim is 0.03 to 0.08 ms a tick (median).
- The bot after 30 s: side 3 kills, Integrity 88; plan 3 kills, Integrity 85; solid 1 kill, Integrity 100, Latch-up at 549 of 900 (round 5: 3, 3, 1 and 324 of 900 with Integrity 53; the boss was retuned and the bot now waits for tells). The ramp table used at most 88 (side), 56 (plan) and 71 (solid) of 128 rows in play.
- The normal page, 1280 x 720, 30 s with real keys and two mouse clicks: no error, no `__hl`, the GAMES button is on the page. 536 animation frames in 30.3 s: about 57 ms a frame, 17.7 a second (round 5: 117 ms, 9 a second). Software numbers.

### Against round 5 (pictures in `refs/round6/`; nothing was restored from git)
| Part | Verdict | What changed, what is still off |
|---|---|---|
| Side | better, kept | One teal column behind the stage (no discs), one cone of 3 steps that ends on the stage, a wide drum with three rings as the brightest thing, plus-shaped motes, piles of orbs, a darker left tower. The drum is still narrower than in `anchor.jpg` and the back wall is cooler than the green of the picture. |
| Plan | better, kept | A calm floor with one lit zone a step lighter, shadows with 1 px diagonals, lighter wedges drawn after the shadows, one small warm disc with the hero's dark shadow on it, a frame with wide tiles and fewer lamps, clear of the HUD. The lit zone is still an octagon with visible steps at its corners. |
| Solid | better, kept | Hero about 36 px tall with a body and two legs, a back panel, a navy slab side with seams and rivets, a gold stack with a thick teal sheet, a stepped backdrop with dithered edges, the pool only in front of the stack. Streaks still cross the deck (two bands). The room's stack stands right behind the Latch-up rig. |
| Hero | better, kept | Side: attack arcs, hurt and stun poses. Plan: arms clear of the body, 3 px legs. Solid: see above. The plan hero seen from behind is still a box with an antenna. |
| Enemies | better, kept | Killer particle 19 px with 8 spikes, hot carrier a round head with a straight tail, SEU strike a white ring with rays, via void with tendrils, Latch-up a four-layer tower on three legs with a core window and arcs. The SEU strike is pink and violet (the colour question is still open). |
| Descent | better, kept | Grain tiling with boundaries, darker wire field with lit edges, the plan to solid hop zooms into the port ring, one dim rail, panels only on the first and last 40 ticks, a look ahead into the lattice. The look ahead has no trigger in the game. |
| Play | new in this round | One tell language in all three rooms, sparks and chips, enemy flash, the attack token, a gain meter and status icons on the HUD, the codex notice in the HUD row. A bot beats Latch-up through the page. |

### Round 6 gaps
1. The hero is not darkened in a shadow (`receive` is built and tested in `light/`, no view uses it on the hero).
2. The room's stack stands behind the Latch-up rig in the solid room. The enemy-rigs agent asked to remove or lower it; the solid look agent keeps it; the solid tests assert it; the game uses it as a wall. The lead decides.
3. The look ahead into the lattice has no trigger in the game. The descent draws its own copy of the round 6 plan and solid room details (floor, lit zone and pool follow `views/plan.js`; tiles, lamps and dither bands were not checked).
4. `play.e2e` `tells` does not see every kind in every room: the killer particle's dash only in the plan room, the boss volley only when its line is 24 px or longer (not in the seed 3 run), the side-view floor `wave` never. The boss win is one seed (3) at skill 0.9, started in the solid room with full Integrity. No single scripted run goes through all three rooms and wins.
5. In the plan room a flyer drawn in front of the hero can cover the hero's face (`play_plan_tell_3x.png`). In the solid room the ring band looks heavier at the left and right ends of the ellipse.
6. Not acted on (requests between agents): a "damage flash off" setting, a darker shared outline for the side hero, a pooled path for the hero rig in `anim/`, `resolveCircle(..., out)` in `game/hit.js`, `buildMs` in the tools perf HUD, the needle arc for the solid hero, a 1 px key stride on Low, a dither edge primitive, the cone side-edge pixel, the stale `side.test` line 298, the HUD panel rectangle for the plan lamp test. `tint` is used on the spark light only.
7. Arcade: the Hairline `updated` date in `public/arcade/game-dates.json` and the Corridor's `DATES` is `2026-12-03T15:03:18+00:00`, the last commit that touched `public/hairline/`. `public/hairline/index.html` has an edit that is not committed, so the date moves once more: write it again from `git log -1 --format=%cI -- public/hairline` after the final commit. The GAMES button does not pause a run. The page does not load `/arcade/analytics.js`. The Corridor cabinet was not seen to open the game by a key press (its route is checked by `machines.mjs`). The New and Updated orders were not opened in a browser.
8. `machines.mjs` failures that are not Hairline's are listed under Tests above and were left as they are.
9. Open decision for the lead: the AUDIT A7 and A8 staging (a first descent of 9 to 12 s, no shrink at the start of a run) against the 40-tick panel rule and the 264-tick play of the descent. Tasks 14.2 to 14.10 are open.
10. Content is as in round 5: one room per view, no doors, one weapon, no items, no hub.
11. No critic round for round 6. `openspec validate` has not run (no CLI) and the change is not archived.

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
Round 6: as below; in addition the Corridor cabinet opening the game by key, and the New and Updated orders in a browser.
A real GPU, a real phone (touch ran in Chromium's emulation only), frame time on an iGPU, a real gamepad, the sound by ear (levels and clipping were measured only), motion sensors. All browser checks ran in SwiftShader. The phone layouts at 390 x 844, 320 x 568 and 844 x 390 were checked by `play.e2e`, `ui.e2e` and by eye on the pictures; 1280 x 720 by eye on `hud_*_1280.png`. `openspec validate` has not run (no CLI), and the change is not archived.

## Next actions
1. Round 6 critic: score `refs/round6/` against the locked references, with the fight frames (`play_*_tell_3x.png`, `wiring_*`, `boss_*`).
2. The lead decides: the stack behind Latch-up, A7 and A8 against the descent timing, the SEU colour, B2 and B3 palettes, whether the pattern caches stay.
3. Wire `receive` on the hero; give the look ahead a trigger; one scripted run through three rooms that wins.
4. After the final commit: write the Hairline `updated` date again in `game-dates.json` and the Corridor's `DATES`.
5. Content: weapons, items, the hub. Time the side area with a person (A8 target 2 to 3 minutes).
6. A real GPU and a real phone run. Then the OpenSpec archive and the PR with the pictures at 390, 320 and 1280.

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
- Round 6 integrator: all tests run again (702 node checks, 14 browser scripts, quiet 35, machines), two browser checks fixed at the cause (`views.e2e` and the GAMES button, `render.e2e` and the coarse clock), 30 s of play per view with 8 draw calls a frame, every part compared with round 5 (all better, nothing restored), final pictures in `refs/round6/`, specs for tells, the attack token, the boss win and the arcade machine, `tasks.md` section 15.
- Fix (user report, "transistor level controls are very hard to move"): in the solid room the keys moved the hero along the floor axes, which the screen shows turned 45 degrees. A player's keys and the touch stick now follow the screen there (`game/hero.js` keyAxes, `input.turn`); the bot still steers in floor axes. The solid demo view has a yaw of -45 degrees for the same result. `hero3dFacing` settles diagonal moves: keep the facing, else face the camera, else turn one step. The facing checks in `solid.test`, `views.test` and `solid.e2e` use the new moves.
- Dive B2 in the game (user: "go on dive B"): the first side to plan descent is draft B2, about 10 s with its own sound; the same port again plays the 3 s cut BR; both skip after 0.5 s. The other hops keep the old zoom. The hair lead-in is no longer played (B2 starts at the port and pulls back to the hair). `views/transitions.js` DIVE, `audio/engine.js` dive, `refs/dive-drafts/NOTES.md` section B2. Checks changed: `descent.test`, `audio.test`, `descent.game.e2e` sections 3 and 5.
- Shake and deadzone (user: "yes do the shake and deadzone fixes"): the trauma shake runs on smooth seeded noise (12 cells a second); one hit adds at most 0.6 (kill was 0.8), and the top offset is 6 px (was 4) so a kill still peaks near 2 px. The side camera has a deadzone a quarter of the screen wide; the look-ahead (64 px) grows only while the hero pushes past its edge. The plan room does not scroll and the solid room already frames the hero, so neither changed. Checks: `anim.test` (smooth steps, 6 px top), `phys.test` (TRAUMA), `views.test` (deadzone).
- A8, the earned shrink (user: "yes start A8"): the side area is three rooms (SCRIBE LINE, TEST KEYS, BOND PAD) joined by back-wall hatches. A new run owns no print key. Ports are locked and show a look down into the next scale. The particle cluster (a killer particle with 8 times the health) guards BOND PAD, sheds two particles at half health and drops PRINT KEY P1; taking it starts the B2 dive. The plan room's upset cluster drops P2 the same way. Bot time for the side area: 33 to 45 s of fighting. Checks: `area.test` (new), `descent.test` (keys), `play.e2e` part `run` (the whole A8 path).
- A8 art (user: "give side_a and side_b their own art"): SCRIBE LINE has a scribe gantry, a wafer feed rail and scribe lanes on the wall. TEST KEYS has test racks, probe arms and a grid of test pads. BOND PAD is unchanged. Checks: `area.test` (6 checks), side, render, light, views, `play.e2e` part run, quiet. Pictures: `refs/round7/a8_art_*`.
- Round 8 art (user: "they're all kinda bad", then chose to redo all three rooms): the side view moved toward anchor.jpg. The wall is a teal glow, the far columns are round copper in shade, and each room has a lamp over its own centre piece (BOND PAD the stage drum, SCRIBE LINE a wafer chuck under a scribe head, TEST KEYS a probe station). Checks: all node suites; side, render, light, views, ui, play, anim, tools, descent, descent.game, quiet. audio.e2e fails about half the time on the effect loudness spread (14.2 to 14.7 dB against 14), on the audio demo page, with or without this change. Pictures: `refs/round8/`.
- Round 9 art (user: "make it more inspired by cavestort"): the tile look. The back wall is a grid of 32 px hand-shaded panels (light top-left edge, dark bottom-right seam, bolts and vents), lit in whole panels under the lamp, with no dither. The deck, pillars and platforms show their 16 px tile seams. Only the traits of Cave Story are taken, none of its art. Checks: all node suites; side, render, light, views, ui, anim, descent.game, play, quiet. Pictures: `refs/round9/`.
- Round 10 art (user: "cave story"): closed rooms of tiles. A ceiling of 16 px tiles closes the top of each side room (rows 0 and 1 are solid), solid tile ground replaces the void and pipes under the deck, and the platforms are 12 px rows of blocks. Checks: all node suites; side, render, light, views, ui, anim, descent, descent.game, plan, solid, tools, play, quiet. 1397 shapes a frame. Pictures: `refs/round10/`.
- Round 10 combat (user: "its too hard, combat is weird"): a left click swings toward the cursor (up when it is well above the hero), and a click shorter than a frame now counts. Enemy damage is about 30 percent lower, the hero has 40 i-frames after a hit (was 30), a lodged particle slows less and for less time, the side swing reaches higher, the guardian has 5 times health (was 8), and TEST KEYS has four foes. The boss numbers stay. A novice bot now takes about 80 Integrity over the three side rooms (it took about 180). A person still has to play it.
- Round 10 parry (user: "parry feels off"): the window is 16 ticks (was 12), a miss recovers in 6 (was 10), a parry does at least 14 to the foe, the hero turns to the blow, and the next swing within 45 ticks is a riposte for double damage (a cyan glint shows it).
- Round 10 play feel (user: "no i meant feeling wise the way it plays"): damage numbers over each hit, foes may drop repair hearts (10 Integrity, none in the boss fight), the hero blinks while it cannot be hurt, and a hit is a short hop back (D29).
- Round 11 (user: "do all"): a bolt on X, O, the middle mouse button or RT (5 damage, 3 in the air); momentum and a floatier jump of the same height; the first room has five simple foes that bob, drift and hop; a foe killed in a tick no longer hurts in that tick (D30). A person still has to try the new movement.
- Round 11 doors (user: "I should be able to press up or e to enter a door"): up on the floor or E enters a hatch or port in the side view, anywhere in its frame; the prompt reads E/UP (D31).
- Round 14 plan zone (user: "build the viewfinder plan zone next"): the Keep Lens on the plan floor keeps the wiring under a frame ahead of the hero and lays it down somewhere else (Q, R, pad LT, touch LENS). Port P2 needs power: the only wire that turns lies in a sealed bay, seen but shut, so the player keeps it over the wall and lays it on the gap at the end of the bus (D34). A person still has to play it through.
- Round 16 (user: "I don't see the machine", then "all"; "How do I lay wire? It's not clear"; "I should also be able to use the mouse on the esc menu"): every menu answers the mouse (hover, click, wheel, right click back; a menu click never swings), the Keep Lens teaches itself (a relic card with the bound key, KEEP and LAY by the frame, the kept view on the HUD, the P2 contact and the open bus ends drawn, plain lay results, hold the key to put the wiring back, a codex guide), and a goal arrow with an edge arrow points at what to do next; the Tender, items, the core and the socket stand out (D36). A person still has to play the plan zone with the new hints.
- Round 15 solid zone (user: "build the superliminal solid zone next"): the stack of the solid room sleeps until its core fits. The hero lifts a small loose core (Q, R, pad LT, touch LIFT); held, it keeps its size in the hero's sight and lies against the stack along the hero's facing, so it grows as the hero walks back. Let go on the socket at 24 to 32 px, it wakes the stack and Latch-up comes out (D35). While it sleeps the stack is dark: unlit glass and pad windows, dull plates, no pool of light; it lights up when the core fits. P2 now lands on the Gate Deck first (round 15 c): a big core must be carried in close to the gate to shrink it to the slot; the gate sinks and a hatch past it goes down to the Stack Deck. Review fixes: the gate opens without a new game, the held core never cuts into a wall, a dead hero cannot lift or take a hatch, the fence sorts with the hero (thin panel seams), and the descent draws the right deck. A person still has to play it through.
- Round 13 turn view (user: "in each zone you can shift different views, different angles ... like in Fez"; "viewfinder", "superliminal"): the Parallax Hall between the Test Keys and the Bond Pad is a block seen from the front or the right; Q or R (pad LT, touch TURN) turns it; the capacitor now gives the Parallax Prism (the second view); a climb that needs both views reaches the Arc Lens and the high hatch to the guardian (D33). The plan zone (keep a view) and the solid zone (size by distance) are planned. A person still has to play it through.
- Round 12 quests (user: "add more story line ... gain some abilities and items ... like a metroidvania, or castlevania"): the Tender gives three quests in level 1; the Gecko Pads (wall cling and kick) open a shaft in the Test Keys; the capacitor buys the Arc Lens (bolt x2); the guardian gives Core Plating (+25 Integrity); kills give XP and levels; a HUD row shows the level and the quest; the progress stays through a death (D32). A person still has to play it through.
