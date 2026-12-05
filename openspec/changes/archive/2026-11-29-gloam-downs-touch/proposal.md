# Gloam Downs: two thumbs on a phone

## Why
On a phone the player asked: "Make it possible to touch and hold twice on mobile so that we can move and tap the buttons at the same time. The buttons are a bit small. Can we make it a little bit more intuitive there? Make the graphics better in the button department/UI department."

The diagnosis found that each finger already keeps its own pointer in Chromium, so two thumbs work there. What breaks on a phone is the layout and the feedback:

- The buttons are small (Heal and Off 48 px, the abilities 56, Attack 76 under 661 px tall) with 8 px gaps. A near miss lands on the view: on the right it turns the camera, on the left it starts the stick. So a second press seems to do nothing.
- On an upright phone the Off-hand button sits past the half-way line, so a miss next to it walks the lamplighter.
- In the Lamp-room the Use prompt sits where the left thumb rests.
- Two fingers on one button: lifting one let the button go while the other was still on it.
- A finger still on the glass after the page lost focus did nothing until it was lifted and put down again.
- The stick is invisible until touched, the buttons are flat discs with small capital words and no icons, and a press shows only a darker fill.

## What changes
- **One finger, one job.** A finger that lands on a button, or within 14 px of its drawn edge, holds that button until it lifts and never moves the stick or the view. A finger that lands elsewhere holds the stick (left half) or looks (the rest) and never presses a button. A button stays held while any finger holds it. A finger still down after focus comes back takes the stick or the look again when it moves.
- **A thumb arc.** Attack is the big button in the bottom-right corner (80 to 92 px). The others (60 to 68 px) sit on rings around it, Roll to its left and Jump above it first, then Heal, the abilities and the off-hand, 10 to 12 px apart, sized for each window (`touch.js`). On an upright phone every button stays right of the half-way line.
- **A stick that shows where to go.** The stick rests at the bottom left as a faint ring marked MOVE. A thumb anywhere on the left half brings it under the thumb, as before. On a tablet it rests over the gear row.
- **The Use prompt moves** where neither thumb rests: above the buttons on an upright phone, between the stick and the buttons otherwise.
- **Buttons that say what they do.** Each has its own icon (blade, roll, arrow, flask, each ability's and each off-hand's own) over a short word, the ability's cooldown sweep and seconds, the flasks left as a pip, and a press that lights the rim and presses the disc in (no scale under reduced motion).
- **The game's look.** Dark iron discs with a warm rim, an inner ring and a soft top light, inline SVG icons, the same surface on the Look, Pause, Map and List pills. No generated images.
- **A first-run hint**, two or three short lines by the stick, until the player has moved and pressed Attack (Jump in the explorer); then saved.

Keys, the mouse and pads work as before. Play, the camera code and the difficulty do not change.

## Impact
- `public/lab/gloam-downs/touch.js` (new), `input.js`, `main.js`, `index.html`, `gear.css`, `hud-gear.js`.
- Tests: `qa/lab/gloam-downs-touch.test.mjs` (new), `qa/lab/gloam-downs-touch.e2e.mjs` (new); `qa/lab/gloam-downs.e2e.mjs` (the stick now rests in view).
