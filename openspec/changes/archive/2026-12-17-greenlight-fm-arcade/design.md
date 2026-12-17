## Context

The existing jam build also bundles Threadbare. The arcade needs a single game route.

## Goals / Non-Goals

Keep both Greenlight modes, responsive layouts and sound. Preserve the original game design.

## Decisions

Bundle only Greenlight game assets and use the running canvas for both cabinet screens. Install the arcade quiet script first and expose the shared switcher on desktop and touch. Mirror the Strategy group in the Alley. Use the folder commit dates in both indexes.

## Risks / Trade-offs

The Corridor has embedded data and fixed shader counts. Verify the counts, orders and launches in browser tests. To roll back, revert the integration together with its cabinet and dates.

The bare root uses the illustrated browser, so the game also needs a thumbnail, a cover, a caption, a night skyline route and its own traffic-signal collectible. Its arcade analytics tag uses the same ID as the cabinets. Test both modes at 390 and 1280 pixels. Check classic title fit and launch at 320, 390 and 1280 pixels plus the short 360 × 640 and 800 × 600 layouts.
