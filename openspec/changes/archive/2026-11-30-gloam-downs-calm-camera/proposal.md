# Gloam Downs: a calm camera

## Why
The player said: "The camera locking is still very annoying." They named three kinds of trouble: the mouse pointer lock, a camera that will not turn freely (on a phone or a pad, or one that turns back behind the hero by itself), and a camera that gets stuck on walls, jumps or shakes.

Three readers measured the game (the plan in the session's `camera/plan.md`). They found 13 faults. The worst: a move held a little off straight ahead made the view circle for as long as it was held; a thumb held still on the look band let the boss camera turn the view back under it; the boss camera plunged 5 to 9 m through Barrow Crown's west slope in one step; the page hid the cursor without a click on the view; and the Lamp-room took the mouse, so the next click on a station attacked instead of opening it.

## The player's decisions (2026-11-29)
- C1: Mouse lock is off by default on desktop. The cursor shows, and the right drag (or a left drag on the view) looks. A "Mouse lock" switch of 44 px or more on the pause card turns pointer lock on, saved in this browser. When it is on, the lock is taken only by a real left click on the view, never without a click and never by the right button.
- C2: The Lamp-room always keeps the mouse free, so station clicks always work.
- C3: The pad's right stick has a radial dead zone of 0.15, rescaled, with a squared response.
- C4: The boss and combat waits stay as the code has them (0.6 s and 2 s). A finger held on the look band counts as looking. The spec now matches the code.
- C5: With reduced motion the hall never turns the yaw by itself.
- C6: On a narrow screen a swipe across the look band turns about 120°.
- C7: On an upright phone the move stick starts only low on the left (below 0.45 of the height); higher up, the left looks.

## What changes
1. The swing behind a running lamplighter aims behind the move held, so a hold a little off ahead never circles the view.
2. A finger on the look band counts as looking while it is down, moving or not.
3. The boss camera holds its distance while something is between, raises its pitch at once, comes in at no more than 15 m/s (0.55 m a step to get the eye out of the scenery), looks 0.45 s ahead along a turn, and keeps the eye out of the hill while it eases in and out.
4. The page never asks for the lock by itself: not after a refusal, not on Enter or a pad's press, not when the boss files finish loading. Only a real mouse click does.
5. The Lamp-room never takes the mouse.
6. The right button never asks for the lock. Mouse lock is a switch, off by default, with a hint that says how to look.
7. The hall's view turns by itself at no more than 2.5 rad/s, reads the walls 0.3 s ahead, and never turns by itself with reduced motion.
8. Out past the hall's open front the view is free, so it does not snap at the front's corners.
9. The hall keeps the player's pitch inside its limits and eases a drag over 0.06 s, so a drag back down from the top answers at once.
10. The pad's right stick: radial dead zone 0.15, rescaled and squared.
11. On an upright phone the stick takes a first touch on the left only below 0.45 of the height.
12. The follow camera never comes in more than 0.6 m in one step with no turn while the figure is in sight.
13. Stacked heavy kicks are squeezed smoothly to the cap, so they shake and do not jitter.
Also: a swipe across the look band turns about 120° on a narrow screen (C6).

The walk-while-attacking and the item icons of `gloam-downs-walk-icons` stay as they are. Nothing here makes the run harder for a skill 0.3 player: no foe, damage or timing changes.

## Impact
- `public/lab/gloam-downs/play.js` (the swing, the look input, the one-step pull-in), `cameras.js` (the boss camera's distance, the hall camera), `input.js` (the lock, the drags, the finger on the look band, the pad's right stick, the stick's zone), `touch.js` (`stickTakes`, `touchYaw`), `main.js` (Mouse lock, `retake`, the hint, the lines), `feel.js` (the kick), `index.html` (the switch, the hint's width, the help lines).
- Tests: `qa/lab/gloam-downs-camera-calm.test.mjs` and `qa/lab/gloam-downs-camera-calm.e2e.mjs` (new); new checks in `gloam-downs-hub-rules.test.mjs`, `gloam-downs-feel.test.mjs`, `gloam-downs-touch.test.mjs`; updated pins in `gloam-downs-mouse.test.mjs`, `gloam-downs-camera.test.mjs`, `gloam-downs-mouse.e2e.mjs` and `gloam-downs-clicks.e2e.mjs` (which now turn Mouse lock on to test the lock).
- Specs: this change's delta for the canonical `gloam-downs-run`. The mouse, look and calm-camera requirements live in the active `add-gloam-downs` change (`gloam-downs`, and the run's mouse and touch requirements), so they are edited in place there.
