## ADDED Requirements

### Requirement: Two thumbs on a touch screen
On a touch screen the stick and any number of touch buttons SHALL be held at once, in any order. A button SHALL stay held while any finger is on it, and lifting one finger SHALL end nothing another finger holds. A finger still down when the page gets focus back SHALL take the stick or the look again when it moves.

#### Scenario: Walk and swing
- **WHEN** at 390x844 and 844x390 the player holds the stick with one thumb and then holds Attack, Roll, Jump, Ability 1, Ability 2, Heal or the off-hand with the other, and then the same in the other order
- **THEN** the stick and the button are both held, the button acts (a cut, a roll, a jump, a cooldown starts, or the input is held), and after the button lifts the stick still walks the lamplighter more than 0.8 m in 0.4 s. Check: e2e `gloam-downs-touch.e2e.mjs`.

#### Scenario: Two buttons at once
- **WHEN** the stick is held and Attack and Roll, Ability 1 and Ability 2, or Attack and Jump are pressed together
- **THEN** all three are held and both buttons act. Check: e2e `gloam-downs-touch.e2e.mjs`.

#### Scenario: Lift one finger
- **WHEN** two fingers rest on Attack and one lifts
- **THEN** Attack stays held and pressed, and lets go when the second lifts. Check: e2e `gloam-downs-touch.e2e.mjs`.

### Requirement: A finger keeps its job
A finger that lands on a touch button, or within 14 px of its drawn edge right of the middle of the screen, SHALL hold that button and SHALL never move the stick or turn the view. A finger that lands elsewhere on the view SHALL hold the stick (on the left half, while no stick is held) or turn the view, and SHALL never press a button.

#### Scenario: A finger keeps its job
- **WHEN** a finger starts on Roll and slides to the left half, or starts on the view and slides over Attack
- **THEN** the first moves neither the stick nor the view; the second turns the view and presses nothing. Check: e2e `gloam-downs-touch.e2e.mjs`.

#### Scenario: A near miss
- **WHEN** a finger lands 8 px off Roll's drawn edge, away from the other buttons
- **THEN** Roll is pressed and the view does not turn. Check: e2e `gloam-downs-touch.e2e.mjs`, and Node test `gloam-downs-touch.test.mjs` for `pickButton`.

### Requirement: Focus comes back to a held thumb
A finger still on the glass when the page gets focus back SHALL take the stick (left half) or the look again as soon as it moves, without being lifted.

#### Scenario: Focus comes back
- **WHEN** the window loses focus while a thumb holds the stick, and the thumb then moves
- **THEN** the stick takes it again and the lamplighter walks. Check: e2e `gloam-downs-touch.e2e.mjs`.

### Requirement: Keys, mouse and pads unchanged
Keys, the mouse and pads SHALL work as before this change. With no touch screen, no touch button and no stick SHALL show.

#### Scenario: Keys and the mouse unchanged
- **WHEN** at 1280x720 with no touch the player holds W, presses J, and clicks the view
- **THEN** no touch button and no stick show, W walks, and J and the click swing. Check: e2e `gloam-downs-touch.e2e.mjs`.

### Requirement: The touch buttons' layout
At 320x640, 390x844, 360x640, 844x390, 800x600 and 1280x720 with touch, Attack SHALL be the largest button, 80 px or more, in the bottom-right corner inside the safe areas, and every other button SHALL be 60 px or more, on rings around Attack with Roll and Jump nearest. Every pair SHALL be 8 px or more apart, and no button SHALL cover the HUD, the tools, the Lab bar, the gear row, the stick or another button. On an upright phone every button SHALL lie right of the middle.

#### Scenario: Six layouts
- **WHEN** a run is in play with two abilities and an off-hand at each of the six sizes with touch
- **THEN** Attack is 80 px or more, the others 60 px or more, every pair 8 px apart or more, all inside the screen and on nothing else, right of the middle on an upright phone, and the stick rests at the bottom left clear of the HUD. Check: e2e `gloam-downs-touch.e2e.mjs` (screenshots `run-*.png` under `SHOTS`), and Node test `gloam-downs-touch.test.mjs` for the plan at those sizes and 442 phone sizes.

### Requirement: Heal in reach
Heal SHALL take the nearest slot to the bottom-right corner after Roll and Jump, 250 px or less from that corner, because it is pressed in a pinch.

