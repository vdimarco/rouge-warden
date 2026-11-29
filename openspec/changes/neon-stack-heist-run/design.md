# Design

## Sources

- Night colour: the studio rule "Never make it dark. Night is a colour shift" (`.cursor/skills/make-games-with-ai/SKILL.md`, section 4), done as a lift-and-gain colour grade on the dark end only, the way grading tools split shadows from highlights ([lift, gamma, gain](https://en.wikipedia.org/wiki/Color_grading)). Dull colours with luminance under 0.34 take the full grade (`col * (1.42, 1.38, 1.62) + (9, 8, 24) / 255`), fading out by 0.56; saturated colours (max minus min over 0.22, gone by 0.42) are left alone, so neon, the ochre runner, skin and amber windows keep their exact values, and the roof lip (luminance 0.36) still reads lighter than the roof (0.29) after the grade.
- Searchlight, gate, beam and shard rims: ordered dithering with a 4×4 Bayer matrix ([Ordered dithering](https://en.wikipedia.org/wiki/Ordered_dithering)). Blending is off and the art is opaque pixels, so light is a dithered rim instead of alpha. The sprite-stacking skill uses the same 4×4 Bayer edge for its shadows.
- Effects acting: the studio rule "a wind-up, a freeze on hit, and a recovery" (section 5). The wind-up is the light flickering red when it passes within 0.3 tiles of a catch, with a tick; the freeze is a 0.18 s hit-stop; the recovery is 0.9 s of the spotted pose before the runner is back at the start.
- Stealth reading: a moving light the player waits out, as in top-down stealth games. No single source; the numbers below are this game's own.

## Feel numbers

All in tiles and seconds. The runner walks 3 tiles a second.

| What | Number |
| --- | --- |
| Hack | stand still within 0.45 of the terminal for 1.2 s; moving away drains it twice as fast |
| Street light | radius drawn 0.8, catches within 0.55; y 1.6 to 4.0 on a 7 s cosine, x 2.5 to 3.5 on a 3 s sine |
| Alarm | street light runs 1.4 times faster |
| Gate light | x 1.5, y 3.0 to 6.0 on a 3.6 s cosine (over the roofs and across the alley to the exit) |
| Near miss | within 0.3 of the catch radius |
| Catch | 0.18 s hit-stop, half-strength red flash for 0.35 s, 0.3 s shake, 0.9 s spotted |
| Hack done | 0.12 s hit-stop and a light flash |
| Shards | three per seed from six open tiles a walk can reach from the spawn, picked up within 0.42, 2 s off each |
| Medals | the final is rounded to tenths as shown; gold: 3 shards and final under 7.5 s; silver: under 11 s; bronze: any finish |

The autopilot, which knows where every light will be, finishes with all three shards in 8.3 to 13.1 s on eight seeds from 1 to 9, finals 2.3 to 7.1 s. Without shards a perfect run ends near 5.5 s, which is silver.

## Reach

Sampled over 300 s, the street light comes no closer than 0.65 to the edge of the hack zone, 1.2 to the spawn, 2.06 to the exit and 1.0 to the centres of the alley tiles off the street. At its x extremes it reaches both curbs, so the street has no safe lane. The gate light comes no closer than 1.0 to the spawn, the exit and the street at x 2.5. The exit is checked before the lights, so reaching it wins.

## Draw

Kind-17 slices ride the existing instanced draw: the street light (sign 0, sign 1 caught, 0.1 to 0.6 warning), the gate light (same), the goal ring (sign 2), the upright goal beam (sign 3) and up to three upright shards (sign 4). Upright ones go through `aim()` so back-face culling keeps them. Still three draws. Filler roofs are kind 11 with sign 1, dark tar with a faint 4 px grit; each filler gets two kind-12 props.

## Routes and the machine

Routes from a tap, `heistGo` and the autopilot treat a tile whose centre the corridor machine covers as closed, and a route step uses the same collision as the stick (`tryMove`), so nobody walks through the machine. That closes the east alley at row 2, so shard spots are filtered to tiles a walk can reach from the spawn.

## Sound

`sound.mjs` builds everything from oscillators and noise on one master gain, so mute is one value and quiet.js can suspend the context when the page hides. It starts on the first press or key. A browser does not let a gamepad start audio, so a gamepad-only player hears nothing until their first tap, click or key; `alarm()` remembers whether the siren is wanted, so a late start still plays it. The page loads `/arcade/quiet.js` first and has an entry in `PAGES` of `qa/arcade/quiet.mjs`.

## Checks stay valid

Every `window.__test` call other than `heist*`, `hud`, and the read-only `state`, `roofs`, `project`, `pixel` and `view` switches the heist off for that page. In that scene-check mode the block draws as before: no lights, shards or title card, and no night grade, because the colour classifiers in `stack.e2e.mjs` (neon by saturation, walls by their base colour) are written against the base palette. The graded look is checked by `heist.e2e.mjs` while the heist is on: the grade is on, and filler roofs read darker than the block roof. `qa/neon/heist.e2e.mjs` drives the heist with `heistOn`, `heistGo` (walk as a tap does), `heistSweep` and `heistGate` (pin a light), and `heistAuto`.
