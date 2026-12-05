## MODIFIED Requirements

### Requirement: The hall camera
In the hall the view SHALL look in over the open front, its yaw within 63 degrees of facing the back wall and turned toward the front where a side wall would come between (see "The hall camera turns gently"), with no cutaway and its eye never behind a wall. A station in reach SHALL draw the view toward its object. With its card open, the object SHALL show beside or over the lamplighter, never behind it. Moves SHALL follow the view.

#### Scenario: Walk back to the open front
- **WHEN** the lamplighter stands before the run door facing the front and walks toward the front for 6 s, at 1280x720 and 390x844
- **THEN** the view is never a cutaway, its pitch stays at most 0.95, its distance at least 6 m, and its eye inside the walls or past the open front. Check: Node test `gloam-downs-hub-rules.test.mjs`, and the screenshots `front-walk-*.png` of `gloam-downs-hub-layout.e2e.mjs`.

#### Scenario: The station's object in view
- **WHEN** a station's card is open at 1280x720 or 800x600
- **THEN** the object's screen point is on the screen and outside the lamplighter's screen box. Check: Node test `gloam-downs-hub-rules.test.mjs`, and the station screenshots of `gloam-downs-hub-layout.e2e.mjs`.

### Requirement: The hall with reduced motion
With reduced motion, the camera SHALL NOT glide to frame a station, the walls SHALL never turn the yaw by itself, a card SHALL show at once, a new light SHALL come on at once, and life SHALL follow its reduced rules. Where a side or the back wall would come between the eye and the lamplighter, the eye SHALL rise instead, as a cut, until it looks down over the wall (up to a pitch of 1.45 rad), and only then come in (to no less than 2 m), so no wall is ever between the eye and the lamplighter.

