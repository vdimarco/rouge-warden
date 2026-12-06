# Tasks

## Game
- [x] Map, lanes, river, jungle camps and trees (`js/map.js`)
- [x] Deterministic simulation: heroes, creeps, towers, Heartwoods, beasts, items, levels (`js/sim.js`)
- [x] Bots for both sides at three skill levels
- [x] Mouse and keyboard, touch and gamepad controls
- [x] HUD, shop, scoreboard, pause, end screen
- [x] Synthesized sound and music; silent when the page is hidden

## Art
- [x] Concept art with fal: battlefield, Heartwood, hero sheet, one picture per hero
- [x] Hero pixel sprites by hand in Endesga 32, with idle, walk and attack frames
- [x] Pixel bake for creeps, beasts, towers, Heartwoods, the fountain, wards and trees
- [x] Ground snapped to the palette; camera zoom and position snapped to whole device pixels
- [x] Effects, light, fog, icons, health bars and the river shimmer on the same pixel grid
- [x] quality_check.py on heroes and props (see design.md for the scores)

## Arcade
- [x] Homepage cabinet in the strategy row
- [x] All Games entry in `switch.js`
- [x] Corridor piece and screen; counts raised
- [x] `added` and `updated` in `game-dates.json` and the Corridor `DATES`
- [x] `quiet.mjs` entry

## Checks
- [x] `node qa/rootfall/rules.test.mjs` and `sim.test.mjs`
- [x] `qa/rootfall/smoke.e2e.mjs` on desktop and three phone layouts
- [x] Touch buttons at least 40 px; the portrait HUD keeps the middle of the screen open
- [x] Homepage screenshots at 390, 320 and 1280 in the pull request
- [x] Archive the change into `openspec/specs/rootfall/`
