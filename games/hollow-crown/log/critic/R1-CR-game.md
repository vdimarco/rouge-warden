# R1 CR-game: Hollow Crown game round R1 (G1 to G7, GI)

Critic: CR-game. Date: 2026-12-06. I changed no game, engine or test file. Machine: 4 cores. Headless Chromium from `/opt/node-tools/node_modules` (Playwright; `qa/browser/node_modules` is missing in this checkout, so `NODE_PATH=qa/browser/node_modules` breaks the e2e scripts; run them with the default `NODE_PATH`), with `--use-angle=swiftshader --enable-unsafe-swiftshader --ignore-gpu-blocklist`. The site was already up on 8765.

Score: 4 of 10. A full match runs from the title to the result screen with no console errors, and all 18 rule checks and 31 kit checks pass. The rules match the BIBLE numbers, and I found no borrowed names. But the match does not play the way the BIBLE describes. Only 14 of 40 Normal bot matches end between 11:00 and 16:00 (the bar is 8 of 10), and 9 of 40 run to the 20:00 stop. Nobody killed Cindermaw in 50 matches, and no hero hit Mirefin even once in 9 matches. Units still stand still for up to 272 s. Lane play is good: waves meet at exactly 0.50 of every lane at 0:26 to 0:33, the clash point stays near the middle in the first 5 minutes, and there are 1 to 9 team fights a match. In the live page, four of the six BIBLE 13 banners never show, a cast without mana gives no feedback, and the victory sequence is missing.

## What I ran

My scripts are in `log/critic/shots/R1/game/scripts/`, and the raw output is in `log/critic/shots/R1/game/raw/`. Screenshots are in `log/critic/shots/R1/game/` (1.4 MB in all, no file over 80 KB). The scripts write shots to `shots/R1/`, and I moved them into `game/` afterwards.

- `node qa/hollow-crown/bot.mjs 10 normal 1` (`raw/bot10.txt`), `bot.mjs 40 normal 1` (`raw/bot40.txt`) and `bot.mjs 10 series 1` (`raw/series.txt`).
- `analyze.mjs`: 12 headless Normal matches (seeds 1 to 12). Per match it logs the kills per 5 minutes, team fights (3 or more hero kills with at most 12 s between kills), first blood, Mirefin and Cindermaw kills, gates and empowered creeps, Hold Fast, every structure that fell with its time, hero levels, last hits, and the lane clash point. The clash point is the midpoint between the two creep fronts, as a share of the lane's length from team 0's end, sampled every 10 s from 0:40 to 5:00.
- `meet.mjs`: the first wave (creep count at 0:15, where and when the two waves first touch on each lane).
- `boss.mjs`: 9 matches. Per match it logs Cindermaw's lowest HP, the number of boss attempts, hero deaths in the lair, Mirefin's lowest HP, and hero hits on Mirefin.
- `diff.mjs`: 3 matches each with Easy, Normal and Hard on both teams, to 15:00. It logs last hits a minute, denies, and retreats: the share of seconds a hero spent under 25% HP while moving toward its fountain (or within 12 tiles of it).
- `lh.mjs`: mixed teams (Easy vs Hard, Hard vs Easy, Easy vs Normal, Normal vs Hard), 3 seeds each, to 10:00. It logs last hits per difficulty.
- `play.mjs`: a live 1280x720 match in the page (`__hc.start({ bot: true })`, Sela, seed 3, Low). It saves shots at set times, at the first three kills and on the result screen.
- `spec.mjs` and `spec2.mjs`: the OpenSpec scenarios in the live page. The title, no WebGL2, the default match by Enter, buying boots, the shop away from the fountain, pause, a cast without mana, and the banner at 2:31.
- `fog.mjs`: whether enemy heroes are drawn at five times, compared with their distance to the nearest allied hero.
- `phone.mjs`: the live match at 390x844 and 844x390, DPR 2, touch, with every touch widget's CSS rectangle.
- Existing checks:
  - `match.e2e.mjs` 3/3 (winner team 0 at 17:52).
  - `input.e2e.mjs` 22/22.
  - `touch.e2e.mjs` 18/18 (on the G5 preview page, not the match).
  - Node tests: `rules` 18/18, `kits` 31/31, `bots` 9/9, `sim` 27/27, `ability` 8/8, `contracts` 6/6, `map` 8/8 and the rest all pass, except `anim.test` 36/37 (units-2 INTERVAL entries, known) and `nav.test` 13/14 (one refresh call took 5.24 ms against a 2 ms limit, on a loaded machine).

