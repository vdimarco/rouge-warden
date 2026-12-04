## ADDED Requirements

### Requirement: Asset viewer and builder
A tool SHALL turn the shape data into a lit pixel body, show it in the browser, and let the user change the light and the view.

#### Scenario: Open the hero
- **WHEN** the user opens the viewer on `hero`
- **THEN** the hero shows in side, top down and 3D, and the user can move a light and see the lit side change

### Requirement: Reference compare
A tool SHALL show a render beside a reference image, as an overlay, and as a diff. It SHALL report the percent of silhouette pixels that differ (IoU).

#### Scenario: Compare to a locked reference
- **WHEN** the user loads `refs/locked/hero_sheet.jpg` and a render of the hero rig
- **THEN** the tool shows side by side, overlay at 50%, and a diff, and prints one IoU number

### Requirement: Clip viewer
A tool SHALL play a clip, step by frame, show onion skins, and show timing curves. It SHALL check that the last frame matches the first within 1 degree for loops.

#### Scenario: Loop error
- **WHEN** a run clip has a 3 degree jump at the loop point
- **THEN** the viewer shows the max joint error and marks the clip as failing

### Requirement: Room editor and validator
A tool SHALL paint tiles, place entities, lights and doors, and save `hairline.room/1` JSON. It SHALL validate each room and show failures on the canvas.

#### Scenario: Door off the edge
- **WHEN** a door is placed away from the room edge
- **THEN** the validator marks it and names the door id

### Requirement: Level validator
A tool SHALL prove that an assembled level can be completed, has no orphan rooms except secrets, and has no softlock.

#### Scenario: Key behind its own lock
- **WHEN** a pool puts `shrink_1` only behind port P1
- **THEN** validation fails and names the room and the door

#### Scenario: Golden seed
- **WHEN** the same lot id and wafer slot are built twice
- **THEN** both levels are identical

### Requirement: Perf HUD
A HUD SHALL show frame time, per-pass time where available, draw calls, light count and particle count.

#### Scenario: HUD on
- **WHEN** the player presses the HUD key
- **THEN** the numbers show without changing the game speed

### Requirement: Bot player
A bot SHALL play the slice by rules and report deaths, time and coverage.

#### Scenario: Bot run
- **WHEN** the bot plays 20 seeds
- **THEN** a report lists how many reached the boss, where it died and the mean time per biome
