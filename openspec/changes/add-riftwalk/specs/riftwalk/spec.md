## ADDED Requirements

### Requirement: A neon alley whose storefronts are portals
Riftwalk SHALL open in a neon alley at night, at a crossroads, as a Gaussian splat world seen at eye height. Each collection of the homepage (Cottage, Action, ASCII Scenes, Strategy, GTA, Lab) SHALL be a zone with one storefront of the alley. A door-sized portal SHALL stand on the front of each storefront, on the ground, with the zone's name over it and a view into the zone's world. The portal SHALL be an upright oval with a soft edge: its picture SHALL fade into the street through a ragged mist in the zone's colour, with no hard line, and the edge SHALL ripple like water. When the mouse pointer touches the edge of a door, the opening SHALL reach out round the pointer and show more of the world's picture, and SHALL close again when the pointer leaves the edge. On a touch screen the door in the middle of the view SHALL open this way by itself, at a place that goes slowly round its edge. The zone's name SHALL show on a shop sign over the door: a dark board with a neon border and the name in lit capital letters. With reduced motion the edge SHALL hold still. All six doors SHALL be lit at once. The alley SHALL have no arcade machines. The picture under the mouse pointer SHALL flow, and SHALL be still again when the pointer leaves it. Riftwalk SHALL NOT show a portal to itself.

#### Scenario: Enter the alley
- **WHEN** the visitor enters the alley
- **THEN** six doors show on the shop fronts, each with a picture of its world, and the button of the nearest storefront is on

#### Scenario: Touch the edge of a rift
- **WHEN** the mouse pointer rests on the edge of the Cottage door
- **THEN** the door opens wider round the pointer and shows more of the meadow, and no other door moves

#### Scenario: Hover
- **WHEN** the mouse pointer rests on a door or a frame
- **THEN** that picture flows, and no other picture flows

### Requirement: Move between storefronts
A button for each zone, the up and down arrow keys and the keys 1 to 6 SHALL glide the visitor along the streets to the place in front of that zone's storefront and turn them to its door. The zone the visitor is in SHALL be the zone whose station is nearest, and its name SHALL show large for a moment when the visitor enters it.

#### Scenario: Use a key
- **WHEN** the visitor presses 6
- **THEN** the visitor glides to the Lab storefront and its door is in the middle of the view

### Requirement: A world behind each door, with the games in floating frames
A tap or a click on a door, Enter with the door in the middle of the view, the Enter button of the zone and the R key SHALL take the visitor into that zone's world. A world with no arcade machines of its own (Cottage, Action, Strategy, GTA) SHALL show its games as upright portal frames in a grid on a curve about 2.2 m round the visitor, each column turned to face them. The whole grid, with the names over the frames, SHALL fit in one view between the bars at the top and the bottom of the page, with no turning: four columns on a wide screen and two on a tall screen. Each frame SHALL show one game's key art inside the live edge, with the game's name over it, and SHALL move slowly up and down. The games SHALL be in the homepage's order, read like a page: left to right, then the next row down. The first game SHALL be named on arrival. ◀ and ▶ SHALL name the frame before or after in that order, without turning the view. A world SHALL show at most 8 frames on one page on a wide screen and 6 on a tall screen, and a More control SHALL show the others. A frame with no game on the last page SHALL not be drawn. Key art in SVG with no width or height SHALL show its picture, not black glass. A tap or a click on a frame, or Enter or the Play button with the frame in the middle of the view, SHALL load that game's route. The world SHALL show a small world file first and then its full-resolution file on a desktop, or a 500,000-splat file on a touch device. A round portal behind the arriving visitor SHALL lead back to the alley, and the Alley button, Esc and Backspace SHALL do the same. Inside a world, the top-left link SHALL read ◀ Alley and SHALL lead back to the alley; in the alley it SHALL read ◀ Lab and lead to the Lab page. The visitor SHALL come back in front of that zone's storefront. A zone button in a world SHALL go to that zone's world.

#### Scenario: Go into a world
- **WHEN** the visitor stands at the Action storefront and clicks its door
- **THEN** the view fills with light, and the visitor stands in the temple with eight frames in two rows filling the view, Olympus first and named, and Crimson Rogue next to it

#### Scenario: The whole grid in one view
- **WHEN** the visitor goes into the Cottage world on a 1280×720 screen, or on a phone 390×844 held upright
- **THEN** every frame of the page and its name is in view between the zone buttons and the name card, with no turning

