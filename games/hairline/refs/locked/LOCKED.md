# Locked references

Cleaned in the audit of 2026-12-03 (`docs/AUDIT.md` finding D2). The locked set is the ten fal images below. They are the look targets for the engine, the rigs and the critics. Request ids are in `refs/GENLOG.md`.

All ten are paintings from an image model, not pixel art. They lock shape, proportion, colour, light and mood. They do not lock pixel size. The engine draws the same things as chunky lit pixels at 480x270.

Where a locked image and an older doc disagree, the locked image wins, except where a "Known flaw" line says what the engine changes.

## The locked set

| File (in `refs/locked/`) | Size | What it locks | Source |
|---|---|---|---|
| `anchor.jpg` | 1392 x 752 | Side view, B1 (opened package and upper metal). The style anchor for everything else. | fal-ai/flux-pro/kontext edit r2_2 (request 01a239c0-c439-7af3-b06c-859bb80f98df) of flux-pro/v1.1 candidate anchor3 (request 01a239b4-3e1b-7753-83a3-96df3886acc7). Locked by the user. |
| `hero_sheet.jpg` | 1392 x 752 | The hero: three-quarter side, front and back, in cream. | kontext, round 4 "H" (request 01a239ec-7b1b-7323-bef7-3f0dfdf7a1e8), source `anchor.jpg`. Use this over the gold round 3 sheet H1. |
| `topdown.jpg` | 1392 x 752 | Top-down plan layout (T1): copper traces on slate, cyan wall lights, cast shadows. | kontext, round 3 "T1" (request 01a239ea-320c-7e30-beb5-9647cc639f11). |
| `topdown_mood.jpg` | 1392 x 752 | Mood and lighting for the top-down view (T2): gold-lit floor grid, cyan accents. | kontext, round 3 "T2" (request 01a239ea-3103-7371-9dc6-8ae4c093234c). |
| `transistor3d.jpg` | 1392 x 752 | 3D view (D2): nanosheet stack, gold gate, teal sheets, cyan wires. | kontext, round 3 "D2" (request 01a239ea-3106-7cf3-b5a5-556e7ebfe614). |
| `enemy_killer_particle.jpg` | 1024 x 554 | E1: grey spiked ball with pink glints. | kontext, round 4 "E1". |
| `enemy_via_void.jpg` | 1024 x 554 | E2: dark hole in a copper ring with tendrils. | kontext, round 4 "E2". |
| `enemy_seu_strike.jpg` | 1024 x 554 | E3: magenta-white target ring with rays. | kontext, round 4 "E3". |
| `enemy_hot_carrier.jpg` | 1024 x 554 | E4: orange-white comet. | kontext, round 4 "E4". |
| `boss_latchup.jpg` | 1024 x 554 | Boss: stacked four-layer machine with a hot core. | kontext, round 4 "B". |

Lock history: the user locked the anchor. The user said "go for it" to the round 3 picks and the hero sheet, and "lock them all" to the round 4 enemies and boss.

The candidates that were not picked stay in `refs/generated/` (`anchor/`, `round3/`, `round4/`). They are not locked.

## What the engine must copy

- `anchor.jpg`: warm copper against cool teal and cyan. A bright pool of light on the stage the hero stands on. Rim light on the hero. Glow from sparks and light windows. Layered depth. Bevelled metal with rivets.
- `hero_sheet.jpg`: a big rounded-box head, wider than the body. A wide cyan visor panel in a dark bezel, with a brighter core. A copper antenna pipe that rises and bends 90 degrees forward. A box torso with one chest slot. Two arms with a cuff band and gripper hands. Two short block legs. A small ear slot on each side of the head. Cream shell with warm brown shadows. Sizes are in `docs/ART_DIRECTION.md` section 2 (audit A2: 20 px wide, about 34 px tall in the side view).
- `topdown.jpg`: a grey-violet floor that is lit, not black. Copper traces. Walls that cast shadows. A lit frame.
- `topdown_mood.jpg`: the light and colour of the plan view.
- `transistor3d.jpg`: stacked sheets, a gate that wraps them, glowing wires.
- Enemy and boss sheets: silhouette and colour of each.

## Known flaws (what the engine changes)

- `anchor.jpg`, `topdown_mood.jpg`: columns read as pipes (steampunk). The engine draws flat-sided copper blocks: rectangular vias and layered metal. Real damascene copper is rectangular.
- `hero_sheet.jpg`: the antenna tip is the same copper as the pipe. The game adds an amber glowing tip (audit A3), so the hero reads at small size.
- `enemy_hot_carrier.jpg`: it reads as fire. The engine draws a hot orange-white ball with a short bright tail, not flames.
- `enemy_seu_strike.jpg`: it is magenta-white. The B2 palette has no magenta. `docs/RIG.md` uses the B2 violet ramp. This is an open question for the lead (RIG.md section 8, item 3).
- All ten: soft painted pixels. The engine uses one pixel size, flat ramp steps and dither only in step bands (audit A4).

## Not locked

- `refs/generated/probe_copper_wire.jpg`: mood only. Do not use it for hero size or shape. Rules are in `docs/DECISIONS.md` section F3.
- Round 3 `H1`, `H2` (colour drifted to gold) and `D1` (hero reads wrong).
- `refs/generated/zoom/Z1` to `Z5`: weak as sequence frames. The descent is built in the engine.
- No animation clip video exists. Higgsfield has no credits. Clip timing comes from `docs/RIG.md`.

## Superseded

Nothing below is a target any more. It is kept as history.

### F1 script stand-ins (round 1, 2026-12-03)

- What it was: script-made mockups from `tools/mockups.mjs` (node, no libraries, no AI image job). They were made when Higgsfield ran out of credits and no AI reference existed. They fixed size, palette, outline and layout for the first engine round.
- Files: `refs/locked/F1.jpg` (a 2x contact sheet, 1920 x 1620, view only) and, in `refs/generated/mockups/`, `hero-side-sheet.png`, `hero-topdown-3d.png`, `b1-side-room.png`, `b2-plan-room.png`, `b3-fin-canyon.png`, `enemies-and-boss.png`, each with a `.x4.png` view.
- Why it is superseded: the fal images above replaced it, as its own note planned ("Replace with AI references when credits return, then lock those").
- What is void because of it:
  - The F1 hero: 12 x 24 px, a 6 x 2 visor slit, a backpack, four pad feet, 12 x 12 top down, 14 px wide in 3D. The hero is now `hero_sheet.jpg` at the audit A2 sizes.
  - The F1 boss with six slabs. The boss has four.
  - The F1 enemy sizes are still used by `docs/RIG.md` sections 5 and 6 (E1 12 px, E2 24 px, boss 120 px). Those numbers now live in RIG.md, not here.
- `F1.jpg` still sits in `refs/locked/`. Moving it out is a file move for the lead (this cleanup changed only this text file).

### Older notes

- F2 (a regenerated probe hero) was never made: out of credits. No `F2.jpg` exists.
- F3 (a regenerated probe world) was never made. It became the rules in `docs/DECISIONS.md` section F3.
