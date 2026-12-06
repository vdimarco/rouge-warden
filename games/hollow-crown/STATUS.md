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
| 3 Engine (round R0, packages E1 to E9 and EI) | in progress (workflow wf_4474b43c-fb1: build, critics, 2 fix rounds) |
| 4 Game build rounds | not started |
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
- E1 core and GL: done 2026-12-06. `engine/core/*` and `engine/gl/*` built; `node qa/hollow-crown/core.test.mjs` 27/27, `node qa/hollow-crown/gl.e2e.mjs` 10/10 (SwiftShader).
- E2 renderer: fix round R0a done 2026-12-06. The palette picks on material ramps, so ground hue jumps fell from 9.7-16.9% to 2.3-3.6%. Rims are off terrain (0 px on ground), halo grey is 0 to 0.5%, unit speckle is 4.2 to 7.0% (was 17.6 to 31.4%; target 3%), the world UI allocates 0 per frame, the UI pass is timed and stats.lights is filled. `render.test.mjs` 19/19, `render.e2e.mjs` 8/8, `shimmer.e2e.mjs` 5/5 (lane-dusk added; 0 renderer-only changes). Not fixed: the composite takes 31 to 33% of the summed passes in SwiftShader (target 10.4%). Real GPU timers were not measured.
- E3 lighting and shadows: done 2026-12-06, fix round R0a done 2026-12-06. Pools quantized once per tile with a floor reach, walls pick a ramp band, packed tile lists, `stressLights` hook, JPEG mood shots. `light.test.mjs` 11/11, `light.e2e.mjs` 10/10 (lane-dusk rays with 3 or 4 shades: 50% dusk, 53% night, median 4). Partly fixed: shades on lit floors, light pass share (Low +0.5 ms, still over budget). GPU budgets not measured.
- E4 mesh, recipes and model tools: fix round R0a done 2026-12-06. Paint per polygon, lathe rows and columns for bands and patterns, and smooth normals on curved parts, so no proof polygon has two colors (was 3.7 to 5.9%). Brannoc proof: 22 px (was 39), IoU 0.805/0.852/0.809/0.845 (all pass), signature 0.023/0.008/0.014/0.090 (back still over 0.08). Pine signature 0.060 (was 0.180). engine/mesh loads 0 GPU modules (was 15). `mesh.test.mjs` 22/22, `model-tool.e2e.mjs` 18/18 (rebuild 94 ms), compare exit 0, palettes 48 per place. Watch fit 98.5 -> 96.5% from smoothing (pass 90%).
- E6 navigation and level: done 2026-12-06, fix round R0a done 2026-12-06. `engine/nav/*` and `engine/level/*` built. Flow refresh default is 2000 units a call and every repair phase counts, so one call is at most 1.4 ms (was 18.7 to 27 ms); new `refreshAll` for the 6 fields. A* default 3000 expansions and a warm-up at load: step mean about 1 ms (was 1.8 to 2.1), first step at most 2.4 ms (was 19 to 20). `nav.test.mjs` 14/14 (10 runs), `level.test.mjs` 8/8. Cost: a 200-request burst drains in twice the ticks; lane creeps should use flow fields.
- E5 animation: R0a fix round done 2026-12-06. CR-motion 1-5, 7-12, 15-17 and CR-perf 2 are fixed; CR-motion 6 and 18 wait on the data and the lead. `node qa/hollow-crown/anim.test.mjs` 34/34, `anim-tool.e2e.mjs` 6/6, and sync and check_anim are OK. Grips hold within 0.5 px. Keys are shown at 30, 60 and 144 fps except 2, and hit poses show on the event frame. Slide and skate are at most 0.58 px, and 130 animators take a 0.65-0.77 ms median. Data requests are in HISTORY.
- E8 audio engine: done 2026-12-06. `engine/audio/*` built (synth bake, buses and voices, music sequencer, ambience); `node qa/hollow-crown/audio.test.mjs` 8/8, `node qa/hollow-crown/audio.e2e.mjs` 7/7 (bake of 20 patches 32 to 51 ms). Listening not checked (needs a person).
- E9 input and UI: fix round R0a done 2026-12-06. Frames match the title.webp panel: navy fill 0.024 from the reference (was 0.095), 2 px tan border 0.051 (was 0.082), corner rivets, faction strip only as an option. New `ui.menu` with an arrow cursor. Title font stems are 3 px (stem/cap 0.27) and it has a bevel outline. UI colors come from the palette, so the title has 36 colors with 0 outside the palette (was 42 and 7). The 4 bar colors are listed in `UI_RESERVED`. The icon atlas has a node test. `input.test.mjs` 16/16, `ui.e2e.mjs` 8/8. EI must still switch the live title to `ui.menu` and `bevel`. The sigil is G5's. No real phone, gamepad or GPU tried.
- E7 simulation and AI runtime: done 2026-12-06, fix round R0a done 2026-12-06. `engine/sim/*` (SoA world, hash, movement, orders, stats, statuses, abilities as data with 25 ops, projectiles, damage queue, vision, state hash, replay, pooled event records, no-boxing trig) and `engine/ai/*` (utility curves and scoring, behavior trees, influence map, lane and tower rules) built. R0a: CR-code 2 fixed, CR-perf 10 fixed when warm (partly by the critic's 300-tick script, from JIT warm-up). After warm-up a tick allocates 0 B (was 34 KB), and the heap rises 16.2 KB per 1,000 ticks with no gc (limit 64 KB). `node qa/hollow-crown/sim.test.mjs` 23/23 (mean tick 0.70 to 0.91 ms, hash 8cbeb4d0 unchanged), `ability.test.mjs` 8/8, `ai.test.mjs` 9/9. The lane hook is now `hooks.acquire(ctx, i)`, with the reach in `ctx.acqR[0]`. Event payloads are valid during the listener call only. E6 nav is wired through `nav` and `path`; lane flow fields wait on the game's `flow` adapter.

- EI engine integrator: fix round R0a done 2026-12-06. Every unit has an animator (springs, chains, look-at; clip hits on sim hits), the UI and world survive context loss (0 px changed), logs are capped, test-mode stats are null, allocations are about halved, and the ground, lane, river, torches, crown arch and unit contrast are reworked. `boot.e2e.mjs` 10/10, `perf.e2e.mjs` 8/8 (median 32.3 to 33.0 ms, under 1 ms of margin, p95 up to 50 ms), `layout.e2e.mjs` 13/13. Partly fixed: allocations, lane contrast, clash-night stream. GPU budgets and real devices not checked.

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
