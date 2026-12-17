# Active lanes and combat feedback

17 December 2026 · [Play Hollow Crown](https://arcade.uptick.systems/hollow-crown/)

## What changes in a match

Easy groups on one wave from 5:00, down from 6:50. Meet the push with your team or take a tower in a lane the enemy leaves exposed. Normal, Hard and guided practice retain their bot settings.

At 1:30, newly spawned creeps start getting half their timed health and damage growth from individual heroes and the other half when the full team takes the field. A hero earns their share by going more than 14 tiles from their own fountain. It lasts 90 seconds after they return or die. A full team has the same strength as before. With one of three heroes missing, the last growth step brings the cumulative bonus to 18% instead of 54%. Base strength, movement, rewards and victory rules are unchanged. Both teams use the same rule.

The player's strike cuts through quieter background hits. A paid last hit triggers a rising chime and shows the whole coins gained, including catch-up gold. Only visible kills get numbers. A falling call warns of tower fire. Drums and a horn mark sudden death, followed by the sound of the Crownstone breaking if it falls. Resuming from pause preserves muted effects.

## Paired tests

The baseline is `c5b2f30f`. Each unattended test uses Normal allies, the same drafts on both builds and one match with the idle hero on each side per seed. These samples measure simulated matches. They do not predict an individual player's odds.

| Winning side counted | Before | After |
| --- | ---: | ---: |
| Idle player in slot 0 against Easy, 3v3 | 34/90 | 14/90 |
| Idle player in slot 0 against Easy, 5v5 | 8/20 | 3/20 |
| Idle player in slot 0 against Normal, 3v3 | 12/90 | 7/90 |
| Idle hero in slot 1 against Normal, 3v3 | 34/120 | 11/120 |
| Easy against Normal, all bots, 3v3 | 15/64 | 12/64 |

For the actual 3v3 player slot use seeds 1–15 and 101–130. Against Easy, wins fell from 11 to 6 and 23 to 8. Against Normal, wins fell from 6 to 0 and increased from 6 to 7. The historical second slot uses the same seeds plus 51–65. Easy won 4/20, 4/24 and 4/20 against Normal with everyone playing. Six of those 64 games reached the clock.

Across the first 20 fully staffed Normal 3v3 games and six 5v5 games, winners, times, hero kills and structures lost matched the previous build. The means were 8.8 and 20.8 hero kills. 19/20 and 4/6 games ended at the Crownstone.

Unattended matches can have fewer fights. In five separate first-slot probes on Emberhold, the idle team lost all five but three missed the six-kill target. Hero kills were 0, 4, 7, 6 and 3. The idle player's side reached the clock in 18/90 games against Easy and 22/90 against Normal, up from 6/90 and 9/90. The benchmark still reports the combat shortfall.

## Terrain and presentation

All 130,560 pairs of adjacent cells were checked. The 126 unintended small walls and two lifted bog corners were corrected. All six lane approaches rise continuously. The 364 real cliff edges remain. The lava's colour and emission follow a broken edge. Both terrain and combat were checked in desktop Chromium and emulated phone layouts. Every low-resolution frame cleared the 25% contrast limit. The average of 21.4% remains above the optional 12% target. Human listening and physical phone tests remain open.

## Reproducing the samples

Run from the repository root. Set `HC_ROOT` to an extracted copy of the older build's `public/hollow-crown` directory to use the same runner for the baseline.

```sh
for enemy in easy normal; do
  node qa/hollow-crown/bot.mjs 30 idle 1 --slot 0 --enemy "$enemy"
  node qa/hollow-crown/bot.mjs 60 idle 101 --slot 0 --enemy "$enemy"
done
node qa/hollow-crown/bot.mjs 20 idle 1 --size 5 --slot 0 --enemy easy
node qa/hollow-crown/bot.mjs 30 idle 1
node qa/hollow-crown/bot.mjs 30 idle 51
node qa/hollow-crown/bot.mjs 60 idle 101
node qa/hollow-crown/bot.mjs 20 series 1 --only easy
node qa/hollow-crown/bot.mjs 24 series 41 --only easy
node qa/hollow-crown/bot.mjs 20 series 101 --only easy
node qa/hollow-crown/bot.mjs 20 normal 1
node qa/hollow-crown/bot.mjs 6 normal 1 --size 5
node qa/hollow-crown/bot.mjs 5 probe 1
```
