# Critic reviews


## Round 0: reference critic

Critic: art critic agent. Date: 2026-12-03.

### What was there to review
- `refs/locked/` holds only `LOCKED.md`, and it says "Empty until Phase 2 locks them." There are **0 locked images**.
- `refs/generated/` holds one image, `probe_copper_wire.jpg` (1344 x 752). The seven sub-folders are empty. `GENLOG.md` shows every other Higgsfield job failed with "Out of credits" (0 credits spent).
- `refs/video/` holds 24 frames (540 x 960 portrait) and the transcript. Most of each frame is a talking head. Only the top band is usable.
- Read in full: `BRIEF.md`, `ART_DIRECTION.md`, `BIBLE.md` (to the end of section 14), `SCALE.md` (scale rows), `LOCKED.md`, `GENLOG.md`.

### Verdict: FIX (blocked, not approved)
No hero sheet, no enemy sheet, no boss, no biome anchors, no props. The engine builders have no locked target for any of the 7 checks. They must not treat the probe as locked.

### Check table (against the only game-art image, the probe)

| Check | Result |
|---|---|
| One consistent pixel size | FAIL. The hero is chunky (about 3 to 4 image px per art pixel). The background is soft, blurred and bloomed, with gradients. It is not on the same pixel grid. |
| Palette family | PASS for mood. Teal darks, copper ramp, cyan light. Matches the B1 palette. Too many colours (about 135,000 unique values in the JPEG; about 25,000 at 1/4 scale). The engine will quantize to 24 to 26. |
| Outline and rim rule | PASS. 1 art-pixel dark outline on hero and props. Warm rim on the copper. Background has no outline. This matches the rule in `ART_DIRECTION.md` section 4. |
| Hero readable, unique silhouette | PASS. Cream head box, grey backpack, thin antenna with an amber tip. The only boxy shape with an antenna. Reads at small size. |
| Hero matches spec | FAIL in 3 points (see P1). |
| Enemies distinct from each other | CANNOT CHECK. No enemy image exists. |
| Biomes distinct but one world | CANNOT CHECK. Only B1 is shown. B2 and B3 have no image. The video frames suggest B2 (cool blue-grey maze) and B3 (hot orange-red fin stack) are far apart in hue, which is good. |
| Bright enough | BORDERLINE PASS. Mean luminance 0.21. 15% of pixels under 8% luminance. The hero and the lit copper read well. The deep background is dark. Raise the ambient floor to the 12 to 18% in the art direction. |
| Real physics shown, not magic | PARTIAL. See P2. |
| Buildable by a procedural pixel engine | PARTIAL. The hero, clamps, pins and fins are simple shapes plus light: buildable. The leg noise, the grain, the blur, the glass tube and the lightning bolt are not simple parts. See P3. |

### Per-image findings

**P1. `refs/generated/probe_copper_wire.jpg` (hero). Fail as a scale and design target.**
- Size: the hero is about 175 of 752 px tall (23% of the frame). On a 270 px target that is about 63 px. The spec is 24 px (9%). The hero is about 2.6x too large. An engine builder who copies this will draw the hero at the wrong size.
- Visor: the image has two vertical cyan slits. The spec is one horizontal slit, 6 x 2 px, with a 2 x 1 px core.
- Legs: three or four rusty mechanical legs with painterly noise. The spec says four pad feet and simple shapes. The legs are the least buildable part.
- Backpack: a strapped crate with an orange hazard stripe. Fine as a "fab kit". The strap detail is too fine for 12 px width.
- Antenna and amber tip: correct.

