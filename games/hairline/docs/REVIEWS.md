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


## Round 5, integration check (2026-12-03)

Reviewer: the integrator agent. This is a check of the round 5 workflow, not a critic round. Method: ran every node suite and every browser script after the wiring, stepped 30 s of play in each view (plain `?test` with keys, `?test&play` with the bot), ran the normal page for 30 s with real keys, and looked at fresh frames next to `refs/round4/`, `anchor.jpg`, `topdown.jpg`, `transistor3d.jpg`, `hero_sheet.jpg`, the four enemy images and `boss_latchup.jpg`. Frames: `refs/round5/` (`side_3x.png`, `plan_3x.png`, `solid_3x.png`, `hero_6x.png`, `enemies_6x.png`, `descent_strip_*.png`, `hud_*.png`, `touch_*.png`).

### Verdict: KEEP the round 5 changes. No view is worse than round 4. Nothing was reverted.

### Tests
- Node: 24 suites, 571 checks, all pass.
- Browser (SwiftShader): play 59, audio 88, light 96, render 26, views 21, side 18, ui 16, anim 10, solid 10, descent.game 10, plan 9, tools 6, descent 5 frames, descent.strip 6. All pass.
- `QUIET_URL=http://localhost:8765 node qa/arcade/quiet.mjs --only=hairline`: 35 of 35. Without `QUIET_URL` the script looks for port 8912 and fails to connect.
- No test was edited in this check.

### Play
| Run | Draw calls | CPU build time of a frame (ms, median / p95 / max) | Whole frame in SwiftShader at 3x with the test readback (ms, median) | Result after 1800 ticks |
|---|---|---|---|---|
| Side, plain | 8 | 0.5 / 1.1 / 5.4 | 116 | no error |
| Side, play with the bot | 8 | 0.6 / 1.0 / 2.8 | 116 | 3 kills, Integrity 71 |
| Plan, plain | 8 | 0.5 / 0.9 / 3.3 | 90 | no error |
| Plan, play with the bot | 8 | 0.5 / 1.1 / 9.9 | 92 | 3 kills, Integrity 86 |
| Solid, plain | 8 | 0.7 / 1.3 / 4.8 | 322 | no error |
| Solid, play with the bot | 8 | 0.8 / 1.5 / 6.7 | 325 | 1 kill, Latch-up at 324 of 900, Integrity 53 |

- 300 frames each, one frame every 6 ticks. The sim costs about 0.05 ms a tick (the largest tick was 4.8 ms).
- The normal page at 1280 x 720 (scale 2), 30 s with real keys: no console error, no page error, no `__hl`. In SwiftShader a frame takes about 117 ms (9 frames a second). This is a software number; no GPU was measured.
- The only console lines were Chromium's "GPU stall due to ReadPixels" warnings from the test readback.

### Views against round 4 and the references
| View | Against round 4 | Still differs from the reference |
|---|---|---|
| Side | Better: grey-teal back layers that stand behind the copper play layer, a lit back wall with trace lines, glow clusters at the deck line, about 60 motes, pipes under the deck. | The stage is still a box with a lit top, not the wide round drum of `anchor.jpg`. |
| Plan | Better: a lit floor zone, long shadows to the lower left, cyan wedges at the wall lamps, a tiled darker frame, thin dark traces. | The warm pool under the hero is two flat orange discs and is louder than the pool in `topdown_mood.jpg`. |
| Solid | Better: a three-quarter hero with a top face, a pale gold deck with a streak, plates with cut corners and rivets, wires with a bright core, a teal backdrop with motes. | The hero's body and legs are short under the head. With its back to the camera the hero is a blank cream box. |
| Hero | Better in the side view (larger visor, amber antenna tip, cream legs). | Arms still merge with the torso in the plan view. |
| Descent | Better: each tier has the colours of the room it ends in, the hair has cuticle scales, the zoom ends inside the plan room, the text panel is two lines. | Hop 2 (solid to lattice) is still a stub. |
| Enemies | New. Killer particle, via void, hot carrier and SEU strike read as four shapes. | The killer particle is 12 px wide and its spikes are hard to see. The hot carrier is a teardrop, not the comet with a flame tail. Only the killer particle was redrawn to its image. |
| Latch-up | New. The stack of the solid room with a vent glow, rings and arcs. | `boss_latchup.jpg` is a tower on legs with a fire under it. The boss has no rig of its own in the room. |

### What could not be checked
A real GPU, a phone (touch was emulated in Chromium), a gamepad, the sound by ear, motion sensors. `openspec validate` (the CLI is not installed). The scripted run through the page does not beat Latch-up.



## Round 5, critic review (2026-12-03)

Reviewer: the critic agent. No code was changed. Compared: the locked set in `refs/locked/` (not `F1.jpg`), `refs/round4/`, `refs/round5/`, and fresh frames taken in this review from `/hairline/?test&scale=3&view=side|plan|solid&quality=high` (Chromium, SwiftShader, 1440 x 810). The fresh run also walked the hero in each view, played a short fight in each view on `?test&play&start=1&view=...&scale=3&quality=high&seed=3` with scripted input (walk to the nearest foe, needle every 12 ticks in range, roll away from an attack; no bot), and ran the first descent in the game from port P1 (13 frames, one every 20 ticks). No page error and no console error. The fresh frames were not saved in the repository: this review may edit only this file.

