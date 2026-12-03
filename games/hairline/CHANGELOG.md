# Changelog

One entry per change: agent, files, why, result.

- Setup: created folder layout, BRIEF.md, STATUS.md.
- research/deadcells-look.md: Dead Cells look and pipeline research, partial, with unverified items marked (agent: researcher)
research/deadcells-gameplay.md added by research agent: Dead Cells gameplay and feel notes with Hairline feel table
research/lighting-shadows.md added by research agent: 2D lighting and shadow comparison, recommended SDF-lit deferred design, frame budget, quality ladder, Dead Cells look recipe
- research agent (webgl): added research/webgl-pixel-rendering.md. WebGL2 pixel pipeline research with sources, shader sketches, SwiftShader test plan, text pipeline diagram.
research/physics-animation.md added by research agent: platformer physics and animation research with Celeste constants read from source, proposed numbers table
research agent: added research/hardscifi-scale.md (hard sci-fi scale facts, EUV, physics, transcript fact-check)
research/worldgen-structure.md added by research agent: roguelite/metroidvania structure research, room JSON schema, assembly algorithm, solvability validator, save format, pacing
2026-12-03T01:43:56Z | research agent | research/topdown-view.md | top down view research (camera, feel numbers, lighting changes, chip floor plan as level) | partial: search snippets only
research/view3d-and-transitions.md added by research agent: 3D pixel mode, transistor geometry numbers, view transitions, engine layering (core + 3 view modules)
docs/BIBLE.md added by game-bible agent: slice bible, scale, targets and art docs
docs/SCALE.md added by game-bible agent: slice bible, scale, targets and art docs
docs/DEADCELLS.md added by game-bible agent: slice bible, scale, targets and art docs
docs/ART_DIRECTION.md added by game-bible agent: slice bible, scale, targets and art docs
openspec/changes/hairline/proposal.md added by game-bible agent: OpenSpec change for Hairline
openspec/changes/hairline/design.md added by game-bible agent: OpenSpec change for Hairline
openspec/changes/hairline/tasks.md added by game-bible agent: OpenSpec change for Hairline
openspec/changes/hairline/specs/engine-rendering/spec.md added by game-bible agent: capability spec
openspec/changes/hairline/specs/engine-lighting/spec.md added by game-bible agent: capability spec
openspec/changes/hairline/specs/engine-physics/spec.md added by game-bible agent: capability spec
openspec/changes/hairline/specs/engine-animation/spec.md added by game-bible agent: capability spec
openspec/changes/hairline/specs/tools/spec.md added by game-bible agent: capability spec
openspec/changes/hairline/specs/gameplay-core/spec.md added by game-bible agent: capability spec
openspec/changes/hairline/specs/world-and-rooms/spec.md added by game-bible agent: capability spec
openspec/changes/hairline/specs/scale-abilities/spec.md added by game-bible agent: capability spec
openspec/changes/hairline/specs/hard-scifi-codex/spec.md added by game-bible agent: capability spec
- 2026-12-03 F2 regen agent: appended lines to refs/GENLOG.md and refs/locked/LOCKED.md (no new files; out of credits).
- docs/DECISIONS.md and docs/ART_DIRECTION.md edited (F3 fix); no new files.
games/hairline/tools/mockups.mjs added by F1 agent: script mockup reference
games/hairline/refs/locked/F1.jpg added by F1 agent: script mockup reference
games/hairline/refs/generated/mockups/hero-side-sheet.png added by F1 agent: script mockup reference
games/hairline/refs/generated/mockups/hero-topdown-3d.png added by F1 agent: script mockup reference
games/hairline/refs/generated/mockups/b1-side-room.png added by F1 agent: script mockup reference
games/hairline/refs/generated/mockups/b2-plan-room.png added by F1 agent: script mockup reference
games/hairline/refs/generated/mockups/b3-fin-canyon.png added by F1 agent: script mockup reference
games/hairline/refs/generated/mockups/enemies-and-boss.png added by F1 agent: script mockup reference
games/hairline/docs/RIG.md added by rig-spec agent: skeleton, part and clip spec with JSON for hero (side, top, 3D), E1 to E4 and the boss
games/hairline/STATUS.md, docs/DECISIONS.md, refs/locked/LOCKED.md edited by recorder (no new files)
- Round 2 (2026-12-03, recorded late in the audit; the round did not write its own entries). fal references made and locked in `refs/locked/` (anchor, topdown, topdown_mood, transistor3d, hero_sheet, four enemies, boss); `tools/fal_gen.py`, `tools/fal_edit.py` added. Engine workflow built `public/hairline/engine/` core, render, light, phys, anim, views, content and `public/hairline/index.html`; tools in `games/hairline/tools/` (viewer, compare, clips, rooms, level, hud, bot, serve.mjs); tests in `qa/hairline/`. Descent zoom built in `engine/descent/` and shown to the user. Result: 13 node suites and 6 browser checks pass in SwiftShader; critics scored style 5.5, perf 6, spec 5.5.
- Round 3 (2026-12-03) lead: `docs/AUDIT.md` added, `STATUS.md` updated. Why: the user asked for a full audit. Result: findings D, P, E, L and decisions A1 to A6.
- Round 3 (2026-12-03) docs truth-up agent. Why: AUDIT.md findings D2 to D6, P1 to P5 and decisions A1 to A6. No code changed. Files and results:
  - `docs/BRIEF.md`: items in order; item 12 says the art route is fal and Higgsfield has no credits; a line points to AUDIT.md; premise lines follow A1.
  - `docs/BIBLE.md`: FA lab premise through sections 2, 4, 7, 13, 14; section 6 hero rewritten to `hero_sheet.jpg` (20 x 34 px, visor panel, bent antenna, two arms, two legs); carriers 2.0 um, 100 nm, 10 nm; descent and print port gate in section 8; killer particle ratio is 70 um / 15 nm = about 4,700; codex entry on the alien claim names Corso 1997; new entries `c_fa_lab`, `c_fib`. The die is wire bonded, so the bump field is gold stud bumps.
  - `docs/SCALE.md`: new tier table and fit checks with arithmetic; licenses L9, L10, L11; section 7 lists what was verified by search and what stays [U]. nm per px did not change, so `qa/hairline/descent.test.mjs` still passes.
  - `docs/RIG.md`: section 4 hero rewritten to A2 and A3 (spec tables; the old JSON for the void hero removed; the built data is in `engine/anim/data/`); checks 2, 5, 8 updated, check 10 (dither) added.
  - `docs/ART_DIRECTION.md`: section 2 hero size and design; dither rule A4; two never-do rules.
  - `docs/DEADCELLS.md`: a note that px values are for the old hero and scale by about 1.4. `docs/DECISIONS.md`: audit decisions appended.
  - `refs/locked/LOCKED.md`: the ten fal images are the locked set; F1 text moved under "Superseded".
  - `openspec/changes/hairline/`: `tasks.md` ticked to what is built and tested, section 10 added for the audit fixes and A6; specs updated (hero size and parts, dither bands, descent as the shrink transition, print port gate, quality ladder input, FA lab setting, Corso 1997); `design.md` names a source or "none fit" for each technique and adds D19 to D21; `proposal.md` follows A1.
  - `docs/REVIEWS.md`: round 2 scores and the round 3 audit added.
  - Not done: the specs and RIG.md give "about" numbers for the retuned physics; the final values come from the physics retune. Open [U] items are in `SCALE.md` section 7.
