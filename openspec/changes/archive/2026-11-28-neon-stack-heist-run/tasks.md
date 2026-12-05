# Tasks

- [x] Terminal hack, exit, clock, restart
- [x] Street light, alarm, gate light, catch with hit-stop, flash and shake
- [x] Shards, shard bonus, medals, best run ranked by medal
- [x] Goal ring and beam, the HUD line, the title card
- [x] Night colour grade; dark filler roofs with rooftop clutter
- [x] Sound with a mute button and M; quiet.js first; an entry in `qa/arcade/quiet.mjs`
- [x] Gamepad: stick, LB and RB, A or Start
- [x] Autopilot and `qa/neon/heist.e2e.mjs` (85 checks: title, sound and mute, hack, alarm, both lights and their reach, catches, shards, medals, restart guards, the machine, the grade, three seeds)
- [x] Review fixes, round 2: routes go round the machine and shards only on reachable tiles; mute button blurs and M ignores repeats; medals on the shown tenths; the siren follows a late sound start and stops when checks switch the heist off; the grade keeps the roof lip and skips saturated colours; the title always states the gold rule
- [x] `node qa/neon/stack.test.mjs` passes
- [x] `qa/neon/stack.e2e.mjs` passes (244 checks; scene-check mode is ungraded)
- [x] `node qa/arcade/quiet.mjs --only=neon-stack` passes (32 of 32)
- [x] Corridor screen art redrawn from the new look; Updated date moved to the game commit
- [x] A person plays a run on a phone and with a gamepad: carried into `neon-stack-clear-heist`, which replaces this run
- [x] `openspec validate neon-stack-heist-run --strict`: not run (no OpenSpec CLI here); archived by hand on 2026-11-28 after PR 863 shipped