### Are the saved frames honest?
Yes. The fresh `side`, `plan` and `solid` frames are the same as `refs/round5/side_3x.png`, `plan_3x.png` and `solid_3x.png` pixel for pixel (0 pixels differ). The solid frame now shows the spawn pose, so the round 4 note is closed. The descent in the game matches `descent_strip_0` and `descent_strip_1`. Three notes:
- `play_*.png` were taken at scale 2 on Low. They are proof of the run, not of the look.
- No saved picture shows an enemy attack as it lands, a hit on an enemy, or a Latch-up ring. `enemies_6x.png` shows the enemies at rest. The weak parts of the fight are not in the saved set.
- `enemies_6x.png` shows the killer particle at 6x. On the page it is 12 px wide and smaller than the hero's head.

### Scores (10 means a player cannot tell it from the reference style; for play, Dead Cells is 10)
| Item | Round 4 | Round 5 | Reference |
|---|---|---|---|
| Side | 7.0 | 7.5 | `anchor.jpg` |
| Plan | 6.0 | 6.5 | `topdown.jpg`, `topdown_mood.jpg` |
| Solid | 6.5 | 7.0 | `transistor3d.jpg` |
| Hero | 6.5 | 7.0 | `hero_sheet.jpg` |
| Descent | 5.5 | 6.5 | the three views it joins |
| Enemies | not scored | 5.0 | the four enemy images, `boss_latchup.jpg` |
| Play | not scored | 4.5 | Dead Cells |

No item reaches 8. Each look score is up by half a point to one point. The look is now ahead of the play: the rooms are close to their pictures, and the fight in them is hard to read.

### What the scripted fights showed
| View | Ticks | Result | What was seen |
|---|---|---|---|
| Side | 294 | 2 kills, Integrity 90 | The killer particle's tell is clear: a red ring and a red dashed aim line. Each small enemy died in 3 needle hits (about 30 ticks) and was hidden behind the hero for most of that time. |
| Plan | 104 | 2 kills, Integrity 55 | The SEU wind-up, the killer particle's dash and the hot carrier's wind-up all started inside 15 ticks. The hero lost 45 Integrity in under 2 seconds. The SEU mark is a 1 px pink circle. |
| Solid | 959 | 1 kill, hero dead, Latch-up at 708 of 900 | The Latch-up ring took Integrity while almost nothing showed on the deck (see Play 1). The hero rolls as a plain cream cube. |

The script did not use the mirror or the flask, and it did not reach a power cycle. Those are not judged here.

### Side (7.5)
1. The back wall light is two hard discs. A large circle around the lamp and a second one at the left meet in a sharp arc, about 190 px across each. `anchor.jpg` has a soft green-teal column that is brightest behind the stage. Fix: replace the discs with a vertical band about 120 px wide under the lamp, 3 flat steps, with the step edges broken by a 2 px ordered dither, and no second disc.
2. The lamp cone is two stacked flat trapezoids with a hard corner where they meet. Fix: one cone, 3 steps of alpha from the lamp down, the lowest step ending on the stage top so the cone and the lit ellipse join.
3. The stage is still a box with a thin lit ellipse (about 6 px tall), and it has the same value as the deck. In the anchor the drum is the brightest thing in the frame and three rings wide. Fix: make the top face 12 to 14 px tall with a rim ring, a mid ring and an inner disc, and raise the drum side one ramp step above the deck in the cone.
4. The motes have square dark-teal halos, so each one reads as a sticker of 5 x 5 px. The glow orbs at the deck line are small (about 6 to 10 px) and all one blue. Fix: drop the halo square for a plus shape of 1 px arms, and pile 3 to 4 orbs of 10 to 16 px with a lighter top-left pixel pair left and right of the stage.
5. The left tower and the platforms are at full saturated orange and pull the eye away from the hero, who spawns in front of a grey pillar next to it. The anchor frames the hero with the darkest values at the edges. Fix: take the left tower one ramp step darker, lower the platform top highlight by one step, and add 1 px of warm rim on the hero's lamp side inside the cone.

### Plan (6.5)
1. The light on the floor is a stack of hard shapes: a lit octagon, shadow blocks and teal wedges, all with stair-step edges of 4 px. The floor reads as patchwork. `topdown.jpg` has one shadow shape per wall and a calm floor. Fix: cut the lit zone to one step of difference from the base floor, draw diagonal shadow edges at 1 px steps, and join the top wall shadow and the block shadows into one flat shape.
2. The warm pool is two flat orange discs (about 80 px and 40 px across) in the frame's own colour. It is the loudest thing on the floor and it hides the hero's shadow, which is now a brown wedge on orange. Fix: one disc of radius 30 px in a floor step that is tinted warm, not in copper, and the hero's shadow in the dark floor step on top of it.
3. The cyan wedges at the wall lamps are dark teal trapezoids that sit on the shadow. They look like floor tiles, not light. Fix: draw them after the shadows, one step lighter than the lit floor, 16 px long, and let them fade with a dithered last row.
4. The hero does not read from above when it faces up or left: a cream box with one dot. The arms still merge with the torso and the legs are 2 px sticks (round 4 Hero 4, still open). Fix: a 1 px dark gap between arm and body, legs 3 px wide with a brown sole, and a 2 px visor glow on the floor in front of the hero so the facing reads from behind.
5. The frame is better but each tile is the same. The reference frame has large corner blocks, a stepped inner ledge and fewer lamps. The HUD panel also covers the top-left corner lamp. Fix: add a 4 px darker inner ledge along the whole floor edge, make every third tile a wide one, and move the top-left lamp 60 px down the diagonal, clear of the HUD.

