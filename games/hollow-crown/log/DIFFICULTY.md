# Hollow Crown difficulty and gate fixes

17 December 2026 · Comparison with the [previous release](https://github.com/vdimarco/rouge-warden/commit/e0c89ca3f2f8c9c6c11193b6a28161a24468ba7c)

## What changes in play

- Easy stays in its own lane longer, commits to riskier fights and misses more opportunities to siege. Against Normal the margin in hero kills across 44 games changed from −9 to −56. Hard improved from −19 to +13.
- Hard shields vulnerable buildings below 55% health against a visible hero or four visible creeps. A small wave draws one defender per five excess creeps, leaving others free to push. A large base wave or exposed Crownstone can still call everyone back. Hard watches lane waves until six minutes. Normal assigns one per two and watches through minute four.
- Every bot now checks actual team sight before counting a tower threat. Easy and practice still have reduced passive income. The game applies the reduction when it pays gold, so the recap matches what the bot earned. Dead bots no longer lose money. Human teammates receive full income and Hard has no extra gold or combat multiplier.
- Basic attacks by heroes against buildings use 5× base damage, up from 4.5×. An unescorted wave deals 35% of its usual building damage until 8m 30s, down from 38%. Escorted waves still deal 175%. The late surge scores each hero kill as 600 instead of 350 alongside team net worth. It pays no extra shop gold. Surging waves get double attack damage, up from 1.75×. The ten-minute stop, tiebreaks and comeback rules are unchanged.

## Matched games

The runs use the live simulation at 30 ticks per second, both sides and the same pick generator as the [gameplay audit](GAMEPLAY-AUDIT.md). These are bot comparisons. Small samples can vary substantially across drafts.

| Result | Previous | Updated |
| --- | ---: | ---: |
| Easy wins against Normal | 15/44 | 12/44 (27%) |
| Hard wins against Normal | 25/44 | 28/44 (64%) |
| Emberhold wins in mirrored Normal drafts | 94/200 | 88/200 |
| Crownstones destroyed in those drafts | 149/200 | 158/200 |
| Team with more hero kills won, ties excluded | 97/159 | 114/163 (70%) |
| Team ahead in gold after six minutes won | 103/200 | 108/200 |
| Team with an idle hero won | 32/120 | 34/120 |

The difficulty series alternates sides on seeds 1–10 and 41–52. Easy won 3/20 and 9/24. Hard won 10/20 and 18/24. They are farther apart, but the combined rates still miss the respective 20% ceiling and 65% floor. Letting Easy back out sooner yielded 15/44. Sending Hard to group up sooner cost it five wins. Neither change shipped.

In the two 100-game mirrored groups, Emberhold won 42 and 46. The pooled 44% is one point below the target band. Team composition and side both matter. No faction has a hidden adjustment. The idle teams won 10/30, 8/30 and 16/60, two games more than the last build and four above the 25% goal. These remain open balance checks.

In the first 20 Normal 3v3 games, Crownstone finishes rose from 14 to 19. The average match lasted 9m 33s, with 8.8 hero kills and a mean kill gap of 1.65. The first tower fell at 5m 22s on average. Cindermaw fell in 11/20 games. By eight minutes 85/120 heroes had all five core items, down from 89. Normal bots averaged 9.1 last hits, still shy of 18–24. In six 5v5 games, Crownstone finishes fell from six to four, with the other two decided on time. All 26 games ended between seven and ten minutes.

In five separate trials with the player's first slot idle, that team won once. Two games missed the six-kill minimum. A trial with a much larger hero siege multiplier left 5v5 games stalling and the side with more kills won only 9/18 untied 3v3 games. We kept the smaller change. Reducing Rally more aggressively widened the average 5v5 kill gap to 4.8, so Rally stayed unchanged.

## Veilwood

The opaque box was a duplicate road mesh on the gate. The arch now spans the existing paving at all four damage stages. Cracked stone and clusters of ivy replace bright flat caps in the forest. The renderer used to treat a half-tile ramp increment as a cliff because its smoothing cutoff was 0.375. All 390 walkable height changes meet continuously in the new mesh. All 364 taller cliffs remain, with the rock pattern running down their faces. The map data, pathing and visibility heights are unchanged. A slight increase in reflected light on dusk paving raised three-shade lamp samples from 79.2% to 81.7%. All nine dusk checks passed, with five night captures unchanged.

The browser passed 27 input, 70 touch, nine draft, 15 ping and ten match checks, including the 3v3 and 5v5 result screens. The gate was inspected in Chromium at 393×527, 844×390 and 1280×720. Mobile layouts and touch events were emulated. Physical phone heat and sustained frame pacing remain unverified.

Across the Node suites, 45 of 46 checks outside navigation passed during the simulation run. Building the palette tables took 331 ms against a 300 ms budget. After the bulk simulation finished, all 25 render checks and 16 navigation checks passed, with a 139 ms palette build. The final bot settings also passed the focused bot, team and decision tests.

## Reproduction

Serve the repository's public directory, set `SITE_URL` to its origin and use the arcade Playwright installation. The bot commands accept `--jobs` for parallel runs. Run timing-sensitive tests separately from simulations.

```sh
node qa/hollow-crown/bot.mjs 20 series 1
node qa/hollow-crown/bot.mjs 24 series 41
node qa/hollow-crown/bot.mjs 20 normal 1
node qa/hollow-crown/bot.mjs 6 normal 1 --size 5
node qa/hollow-crown/bot.mjs 30 idle 1
node qa/hollow-crown/bot.mjs 30 idle 51
node qa/hollow-crown/bot.mjs 60 idle 101
node qa/hollow-crown/bot.mjs 5 probe 1
node qa/hollow-crown/balance.mjs 50 normal 1 --gate
node qa/hollow-crown/balance.mjs 50 normal 51 --gate
node --test --test-concurrency=1 qa/hollow-crown/*.test.mjs
for suite in render shimmer dusk objectives-world phone-art input touch-play pick practice-title pings match
do
  node "qa/hollow-crown/$suite.e2e.mjs"
done
SIZE=5 SEED=3 node qa/hollow-crown/match.e2e.mjs
```
