# Hollow Crown: global status

An original pixel-style lane battle (MOBA) for the browser. WebGL2, no external libraries.
Working id: `hollow-crown`. Game route: `/hollow-crown/`. Source and tracking: `games/hollow-crown/`.

## Rules for every agent
- Read this file and `log/HISTORY.md` before you start. Append to both when you finish.
- The game is original. No names, heroes, items, maps or art from any existing game.
- The user's two references (a concept video and `PIXELGAME.jpg`) were not attached to the session. Locked references in `refs/LOCKED.md` stand in for them.
- Everything is drawn as pixels by the engine (low-res render, lit, outlined). No fixed sprite sheets.
- Revert a change that makes the game worse. Record the revert in the history.

## Phases
| Phase | State |
| --- | --- |
| 1 Research | done (2026-12-06) |
| 2 Bible, locked references, architecture and build plan | done (2026-12-06) |
| 3 Engine (round R0, packages E1 to E9 and EI) | done 2026-12-06 (workflow wf_4474b43c-fb1: build, critics, 2 fix rounds). Critic scores R0b: code 6, motion 5, perf 5, style see log/critic/R0b-CR-style.md. Carried open: perf.e2e median 36 to 39 ms against 33 ms in SwiftShader, composite share 30.6% (target 9.6%) |
| 4 Game build rounds | R1 starting 2026-12-06 |
| 5 Arcade machine, QA, PR | not started |

## Design
- Architecture (contract for builders): `design/ARCHITECTURE.md` (2026-12-06). Build plan with work packages, owned files, done-when checks and critic metrics: `design/BUILD_PLAN.md`. OpenSpec change: `openspec/changes/add-hollow-crown/` (CLI not installed; structure not validated).
- Design bible: `design/BIBLE.md` (2026-12-06). Numbers there win over research working numbers.
- Locked style: `refs/LOCKED.md` and `refs/locked/style/` (2026-12-06). Direction A (warm dusk) is the master look, with B's light pools and C's Day colors. Anchor: `refs/locked/style/A-01-battlefield.webp`.

- Place and lighting references: `refs/places/` (3 lanes, river, bridge, Ford, 4 jungles, boss lair, 2 bases, 3 secret paths, 4 moods of the A-01 shot, special lights), notes in `refs/places/NOTES.md` (2026-12-06). Locked set: `refs/locked/places/` (18 files, LOCKED.md section "places"); Wellstone Ford, Moth Run and Reed Tunnel not locked.
- Unit references: `refs/units/` (creeps, camp monsters, Cindermaw, Mirefin; sheets and game scale), notes in `refs/units/NOTES.md` (2026-12-06).
- Locked structures: `refs/locked/structures/` (12 files), list and failures in `refs/LOCKED.md` section "structures" (2026-12-06).
- UI and FX references: `refs/ui-fx/` (HUD, title, hero select, victory, 8 spell flipbook strips), notes in `refs/ui-fx/NOTES.md` (2026-12-06).
- Locked UI and FX: `refs/locked/ui-fx/` (10 files: title, 8 FX strips, contact sheet), list and failures in `refs/LOCKED.md` section "ui-fx" (2026-12-06). HUD, hero select and both victory screens are not locked (layout only).
- Unit pose tables: `design/anim/units.json` (format in `design/anim/README.md`, generator `tools/anim/units_poses.py`). Provisional, authored not measured; 5 units, 24 clips (2026-12-06).
- Hero pose tables heroes-2: `design/anim/heroes-2.json` (Mirrow, Gorrum, Wren; 43 clips; generator `tools/anim/heroes_2_poses.py`, preview `tools/anim/stick_sheet.py`). Provisional: measured on still pose sheets and turnarounds, no motion clips (2026-12-06).

- Hero pose tables (heroes-1): `design/anim/heroes-1.json`, 41 clips for Brannoc, Sela, Oriel; provisional (no motion clips), format in `design/anim/README.md` (2026-12-06).