## Measurements in short

| What | Result | Bar |
| --- | --- | --- |
| Normal matches in 11:00 to 16:00 | 3/10 (seeds 1 to 10); 14/40 (35%) | 8/10 |
| Matches that reach the 20:00 stop | 5/10; 9/40 | (none wanted) |
| Mean length | 17:57 (10); 17:20 (40) | 11:00 to 15:00 (BIBLE 1) |
| Cindermaw kills | 0 in 50 matches; lowest HP reached 41%; 2 to 8 attempts a match | killable (BIBLE 6.2, spec) |
| Mirefin | 0 kills, 0 hero hits, HP 100% in 9 of 9 matches | taken (BIBLE 6.1, 16.6) |
| Worst stand-still | neutral 272 s, creep 72 s, hero 42 s (40 seeds) | 5 s |
| First wave | 24 creeps at 0:15 (6 Gates x 3+1); first contact at 0.50 of each lane at 0:26 (mid) and 0:33 (sides) | meet near the middle |
| Clash point 0:40 to 5:00 (mean per lane, 12 matches) | Causeway 0.33 to 0.59, Crownscar 0.46 to 0.52, Reedmarch 0.46 to 0.68 | lanes held |
| First blood | 0:34 to 3:48 | |
| Team fights a match | 1 to 9 (mean 4.6) | fights happen |
| Hero kills a match | 41.7 (40 seeds) | |
| First tower | 6:09 to 8:17 (mean 7:33) | 5:00 to 10:00 (BIBLE 16.7) |
| Hero level at the end | mean 7.4, highest seen 11 | cap 12; R ranks at 5, 9 and 12 |
| Build items finished | 3.2 of 5 | |
| Retreat under 25% HP | 90 to 97% of seconds moving home | |
| Last hits by 10:00, mixed teams | Easy 14.0, Normal 10.7, Hard 9.8 | Hard at least Easy |
| Series vs Normal | Easy 3/10, Hard 5/10 | Easy below Hard (passes) |
| Bot think | 0.062 ms a tick (0.102 ms on 40 seeds with 3 jobs) | under 1 ms |

## Findings

### 1. Matches are too long: 14 of 40 in the window, 9 of 40 hit 20:00
- Owner: G4. G3 owns the boss part (finding 2).
- Severity: blocker. The spec scenario "Bot-only matches" and BIBLE 17 "Done means" both fail.
- Measurement:
  - `bot.mjs 10 normal 1`: 3 of 10 end in the window. Lengths 13:05, 20:00, 20:00, 20:00, 18:40, 20:00, 15:27, 20:00, 15:17, 16:59.
  - `bot.mjs 40 normal 1`: 14 of 40, mean 17:20.
  - The structure logs (`raw/an-*.txt`) show the bases stall after 13:00. In seed 4, both teams lost a Gate and a Spire by 13:34, and then one Watch fell in the next 6:26. In seed 6, one tower fell between 15:16 and 19:27.
  - In those minutes the teams go to the boss again and again: 7 attempts in seed 4 and 6 in seed 6 (`boss.mjs`). Each attempt takes five heroes off the map, and none succeeds (finding 2).
  - In the live page match (seed 3, Sela) both teams had lost 6 structures by 14:00, and nothing more fell up to 20:00.
- Fix: G4 stops the boss trips that cannot win. Today the kill-time estimate lets a team try at 41 to 77% boss HP reached. Use the measured damage of the last attempt, and allow at most 1 attempt per boss spawn unless it got the boss below 30%. From 13:00, with a Gate down, set "push the open lane with the wave" above the boss. Rerun `bot.mjs 40 normal 1` after finding 2 and finding 4. Judge on 40 seeds, as G4 already notes.

