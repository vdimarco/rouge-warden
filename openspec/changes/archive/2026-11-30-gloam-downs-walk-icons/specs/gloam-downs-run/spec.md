## ADDED Requirements

### Requirement: Walking with the blade
While a cut of the string plays on the ground, after the wind-up's lunge (through the active time and the recovery), the stick or keys SHALL walk the lamplighter on at the cut's stride: a share of the speed the same input gives with no cut, 0.9 for a cut and 0.8 for the finisher, times the blade's share (0.85 for the Bell maul, else 1). The facing SHALL hold while it walks. With no stick or key held, a cut SHALL stop dead after its lunge, as before.

#### Scenario: Hold Attack and walk
- **WHEN** on level ground the stick is held full forward (or tilted 0.55) and Attack is held for 4 s with the Lamp blade, the Hook blade or the Twin knives, or pressed every 20 steps with the Bell maul (its held Attack is the slam)
- **THEN** the lamplighter covers at least 72% of the distance the same stick covers with no Attack (60% with the Bell maul). Measured: full stick, free 6.4 m/s; held Attack Lamp blade 4.96 (was 1.81), Hook blade 4.65 (was 1.60), Twin knives 5.42 (was 2.04), Bell maul tapped 4.02 (was 1.24). Check: Node test `gloam-downs-walk.test.mjs`.

#### Scenario: A cut slows the walk but never stops it
- **WHEN** the lamplighter walks with the stick held, Attack is pressed once and the stick stays held until the cut ends
- **THEN** no step of the cut is slower than 45% of the free walk, and the cut ends at 75% or more of it, for every blade. Check: Node test `gloam-downs-walk.test.mjs`.

#### Scenario: A planted cut stays planted
- **WHEN** Attack is pressed with no stick or key held
- **THEN** the lunge covers its 0.45 m and the lamplighter then stands still until the cut ends, as before. Check: Node test `gloam-downs-walk.test.mjs`, and `gloam-downs-run.test.mjs` for the string's lunges and timings.

#### Scenario: A cut off a drop
- **WHEN** Attack is pressed as the feet leave a 2 m drop with the stick held forward
- **THEN** the cut plays on and the stick keeps steering in the air at the cut's stride; the speed never falls under 75% of the full run while the cut plays in the air. Check: Node test `gloam-downs-walk.test.mjs`.

#### Scenario: Two thumbs and keys in the page
- **WHEN** at 390x844 with touch one finger holds the stick forward and another holds Attack for 0.8 s, and at 1280x720 W and J are held together for 0.8 s, each from the same spot on level ground as a walk with the stick or W alone
- **THEN** a cut shows while Attack is held, the lamplighter covers 60% or more of the distance the stick or W alone covers (0.86 measured at both; 0.37 before), and the page throws no error. Check: e2e `gloam-downs-walk.e2e.mjs`.

#### Scenario: The legs step in a walked cut
- **WHEN** the stick walks the lamplighter through a cut
- **THEN** the legs take most of the walk's stride over the swing's stance; standing or lunging, the swing's own legs show as before. Check: `play.js` reads `strideK` only while `moves.js` sets `s.stride`, so the swing poses of `gloam-downs-run.swing.e2e.mjs` and `gloam-downs-run.test.mjs` (standing) are unchanged; the walked cut is looked at in the screenshots of `gloam-downs-walk.e2e.mjs` (`SHOTS=<dir>`).

### Requirement: The blade walk keeps the string on its target
While the soft aim's target lives within its 4.5 m range, only the part of the stick along the facing SHALL walk a cut, and the walk SHALL stop 0.25 m short of the target's edge, as the lunge does. A stick pointed away from the target SHALL stand the body. The lunge, the soft aim, the reach, the damage, the hit's timings and ranges, the roll, the parry and the camera SHALL NOT change, for keys, the mouse, a pad and touch at every layout.

#### Scenario: The string stays on its target
- **WHEN** a post stands 1.6 m ahead and Attack is held 3 s with each blade (the Bell maul tapped), with the stick straight at the post or 10°, 22.5° or 45° off the line
- **THEN** the string lands as many hits as with no stick (Lamp blade 9, Hook blade 8, Twin knives 11, Bell maul 8), and the lamplighter ends within 1.6 m of the post's centre (0.65 m measured), not walked past it. Before this fix: Lamp blade 1 hit with the stick straight, the lamplighter 8 m past the post; real Snuffers at 20° took 4 hits of 8. Check: Node test `gloam-downs-walk.test.mjs`.