#### Scenario: Reduced motion
- **WHEN** the page runs with reduced motion and a ware is bought at the shelf
- **THEN** the camera does not move, and the ring is lit on the next frame. Check: e2e `gloam-downs-camera-calm.e2e.mjs rmbuy` (the drawn view before and after the buy, and the hall's shown objects).

#### Scenario: By the east wall with reduced motion
- **WHEN** with reduced motion the lamplighter stands at (3, 3) with the view yaw at 0.70 and walks right for 1 s to the pane window by the east wall, at 1280x720 and 390x844; and in the Node test from (±3, ±3) at four yaws, walking each of the four ways for 1.5 s, at the six layouts
- **THEN** the yaw never changes, and the line from the eye to the lamplighter's chest passes over the wall's 4.4 m top (measured 0.34 to 0.44 m over it, from a pitch of about 1.4). Before: the eye stood at (10.5, 5.6, 3.8), outside the wall, and the screen showed only wall. Check: Node test `gloam-downs-hub-rules.test.mjs` ("C5") and e2e `gloam-downs-camera-calm.e2e.mjs hallrm` (shot `hall-rm-*.png`).

#### Scenario: No turn by itself with reduced motion
- **WHEN** with reduced motion the lamplighter runs past the side stations as in "Past a side station", with no look input
- **THEN** the yaw never changes. Before: it cut 0.87 and then 1.59 m by the blade rack. Check: Node test `gloam-downs-hub-rules.test.mjs` ("fix 7").

### Requirement: A finger keeps its job
A finger that lands on a touch button, or within 14 px of its drawn edge right of the middle of the screen, SHALL hold that button and SHALL never move the stick or turn the view. A finger that lands elsewhere on the view SHALL hold the stick (on the left half, and on an upright phone only below 0.45 of the height, while no stick is held) or turn the view, and SHALL never press a button.

#### Scenario: A finger keeps its job
- **WHEN** a finger starts on Roll and slides to the left half, or starts on the view and slides over Attack
- **THEN** the first moves neither the stick nor the view; the second turns the view and presses nothing. Check: e2e `gloam-downs-touch.e2e.mjs`.

#### Scenario: A near miss
- **WHEN** a finger lands 8 px off Roll's drawn edge, away from the other buttons
- **THEN** Roll is pressed and the view does not turn. Check: e2e `gloam-downs-touch.e2e.mjs`, and Node test `gloam-downs-touch.test.mjs` for `pickButton`.

#### Scenario: High on the left of an upright phone
- **WHEN** at 390x844 and 320x640 with touch a finger lands at (0.25 W, 0.3 H) and drags 60 px right, and another lands at (0.25 W, 0.8 H)
- **THEN** the first turns the view by more than 20° (measured 37° and 45°), the stick does not show under it and the lamplighter does not move; the second holds the stick. At 844x390, 800x600 and 1280x720 the whole left half still holds the stick. Check: e2e `gloam-downs-camera-calm.e2e.mjs touch`, and Node test `gloam-downs-touch.test.mjs` for `stickTakes`.

## ADDED Requirements

### Requirement: The hall camera turns gently
The yaw that the hall's walls push by themselves SHALL turn at no more than 2.5 rad/s, read for where the aim will be 0.3 s on. The part that stops the player's own turn into a wall or past 63 degrees SHALL go at once. Out past the open front the view SHALL be free of the walls. The player's pitch SHALL stay inside the hall's limits, and a drag SHALL be drawn within about 0.06 s.

#### Scenario: Past a side station
- **WHEN** inside the hall the lamplighter runs from (±3, 6), (±4, 0) and (0, −4) at 16 headings from view yaws ±0.6 and ±1.1, at 1280x720 and 390x844, with no look input
- **THEN** the view turns by itself by no more than 2.5 rad/s, 0.0417 rad in a step, and the eye moves no more than 0.5 m in a step (measured 0.042 rad and 0.34 m; before: 0.06 rad a step). Check: Node test `gloam-downs-hub-rules.test.mjs` ("fix 7").

#### Scenario: Round the open front's corner
- **WHEN** the lamplighter runs from (0, 3.8) and (±3, 6) out by the open front and round its corners at 16 headings from yaws ±0.6 and ±1.1, at the six layouts
- **THEN** the view turns by no more than 0.07 rad in a step and the eye moves no more than 0.5 m (measured 0.042 rad and 0.35 m; before: a snap of 0.62 rad and 3.9 to 4.9 m at (−9.8, 10.4)). Check: Node test `gloam-downs-hub-rules.test.mjs` ("fix 8").

#### Scenario: A drag back down from the top
- **WHEN** in the hall at the six layouts the player drags the pitch far up (2 rad asked), then a little down (0.05 rad), then 0.36 rad down over 0.2 s
- **THEN** the small drag moves the drawn pitch down at once (measured 0.014 rad; before: it went up, and 70 px of drag did nothing), and 85% of the long drag is drawn by its end. Check: Node test `gloam-downs-camera-calm.test.mjs hallpitch`.

### Requirement: Mouse lock switch
In a run, the pause card SHALL show a "Mouse lock off" / "Mouse lock on" switch of 44 px or more where there is a mouse and the browser has the Pointer Lock API, and never on a touch-only screen. It SHALL be off by default and SHALL be saved in this browser (localStorage, read and written inside try/catch). With it on, a mouse click on Resume or another button that goes back to play SHALL take the mouse; Enter or Space on a button, a pad's press, Escape and the end of a loading screen SHALL not.

#### Scenario: Turn Mouse lock on
- **WHEN** at 1280x720 the player pauses, clicks Mouse lock and clicks Resume with the mouse
- **THEN** the switch says "Mouse lock on", the setting is in localStorage, and the mouse is taken. After a reload the switch says "Mouse lock on" before any pause, and a mouse click on Begin the run takes the mouse. Check: e2e `gloam-downs-camera-calm.e2e.mjs desk`.

#### Scenario: No lock without a click
- **WHEN** with Mouse lock on the player presses Escape and then Enter on the focused Resume; and, in another run, the boss files load while the loading screen shows
- **THEN** play goes on and no request for the lock goes out; the hint says a click takes the mouse; a left click on the view then takes it. Check: e2e `gloam-downs-camera-calm.e2e.mjs desk` and `boss`.

#### Scenario: The switch in six layouts
- **WHEN** the pause card opens with a mouse at 1280x720, 390x844, 844x390, 320x640, 360x640 and 800x600, at device scale 2, and at 390x844 on a touch-only phone
- **THEN** with a mouse the switch is 44 px or more, on top at its centre, the card fits inside the screen, and every button of the card is 44 px or more with its words inside it on at most two lines and no two buttons overlapping (on a screen 520 px wide or less the second row goes two by two; before, at 320x640 "Shake on" ran into the switch and "Mouse lock off" took three lines); on the touch-only phone the pause card has no switch. Check: e2e `gloam-downs-camera-calm.e2e.mjs shots` (screenshots under `SHOTS`).

### Requirement: No one-step pull-in with no turn
With no turn of the view and the figure in sight (hidden for no more than 0.15 s), the follow camera SHALL come in by no more than 0.6 m in one step: where its way in meets a wall it SHALL come in by no more than 0.55 m and rise by no more than 4 rad/s to the nearest clear point. Only an eye that is itself inside the scenery, or a figure hidden longer, SHALL go on in at once to the first clear point.

#### Scenario: A run down the Barrows' bank
- **WHEN** on Barrow Crown's walk map the lamplighter runs straight ahead (W) for 1.5 s from 35 starts between x 0.5 and 2.1 and z −4.5 and −1.5, the view at yaw π, at 1280x720, 800x600 and 844x390
- **THEN** no step with no turn and the figure in sight brings the drawn distance in by more than 0.6 m (measured at most 0.43 m; before: 1.55 m at step 14). At most 4 steps per layout go in at once under the two exceptions (measured 1 and 3). Check: Node test `gloam-downs-camera-calm.test.mjs step`.

### Requirement: The Lamp-room keeps the mouse free
In the Lamp-room no click SHALL ask for the pointer lock, whatever the Mouse lock setting, and closing a station's card SHALL not take the mouse. A click on a station within 3 m SHALL open it every time. The hint SHALL say "Hold the right button and drag to look".

#### Scenario: Open, close and open again
- **WHEN** at 1280x720 and 800x600 with Mouse lock on, the player clicks empty floor, clicks the well 2 m away, clicks Close, and clicks the well again
- **THEN** no request for the lock goes out, each click on the well opens it, and Close leaves the cursor. Before: Close took the mouse, and the next click on the well attacked instead. Check: e2e `gloam-downs-camera-calm.e2e.mjs hall`.

### Requirement: The boss camera never plunges
The boss camera's distance SHALL change by no more than 0.6 m in a step, and its eye SHALL never be inside the scenery, also while it eases in and out of the follow view. With something between and the eye clear, it SHALL hold its distance for up to 0.3 s while its pitch rises, then come in at no more than 15 m/s. With the eye in the scenery, the pitch SHALL rise at once, or else the eye SHALL come in by no more than 0.55 m a step.

#### Scenario: Round the boss on Barrow Crown
- **WHEN** on Barrow Crown's walk map the boss stands at the arena's centre and the lamplighter on rings of 4, 5.5 and 6.8 m round it every 15°, at the six layouts; 2 s with no input, then 3 s of a mouse turn at 2.1 rad/s
- **THEN** no step changes the drawn distance by more than 0.6 m (measured at most 0.5 m; before: 49 to 70 jumps per layout, up to 9.25 m) and the eye is never in the hill (before: 7 to 18 steps). The boss camera's other checks still hold: in at no more than 15 m/s past a pillar, the frame in 95% of 481 pairs, and the turn after 0.6 s. Check: Node test `gloam-downs-camera-calm.test.mjs boss` and `gloam-downs-camera.test.mjs`, and e2e `gloam-downs-run.boss.e2e.mjs`.

### Requirement: The pad's look stick
The pad's right stick SHALL have a radial dead zone of 0.15. Past it, the tilt SHALL be rescaled to 0..1 and squared, along the stick's own direction, so there is no step at the dead zone's edge, a diagonal keeps both its parts, and full tilt is full speed (2.6 rad/s of yaw). The left stick SHALL be as before.

#### Scenario: Light, diagonal and full tilts
- **WHEN** the Node test reads a pad with the right stick at (0.95, 0.17), (0.19, 0), (0.14, 0), (1, 0), (0.71, 0.71) and every 0.01 from 0 to 1
- **THEN** the first keeps a pitch part (before: 0), 0.19 gives under 0.01 (before: 0.19), 0.14 gives 0, full tilt gives 1 straight or diagonal, and the output never steps by more than 0.03 per 0.01 of tilt. Check: Node test `gloam-downs-camera-calm.test.mjs pad`.

### Requirement: Stacked kicks shake
The camera's kick SHALL be squeezed smoothly toward its cap of 0.15 m before the noise, so stacked heavy kicks shake and do not jitter. With reduced motion, or the Shake switch off, there SHALL be no kick.

#### Scenario: A slam, a phase change and a hard hit at once
- **WHEN** the Node test adds a slam (0.22), a phase change (0.3) and a hit of 22 at once and steps 120 ticks
- **THEN** the kick stays at 0.15 m or less and moves no more than 6 cm from one frame to the next (measured 0.106 m and 4.4 cm; before: 0.179 m in one frame). Single hits keep their size: the finisher's median peak is 3.5 cm. Check: Node test `gloam-downs-feel.test.mjs`.
