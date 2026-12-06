# rootfall Specification

## Purpose
Rootfall is an original 5v5 lane battle at /rootfall/. The player controls one hero and bots control the other nine. The world is pixel art on one grid.

## Requirements

### Requirement: A match is five heroes on each side and ends when a Heartwood falls

Rootfall SHALL play a match between the Ember Grove and the Tide Grove, with five heroes on each side. The player SHALL control one hero, and bots SHALL control the other nine. The side whose Heartwood is destroyed SHALL lose.

#### Scenario: Starting a match

- **GIVEN** the title card is shown
- **WHEN** the player presses Enter (or taps, or presses A on a gamepad), picks a hero and a side, and presses Start
- **THEN** the match begins at 0:00 with ten heroes at their fountains, and the player's hero is selected and under the camera

#### Scenario: A Heartwood falls

- **GIVEN** a match in play
- **WHEN** a Heartwood's health reaches zero
- **THEN** the match stops, and the end screen shows Victory or Defeat with each hero's kills, deaths, assists, last hits, gold and level

#### Scenario: Bots finish a match alone

- **GIVEN** ten bot heroes and a fixed seed
- **WHEN** the simulation runs with no player input
- **THEN** one Heartwood falls within 45 minutes of game time, and two runs with the same seed end on the same tick with the same winner

### Requirement: Lanes, towers, creeps and the jungle

The map SHALL have three lanes, a river and a jungle. Each side SHALL have an outer and an inner tower on each lane, two Heartwood guards and a Heartwood. Creep waves of three melee and one ranged creep SHALL spawn every 30 seconds from 0:15 and walk each lane. Jungle camps and the Old Stag SHALL respawn after they are cleared.

#### Scenario: A tower is protected

- **GIVEN** an outer tower that stands
- **WHEN** a hero attacks the inner tower of the same lane
- **THEN** the inner tower takes no damage and shows a shield

#### Scenario: Killing the Old Stag

- **GIVEN** the Old Stag in its river pit
- **WHEN** a side kills it
- **THEN** each living hero of that side gets 150 gold and the Stag's Blessing for 120 seconds, and the kill feed names the side

### Requirement: Heroes level, cast and buy items

Each hero SHALL have four abilities on Q, W, E and R. A hero SHALL gain a skill point each level from 1 to 15. R SHALL open at levels 6, 10 and 14. Abilities SHALL cost mana and have cooldowns. A hero SHALL buy items only within the fountain area, and SHALL hold at most six items.

#### Scenario: Casting an ability

- **GIVEN** the player's hero has a point in Q, enough mana and Q is ready
- **WHEN** the player presses Q with the pointer over the ground
- **THEN** the hero winds up, casts toward the pointer, spends the mana, and the Q button shows its cooldown

#### Scenario: Buying away from the fountain

- **GIVEN** the player's hero is in a lane with enough gold
- **WHEN** the player opens the shop and picks an item
- **THEN** the shop says to return to the fountain, and the gold stays the same

#### Scenario: Last hits

- **GIVEN** an enemy creep near death
- **WHEN** the player's hero deals the killing blow
- **THEN** the hero gets the creep's gold, a gold number floats up and a coin sound plays

### Requirement: Controls on every device

Rootfall SHALL take mouse and keyboard, touch and gamepad input. The controls for the current device SHALL be shown on the setup screen and in the pause menu. In menus, a held direction SHALL repeat after 0.42 seconds and then every 0.12 seconds.

#### Scenario: Mouse and keyboard

- **GIVEN** a match in play on a desktop browser
- **WHEN** the player right-clicks the ground, right-clicks an enemy, presses Q W E R, presses Ctrl and a skill key, presses B, T, Tab, Space, Y or Esc
- **THEN** the hero moves, attacks, casts, levels the skill, the shop opens, the hero recalls, the scoreboard shows, the camera centers, the camera lock changes, or the pause menu opens

#### Scenario: Touch on a phone

- **GIVEN** a match in play on a 390 by 844 or 844 by 390 touch screen
- **WHEN** the player drags the left stick, taps Attack, taps or drags an ability button
- **THEN** the hero moves, attacks the nearest enemy, or casts at the nearest enemy or in the drag direction, and every button is at least 44 px on its shorter side

#### Scenario: Gamepad

- **GIVEN** a gamepad is connected
- **WHEN** the player moves the left stick, presses A, X, Y, B or RB, or aims with the right stick
- **THEN** the hero moves, attacks, or casts Q, W, E or R toward the right stick

### Requirement: The game is easy to see and quiet when hidden

Rootfall SHALL be drawn in daylight colors, and fog SHALL be a pale veil that leaves the ground readable. The page SHALL stop its sound when it is hidden and resume it when it shows again.

#### Scenario: The page is hidden

- **GIVEN** a match with music playing
- **WHEN** the page is hidden
- **THEN** the audio context is suspended and no new notes are scheduled until the page shows again

### Requirement: The world is pixel art on one grid

Heroes, creeps, beasts, buildings, trees, the ground, spell effects, light, fog and icons SHALL be pixel art in the Endesga 32 palette, with one art pixel equal to 2 world units. Sprites SHALL be drawn at a whole number of device pixels per art pixel, without smoothing.

#### Scenario: The player zooms

- **GIVEN** a match on any screen
- **WHEN** the player zooms the camera
- **THEN** every sprite edge stays sharp, and every art pixel covers the same whole number of device pixels

### Requirement: Rootfall has a machine in every view of the arcade

Rootfall SHALL stand in the Corridor, in the New and Updated orders, in All Games and at the end of the homepage Strategy row, with the same id, title and route in each.

#### Scenario: Opening the machine

- **GIVEN** the homepage at 390, 320 or 1280 px wide
- **WHEN** the player opens the Strategy row and starts the Rootfall cabinet
- **THEN** `/rootfall/` loads, and the marquee shows the whole title
