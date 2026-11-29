# Neon Stack

A lab game. One rainy night block, drawn with raw WebGL2 as stacks of flat slices. There is no build step and no image file in the scene. Serve `public` and open `/neon-stack/`.

`?seed=` fixes the building heights and which wall each sign stands on. The same seed is the same block.

The page starts on a slow spin. The first tap or click drops you in the alley. After that, tap or click a tile to walk there at 3 tiles a second, around the buildings and the parked car. One finger, or the right mouse button, turns the view. A second finger dragged vertically, or the wheel, tilts it. Tilt stays between 20 and 87 degrees and starts at 55. Q and E turn, and WASD walks, on a wide screen. A drag never also walks.

The runner wears ochre. Idle and the two run poses are a stack of horizontal slices that turns to face the walk. Crouch, hack, and spotted stay a flat card. The stack is darker at the feet and casts a contact shadow on the street, away from the sun. A building between the camera and the runner loses its upper slices. Where a wall still covers the runner, the hidden part is a flat paper silhouette.

Five signs and the car's underglow are steady lights. The open eye is the only sign that flicks off, for about 80 ms every few seconds. The barrel is the amber light, flickering beside a sign. `window.__test` can aim the camera, move the runner, force the cutaway, and switch a sign off. A switched-off sign's tubes go mid-grey and its light fades over 150 ms.

Coordinates: `player.x` and `player.y`, and each light's `x` and `y`, are tile positions on the 6 by 6 block. A light's `z` is its height in world units. One tile is 32 units.

A browser without WebGL2 gets a line of text saying so.

## The heist

Grab up to three magenta data shards, hack the terminal at the north end of the street (stand still in the amber ring for a little over a second), then reach the exit in the west alley. Each shard takes 2 s off the final time. Gold needs all three shards and a final under 7.5 s (as shown, in tenths), silver a final under 11 s, and any finish is bronze. The best run is kept on the device.

A searchlight sweeps the street. When it passes close it flickers red; when it catches the runner the world holds for a beat and the runner goes back to the start, but a hacked terminal stays hacked. The hack sets off the alarm: the street light speeds up and a gate light crosses the alley to the exit, so wait at the corner and time the dash. Wait out the street light in the side alleys.

Controls: tap or click to walk, WASD or the arrows, a gamepad's left stick. Q and E, a right drag, or LB and RB turn the camera. Tap, click, R, Enter, or A or Start run again. The sound button or M mutes. A browser does not let a gamepad start sound, so a gamepad player hears it after their first tap, click or key. `?autopilot=1` lets a bot play.

Any `window.__test` call other than `heist*`, `hud`, `state` and `roofs` switches the heist off for that page, so scene checks see the plain block. `qa/neon/heist.e2e.mjs` drives the heist and the autopilot.
