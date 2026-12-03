# Hairline: global status

Read `docs/BRIEF.md` first. Update this file at the end of every round and after every compaction.

## Round
Round 3 (2026-12-03): AUDIT. Read `docs/AUDIT.md` right after `docs/BRIEF.md`. It lists what is true, the findings and the lead's decisions (FA lab premise, hero 20 px wide, dither rule, descent wiring).
Round 3 work: fix workflow on the stronger model (docs truth-up, render and light fixes, hero rebuild to the locked sheet, physics retune, game shell and descent wiring, look pass, verify, critic).

## Phases
- [x] Phase 1: research. Eight notes in `research/`. Some facts rest on search snippets and are tagged.
- [x] Phase 2: bible and locked references. 11 fal images locked in `refs/locked/` (anchor r2_2, topdown, topdown_mood, transistor3d, hero_sheet, 4 enemies, boss). No animation clip videos exist (Higgsfield has no credits); clip timing comes from `docs/RIG.md`.
- [~] Phase 3: engine and tools. Built and tested: core, render, light, phys, anim, descent, views, tools. 13 node suites and 6 browser checks pass (SwiftShader only). Open bugs: AUDIT.md E1 to E8.
- [ ] Phase 4: vertical slice content. Nothing built. The page is a tech demo with three demo rooms.
- [~] Phase 5: review loops. One critic round ran (style 5.5, perf 6, spec 5.5). Look gaps: AUDIT.md L1 to L7.
- [ ] Phase 6: arcade machine in all views, OpenSpec archive, PR screenshots.

## Not verified
A real GPU, a phone, frame time on an iGPU, sound, touch, motion sensors.

## Next actions
1. Finish the round 3 fix workflow. The lead checks its screenshots against the locked references.
2. Phase 4: rooms, doors and print ports, 4 enemies, boss, combat, HUD, codex, save, touch controls, sound.
3. Phase 6: arcade machine, layout checks at 390, 320 and 1280.

## Log
- Setup: folders, brief, video frames and transcript copied into `games/hairline/refs/video/`.
- Round 1: research, bible, rig spec, review fixes, F1 stand-in mockups. Recorder closed the round.
- Round 2: fal references locked. Engine workflow built core, render, light, phys, anim, tools, views. Descent zoom built and shown to the user.
- Round 3: lead audit (`docs/AUDIT.md`). Old workflow stopped at its review stage.
