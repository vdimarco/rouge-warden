# In Full Swing 1.28 checks

## Responsiveness and stability
Headless Chromium, ANGLE OpenGL on RTX 4090, 1600 × 900, debug play after skipping the intro and tutorial. Hold E 4.1 seconds, release 580 ms, hold E 2.7 seconds and coast 900 ms. Each window lasted 8.283 s with two input samples.

| JS | Frames | Mean FPS | p95 ms | p99 ms | Over 50 ms | Input to submit p95 ms |
| --- | --- | --- | --- | --- | --- | --- |
| Previous | 493 | 59.52 | 16.7 | 16.8 | 1 | 51.6 |
| Updated | 494 | 59.64 | 16.8 | 16.8 | 0 | 49.8 |

Similar frame pacing in these short runs. Input measures event through frame submission only. Two inputs cannot establish a latency trend.

## Emulated touch
390 × 844 at double density, 480 fixed 60 Hz steps, initial right tap and retry every ten steps when idle. On unobstructed airborne frames the largest frame change relative to the player fell from 2.887 to 0.342 m for the camera and 1.135 to 0.240 m for the right hand. Unchanged airborne hand poses fell from 381 to zero. Also inspected landscape and compact phones. Fixed steps measure animation continuity independently of render speed.

Physical phone frame pacing, motion hardware, headset and input-to-display latency remain unverified. No physical hardware rubric score assigned.
