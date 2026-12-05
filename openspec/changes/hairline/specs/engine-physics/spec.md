## ADDED Requirements

### Requirement: Fixed step
The game SHALL simulate at 60 Hz and render interpolated. Input SHALL be read once per tick with a 6 frame buffer.

#### Scenario: 144 Hz monitor
- **WHEN** the display runs at 144 Hz
- **THEN** the simulation speed is the same as at 60 Hz and motion looks smooth

### Requirement: Side controller feel
The side-view hero SHALL run, jump, hop once in the air and slip-roll with the feel that audit A2 sets. A held jump SHALL go higher than a tapped jump, and a release SHALL cut the jump. The game SHALL accept a jump a short time after a ledge and a press a short time before landing. The physics retune sets the exact numbers and writes them in `public/hairline/engine/API.md`.

#### Scenario: Hero size and run speed
- **WHEN** the player holds right on flat ground
- **THEN** the hero, about 34 px tall with a collider of about 14 x 28 px, runs at about 5.6 body heights per second (about 190 px/s)

#### Scenario: Held jump height
- **WHEN** the player holds jump from the floor
- **THEN** the hero rises about 2 body heights (64 to 68 px)
- **AND** the jump stops rising when the player releases jump

#### Scenario: Jump timing windows
- **WHEN** the player presses jump up to 6 frames after the hero leaves a ledge, or up to 6 frames before the hero lands
- **THEN** the hero jumps

#### Scenario: Air hop and slip-roll
- **WHEN** the hero is in the air after a jump and the player presses jump again
- **THEN** the hero hops one time and cannot hop again before landing
- **AND** a slip-roll lasts 24 frames, and the hero cannot take damage on ticks 3 to 15 of it

#### Scenario: Values before the retune
- **WHEN** the physics retune has not landed
- **THEN** the code uses the old values for a 24 px hero (135 px/s run, 48 px jump)

#### Scenario: Ledge jump
- **WHEN** the hero steps off a ledge and presses jump 5 frames later
- **THEN** the hero still jumps

#### Scenario: Early press
- **WHEN** the player presses jump 5 frames before landing
- **THEN** the hero jumps on landing

#### Scenario: Short hop
- **WHEN** the player taps jump
- **THEN** the hero rises less than when jump is held

#### Scenario: Roll through a hit
- **WHEN** an enemy hit lands on frame 8 of a slip-roll
- **THEN** the hero takes no damage

#### Scenario: Reach
- **WHEN** a ledge is 4 tiles (64 px) above the floor
- **THEN** a held jump reaches it, and a ledge 6 tiles (96 px) high is not reached without the air hop

### Requirement: Platforms and slopes
The game SHALL support solid tiles, one-way platforms and 45 degree slopes. Down plus jump SHALL drop through a one-way platform.

#### Scenario: One-way platform
- **WHEN** the hero jumps up through a one-way platform
- **THEN** the hero passes through and lands on top

### Requirement: Top down movement
In tier B the hero is 20 px wide (audit A2). It SHALL move in 8 directions with normalized diagonals, and slide along walls. Speed and roll distance scale up from the old 12 px hero's values (90 px/s, a 48 px roll in 18 frames) by 1.4 to 1.7, so about 126 to 150 px/s and a roll of about 67 to 80 px. The physics retune picks the numbers and writes them in `public/hairline/engine/API.md`. Until it lands, the code has the old values.

#### Scenario: Diagonal
- **WHEN** the player holds up and right
- **THEN** the hero moves at the same speed as straight up

#### Scenario: Wall slide
- **WHEN** the hero pushes diagonally into a wall
- **THEN** the hero slides along the wall and does not stick on tile corners

### Requirement: 3D movement
In tier C the hero SHALL move relative to the camera yaw and be pulled toward the surface it stands on. Collision SHALL use box sweeps.

#### Scenario: Fin wall
- **WHEN** the hero walks onto a fin side wall
- **THEN** the pull turns toward the wall and the hero walks up it

### Requirement: Hit stop and shake
Hits SHALL freeze the attacker and target for 3, 6 or 8 frames. Shake SHALL be in whole pixels and can be turned off.

#### Scenario: Shake off
- **WHEN** the player turns shake off
- **THEN** heavy hits freeze but the camera does not move

### Requirement: Particles
The game SHALL run up to 2048 particles without frame drops, using a pool.

#### Scenario: Boss fight burst
- **WHEN** the boss latches and 2000 particles are live
- **THEN** the frame time rises by no more than 1 ms
