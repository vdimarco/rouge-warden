# Hairline: project brief (authoritative)

Working title: **Hairline**. A hard sci-fi, pixel-style metroidvania with roguelite runs, inspired by Dead Cells.
Every agent reads this file first. If a later file disagrees with this brief, this brief wins until the user changes it.
Then read `docs/AUDIT.md` (audit of 2026-12-03). It lists what is built, the findings and the lead's decisions A1 to A6. Where AUDIT.md and an older doc disagree, AUDIT.md wins.

## User requests (verbatim intent)
1. A high-quality, complete pixel-style metroidvania that runs in the browser.
2. Graphics drawn with WebGL (WebGL2). The game engine is built on WebGL as well. No external libraries. Invent all the code.
3. Dead Cells inspired roguelite: study its look, mechanics, camera, world design and techniques.
4. Not fixed sprites. Everything is rendered as pixel elements (procedural, lit, animated). Build tools that make assets match reference images, with physics, motion, animation, colors and lights.
5. A high-quality, fast lighting and shadow system. The reference look is rendered by rasterizing, not hard coded.
6. Concept reference: the TikTok video in `games/hairline/refs/video/` (frames + `transcript.txt`). Idea from the user: a world where you unlock abilities that let you get smaller into the world.
7. **Hard sci-fi. As accurate as possible.** Every mechanic, enemy, place and codex entry has a real physical or engineering basis, with the number or fact written down.
8. Generate references (worlds, player, enemies, props, lighting, animation clips). Choose the ones that fit. Lock them. Use the locked ones as inputs for later ones.
9. Build, review, fix in rounds. Critics check against references (style, design, motion, performance). Revert changes that make things worse. Keep a global status file and logs.
10. No PIXELGAME.jpg exists. The user chose: use the video frames plus Dead Cells research as the style guide.
11. First pass scope: **vertical slice**, polished. Full engine, lighting, one hero, 3 connected areas, 4 enemy types, 1 boss, the shrink ability. Expand in later rounds.
12. Art tool: fal (`fal-ai/flux-pro/v1.1` for new images, `fal-ai/flux-pro/kontext` for edits of a locked image). Scripts: `tools/fal_gen.py`, `tools/fal_edit.py`. Higgsfield has no credits, so no Higgsfield image and no clip video exists. Spend with care (see Budget).
13. **VIEW PLAN (user, latest, overrides all side-view text in this brief): the game changes dimension as you shrink.** It starts as a SIDE SCROLLER, then goes TOP DOWN, then goes 3D. Each step is a new carrier tier, so the view change is a story beat. Real basis:
    - Tier A, side scroller: cross-section of the package and the metal stack (the view in the video). Gravity-like pull is a game license, explained as a carrier with a pad grip on a surface. Dead Cells style.
    - Tier B, top down: the die floor plan seen from above (plan view of a layout: wires, vias, cells, pads). 8-way movement, no gravity, walls and traces cast shadows. Hades or Gungeon view.
    - Tier C, 3D: the transistor itself (FinFET or nanosheet gate-all-around). It is a true 3D structure, so the world becomes 3D: a chase or free camera, real depth. Built with the same low-res pixel renderer, lit by the same lights. Keep this tier small in the first slice.
    - Shared across tiers: pixel look, lighting, palette quantization, the same player process, the same codex, one save.
    - Slice scope: one area per view (side, top down, 3D), 4 enemy types spread across them, 1 boss, the shrink ability as the gate between views.


## The video (what it is, and what is true)
The video zooms from a human hair into an iPhone chip, down to transistors, then explains EUV lithography
(tin droplets, laser pulses, 13.5 nm light, mirrors). It then claims the transistor is alien technology.
**That claim is false.** The transistor was invented at Bell Labs in December 1947 (Bardeen, Brattain, Shockley).
The game uses the real science: the infinite zoom, the chip as a city of layers, the EUV machine, the yield lottery.
Do not put the alien claim in the game as fact. A codex entry may mention the myth and correct it.

## Premise (agents may refine in `docs/BIBLE.md`, but keep these)
- The player is not a shrunken human. Physics forbids that. The player is a **process** (a maintenance mind) that is
  instantiated into a series of fabricated **carriers**, each smaller than the last. "Unlocking an ability to get smaller"
  means unlocking the next carrier tier. The failure analysis lab prints it with its focused ion beam tool (AUDIT A1).
- Scale tiers (working list, agents must verify the numbers): hair-width (about 70 um) -> package and die (mm to um)
  -> metal interconnect layers (um to 100 nm) -> transistor level (FinFET or nanosheet, tens of nm) -> atomic lattice
  (silicon a = 0.543 nm).
