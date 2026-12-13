# In Full Swing 1.30 play review

The base mesh and 24-bone rig are shared with the original game. The new silhouette is tailored once at load, then lit and printed in the vertex and fragment stages. The city retains its collision and route map. One original, generated 2 × 2 mural atlas supplies the gateway and district artwork. No additional building draws. The character and head pieces with outlines total 25,800 triangles, inside the 26,000 limit.

## Phone and desktop
- Captured the opening, catch and flight on Chromium touch emulation at 390 × 844 and 844 × 390, double density, and inspected desktop at 1600 × 900. Replayed the flight at 60 simulation steps per second, captured at 30 fps without audio.
- A shorter portrait boom initially changed tap selection. Restored the previous portrait reach. The 12 second phone tap test covered 222 m, with four flings. The closer camera applies on wide phones.
- Hero, phone controls, phone swing and movement, web line, web uploads, gold ring, layout, camera, electric ink, verse, physics, city, motion and offline checks passed. Manual phone sensors, real-device frame pacing, sound and headset playback are unverified.

## Responsiveness and stability
Headless Chromium, ANGLE OpenGL RTX 4090. Skip intro and tutorial, play with debug metrics after 1.2 s warmup. Match the previous JavaScript against the updated code. Portrait uses ten touches separated by 800 ms. Desktop uses E held 4.1 s, coast 580 ms, E held 2.7 s and coast 900 ms.

| Mode | Version | Frames | Seconds | FPS | p95 ms | p99 ms | >50 ms | Inputs | Input to submit p95 ms |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Portrait | 1.29 | 499 | 8.316 | 60.0 | 16.7 | 16.8 | 0 | 10 | 53.4 |
| Portrait | 1.30 | 499 | 8.316 | 60.0 | 16.7 | 16.8 | 0 | 10 | 64.3 |
| Desktop | 1.29 | 496 | 8.266 | 60.0 | 16.7 | 16.8 | 0 | 2 | 17.9 |
| Desktop | 1.30 | 497 | 8.283 | 60.0 | 16.8 | 16.8 | 0 | 2 | 18.4 |
| Portrait repeat | 1.30 | 600 | 10.000 | 60.0 | 16.7 | 16.8 | 0 | 24 | 49.0 |
| Portrait repeat | 1.29 | 600 | 10.000 | 60.0 | 16.7 | 16.8 | 0 | 24 | 49.8 |

Repeated in reverse order at 417 ms touch intervals because the first 10-touch run had a higher p95. The repeat showed similar submission timing. Event to submission omits GPU completion and display latency. These are short browser samples on desktop graphics hardware. No physical mobile performance score assigned.

## Software renderer limitation
The separate 1280 × 800 SwiftShader swing-meter check failed the frame gate on both builds at 786 × 491 internal resolution. After 36 warmup steps and 24 driven presses, 1.29 recorded 23 intervals over 7.023 s, 3.27 FPS, 1450.7/1607 ms p95/p99, five intervals above 50 ms and 2.4 ms input to submit p95. Version 1.30 recorded 23 intervals over 7.558 s, 3.04 FPS, 1367.6/1436.8 ms p95/p99, six intervals above 50 ms and 1.9 ms input to submit p95. Both passed the input gate. Software-only playback remains unsuitable. Hardware release validation remains open.
