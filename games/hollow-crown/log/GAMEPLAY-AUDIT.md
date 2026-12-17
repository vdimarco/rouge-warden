# Hollow Crown gameplay audit

Release build · 17 December 2026 · Ardenmere

The largest issue was the loss of permanent effects on death. A hero could return with a full inventory and no item bonuses. Recovery now rebuilds the hero from the current inventory and learned ranks. The other changes focus on input, hit feedback and how allies respond to the player's choices.

## What changed in play

- **Mobile steering.** Tap to walk or drag anywhere on the open battlefield. The stick follows the first finger that starts steering. A second finger can aim, attack or use an item. Lifting the steering finger stops movement. Holding still outside the compass area still opens pings.
- **Movement and attacks.** A new move, attack or channel takes priority over automatic acquisition. A failed attempt to lock a hero preserves the previous pursuit limit. Attack-move respects the minimap. Opening the shop clears held ranges and prevents commands from being armed through the panel.
- **Spells.** Quick casts keep their original aim. A release followed immediately by another gamepad spell works, as does a touch held right up to its threshold. A confirmed spell pressed in the last 200 ms of recharge can wait for readiness. Continuing in the same direction on a touch or gamepad stick preserves the spell. A deliberate turn, a new order or cancellation replaces it. The cast still checks the original target, status and mana when it fires. A held target cannot turn into a new occupant of a recycled unit slot.
- **Last hits.** A gold spark at the right of a creep's health bar means an ordinary hit from the player's current position should finish it. Practice explains the cue. It requires sight and range, accounts for damage modifiers and armour, and estimates current HP. Projectiles in flight, attack cooldowns and special effects can change the outcome. Fresh auto-attacks favour that creep after self-defence and still avoid pulling under a tower.
- **Shopping and travel.** Only one of Recall and Waystone can finish. A valid replacement cancels the previous channel and stops an old pursuit. A failed Waystone attempt far from a Watch leaves Recall intact.
- **Death and healing.** Both fountain and Second Wick revival restore traits, learned passives, gear and remaining Regent's Ember without resetting active cooldowns. The death feed and HUD now show the Wick countdown. Ashen reduces incoming healing before the health cap, so healing totals report the amount actually restored.
- **Heroes.** Gorrum retains speed buffs while immune to slows. Hollin returns 16 damage on melee and ranged enemy unit attacks. Spells, structures and reflected damage cannot trigger a retaliation loop. The short descriptions of Fenna's Cocoon and Ossery's Dig In now describe what happens in combat.
- **Team play.** In 5v5, allied bots cover lanes around the human's choice while keeping a jungler. Bots respect concealment and true sight when selecting focus and gank targets. An objective trip no longer interrupts a dodge.
- **Comebacks.** After 30 seconds, a teammate who has never left the fountain area cannot inflate the team's eligible deficit. This limits the earned-gold bonus, Ember Tithe and faster respawn. It preserves genuine deficits, counts returning players, never reverses the lead and leaves scoring and victory rules intact.

## Matched simulations

The comparison uses the local graphics build immediately before the gameplay work and the revised build. Both ran the same seeds, drafts, map, 30 Hz simulation and ten-minute limit. These are bot trials. Small differences should be checked again with human players.

| Normal 3v3, seeds 1–20 | Before | Revised |
| --- | ---: | ---: |
| Finished within 7 to 10 minutes | 20/20 | 20/20 |
| Average finish | 9m 28s | 9m 31s |
| Crownstone destroyed | 16/20 | 14/20 |
| Average first tower loss | 5m 32s | 5m 23s |
| Hero kills per match | 7.3 | 8.1 |
| Mean gap in kills | 1.75 | 1.45 |
| Team with more kills won, excluding ties | 12/15 | 12/14 |
| Cindermaw killed | 8/20 | 10/20 |
| Heroes with all five core items at 8 minutes | 92/120 | 89/120 |
| Heroes reaching level 12 | 116/120 | 116/120 |
| Last hits per hero | 11.0 | 9.1 |

In Normal 5v5, seeds 1–6, Crownstone finishes rose from 3/6 to 6/6. Average duration fell from 9m 38s to 9m 08s and kills from 22.2 to 20.8. No unit was stuck for over five seconds in either revised match size. Neither small sample establishes a long-run win rate.

