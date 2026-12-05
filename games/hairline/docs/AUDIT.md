# Hairline: audit of 2026-12-03 (round 3 start)

The user asked for a full audit because earlier rounds ran on a weaker model. The lead did this audit by hand: ran every test, ran the game in Chrome, looked at the frames next to the locked references, read the docs and the critic reports. Every agent reads this file after `BRIEF.md`. Where this file and an older doc disagree, this file wins.

## 1. What is true now

- Engine: `public/hairline/engine/` has core, render, light, phys, anim, descent, views, content. About 7,400 lines in `engine/*/*.js` (round 3 count).
- Tests: 13 node suites pass (173 checks). 6 browser checks pass in SwiftShader (render 15, light 26, anim 10, views 13, tools 6, descent 5 frames).
- The page `/hairline/` is a tech demo: three demo rooms, a hero that moves, keys 1/2/3 switch views. It is not a game. No enemy, attack, HUD, door, save, codex, sound, touch control or arcade machine exists.
- The descent (shrink zoom) module works alone. The game does not use it.
- References: 10 images are locked in `refs/locked/` (fal). The F1 script mockups are superseded.
- Not verified anywhere: a real GPU, a phone, frame time, sound.

## 2. Findings

### Docs (stale or in conflict)
- D1. `STATUS.md` phases 2 and 3 were out of date. Fixed in this round.
- D2. `LOCKED.md` opens with "Empty" and lists F1 stand-ins as locked. The fal images are the locked set.
- D3. `BRIEF.md` item 12 names Higgsfield as the art tool. The art route is fal.
- D4. `tasks.md` has 2 of 53 boxes ticked. Much of sections 2 to 6 is built.
- D5. `BIBLE.md` section 6 and `RIG.md` describe the hero from the stand-ins (12 x 24 px, a 6 x 2 visor slit, four pad feet). The locked `hero_sheet.jpg` shows a large square head with a wide visor panel, a bent copper antenna, a box torso, two arms and two legs. The locked sheet wins.
- D6. `REVIEWS.md` and `CHANGELOG.md` do not record round 2.

### Premise and hard sci-fi
- P1. The hub is a scribe lane and B1 has bond wires. A wafer has scribe lanes and no bond wires. A packaged die has bond wires, and the saw has removed most of the lane. Both in one place is wrong.
- P2. A finished chip is solid. Dielectric fills every gap between wires and fins. The game shows open space and no license covers it.
- P3. A 6 nm machine that moves under its own power is beyond current fabrication. No license covers it.
- P4. Codex `c_transistor_1947` says the alien claim came from a 1998 radio show. The main source is Philip Corso's 1997 book "The Day After Roswell".
- P5. The lead re-computed the derived numbers in `SCALE.md` sections 2, 5 and 6. All are correct. The process figures (fin, pitch, nanosheet, EUV source, Mo/Si mirrors, JESD78 100 mA, drift 0.07 mm/s per A/mm2) match the lead's own knowledge. Still unverified: arXiv 2602.03583, the C4 bump slide, scribe lane width, "a hair is 1000 times a killer particle" (the ratio depends on the node; 70 um / 15 nm is about 4,700).

### Engine bugs (confirmed in code)
- E1. `views/game.js` feeds the quality ladder the frame interval, not the work time. On a 60 Hz display the ladder falls to Low in about 4 s on every machine.
- E2. `window.__hl` is installed in normal play. It must exist only under `?test`.
- E3. Context loss: the game does not pause. The sim keeps stepping.
- E4. The game does not use `engine/descent/`. `views/transitions.js` is a 30 tick dissolve. Keys 1/2/3 switch tiers with no gate.
- E5. `light/index.js` rebuilds and re-uploads the occluder map with `texImage2D` every frame.
- E6. Per-frame garbage: `render/palette.js` `rowFor` builds an array and a string per shape; the views rebuild static level shapes each frame; `anim/shapes.js` runs regex and object spread per part.
- E7. `createHitStop` and `createTrauma` exist twice (`phys/fx.js`, `anim/fx.js`).
- E8. `__hl.setSeed` copies closures onto the rng. Not tested.

### Look (frames next to the locked references)
- L1. The hero is a 12 x 22 px blob. Dither eats its shading. It does not match `hero_sheet.jpg`. This is the worst gap.
- L2. A 50% checker dither covers whole surfaces (background, floor, hero). The references have flat colour with dither only in a narrow band between two ramp steps.
- L3. Side view: the floor is one flat rust mass. No bright pool on the stage, weak depth layers, no bevels or rivets. The anchor has all four.
- L4. Bloom: the cyan lamp halo reads grey. Lamps on pillars have no glow.
- L5. Outlines are not consistent between level pieces.
- L6. Plan view: the floor is near black and the hero is not lit. `topdown.jpg` has a grey-violet floor and a lit frame.
- L7. Solid view is the closest. The hero is lost and has no shadow.

## 3. Decisions (lead, this audit)

