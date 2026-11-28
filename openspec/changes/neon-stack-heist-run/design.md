# Design

## Sources

- Searchlight and beam rims: ordered dithering with a 4×4 Bayer matrix ([Ordered dithering](https://en.wikipedia.org/wiki/Ordered_dithering)). The renderer has blending off and draws opaque pixel art, so light is shown as a dithered rim instead of alpha. The sprite-stacking skill uses the same 4×4 Bayer edge for its shadows.
- Stealth reading: a moving light that the player waits out, as in top-down stealth games. No single source; the rules below are this game's own.

## Rules

- The searchlight is a disc of radius 0.8 tiles that sweeps the street along y between 1.6 and 4.0 on a 7 s cosine, while x swings between 2.5 and 3.5 on a 3 s sine. It catches the runner within 0.55 tiles, so at its extremes it reaches both curbs (x 1.95 to 4.05) and there is no safe lane. Sampled over 300 s, its closest approach is 0.65 tiles to the edge of the hack zone, 1.2 to the spawn, 2.06 to the exit, and at least 1.0 to the centres of the alley tiles off the street, which are the places to wait.
- Caught: the spotted pose for 0.9 s, the disc turns red, then the runner is back at the spawn. A hacked terminal stays hacked.
- Hack: stand still within 0.45 tiles of the terminal (`HACK_R`) for 1.2 s. The amber ring is drawn inside that radius. Moving away drains the hack twice as fast as it fills.
- The clock starts on the first step and stops at the open exit. The best time is in `localStorage` (`neon-stack-best`), read and written in `try`.
- Restart: a tap, or a left click, that both starts and ends on the finished run, or R or Enter. A press held across the finish, a right or middle click on desktop, and a cancelled pointer do not restart.
- The clock rounds to tenths before it splits minutes and seconds.

## Draw

Three kind-17 slices ride the existing instanced draw: the searchlight disc (sign 0, sign 1 when caught), the goal ring (sign 2) and an upright goal beam three tiles tall (sign 3). Still three draws. Filler roofs are kind 11 with sign 1 and draw as dark tar with a 4 px grit; each filler gets two kind-12 props.

## Checks stay valid

Every `window.__test` call other than `heist*`, `hud`, and the read-only `state` and `roofs` switches the heist off for that page, so the scene checks in `stack.e2e.mjs` see the block without the searchlight or a moving goal. `qa/neon/heist.e2e.mjs` drives the heist with `heistOn`, `heistGo` (walk as a tap does) and `heistSweep` (pin the light).
