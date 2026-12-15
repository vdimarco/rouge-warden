## Decisions
Keep the high reveal, but let the first chase spend its height reaching the street. Preserve player steering, manual tricks, and the optional free ride. Use the same runner position for reach, feedback and camera guidance. Decouple available controls from sensor permissions. Keep the old cache until the new release is complete.
## Prior art
Reuse the existing swing-highrise techniques and references for the camera, two-bone posing, rig smoothing and material response. Use the existing city geometry and lighting for the flight route.
## Verification
Compare 390 × 844 recorded touch launches to 1.36. Exercise compact landscape, desktop, the combat Gauntlet, interrupted input, upgrades and offline launch. Record hardware gaps explicitly.

## Rider presentation
- [Three.js shadows](https://threejs.org/manual/pages/shadows.html) demonstrates a soft patch under a moving actor. Use a single small ground plane for two shoe contacts and the body shadow. Limit it to the surface supporting the character and fade it as the feet rise.
- [WebGL Fundamentals on directional lighting](https://webglfundamentals.org/webgl/lessons/webgl-3d-lighting-directional.html) describes the normal and light direction calculation. Use the world sun, a visibility sample against buildings, and a camera fill to keep the jacket legible.
- Stage the push-off, shoulder load, leg extension and landing using overlapping action, following the animation principles already used for the hair. Measure body slope, arm span and clearance during a controlled dive and glide at portrait and landscape aspect ratios.

## Chase
Place the first swing under the trolley of a rooftop crane. Its mast and hook share the city's collision map. Use the [Three.js InstancedMesh pattern](https://threejs.org/docs/pages/InstancedMesh.html) for repeated truss members with per-instance transforms and colour. One material and one draw across all the cranes. Neutral releases on the opening descent direct some of the launch speed downward. Swipes, free look and manual aim retain control.

## Combat and launch
Use [WebGLRenderer.compileAsync](https://threejs.org/docs/pages/WebGLRenderer.html#compileAsync) in idle time for the existing skinned afterimage. In the profiling trace the first punch compiled a shader during a fight. Fade the existing mission beam on approach so it no longer obscures the opponent. Preserve aimed traversal and only widen close combo targeting for a dedicated pad press. Give a paused player 1.1 s to re-grip a held line.
