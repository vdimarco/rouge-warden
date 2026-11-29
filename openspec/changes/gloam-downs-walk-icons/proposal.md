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

### Impact
- `public/lab/gloam-downs/moves.js` (`stride`, the `stride` of each hit), `gear.js` (each blade's `stride`), `play.js` (the legs in a walked cut; no camera code).
- Tests: `qa/lab/gloam-downs-walk.test.mjs` (new), `qa/lab/gloam-downs-walk.e2e.mjs` (new), `qa/lab/gloam-downs-fair.test.mjs` (the no-endless-flinch check counts a hook from a Snuffer whose last cut found it braced as braced).

## Icons
(Added by the icons part of this change.)
