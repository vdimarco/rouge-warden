# Descent drafts A to E (user direction A7)

Five drafts of the first descent: from the hair down to the 100 nm carrier. Watch them and pick one, or parts of two. Nothing here is wired into the game.

- Videos: `dive_A.mp4` to `dive_E.mp4`. Each is 1440x810 (the 480x270 frame at 3x, nearest neighbour), 30 fps, H.264, silent.
- Contact sheets: `contact_A.png` to `contact_E.png`. Each has 8 frames with the phase and the scale under each one.
- Code: `public/hairline/engine/descent/drafts.js` (the drafts), `public/hairline/drafts/dive.html?v=A` (the page, `&t=4.5` shows one frame), `qa/hairline/dive.drafts.mjs` (the capture).
- Run it with the site served: `SITE_URL=http://127.0.0.1:8765 CHROME=/opt/pw-browsers/chromium NODE_PATH=qa/browser/node_modules node qa/hairline/dive.drafts.mjs` (`ONLY=A,C`, `SHEETS=1` for sheets only).

## What all five share

- The camera is a real pinhole camera that looks straight down on a world drawn in real nanometres. Things higher up (the wire loops, the hair, the mold) grow faster than the floor and slide out of the frame first. This is true parallax, not painted layers.
- Real structures in real order: the package on its board (E only), the opened mold window, the substrate with gold bond fingers, the die edge with its seal ring, the pad row, the gold bond wires and balls, a 70 um hair resting on the balls, the passivation window, the bond pad with its grains, the port (a stepped FIB cut), top metal, upper wires, vias and lower wires, then the M3 wire field.
- The port is a stepped pit. Each step lays one level open (licence L9: the dielectric is etched away). The camera goes down through the steps, so each level's rim grows and passes the camera.
- The scale rail on the right is a log scale from 30 mm to 1 um. It shows the screen width at the carrier's plane. Each power of ten turns cyan as the camera passes it. The big number at the top counts the screen width live, and the line under it gives 1 px in real units.
- A caption at the lower left names the layer being passed ("LAYER 3 OF 9: A HUMAN HAIR, 70 um ACROSS").
- When the carrier is smaller than about 4 px on the screen, it is drawn as one bright pixel with a "YOU" label and its real size.
- On arrival: the light comes up, a name card types on ("TIER B: THE WIRE FIELD / M3 COPPER, 30 nm PITCH / YOU: 100 nm 1 PX = 5 nm"), then the comparison card ("700 TIMES SMALLER THAN A HAIR").
- The buildup in A, B, C and E starts close on the carrier (tier A, 100 nm per px, carrier 20 px), so the crouch and the port can be seen. The carrier then shrinks to a pixel and the camera pulls back to the wide shot. Only then does the dive start. The pull back is what makes the dive "hair to carrier" in one shot: a 2.0 um carrier is less than 1 px at the hair framing.

## Scale on screen

| Draft | Top of the dive (screen width) | End (screen width) | Zoom in one shot |
|---|---|---|---|
| A, B, D | 1.69 mm (3.5 um per px, the hair is 20 px wide) | 2.4 um (5 nm per px, the carrier is 20 px) | 700x |
| C | 2.89 mm (6 um per px, the whole mold window in view) | 2.4 um | 1,200x |
| E | 21.6 mm (45 um per px, the whole package) | 16.8 um (35 nm per px) | 1,290x |
| Current descent | lead-in 192 um and hop | 2.4 um | 80x |

## A: Slow wonder (12.8 s)

- Buildup 3.0 s. 0 to 1.35 s: the port ring spins up (12 teeth, the rate rises with time cubed). 0.15 to 2.4 s: the room dims toward the port, whose light stays. 0.5 to 1.3 s: the carrier is pulled toward the ring and crouches. 1.15 to 1.75 s: it shrinks from 2.0 um to 100 nm and steps into the port. 1.45 to 3.0 s: the camera pulls back, eased, from 48 um to 1.69 mm.
- Beat 0.4 s. The wide shot holds and the carrier pixel blinks.
- Dive 6.0 s. Speed rises gently (exp(1.1 u)), then brakes from 78% of the dive (falls as (1 - x)^2.2). The camera drifts in a slow sideways loop of 7% of the field, which fades out. So the wires, the hair and each step of the port slide past at their own rates.
- Arrival 3.4 s. The light comes up over 1.3 s. The camera breathes out by 3.5% and back. Name card at 0.7 s, comparison at 1.9 s.
- Different: the longest dive and the softest stop. The parallax drift makes the layers linger.

