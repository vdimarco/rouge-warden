# Stacko

A block-stacking roguelike. Clear lines to score chips × mult, beat the target before your drops run out, then buy
abilities in the Bazaar. Buying one you hold levels it up. Three rounds an ante, eight antes, a boss every third round.

Built from `~/Projects/stacko` with `bun tools/build-arcade.mjs`. Edit the game there and rebuild; do not edit this copy.

- Backdrops, boss portraits and ability icons were generated with fal (FLUX schnell); `tools/art.mjs` holds the prompts.
- `pixelfx.js` bundles twelve effects from pixelfx (github.com/patch-gg/pixelfx), MIT, Copyright (c) 2026 Patch and
  Copyright (c) 2026 Hugo Duprez. Parts adapt Sprite Fusion's pixel art VFX, MIT, Copyright (c) 2026 Hugo Duprez.
- Sound and music are synthesised in the page. There are no audio files.
- `SW.sim(opts, runs)` in the console plays whole runs with the real rules; the targets were set with it.