**P2. `refs/generated/probe_copper_wire.jpg` (world). Physics notes.**
- The copper "wire" is a round pipe on clamps and posts. Real damascene copper lines are rectangular, cut into a trench in the dielectric, lined with a barrier (Ta/TaN, about 25 to 400 A, most preferred about 100 A in one patent) and capped on top. They are not free-standing pipes. Source: patents [US6040243](https://patents.google.com/patent/US6040243), [US7098537](https://patents.google.com/patent/US7098537), [Wikipedia: Copper interconnects](https://en.wikipedia.org/wiki/Copper_interconnects). Verified by search (patent text, no cross-section drawing).
- The glass tubes with a glowing cyan lightning line are not physical. Electrons in copper drift at a fraction of a mm/s (about 0.07 mm/s per A/mm2, from v = J/(n q), n = 8.5e28 per m3) and are not visible. Source: [HyperPhysics, microscopic Ohm's law](https://hyperphysics.gsu.edu/hbase/electric/ohmmic.html) and [Wikipedia: Drift velocity](https://en.wikipedia.org/wiki/Drift_velocity). Keep cyan as a game licence (L4, "signal light") and say so in the codex. Do not draw it as a literal electron column in a glass tube.
- The QFP-style chip with gold pins at the right is package scale (mm) next to a hero of 1.2 um. In `SCALE.md` tier A, the hero is 12 px and a power wire is about 12 to 40 px. A package with pins cannot share a frame at that scale, except as a far parallax image. Mark it as "package, seen from the side, far layer".
- Bottom foreground "fins": ambiguous. Could be capacitor plates, heat-sink fins or a bump field. Name what it is before the engine builds it.

**P3. `refs/generated/probe_copper_wire.jpg` (buildability). Do not copy these.**
- Film grain and speckle over the whole frame: the engine must use a stable ordered dither, not noise.
- Depth-of-field blur and bloom on far layers: the engine does this with palette fog and a chunky bloom at 480 x 270, not a blur.
- Smooth glass gradients in the tubes: use 3 palette steps.

**Video frames.** Not game art. They are style cues only. Read for mood: warm/cool contrast, thin bright lines on dark, saturated light on near-black.
- `frame_01`: die inside a blue lens circle, tan blocks on dark blue lines. Useful for B2 colour: tan blocks, dark blue channels. Photo, not pixel art.
- `frame_03`: copper-brown zoom blur with green flecks. Useful for the B1 copper ramp. Brown, not orange; the B1 ramp is more saturated than the frame.
- `frame_06`: board with a die and a blue light cone. Navy. Useful for the print-port light.
- `frame_21`: orange-red helical fin stack on black. Useful for B3 hot palette. Very high contrast; the game must keep ambient above black.
- `frame_23`: blue-grey maze of wires seen from above. Useful for B2 plan view. Low contrast; the game needs brighter rails.
- Frames 02, 04, 05, 07 to 12, 22: stock photos, motion blur and flat infographics (yellow transistor icons in 04). No style.
- Frames 13 to 20, 24: talking head, black and white history photos (the Bell Labs team in 18), a burning vehicle, a UFO caption, a green PCB. No style. Do not use.

### Errors found in the docs
1. `ART_DIRECTION.md` names the wrong frames. It says `frame_21` is the blue-grey wire maze and `frame_18` is the orange-red helix. In the files, `frame_23` is the maze, `frame_21` is the helix, and `frame_18` is the black and white Bell Labs photo. Fix the file names.
2. `ART_DIRECTION.md` says frames are "talking head, stock photos and machine renders". Correct, but they are 540 x 960 portrait with the art in the top half only. Crop before use.
3. `LOCKED.md` is empty but the status file lists Phase 2 as open. This is consistent. No fix needed except the blocker in F1.

### Fails (these would mislead the engine builders)
- F1: no locked references at all (credits out). See fixPrompt below.
- F2: probe hero scale, visor and legs. See fixPrompt below.
- F3: probe world physics and buildability notes. Use as mood only.

### Fix prompts
**F1 (no references).** Either top up Higgsfield credits and re-run the batches in `GENLOG.md`, or build script-made reference mockups now, so the engine has targets. Script: `games/hairline/tools/mockups.mjs`, node, writes PNG files at 480 x 270, nearest scaled 4x for viewing. Use only the palettes in `ART_DIRECTION.md` section 3. Make: (1) hero side sheet at 24 px tall, 12 px wide, 1 px outline `#1a1220`, one horizontal 6 x 2 visor `#5ff3ff` with a 2 x 1 core `#e8ffff`, 1 px antenna with a 2 x 2 amber tip, four pad feet; (2) the same hero at 12 x 12 top down and 14 px wide 3D; (3) one B1 side room with a rectangular copper line in a trench, a Ta/TaN barrier line `#2a3238`, a via, a bond pad, rim light `#3fe0ff`; (4) one B2 plan room with VDD gold and VSS teal rails and a via door; (5) one B3 fin canyon with an HfO2 mint skin; (6) the four enemy silhouettes at their sizes (E1 spiky ball 12 px, E2 ring hole 24 px, E3 ray ring from above, E4 orange ball with a tail) and the boss slab tower at 120 px. Save to `refs/generated/mockups/`. Put each on one 480 x 270 canvas with no blur, no grain, one pixel size. Then list the chosen ones in `LOCKED.md`.

**F2 (probe hero).** If regenerating with Higgsfield, use `--style` of the game and this prompt: "Pixel art, one single pixel size, no blur, no film grain. Side view of a small boxy maintenance robot, 12 px wide and 24 px tall at 480x270 scale: cream rounded-square head with ONE horizontal cyan visor slit, a grey box backpack, one thin antenna with an amber tip, four small flat pad feet. 1 px dark outline. Flat colours in 3 or 4 steps per material, no texture noise. Plain dark teal background. Full body, on a flat copper ledge." Reference image: none. Reject any result with two vertical eye slits, rusty textured legs, or a hero taller than about 10% of the frame height (the spec is 9%).

**F3 (probe world).** Do not regenerate to fix this. Instead, in `docs/DECISIONS.md` record: the probe is mood only (palette, rim light, teal vs copper). Wires are rectangular lines in a trench with a barrier and a cap. Cyan "electron" light is a game licence, drawn as a thin line, not a glass tube. Packages appear only as far parallax. Name the foreground fins.

### What could not be checked
- No locked images exist, so hero consistency across views, enemy distinctness, biome distinctness and boss design were not reviewed.
- No animation clips exist.
- Web search gave patent text and general physics pages only. No cross-section diagram was found. Barrier thickness figures are from one patent range, not a standard.

## Round 2: engine critics (recorded late, in the audit of 2026-12-03)

Three critics reviewed the round 2 engine build (core, render, light, phys, anim, tools, views) against the locked fal references and the specs. Only the scores were kept. The full reports were not saved in the repo, so the reasons below are from `docs/AUDIT.md`, not from the critics' own text.

| Critic | Score (of 10) | Verdict |
|---|---|---|
| Style (look against the locked references) | 5.5 | FIX |
| Performance | 6 | FIX |
| Spec (against `openspec/changes/hairline/specs/`) | 5.5 | FIX |

- No critic passed the build. The round ran on a weaker model, and the user asked for a full audit. Round 3 is that audit.
- What the scores match in the audit: style 5.5 matches look findings L1 to L7 (hero blob, full-area dither, flat side view, grey bloom). Perf 6 matches E1, E5 and E6 (ladder input, occluder upload each frame, per-frame garbage). Spec 5.5 matches section 1 of the audit: the page is a tech demo and no slice content exists.
- Not checked in round 2: a real GPU, a phone, frame time, sound.

## Round 3: lead audit (2026-12-03)

Reviewer: the lead, by hand. Full text: `docs/AUDIT.md`. Method: ran every test, ran the game in Chrome, looked at frames next to the locked references, read the docs and the round 2 scores.

### Verdict: FIX. The engine is a base. It is not a game yet.

### What passed
- 13 node suites pass (173 checks). 6 browser checks pass in SwiftShader (render, light, anim, views, tools, descent).
- The derived numbers in `SCALE.md` sections 2, 5 and 6 were re-computed and are correct.
- The descent module works alone.

### Findings (ids as in AUDIT.md)

| Area | Ids | Short form |
|---|---|---|
| Docs | D1 to D6 | Status, LOCKED.md, the art tool, the task list, the hero spec and the round 2 record were stale. |
| Premise and facts | P1 to P5 | Scribe lane and bond wires in one place. Open space in a solid chip. A powered 6 nm machine. The wrong source for the alien claim. A few numbers unverified. |
| Engine bugs | E1 to E8 | The quality ladder is fed the frame interval. `__hl` in normal play. No pause on context loss. The game does not use the descent. Occluder upload every frame. Per-frame garbage. Two copies of hit stop and trauma. `setSeed` untested. |
| Look | L1 to L7 | The hero is a 12 x 22 px blob (worst gap). Full-area checker dither. Flat side view. Grey bloom. Mixed outlines. Dark plan floor. Hero lost in the solid view. |

### Decisions
A1 FA lab premise. A2 hero 20 px wide (24 px in tier C). A3 hero follows `hero_sheet.jpg`. A4 dither only in step bands. A5 descent keeps the 20x and 10x hops. A6 tier change only at a print port. Recorded in `docs/DECISIONS.md`.

### Follow-up in round 3
- Docs truth-up (D2 to D6, P1 to P5, A1 to A6): done on 2026-12-03. See `CHANGELOG.md`. Checked by search in that pass: FOUP 25 wafers, scribe lane 60 to 80 um, JESD78 levels, C4 bump size, FA practice, FIB deposition size, Corso 1997. Still unverified: listed in `SCALE.md` section 7.
- Engine and look fixes: `openspec/changes/hairline/tasks.md` section 10. Open when this entry was written.
- Next critic round: after the fixes, against the locked fal set and the updated specs.

### What could not be checked
A real GPU, a phone, frame time on an integrated GPU, sound, touch, motion sensors.

## Round 3, integration check (2026-12-03)

Reviewer: the integrator agent. This is a check of the fix workflow, not a critic round. Method: ran every node suite and every browser script, played the normal page for 30 s with keys and one port descent, read the code for E1 to E8, and looked at fresh 3x frames next to `anchor.jpg`, `topdown.jpg`, `transistor3d.jpg` and `hero_sheet.jpg`. Frames: `refs/round3/`.

### Verdict: KEEP the round 3 changes. Look needs a second pass.

### Tests
- Node: 13 suites, 215 checks, all pass.
- Browser (SwiftShader): render 24, light 44, anim 10, views 19, descent.game 10, tools 6, descent 5 frames. All pass.
- Live page: no page error. The quality stayed at 9 draw calls a frame for 30 s (Low is 7).

### Findings
| Id | Status | Note |
|---|---|---|
| E1, E2, E3, E5, E6, E7, E8 | fixed | Each has a named test. See `STATUS.md`. |
| E4 | fixed, one part open | No lead-in shot of the hair (A5). |
| L1 | fixed, small gaps | The hero matches the sheet in the three views and in the descent. |
| L2 | partly | Side 1, plan 44, solid 10 checker patches of 480. |
| L3 | partly | No lit stage top, far pillars navy. |
| L4 | fixed | Halos are cyan. |
| L5 | partly | Some pieces have no outline mask. |
| L6 | partly | Slate floor, orange frame, ragged shadow blobs. |
| L7 | fixed, small gaps | Cold slab, square plates. |

### Look scores (the look agent's own, strict)
Side 6.5, plan 6.5, solid 6. The integrator agrees that none of the three matches its reference yet. Round 2 scored style 5.5.

### Breaks found and fixed in this check
- The descent still drew the void stand-in hero and said "CARRIER 60 nm". It now draws the real rigs and the A2 sizes.
- The pixel font drew W as H and u as v.

### What could not be checked
A real GPU, a phone, frame time on an integrated GPU, sound, touch, gamepad, motion sensors. `openspec validate` (the CLI is not installed).


## Round 4, integration check (2026-12-03)

Reviewer: the integrator agent. This is a check of the round 4 workflow, not a critic round. Method: ran every node suite and every browser script, stepped 30 s of play with keys in each view under `?test`, and looked at fresh 3x frames next to `refs/round3/`, `anchor.jpg`, `topdown.jpg`, `transistor3d.jpg` and `hero_sheet.jpg`. Frames: `refs/round4/` (`side_3x.png`, `plan_3x.png`, `solid_3x.png`, `hero_6x.png`, `descent_strip_*.png`).

### Verdict: KEEP the round 4 changes. No view is worse than round 3. Nothing was reverted.

### Tests
- Node: 14 suites, 250 checks, all pass.
- Browser (SwiftShader): render 26, light 96, views 21, side 12, anim 10, tools 6, descent.game 10, descent 5 frames, descent.strip 6. All pass.
- 30 s of stepped play in each view: no console error, 8 draw calls in every frame (Low is 7).

### Views against round 3 and the references
| View | Against round 3 | Still differs from the reference |
|---|---|---|
| Side | Better: copper back layers in place of navy pillars, a stepped beam, a lit stage top, a hero with a bezel and no halo spray. | The drum shows stepped light circles. No glow clusters at the deck line, no pipes under the deck. |
| Plan | Better: a standing hero, a flat grey-violet floor, hard shadows, no light blobs. | Shadows are about 10 px (20 to 30 in the reference). The frame top has no stepped ledge. |
| Solid | Better: the whole stack in the frame, a warm slab, clean channels, limbs that read. | The slab is taupe, not gold. Plates have square corners. The hero has no top face. |
| Descent | Better: the hair lead-in, no flash, no label overlap, detail that grows in. | Hop 2 is a stub. |

### Breaks found and fixed in this check
- The lighting module kept old ramp rows after `setPalette` when the row count was the same.
- The lead-in was squeezed into the 180 ticks of the first descent. It has its own 84 ticks now.
- In the solid view a hero that walked off the slab fell for ever.
- A platform and the pattern cache crossed the beam of the side lamp.

### What could not be checked
A real GPU, a phone, frame time on an integrated GPU, sound, touch, gamepad, motion sensors. `openspec validate` (the CLI is not installed).


## Round 4, critic review (2026-12-03)

Reviewer: the art critic agent. No code was changed. Compared: the locked set in `refs/locked/` (not `F1.jpg`), `refs/round3/`, `refs/round4/`, and fresh frames taken in this review from `/hairline/?test&scale=3&view=side|plan|solid&quality=high` (Chromium, SwiftShader, 1440 x 810). The fresh run also walked the hero in each view (right, left, up, down, a jump, the stage) and ran the first descent in the game from port P1 (11 frames, ticks 10 to 290). No page error.

### Are the saved frames honest?
Yes, with one note. The fresh `side`, `plan` and `solid` frames differ from `refs/round4/*_3x.png` in 0.3 %, 0.2 % and 0.7 % of pixels. The differences are motes, the portal pulse and the hero. The note: `solid_3x.png` shows the hero facing the camera with the visor. At spawn the live solid view shows the hero's back: a blank cream box with two slots. The saved frame is the better pose, not the first thing a player sees. The descent strips match what the game plays.

### Scores (10 means a player cannot tell it from the reference style)
| View | Round 3 | Round 4 | Reference |
|---|---|---|---|
| Side | 6.5 | 7.0 | `anchor.jpg` |
| Plan | 4.5 | 6.0 | `topdown.jpg`, `topdown_mood.jpg` |
| Solid | 6.0 | 6.5 | `transistor3d.jpg` |
| Hero | 5.5 | 6.5 | `hero_sheet.jpg` |
| Descent | not scored | 5.5 | the three views it joins |

No view reaches 8. All four scored views are better than round 3. The gains are composition and cleanliness (no checker blobs, no grey bloom, a real stage light, a standing hero in the plan view). What is still missing in every view is light: the references are lit pictures, and the game is mostly flat fills.

### Side (7.0)
1. Depth does not separate. The far pillars, the mid machines and the hero's floor are the same copper at the same value, and the hero spawns in front of a brown pillar. In `anchor.jpg` the far columns are dark teal-brown and fade into the back wall. Fix: tint each back layer toward the wall colour (far layer about 70 % wall teal, mid layer about 40 %) and drop its contrast, so only the play layer is full copper.
2. The back wall is one flat teal. The anchor has a green-teal gradient, brighter behind the stage, with thin dark circuit lines on it. Fix: a 4-step vertical and radial ramp centred on the beam, and 1 px trace lines in the darkest wall step.
3. No glow clusters and few motes. The anchor has soft blue orbs piled along the deck line and about 60 bright specks. The game has about 8 specks. Fix: 10 to 14 round cyan sprites (6 to 14 px, two flat alpha steps) behind the deck edge left and right of the stage, and raise the mote count to 40 or more with 3 sizes.
4. The stage is a box, not the anchor's wide round drum. The lit top is a thin ellipse, 6 px tall, and the light does not spill on the drum's side or on the hero. Fix: a rim ring and an inner disc on the top (three ellipses, as in the anchor), a warm top-edge highlight band on the drum side, and warm rim pixels on the hero while inside the cone.
5. Nothing under the deck. The anchor shows dark pipes, struts and bolts below the floor line. The game shows two rows of black windows. Fix: replace the lower window row with a dark under-deck layer of pipes and brackets in the two darkest copper steps. Also give the wall lamps (the cyan capsules) a 1-step cyan spill on the pillar around them. Now they are stickers.

### Plan (6.0)
1. The floor has no light at all. Round 3 had an ugly pool; round 4 removed it and put nothing back. `topdown.jpg` has a soft value change across the floor, and `topdown_mood.jpg` has a warm pool on the hero. The 8 cyan wall lamps light nothing. Fix: a 3-step ramp on the floor, lightest near the centre, a short cyan wedge on the floor in front of each wall lamp, and a warm 2-step pool (radius about 40 px, hard edge, no checker) under the hero.
2. Shadows are too short. The top wall and the blocks cast about 8 to 10 px. In `topdown.jpg` the top wall's shadow covers about 15 % of the floor and the right wall's a wide diagonal band. Fix: shadow length 24 to 30 px for the frame and blocks, one direction (down-left), drawn as one flat darker floor step.
3. The frame is flat saturated orange. The reference frame is darker brick copper built from bevelled tiles in three tones, with a stepped inner ledge. Fix: shift the frame one ramp step darker and redder, give every tile a light top-left edge and a dark bottom-right edge, and add a 4 px inner ledge in a darker step along the floor edge.
4. Traces are too loud. They are 3 px, bright orange, with 7 px pads at every end. The reference has 1 to 2 px dark red-copper lines with small dots and a few glints. Fix: 2 px traces one step darker, 4 px pads, and a 1 px lighter glint on about one segment in five.
5. Hero and props sit on the floor without weight. The hero's shadow is a small dark wedge, the pickups and ports have none, and the floor has no specks. Fix: a hero shadow the size of the body offset down-left to match item 2, the same for pickups and port rings, and 30 or so 1 px dust specks on the floor as in the reference.

### Solid (6.5)
1. The hero is a flat front view pasted on an isometric world. No top face, no side face. In `transistor3d.jpg` the head shows its top, front and side. At spawn the player sees the blank back. Fix: draw the solid rig as a true three-quarter box (2 px lighter top face, 3 px darker side face on head and torso) for the four facings, and spawn facing the camera.
2. The slab is taupe-brown and matt. The reference deck is pale gold-olive, lit, with a glossy streak and navy side panels. Fix: move the deck top to the light olive-gold step, add one diagonal lighter streak band across it, and keep the sides navy with a lighter top lip.
3. The stack is flat orange with square corners. The reference plates are gold with a bright rim, rounded corners, round raised rivets and thick teal glass between plates. Fix: cut 3 px corners on each plate, add a 1 px highlight on the near top edges and a lighter centre patch on the top plate, draw rivets as 3 px discs with a shadow pixel, and make the teal gaps 2 px taller with a bright core line.
4. Wires are flat ribbons. The reference wires are raised glowing tubes, lighter in the core, and they tint the deck beside them. Fix: a white-cyan 1 px core, a 1-step cyan tint on the deck 2 px each side (flat, no checker), and a visible drop where a wire goes over the slab edge.
5. The light on the deck does not read. The tan half-disc under the stack looks like a stain, its edge is dithered, and the hero's shadow is a few pixels. The background is diagonal stripes; the reference is a teal gradient with motes. Fix: make the pool a clean ellipse in the light deck step with the stack's shadow cut out as one hard shape, give the hero a shadow as wide as the body, and replace the stripe background with a 4-step teal ramp and 20 or more motes.

### Hero (6.5)
1. The side-view visor is small. It is about 8 x 5 px in a dark box. On the sheet the three-quarter visor fills most of the face and has a brighter core. Fix: side visor 11 x 7 px, 1 px dark bezel, 2 px lighter core bar.
2. The antenna tip does not glow. Audit A3 asks for an amber tip so the hero reads at small size. Round 3 had a cyan ball (wrong colour); round 4 has plain copper. In the plan view facing down the pipe is a straight stub with no bend. Fix: a 2 x 2 amber-white tip with a 1 px amber halo in all views, and draw the bend toward the viewer as a lighter end-cap in the down facing.
3. Legs and shadow sides are grey. The sheet has cream legs with brown soles and warm brown shadow steps. The game has dark grey legs and grey-beige shading, which reads as a different material. Fix: remap the hero's two shadow steps to the warm brown ramp, cream legs, a 1 px brown sole.
4. Arms do not read. On the sheet the arms are clear tubes with a cuff band and gripper hands. In idle the side arm is a striped patch, and in the plan and solid front views the arms merge with the torso. Fix: a 1 px dark gap between arm and torso, a 2 px darker cuff, a 2 x 2 gripper in a darker tone.
5. Black outline and no rim light. The sheet has no black line, and the anchor shows a warm rim on the hero. Fix: outline in the darkest brown of the cream ramp instead of near-black, and a 1 px light rim on the side that faces the nearest light.

### Descent (5.5)
1. The colours of the descent are not the colours of the rooms. The plan tier in the descent is gold wires on navy with violet. The room it lands in is copper on grey-violet. The solid tier in the descent is tan beams with magenta and blue blocks; the solid room is an orange stack on a brown slab. Magenta is not in the palette. Fix: draw each descent tier with the palette of the room it ends in (`paletteFor` the target biome), and remove magenta.
2. The end is a hard cut. At the last tick the dense wire field is replaced by the plan room with no shared shape. Fix: make the last 20 ticks zoom into one cell of the wire field that has the room's outline (the octagon frame), then cross-print it.
3. The hair does not read as a hair. It is a brown disc with a camouflage patchwork. Fix: draw overlapping cuticle scales in rows that follow the curve, two brown tones and a light edge, and a soft highlight band on the upper left.
4. The middle of hop 1 is a flat orange hexagon field for about 40 ticks, and the hero shows stripe artefacts while it is drawn there (ticks 120 to 190). It looks like another game. Fix: shade the grains with three copper steps and dark grain boundaries, keep the far wall teal visible at the edges, and draw the hero from the normal rig with no line effect unless the effect is clearly a print animation.
5. Hop 2 is a stub, and the text panels cover about a third of the frame. Fix: build hop 2 to the same standard as hop 1, or do not show it. Shrink the top-left panel to two lines and let the scale rail fade to 60 % when the tier card is up.

### Regressions from round 3
- Plan: the floor now has no lighting. Round 3's pool was ragged, but it was light. Round 4 is flat-lit.
- Side: the back layers lost their value separation. Round 3's navy pillars were the wrong colour but stood behind the play layer. Round 4's copper back layers sit at the play layer's value. There are also fewer motes.
- Solid: the hero's ground shadow shrank from a body-wide shape to a few pixels. The wire glow on the deck is gone. The tan half-disc with a dithered edge is new and reads as a stain.
- Hero: the side visor is smaller than in round 3, and the glowing antenna tip is gone (round 3 had one in the wrong colour).
- None of these makes a view worse overall than round 3.

### What to do first
Light before detail: the floor light in the plan view, layer tinting in the side view, the three-quarter hero in the solid view, and the room palettes in the descent. Those four changes are worth about one point each.

### What could not be checked
A real GPU, a phone, sound, touch, gamepad, motion. Motion was judged from still frames stepped in `?test`, not from live play.
