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