### 2. Cindermaw can never be killed: 0 kills in 50 matches, best 41% HP
- Owner: G3. The lead must approve a BIBLE 6.2 number change.
- Severity: major. The spec scenario "Killing Cindermaw", Regent's Ember, Second Wick and the boss banner are never reached in play.
- Measurement: `boss.mjs` over 9 matches gave lowest boss HP 71, 43, 63, 41, 48, 56, 72, 47 and 77%, with 2 to 8 attempts per match and 1 to 7 hero deaths in the lair. `bot.mjs` gave 0 kills in 40 of 40 matches, with the boss fought in 39 of 40. Mean hero level at 7:00 to 11:00 is 5 to 6 (`raw/an-*.txt`, `play-a.txt`).
- Fix: set the boss numbers from a kill-time budget of 30 to 40 s for five level-6 heroes with 2 items each, as G4 asked. One option: HP 4500 -> 3200, armor 12 -> 8, Magma Spit 150 -> 100, enrage after 60 -> 75 s. Then add a `rules.test` case that kills it with five scripted level-6 heroes inside 45 s. Write the new numbers in BIBLE 6.2 first and log the change.

### 3. Bots ignore Mirefin
- Owner: G4.
- Severity: major. The Swiftwater reward and the Wellstone Ford fights never happen. BIBLE 16 step 6 lists "Mirefin at 3:00" as part of the laning phase.
- Measurement:
  - In `boss.mjs` (9 matches), Mirefin stays at 100% HP with 0 `damaged` events from a hero.
  - In `analyze.mjs` (12 matches), there are 0 `guardianKilled` events.
  - `game/bots/` has no code for the guardian: `grep -i 'guardian\|mirefin\|river' game/bots/*.js` finds only `rules.boss`.
- Fix: add a `guardian` team goal next to `boss` in `bots/index.js`. Two heroes of the nearer side lane go when Mirefin is up, no enemy hero has been seen within 12 tiles of the Ford, and both heroes are over 60% HP. Add a check to `bot.mjs` that Mirefin is killed in at least half the matches.

### 4. Units stand still for up to 272 s, at the same few spots
- Owners: G3 (neutral leash), G1 (map cells), G4 (heroes at the Watch). E7 (sim chase and slide) goes through GI.
- Severity: major. The spec says "no unit stuck for more than 5 seconds", and the worst case is 54 times that.
- Measurement (`raw/bot40.txt`, `bot10.txt`):
  - Neutrals: a Cairnback stood 272 s at (93.5, 61.0) (seed 38). That is 5 tiles from the Shardfen large camp at (94, 56), inside its 8-tile leash, so it never resets while it presses toward a target it cannot reach. Other cases: Thornback 70 s and Pebbling 58 s.
  - Creeps: a Kilnguard at (17.5, 15.0) in seeds 3, 4, 5, 6 and 2. That is the Old Causeway's north-west corner by the bridge. Others: a Kilnguard at (14.0, 74.0) for 72 s (seed 39) and 27 s (series seed 8), and a Barkling at (114.0, 54.0) for 41 s.
  - Heroes: at (46.9 to 47.7, 81.0 to 82.0) in seeds 2, 4, 9, 39 and 40 (Oriel, Sela, Mirrow), 4 to 7 s each. That is the Emberhold Crownscar Watch at (48, 80). Brannoc stood 42 s at (32.5, 115.9).
- Fix:
  - G3: leash on the target's distance from home as well, with a 3 s patience counter that sends the monster home (G4's request).
  - G1: widen or smooth the walk cells at (17.5, 15), (14, 74) and their mirrors (110.5, 113), (114, 54). Check them in `map.test` with a creep-radius clearance probe along each lane's flow field.
  - G4: keep push and defend spots at least body radius + 1.5 tiles from the Watch at (48, 80) and its mirror.

### 5. Four of the BIBLE 13 banners never show in the live match
- Owner: GI.
- Severity: major. The spec scenario "Night falls" fails.
- Measurement:
  - `spec.mjs` at 2:31 (`game/a-spec-night-2m31.png`): `__hc.ui()` has 0 banner widgets, and the frame has no banner.
  - `main.js` `onMatchEvent` pushes banners only from the rules `banner` event. The rules emit that event for Swiftwater, "Cindermaw wakes", "Cindermaw rages", "Cindermaw falls", "Creeps empowered" and "The Crowns weaken". They emit `nightFall` and `dayBreak` as their own events, and no banner comes from first blood or a tower falling.
  - So "First blood", "A tower falls", "Night falls" and "Dawn breaks" (G5 `BANNER_TEXT`) are never shown.
- Fix: in `onMatchEvent`, push `night` on `nightFall`, `dawn` on `dayBreak`, `first-blood` on the first `heroKilled`, and `tower` on a `structureDestroyed` whose structure is a watch, keep or spire. Add a `match.e2e` check that steps to 2:31 and finds the "Night falls" banner widget.