## Engine packages (round R0)
- E1 core and GL: done 2026-12-06, fix round R0b done 2026-12-06. `engine/core/*` and `engine/gl/*` built. R0b: the loop caps at 4 steps per frame at every speed (CR-code 12 fixed). `node qa/hollow-crown/core.test.mjs` 28/28, `node qa/hollow-crown/gl.e2e.mjs` 10/10 (SwiftShader).
- E2 renderer: fix round R0b done 2026-12-06. Light pools: lane-dusk is 49.9% amber and Veilwood 50.8% teal. Foam is only on the banks and stays at night. Unit interiors have no ink, and speckle is 1.4 to 2.6%. The lone-pixel cleanup is its own copy pass. The halo uses a half-res mask (glow 5.0%). The LUT for 13 places builds in 219 ms (was 3505 ms). The world UI does 0 garbage collections and allocates 0 KB a frame. `render.test.mjs` 21/21, `render.e2e.mjs` 15/15, `shimmer.e2e.mjs` 5/5. Not met: `perf.e2e.mjs` passed at 31.7 to 33.0 ms earlier in the round, but now fails at 36 to 44 ms on the slower machine; in the same run the R0a renderer took 42 ms. The composite is 30.6% of the summed passes at High (target 9.6%).
- E3 lighting and shadows: done 2026-12-06, fix rounds R0a and R0b done 2026-12-06. R0b: floor and sphere tile lists, summed pools capped at 3 rings on floors, mood grade, even haze, 16-bit shadow, fog timer. `light.test.mjs` 11/11, `light.e2e.mjs` 11/11. Fixed: CR-style 10, 12, CR-perf 7. Partly fixed: CR-style 2 (night/dusk ratio 0.92), 7 (rays 48 to 71%), 8 (bridge 8 shades), CR-perf 5 (light share 20.1%, target 19.3%).
- E4 mesh, recipes and model tools: fix round R0b done 2026-12-06. CR-style 17 fixed: Brannoc back signature 0.090 -> 0.019 (leather `#6a4a30` -> `#764634`, so the lit kiln snaps to terracotta `#5a2e22`); all four views now pass (0.023/0.007/0.013/0.019), IoU 0.805/0.852/0.809/0.845, 22 px. Watch shaft: darker red odd bricks and flat facets, orange patch colors 20.5% -> 13.4%, palette fit 97.5% (was 96.5%), IoU 0.873. `mesh.test.mjs` 22/22, `model-tool.e2e.mjs` all pass (rebuild 96 ms), compare exit 0, palettes 48 per place.
- E6 navigation and level: done 2026-12-06, fix round R0a done 2026-12-06. `engine/nav/*` and `engine/level/*` built. Flow refresh default is 2000 units a call and every repair phase counts, so one call is at most 1.4 ms (was 18.7 to 27 ms); new `refreshAll` for the 6 fields. A* default 3000 expansions and a warm-up at load: step mean about 1 ms (was 1.8 to 2.1), first step at most 2.4 ms (was 19 to 20). `nav.test.mjs` 14/14 (10 runs), `level.test.mjs` 8/8. Cost: a 200-request burst drains in twice the ticks; lane creeps should use flow fields.
- E5 animation: R0b fix round done 2026-12-06. Fixed: R0b-5 (0.00 px chest move between steps at 30, 60 and 144 fps), R0b-6 (attack skate 0.00 px with planting; 108 clips at most 1 px except a dash and a death clip), R0b-9 (Mirrow lean within 0.3 deg) and R0b-10 (keys re-timed, plus a key-spacing lint). Partly fixed: R0b-11 (the release eases over 2 steps; heroes-1 grips and Wren's left hand are open), and CR-perf 8 and CR-code 8 (130 animators allocate 26 KB a frame, down from about 90 KB; the target is 1 KB). R0b-14 waits on the lead. `anim.test.mjs` 37/37, `anim-tool.e2e.mjs` 6/6, and sync and check_anim are OK.
- E8 audio engine: done 2026-12-06. `engine/audio/*` built (synth bake, buses and voices, music sequencer, ambience); `node qa/hollow-crown/audio.test.mjs` 8/8, `node qa/hollow-crown/audio.e2e.mjs` 7/7 (bake of 20 patches 32 to 51 ms). Listening not checked (needs a person).
- E9 input and UI: fix round R0b done 2026-12-06 (CR-code 4: engine/input loads 9 modules, was 48, no renderer; CR-code 13: the UI batch and icon atlas rebuild themselves on a new context generation, ui.e2e 9/9 with a lose and restore check). R0a: Frames match the title.webp panel: navy fill 0.024 from the reference (was 0.095), 2 px tan border 0.051 (was 0.082), corner rivets, faction strip only as an option. New `ui.menu` with an arrow cursor. Title font stems are 3 px (stem/cap 0.27) and it has a bevel outline. UI colors come from the palette, so the title has 36 colors with 0 outside the palette (was 42 and 7). The 4 bar colors are listed in `UI_RESERVED`. The icon atlas has a node test. `input.test.mjs` 16/16, `ui.e2e.mjs` 8/8. EI must still switch the live title to `ui.menu` and `bevel`. The sigil is G5's. No real phone, gamepad or GPU tried.
- E7 simulation and AI runtime: fix round R0b done 2026-12-06. CR-code 6 fixed for the metric: ticks 300 to 900 of the critic's fight allocate 210 to 235 B a tick (was 762; limit 256). After 1,500 ticks 0 B (was 153). The rest is 5 heap numbers a hit before V8 optimizes `resolveDamage`. CR-code 10 fixed: `ctx.statuses`, and `createReplay(seed, log)` with `record` and `play`. CR-code 11: the E7 part is fixed (tests for getBase, abilityAt, rankAt, visionDiscs and seenCell; EV_NAMES removed). Hash 8cbeb4d0 unchanged, no tick-time change. `sim.test.mjs` 27/27, `ability.test.mjs` 8/8, `ai.test.mjs` 9/9. New: `recompute` caches `atkTicks`, `windTicks`, `armorMul` and `hitMods`, so final stats must change through `recompute`. Requests to the lead: ARCHITECTURE 2.8 replay names and `MAX_E`.

- EI engine integrator: fix round R0b done 2026-12-06. Units turn at 720 deg/s, face their target (55/55 within 30 deg) and hit at 0.35 x the interval (51/51 within one tick). Springs, chains and look are a 4.5 deg zero-mean layer posed only on step frames. Chains start at rest (settle 0.00 s). Pines read (0% of prop pixels equal the ground), the Crown ring holds 5.2% of the frame, the title is one `ui.menu`, heroes are 14 to 23 px, lamp heads are dark by day, and the fog survives a context restore. `boot.e2e.mjs` 11/11, `layout.e2e.mjs` 13/13, `perf.e2e.mjs` 8/9: worst median of 3 runs 39.0 ms on a loaded machine (budget 33, baseline 32.9). Partly fixed: ring at night, river bands, keyed joints at clip starts (E5), allocations (scene.js 9.8 -> 3.4 KB a frame). Not fixed: perf median, night unit contrast. GPU budgets and real devices not checked.

## Open issues
- 2026-12-06 animator (heroes-2): pose tables provisional (no clips). After the heroes-2 motion clips exist, set each key's `frame` (start at `plannedFrame`) and correct angles in `tools/anim/heroes_2_poses.py`. Note: heroes-1.json uses a bind rest pose; units.json and heroes-2.json use the sheet pose as rest. The engine loader must handle both or one file must be converted.
- fal balance exhausted (2026-12-06, places critic): all fal calls fail with "Exhausted balance" until the account is topped up.
- Motion references heroes-2 (2026-12-06): blocked by the same fal balance. Pipeline ready in `tools/motion/` (run.mjs, process.py, base.py, heroes-2.json); one command makes all 15 clips, sheets and webm once fal works. See `refs/motion/heroes-2/NOTES.md`.
- 2026-12-06 motion reference maker (heroes-1): motion refs blocked by the same fal 403; Higgsfield has 0.32 credits. Rerun the heroes-1 motion task after a top-up.
- 2026-12-06 motion reference maker (units): blocked by the same fal 403. Pipeline ready: after a top-up run `python3 -I tools/motion/units.py single`, then `video`, then `cut` (base crops already made).
- 2026-12-06 animator (units): pose tables are provisional (no clips to measure). After the units motion clips are made, fill each key's `frame` and correct angles in `tools/anim/units_poses.py`.

## Open risks (lead engineer, 2026-12-06)
Full list in `design/BUILD_PLAN.md` "Open risks". Short form:
1. No motion clips (fal balance exhausted): all pose tables are authored, not measured. Re-key when credits return.
2. Unlocked references (Sela, Oriel, Wren sheets; Kilnguard, Sporecaster, Cindermaw sheets; Veilwood towers, Gate, Bloomstone; HUD, hero select, victory; Wellstone Ford, Moth Run, Reed Tunnel): judged by BIBLE text and rules, not IoU.
3. SwiftShader may miss 30 fps in a full fight at 640x360 even on Low; `?test` tick stepping is the fallback for checks.
4. 48-color limit vs shared ramps + faction keys + place palette: the palette tool merges; the style critic must accept the merges.
5. Image models drew soft halos and ring pools; engine light rules win over pictures.
6. Display scale: heroes drawn 2.4 tiles tall on a 1-tile body; watch crowd readability.
7. Pose tables use two rest modes (`heroes-1` bind, others sheet); the loader must handle both.
8. No real GPU or phone in CI: 60 fps laptop and phone targets need a person.
9. Scope: cut order if late is weather variety, ambient life species, secret path art, 3v3.
10. OpenSpec CLI not installed: change written as Markdown, not validated.