#### Scenario: The string keeps its pace and its aim
- **WHEN** Attack is held with the stick forward, to the side, or not at all
- **THEN** every hit of the string starts on the same step in all three, the facing does not turn while the stick walks the cut sideways, and a lunge toward a post still stops 0.25 m short of its edge. Check: Node test `gloam-downs-walk.test.mjs`.


### Requirement: Walking with the blade stays fair
Walking during a cut SHALL NOT make a run harder for a player of skill 0.3, foes SHALL still land only fair hits, and no place SHALL be a death spike. To keep the first places from going free, foes SHALL deal ×1.15, ×2, ×1.85, ×2.25 and ×2 damage at place depth 0 to 4 (it was ×1, ×1.45, ×1.72, ×2.3 and ×2.05).

#### Scenario: The pacing bot
- **WHEN** the pacing bot plays 60 bots at skill 0.3 and at skill 0.5 from seed 1, before and after this change
- **THEN** at skill 0.3 the share of first runs that reach place 2 and place 3, the median first-win run and the share of runs won are no worse than before (measured with the final table: place 2 83% to 97%, place 3 62% to 70%, first win run 2 and 2, runs won 52% to 63%, damage taken a run 560 to 499), and at skill 0.5 at least 95% of first runs reach place 3 and the first win is still run 1 (measured: 100% to 98%, run 1 and 1, runs won 93% to 92%). Check: `WORKERS=2 node qa/lab/gloam-downs-bot.mjs 60 0.3 1` and `... 60 0.5 1`; the figures are in `design.md` "Pacing".

#### Scenario: No death spike
- **WHEN** the pacing bot plays 60 bots at skill 0.3 from seed 1, and 40 from seed 5
- **THEN** its `spike:` line has each of places 1 to 4 at 1.5 times their mean death rate or less and Barrow Crown under 2 times (measured: seed 1 0.45, 1.38, 1.26, 0.91 and 1.53; seed 5 0.43, 1.34, 1.30, 0.92 and 1.56; with the walk and the old table it was 0.36, 0.32, 1.48, 1.85 and 2.22). The damage-a-foe steps from place 2 on stay within 0.9 to 1.6, except place 1 to place 2 (0.52), as the second place's foes cost the least health a foe; that step was under 0.9 before this change too (0.57). Check: `WORKERS=2 node qa/lab/gloam-downs-bot.mjs 60 0.3 1` and `40 0.3 5`; `gloam-downs-foes.test.mjs` pins the table and the hooks it gives (23 at the first place, 40 at the second and at Barrow Crown).

#### Scenario: No endless flinch
- **WHEN** a bot mashes Attack and walks at the nearest of three Snuffers for 10 s
- **THEN** at least 2 hooks hit, and each comes from a Snuffer that is braced, that a cut found braced in the 0.25 s before the hook landed, or that was not hit in the second before. Check: Node test `gloam-downs-fair.test.mjs`, and the other fight tests (`gloam-downs-foes.test.mjs`, `gloam-downs-foes-ai.test.mjs`, `gloam-downs-fair-checks.test.mjs`, `gloam-downs-boss.test.mjs`).