### Solid (7.0)
1. The hero is small and squashed. It is about 22 x 30 px, the body and legs are a 10 px lump under the head, and next to a stack 135 px wide it reads as a pawn. In `transistor3d.jpg` the hero is about half the height of the stack and its body is as tall as its head. Fix: body and legs 14 to 16 px under a 16 px head, legs as two separate blocks with a 1 px gap, hero height about 36 px.
2. With its back to the camera, and in a roll, the hero is a blank cream cube with two dots. Fix: a back panel with a dark port and four rivets (as on `hero_sheet.jpg`, back view), the antenna always drawn, and a roll that shows the visor edge once per turn.
3. The slab has almost no side. The reference deck is a thick block with navy side panels and bolts. Here the side is a thin dark channel, so the deck reads as a card. Fix: a side face 14 to 16 px tall in navy with a lighter top lip, panel seams every 60 px and a rivet per panel.
4. The light on the deck is still shapes, not light: a flat peach half-disc and diagonal peach streaks at the lower left that look like camouflage. The backdrop is three hard ellipses. Fix: keep one streak band, 2 steps, running the length of the deck; shrink the pool to the area in front of the stack; and replace the ellipses with a vertical 4-step ramp with dithered step edges.
5. The stack is close, but it is orange where the reference is gold, the teal layer is thin, and the wires do not tint the deck. Fix: move the plate top one step toward yellow, make the teal sheet 6 px tall with a bright core line, and add a 1-step cyan tint 2 px each side of every wire. Also remove the small grey box in the lower left corner in play (STATUS item 7, still there).

### Hero (7.0)
1. The side view is good and the other two are behind it. Side: large visor, amber tip, cream legs. Plan and solid: see Plan 4 and Solid 1 and 2. Fix those three before any more side work.
2. The outline is still near-black in every view, and there is no rim light. Round 4 Hero 5 is still open. Fix: outline in the darkest brown of the cream ramp, and a 1 px light rim on the side toward the nearest lamp.
3. The antenna does not read as a pipe with a bend outside the side view. In the solid view it is an orange wedge that looks like a flame. In the plan view it is a stub. Fix: 2 px pipe, 4 px up, 4 px forward, a dark collar at the base, the amber tip as the last 2 x 2 px, in all facings.
4. The needle attack has no shape. The swing is a thin cyan bar with a red tick, drawn for a few frames, and the arm barely moves. Fix: a 3-frame arc of 2 to 3 px in white-cyan that follows the tip, a body lean of 2 px into the hit, and a longer third hit with a larger arc.
5. Hurt and stun have no pose that reads. In the stun frame the hero stands as in idle. Fix: a 2-frame white flash on the whole rig when hit, a knocked-back lean, and for stun a visor that blinks dark with two small marks over the head.

### Descent (6.5)
1. Hop 2 (solid to lattice) is still a stub. It ends in a field of dots with a card, and no room. Fix: build the lattice room, or cut the hop from the slice.
2. The middle of hop 0 is still weak. For about 60 ticks the frame is one brown hair edge and then a field of flat orange hexagons. The hair has scales now, but the grain field has two flat tones and no grain boundaries. Fix: three copper steps per grain picked by grain id, a 1 px dark boundary, and the teal far wall kept at the frame edge until the wire field shows.
3. The wire field is saturated orange bars around grey-violet cells. It is the loudest picture in the whole game, and louder than the plan room it turns into. Fix: draw the wires in the plan frame's darker brick copper and add a 1 px light top edge and a dark bottom edge, as the room's tiles have.
4. Hop 1 ends in a hard swap. The solid room first shows as a small picture in a dark rectangle on the plan floor, then a navy void replaces the plan room. Fix: zoom into the port ring until it fills the frame, and print the deck inside the ring's outline, as hop 0 does with the octagon.
5. The scale rail and its box cover the right 15 percent of the frame for the whole descent, and the top-left panel repeats the same numbers. Fix: one rail, 40 px wide, at 60 percent strength, and the panel only on the first and last 40 ticks.

### Enemies (5.0)
1. Latch-up is not the boss of `boss_latchup.jpg`. The picture is a tower on legs with a fire under it and lightning around it. The game shows the room's stack with a black box and a red disc at its foot. Fix: give the boss its own rig: a 4-layer tower about 100 px tall on 3 legs, a hot core window that grows with `boss.gain`, and arcs of 2 px with a white core.
2. The killer particle is too small. It is 12 px across, and its spikes are single pixels. In `enemy_killer_particle.jpg` it is a spiked ball about the size of the hero's head. Fix: 18 to 20 px across, 8 spikes of 3 px, a pink glint on the lower half, and a dark outline so it shows in front of the grey pillars.
3. The hot carrier is a teardrop that points down, like a map pin. It does not say which way it will fly. Fix: a round white-orange head of 8 px and a tail of 10 to 14 px that trails behind the direction of motion, 3 flat steps, no flame shapes.
4. The SEU strike is a brown hub with pink spokes. `enemy_seu_strike.jpg` is a bright ring with a white core and rays. It also uses pink, which the palette note in `LOCKED.md` leaves open. Fix: decide the colour (violet ramp, as RIG.md says), then draw a 3 px bright ring, a white core and 8 thin rays, with the strike mark in the same colour.
5. The via void is the best of the four, but it is idle art: a ring with a black hole. The reference has tendrils. No enemy shows damage. Fix: 3 to 4 tendrils of 1 px that sway, a rim that cracks at half hp, and for every enemy a 2-frame white flash and a 2 px recoil on each hit.