## B: Plunge (7.8 s)

- Buildup 1.5 s. The ring spins up and the screen shakes on every 0.25 s beat, a little more each time, up to 4 px. The shrink is a snap (0.86 to 1.0 s). The pull back is fast (0.95 to 1.5 s).
- Beat 0.35 s. A hard freeze: no shake, no motion.
- Dive 3.5 s. A steep exponential (exp(3.4 u)) with no brake until 97.5%. Speed streaks run out from the centre and grow with the speed.
- Arrival 2.4 s. A slam stop: the stop takes about 3 frames, a 4 px shake decays over 0.35 s, and a cyan shock ring runs out from the carrier. The name card comes at 0.45 s.
- Different: half the length, almost all of the zoom in the last two seconds, a hard stop.

## C: Through the rings (12.3 s)

- Buildup 2.6 s (as in A, shorter). The pull back goes further out, to 2.89 mm, so the whole mold window is in the frame.
- Beat 0.3 s. Dive 6.6 s at a near-even rate (exp(0.35 u), brake from 86%). Arrival 2.8 s.
- Seven openings, each with a lit cyan rim while it is on the screen. The caption counts them ("RING 3 OF 7: PORT BORE, 12 um ACROSS"): (1) the mold window, 1.2 mm; (2) the passivation window over the pad, 52 um; (3) the port bore, 12 um; (4) the top metal opening, 8 um; (5) the upper wire opening, 5.2 um; (6) the via level opening, 3.4 um; (7) the wire gap, the 240 nm channel between two buses where the carrier lands. From ring 2 on, each starts as a speck at the centre.
- Different: the even pace and the lit rims make each step a clear event to count.
- Not as asked: the brief named a cuticle scale edge as the first ring. Seen from above, a hair lying on the die is not an opening on the camera's path, so the hair flies past beside ring 2 instead.

## D: Hero to a pixel (12.4 s)

- Shrink 2.5 s. The camera holds still at 100 nm per px. The carrier shrinks from 20 px (2.0 um) to 1 px (100 nm) while the ring spins up and the room dims. The "YOU" label gives the live size (for example "YOU 144 nm"). 100 nm at 100 nm per px is exactly one pixel, so the end of the shrink is a true single pixel.
- Beat 0.6 s on the pixel, which then steps to the centre of the port.
- Whip out 1.0 s (eased, 48 um to 1.69 mm), so the pixel is seen lost in the human-scale world. A second beat of 0.3 s.
- Dive 5.4 s (exp(1.6 u), brake from 84%). The label stays on the pixel until it is big enough to see. Arrival 2.6 s.
- Different: the shrink is the main event, with the camera still. The brief asked for "the camera dives after the pixel" straight after the beat. Without the whip out, that dive would only be 20x (100 to 5 nm per px). I added the whip out so the dive is 700x like the others. If you want D without it, say so.

## E: Bigger hops (12.2 s)

- Sizes used: carrier A = 70 um (the width of the hair), carrier B = 700 nm. The hop is 100x (it is 20x now). For the next hop, carrier C would be 7 nm (100x again). The tier D stub (1.6 nm) would be only 4.4x below C, so it would be dropped or kept as a look ahead only.
- Pixel scales that keep the carrier 20 px wide: tier A 3,500 nm per px (screen 1.68 mm), tier B 35 nm per px (screen 16.8 um), tier C 0.35 nm per px.
- Staging: as in A. The buildup is at tier A's own scale: the 70 um carrier stands beside the pad row, as wide as the hair. It shrinks to 700 nm (a pixel), the camera pulls back to the whole package on its board (21.6 mm), and then it dives 1,290x. It lands on M6 (the upper wires, 200 nm wide at 400 nm pitch) at 35 nm per px. The card says "100 TIMES SMALLER THAN A HAIR".
- What science claim changes:
  - Tier A would no longer be a FIB-printed 2 um machine. FIB deposition makes parts tens of nm to a few um across (SCALE.md section 1). A 70 um machine is MEMS-sized, so the carrier print story (licence L10) needs a new source for tier A.
  - Tier B (700 nm) is still in FIB range.
  - Tier B's world moves up the stack. At 35 nm per px the 30 nm pitch of M1 to M3 is below one pixel, so the plan view would show upper wires (hundreds of nm), not standard cells and M1.
  - Tier C at 7 nm is below the 10 nm molecular motor class that licence L10 leans on.
  - The facts "2,300 wire pitches across a hair" and "129,000 silicon cells across a hair" do not change. The plan rooms would need new content at the new scale.