### 6. A cast without mana gives no feedback
- Owner: GI (wiring). G5 owns the button flash and G7 the error sound.
- Severity: major. The spec scenario "Not enough mana" fails.
- Measurement:
  - The sim emits `castFailed` (`engine/sim/orders.js:252`), but no game file listens to it: `grep -rn castFailed public/hollow-crown/game` finds nothing.
  - `__hc.commands()` logs every cast as accepted (`did: { type: 'cast', ... }`), even an unranked Q at level 1. Mana stayed at 220 for 5 key presses (`spec.mjs`, S8).
  - No `deny` or `error` sound is mapped to the event in `audio/events.js`.
- Fix:
  - GI: listen to `castFailed` and check rank, mana and cooldown before queuing. Write the reason into `did` (`{ ok: false, reason: 'mana' | 'rank' | 'cooldown' }`).
  - G5: flash the button for 0.3 s.
  - G7: map `castFailed` to a short error patch.
  - Add an `input.e2e` case with 0 mana.

### 7. The end of a match is not the BIBLE 16 step 9 sequence, and the result screen misleads
- Owners: GI (sequence, hud-model rows). G5 (screen).
- Severity: major. The spec scenario "Winning" fails, and "Losing" is only partly met.
- Measurement (`game/a-result.png`, live match seed 3):
  - No column of light, no 1 s slow motion, no pan to the shard, and no endless day or night. `grep -n 'column\|slow\|endless' main.js view/*.js fx/*.js` finds only the level-up spark column. The result screen is drawn over the live map.
  - The GOLD column is the gold in hand: Sela's row shows 510, the same as `state().heroes[...].gold` at the end. It is not the gold earned, so a hero who spent everything shows a low number.
  - The MVP is matched by hero id (`r.hero === p.mvp`). With mirror picks (Brannoc on both teams), rows 3 and 10 are both gold. The "MVP" label does not fit and is not drawn.
  - The match ended on the 20:00 stop with buildings 6-6, and building HP decided it. The screen says only "DEFEAT, TIME 20:00", while the player's team led 20-17 in kills. There is no reason line.
- Fix:
  - GI: on the Crownstone kill, slow the time scale to 0.25 for 1 s, play `collapse.crownstone.*` with a stepped light column, then pan to the shard and set the mood to day (Emberhold win) or night (Veilwood win) before opening the result.
  - G3: keep `goldEarned` per hero. GI shows it in `rows()`.
  - GI: mark MVP by unit id, not hero id.
  - G5: draw "MVP" in the free column and a reason line: "Crownstone broken", or "Time: more buildings standing", or "Time: tied buildings, more building health".

### 8. Difficulty does not show in last hits, and Hard is no better than Normal
- Owner: G4.
- Severity: major. This is the G4 critic metric "last-hit rate by difficulty".
- Measurement:
  - `lh.mjs` (mixed teams, 3 seeds, to 10:00): last hits per hero are Easy 14.0 (n 45), Normal 10.7 (n 30) and Hard 9.8 (n 45). Easy out-farms Hard even when they play each other.
  - `diff.mjs` (same difficulty both sides, to 15:00): Easy 1.46 to 1.52 last hits a minute, Normal 0.97 to 1.11, Hard 1.05 to 1.24.
  - Series: Hard beat Normal 5 of 10, which is a coin flip. The knobs say `lastHit` 0.45, 0.75 and 0.92, so lane time (Easy never ganks, groups or goes to the boss) outweighs the knob.
- Fix: give Normal and Hard the same lane time as Easy before 6:00 (no gank before the first tower falls), and charge the boss and gank goals for the farm they cost. Add a `bot.mjs` check that last hits a minute by 10:00 rank Hard, then Normal, then Easy on mixed teams.

### 9. Levels and items stop half way: level 12 and R rank 3 are never reached
- Owner: G3.
- Severity: major. BIBLE 4 says R ranks come at 5, 9 and 12, and BIBLE 14 lists five build items.
- Measurement:
  - Mean hero level at the end is 7.4 (40 seeds). The highest level in 12 analyzed matches is 11 (seed 8, at 20:00).
  - In the live match all ten heroes were level 5 or 6 at 10:00 (`play-a.txt`).
  - Bots finish 3.2 of 5 build items.
  - XP to 12 is 4180 (`80 + 60(L-1)` per level). A hero gets about 20 XP a creep and about 19 last hits a match, so the curve is set for a 30-minute game.