### Play (4.5)
1. The Latch-up ring cannot be seen. The ring zone grew from radius 28 to 52 and took Integrity, and the frame showed about ten orange specks on a peach deck. This is the main attack of the boss. Fix: draw the ring as a solid band 3 px wide in red-white with a dark 1 px edge, on the floor plane, above the deck light; the tell as a filled red disc that grows at the vent for the whole wind-up.
2. A hit on an enemy gives almost no picture. There is hit stop and a small red bar, but no spark, no flash on the enemy, no number, and a small enemy is behind the hero while it is hit. Fix: a 6-frame white-cyan spark of 10 to 14 px at the contact point, the enemy flash and recoil of Enemies 5, 3 to 5 scrap chips on a kill, and draw small enemies in front of the hero.
3. Enemies attack together and without order. In the plan room three attacks began inside 15 ticks. Dead Cells lets a player read one threat at a time. Fix: an attack token: one enemy in wind-up at a time on screen (two from the second room), 30 ticks or more between two wind-ups, and no wind-up in the first 90 ticks after the hero enters a room.
4. The tells differ in strength. The killer particle's red ring and aim line are clear. The SEU mark is a 1 px pink circle that is lost on the lit floor, the via void's wind-up shows only two small orange discs, and the hot carrier's wind-up shows nothing that stands out. Fix: one tell language for all: a red-white flash on the enemy at the start of the wind-up, a filled danger shape on the floor (line, disc or cone) at 2 steps of alpha, and a white frame on the last 4 ticks before the attack.
5. The HUD is clean but says too little for a fight. There is an Integrity bar with a damage trail, two flasks, the tier tag, cells, scrap and a boss bar with pips. There is no sign of the roll or the mirror being ready, no boss gain meter (the fight is about loop gain), no stun or slow mark on the hero, and the "CODEX: NEW ENTRY" banner sits in the play field during a fight. Fix: a gain meter under the boss bar that turns red near 1, a status icon next to the Integrity bar for stun and slow, a 2 px flash of the screen edge on damage, and the codex banner in the HUD row, not over the room.

### Regressions from round 4
- Solid: the hero is smaller and squatter. It was about 25 x 37 px with clear legs and a large front visor; it is now about 22 x 30 px with a lump for a body. The three-quarter head is a gain. The proportion is a loss.
- Solid: diagonal peach streaks on the lower left of the deck are new and read as noise. The grey box in the lower left corner in play is new.
- Plan: the clean flat floor of round 4 is gone. The lit zone, the long shadows and the wedges all have coarse stair-step edges, and the floor is busier than `topdown.jpg`.
- Plan: the hero's dark ground shadow, which read well in round 4, now sits inside an orange disc and is hard to see.
- Side: the back wall has two hard light discs that round 4 did not have. Round 4's wall was flat, which was wrong, but it had no false shapes.
- Side: the motes have square halos. Round 4 had few motes, but each was a clean point.
- Descent: none found.
- None of these makes a view worse overall than round 4.

### What to do first
Read before polish. The four changes that are worth the most: the Latch-up ring and one tell language (Play 1 and 4), hit feedback on enemies (Play 2), the attack token (Play 3), and the solid hero's proportions (Solid 1). After those, the boss rig (Enemies 1) and the plan floor (Plan 1 and 2).

### What could not be checked
A real GPU, a phone, sound by ear, touch, gamepad, motion. Motion and timing were judged from frames stepped in `?test`, not from live play at 60 frames a second. The mirror, the flask, the well taps and a power cycle were not used by the script. Latch-up was not beaten.



## Round 6, integration check (2026-12-03)

Reviewer: the integrator agent. This is a check of the round 6 workflow, not a critic round, and the parts are not scored here. Method: ran every node suite and every browser script after the wiring and the arcade work, ran `qa/arcade/machines.mjs` and the quiet check, stepped 30 s of play in each view (plain `?test` with scripted keys, `?test&play&start=1&seed=3` with the bot at skill 0.9), ran the normal page for 30 s with real keys and mouse clicks, and looked at fresh frames next to `refs/round5/`, `anchor.jpg`, `topdown.jpg`, `transistor3d.jpg`, and the round 5 critic's list. Frames: `refs/round6/` (`side_3x.png`, `plan_3x.png`, `solid_3x.png`, `hero_6x.png`, `enemies_6x.png`, `descent_strip_*.png`, `hud_*.png`, `play_*_tell_3x.png`, `touch_*.png`, `arcade_*.png`).

### Verdict: KEEP the round 6 changes. No part is worse than round 5. Nothing was restored from git.