### Requirement: Every item has its own icon
Every item a player can hold, pick, buy or find (blades, off-hands, abilities, panes, wicks, wares, unlocks, keys, relics, colours, tiers, traits, Ember levels, the run's things) SHALL have its own icon, one per item id, in one sprite. Each SHALL be a bold silhouette with a dark ink outline, no line under 1.2 units of its 24 unit grid, in the item's colour family, and each kind SHALL keep one shape language.

#### Scenario: No item without an icon
- **WHEN** a new item id is added to any item table
- **THEN** the Node check fails until its icon is drawn; today all 120 ids have one and no symbol is left over. Check: Node test `gloam-downs-icons.test.mjs` (it fails on the code before this change).

#### Scenario: Icons read small
- **WHEN** any icon is drawn at 20 px and at 48 px
- **THEN** it has its ink outline and a fill, its thinnest line is 1.2 grid units or more, no two icons are drawn the same, and an item with a colour is drawn in that colour's hue. Check: Node test `gloam-downs-icons.test.mjs`; the contact sheet at both sizes is looked at.

#### Scenario: The shield reads as a shield
- **WHEN** the Buckler, a trait, a pane, the pattern lamp and the ability lamp are drawn
- **THEN** the Buckler is a round shield crossed by two steel bands with a lit boss and a glancing spark, not rings round one centre; a trait's diamond is a mid plum with a light rim, so it shows on the dark cards; a pane's gift is drawn at 0.6 of the icon or more inside a thin frame; and the pattern lamp carries a pattern on its glass, so it differs from the ability lamp. Check: Node test `gloam-downs-icons.test.mjs`; the contact sheet is looked at.

### Requirement: Items show their icons wherever they show
Wherever an item shows (station cards, quick list, Gear list, beacon and shrine cards, unlocks, keys, recap patterns, the HUD's gear row, colour row and relic marks, the compare toast, pick-up toasts, Ember levels, touch buttons), its icon SHALL show beside or above its name, 20 px or more, inside its row and over none of its words. Rows with buttons SHALL stay 44 px or more, and keys and a pad SHALL still move through them, at the six layouts and with reduced motion.

#### Scenario: The quick list
- **WHEN** the hall's quick list opens at any of the six layouts
- **THEN** each blade, off-hand, ability, key, ware, unlock and pattern row shows its own icon at 20 px or more inside its row, over none of its words, and each row with a button is 44 px or more with its button. Check: e2e `gloam-downs-icons.e2e.mjs`.

#### Scenario: In a run
- **WHEN** a run holds the Hook blade, the Buckler, Lantern bomb and Flare, and the pause card's Gear list opens, then a beacon offers two wicks
- **THEN** the HUD's gear row and (on touch) the Off-hand and ability buttons draw those four items' icons, the Gear list rows show them at 20 px or more clear of their words, and each wick card shows its wick's icon in its glass, at every layout and with reduced motion at 360x640, with no page error. Check: e2e `gloam-downs-icons.e2e.mjs`; screenshots `quick-`, `gear-`, `wicks-` and `hud-<size>.png` with `SHOTS=<dir>`.

#### Scenario: Small icons still read
- **WHEN** a run holds two panes, a traited blade and a traited ability, a Sling lies under the lamplighter with the Buckler held, and a beacon shows the colour row
- **THEN** the HUD's pane tiles draw their pane's icon at 20 px or more inside the tile; the Gear list's trait and tier icons are 20 px or more; the compare toast's colour corner marks are 9 px or less and its icons 18 px or more; and each colour in the colour row keeps its icon, word and count on one line inside its pill, at every layout. Check: e2e `gloam-downs-icons.e2e.mjs`.

#### Scenario: A pick-up names its item by its icon
- **WHEN** a run's toast says an ability, an off-hand, a blade, a key or a relic was taken, or a cache gave glim, a spark or a flask
- **THEN** the toast starts with that item's or thing's icon; a wick that shares its name with an unlock (Ember tongue, Glim heart, Last ember) shows the wick. Check: Node test `gloam-downs-icons.test.mjs`.

#### Scenario: The touch buttons keep working
- **WHEN** a touch run holds an off-hand and two abilities
- **THEN** the Off-hand and ability buttons show those items' icons from the same sprite in their colours, and stay 44 px or more. Check: e2e `gloam-downs-icons.e2e.mjs` and `gloam-downs-touch.e2e.mjs`.

### Requirement: The off-hand and abilities say how to use them
Next to an off-hand's or an ability's icon, the page SHALL show the key or button for the input in use (keys V, F, G; a pad RB, LB, LT; touch the button's word, such as PARRY) and a line of at most 60 characters on what it does. On touch the line SHALL say the word is a button. The compare toast SHALL name the key or button to swap. The help lines SHALL name the off-hand's key, and the touch line SHALL find its button by icon and word.

#### Scenario: How do I use the shield
- **WHEN** a player with keys opens the Gear list or the off-hand stand with the Buckler
- **THEN** the Buckler's row reads "V tap as a blow comes: staggers the foe; late, still blocks"; with a pad its key is RB, on touch "PARRY button: tap as a blow comes..."; Lantern bomb in slot 1 reads F (LB, BOMB) and in slot 2 G (LT); standing on a found Sling, the compare toast says "Hold V to swap" (RB, PARRY). Check: Node test `gloam-downs-icons.test.mjs`; e2e `gloam-downs-icons.e2e.mjs` checks V and PARRY in the quick list and the Gear list, and the compare toast's words.
