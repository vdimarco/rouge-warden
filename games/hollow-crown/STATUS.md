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
| 1 Research | running (workflow wf_1e48be54-6d6) |
| 2 Bible and locked references | running (same workflow) |
| 3 Engine | not started |
| 4 Game build rounds | not started |
| 5 Arcade machine, QA, PR | not started |

## Design
- Design bible: `design/BIBLE.md` (2026-12-06). Numbers there win over research working numbers.
- Locked style: `refs/LOCKED.md` and `refs/locked/style/` (2026-12-06). Direction A (warm dusk) is the master look, with B's light pools and C's Day colors. Anchor: `refs/locked/style/A-01-battlefield.webp`.

- Place and lighting references: `refs/places/` (3 lanes, river, bridge, Ford, 4 jungles, boss lair, 2 bases, 3 secret paths, 4 moods of the A-01 shot, special lights), notes in `refs/places/NOTES.md` (2026-12-06). Locked set: `refs/locked/places/` (18 files, LOCKED.md section "places"); Wellstone Ford, Moth Run and Reed Tunnel not locked.
- Unit references: `refs/units/` (creeps, camp monsters, Cindermaw, Mirefin; sheets and game scale), notes in `refs/units/NOTES.md` (2026-12-06).
- Locked structures: `refs/locked/structures/` (12 files), list and failures in `refs/LOCKED.md` section "structures" (2026-12-06).
- UI and FX references: `refs/ui-fx/` (HUD, title, hero select, victory, 8 spell flipbook strips), notes in `refs/ui-fx/NOTES.md` (2026-12-06).
- Locked UI and FX: `refs/locked/ui-fx/` (10 files: title, 8 FX strips, contact sheet), list and failures in `refs/LOCKED.md` section "ui-fx" (2026-12-06). HUD, hero select and both victory screens are not locked (layout only).

## Open issues
- fal balance exhausted (2026-12-06, places critic): all fal calls fail with "Exhausted balance" until the account is topped up.
- Motion references heroes-2 (2026-12-06): blocked by the same fal balance. Pipeline ready in `tools/motion/` (run.mjs, process.py, base.py, heroes-2.json); one command makes all 15 clips, sheets and webm once fal works. See `refs/motion/heroes-2/NOTES.md`.
- 2026-12-06 motion reference maker (heroes-1): motion refs blocked by the same fal 403; Higgsfield has 0.32 credits. Rerun the heroes-1 motion task after a top-up.
- 2026-12-06 motion reference maker (units): blocked by the same fal 403. Pipeline ready: after a top-up run `python3 -I tools/motion/units.py single`, then `video`, then `cut` (base crops already made).
