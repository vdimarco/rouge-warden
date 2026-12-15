## Gameplay
Keep forward flight and a safety catch. On the way up, light the thread gold for roughly half a second. Manual releases in that window add momentum and extend the chain. An upward swipe launches a flip and a horizontal drag steers into a twist. Provide a keyboard equivalent and a clear view setting. Store the best chain locally. Tune the camera off velocity, arc and trick with damping rather than constant oscillation.

## Rendering
For backlit atmosphere use the radial sampling idea from [GPU Gems 3 chapter 13](https://developer.nvidia.com/gpugems/gpugems3/part-ii-light-and-shadows/chapter-13-volumetric-light-scattering-post-process) at low resolution using the bright pass. Model small flocks with individual wing phases, common heading and separated lanes inspired by [Reynolds](https://www.red3d.com/cwr/boids/). Keep city props batched. Preserve the original hero and existing missions. Cap phone pixel count and validate the perspective at 390×844 and 844×390.

## Flight and street detail
For the fitted jacket, feather crest and overlapping hood and hair motion, adapt [Mitchell, Francke and Eng's illustrative lighting](https://cdn.steamstatic.com/apps/valve/2007/NPAR07_IllustrativeRenderingInTeamFortress2.pdf) and [Lasseter's animation principles](https://philipclaude.github.io/csci461f25/papers/Lasseter_1987_Principles_of_traditional_animation.pdf). Retain the mission suit outside this view.

Group each traffic type using [Three.js InstancedMesh](https://threejs.org/docs/pages/InstancedMesh.html) and use analytical ground patches inspired by [Three.js Shadows](https://threejs.org/manual/pages/shadows.html). Match movement to simulation time and use the same pavement height on land and on the suspension deck. Recorded previews and sound are derived from the game simulation.