- Each tier is a biome with its own physics, enemies and light. Smaller tiers open paths that were closed before (metroidvania gating).
- Setting (AUDIT A1): a failure analysis lab. Lot HL-0925 failed final test. Sample dies are opened and delayered. That is why
  bond wires, a strip of scribe lane and open space can share one place.
- Runs: each run is one **sample die** from the failed lot. Layouts are assembled from hand-made rooms with process variation
  (yield). Death scraps the carrier. Knowledge, tiers and unlocks persist.
- Light is a real theme: 13.5 nm EUV, lasers, plasma, electrons as light, thermal glow. Keep the screen bright enough to read.

## Hard-sci-fi rules
- Every mechanic maps to real physics: low Reynolds number, surface forces, Brownian motion, electromigration,
  hot carriers, thermal runaway, quantum tunneling, cosmic-ray bit flips, contamination particles, tin debris.
- A codex entry cites the fact and a source (book, paper, vendor note, standard).
- Keep numbers consistent across tiers. One shared `docs/SCALE.md` table is the single source of truth.
- Where gameplay must bend physics (for fun), say so in the codex ("game license") and keep the bend small.

## Engine rules
- Folder: runtime in `public/hairline/` (ES modules, no build step, no libraries). Engine in `public/hairline/engine/`.
- Docs in `games/hairline/docs/`. References in `games/hairline/refs/`. QA in `qa/hairline/`. Tools in `games/hairline/tools/`.
- WebGL2. Render the world to a low-resolution target (for example 480x270), upscale with nearest filter and integer scale.
- Everything is "pixel elements": shapes, parts and particles drawn by shaders or batched geometry into the low-res target.
  No bitmap sprite sheets for characters. Small data textures (palette, normal, noise) are fine.
- Lighting: normal-mapped 2D lights, hard and soft shadows from occluders, emissive pixels, bloom, color grading.
  Target 60 fps on a mid laptop. Provide a quality ladder.
- Physics: tile collision, one-way platforms, slopes, a Dead-Cells-style controller (coyote time, jump buffer, roll i-frames),
  verlet or spring parts for cloth and tails, particles.
- Animation: procedural skeletal rigs with keyframe clips (data), blend, IK. Clips are authored by studying generated video frames.
- Tools: asset builder (shape DSL to lit pixel body), in-browser viewer, reference-compare overlay (side by side and diff),
  clip viewer, room editor or room data validator, performance HUD, bot player.
- Rule from the studio skill: no placeholder boxes. No faked assets. Match pixel size, shading and outline across assets.

## Dead Cells look and feel targets (agents must research and write exact numbers in `docs/DEADCELLS.md`)
- Pixel look from 3D models rendered to low-res, with a limited palette per biome, rim light, strong silhouettes, normal-lit pixel art.
- Fast, readable combat: attack wind-up, hit stop, recovery, dodge roll with i-frames, weapon variety, cancel windows.
- Camera: smooth follow with look-ahead, vertical bias, room-edge clamps, small zoom pulses, shake on hits.
- World: interconnected biomes, secret shortcuts, ability gates, a hub.

## Budget (image generation)
- The route is fal (item 12). Higgsfield has no credits. If Higgsfield credits return: call `balance` first, call `estimate_image_cost` and `estimate_video_cost` before each batch, and log the numbers.
- Cap for the whole project phase: about 60 images and 10 short videos, unless the estimate shows a very low cost. Prefer cheaper models
  for exploration, better models for locked references. Log every request id, prompt, model and cost in `games/hairline/refs/GENLOG.md`.
- Never put personal data in prompts.

## Repo rules that also apply (from AGENTS.md)
- Use OpenSpec: `openspec/changes/hairline/` with proposal, specs, design (name the source for every rendering technique), tasks.
- A new game needs its machine in every view: Corridor, game-dates, All Games, homepage row (see `.agents/skills/arcade-machine/SKILL.md`).
  This happens in the integration phase, not before.
- Check layouts at 390, 320 and 1280 wide. Say clearly what could not be tested (audio, phone, motion sensors).
- Write simple, short sentences in docs.

## Tracking files (all agents append, never delete history)
- `games/hairline/STATUS.md`: global status. Current round, what works, what is broken, next actions.
- `games/hairline/CHANGELOG.md`: one entry per change: agent, files, why, result.
- `games/hairline/docs/REVIEWS.md`: critic reports per round with scores and verdicts.
- `games/hairline/refs/GENLOG.md`: generation log. `games/hairline/refs/locked/LOCKED.md`: the locked reference list.
- `games/hairline/docs/DECISIONS.md`: design and engine decisions, with reasons.