- A1. Premise fix for P1, P2, P3. The setting is a failure analysis (FA) lab. Lot HL-0925 failed final test. Sample dies from the lot are decapsulated (package opened) and delayered step by step. This is real FA practice. So the bond wires are present, the die edge keeps a strip of the old scribe lane with test structures and the seal ring (the hub), and open space exists because the dielectric was etched away. Each run is one sample die from the lot (`seed = hash(lotId, slot)` stays). The carrier is printed by the lab's focused ion beam tool (FIB deposition is real at tens of nm).
  - New licenses in `SCALE.md`: L9 open space (the etch leaves structures standing as drawn; real delayering is rougher), L10 the carrier is a powered machine (real FIB parts are passive; the size is in the range of molecular motors, about 10 nm), L11 the medium (a thin fluid film is assumed for Brownian motion and low Reynolds numbers).
- A2. Hero size. The hero is 20 px wide in tiers A and B and 24 px wide in tier C. Side view: about 34 px tall with the antenna (head about 20 x 14, torso about 14 x 10, legs 6, antenna 4). Carrier sizes: A 2.0 um, B 100 nm, C 10 nm, D stub 1.6 nm. Ratios stay 20x and 10x, so the descent hops do not change. The side collider is about 14 x 28. Jump, run and roll numbers scale by about 1.4 so the feel per body height stays.
- A3. Hero design follows `hero_sheet.jpg`: big head, wide cyan visor panel with a bright core, bent copper antenna with an amber tip, box torso with a slot, two arms, two legs. Older text (visor slit, four pad feet) is void.
- A4. Dither rule: flat ramp steps, with Bayer dither only in a narrow band (about a quarter of a step) at the boundary between two steps. No surface may be a full-area checker.
- A5. The descent keeps the `SCALE.md` hop table (20x, 10x). The user has not chosen the 1000x option. The descent starts from the hair as a lead-in shot.
- A6. Tier change in normal play only happens at a print port with the ability owned. Keys 1/2/3 are test mode only.

## 4. User direction of 2026-12-03 (during round 6)

The user played the build and gave this direction. It has priority over the round 5 critic's descent fixes and over older descent text where they disagree (`DECISIONS.md` "Hold it to about 3 seconds", audit A5 for the on-screen magnification).

User's words: "the zooming is not drastic enough. It should be a lot more. There should be more buildup. It should be more exciting. It should be more kind of like wonder. And it should kind of be like unlocked after a couple of minutes of gameplay, or maybe a boss or something that unlocks a skill." And: "add right and left clicking for attacking."

- A7. The descent must read as a far larger change of scale. The carrier sizes in `SCALE.md` stay (the science stays correct). The drama comes from the camera path and the staging.
  - Magnification on screen: the first descent starts at the hair (70 um, the human world) and dives without a cut to the 100 nm carrier. That is about 700x on screen in one shot. The hero shrinks to a single pixel before the camera follows. Later hops use their full pixel ratio as one continuous zoom with no hard swap.
  - Layers: each hop passes at least five different layers of real structure, each with art of its own, as parallax planes that grow from a speck and fly past the camera (for hop 0: hair cuticle, package edge, bond wire, passivation, top metal, vias, the wire field).
  - Scale readout: the rail counts down live through each power of ten in real units, with one plain comparison at the end ("700 times smaller than a hair").
  - Staging for the first time each hop is seen, 9 to 12 seconds in all:
    1. Buildup, about 2.5 s. The port ring spins up, the room light dims toward the port, the hero is pulled in and crouches, a low tone rises, the screen shakes a little more each beat.
    2. One held beat of silence, about 0.3 s.
    3. The dive, about 5 s. Speed rises along an exponential curve. Layers streak past. The sound rises with the speed.
    4. Arrival, about 2.5 s. The camera slows hard, the new place opens as a wide still view, the light comes up, a name card gives the place and the scale, and one chord plays. This is the moment of wonder; nothing attacks during it.
  - A hop the player has seen before plays a 3 second cut of the dive and can be skipped. The first time cannot be skipped in its first 2 seconds. Reduced motion gets a cross-fade with the scale readout.
  - Check: `qa/hairline/descent.strip.mjs` pictures show the five layers and the hero as one pixel; a test measures the on-screen magnification per hop and the phase lengths.
- A8. The shrink is a skill that the player earns. A new run starts without it.
  - Print ports are visible but locked. A locked port shows a small look down into the next scale, so the player wants it.
  - The side area takes about 2 to 3 minutes and ends at a guardian. Defeating the guardian drops the shrink skill ("print key P1"), and the first descent plays right after the pick-up.
  - The second descent is earned the same way in the plan area. Latch-up stays the final boss of the slice.
  - This replaces the round 5 state in which the shrink was available at the first port. It needs more side rooms and a guardian; that is content for the next round.
- A9. Mouse: left click is attack, right click is parry (`DEFAULT_MOUSE` in `engine/core/input.js`). Done by the lead, with `qa/hairline/input.mouse.test.mjs`. The browser menu stays shut over the game and still opens on page controls. Aim toward the cursor in the plan and solid views is not built.

## 5. Reference added by the user (2026-12-03)

The user gave https://gamedev-cheatsheet.com/ as a reference. `docs/CHEATSHEET.md` compares Hairline with its rules and lists the gaps: screen shake with fresh random numbers instead of smooth noise, no camera deadzone, and missing tests for one hit per swing, acceleration times, input during hit stop and tunnelling. Agents read `CHEATSHEET.md` after this file and follow its rules unless section 4 says otherwise.