#### Scenario: Heal in reach
- **WHEN** a run is in play at each of the six sizes with touch
- **THEN** Heal is the nearest button to the bottom-right corner after Roll and Jump, and 250 px or less from it. Check: Node test `gloam-downs-touch.test.mjs` ("Heal is the nearest button after Roll and Jump"), which fails on the first layout (Heal 287 to 322 px out on upright phones).

### Requirement: The stick at rest and the Use prompt
The stick SHALL rest at the bottom left as a ring marked MOVE, on nothing else (on a tablet it rests over the gear row), and come under the thumb when it lands on the left half. In the Lamp-room the Use prompt SHALL sit where neither thumb rests: over the buttons on an upright phone, between the stick and the buttons otherwise.

#### Scenario: The stick clear of the gear row
- **WHEN** a run is in play, or the lamplighter stands in the Lamp-room, at 800x600 and 1280x720 with touch, where the gear row sits at the bottom left
- **THEN** the resting stick and its MOVE are not on the gear row, the HUD marks or the tools, and the Use prompt is not on the gear row. Check: e2e `gloam-downs-touch.e2e.mjs` ("the resting stick and its MOVE are on nothing else", "not on the gear row"), and Node test `gloam-downs-touch.test.mjs` ("the stick rests 8 px or more over the gear row").

#### Scenario: The Use prompt
- **WHEN** the lamplighter stands at a station in the Lamp-room at each of the six sizes with touch
- **THEN** the Use prompt is 44 px or more, inside the screen, on no button, the stick or the HUD, 24 px or more from the stick's ring and out of the bottom-left corner. Check: e2e `gloam-downs-touch.e2e.mjs` (screenshots `hall-*.png`).

### Requirement: The touch buttons' look
Each touch button SHALL show its own icon over a short word, 10 px or more (12 px on Attack) and inside its disc: a blade for Attack, a roll for Roll, an up arrow for Jump, a flask with the flasks left for Heal, and each ability's and off-hand's own icon. A cooling ability SHALL show the seconds left in large figures over a pale sweep on a darker disc. The buttons SHALL be dark discs with a rim in their colour, drawn with CSS and inline SVG only.

#### Scenario: Icons and the press
- **WHEN** a run is in play at 390x844 and 844x390 and a thumb holds Attack
- **THEN** every button shows an SVG icon and its word, and Attack shows its press state. Check: e2e `gloam-downs-touch.e2e.mjs` (screenshots `press-*.png`), viewed at 1x; and at 3x by the build's screenshot `run-390x844-3x.png`.

#### Scenario: Words that fit
- **WHEN** a run is in play at each of the six sizes with touch, with the Buckler, the Chain or the Shade in the off-hand
- **THEN** every button's word is 10 px or more (12 px on Attack) and lies 4 px or more inside its disc. Check: e2e `gloam-downs-touch.e2e.mjs` ("every button's word ... fits its disc").

#### Scenario: A cooling ability
- **WHEN** Ability 1 is used on touch
- **THEN** its button shows the seconds in figures 18 px or more on a darker disc, and the ready one keeps its word. Check: e2e `gloam-downs-run.abilities.e2e.mjs`.

### Requirement: The press and the first-run hint
A press SHALL light the rim, glow in the button's colour and press the disc in; under reduced motion it SHALL not scale. A first-run hint SHALL name the stick and Attack, on no HUD, gear row, tool, stick or button and never on the Use prompt, until the player has moved for 0.6 s and pressed Attack (Jump in the explorer), and SHALL not show again after that.

#### Scenario: The first-run hint
- **WHEN** a touch player who has not seen the hint stands in the Lamp-room, then walks with the stick for 0.6 s and presses Attack
- **THEN** the hint shows by the stick at 390x844, 320x640 and 844x390, clear of every button, and then goes and is saved. Check: the build's screenshots `hall-*-coach.png`, viewed; the save rule is in `main.js coachTick`, read in review.

#### Scenario: The hint covers nothing
- **WHEN** a touch player who has not seen the hint is in a run at each of the six sizes, and in the Lamp-room at 844x390 away from a station and then at one
- **THEN** the hint is inside the screen and on no HUD, gear row, tool, stick or button; at the station it gives way to the Use prompt. Check: e2e `gloam-downs-touch.e2e.mjs` (part `coach`, screenshots `hint-*.png`).

#### Scenario: Reduced motion
- **WHEN** the page is open with reduced motion and a button is pressed
- **THEN** its transform stays none and only the glow shows. Check: the `prefers-reduced-motion` rule in `index.html` (`.act.on { transform: none }`), read in review; no browser check runs with reduced motion for this.
