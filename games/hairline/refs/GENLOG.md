# Generation log

Append every Higgsfield job: id, model, prompt, cost, verdict.
- probe job 7ea7d318-38bc-4354-bc53-2d843c147d8b, model gpt_image_2_6, 0.75 credits, prompt: tiny robot carrier on a copper wire inside a microchip (probe_copper_wire.jpg). Quality is good. Total spent so far: 0.75 + estimates only.
- anchor batch (4 x gpt_image_2_6, 16:9) 2026-12-03: all 4 submissions failed, 0 credits spent. Error: Out of credits on plus (monthly) plan. No job ids. Anchor not made.
- biome-b1_package_metal 2026-12-03: 1 x gpt_image_2_6 16:9 attempt failed, 0 credits. Error: Out of credits in the selected workspace. No job ids. Anchor also missing. Nothing locked.
- biome-b2_die_floorplan batch (4 x gpt_image_2_6, 16:9, no anchor media: anchor.jpg does not exist) 2026-12-03: all 4 submissions failed, 0 credits spent. Error: Out of credits on plus (monthly) plan. No job ids. Nothing locked.
- biome-b3_finfet_cell 2026-12-03: 1 x gpt_image_2_6 16:9 attempt failed, 0 credits. Error: Out of credits on plus (monthly) plan in Private workspace. No job ids. Anchor still missing. Nothing locked.
- hero-fiducial hero-side 2026-12-03: 1 x gpt_image_2_6 16:9 (ref media: probe job 7ea7d318..., no anchor exists) failed, 0 credits. Error: Out of credits in the selected workspace. No job id. Top-down, 3D and in-scene not attempted (they depend on the side sheet). Nothing locked.
- enemy-via_void 2026-12-03: 1 x gpt_image_2_6 16:9 (ref probe job 7ea7d318..., no anchor exists) failed, 0 credits. Error: Out of credits in the selected workspace. No job id. Nothing locked.
- enemy-killer_particle 2026-12-03: 1 x gpt_image_2_6 1:1 (ref probe job 7ea7d318..., no anchor exists) failed, 0 credits. Error: Out of credits on plus (monthly) plan in Private workspace. No job id. Nothing locked.
- enemy-seu_strike 2026-12-03: 3 x gpt_image_2_6 16:9 (no anchor exists, no media ref) all failed, 0 credits. Error: Out of credits on plus (monthly) plan in Private workspace. No job ids. Nothing locked.
- enemy-hot_carrier 2026-12-03: 1 x gpt_image_2_6 16:9 (ref probe job 7ea7d318..., no anchor exists) failed, 0 credits. Error: Out of credits on plus (monthly) plan in Private workspace. No job id. Nothing locked.
- boss-latchup 2026-12-03: 1 x gpt_image_2_6 16:9 attempt (no anchor exists, no media ref) failed, 0 credits. Error: Out of credits on plus (monthly) plan in Private workspace. No job id. Candidates and model sheet not made. Nothing locked.
- props-prop_sheet 2026-12-03: 1 x gpt_image_2_6 16:9 (props and platforms sheet, no anchor exists) failed, 0 credits. Error: Out of credits on plus (monthly) plan in Private workspace. No job id. Other 3 sheets (pickups, HUD, light studies) not attempted. Nothing locked.
- F2 regen (hero-fiducial, tiny 12x24 hero, 2 x gpt_image_2_6 16:9, no anchor exists) 2026-12-03: both submissions failed, 0 credits. Error: Out of credits on plus (monthly) plan in Private workspace. No job ids. F2.jpg and anchor.jpg do not exist yet, so nothing to back up.
- F3 fix 2026-12-03: 0 images generated (no anchor, prior jobs failed out of credits; fix is documentation). See DECISIONS.md F3 and ART_DIRECTION.md frame names.
- F1 mockups 2026-12-03: Higgsfield out of credits, so no jobs. Script-made stand-ins in refs/generated/mockups/ via tools/mockups.mjs, 0 credits, 0 images. Verdict: usable as size, palette and layout targets only. Listed in refs/locked/LOCKED.md.
- hero-side-run 2026-12-03: 0 videos, 0 credits. Not attempted. The task gave no source job id (blank), and no hero side image job exists (hero-fiducial attempts all failed, out of credits; no anchor). Needs a real hero-side job id, and credits.
- hero-side-slash video 2026-12-03: NOT generated, 0 credits. estimate_video_cost kling3_0 5s = 10 credits. The task gave an empty source image and job id, and no hero image job exists (all hero-fiducial jobs failed, out of credits). Blocked until a locked hero side image job id exists.
- hero-side-roll video 2026-12-03: NOT generated, 0 credits. Source image and job id were blank in the task. No hero side image job exists (hero-fiducial jobs failed, out of credits; no anchor). Blocked until a locked hero side image job id exists and credits return.
- hero-topdown-walk video 2026-12-03: NOT generated, 0 credits. Source image and job id were blank in the task. No hero top-down image job exists (all hero-fiducial jobs failed, out of credits; no anchor). Blocked until a locked hero top-down image job id exists and credits return. No frames, no sheet, no docs/anim file made.
- hero-topdown-dash video 2026-12-03: NOT generated, 0 credits. Source image and job id were blank in the task. No hero top-down image job exists (all hero-fiducial jobs failed, out of credits; no anchor; only script mockups exist). Blocked until a locked hero top-down image job id exists and credits return. No frames, no sheet, no docs/anim file made.
- hero-3d-move video 2026-12-03: NOT generated, 0 credits. Source image and job id were blank in the task. No hero 3D image job exists (all hero-fiducial jobs failed, out of credits; no anchor; only script mockups). Blocked until a locked hero 3D image job id exists and credits return. No frames, sheet or docs/anim file made.
- enemy-killer_particle-move-attack video 2026-12-03: NOT generated, 0 credits. Source image and job id were blank in the task. No killer_particle image job exists (enemy-killer_particle attempt failed, out of credits; no anchor). Blocked until a locked killer_particle side image job id exists and credits return. No frames, no sheet, no docs/anim file made.
- enemy-via_void-move-attack video 2026-12-03: NOT generated, 0 credits. Source image and job id were blank in the task. No via_void image job exists (enemy-via_void attempt failed, out of credits; no anchor). Blocked until a locked via_void side image job id exists and credits return. No frames, no sheet, no docs/anim file made.
- fal test: fal-ai/flux/schnell, request 01a239b1, side view copper wire probe. fal works through queue.fal.run (key injected by proxy).
- fal anchor round 1 (fal-ai/flux-pro/v1.1, 16:9, B1 side view): requests 01a239b4-3f09..., 3d99..., 3e1b..., 3e16.... Not locked yet. Pass: copper bus, robot reads. Fail: looks like a circuit board with neon traces, not a copper stack with depth, soft not chunky pixels.
- fal anchor round 2: user picked candidate 3 ('but improve it'). fal-ai/flux-pro/kontext edits of anchor3: r2_1 01a239c0-c3ec..., r2_2 01a239c0-c439..., r2_3 01a239c0-c3d9.... r2_2 (3D copper columns, lit platform, depth) is best; r2_1 too soft; r2_3 barely changed. Not locked.

