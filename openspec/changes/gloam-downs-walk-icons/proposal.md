# Gloam Downs: walk with the blade, and item icons

## Why
The player asked: "make walking faster while holding attack And add icons for all the items because right now it's just text and not really understandable." Earlier they asked "How do I use the shield?" (the Buckler off-hand), which shows that the item names alone do not explain themselves.

## Walking with the blade

### What is wrong
No code slows the walk while Attack is held. A held Attack keeps a cut going all the time, and during a cut the body moves only by the wind-up's lunge. After the lunge it stops dead for the active time and the recovery, and the stick does nothing until the cut ends. With the stick full forward the lamplighter covers 6.4 m/s free and only 1.6 to 2.0 m/s with Attack held.

### What changes
- After the wind-up's lunge, through the active time and the recovery, the stick or keys walk the lamplighter on at the cut's stride: 90% of the free walk for a cut, 80% for the finisher, and 85% of that with the Bell maul.
- The facing holds while it walks, so the cut still points where it was aimed. The soft aim, the lunge, the reach, the damage, the timings, the hit ranges, the roll, the parry and the camera do not change.
- With no stick held, a cut still stops dead after its lunge, as before.
- A cut begun in the air or as the feet leave a drop steers with the stick at the same share, instead of losing all speed.
- While the stick walks a cut, the legs step with the walk instead of sliding in the swing's stance.
- While the aimed foe is in range, only the part of the stick toward it walks, and the walk stops 0.25 m short of it, so a stick a little off the line does not carry the lamplighter past the foe.
- The foes' damage by place is retuned, `[1.15, 2, 1.85, 2.25, 2]` (was `[1, 1.45, 1.72, 2.3, 2.05]`), so the walk does not leave the first places free and the deaths piled up later. At skill 0.3 the run is still easier than before this change.

### Impact
- `public/lab/gloam-downs/moves.js` (`stride`, the `stride` of each hit), `gear.js` (each blade's `stride`), `play.js` (the legs in a walked cut; no camera code), `run.js` (`PACE.dmgAt`).
- Tests: `qa/lab/gloam-downs-walk.test.mjs` (new), `qa/lab/gloam-downs-walk.e2e.mjs` (new), `qa/lab/gloam-downs-fair.test.mjs` (the no-endless-flinch check counts a hook as braced when a cut found that Snuffer braced in the 0.25 s before), `qa/lab/gloam-downs-foes.test.mjs` (the new table), and the `gloam-downs-fair-fight` change's numbers.

## Icons

### What is wrong
Most items are only words. The touch buttons drew the off-hands' and the abilities' icons, but every card, list and HUD tile used one of five shared category glyphs, so the Hook blade looked like the Twin knives and every pane looked the same. Blades, panes, wicks, wares, unlocks, keys, relics, sparks, traits and Ember levels had no icon at all. Nothing said which key raises the Buckler, and the pad help line said RB faces the foe, when in a run RB is the off-hand.

### What changes
- Every item gets its own icon: 120 symbols in one sprite (`icons.js`), drawn in the touch buttons' ink-and-lamp look. Each kind has a shape a player can learn: blades by their silhouette, off-hands by what they are, abilities by their effect; a pane is a lead-framed glass, a wick has a candle in its corner, a ware an up mark, an unlock an open lock, a key is a key, a relic a brass medallion, a trait a dark rune diamond.
- The icon shows beside the name everywhere an item shows: the hall's station cards and quick list, the pause card's Gear list, the beacon's wick, spark and ability cards, the shrine's wares, patterns and panes, the recap and win card (its patterns), the HUD gear row and colour row, the relic marks, the compare toast over a ground item, the pick-up toasts, the Ember levels and the touch buttons.
- The off-hand and the abilities say how to use them beside the icon, with the key or button of the input in use: "V: tap as a blow comes: staggers the foe; late, still blocks" with keys, RB with a pad, "PARRY button: ..." on touch. The compare toast names the key to swap. The HUD's off-hand tile shows its key, the help lines name the off-hand, and the pad line says RB off-hand, R3 face the foe.

### Impact
- New `public/lab/gloam-downs/icons.js`. Changed: `hud-gear.js` (marks, tiles, Gear list, use lines), `cards.js` (lamp cards, colour row), `screens.js` (ware, unlock and key marks; the recap's patterns), `main.js` (sprite, toasts, relic marks, Ember levels, recap, station rows, help lines, touch buttons), `gear.css`, `index.html` (the old item line icons go; the controls keep theirs).
- Tests: `qa/lab/gloam-downs-icons.test.mjs` (new), `qa/lab/gloam-downs-icons.e2e.mjs` (new).