- Round 3 (2026-12-03) fix agents, recorded by the integrator from their reports and from the code:
  - render and light: dither only in a step band (`setDither`), palette bloom bands (`setGlow`, mask `noglow`), outline rule (z step 0.25, material id), occluder map uploaded only on change, ramp cache. Files: `engine/render/*`, `engine/light/*`, `render.test`, `render.e2e`, `light.math.test`, `light.e2e`.
  - hero and anim: three hero rigs rebuilt to `hero_sheet.jpg` (20 x 34 side, 20 top, 24 x 41 3D); `anim/shapes.js` rewritten without per-frame regex or spread; three enemy rigs adjusted. Files: `engine/anim/*`, `engine/content/export-rigs.mjs`, `anim.test`, `anim.e2e`.
  - phys: every length and speed times 1.4 (collider 14 x 28, run 189, jump 259); `phys/fx.js` passes on `anim/fx.js`; `particles.reseed`. Files: `engine/phys/*`, `phys.test`.
  - shell: `frameEnd` work time, `__hl` only under `?test`, pause on context loss, `rng.reseed`, print ports and pattern caches, the descent as the tier change, `core/save.js`, page shell. Files: `engine/core/*`, `engine/views/game.js`, `common.js`, `transitions.js`, `descent/index.js`, `descent/hud.js`, `index.html`, `core.test`, `views.e2e`, `descent.game.e2e`.
  - look: `content/rooms.js` `LOOK` ramps and lights; `views/side.js`, `plan.js`, `solid.js` rewritten with static art built once; six checks added to `views.test`.