- Another choice the user could make: A = 70 um and B = 100 nm (a 700x hop, with B's world unchanged). Then B to C stays 10x.

## Sizes

Sourced in `SCALE.md`: hair 70 um, gold wire 25 um, ball 40 to 50 um (45 drawn), carriers 2.0 um and 100 nm, minimum metal pitch 30 nm, die about 10 mm.

Drawn values with no source (pictures only, do not put them in the codex):
- mold window 1.2 x 0.8 mm; package body 12 mm; mold top 350 um above the die; substrate 120 um below it; board 900 um below it
- pads 60 um at 80 um pitch; passivation window 52 um and 1 um thick; pad top 6 um above M3; copper grains 1.5 um; cuticle rows 3.5 um (round 5 value)
- step heights above M3: top metal 4 um, upper wires 1.8 um, lower wires 0.6 um
- pitches: top metal 1 um wide at 2 um, upper wires 200 nm at 400 nm, lower wires 50 nm at 100 nm, vias the width of their wire
- port bore 12 um across, narrowing to 3.4 um; wire loop 160 um high; the hair rests on the ball tops

## Sources for the technique

- One log zoom on one centre with a live size counter: "Powers of Ten" (Charles and Ray Eames, 1977), as in the round 4 lead-in.
- The pinhole camera (size = focal length / distance) is the standard perspective model. Nothing here comes from a talk.
- The speed streaks follow the usual comic and anime speed-line convention. No single source was adapted.
- The stepped port follows FIB "staircase" cross-section milling, which is real FA practice. It is drawn round, to match the game's port, where real cuts are rectangular.

## Known limits

- Rotations snap to 15 degrees in the renderer, so a few small teeth and streaks step as they turn.
- E's landing field (M6) is busy: horizontal stripes over the whole screen.
- No sound. The beats and the slam are timed for it, but nothing plays.
- Checked in Chromium with software WebGL (SwiftShader) only. Not checked on a GPU, a phone or with reduced motion.

## B2: the user's pick, refined (in the game)

The user picked B and said "go" on these changes. `dive_B2.mp4`, `contact_B2.png`.

- Buildup 2.0 s (B: 1.5). The shrink is 1.15 to 1.33 s, the pull back 1.27 to 2.0 s.
- Beat 0.35 s, the same hard freeze.
- Dive 4.5 s (B: 3.5) on the same steep curve, exp(3.4 u), no brake until 97.5%.
- Arrival 3.1 s: the slam and the shock ring, then about 1.5 s of quiet with the light, the name card (0.55 s) and "700 TIMES SMALLER THAN A HAIR" (1.45 s). A cursor blinks after the last line, so the picture is not frozen.
- The shake (buildup and slam) is smooth value noise, not a new random number each frame (CHEATSHEET.md, screen shake).
- Total 9.95 s, 597 ticks.
- Sound (audio/engine.js `dive`): the music is ducked. A sawtooth rises D1 to D3 with its filter opening in the buildup. The freeze is silent. A noise rush follows the dive speed in loudness and pitch. The slam is a hit (`dive_slam`) and the name card brings one chord (`dive_chord`, open fifths on D with the ninth).

BR is the 3 s cut that plays when the same port is used again: buildup 0.5 s, beat 0.12 s, dive 1.9 s, arrival 0.5 s, no comparison card. `dive_BR.mp4`. Both can be skipped after 0.5 s.
