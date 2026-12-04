## ADDED Requirements

### Requirement: Procedural bodies
Bodies SHALL be built from a shape data format. A body SHALL have parts, a z-order and a material per part.

#### Scenario: Hero build
- **WHEN** the hero data is loaded
- **THEN** the body shows a big box head with a wide cyan visor panel, a bent copper antenna with an amber tip, a box torso with a chest slot, two arms and two legs, in the locked colours, as in `refs/locked/hero_sheet.jpg`

#### Scenario: Hero size
- **WHEN** the hero rigs are drawn at rest
- **THEN** the side rig is 20 px wide and 34 px tall within 1 px, the top-down rig is 20 px wide, and the 3D rig is 24 px wide

#### Scenario: No stand-in parts
- **WHEN** the hero rig data is checked
- **THEN** it has no backpack part and no pad-foot parts, and the visor is a panel at least 8 px wide

### Requirement: Rigs and clips
Rigs SHALL support forward kinematics, two-bone IK for legs and FABRIK for chains. Clips SHALL be data with keys, easing and events.

#### Scenario: Foot planting
- **WHEN** the hero walks on a 45 degree slope
- **THEN** the feet land on the slope and do not slide while planted

#### Scenario: Attack events
- **WHEN** the light attack clip plays
- **THEN** the hit window opens at frame 4, closes at frame 7, and recovery ends at frame 15

### Requirement: Secondary motion
The antenna, tails and ropes SHALL move by springs or Verlet. Small tiers SHALL use heavier damping.

#### Scenario: Run and stop
- **WHEN** the hero runs and stops
- **THEN** the antenna leans back while running and settles with one small overshoot

#### Scenario: Whip
- **WHEN** the Bond Wire Whip swings
- **THEN** the wire bends along its length and snaps straight at the end of the swing

### Requirement: Squash and stretch
Jump and landing SHALL squash and stretch with the volume held near 1.

#### Scenario: Landing
- **WHEN** the hero lands from a long fall
- **THEN** the hero squashes to about (1.25, 0.75) and returns to 1 in about 0.25 seconds

### Requirement: Clear telegraphs
Every enemy attack SHALL show a tell of 18 to 36 frames with a flash. The tell SHALL be longer than the roll start.

#### Scenario: Killer Particle charge
- **WHEN** a Killer Particle sees the hero
- **THEN** its spikes flare for 24 frames, then it dashes

### Requirement: Hero reads in all views
The hero SHALL have clips in side, top down and 3D with the same parts and colours.

#### Scenario: Top down roll
- **WHEN** the hero rolls in tier B
- **THEN** the head tips forward once, the shadow shrinks by 15% at mid-roll, and the antenna tip stays amber