- Round 3 (2026-12-03) integrator. Why: cross-module breaks found while checking the audit findings. Files and results:
  - `engine/descent/scale.js` (descent owner): carrier sizes 1200, 60, 6 nm became 2000, 100, 10 nm (A2). The tier card said "CARRIER 60 nm".
  - `engine/descent/hero.js` (descent owner): rewritten. The descent drew the void 12 x 24 stand-in hero with pad feet. It now draws the real rigs: `hero_side` before the flash of the first hop, `hero_top` in the plan view, `hero_3d` in the solid view. The rig changes under the exposure flash.
  - `engine/descent/hops.js` (descent owner): `heroW` 20, 20, 24; `hopState` gives `heroView`.
  - `engine/descent/font.js` (descent owner): M, W and m are 5 px wide, N is 4 px wide, u has a flat foot. "VIEW" read as "VIEH" and "um" as "vm". `textWidth` adds up real glyph widths.
  - `engine/views/game.js` (shell owner): normal play no longer reads the frame back at boot (`frameHash` is test only).
  - `qa/hairline/descent.test.mjs`: new sizes; the hero check now finds rig parts by id (the old colour filter matched nothing in rig records); a font test. 20 tests.
  - `engine/API.md`: section "Round 3: shell and integration".
  - `refs/round3/`: `side_3x.png`, `plan_3x.png`, `solid_3x.png`, `descent_side_plan_k060.png`, `descent_side_plan_k129.png`, `hero_6x.png`.
  - Tests: 13 node suites, 215 checks. Browser in SwiftShader: render 24, light 44, anim 10, views 19, descent.game 10, tools 6, descent 5 frames. A live 30 s session with keys and one port descent had no page error.
  - Not done: A5 lead-in shot; look gaps L3, L5, L6 (see `STATUS.md`).
- Round 4 (2026-12-03) look and descent agents, recorded by the integrator from their reports and from the code. Each has its own section in `engine/API.md` ("Round 4: ...").
  - light (`engine/light/*`, `engine/render/index.js`, `light.math.test`, `light.e2e`, `render.e2e`): halos are two flat rings (seed pass and three spread passes in place of the blur); the dither band is at most 2 px; a soft shoulder above 1 and a cap at the top ramp step; a key light (`frame.key`) with hard two-colour shadows; a cone light (`kind: 'cone'`) with a stepped beam and a pool. Draw calls 9 to 8 on High. Frame cost in SwiftShader up 4 to 20 ms.
  - plan (`views/plan.js`, `anim/tq.js`, `anim/data/rig_hero_top.js`, `clips_hero.js`, `content/rooms.js`): the hero is a standing figure, 20 x 29 px, with one pose per facing; the room uses the key light, has no point light and no room SDF; mid copper frame with a lit lip.
  - side (`views/side.js`, `anim/data/rig_hero_side.js`, `content/rooms.js`, new `side.test`, `side.e2e`): hero details to the sheet (bezel, antenna pipe, cuffs, split legs, three tones); the lamp is one cone light; the stage has a top face; two copper back layers with parallax; every outlined level shape uses `#1a1220`.
  - solid (`views/solid.js`, `anim/data/rig_hero_3d.js`, `content/rooms.js`): taupe brass slab, `solidCamera()` keeps the stack and the hero in the frame, limbs clear of the torso, lamp strips 3 px in grooves, key light and one pool in place of point lights.
  - descent (`engine/descent/*`, `descent.test`, `descent.game.e2e`, new `descent.strip.mjs`): lead-in shot of the hair (A5), a layout box for every HUD text, no flash (window to the next tier, hero re-print from the feet up), flat stepped zoom field with detail by size, the ramp table is reset at the start and the end of a run.
