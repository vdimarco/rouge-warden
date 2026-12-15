## Direction
Keep the illustrated covers, controls and faceted late-90s look. Mix small, recognizable journeys across open water, clouds, city streets, coral, mountains, stars and arcade tunnels. Each trip should have a readable silhouette at phone size. Vary entrances and exit shapes. A crossing is driven by progress in either direction.

## Generation
Build a local seeded sequence from fresh randomness and ordered game IDs. Prefer scenery related to the games. Prevent duplicate combinations and adjacent repeats, including inside a filtered collection. Isolate each random stream so a landscape is independent of render timing. The seeded approach is informed by [Three.js MathUtils](https://threejs.org/docs/pages/MathUtils.html). Keep the shared camera and batched terrain technique from [Three.js optimization examples](https://threejs.org/manual/en/optimize-lots-of-objects.html). Reuse geometry for repeated small objects following the [instancing example](https://threejs.org/docs/pages/InstancedMesh.html). Provide a lighter Canvas path and preserve the instant reduced motion path.

## Checks
Verify distinct routes across seeds and collections, sample desktop and portrait frames, exercise scroll, reversal, jumps and search, and check alternate graphics support and the original views.
