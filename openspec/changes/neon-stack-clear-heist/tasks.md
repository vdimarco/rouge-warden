# Tasks

- [x] Rules in `heist.mjs`: five jobs, lights (sweep and loop), detection meter, checkpoints, stars, progress, dash numbers, autopilot
- [x] `qa/neon/heist.test.mjs`: the bot clears every job with three stars and no catch; checkpoints, reach, tracks, par, stars, progress, detection, dash
- [x] Low block: lots 1 and 2 storeys, tower 4; lower filler ring and skyline cards; machine to the south curb; terminal kiosk at street level
- [x] Camera: tilt 62 (35 to 87), whole block on a wide screen, phone follows; cutaway for the runner, goal, shards and lights, with a lid at one storey
- [x] Markers: catch ring and near-miss halo, light tracks, runner ring, guide path, goal ring and beam in the goal's colour, shard beams
- [x] Title card with goal, legend, job picker and stars; HUD with job, par and steps; messages; "!" meter; result card; touch dash button
- [x] Sound: dash, detection tick, finish by stars
- [x] Gamepad: d-pad or stick picks a job, A starts and goes on, B dashes, X retries, Back to the job list
- [x] `qa/neon/heist.e2e.mjs` rewritten for the jobs (title, visibility at four turns, detection, near miss, catch and checkpoint, hack, dash, stars, progress, result controls, autopilot on all jobs, four layouts)
- [x] Review round (four reviewers, each finding checked by a skeptic; 14 held up), all fixed: touching lots are cut together so a shared wall never leaves a hole; cut filler blocks drop whole instead of floating a lid; a light over a roof does not cut that lot, and sign plates stay on cut lots; a phone keeps the far side of the block in frame; cards sit below the top buttons and small phones get a compact card; the HUD and messages use the full width; touch is detected by input, not width; the wheel on the job list only tilts; a focused button's Enter does not also act on the page; Space and the first half second after the finish do not skip the result card; locked jobs flash on the card; the dash button answers a click; reduced motion drops the shake, the flash and the pulse; the escape check runs on a set clock and checks a slow run misses stars; the message check uses a fresh shard; `--pars` suggests 1.5 ×
- [x] Clean look: ENDESGA 32 palette, two-tone faces with windows and shopfronts, light roofs, clean ground with crosswalks and hard shadows, searchlight pools, depth outlines, solid markers, panelled sign plates, quiet filler ring
- [x] Runner as a camera-facing sprite with a four-frame run, flipped by screen direction, recoloured; meter above the head; bursts for shard, hack, catch, escape and dash
- [x] `qa/neon/stack.e2e.mjs` passes (243 checks) with checks updated for the low block, the moved machine and the 35 to 87 tilt; its signs-off rim check read the framebuffer upside down and now reads it the right way up
- [x] `node qa/arcade/quiet.mjs --only=neon-stack` passes (32 of 32); `qa/neon/heist.e2e.mjs` passes (134 checks); `node qa/neon/heist.test.mjs` and `node qa/neon/stack.test.mjs` pass; `qa/arcade/machines.mjs` passes for Neon Stack (its two failures are the unrelated `/x/` page on main)
- [x] README, Corridor screen art and text
- [x] The Updated date, from the game commit (2026-11-29T16:38:37-05:00); move it again after a squash merge
- [ ] A person plays every job on a phone and with a gamepad (the gamepad path has no automated check)
- [ ] `openspec validate neon-stack-clear-heist --strict`: the OpenSpec CLI is not installed here
