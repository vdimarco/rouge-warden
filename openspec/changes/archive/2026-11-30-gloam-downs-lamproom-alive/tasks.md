# Tasks

## 1. Docs
- [x] 1.1 Proposal, design (with the sources, cited by title and year: none could be opened here), spec delta with a Check line per scenario, tasks.

## 2. Light (games/gloam-downs/biomes/lamproom.mjs)
- [x] 2.1 Calm, dark floor: 1.5 m slabs, slab noise 0.04, grit 0.18, joint grid, base ramp to flag[2], lit ramp to sand[0], `b` 0.02; the worn strip from the mat to the door.
- [x] 2.2 Amber lanterns with a hot core and a halo; pools (a baked lamp and a small hot core) under the lanterns, sconces, kiln, back cressets, braziers, door and the Keeper's Lamp; wall washes behind wall lanterns and sconces; soot over the sconces and the kiln.
- [x] 2.3 The door: crown lamp, two cressets, the planks' lamp and washes, the 2.4 m pool; a dark parapet before the camera.
- [x] 2.4 An oak rafter (z -6.2) and an iron tie-rod (z -3.6) as `ctx.later` solids; the Keeper's Lamp on the rod.
- [x] 2.5 The moon: the window beam and its floor patch, the roof beam and its patch; panes tint the window's patch.
- [x] 2.6 Corners: rug, coal and tongs, wick bucket, stools, the keepers' marks.
- [ ] 2.7 Terrace lamp road and far beacon tower (brief P11): not built, to keep the download budget.
- [x] 2.8 The far moor's tiles coarser; the Hades credit rewritten (biome and `cameras.js`).

## 3. Growth (public/lab/gloam-downs/hub.js)
- [x] 3.1 `LANTERNS`, `KEEPER`, `RAFTERS`, `CRESSETS`, `CRESSET_AT`, `TALLY`, `kindledCount`; `hall:<k>` and `tally:<k>` in `growIds()` and `shown()`; baked in the biome.
- [x] 3.2 Node test: a new or old save shows none; the grown save shows five cressets and two tally groups (`gloam-downs-hub.test.mjs`).

## 4. Camera (public/lab/gloam-downs/cameras.js)
- [x] 4.1 `HALLCAM.pitch` 0.03 and `frame.pitch` 0.31: the door in the start view, station framing unchanged. `gloam-downs-camera-calm.test.mjs`, `gloam-downs-camera.test.mjs` and `gloam-downs-hub-rules.test.mjs` pass (the first try failed the bell's framing and was changed).

## 5. Life (public/lab/gloam-downs/life.js)
- [x] 5.1 `lamps`, `moths`, `sway`, `wake`, mist spots, fall boxes, firefly box; no shed leaves where there are no gusts.
- [x] 5.2 Node test: counts, places, reduced motion, the glints waking (`gloam-downs-life.test.mjs`).

## 6. Sound (public/lab/gloam-downs/beds.js, run-sound.js, qa/arcade/quiet.mjs)
- [x] 6.1 Placed drip and crackle; `NEAR.lamproom` voices with `nearLevel`; the chink; `tick(t, ear)`.
- [x] 6.2 Node test: the kiln louder and right at the kiln, the bell within 4 m, one chink, 0.1 s smoothing (`gloam-downs-sound.test.mjs`).
- [x] 6.3 `lab/gloam-downs-hall` in `quiet.mjs` PAGES: 69 of 69 checks with `--only=lab/gloam-downs-hall,lab/gloam-downs`.

## 7. Budget and checks
- [x] 7.1 `HUB_BUDGET.gzBytes` 0.425 MB (design.md "Budget"); the README table; `bake.mjs lamproom --check` all ok.
- [x] 7.2 The Sunken Gaol bakes byte for byte as before.
- [x] 7.3 All `qa/lab/gloam-downs*.test.mjs` (31 files) pass.
- [x] 7.4 e2e, one at a time on a 127.0.0.1 server: `gloam-downs-hub.e2e.mjs` 8 checks passed (the hall's light in the page: 1280x720 mean 0.221, flagstones 0.203, warm 0.115; 390x844 mean 0.203, flagstones 0.216, warm 0.094; the phone load 3.59 s cold, 1.26 s warm); `gloam-downs-hub-layout.e2e.mjs` 7 passed; `gloam-downs-camera-calm.e2e.mjs hall hallrm` 4 passed; `gloam-downs-screens.e2e.mjs` 18 passed; `gloam-downs-life.e2e.mjs`: its life, crows, hush and reduced-motion checks passed; its timing section (all places, about 3 minutes a view on software WebGL) was run with `WARM=3 DRAWS=20 BLOCK=5 SIZES=1280x720` (see the report).
- [x] 7.5 The start view measured (`measure.py`, page shots at device scale 2). 1280x720 new save: top third 0.272 against bottom third 0.197 (before 0.236 and 0.292), bottom tenth 0.172 against a middle of 0.217 (before 0.336, the brightest), the door's box 1.55 times the frame's mean and in the brightest cell of the 4x4 grid (0.321), the door inside the frame at all six layouts (ratio 1.54 to 1.68). The grown save: five cressets lit, the frame's red over blue 0.064 against 0.058 (a small step: the cressets are small in the start view). Motion: 2.2% of pixels change between frames 0.5 s apart (1.0% before); 0.4% with reduced motion (the baked flames' flicker, as before).
- [x] 7.6 Shots at device scale 2, before (the survey) and after: start views at the six layouts, new and grown saves, the 12 stations at 1280x720, 390x844 and 844x390, the terrace, reduced-motion frames 0.5 s apart.
- [x] 7.7 Gloam Downs' `updated` in `game-dates.json` and the Corridor's `DATES`.

## Not checked here
- No real phone, pad or touch screen: touch and pad ran only as emulated input in the e2e suites. Software WebGL (SwiftShader) only.
- Audio was not listened to; only its graph, levels and pans were checked.
- The sources were not opened (the network here does not reach them).