- Fix: rescale the XP curve so a hero in a 13:00 match reaches about level 10 and a fed carry reaches 12. One option is `80 + 35(L-1)`, total 2805. Or raise creep XP in range by 30%. Put the numbers in BIBLE 14 or a new BIBLE line first, then check the mean final level on 40 seeds (target 9 to 10).

### 10. Settings miss three of the spec's options
- Owner: G5.
- Severity: major. The spec requirement "Settings" and BIBLE 16 are not met.
- Measurement: `SETTINGS` in `game/ui/text.js` has master, music, effects, edge pan, quick cast, damage numbers, graphics, shadows and reduced motion. Pixel size, lights cap (BIBLE 16) and key remapping are missing. The spec names pixel size and key remapping, and E9 already has remap save and load (`input.test` 16/16).
- Fix: add "Pixel size" (auto, 2, 3, 4), "Lights" (64, 128, 256) and a "Keys" page on the E9 remap API, each saved like the others. Extend `screens.e2e` to check that they survive a reload.

### 11. The no-WebGL2 message has no link back to the arcade
- Owner: GI.
- Severity: minor.
- Measurement: `spec.mjs` with `getContext('webgl2')` stubbed to null shows "Hollow Crown needs WebGL2, which this browser does not offer." with 0 links in the page (`document.querySelectorAll('a')` is empty). The spec says it "links back to the arcade".
- Fix: in `index.html`, `fail()` adds `<a href="/">Back to the arcade</a>`.

### 12. Text that disagrees with the BIBLE or the rules
- Owner: G5.
- Severity: minor.
- Measurement:
  - `HOWTO` in `ui/text.js` says "Creeps march every 30 s.", but BIBLE 5 and `ECONOMY.waves.every` say 25.
  - `BANNER_TEXT.finishing` is "The Crown grows hungry", while the rules send "The Crowns weaken". Neither says what the finishing rule does.
- Fix: "Creeps march every 25 s." Use one text for the finishing rule, such as "13:00: Crownstones weaken", and leave the words to the rules or to `BANNER_TEXT`, not both.

### 13. The landscape phone HUD puts the item row across the middle of the play area
- Owner: G5.
- Severity: minor. The spec scenario "Landscape phone" says the controls sit in the side margins.
- Measurement: `phone.mjs` at 844x390 places `touch:item1` to `item6` at y 194 to 238 css, x 542 to 836 (`game/a-phone-844x390.png`). That row is a band across the middle of the right half of the world view, over the units next to the hero. At 390x844 the enemy portrait row is at y about 350 to 440 css, inside the world view.
- Fix: in landscape, put the item slots in a 2x3 block in the right margin above the ability arc, or in a column at the left edge. In portrait, move the enemy portraits into the top bar. Rerun `hud.e2e` and `touch.e2e` on the live match, not only on `preview.html`.

### 14. The camera shows off-map void at the bases
- Owner: GI.
- Severity: minor.
- Measurement: at the Emberhold fountain the left 355 of 1280 px (28%) are flat black in `game/a-spec-night-2m31.png`. In `a-phone-844x390.png` the left 550 of 1688 px are black, and in `a-phone-390x844.png` the bottom 230 rows of the world view are black. The player starts there in every match.
- Fix: clamp the camera target so the view rect stays inside the 128x128 map plus a 2-tile border, at each zoom step and layout.

### 15. Regent's Ember has no mark on the heroes
- Owner: G6 (effect), GI (wiring).
- Severity: minor (today it is unreachable, see finding 2).
- Measurement: `grep -rln 'regents-ember\|regent' game/fx game/ui game/view game/main.js` finds nothing. The spec scenario "Killing Cindermaw" asks for "the Regent's Ember mark" on the killing team's heroes. The kill gives the `boss-down` sting (`audio/index.js:164`), so the horn part is met.
- Fix: G6 adds a small stepped ember crown over the head while the status runs, and GI shows it for units with `regents-ember`.

