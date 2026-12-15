# Runner ring

The clean look already draws a 1 px outline where the depth jumps, in the composite pass of `public/neon-stack/render.mjs`. This change uses that same gate (`max(6, z * 0.035)`) for the scene-check runner only.

Runner body pixels store alpha 0. Everything else keeps alpha 1. When a sign is within 2 tiles, the composite pass paints the sign colour on a non-runner pixel that touches a runner pixel and sits farther than that depth gate. The ring follows the silhouette that was actually drawn. It is one pixel on every side, including the side facing the sign.

A per-slice halo is not used. Sampling a 2 px reach on every 12×10 cell, or on a flat card that does not match the stack, fills in or sits off to one side.

Crouch and spotted use the same `placeCard` as main. The hack card is placed on the idle stack's hair and sole. Ochre stays on the hood. The torso and the arms are the body (#2B2A33) with a #4A4852 lip.

The slice rotation is unchanged. Its turn is `cos(π − h), sin(π − h)`, determinant +1, so east, west and the diagonals stay visible.
