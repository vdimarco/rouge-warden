# 1.31 animation checks

Compared 360 simulation steps at 60 Hz from a right tap and repeat taps on idle. Reviewed 30 fps recordings in portrait (390 × 844) and landscape (844 × 390) at double density. During frames entering or in the swing pose in portrait, the maximum movement of either hand relative to the player went from 0.179 to 0.093 m per step and the maximum ankle movement went from 0.156 to 0.109 m. A sleeve mask was deforming shoe vertices. Limited it to the upper body and added a height regression check.

Hero, phone swing, climb, web line, verse, motion default, offline/PWA, motion and physics tests passed. Phone tap traversal covered 174 m in 12 seconds.

## Responsiveness and stability

Headless Chromium on RTX 4090 ANGLE OpenGL, 390 × 844, double density, 1.2 s warmup after skipping the tutorial, 16 touchscreen taps spaced by 500 ms. Matched the previous hero module against the updated one.

| Hero | Frames | Seconds | FPS | p95 ms | p99 ms | Over 50 ms | Input to submit p95 ms |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 1.30 | 511 | 8.516 | 60.0 | 16.7 | 16.8 | 0 | 54.9 |
| 1.31 | 511 | 8.516 | 60.0 | 16.7 | 16.8 | 0 | 64.3 |

Submission time was higher in this short sample. This measures event to frame submission only. Physical display latency, phone sensors, mobile GPU performance, headset and audio remain unverified. The previous SwiftShader performance limitation remains open.
