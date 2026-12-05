## Why

The user wants a high-quality pixel metroidvania with roguelite runs, built on WebGL2 with no libraries, inspired by Dead Cells, in hard sci-fi. The idea comes from a video that zooms from a hair to a transistor. Hairline turns that zoom into play: you shrink, and the view changes with each shrink.

## What Changes

- A new game, Hairline, at `public/hairline/` (ES modules, no build step, no libraries).
- A WebGL2 engine with one shared pixel renderer, one lighting system and one palette quantizer, used by three views: side scroller (tier A), top down (tier B), 3D (tier C).
- Procedural, lit, animated bodies. No bitmap sprite sheets for characters.
- A vertical slice: a hub, three connected biomes (package and upper metal, die floor plan, FinFET cell), 4 enemy types, 1 boss (Latch-up), 4 weapons, items, the shrink ability as the gate between views.
- A roguelite loop: a run is one sample die from a failed 25-wafer lot, in a failure analysis lab (audit A1). Rooms are hand made and placed by a seeded graph. Rooms roll process yield.
- A hard sci-fi codex. Every mechanic has a physical basis and a number in `games/hairline/docs/SCALE.md`.
- Tools: asset builder, viewer, reference compare, clip viewer, room editor and validator, perf HUD, bot player.
- Docs: `games/hairline/docs/BIBLE.md`, `SCALE.md`, `DEADCELLS.md`, `ART_DIRECTION.md`.
- The arcade machine in all views (Corridor, game dates, All Games, homepage row) is done in the integration phase, as AGENTS.md requires.

## Capabilities

### New Capabilities
- `engine-rendering`: low-res target, integer upscale, shared G-buffer, outline, palette quantize, three view modules, view transitions.
- `engine-lighting`: deferred normal-lit lights, SDF shadows, AO, emissive, bloom, grade, quality ladder, per-view differences.
- `engine-physics`: fixed step, pixel collision, controller feel, top down and 3D collision, particles, verlet.
- `engine-animation`: procedural rigs, clips, IK, secondary motion, hit stop, shake.
- `tools`: asset builder, viewer, compare overlay, clip viewer, room editor, validator, perf HUD, bot.
- `gameplay-core`: hero, combat, weapons, items, enemies, boss, run loop, save.
- `world-and-rooms`: hub, biomes, room schema, graph assembly, solvability validator, process variation.
- `scale-abilities`: carrier tiers, shrink as the gate between views (only at a print port with the ability owned), the descent zoom as the shrink transition, ability gates, scale remap.
- `hard-scifi-codex`: codex entries, sources, confidence tags, game license notes, myth correction.

### Modified Capabilities
None. This is a new game.

## Impact

- New: `public/hairline/`, `qa/hairline/`, `games/hairline/tools/`, `openspec/changes/hairline/`.
- Later (integration): `public/index.html` cabinet and `GROUPS` entry, `public/arcade/switch.js`, `public/arcade/game-dates.json`, `public/corridor/index.html`, per AGENTS.md and `.agents/skills/arcade-machine/SKILL.md`.
- References were made with fal and are locked in `games/hairline/refs/locked/`. Higgsfield has no credits. Budget in `docs/BRIEF.md`.
- Not tested here and to be called out at the end: audio, phone devices, motion sensors, real integrated-GPU timings.
