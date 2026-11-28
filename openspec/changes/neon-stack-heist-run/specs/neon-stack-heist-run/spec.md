# neon-stack-heist-run

## ADDED Requirements

### Requirement: One run is a heist

The player SHALL hack the terminal, then reach the exit. The page SHALL say the current goal in text and mark it with an amber ring and beam.

#### Scenario: Hack the terminal

- **GIVEN** a new run at 390 px width
- **WHEN** the runner stands still at the terminal for 1.2 s
- **THEN** the terminal and the exit switch to their open frames and the text says the exit is open

#### Scenario: Reach the exit

- **GIVEN** the terminal is hacked
- **WHEN** the runner reaches the exit
- **THEN** the text shows the run time and the best time, and the best time is saved on the device

#### Scenario: Run again

- **GIVEN** a finished run
- **WHEN** the player taps, clicks, or presses R or Enter
- **THEN** a new run starts at the spawn with the doors shut and the clock at zero

### Requirement: The searchlight sends the runner back

A searchlight SHALL sweep the street. When it reaches the runner, the runner SHALL return to the spawn, and a hacked terminal SHALL stay hacked. The spawn, the terminal's hack zone, the exit and the alley tiles off the street SHALL be out of its reach, and both curbs SHALL be within its reach for part of each sweep.

#### Scenario: Caught

- **GIVEN** the searchlight crosses the runner's path
- **WHEN** the runner is within its reach
- **THEN** the runner shows the spotted pose, the light turns red, the text says spotted, and the runner returns to the spawn with the terminal still hacked

#### Scenario: No safe lane

- **GIVEN** the runner hugs the west or the east curb of the street
- **WHEN** the searchlight swings to that side
- **THEN** the runner can be caught

#### Scenario: Waiting it out

- **GIVEN** the runner waits on an alley tile off the street (x below 2 or from 4 up, at y 2 or y 4), in the terminal's hack zone, or at the spawn
- **WHEN** the searchlight sweeps past
- **THEN** the runner is not caught

### Requirement: The block leads the frame

The filler ring's roofs SHALL be darker than the block's roofs and carry rooftop clutter in silhouette. The scene SHALL stay at three draws and at most 900 slices with the heist on.

#### Scenario: Darker ring

- **GIVEN** seed 7 at 390 and at 1280 px width
- **WHEN** a frame is drawn
- **THEN** the median luminance of the filler roof centres on screen is below the luminance of the block's tallest roof

#### Scenario: Budget with the heist on

- **GIVEN** a run in progress, with the searchlight, the goal ring and the beam drawn
- **WHEN** a frame is drawn
- **THEN** the draw count is 3 and the slice count is at most 900
