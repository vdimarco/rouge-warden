# Hollow Crown: a pixel-style three-lane hero battle

Add Hollow Crown at `/hollow-crown/`, an original lane battle (a MOBA) for the browser, with its machine in the Strategy group of the Cottage Arcade.

## Why

The user asked for a new, high-quality pixel-style game in the genre of three-lane hero battlers, drawn with WebGL on an engine written for it, with no external libraries. The arcade cannot ship another company's game, so Hollow Crown keeps the genre structure (three lanes, towers, creep waves, jungle camps, a boss, heroes with four abilities, items, fog of war) and makes everything else new: the world of Ardenmere and its broken Crown, the Emberhold and the Veilwood, six heroes, their 24 abilities, creeps, monsters, items, places and art.

The user's look references (a concept video and `PIXELGAME.jpg`) were not attached. The locked references in `games/hollow-crown/refs/LOCKED.md` stand in for them: a low-resolution lit 3D world drawn as crisp pixel art, with 1-pixel outlines, banded toon light, rim light and stepped colored light pools.

## Scope

- A WebGL2 engine in `public/hollow-crown/engine/` (plain ES modules, no build step, no libraries): fixed-step loop, pixel-snapped orthographic camera, thin G-buffer, toon light with one sun shadow map, tiled point lights in stepped rings, outlines and rim light, palette LUT with world-anchored dither, stepped glow, water, foliage, particles, fog of war, procedural model builder (primitives, lathe, extrude, sweep, SDF, voxels), pose-table animation with IK and springs, grid navigation with flow fields, a data-driven ability system, bots, synthesized audio, pixel UI, and mouse and keyboard, touch and gamepad input.
- The game in `public/hollow-crown/game/`: the 128 x 128 tile map with 13 places and secret paths, a day-night cycle with four moods, weather and ambient life; 5v5 (or 3v3) matches, player plus bots, three bot difficulties; six heroes with all abilities and traits; six creep types; three camp monsters, Mirefin and the boss Cindermaw; all structures with damage stages; twelve items and the shop; HUD, minimap, scoreboard, banners; title, side, hero, loading, pause, settings, how to play and result screens; synthesized music, ambience and effects.
- Tools: an in-browser model viewer and editor that shows each model beside its locked reference with measured metrics, an animation viewer, a map viewer, and node tools for comparison, palettes, pose-table sync and map building.
- Tests: node tests per engine and game module, headless bot matches, and Playwright checks for boot, pixel stability, performance, layouts, input, style, a full match and sound.
- The arcade machine in every view: homepage cabinet at the end of the Strategy row, Corridor cabinet, game dates, All Games entry and a `quiet.mjs` entry.

## Out of scope

- Online or same-screen multiplayer, ranked play, replays UI.
- More maps or heroes than the bible lists.
- Recorded audio or speech.
- Any name, hero, item, map layout, term or art from an existing game.

## Inputs

- Design: `games/hollow-crown/design/BIBLE.md`, `ARCHITECTURE.md`, `BUILD_PLAN.md`, `design/anim/`.
- Research: `games/hollow-crown/research/`.
- Look: `games/hollow-crown/refs/LOCKED.md` and `refs/locked/`.

## Illustrated Ardenmere and touch play

The player wants substantially more character in the graphics and easier mobile play. Refresh the actual battlefield, title, character art, drafting, shopping, and controls. Keep the existing match, both orientations and the arcade route.

## Battlefield graphics

Improve the playable field throughout the match. Focus on the river, the silhouette of the Crown, light and shade across the lanes, and how fighters stand out against their surroundings. Preserve the illustrated menus, game rules, controls, visibility and picking. Include matched gameplay samples so the player can inspect the revised fighters, objective art and scenery.

## Gameplay audit

Audit the complete match loop, from practice and drafting through combat, shopping, objectives, end conditions and replay. Improve control reliability, the information available for last hits, ability correctness and allied decisions. Use matched seeds to check progression and how much an active player contributes to winning.

## Difficulty and battlefield readability

Make Easy more forgiving and Hard more deliberate about sieges. Give players a clearer role in deciding matches. Remove the pale rectangles and stepped edges reported at the Veilwood middle gate.

## Active lanes and combat feedback

Make playing a lane matter more than waiting in the fountain. Check idle players in the actual first slot as well as the historical benchmark. Keep Easy beatable and interesting to fight, smooth uneven ground away from the gates and make key combat events easy to hear.

## Rival encounters and Lantern Well contests

Give the player memorable personal goals during the match. Announce sustained kill streaks, recognise a rematch with a hero who defeated the player and draw more skirmishes to the river. Retain free control, readable mobile combat and the incentive to participate.
