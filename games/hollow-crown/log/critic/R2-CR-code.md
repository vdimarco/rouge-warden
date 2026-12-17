# R2 CR-code: Hollow Crown code critic, round R2

Critic: CR-code. Date: 2026-12-11. I changed no game, engine or test file.

Build under test: commit `abfc1833` (R1 closed). `git diff HEAD` has no change in `public/` or `qa/`. The only changes in the tree are STATUS, HISTORY, the CR-game report, and shot PNGs that the checks write. No R2 package (GFX-light, GFX-ground, GFX-units, GFX-perf, G4-bots) has code in the tree. So this report is the R2 baseline, not a review of R2 code.

Machine: 4 cores, SwiftShader, Playwright from `/opt/node22/lib/node_modules`. The site answered on 8765. Logs: `log/critic/shots/R2/cr-code/logs/` (one log for each file, `_summary.txt` with exit codes and run times).

## Verdict

Score: 5 of 10 (R1: 6).

- No R2 code to review, so no R2 regression in code.
- The game at HEAD is worse than the R1 numbers that STATUS gives: `match.e2e` fails 4/5 (STATUS: 5/5) and the fail repeats. `perf.e2e` worst median is 49.3 and 50.6 ms (limit 33; R1 critic 35.6 ms).
- 7 of 42 test files fail (2 node, 6 browser, 1 node file is timing-flaky). R1 critic: 6 of 42.
- The checks write 26 tracked PNG files under `log/shots/`, so every check run dirties the tree.

## What ran

| Check | Result |
| --- | --- |
| Node tests, 18 files | 16 pass: ability 8/8, ai 9/9, audio 8/8, bots 9/9, contracts 6/6, core 28/28, input 16/16, kits 32/32, level 8/8, light 11/11, map 8/8, mesh 22/22, render 21/21, rules 21/21, sim 27/27, sound 13/13. **anim 36/37** (same as R1). **nav 12/14, then 14/14 and 13/14 on reruns** (timing, finding 6) |
| Browser tests, 24 files, in sequence, perf last | 18 pass: anim-tool 6/6, audio 7/7, boot 12/12, contracts 3/3, fx 11/11, gl 10/10, hud 32/32, input 22/22, layout 13/13, light 11/11, model-tool all, screens 9/9, sound 8/8, structures-models all, style 16/16, touch 20/20, ui 9/9. **Fail: match 4/5 (2 of 2 runs), perf 8/9 (2 of 2 runs), places 9/10, render 14/15, shimmer 4/5, heroes-models 88 ok / 4 failed, units-models 172 ok / 1 failed** |
| `bot.mjs 10 normal 1` | exit 1. 5 of 7 pass. Length 1 of 10 in 11:00 to 16:00 (R1: 3 of 10), mean 18:20. Worst stuck 43.0 s (kilnguard at 14.0, 74.0, seed 5) |

R1 against R2 per file: style 11/16 -> 16/16 (fixed), hud 26 -> 32, touch 18 -> 20, boot 11 -> 12, fx 10 -> 11, match 3/3 -> 4/5 (new check fails), perf 35.6 -> 49.3 ms, render, shimmer, anim unchanged.

## Findings

### 1. `perf.e2e` worst median 49.3 and 50.6 ms against 33 ms (GFX-perf). Severity: blocker
- Run 1 (machine shared with other critics): medians 49.3, 49.2, 49.2 ms, p95 62.7 ms, max 77.0 ms.
- Run 2 (load average 1.0): medians 50.6, 50.2, 49.9 ms, p95 69.3 ms, max 86.4 ms.
- Draws 64 (cap 150), triangles 213,614 (cap 400k; R1 critic 104,992, so 2.0x). High with 117 lights: median 83.7 ms.
- R1 critic: 35.6 ms. R1 close (STATUS): 46 to 57 ms. This is the fourth round with the gate open.
- R2 adds bloom, contact occlusion and reflections. Each pass adds cost. GFX-perf must give a per-pass split before and after each GFX package lands, and GFX packages must not land a pass that raises the worst median without an equal cut.

