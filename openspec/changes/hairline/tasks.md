## 1. Docs and references
- [x] 1.1 Write `docs/BIBLE.md`, `SCALE.md`, `DEADCELLS.md`, `ART_DIRECTION.md`
- [x] 1.2 Write this OpenSpec change (proposal, design, specs, tasks)
- [ ] 1.3 Generate and lock references (hero in 3 views, 3 biomes, 4 enemies, boss, props) in `refs/locked/LOCKED.md`
- [ ] 1.4 Verify all [U] numbers in `SCALE.md` (fin width, HfO2, spacer, scribe lane, plasma, JESD78)

## 2. Engine: rendering
- [ ] 2.1 Low-res target, integer upscale, resize and context loss (`engine/render/target.js`)
- [ ] 2.2 Shared G-buffer (albedo, normal and height, emissive, depth) (`gbuffer.js`)
- [ ] 2.3 Instanced shape batch and SDF shape shaders
- [ ] 2.4 Outline pass (depth and normal, 4 neighbours)
- [ ] 2.5 Palette quantize and stable dither (screen-space for side and top down, world-space for 3D)
- [ ] 2.6 Integer upscale with sub-pixel camera carry
- [ ] 2.7 View modules `side`, `plan`, `solid` with the shared interface
- [ ] 2.8 Transition: dither dissolve plus integer zoom plus exposure flash
- [ ] 2.9 Shader warm-up and `?test` stepped mode

## 3. Engine: lighting
- [ ] 3.1 Deferred light pass (8 shadowed, 16 total)
- [ ] 3.2 Room SDF (CPU exact EDT) and soft shadows by SDF march
- [ ] 3.3 SDF ambient occlusion
- [ ] 3.4 Emissive and dual-filter bloom in low-res space
- [ ] 3.5 Palette-aware grade LUT
- [ ] 3.6 Plan view height lights, `low` drop shadow, `opaque` and `low` masks
- [ ] 3.7 3D: one shadow map, contact shadow, baked AO
- [ ] 3.8 Quality ladder Low, Medium, High and auto-drop

## 4. Engine: physics
- [ ] 4.1 Fixed 60 Hz step with interpolation and input buffer
- [ ] 4.2 Integer-pixel AABB collision with remainder, slopes, one-way platforms
- [ ] 4.3 Side controller (coyote, buffer, variable jump, air hop, slip-roll, cling)
- [ ] 4.4 Top down controller (8-way, circle versus tile, slip-roll)
- [ ] 4.5 3D controller (AABB sweep at 1/120 s, surface pull)
- [ ] 4.6 Particles (2048 pool), Verlet ropes and tails

## 5. Engine: animation
- [ ] 5.1 Shape DSL to lit pixel bodies
- [ ] 5.2 Rig: FK, two-bone IK, FABRIK, springs
- [ ] 5.3 Clip data, blending, events (hit windows, footsteps)
- [ ] 5.4 Hero clips in three views; 4 enemies; boss
- [ ] 5.5 Hit stop, shake, squash and stretch

## 6. Tools
- [ ] 6.1 Asset builder and in-browser viewer
- [ ] 6.2 Reference compare (side by side, overlay, diff, IoU)
- [ ] 6.3 Clip viewer with onion skin
- [ ] 6.4 Room editor and schema validator (`hairline.room/1`)
- [ ] 6.5 Level validator (fixed point reachability, softlock check)
- [ ] 6.6 Perf HUD
- [ ] 6.7 Bot player

## 7. Content
- [ ] 7.1 Hub: Scribe Lane
- [ ] 7.2 B1 rooms (10), B2 rooms (10), B3 rooms (6 plus arena)
- [ ] 7.3 4 enemies, 1 boss (Latch-up), 4 weapons, 7 items
- [ ] 7.4 Shrink abilities, print ports, transitions
- [ ] 7.5 Codex entries with sources
- [ ] 7.6 Save and run loop

## 8. QA
- [ ] 8.1 Node tests for core (scale remap, validator, controller sweeps, rng vector)
- [ ] 8.2 Browser smoke per view in `?test` mode (Chromium `--disable-gpu`)
- [ ] 8.3 Layouts at 390, 320 and 1280 wide; screenshots
- [ ] 8.4 Perf test; note the real iGPU run that could not be done here
- [ ] 8.5 Critic rounds in `docs/REVIEWS.md`
- [ ] 8.6 State what could not run: audio, phone, motion sensors

## 9. Integration
- [ ] 9.1 Arcade machine in every view (see `.agents/skills/arcade-machine/SKILL.md`)
- [ ] 9.2 Validate the spec structure; archive the change; review canonical specs
