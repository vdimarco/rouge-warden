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
