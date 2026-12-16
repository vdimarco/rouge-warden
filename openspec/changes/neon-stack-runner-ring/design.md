# Runner ring

The clean look already draws a 1 px outline where the depth jumps, in the composite pass of `public/neon-stack/render.mjs`. This change uses that same gate (`max(6, z * 0.035)`) for the scene-check runner only.

Runner body pixels store alpha 0. Everything else keeps alpha 1. When a sign is within 2 tiles, the composite pass paints the sign colour on a non-runner pixel that touches a runner pixel and sits farther than that depth gate. The ring follows the silhouette that was actually drawn. It is one pixel on every side, including the side facing the sign.

A per-slice halo is not used. Sampling a 2 px reach on every 12×10 cell, or on a flat card that does not match the stack, fills in or sits off to one side.

Crouch and spotted use the same `placeCard` as main. The hack card is placed on the idle stack's hair and sole. Ochre stays on the hood, narrowed to idle's dome. The torso and the arms are #4A4852, with #2B2A33 on the shadow side and a 1 px #5E5B66 rim on the lit edge. The shoes are idle's #424049. The hack card uses the stack foot's depth, so the west wall does not cover the sole, and it lays idle's footprint shadow on the street.

The slice rotation is unchanged. Its turn is `cos(π − h), sin(π − h)`, determinant +1, so east, west and the diagonals stay visible.
