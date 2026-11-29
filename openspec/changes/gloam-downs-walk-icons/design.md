# Design: walk with the blade, and item icons

## Walking with the blade

### Sources
None of the outside sources fit closely enough to adapt. This part is written from memory of how action games let the feet move during light attacks (a slowed walk while a light swing plays, a planted swing when the stick is let go), and from the game's own code. No code or numbers were copied from another game.

### The cause
`moves.js` `step()` treats a held Attack as a new press every step, and the next hit starts `wind + act + MOVES.chain` after the one before, so with Attack held the lamplighter is never out of a cut. During a cut the body was driven at the lunge's speed over the wind-up and at speed 0 with an acceleration of 400 m/s² after it, with no stick. So it stood for the active time and most of the recovery.

### Decision 1: the stick walks after the lunge
After the wind-up (and through the active time and the recovery) `stride()` steps the body with the stick or keys, as the free walk does, but with `run` and `walk` scaled by the cut's `stride` and with no turn. Because the free walk's own acceleration (36 m/s²) is used, a cut never brakes hard: going from the lunge (4.5 m/s) into the stride is smooth, and the walk after the cut picks up from where the cut left it.

- The wind-up keeps its lunge as it was (distance, speed, the stop 0.25 m short of a target), so reach, damage and timings do not move.
- The facing holds (`turnRate 0`) so the cut points where soft aim put it, and the stick can walk the cut sideways or back.
- With nothing held (`heldDir` null) the old dead stop stays, so a planted cut feels as before and every test with no stick is unchanged.
- In the air the same share steers at the air's pull. Before, a cut in the air braked to nothing, which made a held string at the top of a stair stop at the bottom of it (the browser check found this at the Gaol's spawn).
- A wind-up with no lunge and no target (only a cut begun in the air) walks too; a wind-up whose lunge a near target cut to 0 stays planted.

### Decision 2: the shares
`HITS[].stride`: 0.9 for each cut, 0.8 for the finisher (it is heavier and its recovery is longest). `BLADES[].stride`: 1 for the Lamp blade, the Hook blade and the Twin knives, 0.85 for the Bell maul, multiplied in `bladeHit`. A first try of 0.8 and 0.7 gave the Lamp blade 72% and the Hook blade 66% of the free walk with Attack held, because the wind-up's lunge (4.5 m/s for a cut, 3.9 for the Hook blade's slower wind-up) pulls the average down. 0.9 and 0.8 give:

| Blade, stick full (free 6.40 m/s) | Attack held, before | after | share after | slowest step of a cut, after | as a cut ends, after |
|---|---|---|---|---|---|
| Lamp blade | 1.81 | 4.96 | 78% | 4.50 | 5.76 |
| Hook blade | 1.60 | 4.65 | 73% | 3.86 | 5.76 |
| Twin knives | 2.04 | 5.42 | 85% | 5.40 | 5.76 |
| Bell maul (a press every 20 steps) | 1.24 | 4.02 | 63% | 3.00 | 4.90 |

With the stick tilted 0.55 (free 3.62 m/s) the held string keeps 91 to 114% of the walk (the lunge is faster than a light walk); before it was 1.6 to 2.0 m/s and every cut stopped dead. The Bell maul's held Attack is its slam, so with Attack held it does one cut and then walks free, as before.

The Hook blade stays a little under 75% because its wind-up lunge is slower; raising its share past 1 would make its walk faster than the free walk after the lunge, so it stays at 1.

### Decision 3: the legs
`play.js` `walkParts` gives `strideK` (the walk's `moveK`) only while `moves.js` sets `s.stride`, and `actPoseOf` mixes 80% of it into the swing's legs. So the feet step in a walked cut and do not slide, and a standing or lunging cut shows its own legs as before. No camera code changes.

### Fairness
The foes' bodies still push the lamplighter apart (`foes.js` "bodies push apart"), so walking into a foe during a cut does not push through it. The fair-fight test "no endless flinch" mashes Attack and walks at the nearest Snuffer. With the walk it met a braced Snuffer whose hook landed 6 steps after its brace ran out, which the old check counted as "hit in the last second and not braced". The hook was fair: the cut found the Snuffer braced, so it never flinched. The check now counts a hook as braced when the last cut on that Snuffer found it braced.

### Pacing
The pacing bot presses Attack while it walks at foes (`gloam-downs-bot.mjs`, `gloam-downs-bossbot.mjs`), so it walks during its cuts now. `WORKERS=2 node qa/lab/gloam-downs-bot.mjs 60 <skill> 1`:

| Skill 0.3 | before | after |
|---|---|---|
| first runs that reach place 2 | 50 of 60 (83%) | 58 of 60 (97%) |
| first runs that reach place 3 | 37 of 60 (62%) | 56 of 60 (93%) |
| median first-win run | 2 | 2 |
| runs won | 254 of 488 (52%) | 295 of 428 (69%) |
| damage taken a run (mean) | 560 | 501 |
| death rate at places 1 to 5 | 10.2, 10.0, 13.7, 9.9, 15.6% | 1.9, 1.7, 7.8, 9.7, 11.7% |
| winning run (median) | 5.57 min | 5.19 min |

| Skill 0.5 | before | after |
|---|---|---|
| first runs that reach place 2 | 60 of 60 | 60 of 60 |
| first runs that reach place 3 | 60 of 60 | 59 of 60 |
| median first-win run | 1 | 1 |
| runs won | 341 of 368 (93%) | 347 of 366 (95%) |
| damage taken a run (mean) | 381 | 291 |
| winning run (median) | 5.90 min | 5.51 min |

The game is not harder at skill 0.3; it is clearly easier, mostly in the first two places, where the bot now keeps up with the Snuffers it chases instead of stopping after each cut. At skill 0.5 one first run of 60 died before place 3 (deaths at place 3 fell from 6 to 1 over all runs), which is within the bot's spread. Whether the early places should get some of that challenge back is left to a later pacing pass; this change does not retune the foes.

## Icons
(Added by the icons part of this change.)
