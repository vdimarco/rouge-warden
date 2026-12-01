# Tasks

## 1. Light
- [x] 1.1 Four low wood lamp posts along the worn strip (`hub.js` `PATH_POSTS`, `pathLamp`), with a pool each
- [x] 1.2 The far pair wider, so the map table shows from the start view
- [x] 1.3 Life lamps (halos, moths) at the posts' lamps; life test checks the halos
- [x] 1.4 The crown keeps 1.4 times the frame: stone-only lit ramp on the arch, a warmer crown glow

## 2. Budget
- [x] 2.1 Coarser far moor pays for the posts; download 0.411 MB of 0.42 MB

## 3. Checks
- [x] 3.1 `bake.mjs lamproom --check` with the new "no dark middle" rule; the other places byte for byte
- [x] 3.2 `gloam-downs-hall-look.e2e.mjs` with the middle check at six layouts
- [x] 3.3 All `qa/lab/gloam-downs*.test.mjs`
- [x] 3.4 e2e one at a time: hub, screens, camera-calm (hall hallrm), life; `quiet.mjs`
- [x] 3.5 Before/after sheet at device scale 2
- [x] 3.6 README, AGENTS.md, `openspec validate --strict`

## 4. Review fixes (second pass)
- [x] 4.1 Far pair wider, near pair forward: no lantern covers the map table at the six layouts
- [x] 4.2 Lit way lamps `bare` in `life.js`: two small halo dabs that stay amber and never grow, no moths; life test checks no moth there
- [x] 4.3 Posts short dark wood, no arm, lantern on top, amber glass; near-white pixels back to main's level
- [x] 4.4 Far pair softer, crown fire k 1.35: crown 1.45 to 1.49 at the wide layouts
- [x] 4.5 README walk map note, spec wording (clear walk, whole-frame near white)
- [x] 4.6 Posts on walk-grid points (x ±1.5, z 2.25; x ±2.25, z -0.5), so each is a wall; hub test checks it
- [x] 4.7 Hall-look e2e: lanterns clear of the map table, no mint round them (on a shot with the buttons hidden)
- [x] 4.8 Re-run: bake check, all places byte for byte, all Node tests, hall-look, hub and screens e2e one at a time; final shots and before/after
