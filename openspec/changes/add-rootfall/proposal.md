# Rootfall, an original 5v5 lane battle

## Why

The user asked for a MOBA built from the ground up. The arcade does not copy another studio's game, so Rootfall is an original game in the MOBA genre. It has its own world, heroes, map, art and sound. Shore of the Ancients stays as it is.

## What changes

- A new game at `/rootfall/`: two groves, the Ember Grove and the Tide Grove, fight across three lanes, a river and a jungle. Each side has a Heartwood. The side that fells the other Heartwood wins.
- Five heroes on each side. The player controls one hero. Bots play the other nine.
- Six original heroes, each with four abilities (Q, W, E, R), levels 1 to 15 and skill points.
- Creep waves, two towers on each lane for each side, two Heartwood guards, jungle camps and the Old Stag in the river.
- Gold from last hits, kills and time. A shop of 14 items at the fountain, six item slots and a recall.
- Fog of war, a minimap, a scoreboard, a kill feed, a death timer and an end screen with statistics.
- Mouse and keyboard, touch and gamepad controls. Phone, tablet and desktop layouts.
- A loading screen, a title card, title music, match music, menu sounds and synthesized effects.
- Bot difficulty: Easy, Normal and Hard.
- A deterministic simulation that runs in Node, so a test can play full bot matches.
- The game's machine in every view: the Corridor, the game-updates orders, All Games and the homepage Strategy row.

## Out of scope

- Online play. The simulation is deterministic and takes orders, so a later change can send inputs over a network.
- Hero drafting with bans, and more than six heroes.
- Generated art. All art is drawn in code in one style.
