# Neon Stack

A lab game. One rainy night block, drawn with raw WebGL2 as stacks of flat slices. There is no build step and no image file in the scene. Serve `public` and open `/neon-stack/`.

`?seed=` fixes which wall textures, windows and roof props the block gets. The lots stay low so the camera sees into the street: the two front rows are one storey, the back row and the sign lots two, and the tower at the back corner four.

The page opens on the job list over a slow spin of the block. Tap or click a tile to walk there at 3 tiles a second, round the buildings and the corridor machine on the south curb. WASD or the arrows walk; Q and E, a right drag, or two fingers turn the view; the wheel or a two-finger drag tilts it, between 35 and 87 degrees, starting at 62. A wide screen shows the whole block; a phone follows the runner. A lot over one storey between the camera and the runner, the goal, a shard or a light is cut to one storey with a lid, and the runner always stands in a cyan ring.

In play the block is drawn in a clean pixel look: the ENDESGA 32 palette, flat fills, lit and shaded faces with windows and shopfronts, light roofs, a 1-pixel ink outline wherever the depth jumps, and searchlights as pools of light. The runner is a camera-facing sprite with a four-frame run. Scene checks draw the base look described next.

The runner wears ochre. Idle and the two run poses are a stack of horizontal slices that turns to face the walk. Crouch, hack, and spotted stay a flat card. Five signs are steady lights; the open eye flicks off for about 80 ms every few seconds.

Coordinates: `player.x` and `player.y`, and each light's `x` and `y`, are tile positions on the 6 by 6 block. A light's `z` is its height in world units. One tile is 32 units.

A browser without WebGL2 gets a line of text saying so.

## The heist

Five short jobs, each adding one idea: First Job, Crossfire, Patrol, Long Street and Lockdown. In each, hack the terminal (stand still in the amber ring for 1.2 s), then reach the exit (the green ring). Three magenta shards are optional. A dotted guide path runs from the runner to the next goal. Each job awards three stars: escape, all three shards, and a time under par. Escaping a job opens the next; stars and best times are kept on the device.

Searchlights sweep or patrol the street, and their tracks are dotted on the ground. A light's solid ring is exactly its reach. Standing in it fills a meter over 0.4 s, shown by a red "!" over the runner; step out and it drains. A full meter catches the runner: the world holds for a beat and the runner goes back to the start, or to the terminal once it is hacked. The hack sets off the alarm, which speeds the lights up and, in most jobs, switches on another light by the exit. A dash (Shift, Space, pad B, or the touch button) is a short burst with a 0.9 s cooldown.

Controls: on the job list, left and right pick a job and Enter, Space, a tap or A starts it. In a job, Esc goes back to the list and R restarts. On the result card, Enter or A is the next job, R or X retries, Esc or Back is the list. The sound button or M mutes. A browser does not let a gamepad start sound, so a gamepad player hears it after their first tap, click or key. `?autopilot=1` lets a bot play.

The rules live in `heist.mjs`, with no DOM, so `node qa/neon/heist.test.mjs` plays every job with the same bot in node.

Any `window.__test` call other than `heist*`, `hud`, `state`, `roofs`, `project`, `pixel` and `view` switches the heist off for that page, so scene checks see the plain block; `ready()` is one of those, so heist checks wait on `heistReady()`. `qa/neon/heist.e2e.mjs` drives the jobs and the autopilot.