## Round 3 (fal-ai/flux-pro/kontext, source = locked/anchor.jpg)
- T1 top-down plan view of the die floor (request 01a239ea-320c-7e30-beb5-9647cc639f11). Clean plan, copper traces on slate, cyan wall lights. Robot is small.
- T2 overhead 3/4 view (01a239ea-3103-7371-9dc6-8ae4c093234c). Strong mood. Columns read as pipes again.
- D1 3D FinFET fin with wrapped gate (01a239ea-3217-7193-8683-e667abaa36be). Robot wrongly reads as a block head, cyan glow good.
- D2 3D nanosheet stack (01a239ea-3106-7cf3-b5a5-556e7ebfe614). Best 3D result: stacked sheets, glowing wires, hero matches the anchor.
- H1 hero side/front/back sheet (01a239ea-3104-7a01-b5e6-aafbfacb14da). Colour drifted from cream to gold.
- H2 hero 10-view sheet (01a239ea-3102-7fc2-95a1-86f42e92153c). Not 8 top-down directions; colour drifted to gold.
Status: candidates only. None locked yet.

## Round 4 (kontext, source = locked/anchor.jpg)
- H hero sheet recoloured cream (01a239ec-7b1b-7323-bef7-3f0dfdf7a1e8). Locked.
- E1 killer particle (…7b06-7c31-b06a-204ae68dbc0c): grey spiked ball, pink glints. Good.
- E2 via void (…7b31-7722-b750-4e0ff02a6da2): dark hole in copper ring with tendrils. Good.
- E3 SEU ring (…7b2e-7142-8de8-8191d8a30613): magenta-white target with rays. Reads well.
- E4 hot carrier (…7b50-7712-a745-c28781081eed): comet fireball between glass walls. Reads more as fire than a carrier.
- B latch-up boss (…7b60-70d1-94b8-ab19b2f29f15): stacked four-layer machine, hot core, lightning. Strong.