### Tests
- Node: 28 suites, 702 checks, all pass.
- Browser (SwiftShader): play 108, light 131, audio 88, render 30, views 21, side 21, ui 17, solid 10, plan 10, anim 10, descent.game 10, tools 6, descent 5 frames, descent.strip 7. All pass after two fixes.
- `QUIET_URL=http://localhost:8765 node qa/arcade/quiet.mjs --only=hairline`: 35 of 35.
- `node qa/arcade/machines.mjs`: 1379 ok, 8 failed, exit 1. No failure names Hairline. Four are `/x/` (a page of another commit with no machine), three are the 800x600 marquees of light-years-home, ahead-of-the-light and frostwing, one is the last All Games tile at 360x740.
- Two checks failed on the first run. Both were fixed at the cause, and no assertion was removed:
  - `views.e2e`, normal page at 390x844@3: "picture 960x1506 is larger than 960x540". The GAMES button the arcade agent added stands above the picture, and the test counts every pixel that is not the bar colour as picture. The wiring agent's 21 of 21 was from before the button. The test now hides the button for the measurement (as it hides the hint) and asserts the button itself at all five layouts: shown, `data-switch`, at least 44 px, inside the window.
  - `render.e2e`: "cpuMs covers begin to end". `cpuMs` of one frame read 0 on a clock with 0.1 ms steps. The check is now made on each of the 9 frames of the block (`cpuMs` equals `buildMs + endMs`, never under `endMs`) and the sum must be above 0.

### Play
| Run | Draw calls | cpuMs (ms, median / p95 / max) | Round 5 | Whole frame in SwiftShader at 3x with the readback (ms, median) | Round 5 | Result after 1800 ticks |
|---|---|---|---|---|---|---|
| Side, plain | 8 | 0.6 / 1.3 / 6.5 | 0.5 / 1.1 / 5.4 | 55 | 116 | no error |
| Side, play with the bot | 8 | 0.6 / 1.3 / 8.1 | 0.6 / 1.0 / 2.8 | 54 | 116 | 3 kills, Integrity 88 |
| Plan, plain | 8 | 0.4 / 0.8 / 4.6 | 0.5 / 0.9 / 3.3 | 54 | 90 | no error |
| Plan, play with the bot | 8 | 0.5 / 1.0 / 4.2 | 0.5 / 1.1 / 9.9 | 55 | 92 | 3 kills, Integrity 85 |
| Solid, plain | 8 | 0.7 / 1.3 / 4.6 | 0.7 / 1.3 / 4.8 | 103 | 322 | no error |
| Solid, play with the bot | 8 | 0.8 / 1.4 / 5.0 | 0.8 / 1.5 / 6.7 | 105 | 325 | 1 kill, Latch-up at 549 of 900, Integrity 100 |

- 300 frames each, one every 6 ticks. The CPU build time did not change. The whole-frame times are lower than in round 5, but the two rounds were measured in different sessions on a shared machine, so the size of the gain is not proven. The engine agent measured the light pass alone at 42 to 43 ms against 45 to 48 ms.
- The normal page at 1280 x 720, 30 s with keys and mouse: no console error, no page error, no `__hl`. About 57 ms a frame (17.7 a second) in SwiftShader; round 5 had 117 ms. No GPU was measured.
- The only console lines were Chromium's GL driver performance warnings from the test readback.

### Against round 5 and the round 5 critic's list
| Part | Against round 5 | Critic items that are still open, as seen in the frames |
|---|---|---|
| Side | Better. The two wall discs are one teal column, the cone is one shape of three steps that meets the stage, the stage is a wide drum with three rings, motes are plus shapes, orbs are piled, the left tower is darker. | The drum is about 190 px wide of 480; in `anchor.jpg` it takes more than half the frame. No warm rim on the hero was seen in the spawn frame. |
| Plan | Better. One lit zone a step above the floor, shadows with fine diagonals and joined at the top wall, lighter wedges over the shadows, one small warm disc with a dark hero shadow, wide tiles, the top-left lamp clear of the HUD. | The lit zone is still an octagon with stepped corners. The hero from behind is a box with an antenna. No stepped inner ledge was seen. |
| Solid | Better. The hero is about 36 px tall with separate legs and a back panel, the slab has a navy side with seams and rivets, the stack is gold with a thick teal sheet, the backdrop is a stepped ramp, the pool sits in front of the stack. The grey box of round 5 is a copper pedestal. | Two streak bands still cross the deck. The room's stack stands right behind the boss, so the boss reads against a gold wall. |
| Hero | Better. Attack arcs, hurt and stun poses in the side view; clear arms and legs in the plan view. | The outline is still near-black; no rim light was checked. |
| Enemies | Better. All four were redrawn, each with a rig per view, and Latch-up is a tower on three legs with a core window and arcs. | The SEU strike is pink and violet: the palette question is open. The via void in the side room is a slot in the deck with tendrils, which is easy to miss next to the orbs. |
| Descent | Better. Grains have boundaries, the wire field is darker with lit edges, hop 1 zooms into the port ring, one dim rail, panels on the first and last 40 ticks. | The look ahead (hop 2) has no trigger in the game. A7 and A8 of the audit are not built. |
| Play | The tells, the Latch-up ring, sparks, chips and the token are in, and the bot beats Latch-up through the page. | A flyer in front of the hero can cover the hero's face in the plan room. The ring band is heavier at the ends of the ellipse. The damage flash has no setting. |

