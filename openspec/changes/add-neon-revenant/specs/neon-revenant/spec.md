## ADDED Requirements

### Requirement: First playable run
NEON REVENANT SHALL open at `/neon-revenant/`, with or without the trailing slash, on a title screen that lists the keyboard and gamepad controls. Starting a run SHALL put the player in the Undercroft, with Scaffold Row after it.

#### Scenario: Start and move
- **WHEN** a player opens `/neon-revenant/`, presses Enter on the title screen and holds A
- **THEN** a run starts and the hero walks left

### Requirement: The arcade's game list
The page SHALL carry a `GAMES` button at the top centre that does not cover the game's HUD and does not take keyboard focus. Opening the list during a run SHALL pause the run.

#### Scenario: Look at the list and come back
- **WHEN** a player in a run presses GAMES and then Escape
- **THEN** the list closes, the run is paused, and a second Escape resumes it

### Requirement: A machine in every view
NEON REVENANT SHALL have a cabinet at the end of the Action row, a Corridor piece after Ember Tide, a switcher entry listed in All Games, and added and updated dates.

#### Scenario: Play from the hall
- **WHEN** a visitor opens the Action row, drops a token into NEON REVENANT and presses START
- **THEN** the game's title screen opens
