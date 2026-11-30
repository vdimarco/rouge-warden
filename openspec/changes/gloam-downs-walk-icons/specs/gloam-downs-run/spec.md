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

### Requirement: Every item has its own icon
Every item a player can hold, pick, buy or find SHALL have its own icon, one per item id, in one sprite: the blades, the off-hands, the abilities, the panes, the wicks, the wares, the unlocks, the keys, the relics, the sparks (colours), the tiers, the traits, the Ember levels and the run's things (glim, wisps, flasks, caches, patterns). Each icon SHALL be drawn in the touch buttons' ink-and-lamp look: a bold silhouette with a dark ink outline, no line thinner than 1.2 units of its 24 unit grid, its main fill in the item's colour family. Each kind SHALL keep one shape language (blades by silhouette, off-hands by what they are, abilities by effect, panes in a lead frame, wicks with a candle, wares with an up mark, unlocks with an open lock, keys as keys, relics as medallions, traits as rune diamonds).

#### Scenario: No item without an icon
- **WHEN** a new item id is added to any item table
- **THEN** the Node check fails until its icon is drawn; today all 120 ids have one and no symbol is left over. Check: Node test `gloam-downs-icons.test.mjs` (it fails on the code before this change).

#### Scenario: Icons read small
- **WHEN** any icon is drawn at 20 px and at 48 px
- **THEN** it has its ink outline and a fill, its thinnest line is 1.2 grid units or more, no two icons are drawn the same, and an item with a colour is drawn in that colour's hue. Check: Node test `gloam-downs-icons.test.mjs`; the contact sheet at both sizes is looked at.

### Requirement: Items show their icons wherever they show
Wherever an item shows, its icon SHALL show beside or above its name: the hall's station cards and quick list, the pause card's Gear list, the beacon's wick, spark and ability cards, the shrine's wares, patterns and panes, the unlocks and keys, the recap and win card (the patterns kept; the sparks keep their hues), the HUD's gear row, colour row and relic marks, the compare toast over a ground item, the pick-up toasts, the Ember levels and the touch buttons. An icon in a row SHALL be 20 px or more, inside its row, and over none of the row's words. A row with a button and the button SHALL stay 44 px or more on the shorter side, and keys and a pad SHALL still move through the rows. This SHALL hold at 320x640, 390x844, 360x640, 844x390, 800x600 and 1280x720, and with reduced motion.

#### Scenario: The quick list
- **WHEN** the hall's quick list opens at any of the six layouts
- **THEN** each blade, off-hand, ability, key, ware, unlock and pattern row shows its own icon at 20 px or more inside its row, over none of its words, and each row with a button is 44 px or more with its button. Check: e2e `gloam-downs-icons.e2e.mjs`.

#### Scenario: In a run
- **WHEN** a run holds the Hook blade, the Buckler, Lantern bomb and Flare, and the pause card's Gear list opens, then a beacon offers two wicks
- **THEN** the HUD's gear row and (on touch) the Off-hand and ability buttons draw those four items' icons, the Gear list rows show them at 20 px or more clear of their words, and each wick card shows its wick's icon in its glass, at every layout and with reduced motion at 360x640, with no page error. Check: e2e `gloam-downs-icons.e2e.mjs`; screenshots `quick-`, `gear-`, `wicks-` and `hud-<size>.png` with `SHOTS=<dir>`.

#### Scenario: A pick-up names its item by its icon
- **WHEN** a run's toast says an ability, an off-hand, a blade, a key or a relic was taken, or a cache gave glim, a spark or a flask
- **THEN** the toast starts with that item's or thing's icon. Check: Node test `gloam-downs-icons.test.mjs`.

#### Scenario: The touch buttons keep working
- **WHEN** a touch run holds an off-hand and two abilities
- **THEN** the Off-hand and ability buttons show those items' icons from the same sprite in their colours, and stay 44 px or more. Check: e2e `gloam-downs-icons.e2e.mjs` and `gloam-downs-touch.e2e.mjs`.

### Requirement: The off-hand and abilities say how to use them
Next to the icon of an off-hand or an ability, the page SHALL show the key or button for the input in use (keys: V, F, G; a pad: RB, LB, LT; touch: the button's own word, such as PARRY) and a short line of at most 48 characters on what it does, such as "V raise just before a blow to parry" for the Buckler. This SHALL show in the pause card's Gear list, the off-hand stand, the ability post and the quick list. The HUD's off-hand tile SHALL show its key with keys or a pad. The help lines SHALL name the off-hand's key, and the pad's line SHALL say RB uses the off-hand and R3 faces the foe.

#### Scenario: How do I use the shield
- **WHEN** a player with keys opens the Gear list or the off-hand stand with the Buckler
- **THEN** the Buckler's row reads "V raise just before a blow to parry"; with a pad its key is RB, on touch PARRY; Lantern bomb in slot 1 reads F (LB, BOMB) and in slot 2 G (LT). Check: Node test `gloam-downs-icons.test.mjs`; e2e `gloam-downs-icons.e2e.mjs` checks V and PARRY in the quick list and the Gear list.
