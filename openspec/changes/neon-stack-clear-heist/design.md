# Design

## Sources

Looked up before building, and what was taken from each:

- **Cutaway.** Samuel Styles' recreation of the Baldur's Gate III cut-out (https://sstyles93.github.io/projects/alchemisteddy_bg3_wall) cuts only geometry between the camera and the player; Bombernauts' crop circle (https://gamedeveloper.com/programming/the-crop-circle-effect-in-bombernauts) does the same with a circle. Neon Stack already cut a building on the camera-to-runner ray. Adapted: the ray test now also runs to the runner's sides, the goal, each shard and each light, and only lots over one storey are cut. A cut building keeps a lid at one storey instead of opening into a hollow box, because sprite stacks have no inside to show. The x-ray pass (Max Knoblich, https://www.gamedeveloper.com/programming/rendering-silhouettes-for-concealed-objects) was not needed once the lots were lowered; the existing paper silhouette stays.
- **Readable threats.** Mark of the Ninja shows the exact reach of a threat (https://www.gamedeveloper.com/design/reinventing-stealth-in-2d-with-i-mark-of-the-ninja-i-); Shadow Tactics uses hard-edged, flat zones with no gradients (https://www.gamedeveloper.com/design/game-design-deep-dive-dynamic-detection-in-i-shadow-tactics-i-). Adapted: the light's solid rim is its catch radius; inside is a dense dither; a sparse dithered halo shows the near-miss band. Invisible, Inc. draws a guard's next path; here every light's whole track is dotted on the ground.
- **Grace, not instant fail.** Shadow Tactics fills detection from the source toward the player; Hitman and Assassin's Creed fill a marker to 100% (https://www.gamepressure.com/hitman-iii/stealth/zde21e). None publish timings, so ours are tuned against the bot: 0.4 s to fill, 0.8 s to drain. The meter is an "!" in a red ring over the runner, a red screen tint and a rising tick.
- **Goal and pull-back.** Hitman GO's three objectives per level (finish plus two optional) and Angry Birds' stars feeding a meta goal (https://www.gamedeveloper.com/game-platforms/are-casual-games-maturing-lessons-from-angry-birds-2) gave the three stars. Super Meat Boy's short levels and near-instant restart (https://www.gamedeveloper.com/game-platforms/-i-super-meat-boy-i-s-mcmillen-explains-why-so-hard-) gave R to restart and the checkpoint. Unity's guidance on breadcrumbs and leading lines (https://unity.com/blog/level-design-basics) gave the guide path.
- **Framing.** Itay Keren's camera write-up (https://www.gamedeveloper.com/design/scroll-back-the-theory-and-practice-of-cameras-in-side-scrollers): attract the camera toward points of interest. Adapted: on a wide screen the camera leans only 25% toward the runner, so the whole block stays in view; a phone follows at 80%.

## The clean look

The player said the game still looked ugly and "low grain abstract", and asked for pixel art that is understandable and pleasing. The grain came from the shader, not the art: walls were overridden to one near-black grey, filler walls were random noise with stray amber pixels, lights and markers were Bayer-dithered, rain specks and dashed light streaks covered the frame, and a grade lifted the greys toward lavender.

Whenever the game is live (`uLook`, the same switch as the old grade), the scene draws a clean look instead:

- **Palette.** ENDESGA 32 (https://lospec.com/palette-list/endesga-32), a 32-colour open pixel palette: ink, navy, slate, steel, fog and pale for the city; yellow and amber for warm windows; orange, rose and cyan for accents. Flat fills only.
- **Buildings.** Each lot's tint picks a family (plum, green, brick) with a lit and a shaded face, picked from the face normal (screen-space derivatives) against the sun. Upper storeys get two windows each, lit warm or dark by a stable hash of where they are; street level gets a shopfront with an awning in the family's accent and glowing glass. Roofs are light with a pale rim and a steel parapet line, so every building reads as a box from above. Filler blocks are ink with rows of dark glass and one lit window in eight; their rooftop clutter is dropped.
- **Ground.** Navy street with pale centre dashes and crosswalks where the alleys cross, slate alleys with paving joints, steel sidewalks, hard shadows cast from the lots away from the sun, and sign light in two flat bands.
- **Searchlights.** A pool of warm light on the street and roofs, with a 0.09-tile pale rim at exactly the catch radius and a faint lift in the near-miss band; it turns red as the meter fills. This is the skill's "light sliding across the floor", drawn in the ground shader, so it needs no blending.
- **Outlines.** A 1-pixel ink outline wherever the depth jumps (the depth buffer is now a texture the composite samples), drawn on the farther pixel. Adapted from depth-based edge detection as in Roystan's outline shader (https://roystan.net/articles/outline-shader/); normals were not needed, because faces already differ in colour.
- **The runner.** The slice stack read as an orange blob from a 62-degree camera, so in play the runner is the atlas's side-view sprite (idle, four run frames, hack, spotted) drawn as a camera-facing billboard standing on its feet: the HD-2D approach of Square Enix's Octopath Traveler, 2D characters in a 3D world. It flips by its direction across the screen and is recoloured into the palette (orange hood, skin, slate trousers, ink boots). The detection and hack meter floats above its head.
- **Markers.** Solid, never dithered: track dots, a stepped beam, a two-tone shard, an ink-lined runner ring. Bursts of dots float up for a shard (pink), the hack (amber), a catch (red), the escape (green) and a dash (cyan).
- **Sign plates.** The black backing becomes a slate panel in a steel frame.

Scene checks (`uLook` 0) keep the base look, because `stack.e2e`'s colour classifiers are written against it.

## Feel numbers

| Thing | Value | Why |
| --- | --- | --- |
| Walk | 3 tiles/s | unchanged |
| Detect / drain | 0.4 s / 0.8 s | a light crossing the runner's centre catches; a glancing touch does not |
| Safe after a catch | 1.2 s | one light cannot catch twice in a row |
| Near miss | within 0.3 tiles of a ring | tick sound and counter |
| Dash | 0.18 s at 2.8×, 0.9 s cooldown, half fill rate | a timed dart through a gap |
| Hack | 1.2 s standing still in 0.45 tiles | unchanged |
| Tilt | 62 (35 to 87) | below 35 the walls hide the street again |
| Lots | front rows 1, back row and sign lots 2, tower 4 | signs need two storeys |
| Par | 1.5 × the bot's all-shard time | 13, 14, 15, 27, 15 s |

## Jobs

Each job adds one idea. All five are checked by the bot: escapes with three stars and is never spotted, each checkpoint is out of every light's reach, every light crosses a walkable tile, and par is no looser than 1.67 × the bot's time.

1. First Job: one light swings across the street.
2. Crossfire: two lights cross out of step; the hack switches on a gate light by the east exit.
3. Patrol: a light walks a loop round the street; the hack adds a second, half a loop behind.
4. Long Street: one light runs the whole street; hide in the alleys.
5. Lockdown: a fast swing, a loop round both alleys, and a gate light after the hack.

## The bot

`createHeist().autoNext` finds the path to the next goal and commits to the farthest tile it can reach and then wait at for 1.4 s with every light clear. If none, it waits if it is safe, otherwise steps to a safe neighbouring tile. Node and the browser run the same code.

## Cutaway details

A face is built only above its neighbour's roof, so two touching lots share walls that do not exist. Cutting one alone would open a hole in the other, so a cut spreads to every touching lot over one storey. A target inside a box (a light at the end of its swing over a roof) is not hidden by it, so that box is not cut. Filler blocks have full-height walls with no storeys, so a cut filler drops whole. Sign plates stand on storeys 0 and 1 and stay on a cut lot.

## Input and motion

Touch behaviour (drag to run, two fingers to turn, touch wording) follows `(pointer: fine)`, not the window width, so a landscape phone and a tablet behave as touch screens. `prefers-reduced-motion` drops the screen shake, keeps flashes to a low tint and holds the alarm tint steady.

## Scene-check mode

Unchanged: any `__test` call other than `heist*`, `hud`, `state`, `roofs`, `project`, `pixel` and `view` switches the heist off, so `stack.e2e` sees the plain block. `ready()` is such a call, so heist checks wait on `heistReady()`. In that mode the kiosk and door stand at `world.goals`.