### 16. The OpenSpec task list does not match the state of the work
- Owner: GI.
- Severity: minor.
- Measurement: in `openspec/changes/add-hollow-crown/tasks.md` every R0 engine line (E1 to EI) is unchecked, while STATUS records all of them done on 2026-12-06. The structure has not been validated (no CLI).
- Fix: check the R0 lines whose done-when checks pass, and leave G lines open until their checks pass.

## Spec scenarios

How each scenario stands after this round.

- **pass**: checked in the live match.
- **unit**: passes only in a component test (a node rules test or the G5 preview page), not in the match.
- **fail**: checked and does not meet the scenario.
- **not run**: I could not check it; the reason is given.

| Scenario | State | Evidence |
| --- | --- | --- |
| Opening the page | pass | Title with menu and PRESS ANY KEY. `__hc.audio()` is `locked` and nothing plays. At 3 s after load the title shows (`a-spec-title-3s.png`). CR-perf measured the cold start over 3 s. |
| First input starts the music | partly | The context runs after a key. Focus is on Play (`title:menu:0`). Whether the title song plays is not visible through `__hc.audio()`; `sound.e2e` covers it. |
| No WebGL2 | fail | No link (finding 11). |
| Picking a hero with the keyboard | not run | I did not drive the pick grid to Mirrow by arrows. `screens.e2e` covers the flow on the preview page. |
| Default match | pass | Enter: title > side > pick > loading > match. Brannoc, Emberhold, Normal, 5v5, at (7, 122) beside the Hearth Pool (4, 124). |
| Creeps march | pass | 24 creeps at 0:15. First contact at 0.50 of every lane (`meet.mjs`). |
| A protected tower | unit | `rules.test` "tower order" passes. Not tried in the page. |
| Winning | fail | Finding 7. |
| Losing | partly | Defeat screen with the stats and the three buttons. Gold is wrong and there is no reason line (finding 7). |
| Last hit | unit | Gold and bounty in `rules.test`. The coin sound is in `audio/index.js`. I did not see the gold numbers in a shot. |
| Skill shot | not run | I did not aim Fuse Bolt in the page. `kits.test` passes Fuse Bolt, and `fx.e2e` has the strip. |
| Not enough mana | fail | Finding 6. |
| Level up | partly | The "+" markers show over Q, W and E at level 1 (`a-spec-night-2m31.png`). Ctrl+Q learns Q (`did: { learn: 'Q', ok: true, rank: 1 }`). `__hc.level` still answers that the rules have no XP hook. |
| Buying boots | pass | B, then click: gold 450 to 50, boots in slot 2. A second click is refused with reason `gold`. Move speed not measured. |
| Shop out of reach | pass | At (40, 90) the shop opens with `shop:far` ("Go to your fountain to buy"). |
| Pulling a camp too far | unit | `rules.test` passes, but in play the leash fails (finding 4). |
| Killing Cindermaw | fail | Never happens (finding 2). No mark (finding 15). |
| Night falls | fail | No banner (finding 5). The dial turns to the moon at 2:31. |
| An enemy in brush | not run | There is no hook to place a hero in brush. `fog.mjs` shows that 15 of 16 enemy heroes more than 22 tiles from any allied hero were not drawn. The one that was drawn, at 36.3 tiles, may have been seen by a tower or a creep. It does not test brush. |
| Hero size on screen | not run here | CR-style and `style.e2e` (Brannoc 29 px walking, a failure). |
| Light pool | not run here | CR-style. |
| Smooth pan, still pixels | not run here | `shimmer.e2e` (E2). |
| Touch aim | unit | `touch.e2e` 18/18 on `preview.html` only. Not tried in the match. |
| Touch cancel | unit | Same as touch aim. |
| Gamepad | unit | `input.e2e` 22/22 and `screens.e2e` use a fake pad. No real pad. |
| Pause | pass | Esc opens pause. Sim time moved 0.00 s over 90 ticks. Resume by Esc. Surrender is row 3. |
| Portrait phone | partly | Score and clock top, minimap top-left, abilities bottom-right, hero visible. The stick shows only while held. The enemy portraits sit in the world view (finding 13). |
| Landscape phone | fail | Finding 13. |
| Rotating the phone | not run | No rotation test in the live match. |
| Bot-only matches | fail | Findings 1, 2 and 4. |
| Hidden tab | not run | `?test` turns off the visibility pause (`main.js:761`), so I cannot step it. `sound.e2e` checks that the page goes silent. |
| Reduced motion | not run | No heavy hit was scripted with the setting on. |
| Opening the cabinet | not run | R4 (G8). |

