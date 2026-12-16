# Full Swing 2.4.0 verification

## Wall runs

The fixed-step tests in `qa/vr/wall-corners.test.mjs` circle the same tower in both directions, check the distance travelled every tick, and reject an unsupported turn. They exercise a light stick, accelerating from a grip or rising run, coasting, a missed cast, and jumping partway through a turn.

The browser tests in `qa/vr/wall-corners.e2e.mjs` stage the approach to tower 948 and use keyboard or touch input from there. They check body and camera clearance, the first frame of flight, the two strand endpoints and the first building hit. An additional sweep of 12 cast times on each side and layout kept at least 95% of horizontal speed through the catch and the next 150 ms. The inputs were tested at 1280 by 800 and 390 by 844 at 60 Hz, plus 844 by 390 at 30 Hz.

## Strand

`qa/vr/web-line.e2e.mjs` compares rendered pixels with and without the strand. The bright core tapers with distance along the line. The free end retracts over nine 60 Hz steps while the anchor stays put. `rope-read` checks a bright sky and a dark facade on desktop and portrait layouts. The same renderer serves Skyline. `web-uploads` checks one and two lines, fade, expiry and reattachment.

The Gauntlet now includes six corner routes and the strand test. Startup, climbing, training, camera, held casts, phone controls and offline checks also run separately. These are Chromium tests on a local GPU with simulated touch input. Physical handsets, headset performance and motion sensors were outside this run.
