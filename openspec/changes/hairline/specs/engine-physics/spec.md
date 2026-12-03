## ADDED Requirements

### Requirement: Fixed step
The game SHALL simulate at 60 Hz and render interpolated. Input SHALL be read once per tick with a 6 frame buffer.

#### Scenario: 144 Hz monitor
- **WHEN** the display runs at 144 Hz
- **THEN** the simulation speed is the same as at 60 Hz and motion looks smooth

### Requirement: Side controller feel
The hero SHALL run at 135 px/s, jump up to 48 px with a held jump, and cut the jump on release. It SHALL have 6 frames of coyote time, a 6 frame jump buffer, one air hop, and a slip-roll of 24 frames with i-frames on ticks 3 to 15.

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
- **WHEN** a ledge is 48 px above the floor
- **THEN** a held jump reaches it, and a ledge 64 px high is not reached without the air hop

### Requirement: Platforms and slopes
The game SHALL support solid tiles, one-way platforms and 45 degree slopes. Down plus jump SHALL drop through a one-way platform.

#### Scenario: One-way platform
- **WHEN** the hero jumps up through a one-way platform
- **THEN** the hero passes through and lands on top

### Requirement: Top down movement
In tier B the hero SHALL move in 8 directions at 90 px/s with normalized diagonals, and slide along walls. Slip-roll SHALL cover 48 px in 18 frames.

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
