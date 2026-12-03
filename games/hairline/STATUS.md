# Hairline: global status

Read `docs/BRIEF.md` first. Update this file at the end of every round and after every compaction.

## Round
Round 2 in progress (2026-12-03): references locked with fal (anchor r2_2). Engine workflow wf_82e564cf-372 and the descent zoom agent are building `public/hairline/engine/`. Landed so far: core, render, light, descent (about 3.6k lines). Not yet landed: phys, anim, views, content. The Phase 2 and Phase 3 lines below are older than this note.

Round 1 closed (recorder, 2026-12-03). View plan: side scroller, then top down, then 3D (user). Higgsfield credits ran out, so no AI reference was made except one probe.

## Phases
- [~] Phase 1: research. PARTIAL. Eight notes exist in `research/` (Dead Cells look and gameplay, WebGL pixel rendering, lighting and shadows, physics and animation, worldgen, hard sci-fi scale, top-down, 3D and transitions). `deadcells-look.md` and `topdown-view.md` rest on search snippets only. Unverified items are marked in each note. Web fetch of many hosts was blocked.
- [~] Phase 2: bible, locked references, animation references. PARTIAL.
  - Done: `docs/BIBLE.md`, `SCALE.md`, `DEADCELLS.md`, `ART_DIRECTION.md`, `RIG.md`, `REVIEWS.md` (F3 fix applied), OpenSpec change `openspec/changes/hairline/` (proposal, design, tasks, 9 specs).
  - Locked: F1 only, as a STAND-IN (script mockups, `tools/mockups.mjs`). Not AI art.
  - Not done: F2 (hero reference), F3 (anchor), all generated enemy, boss, prop and hero images, all animation clip videos and frames. Reason: out of credits.
- [ ] Phase 3: engine and tools (renderer, lighting, physics, animation, asset builder, compare tool)
- [ ] Phase 4: vertical slice content (3 areas, 4 enemies, 1 boss, shrink ability)
- [ ] Phase 5: review loops (style, motion, design, performance, gameplay feel)
- [ ] Phase 6: arcade machine in all views, OpenSpec archive, PR

## What exists
- 8 research notes, 8 docs (BRIEF, BIBLE, SCALE, DEADCELLS, ART_DIRECTION, RIG, REVIEWS, DECISIONS), STATUS, CHANGELOG.
- Refs: 24 video frames and transcript, probe image (mood only), 6 mockup PNGs plus 6 x4 views, `locked/F1.jpg`, `locked/LOCKED.md`, `GENLOG.md`.
- Tool: `tools/mockups.mjs` (no libraries; checks colours against the palettes).
- Credits spent: 0.75 (one probe, job 7ea7d318-38bc-4354-bc53-2d843c147d8b). All other jobs failed with 0 credits.

## Known issues
- Higgsfield: "Out of credits" on the plus plan. No anchor, no hero, enemy, boss, prop or biome image exists. Empty folders in `refs/generated/` are placeholders from failed jobs.
- No animation clips: no source image job ids, so no video was made. Clip timing must come from `docs/RIG.md` and research numbers until credits return.
- The F1 mockups fix size, palette, outline and layout only. No lighting or normals. E3 and top-down views are flat.
- The probe image is not locked. Its hero is 2.6x too large and has round pipes. Use it for mood only (DECISIONS.md, F3).
- Blocked hosts: some fetches were refused by the proxy. Facts from snippets are marked unverified.
- Hard sci-fi numbers still need a pass: every "unverified" in `research/` and `docs/SCALE.md` must be checked before the codex uses it.
- Higgsfield tool: the cap of about 60 images and 10 videos is unused.

## Next actions (Phase 3: engine and tools)
1. Get credits, then make the anchor and F2/F3 AI references and lock them (replace the F1 stand-ins). Or accept the stand-ins and go on.
2. Create `public/hairline/` and `public/hairline/engine/`: WebGL2 context, low-res target (480x270), nearest upscale, palette quantize, Bayer 4x4 dither.
3. Build the lit pixel renderer: normal-lit pixels, SDF or occluder shadows, emissive, chunky bloom, palette fog. Follow `research/lighting-shadows.md`.
4. Build physics: tile collision, one-way platforms, slopes, coyote time, jump buffer, roll i-frames (numbers in `research/physics-animation.md`).
5. Build the rig animator from `docs/RIG.md` JSON (clips, blend, IK, verlet parts).
6. Build tools in `games/hairline/tools/`: asset builder from shape DSL, viewer, compare overlay against `refs/locked/`, room validator, perf HUD, bot. Tests in `qa/hairline/`.
7. Build the view modules in order: side, top down, 3D (`research/view3d-and-transitions.md`).
8. Add the `PAGES` entry for sound in `qa/arcade/quiet.mjs` when audio exists.

## Log
- Setup: folders, brief, video frames and transcript copied into `games/hairline/refs/video/`.
- Round 1: research, bible, rig spec, review fixes, F1 stand-in mockups. Recorder closed the round.
