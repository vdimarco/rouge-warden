# Design: a calm camera

## Sources
No rendering technique changes here, so the "name the source" rule for art does not apply. For the input and camera ideas:
- The pad's right stick (fix 10): a radial dead zone with the rest rescaled to 0..1, then a squared curve. From memory of Josh Sutphin, "Doing Thumbstick Dead Zones Right" (2013). Not fetched.
- The boss camera's hold before it comes in (fix 3) and the follow camera's limit with no turn (fix 12): adapted from the "minimum occlusion time" of Unity Cinemachine's Deoccluder, which `play.js` already follows (from memory, not fetched).
- The kick (fix 13): the size still grows with trauma squared, as before (Squirrel Eiserloh, "Juicing Your Cameras With Math", GDC 2016, from memory). The smooth squeeze with `tanh` before the noise is our own; no source fit.
- The hall's turn limit (fix 7), the stick's zone on an upright phone (fix 11) and the look speed on a narrow screen (C6): no source fit. They come from the readers' measurements and the player's decisions.

## Decisions

### Mouse lock off by default (C1, fixes 4 and 6)
`add-gloam-downs/design.md` chose the pointer lock after play on the preview ("the usual convention of third-person browser games"), with a refusal that asks again by itself and clicks that do nothing else. The player now finds the lock annoying, so:
- The cursor shows by default. The right drag looks, and so does a left drag past 4 px (a click's own jitter does not turn the view). Every click still acts.
- A "Mouse lock" switch on the pause card turns the lock on. It is saved in `localStorage` (`gloam-downs-mouse-lock`, inside try/catch). It shows only where there is a mouse and the Pointer Lock API (`input.lockApi`), never on a touch-only screen.
- With it on, only a real left click on the view asks (`mouseAsk` takes button 0 only). A button that goes back to play takes the lock only when a real mouse click pressed it: `main.js` keeps the click being handled (`clicking`) and `retake()` reads it (`pointerType` 'mouse', or a click with `detail > 0` and no touch). Enter or Space on a button, a pad's A, Escape and the boss files that finish loading never take it.
- The self-retry after a first refusal is gone (it hid the cursor 1.52 s after a refusal with no new input). A refusal waits for the next click on the view. This reverses "after a first refusal the page asks again by itself".
- Why a switch and not removal: some players like the lock for long turns; it costs one button.

### The Lamp-room keeps the mouse free (C2, fix 5)
`input.js` `canLock()` is false in the hall (`hub()`), so no click there asks, and `retake()` does nothing there. Close and Done leave the cursor, and the next click on a station opens it. The hall's hint gives the right drag. This also removes the double Escape the lock caused there.

### A finger on the look band counts as looking (C4, fix 2)
`input.js` sets `input.looking` while a look finger is down; `clear()` (blur) and a lifted or cancelled finger end it. `play.js` `follow()` counts it as look input, so `idle` stays 0 and the swing, the combat turn and the boss turn all wait for the lift. The waits stay as the code has them: 2 s for the swing and the combat camera, 0.6 s for the boss camera. The old spec line "the combat and boss cameras turn only after 2 s" now says 0.6 s for the boss.

### The swing aims behind the move (fix 1)
The swing aimed at `s.yaw + π`. With a move held at angle a off ahead, the lamplighter runs at view + a, so the view chased it and the move turned with the view: 13°/s for as long as it was held. The swing now aims at `s.yaw + π + a`, the yaw from which that same hold runs the way the figure runs now. A straight run is unchanged; so is a run with no move held (it coasts). It is the same idea as `makeMoveLock`, without a latch.

### The boss camera's distance (fix 3)
Before: when the eye at the next eased distance was inside the hill, a loop pulled it in to the first open point, 5 to 9 m in one step. Now, in order:
- When something comes between, the raise is solved on that step too, not only on every 4th.
- With the eye clear, it holds its distance for up to 0.3 s while the raise works, then comes in at no more than 15 m/s (BOSS.pull), only to clear points; after 1 s hidden it may go through to the next clear point.
- With the eye inside the scenery, the pitch rises at once by the least that clears it; failing that the eye comes in by up to 0.55 m a step.
- A turn that will swing the eye into a hill in the next 0.45 s brings it in now, at no more than 15 m/s, only to clear points.
- Going back out, it stops short of a thin thing (the room looks past posts), and steps over it to the first clear point within 0.55 m rather than stay behind it.
- While it eases in and out of the follow view, the mixed pitch rises over a hill that neither view is in.
Measured on Barrow Crown at six layouts, 72 starts each with a mouse turn: no step over 0.55 m (was 49 to 70 jumps, up to 9.25 m), and the eye never in the hill (was 7 to 18 steps).

### The hall camera (fixes 7, 8, 9; C5)
- The yaw the walls push turns at no more than 2.5 rad/s (`HALLCAM.turn`), read for where the aim will be 0.3 s on (`HALLCAM.ahead`). The part that stops the player's own turn into a wall or past ±63° still goes at once.
- With reduced motion the walls never turn the yaw. The 4.4 m wall cannot be seen over from the follow pitch (the review found the eye outside the east wall and a screen of wall), so where a side or the back wall would come between, the eye rises as a cut until it looks down over the wall (`HALLCAM.steep`, 1.45 rad), and only then comes in (`HALLCAM.closest`, 2 m). The test is the line of sight both to the aim and to the lamplighter's chest, read with the follow camera's own `reach` on the walk map. Coming in first to stay inside the room was tried and dropped: at the wall the eye had to come within 1.2 m and the figure left the frame. No source fit; this is the top-down fallback that cut-away rooms in Hades and Children of Morta already imply.
- `hallRoom` treats an aim already past the open front as free, so the yaw no longer snaps at the front's corners.
- The player's pitch is clamped to the hall's limits (written back), and a drag is eased over 0.06 s (`HALLCAM.look`) instead of 0.22 s.

### The follow camera's one-step pull-in (fix 12)
With no turn and the figure hidden for no more than GRACE (0.15 s), for at most GRACE in a row (`c.calmT`), where the eye's way in meets a wall, the eye now comes in by no more than 0.55 m (SQUEEZE·dt) and rises by no more than RISE·dt to the nearest clear point. A figure hidden for longer still goes through to the first clear point (the existing rule "the figure is never left hidden"), and so does an eye that is itself inside the scenery.

### The free mouse after review
- A free mouse's look drag held (the right button, or the left once past 4 px) counts as looking, as a finger does (`input.js` `input.looking`). With Mouse lock off by default, the boss camera otherwise turned a held drag back after 0.6 s (46 to 52°).
- Once a left drag is past 4 px, the held left button stops attacking (`held[drag.act] = false`): the press attacks once, and a slow look no longer strikes 5 times. Holding the attack back until the release was not taken: it would delay every click's attack.
- On a screen 520 px wide or less, the pause card's second row goes two by two when the Mouse lock switch shows (at 320x640 "Shake on" ran into it, and "Back to the start" took three lines at 390x844).
- The switch's label is set at load from the saved setting, not only when the pause card opens.

### The pad's right stick (C3, fix 10)
`input.js` `lookStick(x, y)`: below r = 0.15 nothing; above, ((r − 0.15)/0.85)² along the stick's own direction. Full tilt is still 2.6 rad/s. A quarter tilt is gentle (0.014 of full), half 0.17. The left stick is unchanged (`moves.js` reads its size).

### Touch (C6, C7, fix 11)
- `touch.js` `stickTakes(x, y, w, h)`: on an upright phone the stick takes a first touch on the left half only below 0.45 of the height. Above, it looks. Landscape and wide windows keep the whole left half.
- `touch.js` `touchYaw(w)`: at least 0.009 rad/px, and enough that a swipe across half the width turns 120°. Half the width is the look band (the right half), as the plan's question C6 put it ("one swipe across the right half turns about 120 deg", from 66 to 84°). A brief that said "per full-width swipe" would make the turn slower than before (60° per half), against the reason for the change, so the half width stands. On an upright phone the look area also spans the upper left, so a swipe across the whole width there turns about 240°. 320 px: 0.0131, 390 px: 0.0107; 844 px and wider stay at 0.009.

### The kick (fix 13)
The size is `(0.15/√2)·tanh(trauma²·2.4 / (0.15/√2))` on each axis, with no rescale after. One hit shakes about as before (the finisher's median peak 3.5 cm); stacked kicks stay under 0.15 m and move no more than 4.4 cm a frame (was 0.18 m).

## Risks
- Players used to the lock must turn it on once. The hint says where.
- A thumb that starts a walk high on the left now looks. The stick's resting ring is low, where the thumb rests.
- The boss camera may stay a moment longer with the figure hidden behind a stone (up to 0.3 s) before it comes in.

## Pacing
No foe, damage, health or timing changes, so the run is not harder at skill 0.3. `qa/lab/gloam-downs-boss.sim.mjs` was run (see tasks).