- Round 4 (2026-12-03) integrator. Why: the cross-scope requests of the five reports, and breaks found while checking. Files and results:
  - `engine/render/index.js` (render owner): `setPalette` marks the ramp rows stale, so the lighting module gets the new rows also when the row count is the same. This was the cause of red HUD text after a descent. New check in `render.e2e` (it fails without the fix). `engine/descent/index.js`: the off-screen pad record and the `setLighting` call of the workaround are removed; `descent.test` now checks that no frame carries a pad record.
  - `engine/views/transitions.js` (shell owner): `DESCENT_TICKS.lead = 84`. The first side to plan descent is 264 ticks: 84 of lead-in, then the 180 tick hop. `descentPlan` returns `leadIn`. `descent.test` and `descent.game.e2e` updated to the new ticks (checkpoints k 30, 84, 90, 132, 169, 203, 263, 264).
  - `engine/descent/hero.js` (descent owner): the plan rig faces the camera (facing 2) in the descent.
  - `engine/core/config.js` (lead): B1 gets `#2b2536` and `#433c50`, 26 colours. `content/rooms.js`: `LOOK.floor` is `['#1a1220', '#2b2536', '#433c50', '#6e5f52']`. `core.test` checks 26 and the 24 to 26 rule. Tried and taken back: `#8e8466` as the slab top of the solid view (it hid the dim halo ring of the channels, and B1 had no room for it next to the two violets).
  - `content/rooms.js`, `views/common.js` (side owner's request): the top platform moved to tiles 10 to 15 and the side pattern cache to x 208, so the beam of the stage lamp is a clear shaft. `side.e2e` and `descent.game.e2e` use the new places.
  - `views/common.js` (shell owner): the cache plate has the `#1a1220` outline colour; in the solid view the port light is a pool ellipse (a cone light with no beam) and the port arrow has the depth of its pad. `views.e2e` counts `#5ff3ff` as a lamp colour of the channel strip: the strip was `#bff8ff` only because the old round port light reached it.
  - `views/solid.js` (solid owner): `FALL_LIMIT`. A hero that walks off the slab fell for ever (y 9,800 after 30 s of play). It now returns to the spawn point. New check in `views.test`.
  - `qa/hairline/views.e2e.mjs`, `descent.e2e.mjs`, `descent.game.e2e.mjs`: the default picture folder was a path of one work session; it is `os.tmpdir()/hairline-shots`. `descent.strip.mjs` prints game ticks (264 or 180).
  - Docs: `engine/API.md` "Round 4: integration" and stale lines in the round 4 sections; `docs/ART_DIRECTION.md` (top-down hero, B1 at 26); `docs/RIG.md` 4.4 marked void; `docs/SCALE.md` section 7 lists the drawn lead-in values as unverified; `openspec/changes/hairline/` design (sources of the round 4 techniques), `engine-lighting` and `engine-rendering` specs, `tasks.md` section 11; `STATUS.md`.
  - `refs/round4/`: `side_3x.png`, `plan_3x.png`, `solid_3x.png`, `hero_6x.png` (side, plan front, plan side, plan back, solid), six `descent_strip_*.png` made again, `descent_game_k030_lead_in.png`, `descent_game_k169_window.png`, `descent_game_k203_card.png` (the old `descent_game_k138_card.png` was removed: that tick is a different frame now).
  - Compared with `refs/round3/` and the locked references: side, plan and solid are each closer than round 3. Nothing was reverted.
  - Tests: 14 node suites, 250 checks. Browser in SwiftShader: render 26, light 96, views 21, side 12, anim 10, tools 6, descent.game 10, descent 5 frames, descent.strip 6. 30 s of stepped play in each view: no console error, 8 draw calls in every frame.
  - Not done: the brass for the solid slab; a `noshadow` shape that receives the key shadow and a longer key march (light); `CORE_GLOW`, outline holes in `hero_top` and `hero_3d`, a projection option in `toShapes` (anim); pooled buffers in the descent; smaller port and cache lights in the plan view (no pool showed in the frames, so they were left); `lighting.stats()` `cones` and `key` in the perf HUD; a critic round.
- Round 5 (2026-12-03) wiring agent. Why: connect the combat, UI and audio modules of round 5 to the page, act on the cross-scope requests of the seven reports, add the browser checks of the slice. Files and results:
  - `engine/views/game.js` (shell): the whole game on `/hairline/`: title, side room with three foes, print port P1, plan room with three foes, print port P2, solid room with one hot carrier and Latch-up, death band, lot report, new run, save v2. `?test` alone is the round 4 page; `?test&play` is the whole game with hooks. One `createGame` per room, the run is carried over. Pattern caches show when the room is cleared. Enter is a menu key. The ramp table is emptied when a room starts.
  - `engine/views/actors.js` (new): draws foes, shots, hazards, pickups and health bars from the game state with the rigs of `engine/anim`. Latch-up in the solid room is the stack of the room with light effects, not its rig.
  - `engine/views/side.js`, `plan.js`, `solid.js`: `setDriver`, `clip`, `flash`, `shakeX`, `shakeY`, `roomData`. `plan.js` exports `WALL_H`, `PLAN_TRACES`; `solid.js` exports `SOLID_WIRES`, `SOLID_LEADS`; `descent/target.js` reads them (descent owner's request: one source for the room and the descent target).
  - `engine/views/transitions.js`: the descent starts at the hero (`opts.start`), `nmPerPx()`.
  - `engine/core/input.js`: `setKeymap` (UI owner's request: the controls screen changes the keys).
  - `engine/render/palette.js`, `render/index.js`, `light/grade.js`, `light/index.js`: the ramp table has 128 rows (was 64). A room with three enemy types, the HUD and the flat actor colours passed 64. `renderer.rampCount()`. `render.test` and `light.math.test` assert 128 in place of 64 (a change of the contract, not a weaker check: the limit is still tested).
  - `engine/anim/data/rig_seu_strike.js`, `rig_latchup.js`: B1 variants. `rig_killer_particle.js`: larger, 11 spikes, pink underside, to `enemies_sheet.jpg`. `content/rigs/*.json` exported again.
  - `public/hairline/index.html`: `/arcade/quiet.js` first; the hint names J, U, I. `qa/arcade/quiet.mjs`: a `hairline` entry in `PAGES` (35 of 35 with `--only=hairline`).
  - `qa/hairline/play.e2e.mjs` (new, 59 checks): plain test page, a scripted run with a kill in each view, damage, death, report and restart, touch layouts at 390x844, 320x568 and 844x390, sound only after a key or a tap.
  - Docs: `engine/API.md` "Round 5: wiring" and the ownership tree; `AGENTS.md` Hairline line; `docs/SCALE.md` (drawn values of round 5); `openspec/changes/hairline/` design D21, `gameplay-core` spec, `tasks.md` sections 7 and 12; `STATUS.md`.
  - `refs/round5/`: `play_title.png`, `play_side.png`, `play_plan.png`, `play_solid.png`, `play_solid_boss.png`, `play_death.png`, `play_recap.png`, `touch_390x844.png`, `touch_320x568.png`, `touch_844x390.png` (next to the pictures of the seven agents).
  - Tests: 24 node suites, 571 checks. Browser in SwiftShader: play 59, audio 88, light 96, render 26, views 21, side 18, ui 16, anim 10, solid 10, descent.game 10, plan 9, tools 6, descent 5 frames, descent.strip 6. `quiet.mjs --only=hairline` 35.
  - Declined, with reasons: a palette swap in B1 (`#ffd36b` for an olive tan; `core.test` and view tests assert the colours and B1 stays at 26, the lead decides); a change of `LOOK.floor`; render and light requests (poly snap, glow mask, light tint, `keySteps`, a `noshadow` receiver) and anim requests (pooled `toShapes`) are for their owners; the boss difficulty for a novice bot.
  - Not done: Latch-up with its own rig in the solid room; a part by part check of the enemy rigs against the sheet; pooled rig records; doors, more rooms, weapons, items; the arcade machine; a real phone, GPU, pad or listener; a critic round.
- Round 5 (2026-12-03) integrator. Why: check the wired slice, compare it with round 4, save the final pictures, bring the tracking files up to date. No engine code and no test changed. Files and results:
  - Tests run again after the wiring: 24 node suites (571 checks); browser in SwiftShader play 59, audio 88, light 96, render 26, views 21, side 18, ui 16, anim 10, solid 10, descent.game 10, plan 9, tools 6, descent 5 frames, descent.strip 6. All pass.
  - `AGENTS.md`: the Hairline line gives the quiet check with `QUIET_URL=http://localhost:8765`. The script's default port is 8912, so the plain command failed to connect on the arcade server. With the URL: 35 of 35.
  - Play: 1800 ticks in each view, plain and with the bot, and 30 s of the normal page with keys. No console error, 8 draw calls in every frame, CPU build time 0.5 to 0.8 ms (median). Numbers in `docs/REVIEWS.md` "Round 5, integration check".
  - Compared with `refs/round4/` and the locked references: side, plan, solid and descent are each closer than round 4. Nothing was reverted.
  - `refs/round5/`: `side_3x.png`, `plan_3x.png`, `solid_3x.png` made again from the wired page (plain `?test`, High), `hero_6x.png` (side idle, side run, plan front, plan side, plan back, solid facing 0, 1 and 3), `enemies_6x.png` (killer particle, via void, hot carrier, SEU strike, killer particle in the plan room, hot carrier in the solid room; under them Latch-up idle and Latch-up with an arc), six `descent_strip_*.png` made again, `hud_side_3x.png`, `hud_plan_3x.png`, `hud_solid_3x.png`, `hud_*_1280.png` (the page in a 1280 x 720 window), `touch_390x844.png`, `touch_320x568.png`, `touch_844x390.png` (ratio 2, made again).
  - `openspec/changes/hairline/`: `specs/gameplay-core/spec.md` gets the HUD and Sound requirements and two slice scenarios; `tasks.md` section 13.
  - `docs/REVIEWS.md`: "Round 5, integration check". `STATUS.md` updated.
  - Not done: see `STATUS.md` "Round 5 gaps".
- Round 6 (2026-12-03) wiring agent. Why: the views did not draw the tells, the hit data or the new HUD requests of the seven round 6 agents. Details in `public/hairline/engine/API.md`, "Round 6: wiring".
  - `views/actors.js`: one routine draws `game.tells` in the side, plan and solid rooms (outline, fill that grows, white last ticks, live core; the Latch-up ring is a 3 px red band with a white core and dark edges). Sparks of 6 frames and 10 to 14 px on `hit`, `kill`, `hurt` and `parry`; chips on a kill; a flyer is in front of the hero in every view; pooled rig lists; the supply switch is a pedestal in the solid room.
  - `views/game.js`: `view.stun` and `view.hitDir`, the banner for the codex and the reward, `renderer.mark()`, `__hl.perf()`, `__hl.tells()`, a bot that is kept between calls.
  - `views/side.js`, `views/plan.js`: pooled hero lists; the side hero's antenna tip has `glowover`.
  - `qa/hairline/play.e2e.mjs`: parts `tells` and `boss` (108 checks in all). A bot at skill 0.9 beats Latch-up through the page and the lot report opens.
  - Shared tests brought to the round 6 rules: `audio.test.mjs` (hop 2 ends above the 5 nm stop), `views.test.mjs` and `views.e2e.mjs` (solid pool, slab ramps, cyan tint, gold cap, mask names).
  - Pictures: `refs/round6/wiring_*`.
  - Not done: `receive` on the hero, `tint` on room lights, the room's stack behind the boss rig, a trigger for the look ahead, a setting for the damage flash, OpenSpec documents for round 6.
