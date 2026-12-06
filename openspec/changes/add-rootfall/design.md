# Design

## Look

The target is pixel art of a storybook forest seen from above, in daylight. The player asked for pixel art after the first vector sprites. Every sprite and the ground use one pixel grid: one art pixel is 2 world units. All colors come from the Endesga 32 palette (lospec.com). Each sprite has a 1 px outline in the palette's darkest color (`#181425`). The Ember Grove side has autumn maples in orange and amber. The Tide Grove side has blue birches and dark green pines. Night is not used.

The reference frames are in `concept/`. They were made with fal: `battlefield.jpg`, `heartwood.jpg` and `heroes.jpg` with FLUX dev, and one picture for each hero in `concept/heroes/` with nano-banana. The prompts are in `concept/prompts.json` and `concept/heroes/prompts.json`. The pictures are a guide only.

What the build takes from the frames:

- Heroes: the traits in each hero picture (Bramble's round plank shield and green cape, Wren's green tunic and quiver, Cinder's glass globe head and amber stone, Moss's face in the moss, Grist's apron and millstone, Vesper's banded wings and blue cape).
- Heartwood: a broad flared trunk, spread roots, a lumpy canopy, a glowing heart-shaped hollow and a flagstone ring.
- Towers: a pillar of stacked stone blocks on a square plinth, with a glowing orb on top.
- Ground: green grass, sandy lanes with a ragged grass edge, a turquoise river between clay banks, and small orange flowers.

## Pixel art pipeline

Three pixel art skills were found and each is used where it is strong. A fourth could not run here.

- pixel-art-studio (AnastasiyaW): the rules and the checks. Heroes are hand-placed grids in `js/pixels.js`, about 24 by 30 cells, with letters for Endesga 32 colors. Its rules are followed: no orphan pixels, no doubled lines, light from the top left, no pillow shading, an outline darker than any inside color. Its `quality_check.py` scores the heroes at 90 to 100. Its image-to-pixel steps (hard alpha cut, palette snap, outline) are the model for the prop bake below.
- pixel-art-sprites (omer-metin): the display rules. Sprites are drawn only at whole-number scales with `imageSmoothingEnabled = false`. The camera zoom snaps so one art pixel covers a whole number of device pixels, and the world origin lands on a whole device pixel.
- creating-sprites (riccardogrin): sprite size and the foot anchor. A hero is about 24 by 30 cells and stands on its foot point. Its generation step needs an OpenAI key, so it was not used.
- SpriteCook needs its plugin and an account, which this session does not have.

How each kind of art is made:

- Heroes: hand grids. Frames are whole-pixel row moves: idle 2 frames (breath), walk 4 (body bob and leg lift), attack 2 (lean). `compose()` adds the outline.
- Creeps, beasts, towers, Heartwoods, the fountain, wards and trees: the vector drawings in `js/art.js` are baked to pixels once and cached (`bake()`). The drawing is rendered at 0.5 scale, alpha is cut at 150, each color snaps to the nearest Endesga 32 color in Oklab (Björn Ottosson, "A perceptual color space for image processing", 2020) with chroma weighted double, and each flat region gets a light rim toward the top left and a 2-cell shadow away from it. Lone pixels take their neighbors' color, and an outline goes on every edge that is not already dark. Tree colors are set to palette values in the drawing, so the snap keeps them exactly. Trees bake at three sizes.
- Ground: painted once at 0.5 scale, then every pixel snaps to the palette with a soft 4 by 4 Bayer dither, and it is drawn without smoothing.
- Effects: spell marks, aims, projectiles, rings, particles, status marks and floating text are drawn into pixel layers. Each layer has one canvas pixel per art pixel, lined up with the device-pixel grid of the world. Before a layer is shown, its alpha is cut to thirds with a 4 by 4 Bayer dither (the ordered dither used in classic pixel art for see-through areas), and its colors snap to the palette. The layer is then scaled up by a whole number with no smoothing. Only the box that the frame's effects marked is processed. Layers: ground marks under the units, then additive light (tower orbs, the Heartwood, the fountain, moths, spell pools), then effects over everything, then text over the fog.
- Fog: cells of 2 art pixels. A half cut marks the edge of sight and a full cut the inside. The fog is rebuilt at most ten times a second over the view and a margin. Only the cells in view are drawn.
- Icons: item and skill icons are baked from their drawings to a grid of a quarter of their canvas size (20 or 24 cells). Every canvas on the page scales with `image-rendering: pixelated`.
- Health bars and the river shimmer sit on the 2-unit grid.

How to check it: `quality_check.py` on the exported sprites (heroes 90 to 100; trees, Heartwood, tower and troll 90 to 100; the smallest props score lower because the checker counts single detail pixels on 10-pixel sprites as orphans, and their outline as pillow shading). Screenshots at 1280x720 and on phones must show no blurred sprite edges.

## Techniques and sources

- Fog of war: a low-resolution canvas filled with a pale veil, with radial gradients cut out of it by `globalCompositeOperation = "destination-out"`, then scaled up with smoothing. Source: the MDN page on `globalCompositeOperation`, and the "fog of war with a low-resolution mask" approach that Red Blob Games describes in "2D Visibility". Line of sight is not used: vision is a radius, so the cut-out is a circle.
- Pathfinding: A* on a 40-unit grid with octile distance, then string pulling with grid ray casts to remove zigzags. Source: Amit Patel, "Introduction to A*" (Red Blob Games).
- Spell light: an additive radial gradient (`"lighter"`) on the ground under each spell and projectile, so the light slides across the floor. Source: studio rule 5 in `make-games-with-ai`.
- Ground: painted once into an offscreen canvas at half scale, snapped to the palette, then drawn as one image. Trees are y-sorted pixel sprites.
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