### What the saved frames do and do not show
- `play_side_tell_3x.png`, `play_plan_tell_3x.png` and `play_solid_tell_3x.png` each show a wind-up tell in a real fight frame at 3x on High. `wiring_boss_strip.png` shows the ring, the latch column, the sweep and the stagger.
- No saved frame of this check shows the stun pose in a fight, the volley tell, or the side-view wave.
- `hero_6x.png` has six cells (side idle, side run, three plan poses, solid spawn). The other solid facings are in the solid agent's `solid_hero_spawn_4_facings_roll_6x.png`, which was not made again here.
- The comparison was by eye, side by side, not pixel-level against the locked references.

### What could not be checked
A real GPU, a phone (touch was emulated in Chromium), a gamepad, the sound by ear, motion sensors. `openspec validate` (the CLI is not installed). The Corridor cabinet opening the game by a key press, and the New and Updated orders in a browser. The Hairline `updated` date is from a shallow clone and will move with the next commit to `public/hairline/`.





## Round 6, critic review (2026-12-03)

Reviewer: the critic agent. No code was changed. Compared: the locked set in `refs/locked/` (not `F1.jpg`), `refs/round5/`, `refs/round6/`, and fresh frames taken in this review from `/hairline/?test&scale=3&view=side|plan|solid&quality=high` (Chromium, SwiftShader, 1440 x 810). The fresh run also played one fight in each view on `?test&play&start=1&view=...&scale=3&quality=high&seed=3` with scripted input (walk to the nearest foe, needle every 12 ticks in range, back off in a wind-up, the mirror on wind-ups after tick 300, the flask under 45 Integrity; no bot), stood still for 600 ticks in each room, and ran both descents in the game (P1 and P2, then up and down again with a skip key). No page error and no console error. The fresh frames were not saved in the repository: this review may edit only this file.

Note on where this was written: the site on port 8765 serves the main checkout, and the pictures judged are the main checkout's `refs/round6/`. This section was appended in the critic's worktree copy of this file, which does not yet have the "Round 6, integration check" section. Merge the two by keeping both sections.

### Are the saved frames honest?
Yes. The fresh `side`, `plan` and `solid` frames equal `refs/round6/side_3x.png`, `plan_3x.png` and `solid_3x.png` pixel for pixel (0 pixels differ). The tell, hit, ring and boss frames of the scripted fights look like `play_*_tell_3x.png`, `wiring_boss_strip.png` and `enemies_6x.png`. Three notes:
- `descent_strip_*.png` and `descent_strip_4_look_ahead.png` show more than the game does. In the game the first descent is still 264 ticks and the second 180 ticks, the hero stays full size, and the look ahead has no trigger.
- No saved frame shows the boss or an enemy in its white wind-up flash. In play the boss is a white shape about 100 px tall for those frames (Play 2).
- No saved frame shows the hero under the boss, where the hero is hidden (Play 3).

### Scores (10 means a player cannot tell it from the reference style; for play, Dead Cells is 10)
| Item | Round 5 | Round 6 | Reference |
|---|---|---|---|
| Side | 7.5 | 8.0 | `anchor.jpg` |
| Plan | 6.5 | 7.0 | `topdown.jpg`, `topdown_mood.jpg` |
| Solid | 7.0 | 7.5 | `transistor3d.jpg` |
| Hero | 7.0 | 7.5 | `hero_sheet.jpg` |
| Descent | 6.5 | 7.0 | the three views it joins; audit A7 |
| Enemies | 5.0 | 6.5 | the four enemy images, `boss_latchup.jpg` |
| Play | 4.5 | 6.5 | Dead Cells |

Side is the first item at 8. Play gained the most: the fight can now be read. The descent score is for the picture; against the user's direction A7 (a 9 to 12 s staged dive, the hero down to one pixel) the game is where round 5 was.

### What the scripted fights showed
| View | Ticks | Result | What was seen |
|---|---|---|---|
| Side | 570 | 3 kills, Integrity 48 | Wind-ups at ticks 154, 250, 337 and 442, never two at once. Each tell has a red ring, a white flash on the enemy and a lane or box. Each hit shows a white flash, a spark and a small red bar. |
| Plan | 421 | 3 kills, Integrity 53 | Wind-ups at 105, 145, 191, 237 and 316. The SEU mark is a filled red disc and the dart lane is a filled red band. Round 5 lost 45 Integrity in 104 ticks here; this run lost 47 in 421. |
| Solid | 1364 | 1 kill, hero dead, Latch-up at 630 of 900, gain 100 percent | The ring is a red, white and black band on the deck. The gain meter filled and turned red, and the latch killed the hero from 30 Integrity. 2 parries counted. |

Standing still for 600 ticks: the first wind-up came at tick 334 (side), 91 (plan) and 91 (solid), one wind-up at a time, 46 ticks or more apart. The hero that stands still dies in the plan room at tick 452. After the first descent the first wind-up came 91 ticks after arrival and the first damage at 128.

Descents: P1 without the skill says "LOCKED. NEEDS RETICLE STEP I". With the skill it runs 264 ticks; P2 runs 180 ticks; up is 36 ticks; a repeat is 48 ticks and a key ends it. P1 opened while three enemies were alive and one was in a wind-up.

