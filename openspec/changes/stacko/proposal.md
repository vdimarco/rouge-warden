# Stacko, a block-stacking roguelike in the Lab

Stacko is a new Lab game: stack falling pieces, clear lines for chips times mult, and spend what each round pays on abilities that bend the score. A run is eight antes of three rounds, with a boss rule on every third round.

The game is built in its own project (`~/Projects/stacko`) and copied here by `bun tools/build-arcade.mjs`, so `public/stacko/` is a built copy. This change adds that copy and gives the game a machine in every view: the Corridor, the New and Updated orders, All Games, the homepage Lab row and the Lab page.

Backdrops, boss portraits and ability icons were generated with fal (FLUX schnell). The clear, drop and win effects come from pixelfx (github.com/patch-gg/pixelfx, MIT), bundled in `pixelfx.js`. Sound and music are synthesised in the page.
