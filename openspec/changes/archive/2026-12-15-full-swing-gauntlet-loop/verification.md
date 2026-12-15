# Full Swing 2.1 verification

## Repeatable Gauntlet

Run `VR_GPU=1 node qa/vr/gauntlet-loop.mjs` with Playwright Chromium available. The report directory defaults to `/tmp/full-swing-gauntlet` on Linux. Preserve it for later comparisons. The local run checks each attempt. The last successful results and the latest pass occupy fixed filenames. After a successful pass, three additional fights use the next seed. On failure the next pass reuses that seed. No player recordings or results are sent by this loop.

Two complete 69-case passes succeeded using exploration seeds 17 and 18. All 66 shared cases matched. Each pass comprised 48 fixed combat simulations, three exploratory simulations, 12 phone approaches, four staged browser fights and two live touch attempts. Simulation runs end on knockout or at 240 seconds, so a survivor at the limit has no fabricated payout. The staged phone bot uses assisted movement and strikes. The live touch test taps the pad and rematch button in real time. The chase uses browser touch events on a controlled simulation clock.

## Findings and replay

- Enemy cooldowns used unseeded randomness. Four repeats of one seed cleared 26, 6, 7 and 10 rounds. An independent seeded enemy stream now gives identical results without changing normal play.
- A rematch started in the fade reached a roof 31.5 metres away. Both live starts now reach the centre of the arena with three opponents and full health. A floating-point endpoint could also abandon the move at full black. The staged retry exercises a 300 ms fade with a 14.7 ms final step.
- The desktop bot cleared the second wave with two opponents still in flight. The regression pulls three together, verifies all three survive the first landing and checks the second landing awards one clear. Seed 2 at 300 ms previously counted two knockouts at once. It now counts one. Altered reward and missing knockout totals both fail their checks.
- Desktop and staged phone runs cleared three rounds for 30 Loonies then one for five. Reload retained 35 Loonies, two finishes and a best of three. Both complete touch chases used eight strikes, paid 50 once and restored Mission 2.
- A readable 568 by 320 result needed room for its button. Removed overlapping training, duplicate notices, the arrow and the score strip while the result is visible. A final touch replay verified a clear hit target and a normal start after ignoring or taking a retry.
- The frame controller now retests on the next attempt. Unit tests rejected non-improving reductions, restored detail after 12 smooth seconds, rolled back harmful probes and kept interrupted trials from carrying over.

## Scope of verification

All 35 Node suites passed. Phone settings, missions, update continuity, PWA installation, offline play and portable-file smoke tests passed. The final live test used Chromium 156 on Linux, an RTX 4090 and a 390 by 844 touch viewport at DPR 2. The two samples measured 319 frames over 5.32 seconds and 297 over 4.95 seconds. Both averaged 60 fps. Frame p95 was 16.8 and 16.7 ms, p99 was 16.8 ms in both, with zero intervals over 50 ms. Each sample included a single tap, submitted after 52.6 and 48.2 ms respectively. These sparse CPU-side figures do not measure display latency. No claim of a hardware speedup. Physical phones, motion sensors, headset behaviour and audio by ear remain unverified.
