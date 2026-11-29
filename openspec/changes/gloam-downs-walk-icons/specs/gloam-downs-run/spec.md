## ADDED Requirements

### Requirement: Walking with the blade
While a cut of the string plays on the ground, after the wind-up's lunge (through the active time and the recovery), the stick or keys SHALL walk the lamplighter on at the cut's stride: a share of the speed the same input gives with no cut. The share SHALL be 0.9 for a cut and 0.8 for the finisher, times the blade's own share (1 for the Lamp blade, Hook blade and Twin knives, 0.85 for the Bell maul). The facing SHALL hold while it walks. With no stick or key held, a cut SHALL stop dead after its lunge, as before. The lunge, the soft aim, the reach, the damage, the hit's timings and ranges, the roll, the parry and the camera SHALL NOT change. The same SHALL hold for keys, the mouse's Attack, a pad and touch, at every supported layout, because the walk comes from the input and not from the screen.

#### Scenario: Hold Attack and walk
- **WHEN** on level ground the stick is held full forward (or tilted 0.55) and Attack is held for 4 s with the Lamp blade, the Hook blade or the Twin knives, or pressed every 20 steps with the Bell maul (its held Attack is the slam)
- **THEN** the lamplighter covers at least 72% of the distance the same stick covers with no Attack (60% with the Bell maul). Measured: full stick, free 6.4 m/s; held Attack Lamp blade 4.96 (was 1.81), Hook blade 4.65 (was 1.60), Twin knives 5.42 (was 2.04), Bell maul tapped 4.02 (was 1.24). Check: Node test `gloam-downs-walk.test.mjs`.

#### Scenario: A cut slows the walk but never stops it
- **WHEN** the lamplighter walks with the stick held, Attack is pressed once and the stick stays held until the cut ends
- **THEN** no step of the cut is slower than 45% of the free walk, and the cut ends at 75% or more of it, for every blade. Check: Node test `gloam-downs-walk.test.mjs`.

#### Scenario: A planted cut stays planted
- **WHEN** Attack is pressed with no stick or key held
- **THEN** the lunge covers its 0.45 m and the lamplighter then stands still until the cut ends, as before. Check: Node test `gloam-downs-walk.test.mjs`, and `gloam-downs-run.test.mjs` for the string's lunges and timings.

#### Scenario: The string keeps its pace and its aim
- **WHEN** Attack is held with the stick forward, to the side, or not at all
- **THEN** every hit of the string starts on the same step in all three, the facing does not turn while the stick walks the cut sideways, and a lunge toward a post still stops 0.25 m short of its edge. Check: Node test `gloam-downs-walk.test.mjs`.

#### Scenario: A cut off a drop
- **WHEN** Attack is pressed as the feet leave a 2 m drop with the stick held forward
- **THEN** the cut plays on and the stick keeps steering in the air at the cut's stride; the speed never falls under 75% of the full run while the cut plays in the air. Check: Node test `gloam-downs-walk.test.mjs`.

#### Scenario: Two thumbs and keys in the page
- **WHEN** at 390x844 with touch one finger holds the stick forward and another holds Attack for 0.8 s, and at 1280x720 W and J are held together for 0.8 s, each from the same spot on level ground as a walk with the stick or W alone
- **THEN** a cut shows while Attack is held, the lamplighter covers 60% or more of the distance the stick or W alone covers (0.86 measured at both; 0.37 before), and the page throws no error. Check: e2e `gloam-downs-walk.e2e.mjs`.

#### Scenario: The legs step in a walked cut
- **WHEN** the stick walks the lamplighter through a cut
- **THEN** the legs take most of the walk's stride over the swing's stance; standing or lunging, the swing's own legs show as before. Check: `play.js` reads `strideK` only while `moves.js` sets `s.stride`, so the swing poses of `gloam-downs-run.swing.e2e.mjs` and `gloam-downs-run.test.mjs` (standing) are unchanged; the walked cut is looked at in the screenshots of `gloam-downs-walk.e2e.mjs` (`SHOTS=<dir>`).

### Requirement: Walking with the blade stays fair
Walking during a cut SHALL NOT make a run harder for a player of skill 0.3, and foes SHALL still land only fair hits.

#### Scenario: The pacing bot
- **WHEN** the pacing bot plays 60 bots at skill 0.3 and at skill 0.5 from seed 1, before and after this change
- **THEN** at skill 0.3 the share of first runs that reach place 2 and place 3, the median first-win run and the share of runs won are no worse than before (measured: place 2 83% to 97%, place 3 62% to 93%, first win run 2 and 2, runs won 52% to 69%), and at skill 0.5 at least 95% of first runs reach place 3 and the first win is still run 1 (measured: 100% to 98%, run 1 and 1, runs won 93% to 95%). Check: `WORKERS=2 node qa/lab/gloam-downs-bot.mjs 60 0.3 1` and `... 60 0.5 1`; the figures are in `design.md` "Pacing".

#### Scenario: No endless flinch
- **WHEN** a bot mashes Attack and walks at the nearest of three Snuffers for 10 s
- **THEN** at least 2 hooks hit, and each comes from a Snuffer that is braced, whose last cut found it braced, or that was not hit in the second before. Check: Node test `gloam-downs-fair.test.mjs`, and the other fight tests (`gloam-downs-foes.test.mjs`, `gloam-downs-foes-ai.test.mjs`, `gloam-downs-fair-checks.test.mjs`, `gloam-downs-boss.test.mjs`).

<!-- Icons: the icons part of this change adds its requirements here, under this same ADDED section. -->