#### Scenario: See the rest of a large zone
- **WHEN** the visitor is in the Action world on a wide screen and presses More
- **THEN** the frames show the last four Action games, and the button reads "More 2/2"

#### Scenario: A small zone
- **WHEN** the visitor goes into the GTA world
- **THEN** the visitor stands in the diner, one frame straight ahead shows GTA Montréal, and no More control shows

#### Scenario: Launch a game
- **WHEN** the visitor taps or clicks a lit frame
- **THEN** the view moves to the frame, fills with its light, and the game's page loads

#### Scenario: Come back
- **WHEN** the visitor in a world presses Esc, or clicks the portal behind them
- **THEN** the visitor stands in the alley in front of that zone's storefront

#### Scenario: The top-left link inside a world
- **WHEN** the visitor is in the Cottage world and presses the top-left link
- **THEN** the link reads ◀ Alley, the visitor comes back to the alley in front of the Cottage storefront, and the link reads ◀ Lab again

### Requirement: Games on the machines of a world that has them
A world whose scene has its own arcade machines or monitors (ASCII Scenes, Lab) SHALL show its games on those screens, not on floating frames. Each screen SHALL be measured from the world's splats and SHALL show a game inside the live edge, lined up with the glass in the scene. Every machine SHALL show a game: when a world has fewer games than machines, its games SHALL repeat round the machines in the homepage's order. In ASCII Scenes the games SHALL be on the upper screen of every cabinet, the visitor SHALL arrive facing the three cabinets on the back wall, and the way back SHALL be a portal inside the left arch behind them. Such a world SHALL have one page and no More control. The name over a machine's screen SHALL show when that screen is in view.

#### Scenario: ASCII Scenes
- **WHEN** the visitor goes into the ASCII Scenes world
- **THEN** ASCII Front and Battle Tanks show on the cabinet screens in turn, the middle cabinet of the back wall is named, and no frame floats in the room

### Requirement: The Lab's console
The Lab world SHALL have a console: the computer on the desk to the left. The visitor SHALL arrive standing back from the desk, looking at the console, with its game named and the line "◀ ▶ change the game". ◀ and ▶ (keys and buttons) SHALL step the console to the previous or next Lab game, in the homepage's order, going round, and SHALL bring the view back to the console. The other screens of the Lab SHALL step with it and show the next games after the console's. A tap or a click on the console, Enter, or Play SHALL load the console's game, and a tap or a click on any other screen SHALL load that screen's game. Every Lab game SHALL reach the console.

#### Scenario: Cycle at the console
- **WHEN** the visitor is at the Lab console and presses ▶ three times
- **THEN** the console shows the fourth Lab game, its name is on the card, and Play loads that game

### Requirement: The PS1 look
Riftwalk SHALL draw its worlds with a PlayStation look by default: the scene drawn small, about 360 lines high, and shown with hard square pixels, in 15-bit colour with the PS1's 4 by 4 ordered dither. A PS1 button in the top bar SHALL switch the look off and on, and the choice SHALL be kept for the next visit. `?look=clean` and `?look=ps1` SHALL set it for one visit. The page's buttons and cards SHALL stay sharp.

#### Scenario: Switch the look
- **WHEN** a first-time visitor opens Riftwalk, then presses the PS1 button
- **THEN** the alley shows in chunky dithered pixels first, then in its full sharpness, and the next visit opens without the PS1 look

### Requirement: Controls for mouse, keys and touch
The visitor SHALL look by dragging the view, and a drag SHALL NOT open a door or launch a game. The lit door or frame in the middle of the view SHALL be named in a card, and Enter, Space and the Go or Play button SHALL use it. The left and right arrow keys and the ◀ and ▶ buttons SHALL turn the view to the next door in the alley, or to the next frame or the way back in a world. A door that the visitor sees from behind SHALL NOT be a stop and SHALL NOT be named. A tap or a click on the ground SHALL walk the visitor to that spot, with a ring of light on the spot, and SHALL NOT open a door. W A S D SHALL walk the visitor along the two streets of the alley and SHALL NOT take them through a building. Every on-screen button SHALL be at least 44 px on its shorter side.

#### Scenario: Use the buttons alone on a phone
- **WHEN** a visitor on a 390 by 844 touch screen taps Lab, then the door, then a frame
- **THEN** the visitor glides to the Lab storefront, goes into the space station, and the game in that frame launches, with no drag

#### Scenario: Phone layout
- **WHEN** the alley shows at 390 by 844
- **THEN** the zone buttons are at the top, the name card is over the buttons at the bottom, and all of them fit the width

