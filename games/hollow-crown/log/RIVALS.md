# Rivals and Lantern Wells

17 December 2026 · [Play Hollow Crown](https://arcade.uptick.systems/hollow-crown/)

## In a match

The last enemy hero who killed you wears an exclamation mark beside their name when your team can see them. Meet them within nine tiles and you get one warning. Defeat them yourself to earn Revenge. The mark disappears in fog. Another enemy hero killing you replaces your rival.

Get 3, 5 or 7 hero kills in one life and the banner lights one lamp per note. The enemy version plays lower. Reduced motion shows all lamps at once. A single kill can count toward several feats. Revenge takes sound priority over a milestone, followed by a wipe, shutdown and rapid chain. These are announcements only. Bounties and scoring stay the same.

Follow the ten-second warning to Hollow Well at 2:00 and 6:00, or Ford Well at 4:00 and 8:00. The minimap and river show the chosen well until capture or 30 seconds after opening. A crossed pair of blades means enemies are blocking the hold. Hold for eight seconds to claim the usual gold, experience and Wellglow. The other well stays playable too.

## Paired simulations

Baseline `7035caeb`. Use the same seeds, sides and drafts for each comparison. Count a contest when both teams occupy the indicated area for at least a second in total during an opening's first 30 seconds. The capture circle has a radius of 2.5 tiles. The historical proximity check uses eight tiles.

| Normal 3v3, seeds 1–30 and 101–120 | Before | After |
| --- | ---: | ---: |
| Both teams inside the circle | 7/200 | 22/200 |
| Both teams within eight tiles | 35/200 | 50/200 |
| Games ending at the time limit | 9/50 | 9/50 |
| Leader at six minutes won | 24/50 | 25/50 |
| Final kill leader won, tied scores excluded | 32/39 | 26/38 |
| Emberhold won | 25/50 | 29/50 |

All four objectives met the 60% proximity target in both blocks. Letting runners delay new chases at all four wells produced 28 contested openings but 12 timeouts. Fighting immediately on arrival led to 14 timeouts. Only healthy Normal and Hard runners already committed to one of the first two openings briefly defer a new chase. They still respond to danger and team orders.

| Winning team counted | Before | After |
| --- | ---: | ---: |
| Idle 3v3 player against Easy | 14/90 | 12/90 |
| Idle 3v3 player against Normal | 7/90 | 10/90 |
| Idle 5v5 player against Easy | 8/60 | 11/60 |
| Easy against Normal, all bots | 12/64 | 12/64 |

The idle tests use Normal allies with the player in slot 0 on each side. The 5v5 comparison includes 20 matches starting at seed 1 and 40 starting at 101. The latter block went from 5 to 7 idle wins. All idle blocks passed the 25% ceiling. These samples describe simulated matches. Individual results will vary.

The six-minute lead still fell short of the 65% target. In the smaller first 20 games, the final kill leader won 9/16 untied games, also below 65%. Easy won 2/20, 6/24 and 4/20 against Normal. The middle block missed the 20% ceiling. Hard beat Normal in 14/20 and 18/24 matches, clearing the 65% target in both blocks.

## Reproduction

Serve the arcade locally and set `SITE_URL` for Chromium. Set `HC_ROOT` to a snapshot of the old `public/hollow-crown` for the baseline simulations. Use the current harness on both trees.

```sh
for pair in '30 1' '20 101'; do
  set -- $pair
  node qa/hollow-crown/objectives.mjs "$1" normal "$2" --jobs 4 --size 3
done
for enemy in easy normal; do
  node qa/hollow-crown/bot.mjs 30 idle 1 --slot 0 --enemy "$enemy" --jobs 4
  node qa/hollow-crown/bot.mjs 60 idle 101 --slot 0 --enemy "$enemy" --jobs 4
done
node qa/hollow-crown/bot.mjs 20 idle 1 --size 5 --slot 0 --enemy easy --jobs 4
node qa/hollow-crown/bot.mjs 40 idle 101 --size 5 --slot 0 --enemy easy --jobs 4
node qa/hollow-crown/bot.mjs 20 normal 1 --jobs 4
node qa/hollow-crown/bot.mjs 20 series 1 --only easy --jobs 4
node qa/hollow-crown/bot.mjs 24 series 41 --only easy --jobs 4
node qa/hollow-crown/bot.mjs 20 series 101 --only easy --jobs 4
node qa/hollow-crown/bot.mjs 20 series 1 --only hard --jobs 4
node qa/hollow-crown/bot.mjs 24 series 41 --only hard --jobs 4
node --test --test-concurrency=1 qa/hollow-crown/*.test.mjs
for suite in rivals objectives-world sound info input touch-play hud-feedback pick practice-title match; do
  SHOTS="/tmp/hc-$suite" node "qa/hollow-crown/$suite.e2e.mjs"
done
SIZE=5 SEED=3 SHOTS=/tmp/hc-five node qa/hollow-crown/match.e2e.mjs
```

Chromium completed both match sizes and verified the staged encounters on desktop and emulated phones in both orientations. Browser tests check audio events and mute behaviour. Physical-device play and listening on phone speakers remain open.