### How much did a missing player matter?

Each seed was played twice, with the second hero idle on each side in turn. The middle column isolates the combat and bot fixes before limiting comeback benefits.

| Seeds | Original idle-team wins | Before comeback adjustment | Revised idle-team wins |
| --- | ---: | ---: | ---: |
| 1–15 | 11/30 | 13/30 | 9/30 |
| 51–65 | 8/30 | 10/30 | 7/30 |
| 101–130 | 21/60 | 24/60 | 16/60 |
| Combined | 40/120 (33.3%) | 47/120 (39.2%) | 32/120 (26.7%) |

The 25% target allows 30 wins in 120. The revised result missed by two. With the first hero idle on Emberhold in five additional probes, that side won once, down from twice. Three probes fell short of six kills. In eight economy trials the idle hero was at least three levels down and earned at most half the active median at eight minutes in every trial.

### Economy, difficulty and sides

- Across ten Normal economy matches, median time to level 12 was 7m 43s. 57/60 heroes reached it. The median hero finished with 884 gold unspent and the average hero had 4.92 of five core items. Eight scripted shoppers finished with a median 786 gold and all five core items.
- Last hits missed the older Normal target of 18–24. In 12 equal-tier games per difficulty the averages were 7.9 Easy, 9.7 Normal and 14.4 Hard. A solo laner can still earn the full shared bounty when an unattended creep dies nearby. Changing that rule would also affect supports and shopping pace.
- In 20 games per opposing tier with sides exchanged, Easy and Hard each beat Normal 9 times. A second group of 24 yielded 6 Easy wins and 16 Hard wins. The goals are at most 20% Easy and at least 65% Hard. An experiment changing grouping, fight priorities and push timing reduced Hard wins from 16 to 12 in the second group, so the original difficulty settings remain.
- In a separate 20-pair Hard draft swap, Emberhold won 14/40. This falls below the 40–60% range and warrants a larger sample. Easy still uses the existing slower reaction and reduced passive income.

A separate siege experiment reduced the damage of unattended waves and increased direct hero pressure. Idle teams won 13/60 instead of 16/60 in the first two groups, but only 9/20 Normal 3v3 and 2/6 Normal 5v5 matches ended at the Crownstone. It also missed the eight-minute shopping target. The release keeps the existing siege values.

## All sixteen heroes

With drafts swapped across 100 Normal seeds, Emberhold won 94/200 (47%) and Veilwood won 106/200. Emberhold's shares in the two groups of 100 games were 52% and 42%. Only the first group passed the 45–55% target by itself. Of these 200 games, 149 ended at a Crownstone, 51 at the clock. The kill leader won 97 of 159 untied games (61%), below the 65% goal despite the stronger result in the first 20 games. The gold leader at six minutes won 103/200.

Creep waves did about 90% of structure damage. This includes escorted waves, so it does not measure what creeps can achieve alone. Teams with more Cindermaw kills won 61 of 117 games. Teams with more Mirefin kills won 74 of 138.

These figures describe the tested drafts. Each pair shares its picks and seed. The approximate 95% Wilson intervals treat matches as independent and may understate uncertainty. No hero's combined interval excludes 50%. I left individual hero damage tuning unchanged beyond the combat fixes.

| Hero | Wins / games | Win share | Approx. 95% range |
| --- | ---: | ---: | ---: |
| Brannoc | 39/72 | 54.2% | 42.7%–65.2% |
| Corran | 41/78 | 52.6% | 41.6%–63.3% |
| Dace | 40/84 | 47.6% | 37.3%–58.2% |
| Fenna | 29/72 | 40.3% | 29.7%–51.8% |
| Gorrum | 38/68 | 55.9% | 44.1%–67.1% |
| Hesper | 30/74 | 40.5% | 30.1%–51.9% |
| Hollin | 40/70 | 57.1% | 45.5%–68.1% |
| Lisle | 38/80 | 47.5% | 36.9%–58.3% |
| Mirrow | 32/70 | 45.7% | 34.6%–57.3% |
| Oriel | 39/82 | 47.6% | 37.1%–58.2% |
| Ossery | 30/66 | 45.5% | 34.0%–57.4% |
| Pell | 48/86 | 55.8% | 45.3%–65.8% |
| Quill | 37/72 | 51.4% | 40.1%–62.6% |
| Sela | 48/84 | 57.1% | 46.5%–67.2% |
| Wren | 39/70 | 55.7% | 44.1%–66.8% |
| Ysolde | 32/72 | 44.4% | 33.5%–55.9% |