### 2. `match.e2e` "casts and deaths are drawn" fails, and the fail repeats (GI). Severity: major
- `0/1 casts drawn; missed 32@3925`, the same in 2 of 2 runs (seed fixed).
- GI's R1 fix entry says `match.e2e` 5/5. The code is unchanged since the commit, so a later R1 fix-round commit (G2a, G3 castEvent or the mirror) broke it, or GI's 5/5 was from an earlier tree.
- Unit 32 starts a cast on screen at tick 3925 and the view sends no `cast` or `release` anim event within 30 ticks. GI must find whether the clip has no event, or the mirror drops the cast state.

### 3. `render.e2e` speckle 5.3% lone unit pixels in lane-dusk (GFX-units). Severity: major
- Same as R1 finding 3 (limit 3%; E2 R0b 1.4 to 2.6%). Not fixed in the R1 fix round. GFX-units owns unit pixels in R2 and must restore it without a looser test.

### 4. `shimmer.e2e` lane-dusk pan: 3 pixels change with no lit change (GFX-light). Severity: major
- Rows 192 (2 px) and 212 (1 px). Same as R1 finding 2. Bloom and new light passes will make this worse if the composite is not stable. Fix it before bloom lands, so the check can catch bloom shimmer.

### 5. `places.e2e` palette fit under 90% in 7 frames (GFX-ground, G1). Severity: major
- old-causeway day 77.7%, crownfall dusk 87.4%, ashfern wood day 79.3%, kilnmoor ruins day 69.3%, mood dawn 84.9%, day 82.3%, dusk 87.3%.
- Lamp rays: 3 or 4 shades in 51% of 247 rays (median 3).
- Material patterns on surfaces (R2 plan) add colors. GFX-ground must run this check before and after.

### 6. `nav.test` fails on wall-clock limits under load (GI, E6 code). Severity: minor
- Run 1: 12/14. "one default refresh call took 10.80 ms (limit 2 ms)" and "worst refreshAll call 4.26 ms (limit 2 ms)". Reruns: 14/14 and 13/14.
- A test with a wall-clock limit of 2 ms fails when other agents run browsers. Use a work count (cells a call) as the gate and print the time only, or take the median of 5 calls.

### 7. Model checks still fail (G2a, G2b). Severity: major
- heroes-models 88 ok, 4 failed: Mirrow 3/4 IoU 0.748, side 0.692 (signature 0.139, 0.143); Gorrum game signature 0.109 (pass under 0.08); Wren front IoU 0.733 (pass 0.75). Same as STATUS.
- units-models 172 ok, 1 failed: Mirefin 3/4 IoU 0.790 (pass 0.8). Same as STATUS.
- GFX-units must not make these worse with new lit ramps or outlines.

### 8. `anim.test` 36/37: no BIBLE attack interval for kilnguard (G2b data, GI test). Severity: major
- `critic metric: unwarped hit or release at 35% of the BIBLE interval` fails. Same as R1 finding 7. Open for two rounds.

### 9. Bot match length and stuck units (G4-bots). Severity: blocker
- 1 of 10 matches in 11:00 to 16:00 (need 8; R1 critic 3 of 10). 3 of 10 stop at 20:00. Mean 18:20.
- Stuck: creep 43 s at (14.0, 74.0); kilnguard stands at (14.0, 74.0) or (17 to 18, 15) in 6 of 10 seeds. Hero 8 s.
- Pass: casts, buy order, Cindermaw fought 6/10 (0 kills), Mirefin 10/10, think 0.065 ms a tick.

### 10. Checks write tracked files (GI, G1, G2b, E5 test owners). Severity: minor
- One full run changed 26 tracked PNG files under `log/shots/` (e5, ei, g1, g2a, g2b and more). The lead must not commit them by accident, and an R2 diff review sees noise.
- Fix: write check output to an ignored folder, or only with `SHOTS=<dir>`.

### 11. R1 findings still open with no new measure this round (GI, G5, G6, G3). Severity: minor
- R1 findings 9 to 12 (sim tick allocation, bot 8 to 10 KB a tick, rules 0.5 to 0.9 KB a tick, max tick) and 14 (frame garbage; G5 now about 1 KB, fx 3.65 KB, engine/ui about 40 KB) are not closed in HISTORY. Fixed in the R1 fix round by HISTORY: 5 (map load note), 13 (spawn and kill hooks), 16 (import cycle).

## Not checked
- No R2 code existed, so there was no diff to read for risky or dead code. Run this critic again after the GFX packages land.
- No real GPU, phone or sound check.
