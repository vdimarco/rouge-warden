# Sunset lighting checks

Reviewed matching portrait 390 × 844 and landscape 844 × 390 simulated touch launches at 2× density and a desktop E swing at 1600 × 900. Checked shoe contact, skyline reflection, lit rooms and silhouette. No shader or page errors in the final capture. City, electric ink, verse, hero and offline checks passed.

## Responsiveness and stability

Headless Chromium on ANGLE OpenGL RTX 4090, 1600 × 900. Skip intro and tutorial, warm up 1.2 seconds and reset debug stats. Hold E for 4.1 s, coast 580 ms, hold 2.7 s and coast 900 ms.

| Build | Frames | Seconds | FPS | p95 ms | p99 ms | Frames above 50 ms | Input to submit p95 ms |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 1.28 | 497 | 8.283 | 60.00 | 16.8 | 16.8 | 0 | 11.2 |
| 1.29 | 496 | 8.266 | 60.00 | 16.7 | 16.8 | 0 | 22.5 |

Frame pacing was stable. Input to submission was higher in the second run. Two input events per run are insufficient to establish a trend or measure display latency. Phone and headset hardware scores remain unverified.
