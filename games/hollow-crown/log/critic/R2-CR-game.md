# R2 CR-game: Hollow Crown game critic, round R2

Critic: CR-game. Date: 2026-12-11. I changed no game, engine or test file.

Build under test: commit `abfc1833` (R1 closed). At test time the working tree had no R2 code changes (only shot files from other agents' checks). So this report measures the game as R2 starts, and it is the baseline for the R2 graphics packages.

Machine: 4 cores. Headless Chromium from `/opt/node22/lib/node_modules/playwright`, with `--use-angle=swiftshader --enable-unsafe-swiftshader --ignore-gpu-blocklist`. The site was up on 8765.

Score: 4 of 10 (R1: 4).

Some R1 findings are fixed:
- Banners show.
- Heroes reach level 12.
- Bots fight and kill Mirefin.
- Neutral monsters no longer stand still for minutes.
- The landscape item block sits at the right edge.
- The base camera shows less void.

The match is still too long, and it got worse: 1 of 10 matches ends in the window (R1: 3 of 10). Nobody kills Cindermaw. A new player also has three new reasons not to read the screen:
- Night is half of every match, and at night 75 to 92% of the play area is near black.
- The day ground is twice as busy as in R1.
- The player's own hero has no mark.

A refused cast still gives no feedback on screen or in sound. The result screen still misleads.

## What I ran

Scripts are in `log/critic/shots/R2/game/scripts/`, raw output is in `raw/`, and shots are in `log/critic/shots/R2/game/` (3.9 MB in all, no file over 1.5 MB).

- `node qa/hollow-crown/bot.mjs 10 normal 1` (`raw/bot10.txt`): 5 of 7 checks pass. It fails on match length and on stuck units. The wrapper exit was 0, but the script printed 2 FAIL lines.
- `flow.mjs`: the menus by keyboard only (Enter and arrow keys).
- `play.mjs` (`raw/play.txt`): a live match as a player. I chose Brannoc through the keyboard menus (seed 3, Normal, 5v5, Low, 1280x720). The script:
  - sends move and attack-move commands as a stand-in for the mouse
  - learns ranks with Ctrl+Q/W/E/R
  - casts with Q, W, E and R, with the mouse on the nearest enemy
  - plays the lane to 7:30
  - opens the Tab scoreboard
- `watch.mjs` (`raw/watch.txt`): a live match with the player's hero (Sela) on a bot, to the result screen. It takes shots at each banner, the first two structure falls and the result.
- `boss.mjs` (`raw/boss.txt`): a keyboard cast in a live fight (Wren, seed 4), and the landscape phone HUD at 844x390, DPR 2, touch.
- Frame measures (python3 -B, PIL) on the shots:
  - Luma of the play area (rows 100 to 540).
  - Ground busyness: the mean luma step between neighbor world pixels (every 3rd device pixel), and the share of steps over 25.

## Measurements in short

| What | R2 | R1 | Bar |
| --- | --- | --- | --- |
| Normal matches in 11:00 to 16:00 (`bot.mjs 10 normal 1`) | 1/10 | 3/10 | 8/10 |
| Matches that hit the 20:00 stop | 3/10 | 5/10 | 0 |
| Mean length | 18:20 | 17:57 | 11:00 to 15:00 |
| Cindermaw kills | 0/10 (fought 6/10, 0.9 attempts a match) | 0/50 | killable |
| Mirefin kills | 10/10 matches, 32 kills | 0 | half of matches |
| Worst creep stand-still | 43 s Kilnguard at (14.0, 74.0) | 72 s at the same cell | 5 s |
| Worst hero stand-still | 8 s | 42 s (40 seeds) | 5 s |
| Worst neutral stand-still | 2 s | 272 s (40 seeds) | 5 s |
| Mean hero level at the end | 9.5 | 7.4 | cap 12 reached |
| Live match: level 12 heroes at 20:00 | 2 of 10 | 0 | |
| Banners in the live match | 17 (first blood, night x4, dawn x3, tower x9) | 2 kinds missing 4 of 6 | all BIBLE 13 |
| Refused casts with feedback on screen or in sound | 0 of 257 | 0 | all |
| Night share of match time | 50% (night 2:31 to 5:01, 7:31 to 10:01, ...) | same | |
| Night frames, play area luma under 40 | 75.6 to 92.5% (5 frames) | 50.5 to 65.4% | |
| Night frames, play area luma over 100 | 0.7 to 4.3% | | |
| Day ground busyness (mean step / steps over 25) | 11.3 to 20.4 / 18.3 to 27.6% | 8.3 to 9.9 / 10.6 to 13.1% | |
| Keyboard presses on the pick screen without a start (`flow.mjs`) | 12 | not measured | |
| Page errors (3 live runs) | 0 | 0 | 0 |
| Base view, flat black share | 80 of 1280 px (6%) | 355 of 1280 px (28%) | 0 |

## Findings

### 1. Matches are longer than in R1: 1 of 10 in the window, mean 18:20
- Owner: G4. G3 owns the boss part (finding 2).
- Severity: blocker. This is the spec scenario "Bot-only matches" and BIBLE 17.
- Measurement:
  - `bot.mjs 10 normal 1` lengths: 16:26, 20:00, 16:02, 19:21, 20:00, 19:48, 17:06, 19:29, 15:08 and 20:00. Only seed 9 (15:08) is in the window.
  - R1 had 3 of 10 and a mean of 17:57.
  - Structures lost by the losing side in the matches that reached 20:00: 5-5, 2-7 and 2-8.
  - The live match (seed 3, `raw/watch.txt`) also ran to 20:00 and was decided by time.
- Fix:
  - Make the push after 13:00 the top team goal when a Gate is down.
  - Make sure the losing team defends its Gate.
  - Rerun on 40 seeds.

### 2. Cindermaw is still never killed: 0 of 10
- Owners: G3 (numbers) and G4 (when to go).
- Severity: major. "Killing Cindermaw", Regent's Ember and the boss banner never happen in play.
- Measurement:
  - 0 kills in 10 matches.
  - Fought in 6 of 10 matches, with 0.9 attempts a match.
  - The live match had 0 `bossKilled` events.
  - STATUS (G3 R1 fix round) reports "boss killed 19/40" on `bot.mjs 40`. That does not repeat on seeds 1 to 10.
- Fix:
  - G3: run `bot.mjs 40 normal 1` again and post the kill count.
  - G4: send the boss trip only with 5 heroes of level 6 or more.
  - Add a `rules.test` kill-time case (five level-6 heroes inside 45 s), as R1 asked.

### 3. Night hides the map: 75 to 92% of the play area is near black, half of the match
- Owner: GFX-light. GI owns the mood timing.
- Severity: major. A new player loses the lane, the river and the enemies for 2:30 of every 5:00.
- Measurement:
  - Play-area luma under 40:
    - Night frames: `w-9m00` 87.4%, `w-13m00` 92.5%, `p-lane-3m30` 84.1%, `p-lane-4m30` 79.5%, `b-cast-KeyQ-9m06` 75.6%.
    - Day frames: 15.3 to 27.1%.
    - R1 night: 50.5 to 65.4%.
  - Pixels over luma 100 at night: 0.7 to 4.3%.
  - Outside the lamp pools, the ground, the pines and the road are one navy color.
  - The river shows only as a 1 px cyan line.
- Fix:
  - Raise the night ambient floor so that the lane road and the river banks read. One target is play-area luma under 40 in at most 55% of the pixels at night.
  - Keep the lamp pools as the bright accent.
  - Add a night frame check to `light.e2e`.

### 4. A refused cast still gives no feedback
- Owners: GI (wiring), G5 (button flash), G7 (sound).
- Severity: major. The spec scenario "Not enough mana" fails (R1 finding 6, partly fixed).
- Measurement:
  - In `play.mjs`, 304 cast key presses gave 13 casts and 257 refusals: rank 151, passive 69, cooldown 48, mana 21 and disabled 2.
  - Each refusal is now logged with a reason (`did.ok false`, app event `castFailed`). But no HUD file or audio file reads it: `grep -rn castFailed game/ui game/audio game/view` finds nothing.
  - The `deny` patch is used only for creep denies.
  - Pressing E on Brannoc (a passive) does nothing visible 69 times.
- Fix:
  - G5: flash the slot red for 0.3 s and show a short reason line ("NO MANA", "NOT LEARNED", "PASSIVE", "COOLDOWN").
  - G7: map `castFailed` to a short error patch.
  - GI: add an `input.e2e` case that reads the flash widget.

### 5. The player's own hero has no mark
- Owners: G5 and GI. GFX-units owns the look of the mark.
- Severity: major for a new player.
- Measurement:
  - In every match shot (`p-lane-0m30`, `p-respawn-5m47`, `w-0m45`), the player's hero has the same green bar as the 4 allied heroes and the allied creeps.
  - There is no ring, color or arrow on the hero.
  - At 1280x720 the hero is about 13 to 15 world px against a ground with 18 to 28% strong edges (finding 6).
  - In `p-lane-0m30` I needed the minimap square to find Brannoc.
- Fix:
  - Draw a stepped ring under the player's hero in the player's faction color.
  - Make the player's bar a different color or frame from the allies' bars.

### 6. The day ground is twice as busy as in R1 and competes with the units
- Owner: GFX-ground. G1 owns the place palettes.
- Severity: major.
- Measurement:
  - Mean luma step between neighbor world pixels:
    - Day frames: 11.3 to 20.4. Share of steps over 25: 18.3 to 27.6%.
    - R1 day frames: 8.3 to 9.9, and 10.6 to 13.1%.
  - Grass is drawn as 4 to 6 px blocks in 3 shades with strong contrast (`p-lane-1m30`, `w-banner1-2m05`).
  - Dry bushes and lamp posts (orange and grey X shapes) are spread over the lane at creep size, and they read like units or debris.
- Fix:
  - Lower the grass pattern contrast on walk cells so that the steps over 25 are at most 12% in a day lane frame.
  - Keep the strong pattern off the lane and road cells.
  - Keep props that are the size of a unit out of the lane width.

### 7. Map artifacts that look like bugs
- Owners: GFX-ground (bridge and water), GFX-light (night bridge).
- Severity: minor.
- Measurement:
  - Magenta and pink 1 px lines on the bridge stone edges in 6 of 6 Causeway bridge shots (`p-lane-0m30`, `p-death-0m40`, `p-lane-3m30`, `w-13m00`).
  - A flat bright cyan rectangle on the bridge deck (`p-death-0m40`, about 60x40 css px).
  - A flat blue blob with no edge detail in `b-cast-KeyQ-9m06` (right, about 100x70 css px).
  - At night the bridge arch is a grey slab drawn over the fight (`p-lane-3m30`).
- Fix: find the source of the magenta edge (it looks like an id or material color that leaks into the final pass) and give the water pools a bank edge.

### 8. The result screen still misleads (R1 finding 7)
- Owners: GI (rows) and G5 (screen).
- Severity: major. The spec scenario "Winning" fails, and "Losing" is only partly met.
- Measurement (`w-result.png`):
  - "DEFEAT, TIME 20:00" while the player's team led 25 to 17 in kills.
  - `state().result.reason` is `time`, but the screen shows no reason line.
  - The GOLD column is still the gold in hand: Sela 31, the same as `state().heroes` gold at the end.
  - No MVP mark is drawn, although `mvpId` is 4129.
  - The rows have 9 px portraits and no hero names.
  - The crownstone sequence did not show, because the match ended on time.
- Fix:
  - Add a reason line ("Time: more buildings standing").
  - Show gold earned.
  - Draw "MVP" on the row with `mvpId`.
  - Add a name column.

### 9. Creeps still stand still at the same map cells
- Owner: G1 (walk cells). GI routes E7.
- Severity: major. The spec limit is 5 s.
- Measurement: creep stand-stills are 43 s, 29 s and 19 s at (14.0, 74.0) in seeds 5, 4 and 10, and 26 s, 19 s and 17 s at (17.5 to 18.0, 15.1 to 15.6) in seeds 9, 3 and 2. These are the R1 cells. Barklings stand 19 s and 15 s at (113.2 to 114.0, 54.0), the mirror cell.
- Fix: widen the walk cells at these four places, and add the creep-radius clearance probe to `map.test`, as R1 asked.

### 10. The pick screen by keyboard: focus looks like the selection, and arrows wrap to BACK
- Owner: G5.
- Severity: minor.
- Measurement:
  - In `flow.mjs`, 12 key presses on the pick screen (Enter and ArrowRight) changed the size and difficulty 4 times but did not start a match.
  - In `play.mjs`, 4 ArrowDown presses and then Enter went back to the side screen.
  - The focused button and the selected option use the same cream border (`k6-pick.png`: "3V3" looks selected while it only has focus).
- Fix:
  - Use a distinct focus mark (the `ui.menu` arrow cursor).
  - Stop the vertical navigation at READY.
  - Let Enter on a hero card move the focus to READY.

### 11. Death and banners do not say enough
- Owners: G5 and GI.
- Severity: minor.
- Measurement:
  - When the player dies, the world looks the same. Only the portrait turns grey and "BACK IN 6" shows in 20 px text in the HUD panel (`p-death-0m40`).
  - "A TOWER FALLS" is the same text for our tower and theirs. 9 tower banners showed in the live match, and the frame gives no team color (`w-banner4-6m17`).
  - The scoreboard level column has no header (`p-scoreboard.png`).
- Fix:
  - Desaturate the world while the player is dead.
  - Say "OUR TOWER FALLS" or "ENEMY TOWER FALLS" in the team color.
  - Add "LV" to the scoreboard header.

### 12. The phone landscape view has a black band and allies over the play area
- Owners: GI (camera clamp) and G5.
- Severity: minor (the R1 item finding 13 is fixed).
- Measurement (`b-phone-844x390.png`):
  - The items are now a 2x3 block at x 692 to 836 and y 144 to 238 css, in the right margin.
  - The bottom 60 of 780 device rows (8%) are black off-map void.
  - The 4 ally portraits (y 130 to 175 css) sit over the lane at the left.
- Fix:
  - Clamp the camera on the map edge in this layout.
  - Move the ally portraits into the top bar.

## R1 findings, state now

| R1 | State |
| --- | --- |
| 1 match length | worse (finding 1) |
| 2 Cindermaw | not fixed (finding 2) |
| 3 Mirefin | fixed: 10/10, 32 kills |
| 4 stand-still | neutrals fixed (2 s), heroes better (8 s), creeps not fixed (finding 9) |
| 5 banners | fixed: night, dawn, first blood and tower show |
| 6 cast feedback | partly fixed: logged, not shown (finding 4) |
| 7 result screen | not fixed (finding 8) |
| 8 difficulty last hits | not measured this round |
| 9 levels | fixed: mean 9.5, level 12 reached |
| 13 phone items | fixed (finding 12 for the rest) |
| 14 base void | better: 6% of the width (was 28%) |

## Not run
- Sound: not listened to (no person).
- Real GPU and phone: not available. All frames are SwiftShader.
- Cindermaw in the live page: the boss was not found by `boss.mjs` at 8:00 (no unit over 2000 HP), so I have no lair shot.
- Perf: not measured here. CR-perf owns it.
