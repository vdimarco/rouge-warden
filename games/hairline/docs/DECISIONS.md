# Decisions


## Top-down view (user, round 0)
The user wants a top-down game, not a side scroller. Reason: user preference. Effects: no gravity, 8-way movement, plan-view rooms, top-down rig and references, shadows from walls. The first Phase 1 workflow (side view) was stopped before it spent image credits on side-view references.

## View plan (user, round 0)
User: start side scroll, then top down, then 3D. Chosen mapping: side = package and metal cross-section, top down = die plan view, 3D = transistor. Reason: each is a real view of a chip, and each tier change is a shrink. Supersedes the plain top-down entry above.

## F3: the probe world is mood only (review fix, 2026-12-03)
Source: `docs/REVIEWS.md` F3. No regeneration. Credits are out, and the fix is a rule, not a picture.
- `refs/generated/probe_copper_wire.jpg` is mood only: the teal vs copper palette, the rim light, the silhouette contrast. Do not copy its shapes, scale or props.
- Wires are rectangular lines in a trench. Each has a Ta/TaN barrier on the sides and floor, and a dielectric or metal cap on top. They are not round pipes on clamps. This is damascene copper (IBM, 1997).
- Cyan electron light is a game licence (L4). It is a thin 1 px line along the wire, not a glass tube. Real electron drift is about 0.07 mm/s per A/mm2 (unverified here; check in `SCALE.md`). The codex entry says this is a licence.
- A package with pins is mm scale and the hero is about 1.2 um. They never share a frame at one scale. The package appears only as a far parallax layer.
- Name the foreground fins: they are a bump field (solder bumps and under-bump pads) in B1. In the first slice use bump field, not unnamed fins. Capacitor plates are the second choice. Real FinFET fins belong to B3 only.
- Replace film grain with a stable ordered dither (Bayer 4x4, fixed to screen pixels, no per-frame noise).
- Replace depth-of-field blur with palette fog (distance steps toward the fog colour) and chunky bloom at 480x270.
- Glass and gloss use 3 palette steps (dark, mid, highlight). No smooth gradients.
- Frame names in `ART_DIRECTION.md` are fixed: maze is frame_23, helix is frame_21, frame_18 is the Bell Labs photo.

## Round 1 close (recorder, 2026-12-03)
- Credits are out (0.75 spent on one probe). Decision: lock F1 as script stand-ins and move on. Reason: engine builders need size, palette and layout targets now. AI references replace them when credits return.
- Phase 1 and 2 are marked partial, not done. Reason: no AI references and no animation clips exist.
- Animation timing comes from `docs/RIG.md` and `research/physics-animation.md` until clips exist. Reason: no source image job ids.
- No file above 1 MB is kept in `games/hairline`. Largest is `refs/locked/F1.jpg` (about 238 KB).

## Descent (the shrink zoom): design proposal, user flagged it as the key piece
User: "I really want to make sure we get the transistor zoom piece right: getting smaller and smaller, not sure how to visualize that properly."
Proposal (not yet built; engine round 1 only has a basic dissolve and integer zoom):
1. One camera move, not a cut. Each shrink is a log-scale zoom of about 1000x, shown as 3 to 4 continuous decades (equal steps on a log scale).
2. The thing you stand on becomes the next world. At each step the camera dives into one feature on screen (a bond wire, a bond pad, a via, a gate). It fills the screen, then its inside is the new level. The hero stays the same size on screen. The world gets bigger around it.
3. Always show the scale. A ruler in the corner with the real number (70 um, 10 um, 1 um, 100 nm, 5 nm) and a count of hairs or pitches ("2,300 wire pitches fit across a hair"). The number counts down while the zoom runs.
4. Leave a trail. The previous level stays visible as a tiny object in the new one (the old platform becomes a speck far below), so the player feels the drop.
5. Change the view at the right moment: side (package) -> plan (die) mid-zoom by tilting the camera over the zoom; plan -> 3D (transistor) by lifting one feature into depth. Details per step go in research/view3d-and-transitions.md section 3 option B.
6. Detail must be real at every scale: unique art for each decade, so the player sees new structure appear (strands, cuticle scales, wire grid, fin, lattice atoms).
7. Hold it to about 3 seconds, skippable, and replayable from the codex.
Generated keyframes (refs/generated/zoom/Z1..Z5) show the levels; they are weak as sequence frames because the platform stays the same size. Build the sequence in the engine, not from images.

## Audit decisions (lead, round 3, 2026-12-03)
Source: `docs/AUDIT.md` section 3. Recorded here so this file has the full decision history. Earlier entries that disagree are superseded.
- A1. The setting is a failure analysis lab. Lot HL-0925 failed final test. Sample dies are decapsulated and delayered. Reason: a wafer has scribe lanes and no bond wires; a packaged die has bond wires and almost no lane; a finished chip is solid. The FA lab makes all three true at once. Each run is one sample die (`seed = hash(lotId, slot)` stays). The lab's FIB tool prints the carriers. New licenses L9 (open space), L10 (powered carrier), L11 (fluid film) are in `SCALE.md`.
- A2. Hero size: 20 px wide in tiers A and B, 24 px in tier C; about 34 px tall in the side view. Carriers: 2.0 um, 100 nm, 10 nm, stub 1.6 nm. Shrink ratios stay 20x and 10x. Reason: at 12 x 22 px the hero was a blob and dither ate its shading. Supersedes "Round 1 close" (F1 stand-ins as size targets) for the hero.
- A3. Hero design follows `refs/locked/hero_sheet.jpg`. The visor slit, backpack and four pad feet are void. The amber antenna tip is kept by decision, though the sheet shows a copper tip.
- A4. Dither rule: flat ramp steps; Bayer dither only in a band about a quarter of a step wide at a step boundary; no full-area checker. This refines the F3 line "Replace film grain with a stable ordered dither".
- A5. The descent keeps the `SCALE.md` hop table (20x, 10x). Point 1 of the "Descent" proposal above ("about 1000x") is not adopted; the user has not chosen it. The descent starts from the hair as a lead-in shot.
- A6. In normal play the tier changes only at a print port with the ability owned. Keys 1, 2, 3 are test mode only.
- The art route is fal. Higgsfield has no credits. The ten fal images in `refs/locked/` are the locked set; F1 is superseded ("Round 1 close" said AI references would replace it).
- Follow-on from A1 (docs agent, for the lead to confirm): the die is wire bonded, so the B1 "bump field" is gold stud bumps (40 to 50 um, from 25 um wire), not C4 solder bumps. A die has bond wires or C4 bumps, not both.

## User direction, 2026-12-03 (round 6)
Source: `docs/AUDIT.md` section 4, which has the user's words and the details.
- A7. The descent becomes a long, staged dive: about 700x on screen from the hair on the first descent, five or more real layers per hop, buildup, held beat, dive, arrival with a wide still view. First viewing 9 to 12 s; repeats 3 s and skippable. Supersedes "Hold it to about 3 seconds" above and the on-screen part of A5. Carrier sizes in `SCALE.md` do not change.
- A8. The shrink is a skill earned from a guardian after about 2 to 3 minutes in the side area. Ports are locked and show a look down before that. Built in round 7: three side rooms joined by hatches; the guardian is a killer particle with 8 times the health that sheds two particles at half health; the plan room's guardian is an SEU strike that sheds two hot carriers (OpenSpec design D23).
- A9. Left click attacks, right click parries.
