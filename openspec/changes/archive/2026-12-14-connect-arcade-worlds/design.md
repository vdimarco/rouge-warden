## Direction
Draw the lake, shore, rooftops and other places in the existing faceted console style. Give each game a distinct collectible based on its cover or activity. Keep the two in view long enough to read on a vertical screen. Preserve the actual destination cover behind the gate.

## Rendering
Each entry in the catalog has a landscape, weather, portal colors and a pickup. The ride planner chooses from the vehicles that fit each endpoint. Keep the same vehicle if it can cross both worlds or change it at the catch. Give overlapping routes different camera moves and reveals. The two landscapes share the same camera path.

The [Three.js clipping documentation](https://threejs.org/docs/pages/Material.html) informed how we divide the scene. A flat plane would slice through buildings. Instead, the shaders use complementary pixel masks around the catch point in a single depth buffer. An expanding ring, square or diamond brings in the new sky and landscape. Use the [Three.js voxel geometry technique](https://threejs.org/manual/pages/voxel-geometry.html) to build solid pixel collectibles with hidden faces removed. Reuse the designs in the Canvas renderer. Keep distance, color and object motion a function of scroll position and the stable route seed.

## Input
Release the animation target as soon as the scroll position settles within the snap tolerance. A click on the first frame of a fully returned cover should take the player forward again.

## Verification
Check game coverage, both ends of each journey across seeds, filtered collections, reversal, repeated travel, actual desktop and touch input, reduced motion and Canvas. Inspect rendered samples on desktop and portrait layouts and verify launch destinations.

## Results
The route checks covered 55 different objects, both endpoints and a common camera path. A separate stress run exercised 70,000 returns across seven collections. Chromium checks passed on desktop and emulated phones in WebGL and Canvas, including a fresh departure after a reversal, a pinch, search and reduced motion. A controlled frame check reproduced the last-frame rounding issue and confirmed the fix. Cover and Play link checks passed at six viewport sizes. The original arcade views passed their navigation suite. No physical phones were available.