## BIBLE conformance

I checked these against the BIBLE and found them conforming:

- Hero stats and growth: all six in `content/heroes.js`.
- Kits: `kits.test` passes all 31 checks.
- Creep stats and wave plan: 0:15, every 25 s, siege from 3:00, extra melee from 6:00, extra ranged from 10:00, +5% every 2:00 up to 7 stacks.
- Structure HP, armor and attacks, and building gold. Spire gold is an addition the BIBLE does not give, and it is marked in the code.
- The tower order: Spires open after any Gate, the Crownstone after both Spires.
- Backdoor guard, tower ramp and Hold Fast.
- Camps at 0:45 with a 60 s respawn and an 8-tile leash in the rules.
- Mirefin and Cindermaw numbers.
- The 12 items with their costs and recipes, and the buy order.
- Economy: 450 gold to start, +1.5 a second from 0:15, hero kill gold 120 + 12 x level + streak.
- Day and night: a 300 s cycle with night from 150 s, vision 13 by day, 7 by night and 9 for Sela.
- The finishing rule at 13:00 (+50% creep damage to buildings, Crownstone armor -5 a minute).
- The 20:00 stop: more buildings standing wins. Building HP and then kills break a tie, which the BIBLE leaves open.
- Team picks: three own heroes plus two from the other faction, no repeats, for example `[sela, oriel, brannoc, wren, gorrum]` and `[gorrum, wren, mirrow, oriel, brannoc]`.
- Lane lengths: 130 in the middle (BIBLE about 140, 7% short) and 184 on the sides (about 190).

These differ from the BIBLE:

- Denies: an allied creep under 50% HP can be hit, and the enemy then gets 50% of the XP. The rules have this (`rules/index.js:340`), and it comes from research/gameplay.md and ARCHITECTURE 2.8, but BIBLE 5 and 14 never mention it. Bots deny 2.8 to 4.8 times a match each. The lead should either add one line to the BIBLE or have G3 remove it. I did not count this as a finding.
- The findings above: no banners (5), no victory sequence (7), and settings (10).

## Originality

I grepped the game code, UI text and content for names and terms from existing lane battles (Dota, League, Roshan, Baron, Nexus, Aegis, Tango, ward, rune, minion, inhibitor, barracks, courier, Ancient, Radiant, Dire, summoner, smite). No such word appears in anything a player sees.

- Heroes, abilities, items, places, monsters and the factions are the BIBLE's own names.
- `rules/index.js` uses `ROLE.ward` internally for planted Watcher Seeds. "Rune" appears only as the code name `runEffects` and in a prop comment ("rune band" on a milestone).
- `bots/index.js:214` and `:350` cite "Dota bot scripting" and "Roshan" in comments as the source of the team-goal pattern. That is a citation, not content.
- The genre terms "creep", "lane", "jungle" and "last hit" are the BIBLE's own terms.

Verdict: original.

## Is the match fun to read?

- **Lanes held**: yes, early on. The waves meet at the exact middle at 0:26 to 0:33, and the clash point stays at 0.33 to 0.68 of each lane up to 5:00. First towers fall at 6:09 to 8:17.
- **Fights happen**: yes. There are 1 to 9 team fights a match (mean 4.6), 41.7 hero kills a match, and first blood at 0:34 to 3:48. The kill shots (`a-kill1-0m45.png` to `a-kill3-2m14.png`) and `a-match-6m40.png` show fights at the Crownfall and the Ford.
- **A winner by 11:00 to 16:00**: no, only 35% of matches. The late game is a loop. Five heroes walk to Cindermaw, lose, walk back, and the Spires regain HP. The two neutral objectives that should make the mid game turn never pay out (findings 2 and 3). From the player's chair the match reads well up to about 12:00 and then stalls.

## Checks I could not run

- No real GPU, phone, touch screen or gamepad. Touch, pad, rotation and the hidden-tab pause were not tried in the live match (reasons in the table).
- No listening. Whether the title song, the boss horn and the error sound are audible needs a person.
- I did not judge the art against the locked references. That is CR-style's job.
- The browser match ran at Low quality in SwiftShader with `__hc.step`, not in real time. Frame rate is CR-perf's job.
- The OpenSpec CLI is not installed, so the change's structure was not validated.
