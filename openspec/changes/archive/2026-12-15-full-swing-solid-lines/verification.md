# Full Swing 2.2.0

Chromium on a desktop GPU, using emulated touch in portrait and landscape. No physical phone, headset, controller or sensor measurements.

- Six of eight initial cast checks failed in 2.1.0. All ten now pass, including two extra front-wall cases. Over water and above the city, each press produced one miss with zero active frames and zero position or velocity drift against an untouched fall.
- A local sweep of 6,284 launch positions found 638 blocked candidate lines before the first-contact correction and zero after it. The controlled route completed 20 swings on 17 buildings with 7.64 m minimum foot clearance.
- A high corkscrew now connects to a lower roof before diving. The 0.8 s tap route reached the waterfront and splashed in 2.1.0. It now found a reachable wall and averaged 24.6 m/s over the recorded run.
- Skyline's first automatic and held catches had moved 124 m and 177 m backward. They now advance 0.369 m and 0.368 m respectively. All 13 sampled contacts were on rendered structures.
- All 35 Node suites passed. The development Gauntlet passed 79 cases on seed 19, then 81 on seed 20 with both flight modes included. No differences in shared cases. All 12 touch approaches and both retries passed. Install, interrupted update, offline start, code upgrade and self-contained file checks passed.
