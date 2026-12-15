# Full Swing 2.0.0 verification

## Opening chase

The 1.36 audit recorded a 197 m gap while the badge reported 6 m horizontally. Chaining timed boosts climbed from 188 m to 369 m. Version 2 spends height on the opening avenue while preserving directional tricks, hand targeting and free ride.

A fresh 390 × 844 touch run with a 120 ms reaction and 1 s between grips released at 183 m and 135 m. The third press caught the runner and reached the crew at street level. The phone sequence finishes with a seven-hit combo. The preview uses deterministic frame stepping, with no edits to the player's position, health or mission state.

| Check | Result |
| --- | --- |
| Initial recast sweep | 9 of 12 approaches reached the crew. A low transfer and repeated taps accounted for the misses. |
| Final recast sweep | 12 of 12 reached the crew. Portrait and landscape, 30 and 60 Hz physics input, 90–300 ms response, 0.25–2 s between holds. The first attachment is visible for at least 150 ms. |
| Mouse | Rapid 200 ms recasts originally reversed under the second crane. With the redundant kick removed, 0.2, 0.8 and 1.4 s recasts got into reach. |
| Movement | Launch, steering, flip, corkscrew, recovery and dive passed. Arm span went from 1.36 m to 0.86 m as the dive accelerated, then 1.44 m gliding. |
| Interface | Both orientations at 320 × 568, saved chapter starts, 197 m overhead and blocked shots, trial exclusion, pressure and takeover by the Gauntlet passed. |
| Interruption | The timer, line and position stayed fixed during a simulated background and return. The same wrist re-gripped without a new cast. |
| Offline and upgrades | A failed installation kept the playable build. A complete update waited for a menu and preserved local data. Both modes started offline. WebGL disabled showed Retry and Exit. |
| Controls | Device help and keyboard focus, partial sensor permission, system motion, one touch finisher, cue and mute preferences passed. |

## Combat and performance

The simulation used 16 seeds at each of three reaction times. The 180, 300 and 430 ms groups cleared a mean 13.50, 7.88 and 6.56 rounds respectively, capped at 240 s of play per run. Desktop and touch browser runs exercised warnings, charges, round transitions, defeat and score persistence.

Chromium 156 on Linux, i9-14900K and RTX 4090, 390 × 844 CSS pixels at DPR 2. Two consecutive round-three fights in one tab used the debug setup and health replenishment for sustained load. Each had five standard enemies and a brute. These measurements describe that host.

| Metric | First fight | Second fight |
| --- | ---: | ---: |
| Sample period | 8.73 s | 9.38 s |
| Frames per second | 60.0 | 60.0 |
| Frame interval p95 | 16.7 ms | 16.8 ms |
| App CPU p95 | 2.1 ms | 2.2 ms |
| JS heap at end before collection | 16.69 MiB | 17.42 MiB |
| JS heap after collection | 15.18 MiB | 15.70 MiB |

34 simulated touchscreen presses produced 24 punches and ten kicks. Pooled event-to-render submission measured 38.5 ms median and 52.8 ms p95, excluding GPU completion and panel latency. A first-punch program compilation was found during profiling. After prewarming the afterimage the program count stayed at 49 through the first four strikes. The settled title drew zero frames in 2.2 seconds compared with 66 in the original test.

## Repeatable checks

Run the Node suites under `qa/vr/*.test.mjs`, then `qa/vr/avenue.e2e.mjs`, `continuity.e2e.mjs`, `intercept-missions.e2e.mjs`, `intercept-settings.e2e.mjs`, `gauntlet.e2e.mjs`, `pwa.mjs` and `audio.mjs`. For the city flight, rider motion and Skyline browser suites serve `public/` on port 8765 and point `SKYLINE_BASE` at the game directory. For the combat sweep run `node qa/vr/gauntlet-bot.mjs 240 0.30 16` and vary the middle argument.

## Physical device checks remain open

The browser and emulated XR checks do not measure phone thermals, peak device memory, battery drain, input-to-display latency, physical orientation sensors, actual app switching on iOS or Android, music audibility through phone speakers, or performance on a standalone Quest. Audio was checked programmatically. An existing pre-2.0 installation may show its cached title until the new worker finishes and the game is reopened.
