# Design

## Look

The target is a painted storybook forest seen from above, in daylight. Shapes are flat, with a 2 px ink outline (`#2b1d14`) and a soft shadow under each unit. The Ember Grove side has autumn maples in rust and amber. The Tide Grove side has teal birches and blue-green pines. Grass is moss green. Lanes are warm dirt. The river is light teal. Night is not used.

The reference frames are in `concept/`. They were made with fal: `battlefield.jpg`, `heartwood.jpg` and `heroes.jpg` with FLUX dev, and one picture for each hero in `concept/heroes/` with nano-banana. The prompts are in `concept/prompts.json` and `concept/heroes/prompts.json`. The pictures are a guide only. Every sprite is drawn in code in `js/art.js`, and the ground is painted in `js/render.js`.

What the build takes from the frames:

- Heroes: the traits in each hero picture (Bramble's round plank shield and green cape, Wren's green tunic and quiver, Cinder's glass globe head and amber stone, Moss's face in the moss, Grist's apron and millstone, Vesper's banded wings and blue cape).
- Heartwood: a broad flared trunk, spread roots, bare branches into a lumpy canopy, a glowing heart-shaped hollow and a flagstone ring.
- Towers: a pillar of stacked stone blocks on a square plinth, with a glowing orb on top.
- Ground: deep green grass, sandy lanes with a ragged grass edge, a turquoise river between clay banks, and small orange flowers.

The leaf clusters draw every bump's outline first and then every fill, so only the outer edge keeps an ink line. This is the usual way to outline a union of shapes on a 2D canvas; no outside source was used.

## Techniques and sources

- Fog of war: a low-resolution canvas filled with a pale veil, with radial gradients cut out of it by `globalCompositeOperation = "destination-out"`, then scaled up with smoothing. Source: the MDN page on `globalCompositeOperation`, and the "fog of war with a low-resolution mask" approach that Red Blob Games describes in "2D Visibility". Line of sight is not used: vision is a radius, so the cut-out is a circle.
- Pathfinding: A* on a 40-unit grid with octile distance, then string pulling with grid ray casts to remove zigzags. Source: Amit Patel, "Introduction to A*" (Red Blob Games).
- Spell light: an additive radial gradient (`"lighter"`) on the ground under each spell and projectile, so the light slides across the floor. Source: studio rule 5 in `make-games-with-ai`.
- Ground: painted once into an offscreen canvas at half scale, then drawn as one image. Trees are y-sorted sprites, pre-rendered in variants.
- Armor: damage multiplier `1 - 0.06a / (1 + 0.06|a|)`. This is the common diminishing-returns form in the genre. No game's numbers were copied.
- Music and sound: synthesized with Web Audio. The melodies are original.

## Simulation

- `js/sim.js` steps the match at 30 ticks a second with a seeded random number generator. It does not use the DOM. Orders are plain objects, so a recorded order list replays the same match.
- The render lerps between the last two ticks.
- Attacks have a wind-up (attack point), a hit and a recovery. The render adds a 60 ms hit freeze to the struck unit and a white flash.
- Towers are protected until the tower before them falls: outer, then inner, then the two Heartwood guards, then the Heartwood.

## Feel numbers

| Value | Number |
| --- | --- |
| Hero speed | 285 to 315 units/s |
| Map | 4000 by 4000 units |
| Creep waves | every 30 s from 0:15, 3 melee and 1 ranged |
| Passive gold | 1.5 a second |
| Respawn | 4 s + 2 s a level |
| Tower | 1800 health, range 470, 110 damage a second |
| Camera | 1500 units wide on desktop, 1000 units across the short side on a phone |
| Menu repeat | 0.42 s, then every 0.12 s |

## Bots

A bot thinks four times a second. It retreats below 30% health, recalls when no enemy is near, shops at the fountain, last-hits creeps, fights when it has the numbers or the health, and pushes towers behind its creeps. After 14 minutes the team groups and pushes the weakest lane. Difficulty changes reaction time, last-hit accuracy and spell use.