### Side (8.0)
1. The lamp cone is three flat bands with hard horizontal edges, and the teal column behind it is a hard rectangle. `anchor.jpg` has one soft column. Fix: break each band edge with a 2 px ordered dither row, and give the column a 1-step darker strip of 6 px on each side.
2. The drum is about 190 px wide of 480 and the hero spawns 150 px to its left, in front of a grey pillar. In the anchor the hero stands on the lit drum in the centre. Fix: spawn the hero on the drum, or move the drum and the lamp so the spawn is inside the cone.
3. The via void in this room is a 24 px copper lozenge at deck level with thin tendrils, next to the orb piles. It is the easiest thing in the room to miss until it attacks. Fix: a dark slot of 3 px with a hot rim line that is always on, and no orb pile within 40 px of an enemy spawn.
4. The left tower is still the most saturated block in the frame and is cut by the frame edge. Fix: one more ramp step down outside the tower's light windows.
5. No rim light on the hero (round 5 Side 5, half done: the tower is darker, the rim is missing). Fix: 1 px of warm light on the lamp side of the head and body while the hero is inside the cone.

### Plan (7.0)
1. The teal wedges are now flat, saturated trapezoids with a ragged last row. They are the loudest shapes on the floor and read as carpet. Fix: two steps (the lit floor tinted teal, then one lighter), half the length, and a dithered far edge two rows deep.
2. The lit zone is still an octagon with stepped corners and a hard edge against the shadow blocks (integration note, still open). Fix: drop the octagon outline; keep only the wall shadows and one step of light.
3. The warm disc under the hero is a flat tan circle 60 px across that moves with the hero. It reads as a rug. Fix: radius 22 px, one step from the floor, dithered edge.
4. The frame has no stepped inner ledge and its corner lamps are as bright as the HUD. `topdown.jpg` has a dark ledge that separates the floor from the frame. Fix: a 4 px ledge in the darkest floor step along the whole inner edge.
5. The two round ports (teal and red) are larger and brighter than any enemy and sit in the fight space. Fix: lower the lamp glow on the ports one step while enemies live, and raise it when the room is cleared.

### Solid (7.5)
1. The hero is about 36 px against a stack about 140 px tall. In `transistor3d.jpg` the hero is half the stack's height. Fix: scale the solid camera so the hero is 44 to 48 px, or lower the stack to three plates.
2. The backdrop ramp has rows of dark dashes at each step, like a dotted line across the sky. Fix: a 2-row ordered dither in the two neighbour colours, no dark pixels.
3. Two peach streak bands still cross the deck, and the pool in front of the stack is a hard half-disc (round 5 Solid 4, half done). Fix: one band, and a pool edge of two steps.
4. With its back to the camera the hero is a cream box with four dots. The back panel is there but has no port that reads. Fix: a 4 x 3 px dark port with a 1 px light lip, as on the back view of `hero_sheet.jpg`.
5. The wires do not light the deck. In the reference the cyan spills on the metal. Fix: a 1-step cyan tint 2 px each side of each wire (round 5 Solid 5, this part still open).

### Hero (7.5)
1. The outline is still near-black in all three views and there is no rim light (round 4 Hero 5, round 5 Hero 2, still open). Fix: outline in the darkest brown of the cream ramp; 1 px rim toward the nearest lamp.
2. The antenna is a pipe with a bend only in the side view. In the plan view it is an orange knot on the head and in the solid view a thin orange hook. Fix: 2 px pipe, dark collar, amber 2 x 2 tip, in all facings.
3. The hurt mark is a red diamond drawn on the body, and the hero also turns into a solid white shape for several frames. Two signals for one event, and the white shape has no face. Fix: keep the white flash to 2 frames and drop the diamond, or keep the diamond and flash only the outline.
4. The roll in the solid view is a cream box with two dots (round 5 Solid 2, half done). Fix: show the visor edge once per turn and keep the antenna.
5. The plan hero facing right is a side-view head on a top-view floor: the visor is a square on the cheek and the legs hang under the head. Fix: draw the plan facings from above with the visor as a strip on the front edge.

### Descent (7.0)
1. Audit A7 is not built in the game. The first descent is 4.4 s and the second 3 s. There is no buildup, no held beat, no arrival view, and the hero stays the same size from the hair to the wire field, so the scale change does not read. Fix: build A7 as written: about 150 ticks of buildup, 18 of silence, 300 of dive with the hero down to one pixel, 150 of arrival.
2. Hop 0 still swaps by a picture in a box: at about k 165 a grey framed rectangle with the wire field appears on the grain field and then fills the frame. Fix: zoom into one grain boundary until the wires show through it, with no frame.
3. Hop 1 has a cut at about k 105: the tilted plan floor is replaced by a grey arc on a teal void. The tilt before it is the best moment of the descent. Fix: keep the port ring in frame through the cut and let the deck grow from its centre.
4. A port opens in the middle of a fight. P1 started a descent with three enemies alive and one in a wind-up. Fix: lock ports while enemies live, or make the descent the room's reward (A8).
5. A8 is not built: no guardian, no look down in a locked port, and `descent_strip_4_look_ahead.png` has no trigger in the game. Fix: show the look ahead inside the locked port ring, and give the shrink skill from the guardian.

