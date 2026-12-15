# Full Swing 2.3.0 wall movement

## Movement

- At the east face of tower 48, an incoming 10 m/s inward and 20 m/s sideways used to stop for one step and then go straight up. The same approach now keeps 19.9 m/s along the building on contact and 19.2 m/s after 0.25 seconds.
- The tangent test at x = -112 falls 1.95 m in 0.4 seconds under gravity. Before correcting the contact normal, the rider only fell 0.05 m.
- Swept 4,122 approaches from both directions near the ends of tall box faces in the generated city at 120 Hz. No sampled chest penetrations over 1 mm. The five deterministic momentum tests cover an open edge, a rounded turn, a run and jump, gravity and a downward catch.
- Six line tests cover high and low anchors, tap and hold, glancing passes and a cast still in flight. The wall never takes a held line.

## Verification

- All 37 Node test files in qa/vr passed, including the 87 physics checks.
- VR_GPU=1 node qa/vr/gauntlet-loop.mjs passed exploration seed 21 with 93 checks, then seed 22 with 94 after including the pose suite. No changes in the shared cases on the second pass.
- The 12 browser wall approaches cover desktop, portrait and landscape at 30 or 60 Hz. Glances kept over 99% of sideways speed at contact. The jump control left the wall in its first frame.
- The 12 animation cases sample 524 frames. The camera cleared the wall in all samples. Portrait vertical drift during a direct run measured 1.8%. In climb.e2e.mjs the roof pull-up moved the camera at most 0.144 m per frame at 60 Hz, down from 1.703 m.
- climb, phone-swing, phone-controls, spider-world, holdchain, continuity and pwa passed locally. The tap-only phone run averaged 26.7 m/s. Continuity checks include pause while attached and regrip.
- Browser checks use desktop Chromium and emulated touch. No physical phone or headset was exercised.

## Catch timing in 2.3.1

The fallback model check caught a queued climbing step during the initial brake. The regular model reproduced it too. Wait for the catch to finish before measuring stride distance. Starting a climb ten frames after the test approach now keeps a continuous grip. Both climb.e2e.mjs and hero.mjs pass, including the fallback, the model file and emulated headset checks. The release camera test also passed at 30, 60 and 120 Hz.