## Verification

- All 12 scripted learners finished the eight practice steps. No player died to a tower in practice or the minute after it. A level-one Watch shot hit at most 14.7% of maximum HP. The shortest tower survival was 7.5 seconds.
- The scripted desktop spell test went from 61 refusals and 36 casts before the input buffer to 39 and 35 with it. The touch test had 36 refusals and 40 casts. Both meet the limit of 1.5 refusals per cast. The focused case checked the six-tick boundary, cancellation and a single release.
- Chromium passed 27 desktop input checks, 70 touch-play checks, 119 mobile layout checks, 10 controller and shop checks, 10 flow checks, 14 profile and result checks and both full-match tests. The 3v3 browser game ended at the limit and the 5v5 game ended after 9m 47s. Surrender, starting another match and a saved profile after reload worked.
- A natural wave in Sela's match produced a gold last-hit marker at 38.2 seconds. Moving the hero out of range and removing team vision each cleared the marker in the regression check. Gather and danger responses passed at 45/53 and 46/53 respectively.
- The phone shopping script could sell an item and immediately buy it back. It now finishes the selected upgrade before reading the new recommendations. It verified Kilnplate to Heartwood Totem and finished with 1,007 gold against the unchanged 1,500 limit. This was a test correction.
- The sequential Node run passed all 43 test entries. An earlier parallel run passed 42 of 43. A navigation timing check took 4.41 ms against a 2 ms limit during concurrent simulations. Running the navigation file alone passed 16/16 with a worst refresh of 0.27 ms for that case. The threshold was unchanged.
- On 390×844, 844×390, 360×640 and 568×320, drags high on the field and to the right of the compass moved the hero east, turned north and stopped without triggering a ping. The input suite also checked that another finger cannot take over steering.
- Seven automated audio checks passed. Device layouts, touch and controller events were emulated in Chromium. Physical phone heat, sustained frame pacing, hardware controller feel and listening quality still need human checks.

## Reproduction

From the repository root, serve `public`, set `SITE_URL` to the server root and point `NODE_PATH` to the Playwright installation. Run timing-sensitive suites separately from bulk simulations. Each browser script accepts a `SHOTS` directory.

```sh
node --test --test-concurrency=1 qa/hollow-crown/*.test.mjs
node qa/hollow-crown/bot.mjs 20 normal 1 --jobs 6
node qa/hollow-crown/bot.mjs 6 normal 1 --size 5 --jobs 3
node qa/hollow-crown/bot.mjs 30 idle 1 --jobs 6
node qa/hollow-crown/bot.mjs 30 idle 51 --jobs 6
node qa/hollow-crown/bot.mjs 60 idle 101 --jobs 6
node qa/hollow-crown/bot.mjs 5 probe 1 --jobs 2
node qa/hollow-crown/bot.mjs 20 series 1 --jobs 6
node qa/hollow-crown/bot.mjs 24 series 41 --jobs 6
node qa/hollow-crown/balance.mjs 50 normal 1 --jobs 6 --gate
node qa/hollow-crown/balance.mjs 50 normal 51 --jobs 6 --gate
node qa/hollow-crown/economy.mjs 10 normal 1 --objectives --jobs 5
node qa/hollow-crown/economy.mjs 8 player 1 --jobs 4
node qa/hollow-crown/economy.mjs 8 idle 1 --jobs 4
node qa/hollow-crown/economy.mjs tower
for suite in practice-title pick input controls touch-play mobile controller-shop flow shop-touch item-use hud-feedback pings towerwarn hitfeel match meta audio
do
  SHOTS="/tmp/crown-check/$suite" node "qa/hollow-crown/$suite.e2e.mjs"
done
SIZE=5 SEED=3 SHOTS=/tmp/crown-check/five node qa/hollow-crown/match.e2e.mjs
```