### Enemies (6.5)
1. Latch-up stands in front of the room's gold stack, which is larger and brighter than the boss. The boss is a brown and teal pagoda about 85 px tall; `boss_latchup.jpg` is a tower that fills the frame with a fire under it. Fix: remove or sink the room's stack in the boss room, make the boss 130 px tall, and make the core and the vent the brightest pixels.
2. The core window is 10 px and the fire under the boss is two orange lines. Fix: a core of 20 px that grows with `boss.gain`, and a vent glow of 3 steps on the deck.
3. The SEU strike is pink, white and violet; the palette question of `LOCKED.md` is still open (round 5 Enemies 4, drawing done, colour not decided). Fix: decide, and write it in `LOCKED.md`.
4. A hit turns the whole enemy into a white splat with no outline, and small enemies lose their shape. Fix: keep the dark outline during the flash.
5. The via void's live pit is a white blob in a red box for the whole attack (about 80 ticks). White is also the hit flash. Fix: draw the live pit as a dark hole with a red rim and rising heat lines; keep white for hits.

### Play (6.5)
1. The danger shapes are opaque, flat red. The SEU disc and the dart lane cover the floor, the hero's shadow and other enemies. Fix: two steps (a dithered fill at half cover, a solid 1 px rim), and the solid fill only on the last 4 ticks.
2. The wind-up flash makes Latch-up a white shape about 100 px tall, and the hero next to it flashes white at the same time. For those frames the centre of the screen is a white mass. Fix: flash only the boss's core and outline.
3. The hero can stand under the boss, between its legs, and is hidden there. Fix: a solid footprint under the boss, or draw the hero's outline through the boss.
4. The HUD still has no sign that the roll or the mirror is ready, and no stun or slow icon (round 5 Play 5, half done: the gain meter, the edge flash and the banner in the HUD row are in). Fix: two 8 px pips under the flasks for roll and mirror, and a status icon next to the Integrity number.
5. Feedback is still thin next to Dead Cells: no damage numbers, no knockback on the enemy that can be seen, no screen shake seen in the frames, and the needle arc is a thin white line. The rooms also punish standing: the plan room kills a still hero in 7.5 s. Fix: a 2 px recoil on each hit, a wider 3-frame arc, and 60 ticks between wind-ups in the first room.

### Regressions from round 5
- Plan: the wall-lamp wedges were dark teal; they are now saturated flat teal and louder than the enemies.
- Solid: the backdrop's hard ellipses are gone, but the new ramp has rows of dark dashes across the sky.
- Play: white now means three things (an enemy was hit, an enemy starts a wind-up, a pit is live). Round 5 had too little signal; round 6 has one signal for too many events.
- Play: the opaque red discs and lanes hide the floor and the hero's shadow. Round 5's marks were too weak, but they hid nothing.
- Enemies: in the boss fight the room's stack now stands behind a separate boss rig, so the frame has two towers and the boss is the smaller one.
- Side, Hero, Descent: none found.
- None of these makes an item worse overall than round 5.

### Round 5 gaps that are closed
- Side: 1 (wall discs), 2 (one cone that meets the stage), 3 (drum with three rings), 4 (plus motes, piled orbs). 5 is half closed (darker tower, no rim).
- Plan: 2 (pool and hero shadow), 3 in order and length (the colour is the new regression), 5 except the ledge. 1 is half closed (finer shadow edges, one step of light; the octagon stays). 4 is closed for arms and legs.
- Solid: 1 (hero about 36 px, separate legs), 3 (navy slab side with seams and rivets), the grey box of 5, the gold of 5. 2 and 4 are half closed.
- Hero: 4 (attack arc and lean), 5 (hurt and stun poses in the side view). 1 is mostly closed.
- Descent: 2 (grain boundaries and three tones), 3 (darker wire field), 5 (one dim rail, panels on the first and last 40 ticks). 4 is half closed (the zoom into the ring is in; one cut remains). 1 is open.
- Enemies: 1 (a boss rig with legs, a core and arcs), 2 (killer particle 19 px with spikes), 3 (hot carrier as a comet with a tail), 5 (tendrils, crack, hit flash). 4 is drawn, the colour is not decided.
- Play: 1 (the ring band and its tell), 2 (spark, flash, chips), 3 (the attack token: one wind-up at a time, 90 ticks of grace), 4 (one tell language). 5 is half closed.

### What to do first
1. Build A7 and A8. This is the user's own direction and the largest distance between the saved strips and the game.
2. Sort the signals: white for hits only, two-step danger shapes, the boss flash on the core only (Play 1 and 2, Enemies 4 and 5).
3. Give the boss the room: no second tower behind it, a larger rig, a bright core (Enemies 1 and 2), and a footprint (Play 3).
4. The plan wedges and octagon (Plan 1 and 2), then the hero outline and rim (Hero 1).

### What could not be checked
A real GPU, a phone, sound by ear, touch, gamepad, motion. Motion and timing were judged from frames stepped in `?test`, not from live play at 60 frames a second. Latch-up was not beaten by the script, so phases 2 and 3 and the win screen were judged only from the saved `boss_*.png` and `wiring_win_3x.png`. Screen shake cannot be seen in single frames. Well taps and a power cycle were not used.
