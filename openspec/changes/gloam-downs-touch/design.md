# Design: two thumbs on a phone

## Sources
Network access to outside documentation was blocked in this session (developer.mozilla.org and m3.material.io did not resolve; the Apple Human Interface Guidelines page on game controls came back with no body text). Every source below is written from memory, not fetched.

- **Touch target size.** Apple Human Interface Guidelines: 44 by 44 pt at least for any control. Material Design: 48 by 48 dp. Written from memory. We use them as a floor and go well past it for buttons pressed mid-fight (60 px, Attack 80 px), because a fight press is fast and the eyes are on the play.
- **Thumb arc layout.** The layout used by many phone action games and MOBAs (for example Wild Rift and Honor of Kings): the basic attack is the largest button in the bottom-right corner, and the skills sit on a quarter arc around it, nearest first. Written from memory. We adapted the idea, not any art: a solver places our seven buttons on rings around Attack and cuts each ring where it would cross the stick's half or reach the tools.
- **Floating stick with a resting base.** The common on-screen stick of phone games: the stick appears under the thumb, and a faint base shows where to put it. Written from memory. We kept the floating stick the page already had and added the resting ring.
- **Several pointers at once.** MDN's Pointer Events guide "Multi-touch interaction": track each pointer by `pointerId`, and end its part on `pointerup` and `pointercancel`. Written from memory. We keep a map of pointer id to button and a set of fingers per button.
- **Button art.** No outside art. The look comes from the game itself: the gear row's tiles (`gear.css`), the lamp and ember palette of `index.html`, and the ink-and-lamp night of the places. The icons are drawn for this change on a 24 px grid in 2 px round strokes, the usual grid of open icon sets such as Lucide (written from memory; no paths copied). Nothing comes from Dead Cells or Hades.

## Decision 1: fix the routing, not just the size
Bigger buttons alone still leave a miss to the camera. The root cause is that a touch just off a button belonged to the view. Now the view's own pointerdown asks `pickButton` first: the shown button whose drawn edge is nearest, within 14 px (`SLOP`), takes the finger. The view keeps the pointer capture and its lift lets the button go. A touch left of the middle never counts past a drawn edge, so the stick's half stays the stick's.

A button is held while any finger holds it (`holds[name]`, a set of pointer ids). Before, the first finger to lift cleared it.

A finger still down after `clear()` (the window lost focus) is remembered in `downs`; when it moves in play it takes the stick or the look again where it is.

## Decision 2: the plan is pure and measured
`touch.js touchLayout(w, h, { run })` returns every button's centre and size, the stick's resting place, and the kind of window. Sizes:

| kind | Attack | others | gap | margins |
|---|---|---|---|---|
| portrait (h > w) | 25% of w, 80 to 92 | half the width less Attack and the gap, 60 to 68 | 10 | 8 right, 12 bottom |
| landscape (h <= 500) | 23% of h, 80 to 92 | 72% of Attack, 60 to 68 | 12 | 10 |
| tablet (other wide windows) | 92 | 68 | 12 | 16 |

Ring k has radius A/2 + gap + s/2 + k(s + gap). Its range is 180 to 90 degrees, cut where a button would cross the half-way line (upright) or rise above y 112 (under the tools). Buttons spread evenly along it, never closer than s + gap. Slots go easiest first: ring 1, then nearest the bottom-right corner, where the thumb's root is. The order is Roll, Jump, Heal, Ability 1, Ability 2, off-hand. Heal comes third because it is pressed in a pinch: the first plan put it fifth, 287 to 322 px from the corner on upright phones, where the old layout had it near 175 to 195 px. It is now 208 to 242 px out at every layout. The rings give two buttons per row on an upright phone, so with 60 to 68 px buttons (the old ones were 48 to 56) some button has to sit in the third row; that is now Ability 2 and the off-hand. In the explorer Jump alone takes Attack's place.

At the six layouts: 320x640 Attack 80 and others 60; 360x640 90 and 68; 390x844 92 and 68; 844x390 90 and 65; 800x600 and 1280x720 92 and 68.

On a tablet the gear row (`gear.css`, from 760x560) holds the bottom-left corner, 14 px up and 40 px tall, so the stick rests `GEAR_CLEAR` (46 px) higher, with its ring 16 px over the row.

`main.js placeTouch` lays the buttons out inside the safe areas (a hidden `#safe` box gives their size) on every resize and whenever the HUD shows.

## Decision 3: where the Use prompt and the hint go
Upright: the Use prompt sits at the right, 10 px over the highest button, under the right thumb. On its side or a tablet: at the bottom, centred between the stick's ring and the leftmost button. The first-run hint sits over the stick upright (as wide as the space left of the buttons, 12 px type). On a phone on its side the HUD runs far down the left, so the hint sits beside the stick at the bottom, up to 330 px wide, so it takes three lines and stays under the HUD. On a tablet it sits beside the stick, 72 px up. It gives way to the Use prompt while that shows.

## Decision 4: the look
- A disc: `rgba(20, 14, 13, 0.86)` with a soft top light and a dark foot (two radial gradients), a 2 px rim in the button's colour, a dark inner ring and a faint warm one, and a drop shadow. Rims: Attack ember `#ff8a3a`, Jump `#e58a4a`, Roll grey-lilac `#a49cb8`, Heal wisp green `#4fb594`, abilities and the off-hand their colour (Flame `#ff9a4a`, Ward `#8fd6a0`, Gloam `#a99cff`).
- The icon is 42% of the button (40% on Attack), drawn from one SVG sprite in `index.html` with `<use>`, so it is crisp at 1x and 3x. The word under it is 10 px (12 px on Attack), with tight letter spacing so it stays 4 px inside the disc. The words are five letters or fewer; the Buckler's button says PARRY, what it does, since BUCKLER does not fit a 60 px disc at 10 px. The ability label keeps its short word, or the seconds in 20 px while it cools (the icon hides then). The gear marks keep the colour's corner shape and tier pips; the category glyph hides, since the icon says it.
- A press (`.on`): scale 0.92, a lit rim ring and a glow in the rim's colour. Under reduced motion only the glow.
- The tools (Look, Pause, Map, List) take the same dark iron and warm rim, with no change to their size.

## Decision 5: what does not change
Holding Attack still slows the walk and its recovery stops it for about 0.3 s (moves.js). That is the blade's design, not input, and changing it would change the fight; the stick stays held through it and the lamplighter walks on as the cut ends. The boss camera's clear rects (`measureScreen`) are unchanged. Keys, mouse and pads read as before.

## Checks
- Node: `qa/lab/gloam-downs-touch.test.mjs` (the plan at the six layouts and 442 phone sizes, `pickButton`, `stickMove`).
- Browser: `qa/lab/gloam-downs-touch.e2e.mjs`, real two-finger touches through CDP `Input.dispatchTouchEvent`. Run against the code before this change it fails 30 checks (sizes, the half-way line, the resting stick, the Use prompt, two fingers on one button, the near miss, a finger after focus loss).
- The repair after review added checks that fail on the first build: Heal's reach (Node), the stick on the gear row at 800x600 and 1280x720 in a run and in the hall, the words under 10 px at every layout, and the hint on the HUD at 844x390 (e2e, 17 failures before, none after).
- Left as it is: on an upright phone the buttons and their 14 px margin take about half of the right half below the tools, so the look band is the strip between the tools and the buttons. Most of that strip is still free.
- Not checked: iOS Safari and Android hardware. iOS ignores `user-scalable=no`, so pinch stays off through `touch-action: none`; iOS may delay touches at the very screen edge, which the 8 to 16 px margins and the safe areas keep clear of.