### Requirement: Resolution
On a desktop the view SHALL draw at two device pixels for each CSS pixel. On a touch device it SHALL draw at the display's pixel ratio, at most 2. When frames stay slower than 34 ms, the view SHALL lower its pixel ratio in steps, to no less than the display's own pixels, and SHALL keep every control in place. A door SHALL show a picture of its world as the page draws that world from its largest file, 1280 by 1664 px. A touch device SHALL load a copy of the alley with half the splats.

#### Scenario: A slow graphics card
- **WHEN** most frames take more than 34 ms for a second and a half in the alley
- **THEN** the view draws at a lower pixel ratio, and the doors, the name card and the buttons stay where they were

### Requirement: Loading
The page SHALL show a loading screen that covers the view, with the title, a progress bar and the percent, while the alley's first, small file loads. The top bar SHALL stay usable over the loading screen. When the alley is drawn the loading screen SHALL fade and the start control SHALL show. The whole alley SHALL then load behind the visitor and take the small one's place, with a line that shows its progress.

#### Scenario: Load
- **WHEN** the page opens
- **THEN** the loading screen shows the bar and the percent, and then the start control reads "Enter the alley" over the alley

#### Scenario: The alley sharpens
- **WHEN** the visitor has entered and the whole alley has loaded
- **THEN** the alley shows all 2,000,000 splats on a desktop, and the visitor's place and view do not change

### Requirement: Walk through a portal
A visitor who walks at a door in the alley, inside its width, SHALL go into that door's world. A visitor in a world who walks to the edge of the floor toward the portal behind them SHALL come back to the alley at that storefront. A walk along a wall past a door SHALL NOT open the door.

#### Scenario: Walk in and out
- **WHEN** the visitor at the Cottage storefront holds W, and then in the meadow holds S
- **THEN** the visitor goes into the meadow, and then comes back to the Cottage storefront

### Requirement: Sound
The page SHALL make sound after the visitor presses the start control: quiet lofi music that loops with no gap, a hum in the alley, a tone from the door in view, a sound of its own in each world, and a whoosh on the way through a portal. A Sound button SHALL turn the sound off and on, and the choice SHALL be kept. The page SHALL be silent while it is hidden.

#### Scenario: Sound off
- **WHEN** the visitor presses Sound
- **THEN** the page is silent, the button shows as off, and the page is silent on the next visit

### Requirement: Live windows and game previews
On a desktop, the door in the middle of the view, from 7 m or nearer, SHALL show its world in three dimensions, and the view through it SHALL shift when the visitor moves. On a touch device, and when frames are slow, the door SHALL show its still picture. In a world, the frame in the middle of the view SHALL play its game's short clip when the game has one, and SHALL show the picture again when the view moves on. With reduced motion a frame SHALL keep its picture.

#### Scenario: A clip in a frame
- **WHEN** the visitor in the Cottage world looks at the Get Plunger'd frame
- **THEN** the frame plays the game's clip, and shows the picture again when the visitor turns to the next frame

### Requirement: Magic in the air
Each zone SHALL show small motes of light in its colour near its station, and sparks at its door. The light on the way through a door or into a game SHALL bloom from the middle of the view. With reduced motion, the motes and sparks SHALL NOT show.

#### Scenario: Motes in the alley
- **WHEN** the visitor stands in the alley
- **THEN** motes drift in front of the storefronts

### Requirement: Fallback and motion states
Every game SHALL also be a plain link on the page, grouped by collection, for assistive technology. When WebGL2 is missing or the world does not load, that list SHALL show to everyone with a line that says why. With reduced motion, the visitor SHALL move to a storefront at once, a frame SHALL hold still, and a launch SHALL have no glide. The page SHALL hold while the arcade's Games menu is open or the tab is hidden.

#### Scenario: Reduced motion
- **WHEN** a visitor who asks for reduced motion presses a zone button and then goes in and presses Play
- **THEN** the visitor is at that storefront at once, and the game's page loads with no glide

### Requirement: Arcade cabinet
Riftwalk SHALL keep its cabinet at the end of the Lab row on the homepage, its entry in the game switcher, its piece in the Corridor after the last Lab cabinet, and its card on the Lab page. Its id SHALL be `riftwalk`, its title "Riftwalk" and its route `/lab/riftwalk/`.

#### Scenario: Open from the homepage
- **WHEN** a player opens the Lab row at 390, 320 or 1280 px wide and starts the Riftwalk cabinet
- **THEN** the marquee shows the whole title, and the alley's page loads
