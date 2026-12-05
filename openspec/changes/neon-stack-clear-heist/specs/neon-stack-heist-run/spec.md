# neon-stack-heist-run

## REMOVED Requirements

### Requirement: Medals reward the shards

**Reason**: Replaced by three stars per job (escape, all shards, under par).
**Migration**: The old best run (`neon-stack-best`) is ignored; progress lives in `neon-stack-jobs`.

### Requirement: Nobody walks through the machine

**Reason**: The machine moved to the south curb, where it closes no route. Routes still go round it (covered by "Five jobs, three stars each").
**Migration**: None.

## MODIFIED Requirements

### Requirement: One run is a heist

The player SHALL hack the terminal, then reach the exit. Each job SHALL place three data shards, the terminal kiosk and the exit. The HUD SHALL show the job, the clock against par, the shards and the next step. The current goal SHALL have a ring and a beam in its colour (amber terminal, green exit), and a dotted guide path SHALL run from the runner to it along the walk.

#### Scenario: Hack the terminal

- **GIVEN** a job in progress at 1280 px width
- **WHEN** the runner stands still on the terminal for 1.2 s
- **THEN** the HUD shows a hack bar while it fills, then the doors open, the siren starts, a message says the terminal is hacked, and the HUD and the guide path point to the exit

#### Scenario: Reach the exit

- **GIVEN** the terminal is hacked
- **WHEN** the runner reaches the exit
- **THEN** a result card shows the three stars earned, the time, a new best when it is one, and buttons to go to the next job, retry, or go back to the jobs; the stars are saved on the device

#### Scenario: Result controls

- **GIVEN** the result card
- **WHEN** the player presses Enter (or A), R (or X), or Esc (or Back)
- **THEN** the next job starts, the same job restarts, or the job list shows; a tap on the street does nothing

### Requirement: The lights send the runner back

A light's solid ring SHALL be exactly its reach, with a sparse halo for the 0.3-tile near-miss band, and its track SHALL be dotted on the ground. Alarm lights and their tracks SHALL appear only after the hack. Standing in a light SHALL fill a meter over 0.4 s, shown by an "!" in a ring over the runner, a red tint and a rising tick; outside, it SHALL drain in 0.8 s. A full meter SHALL hold the world for a beat, flash the screen and send the runner to its checkpoint: the spawn before the hack, the terminal after it, still hacked. The runner SHALL be safe for 1.2 s after. Each job's spawn and terminal SHALL be out of every light's reach.

#### Scenario: Grace

- **GIVEN** the runner steps into a light
- **WHEN** it steps out before 0.4 s
- **THEN** it is not caught, the meter drains to empty and the "!" hides

#### Scenario: Caught

- **GIVEN** the runner stays in a light
- **WHEN** the meter fills
- **THEN** a message says spotted and the runner returns to the spawn, or to the terminal if it is hacked

#### Scenario: Near miss

- **GIVEN** the runner stands just outside a light's ring
- **WHEN** the light passes
- **THEN** a near miss is counted with a tick and the meter does not fill

### Requirement: The game plays itself

An autopilot SHALL play every job with the lights moving, in node (`qa/neon/heist.test.mjs`) and in the browser (`?autopilot=1`).

#### Scenario: Every job

- **GIVEN** each of the five jobs
- **WHEN** the autopilot plays it
- **THEN** it escapes with all three stars and is never spotted

### Requirement: Title, sound and controls

The title card SHALL say the goal in one line, show a legend (you, terminal, exit, shards, searchlight), pick a job with left and right (or the arrow buttons, or the pad's d-pad or stick), show its stars and brief, show locked jobs as locked, and start with Enter, Space, the Start button, a tap on the block, or A. Sound SHALL start on the first tap, click or key and SHALL be muted by a button or M, once per press. The runner SHALL dash with Shift, Space, pad B or the touch-screen dash button. The camera SHALL turn with Q and E, a right drag, two fingers, or LB and RB. Esc or Back SHALL return to the job list; R SHALL restart the job.

#### Scenario: Start

- **GIVEN** the page has loaded
- **WHEN** the player presses Enter
- **THEN** the title card hides, job 1 starts and a sound context runs

#### Scenario: Locked job

- **GIVEN** job 1 has not been escaped
- **WHEN** the player picks job 2
- **THEN** the card says it is locked and Enter does not start it

#### Scenario: Mute

- **GIVEN** the sound is on
- **WHEN** the player presses the sound button
- **THEN** the sound is muted and the button says so

## ADDED Requirements

### Requirement: Nothing the player needs hides behind a building

The block's lots SHALL be at most 2 storeys except a 4-storey tower at the back corner, with the two front rows 1 storey. Tilt SHALL start at 62 degrees and stay between 35 and 87. A wide screen SHALL show the whole block; a phone SHALL follow the runner and show the block across. A lot over one storey between the camera and the runner, the goal, a shard or a light SHALL be cut to one storey with a lid. The runner SHALL stand in a cyan ring.

#### Scenario: Every turn

- **GIVEN** job 1 at 1280 × 800, at four camera turns 90 degrees apart, with the runner at the spawn and again by the tower
- **WHEN** a frame is drawn
- **THEN** the runner's cyan ring, the light's catch ring and the terminal's amber ring are on screen

#### Scenario: Narrow screens

- **GIVEN** 390 × 844, 320 × 568, 360 × 640 and 800 × 600
- **WHEN** the runner stands at the spawn, the north end of the street, and the ends of both alleys
- **THEN** its ring is on screen, and the title card, HUD, messages and result card fit the window with buttons at least 44 px

### Requirement: Five jobs, three stars each

There SHALL be five jobs, each adding one idea. Each SHALL award three stars: escape, all three shards, and a shown time under par. Escaping a job SHALL open the next. Stars and best times SHALL be kept on the device and survive a reload; a star once earned SHALL stay.

#### Scenario: First escape

- **GIVEN** a fresh device
- **WHEN** the player escapes job 1 with all shards under par
- **THEN** the result shows three stars, the job list shows 3 / 15 stars, and job 2 is open

### Requirement: A clean pixel look

While the game is live, the scene SHALL use a limited palette (ENDESGA 32) with flat fills and no noise, dither or rain specks; buildings SHALL show a lit and a shaded face, windows and a light roof with a rim; every building, prop and the runner SHALL have a 1-pixel ink outline where the depth jumps; searchlights SHALL be pools of light on the ground with a rim at their exact reach; the runner SHALL be a camera-facing sprite with a run cycle. Scene checks SHALL keep the base look.

#### Scenario: Play frame

- **GIVEN** job 1 at 1280 × 800
- **WHEN** a frame is drawn
- **THEN** the runner's cyan ring, the light's pale rim and the terminal's amber ring are on screen, and a scene check of the same page draws the base palette (grade 0)

### Requirement: Dash

A dash SHALL move the runner at 2.8 times walking speed for 0.18 s in the walk direction (or the way it faces), then cool down for 0.9 s, during which another dash does nothing. A light SHALL fill half as fast during a dash. The touch dash button SHALL show the cooldown.

#### Scenario: Cooldown

- **GIVEN** the runner has just dashed
- **WHEN** the player presses dash again within 0.9 s
- **THEN** nothing happens
