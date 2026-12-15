# Runner ring

The clean look already draws a 1 px outline where the depth jumps, in the composite pass of `public/neon-stack/render.mjs`. This change uses that same gate (`max(6, z * 0.035)`) for the scene-check runner only.

Runner body pixels store alpha 0. Everything else keeps alpha 1. When a sign is within 2 tiles, the composite pass paints the sign colour on a non-runner pixel that touches a runner pixel and sits farther than that depth gate. The ring follows the silhouette that was actually drawn. It is one pixel on every side, including the side facing the sign.

A per-slice halo is not used. Sampling a 2 px reach on every 12×10 cell, or on a flat card that does not match the stack, fills in or sits off to one side.

Flat crouch and spotted cards, when the heist is off, scale so their opaque box covers the same screen span as the eight corners of the stack at the current yaw. The hack card is placed on the hood's opaque pixels and the ground under the idle foot, and its hair is drawn wider than that uniform scale so the hair mass matches the stack without pulling the arms in. Its light-grey legs (#4A4852), below the hip only, are recoloured to the body (#2B2A33). The heist billboard still uses `placeCard` with boost 0.85.

The slice rotation is unchanged. Its turn is `cos(π − h), sin(π − h)`, determinant +1, so east, west and the diagonals stay visible.
