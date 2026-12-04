## Why
NEON REVENANT is a new browser game that should stand in the arcade, so it can be played from a link.

## What Changes
Add NEON REVENANT at `/neon-revenant/`, an Action game: a cyberpunk roguelike in pixel art, drawn with WebGL2 and plain ES modules. This is a first playable. A run goes through the Undercroft and Scaffold Row. There is no boss yet.

The game takes keyboard and mouse or a gamepad. It has no touch controls.

## Impact
New static folder `public/neon-revenant/`, a cabinet screen `public/arcade/key/neon-revenant.webp`, an Action cabinet in `public/index.html`, an entry in `public/arcade/switch.js`, a Corridor piece in `public/corridor/index.html` (cabinets 21 to 48 become 22 to 49, the light slots grow from 96 to 98), a date entry in `public/arcade/game-dates.json`, the Action list in `public/lab/riftwalk/hall.js`, a `PAGES` entry in `qa/arcade/quiet.mjs`, and `qa/arcade/machines.mjs` updated for the new last machine of the Action row. No other game changes.
