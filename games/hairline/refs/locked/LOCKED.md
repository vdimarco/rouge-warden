# Locked references

Empty until Phase 2 locks them.
- F2 NOT regenerated 2026-12-03: out of credits. probe_copper_wire.jpg must not be used for hero size or shape (2.6x too large, two vertical slits, painterly legs). No F2.jpg exists.
- locked/F3 2026-12-03: not regenerated; probe is mood only; rules in docs/DECISIONS.md section F3. No anchor exists, so no image was made. F3.jpg and F3.old.jpg do not exist.

## F1 (regenerated 2026-12-03, script mockups, no AI image job)
Reason: Higgsfield credits are out ("Out of credits", see GENLOG.md). No anchor.jpg and no job id exist. F1 had no earlier file, so there is no F1.old.jpg.
Status: STAND-IN. These are script-made targets for the engine builders. The probe `refs/generated/probe_copper_wire.jpg` is NOT locked.
Source: `tools/mockups.mjs` (node, no libraries). Run `node games/hairline/tools/mockups.mjs`. It throws if a colour is outside the section 3 palettes in ART_DIRECTION.md.
Native size 480x270, one pixel size, no blur, no grain. `.x4.png` is the nearest 4x view. `locked/F1.jpg` is a 2x contact sheet (JPEG, so view only; use the PNGs for pixel work).
Chosen files in refs/generated/mockups/:
- hero-side-sheet.png: hero 12x24, outline #1a1220, visor 6x2 #5ff3ff with core 2x1 #e8ffff, 1 px antenna, 2x2 amber tip, four pad feet. Five poses, a 16 px tile column, a 6x6 readability block.
- hero-topdown-3d.png: hero 12x12 top down (4 facings) and 14 px wide 3D (2 facings).
- b1-side-room.png: copper line in a trench, Ta/TaN barrier #2a3238, via, bond pad with wire-bond ball, cyan rim.
- b2-plan-room.png: VDD gold and VSS teal rails, cells, traces, vias, via door.
- b3-fin-canyon.png: fins with 1 px HfO2 mint skin, gate metal, epi source and drain, STI floor.
- enemies-and-boss.png: E1 spiky ball 12 px, E2 ring hole 24 px, E3 ray ring from above, E4 orange ball with tail, boss slab tower 120 px.
Limits: these fix size, palette, outline and layout only. They are not final art. No lighting or normals are shown. E3 and the top-down views are drawn flat. Replace with AI references when credits return, then lock those.

## Index of locked files (recorder, 2026-12-03; every file below exists)
- refs/locked/F1.jpg (view-only contact sheet)
- refs/generated/mockups/hero-side-sheet.png, hero-side-sheet.x4.png
- refs/generated/mockups/hero-topdown-3d.png, hero-topdown-3d.x4.png
- refs/generated/mockups/b1-side-room.png, b1-side-room.x4.png
- refs/generated/mockups/b2-plan-room.png, b2-plan-room.x4.png
- refs/generated/mockups/b3-fin-canyon.png, b3-fin-canyon.x4.png
- refs/generated/mockups/enemies-and-boss.png, enemies-and-boss.x4.png
Not locked: F2, F3, anchor, probe_copper_wire.jpg.

## anchor (locked by user, fal)
- file: `locked/anchor.jpg`. Source: fal-ai/flux-pro/kontext edit (request 01a239c0-c439-7af3-b06c-859bb80f98df) of flux-pro/v1.1 candidate anchor3 (request 01a239b4-3e1b-7753-83a3-96df3886acc7).
- Shows: side view, B1 package and metal. Cream boxy robot, cyan visor, amber antenna, lit copper platform, copper columns with cyan light windows, teal dielectric, cyan electron sparks, depth layers.
- What the engine must copy: warm copper vs cool teal and cyan, rim light on the hero, glow from sparks and windows, layered depth, bevelled metal. What it changes: chip-accurate rectangular vias and layered metal, chunky pixels.
- Known flaw: columns read as pipes (steampunk). The engine draws flat-sided copper blocks.

## Round 3 and 4 locks (user said "go for it" to the proposed picks)
- `locked/topdown.jpg` (T1): top-down plan layout. Copper traces on slate, cyan wall lights, cast shadows. `locked/topdown_mood.jpg` (T2): mood and lighting for the top-down view (gold-lit floor grid, cyan accents). Flaw: pillars read as pipes.
- `locked/transistor3d.jpg` (D2): 3D nanosheet stack, gold gate, teal sheets, cyan wires.
- `locked/hero_sheet.jpg` (r4_H): hero side, front and back in cream. Use this over the gold H1.
- Candidates, not yet locked: round4 E1 killer particle, E2 via void, E3 SEU ring, E4 hot carrier, B latch-up boss (`generated/round4/`).

## Round 4 locks (user: "lock them all")
Locked: `enemy_killer_particle.jpg`, `enemy_via_void.jpg`, `enemy_seu_strike.jpg`, `enemy_hot_carrier.jpg`, `boss_latchup.jpg`.
Note: the hot carrier reads as fire. The engine draws it as a hot orange-white ball with a short bright tail, not flames.
