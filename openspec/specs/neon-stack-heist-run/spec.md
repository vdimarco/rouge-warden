# neon-stack-heist-run Specification

## Purpose
Neon Stack is a short heist on one rainy block: hack the terminal, slip the searchlights, reach the exit.

## Requirements

### Requirement: One run is a heist

The player SHALL hack the terminal, then reach the exit. Up to three data shards SHALL be on the block, each taking 2 s off the final time. The page SHALL show the shards, the clock and the current goal in text, and mark the goal with an amber ring and beam.

#### Scenario: Hack the terminal

- **GIVEN** a new run at 390 px width
- **WHEN** the runner stands still at the terminal for 1.2 s
- **THEN** the terminal and the exit switch to their open frames, the alarm sounds and the text says the exit is open

#### Scenario: Reach the exit

- **GIVEN** the terminal is hacked
- **WHEN** the runner reaches the exit
- **THEN** the text shows the run time, the shard bonus, the final time, the medal and the best run, and the best run is saved on the device

#### Scenario: Run again

- **GIVEN** a finished run
- **WHEN** the player taps, left-clicks, presses R or Enter, or presses A or Start on a gamepad
- **THEN** a new run starts at the spawn with the doors shut, the shards back and the clock at zero

#### Scenario: No accidental restart

- **GIVEN** a press that began before the run finished, a right or middle click on desktop, or a cancelled pointer
- **WHEN** it is released on the finished run
- **THEN** the result stays on screen

### Requirement: Medals reward the shards

The final SHALL be compared as shown, in tenths of a second. Gold SHALL need all three shards and a final under 7.5 s; silver SHALL need a final under 11 s; any finish SHALL earn bronze. The best run SHALL be ranked by medal, then by final time.

#### Scenario: No gold without shards

- **GIVEN** a run that reaches the exit with fewer than three shards
- **WHEN** the result shows
- **THEN** the medal is not gold

### Requirement: The lights send the runner back

A searchlight SHALL sweep the street. After the hack it SHALL run 1.4 times faster and a gate light SHALL cross the alley to the exit. When a light reaches the runner, the world SHALL hold still for a beat, the screen SHALL flash, and the runner SHALL return to the spawn with a hacked terminal still hacked. The spawn, the terminal's hack zone, the exit and the alley tiles off the street SHALL be out of the street light's reach, and both curbs SHALL be within it for part of each sweep.

#### Scenario: Caught

- **GIVEN** the street light crosses the runner's path
- **WHEN** the runner is within its reach
- **THEN** the runner shows the spotted pose, the light turns red, the text says spotted, and the runner returns to the spawn with the terminal still hacked

#### Scenario: The gate

- **GIVEN** the alarm is on and the gate light is across the alley
- **WHEN** the runner walks into the alley toward the exit
- **THEN** the runner is caught

#### Scenario: No safe lane

- **GIVEN** the runner hugs the west or the east curb of the street
- **WHEN** the street light swings to that side
- **THEN** the runner can be caught

#### Scenario: Waiting it out

- **GIVEN** the runner waits on an alley tile off the street (x below 2 or from 4 up, at y 2 or y 4), in the terminal's hack zone, or at the spawn
- **WHEN** the street light sweeps past
- **THEN** the runner is not caught

### Requirement: Nobody walks through the machine

Routes from a tap and from the autopilot SHALL go round the corridor machine, and shards SHALL only sit on tiles a walk can reach.

#### Scenario: Tap behind the machine

- **GIVEN** the runner in the street
- **WHEN** the player taps the alley tile behind the machine
- **THEN** no route is taken through the machine

### Requirement: The game plays itself

An autopilot SHALL play whole runs with the lights moving, collecting the shards, so checks can confirm a run finishes.

#### Scenario: Several seeds

- **GIVEN** seeds 2, 4 and 7 with the lights moving
- **WHEN** the autopilot plays a run
- **THEN** it reaches the exit with all three shards and a gold or silver medal

### Requirement: Title, sound and controls

A title card SHALL show before the first press and SHALL always state the gold rule. Sound SHALL start on the first tap, click or key (a browser does not let a gamepad start audio) and SHALL be muted by a button or M, once per press. After the mute button is clicked, Enter and Space SHALL NOT press it again. A gamepad SHALL walk with the left stick and turn the camera with LB and RB.

#### Scenario: Drop in

- **GIVEN** the page has loaded
- **WHEN** the player presses Enter
- **THEN** the title card hides and a sound context runs

#### Scenario: Mute

- **GIVEN** the sound is on
- **WHEN** the player presses the sound button
- **THEN** the sound is muted and the button says so

### Requirement: Bright night, and the block leads the frame

Dark materials SHALL be lifted toward indigo, while neon, the runner and lit windows keep their colours. The filler ring's roofs SHALL be darker than the block's roofs and carry rooftop clutter in silhouette. The scene SHALL stay at three draws and at most 900 slices with the heist on.

#### Scenario: Darker ring

- **GIVEN** seed 7 at 390 and at 1280 px width
- **WHEN** a frame is drawn
- **THEN** the median luminance of the filler roof centres on screen is below the luminance of the block's tallest roof

#### Scenario: Budget with the heist on

- **GIVEN** a run in progress, with the lights, the goal ring, the beam and the shards drawn
- **WHEN** a frame is drawn
- **THEN** the draw count is 3 and the slice count is at most 900
